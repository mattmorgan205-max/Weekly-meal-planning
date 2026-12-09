import {
  addDays,
  canonicalizeIngredientName,
  ingredientChoiceGroups,
  plannedChoiceIds,
  formatDateKey,
  normalizeMealTypes,
  totalRecipeMinutes,
  type Ingredient,
  type PlannedMeal,
  type Recipe,
  type RecipeReaction
} from "./domain";
import type { DinnerAttendance } from "./domain";
import { preferenceTags, standardRecipeTags } from "./recipe-tags";
import { attendancePortions, dinnerNeedsMeal, recipeAllowedForDinner } from "./guided-shop";

export type AutoDinnerPlanMode = "fill" | "replace";
export type DinnerCategory = "vegetarian" | "chicken" | "fish" | "pork-beef" | "other";

type TargetDinnerCategory = Exclude<DinnerCategory, "other">;

export type AutoDinnerPlanRequest = {
  startDate: string;
  endDate: string;
  mode: AutoDinnerPlanMode;
  recipes: Recipe[];
  plannedMeals: PlannedMeal[];
  useUpIngredients: string[];
  ingredientAliases: Record<string, string>;
  dayNotes?: Record<string, string>;
  dinnerAttendance?: Record<string, DinnerAttendance>;
  excludedRecipeIds?: string[];
  selectedUseUpKeys?: string[];
  targetDate?: string; // Fill one vacancy while scoring against the other dinners in the range.
  peopleCount: number;
  recipePreferenceScores?: Record<string, number>;
  recipeReactions?: Record<string, RecipeReaction>;
  variationSeed?: number;
};

export type AutoDinnerPlanEntry = {
  date: string;
  recipeId: string;
  selectedIngredientIds: string[];
  extraSideIngredients: Ingredient[];
  category: DinnerCategory;
  quick: boolean;
  familiar: boolean;
  lessUsed: boolean;
  coveredUseUpIngredients: string[];
  reasons: string[];
  peopleCount?: number;
};

export type AutoDinnerPreservedDinner = {
  meal: PlannedMeal;
  category?: DinnerCategory;
  quick: boolean;
  familiar: boolean;
  previousWeekRepeat: boolean;
};

export type AutoDinnerPlanSummary = {
  categoryTargets: Record<TargetDinnerCategory, number>;
  categoryCounts: Record<DinnerCategory, number>;
  quickTarget: number;
  quickCount: number;
  familiarTarget: number;
  familiarCount: number;
  recipeDinnerCount: number;
};

export type AutoDinnerPlanResult = {
  startDate: string;
  endDate: string;
  mode: AutoDinnerPlanMode;
  entries: AutoDinnerPlanEntry[];
  preservedDinners: AutoDinnerPreservedDinner[];
  summary: AutoDinnerPlanSummary;
  warnings: string[];
};

type UseUpTarget = {
  displayName: string;
  canonicalName: string;
};

type DinnerCandidate = {
  key: string;
  recipe: Recipe;
  selectedIngredientIds: string[];
  extraSideIngredients: Ingredient[];
  category: DinnerCategory;
  quick: boolean;
  historyCount: number;
  familiarPriority: number;
  coveredUseUpIngredients: string[];
  favorite: boolean;
  preferenceScore: number;
};

type SelectedCandidate = {
  date: string;
  candidate: DinnerCandidate;
  useUpChoice: boolean;
};

type FixedRecipeDinner = {
  key: string;
  meal: PlannedMeal;
  recipe: Recipe;
  category: DinnerCategory;
  quick: boolean;
  historyCount: number;
  familiarPriority: number;
  previousWeekRepeat: boolean;
};

type SearchState = {
  selections: SelectedCandidate[];
  usedRecipeIds: Set<string>;
};

const targetCategories: TargetDinnerCategory[] = ["vegetarian", "chicken", "fish", "pork-beef"];
const categoryWeights: Record<TargetDinnerCategory, number> = {
  vegetarian: 0.4,
  chicken: 0.25,
  fish: 0.2,
  "pork-beef": 0.15
};

const categoryLabels: Record<DinnerCategory, string> = {
  vegetarian: "Vegetarian",
  chicken: "Chicken",
  fish: "Fish",
  "pork-beef": "Pork/beef",
  other: "Other"
};

function dateFromKey(value: string) {
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function dateKeysBetween(startDate: string, endDate: string) {
  const start = dateFromKey(startDate);
  const end = dateFromKey(endDate);
  if (!start || !end || end < start) return [];

  const dates: string[] = [];
  for (let date = start; date <= end; date = addDays(date, 1)) {
    dates.push(formatDateKey(date));
    if (dates.length > 14) return [];
  }
  return dates;
}

function useUpTargets(values: string[], ingredientAliases: Record<string, string>) {
  const targets = values
    .flatMap((value) => value.split(/[,;\n]+/))
    .map((displayName) => displayName.trim())
    .filter(Boolean)
    .map<UseUpTarget>((displayName) => ({
      displayName,
      canonicalName: canonicalizeIngredientName(displayName, ingredientAliases).canonicalName
    }))
    .filter((target) => target.canonicalName && target.canonicalName !== "other");

  return targets.filter(
    (target, index) => targets.findIndex((candidate) => candidate.canonicalName === target.canonicalName) === index
  );
}

const useUpEquivalents = [
  ["onion", "red onion", "white onion"],
  ["pepper", "red pepper", "yellow pepper", "green pepper"],
  ["cauliflower", "cauliflower floret"],
  ["broccoli", "broccoli floret"],
  ["sausage", "pork sausage"]
];

function ingredientNamesMatch(targetName: string, ingredientName: string) {
  if (targetName === ingredientName) return true;
  return useUpEquivalents.some(group => group.includes(targetName) && group.includes(ingredientName));
}

function categoryFromText(text: string): DinnerCategory {
  const normalized = text.toLowerCase();
  if (/\b(vegan|vegetarian|plant-based|meat-free|quorn|tofu|tempeh)\b/.test(normalized)) return "vegetarian";
  if (/\b(chicken|hen|turkey)\b/.test(normalized)) return "chicken";
  if (/\b(fish|salmon|tuna|cod|haddock|trout|prawn|prawns|shrimp|mackerel|sardine|seabass|sea bass)\b/.test(normalized)) {
    return "fish";
  }
  if (/\b(pork|bacon|ham|gammon|chorizo|prosciutto|salami|beef|brisket)\b/.test(normalized)) {
    return "pork-beef";
  }
  if (/\b(duck|lamb|venison)\b/.test(normalized)) return "other";
  return "vegetarian";
}

function recipeHasTag(recipe: Recipe, tagName: string) {
  const normalizedTag = tagName.trim().toLowerCase();
  return [...recipe.tags, ...preferenceTags(recipe)].some((tag) => tag.trim().toLowerCase() === normalizedTag);
}

function familiarPriority(recipe: Recipe, historyCount: number) {
  return recipeHasTag(recipe, "familiar") ? 1000 + historyCount : historyCount;
}

function classifyRecipe(recipe: Recipe, includedIngredients: Ingredient[], selectedOptional?: Ingredient) {
  if (selectedOptional) {
    const optionalCategory = categoryFromText(selectedOptional.name);
    if (optionalCategory !== "vegetarian") return optionalCategory;
  }

  const inferredTags = standardRecipeTags([], {
    ...recipe,
    ingredients: includedIngredients,
  });
  if (inferredTags.includes("chicken")) return "chicken";
  if (inferredTags.includes("fish")) return "fish";
  if (inferredTags.includes("pork") || inferredTags.includes("beef")) return "pork-beef";
  if (inferredTags.includes("vegetarian") || inferredTags.includes("vegan")) return "vegetarian";
  return "other";
}

function canonicalIngredientName(ingredient: Ingredient, ingredientAliases: Record<string, string>) {
  return canonicalizeIngredientName(ingredient.canonicalName || ingredient.name, ingredientAliases).canonicalName;
}

function coveredTargets(
  ingredients: Ingredient[],
  targets: UseUpTarget[],
  ingredientAliases: Record<string, string>
) {
  const ingredientNames = ingredients.map((ingredient) => canonicalIngredientName(ingredient, ingredientAliases));
  return targets
    .filter((target) => ingredientNames.some((ingredientName) => ingredientNamesMatch(target.canonicalName, ingredientName)))
    .map((target) => target.canonicalName);
}

function scaledSideIngredient(ingredient: Ingredient, recipe: Recipe, peopleCount: number): Ingredient {
  const factor = Math.max(0, peopleCount) / Math.max(1, recipe.servings);
  return {
    ...ingredient,
    id: `auto_side_${recipe.id}_${ingredient.id}`,
    quantity: typeof ingredient.quantity === "number" ? ingredient.quantity * factor : undefined,
    unit: ingredient.unit || "item",
    role: "side",
    needsReview: false
  };
}

function buildRecipeCandidates(
  recipe: Recipe,
  targets: UseUpTarget[],
  ingredientAliases: Record<string, string>,
  peopleCount: number,
  historyCount: number,
  preferenceScore: number
) {
  const requiredIngredients = recipe.ingredients.filter((ingredient) => (ingredient.role ?? "required") === "required");
  const sideIngredients = recipe.ingredients.filter((ingredient) => ingredient.role === "side");
  let alternatives: Ingredient[][] = [[]];
  for (const { key, options } of ingredientChoiceGroups(recipe.ingredients)) {
    const choices = key ? options : [undefined, ...options];
    alternatives = alternatives.flatMap(base => choices.map(row => row ? [...base, row] : base)).slice(0, 64);
  }

  const candidates = alternatives.map<DinnerCandidate>((selection) => {
    const includedWithoutSides = [...requiredIngredients, ...selection];
    const matchedSides = sideIngredients.filter((side) =>
      coveredTargets([side], targets, ingredientAliases).length > 0
    ).filter((side, index, sides) => !side.choiceGroup || sides.findIndex(s => s.choiceGroup === side.choiceGroup) === index);
    const includedIngredients = [...includedWithoutSides, ...matchedSides];
    return {
      key: `${recipe.id}:${selection.map(i => i.id).join(",") || "base"}`,
      recipe,
      selectedIngredientIds: selection.map(i => i.id),
      extraSideIngredients: matchedSides.map((ingredient) => scaledSideIngredient(ingredient, recipe, peopleCount)),
      category: classifyRecipe(recipe, includedWithoutSides, selection.find(i => categoryFromText(i.name) !== "vegetarian")),
      quick: totalRecipeMinutes(recipe) > 0 && totalRecipeMinutes(recipe) < 30,
      historyCount,
      familiarPriority: familiarPriority(recipe, historyCount),
      coveredUseUpIngredients: coveredTargets(includedIngredients, targets, ingredientAliases),
      favorite: recipe.favorite,
      preferenceScore
    };
  });

  return candidates.filter((candidate, index) => {
    const signature = `${candidate.category}:${candidate.selectedIngredientIds.join(",")}:${candidate.coveredUseUpIngredients.join(",")}`;
    return candidates.findIndex((other) =>
      `${other.category}:${other.selectedIngredientIds.join(",")}:${other.coveredUseUpIngredients.join(",")}` === signature
    ) === index;
  });
}

function classifyPlannedMeal(recipe: Recipe, meal: PlannedMeal) {
  const selectedIds = new Set(plannedChoiceIds(recipe.ingredients, meal.selectedIngredientIds));
  const selection = recipe.ingredients.filter(i => selectedIds.has(i.id));
  const ingredients = [
    ...recipe.ingredients.filter((ingredient) => (ingredient.role ?? "required") === "required"),
    ...selection,
    ...(meal.extraSideIngredients ?? [])
  ];
  return classifyRecipe(recipe, ingredients, selection.find(i => categoryFromText(i.name) !== "vegetarian"));
}

function categoryTargets(total: number): Record<TargetDinnerCategory, number> {
  const targets = Object.fromEntries(targetCategories.map((category) => [category, 0])) as Record<TargetDinnerCategory, number>;
  const weighted = targetCategories.map((category, index) => {
    const ideal = total * categoryWeights[category];
    const floor = Math.floor(ideal);
    targets[category] = floor;
    return { category, fraction: ideal - floor, index };
  });
  let remaining = total - Object.values(targets).reduce((sum, count) => sum + count, 0);
  weighted.sort((a, b) => b.fraction - a.fraction || a.index - b.index);
  for (let index = 0; index < remaining; index += 1) targets[weighted[index].category] += 1;
  return targets;
}

function emptyCategoryCounts(): Record<DinnerCategory, number> {
  return { vegetarian: 0, chicken: 0, fish: 0, "pork-beef": 0, other: 0 };
}

function tieValue(value: string, seed: number) {
  let hash = 2166136261 ^ seed;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967295;
}

function rankedUseUpOptions(candidates: DinnerCandidate[], targets: UseUpTarget[], seed: number) {
  if (targets.length === 0) return [];
  const matching = candidates.filter((candidate) => candidate.coveredUseUpIngredients.length > 0);
  if (matching.length === 0) return [];

  type Option = { candidates: DinnerCandidate[]; coverage: string[]; score: number[] };
  const options: Option[] = matching.map((candidate) => ({
    candidates: [candidate],
    coverage: candidate.coveredUseUpIngredients,
    score: [
      candidate.coveredUseUpIngredients.length,
      -1,
      -candidate.recipe.ingredients.length,
      candidate.preferenceScore,
      Number(candidate.favorite),
      tieValue(candidate.key, seed)
    ]
  }));

  for (let firstIndex = 0; firstIndex < matching.length; firstIndex += 1) {
    for (let secondIndex = firstIndex + 1; secondIndex < matching.length; secondIndex += 1) {
      const first = matching[firstIndex];
      const second = matching[secondIndex];
      if (first.recipe.id === second.recipe.id) continue;
      const coverage = Array.from(new Set([...first.coveredUseUpIngredients, ...second.coveredUseUpIngredients]));
      if (coverage.length <= Math.max(first.coveredUseUpIngredients.length, second.coveredUseUpIngredients.length)) continue;
      options.push({
        candidates: [first, second],
        coverage,
        score: [
          coverage.length,
          -2,
          -(first.recipe.ingredients.length + second.recipe.ingredients.length),
          first.preferenceScore + second.preferenceScore,
          Number(first.favorite) + Number(second.favorite),
          tieValue(`${first.key}:${second.key}`, seed)
        ]
      });
    }
  }

  options.sort((a, b) => {
    for (let index = 0; index < a.score.length; index += 1) {
      if (a.score[index] !== b.score[index]) return b.score[index] - a.score[index];
    }
    return 0;
  });

  return options;
}

function stateScore(
  state: SearchState,
  fixed: FixedRecipeDinner[],
  targets: Record<TargetDinnerCategory, number>,
  quickTarget: number,
  familiarTarget: number,
  seed: number
) {
  const categoryCounts = emptyCategoryCounts();
  const familiarPriorities: number[] = [];
  let quickCount = 0;
  let favoriteCount = 0;
  let preferenceScore = 0;

  fixed.forEach((dinner) => {
    categoryCounts[dinner.category] += 1;
    quickCount += Number(dinner.quick);
    familiarPriorities.push(dinner.familiarPriority);
  });
  state.selections.forEach(({ candidate }) => {
    categoryCounts[candidate.category] += 1;
    quickCount += Number(candidate.quick);
    familiarPriorities.push(candidate.familiarPriority);
    favoriteCount += Number(candidate.favorite);
    preferenceScore += candidate.preferenceScore;
  });

  const categoryDeviation = targetCategories.reduce(
    (sum, category) => sum + Math.abs(targets[category] - categoryCounts[category]),
    0
  ) + categoryCounts.other;
  const familiarChoices = familiarPriorities.filter((priority) => priority > 0).sort((a, b) => b - a);
  const familiarCount = Math.min(familiarTarget, familiarChoices.length);
  const familiarQuality = familiarChoices.slice(0, familiarTarget).reduce((sum, priority) => sum + priority, 0);
  const varietyCost = familiarChoices.slice(familiarTarget).reduce((sum, priority) => sum + priority, 0);
  const tie = state.selections.reduce(
    (sum, selection) => sum + tieValue(`${selection.date}:${selection.candidate.key}`, seed),
    0
  );

  return [
    state.selections.length,
    -categoryDeviation,
    -Math.max(0, quickTarget - quickCount),
    -Math.max(0, familiarTarget - familiarCount),
    familiarQuality,
    -varietyCost,
    preferenceScore,
    favoriteCount,
    tie
  ];
}

function compareScore(left: number[], right: number[]) {
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    if ((left[index] ?? 0) !== (right[index] ?? 0)) return (right[index] ?? 0) - (left[index] ?? 0);
  }
  return 0;
}

function metricLabel(category: TargetDinnerCategory) {
  return categoryLabels[category].toLowerCase();
}

function isNotSophiaFriendly(recipe: Recipe) {
  return preferenceTags(recipe).includes("not sophia friendly");
}

function candidateAllowedForDate(candidate: DinnerCandidate, date: string, dayNotes: Record<string, string> = {}, attendance: Record<string, DinnerAttendance> = {}) {
  return recipeAllowedForDinner(candidate.recipe, date, attendance, dayNotes);
}

function assignUseUpCandidatesToDates(
  candidates: DinnerCandidate[],
  dates: string[],
  dayNotes: Record<string, string> = {},
  attendance: Record<string, DinnerAttendance> = {}
) {
  const orderedCandidates = [...candidates].sort(
    (left, right) => Number(isNotSophiaFriendly(right.recipe)) - Number(isNotSophiaFriendly(left.recipe))
  );
  const availableDates = [...dates];
  const selections: SelectedCandidate[] = [];

  orderedCandidates.forEach((candidate) => {
    const dateIndex = availableDates.findIndex((date) => candidateAllowedForDate(candidate, date, dayNotes, attendance));
    if (dateIndex < 0) return;
    const [date] = availableDates.splice(dateIndex, 1);
    selections.push({ date, candidate, useUpChoice: true });
  });

  return selections.sort((left, right) => left.date.localeCompare(right.date));
}

function mealStyles(recipe: Recipe) {
  return ["pasta|lasagne|lasagna|macaroni|spaghetti", "curry|dahl|dal", "soup", "risotto", "stir.fry|noodles", "pie", "tacos|fajitas|burritos", "burger"]
    .flatMap((pattern, index) => new RegExp(`\\b(${pattern})\\b`, "i").test(recipe.title) ? [index] : []);
}

// Reorder only newly selected meals: quotas, ratings, sides and fixed dinners stay intact.
function spaceSelectedDinners(selections: SelectedCandidate[], request: AutoDinnerPlanRequest) {
  if (selections.length < 2) return selections;
  const seed = request.variationSeed ?? 0;
  const dates = selections.map((selection) => selection.date).sort();
  const movingDates = new Set(dates);
  const nearbyStart = formatDateKey(addDays(dateFromKey(dates[0])!, -2));
  const nearbyEnd = formatDateKey(addDays(dateFromKey(dates[dates.length - 1])!, 2));
  const recipeById = new Map(request.recipes.map((recipe) => [recipe.id, recipe]));
  const fixed = request.plannedMeals.flatMap((meal) => {
    if (meal.slot !== "dinner" || !meal.recipeId || movingDates.has(meal.date)) return [];
    if (meal.date < nearbyStart || meal.date > nearbyEnd) return [];
    if (request.mode === "replace" && meal.date >= request.startDate && meal.date <= request.endDate) return [];
    const recipe = recipeById.get(meal.recipeId);
    return recipe ? [{ date: meal.date, category: classifyPlannedMeal(recipe, meal), styles: mealStyles(recipe) }] : [];
  });
  const styles = new Map(selections.map(({ candidate }) => [candidate.key, mealStyles(candidate.recipe)]));
  function score(order: SelectedCandidate[]) {
    const dinners = [...fixed, ...order.map(({ date, candidate }) => ({ date, category: candidate.category, styles: styles.get(candidate.key)! }))];
    let adjacentCategory = 0, adjacentStyle = 0, nearbyCategory = 0, nearbyStyle = 0;
    for (const dinner of dinners) {
      for (const distance of [1, 2]) {
        const nextDate = formatDateKey(addDays(dateFromKey(dinner.date)!, distance));
        for (const next of dinners.filter((other) => other.date === nextDate)) {
          if (dinner.category === next.category) {
            if (distance === 1) adjacentCategory += 1;
            else nearbyCategory += 1;
          }
          if (dinner.styles.some((style) => next.styles.includes(style))) {
            if (distance === 1) adjacentStyle += 1;
            else nearbyStyle += 1;
          }
        }
      }
    }
    return [
      -adjacentCategory, -adjacentStyle, -nearbyCategory, -nearbyStyle,
      -order.reduce((sum, selection, index) => sum + (selection.useUpChoice ? index : 0), 0),
      order.reduce((sum, selection) => sum + tieValue(`${selection.date}:${selection.candidate.key}`, seed), 0)
    ];
  }
  function swap(order: SelectedCandidate[], left: number, right: number) {
    if (request.selectedUseUpKeys?.length && (order[left].useUpChoice || order[right].useUpChoice)) return null;
    if (!candidateAllowedForDate(order[left].candidate, dates[right], request.dayNotes, request.dinnerAttendance) ||
        !candidateAllowedForDate(order[right].candidate, dates[left], request.dayNotes, request.dinnerAttendance)) return null;
    const next = [...order];
    next[left] = { ...order[right], date: dates[left] };
    next[right] = { ...order[left], date: dates[right] };
    return next;
  }
  let best = [...selections].sort((left, right) => left.date.localeCompare(right.date));
  let bestScore = score(best);
  // A few seeded starting orders avoid getting stuck with a cluster that needs two swaps.
  for (let restart = 0; restart < 4; restart += 1) {
    let order = [...best];
    if (restart) {
      for (let index = 0; index < dates.length; index += 1) {
        const other = Math.floor(tieValue(`spacing:${restart}:${index}`, seed) * dates.length) % dates.length;
        order = swap(order, index, other) ?? order;
      }
    }
    let currentScore = score(order);
    for (let pass = 0; pass < dates.length * 2; pass += 1) {
      let improved = order;
      let improvedScore = currentScore;
      for (let left = 0; left < dates.length; left += 1) {
        for (let right = left + 1; right < dates.length; right += 1) {
          const candidate = swap(order, left, right);
          if (!candidate) continue;
          const candidateScore = score(candidate);
          if (compareScore(candidateScore, improvedScore) < 0) {
            improved = candidate;
            improvedScore = candidateScore;
          }
        }
      }
      if (improved === order) break;
      order = improved;
      currentScore = improvedScore;
    }
    if (compareScore(currentScore, bestScore) < 0) {
      best = order;
      bestScore = currentScore;
    }
  }
  return best;
}

function dinnerPool(request: AutoDinnerPlanRequest, dates: string[]) {
  const dateSet = new Set(dates);
  const start = dateFromKey(request.startDate)!;
  const previousStart = formatDateKey(addDays(start, -7));
  const previousEnd = formatDateKey(addDays(start, -1));
  const previousRecipeIds = new Set(
    request.plannedMeals
      .filter((meal) => meal.slot === "dinner" && meal.date >= previousStart && meal.date <= previousEnd && meal.recipeId)
      .map((meal) => meal.recipeId as string)
  );
  const historyCounts = request.plannedMeals.reduce<Record<string, number>>((counts, meal) => {
    if (meal.slot === "dinner" && meal.recipeId && meal.date < request.startDate) {
      counts[meal.recipeId] = (counts[meal.recipeId] ?? 0) + 1;
    }
    return counts;
  }, {});
  const recipeById = new Map(request.recipes.map((recipe) => [recipe.id, recipe]));
  const rangeDinners = request.plannedMeals.filter((meal) => meal.slot === "dinner" && dateSet.has(meal.date));
  const preservedMeals = request.mode === "fill" || request.targetDate ? rangeDinners : rangeDinners.filter(meal => !dinnerNeedsMeal(request.dinnerAttendance?.[meal.date]));
  const occupiedDates = new Set(preservedMeals.map((meal) => meal.date));
  const openDates = dates.filter((date) => (!request.targetDate || date === request.targetDate) && !occupiedDates.has(date) && dinnerNeedsMeal(request.dinnerAttendance?.[date]));
  const existingRecipeIds = new Set(preservedMeals.map((meal) => meal.recipeId).filter((id): id is string => Boolean(id)));
  const fixedRecipeDinners: FixedRecipeDinner[] = preservedMeals.flatMap((meal) => {
    const recipe = meal.recipeId ? recipeById.get(meal.recipeId) : undefined;
    if (!recipe) return [];
    return [{
      key: `fixed:${meal.id}`,
      meal,
      recipe,
      category: classifyPlannedMeal(recipe, meal),
      quick: totalRecipeMinutes(recipe) > 0 && totalRecipeMinutes(recipe) < 30,
      historyCount: historyCounts[recipe.id] ?? 0,
      familiarPriority: familiarPriority(recipe, historyCounts[recipe.id] ?? 0),
      previousWeekRepeat: previousRecipeIds.has(recipe.id)
    }];
  });

  const targets = useUpTargets(request.useUpIngredients, request.ingredientAliases);
  const excludedRecipeIds = new Set(request.excludedRecipeIds ?? []);
  const eligibleRecipes = request.recipes.filter(
    (recipe) =>
      normalizeMealTypes(recipe.mealTypes).includes("dinner") &&
      request.recipeReactions?.[recipe.id] !== "not_again" &&
      !previousRecipeIds.has(recipe.id) &&
      !existingRecipeIds.has(recipe.id) &&
      !excludedRecipeIds.has(recipe.id)
  );
  const allCandidates = eligibleRecipes.flatMap((recipe) =>
    buildRecipeCandidates(
      recipe,
      targets,
      request.ingredientAliases,
      request.peopleCount,
      historyCounts[recipe.id] ?? 0,
      request.recipePreferenceScores?.[recipe.id] ?? 0
    )
  );
  const dateCompatibleCandidates = allCandidates.filter((candidate) =>
    openDates.some((date) => candidateAllowedForDate(candidate, date, request.dayNotes, request.dinnerAttendance))
  );
  return { openDates, preservedMeals, fixedRecipeDinners, targets, allCandidates, dateCompatibleCandidates };
}

// A pair must cover more foods than either dinner alone and fit on two eligible dates.
export function dinnerUseUpPage(request: AutoDinnerPlanRequest, page = 0) {
  type Choice = { keys: string[]; recipeIds: string[]; covered: string[]; missing: string[] };
  const first: Choice[] = [], choices: Choice[] = [];
  const dates = dateKeysBetween(request.startDate, request.endDate);
  if (!dates.length || !request.useUpIngredients.some(value => value.trim())) return { choices, page: 0, hasMore: false };
  const { openDates, targets, dateCompatibleCandidates } = dinnerPool(request, dates);
  const seen = new Set<string>();
  for (const option of rankedUseUpOptions(dateCompatibleCandidates, targets, 0)) {
    if (option.candidates.length > openDates.length) continue;
    const signature = JSON.stringify(option.candidates.map(c => c.recipe.id).sort());
    if (seen.has(signature)) continue;
    const placed = assignUseUpCandidatesToDates(option.candidates, openDates, request.dayNotes, request.dinnerAttendance);
    if (placed.length !== option.candidates.length) continue;
    const index = seen.size;
    seen.add(signature);
    if (index >= page * 2 + 2) return { choices, page, hasMore: true };
    if (index >= 2 && index < page * 2) continue;
    const choice = { keys: placed.map(row => row.candidate.key), recipeIds: placed.map(row => row.candidate.recipe.id),
      covered: targets.filter(t => option.coverage.includes(t.canonicalName)).map(t => t.displayName),
      missing: targets.filter(t => !option.coverage.includes(t.canonicalName)).map(t => t.displayName) };
    if (index < 2) first.push(choice);
    if (index >= page * 2) choices.push(choice);
  }
  // A household update can shorten the results while the user is browsing a later page.
  return choices.length ? { choices, page, hasMore: false } : { choices: first, page: 0, hasMore: seen.size > 2 };
}

export function buildAutoDinnerPlan(request: AutoDinnerPlanRequest): AutoDinnerPlanResult {
  const seed = request.variationSeed ?? 0;
  const dates = dateKeysBetween(request.startDate, request.endDate);
  const warnings: string[] = [];
  const emptySummary: AutoDinnerPlanSummary = {
    categoryTargets: categoryTargets(0),
    categoryCounts: emptyCategoryCounts(),
    quickTarget: 0,
    quickCount: 0,
    familiarTarget: 0,
    familiarCount: 0,
    recipeDinnerCount: 0
  };

  if (dates.length === 0) {
    return {
      startDate: request.startDate,
      endDate: request.endDate,
      mode: request.mode,
      entries: [],
      preservedDinners: [],
      summary: emptySummary,
      warnings: ["Choose a valid date range of no more than fourteen days."]
    };
  }

  const { openDates, preservedMeals, fixedRecipeDinners, targets, allCandidates, dateCompatibleCandidates } = dinnerPool(request, dates);
  const targetRecipeDinnerCount = fixedRecipeDinners.length + openDates.length;
  const plannedCategoryTargets = categoryTargets(targetRecipeDinnerCount);
  const quickTarget = Math.min(
    targetRecipeDinnerCount,
    targetRecipeDinnerCount <= 7 ? 2 : Math.ceil((targetRecipeDinnerCount * 2) / 7)
  );
  const familiarTarget = targetRecipeDinnerCount === 0 ? 0 : Math.ceil(targetRecipeDinnerCount / 7);
  const chosen = request.selectedUseUpKeys;
  const useUpCandidates = chosen
    ? chosen.flatMap(key => dateCompatibleCandidates.find(c => c.key === key && c.coveredUseUpIngredients.length) ?? [])
    : (rankedUseUpOptions(dateCompatibleCandidates, targets, seed)[0]?.candidates ?? []).slice(0, openDates.length);
  const pinnedSelections = assignUseUpCandidatesToDates(useUpCandidates, openDates, request.dayNotes, request.dinnerAttendance);
  if (chosen && (pinnedSelections.length !== chosen.length || new Set(useUpCandidates.map(c => c.recipe.id)).size !== chosen.length)) {
    return { startDate: request.startDate, endDate: request.endDate, mode: request.mode, entries: [], preservedDinners: [],
      summary: emptySummary, warnings: ["That combination no longer fits this plan. Choose another combination and build again."] };
  }
  const pinnedRecipeIds = new Set(pinnedSelections.map((selection) => selection.candidate.recipe.id));
  const pinnedDates = new Set(pinnedSelections.map((selection) => selection.date));
  const remainingDates = openDates.filter((date) => !pinnedDates.has(date));
  const regularCandidates = allCandidates
    .filter((candidate) => !pinnedRecipeIds.has(candidate.recipe.id))
    .map((candidate) => ({ ...candidate, extraSideIngredients: [], coveredUseUpIngredients: [] }));

  let beam: SearchState[] = [{
    selections: pinnedSelections,
    usedRecipeIds: new Set(pinnedRecipeIds)
  }];
  for (const date of remainingDates) {
    const expanded: SearchState[] = [];
    beam.forEach((state) => {
      const available = regularCandidates.filter(
        (candidate) =>
          !state.usedRecipeIds.has(candidate.recipe.id) &&
          candidateAllowedForDate(candidate, date, request.dayNotes, request.dinnerAttendance)
      );
      if (available.length === 0) {
        expanded.push(state);
        return;
      }
      available.forEach((candidate) => {
        expanded.push({
          selections: [...state.selections, { date, candidate, useUpChoice: false }],
          usedRecipeIds: new Set([...state.usedRecipeIds, candidate.recipe.id])
        });
      });
    });
    beam = expanded
      .map((state) => ({
        state,
        score: stateScore(state, fixedRecipeDinners, plannedCategoryTargets, quickTarget, familiarTarget, seed)
      }))
      .sort((left, right) => compareScore(left.score, right.score))
      .slice(0, 180)
      .map(({ state }) => state);
  }

  const selectedState = beam[0] ?? { selections: pinnedSelections, usedRecipeIds: pinnedRecipeIds };
  selectedState.selections = spaceSelectedDinners(selectedState.selections, request);
  const familiarOptions = [
    ...fixedRecipeDinners.map((dinner) => ({
      key: dinner.key,
      familiarPriority: dinner.familiarPriority,
      date: dinner.meal.date
    })),
    ...selectedState.selections.map((selection) => ({
      key: `generated:${selection.date}:${selection.candidate.key}`,
      familiarPriority: selection.candidate.familiarPriority,
      date: selection.date
    }))
  ]
    .filter((item) => item.familiarPriority > 0)
    .sort((a, b) => b.familiarPriority - a.familiarPriority || a.date.localeCompare(b.date));
  const familiarKeys = new Set(familiarOptions.slice(0, familiarTarget).map((item) => item.key));

  const entries = selectedState.selections
    .sort((a, b) => a.date.localeCompare(b.date))
    .map<AutoDinnerPlanEntry>((selection) => {
      const familiar = familiarKeys.has(`generated:${selection.date}:${selection.candidate.key}`);
      const coveredDisplays = selection.candidate.coveredUseUpIngredients.map(
        (canonicalName) => targets.find((target) => target.canonicalName === canonicalName)?.displayName ?? canonicalName
      );
      const reasons = [
        ...coveredDisplays.map((ingredient) => `Uses ${ingredient}`),
        selection.candidate.quick ? "Quick" : "",
        categoryLabels[selection.candidate.category],
        familiar ? "Familiar" : "Less used"
      ].filter(Boolean);
      return {
        date: selection.date,
        peopleCount: attendancePortions(request.dinnerAttendance?.[selection.date], request.peopleCount),
        recipeId: selection.candidate.recipe.id,
        selectedIngredientIds: selection.candidate.selectedIngredientIds,
        extraSideIngredients: selection.useUpChoice ? selection.candidate.extraSideIngredients.map(ingredient => ({ ...ingredient,
          quantity: typeof ingredient.quantity === "number" ? ingredient.quantity * attendancePortions(request.dinnerAttendance?.[selection.date], request.peopleCount) / Math.max(0.25, request.peopleCount) : undefined })) : [],
        category: selection.candidate.category,
        quick: selection.candidate.quick,
        familiar,
        lessUsed: !familiar,
        coveredUseUpIngredients: coveredDisplays,
        reasons
      };
    });

  const preservedDinners = preservedMeals.map<AutoDinnerPreservedDinner>((meal) => {
    const fixed = fixedRecipeDinners.find((dinner) => dinner.meal.id === meal.id);
    return {
      meal,
      category: fixed?.category,
      quick: fixed?.quick ?? false,
      familiar: fixed ? familiarKeys.has(fixed.key) : false,
      previousWeekRepeat: fixed?.previousWeekRepeat ?? false
    };
  });
  const categoryCounts = emptyCategoryCounts();
  fixedRecipeDinners.forEach((dinner) => { categoryCounts[dinner.category] += 1; });
  entries.forEach((entry) => { categoryCounts[entry.category] += 1; });
  const quickCount = fixedRecipeDinners.filter((dinner) => dinner.quick).length + entries.filter((entry) => entry.quick).length;
  const familiarCount = Math.min(familiarTarget, familiarOptions.length);
  const recipeDinnerCount = fixedRecipeDinners.length + entries.length;
  const summary: AutoDinnerPlanSummary = {
    categoryTargets: plannedCategoryTargets,
    categoryCounts,
    quickTarget,
    quickCount,
    familiarTarget,
    familiarCount,
    recipeDinnerCount
  };

  if (openDates.length === 0) warnings.push("Every dinner date in this range is already planned.");
  if (entries.length < openDates.length) {
    warnings.push(`Only ${entries.length} of ${openDates.length} open dinner slots could be filled without repeating a recipe.`);
  }
  fixedRecipeDinners.filter((dinner) => dinner.previousWeekRepeat).forEach((dinner) => {
    warnings.push(`${dinner.recipe.title} is preserved but was also planned during the previous seven days.`);
  });
  targetCategories.forEach((category) => {
    if (categoryCounts[category] !== plannedCategoryTargets[category]) {
      warnings.push(
        `Target ${plannedCategoryTargets[category]} ${metricLabel(category)}; this plan has ${categoryCounts[category]}.`
      );
    }
  });
  if (quickCount < quickTarget) warnings.push(`Target ${quickTarget} quick meals; this plan has ${quickCount}.`);
  if (familiarCount < familiarTarget) {
    warnings.push(`Target ${familiarTarget} familiar meals; only ${familiarCount} are available from tags or planning history.`);
  }
  if (categoryCounts.other > 0) warnings.push(`${categoryCounts.other} dinner could not be assigned to the requested meal groups.`);
  const coveredTargetNames = new Set(entries.flatMap((entry) => entry.coveredUseUpIngredients.map((name) =>
    canonicalizeIngredientName(name, request.ingredientAliases).canonicalName
  )));
  const uncoveredTargets = targets.filter((target) => !coveredTargetNames.has(target.canonicalName));
  if (uncoveredTargets.length > 0) {
    warnings.push(`No eligible use-up match for: ${uncoveredTargets.map((target) => target.displayName).join(", ")}.`);
  }

  return {
    startDate: request.startDate,
    endDate: request.endDate,
    mode: request.mode,
    entries,
    preservedDinners,
    summary,
    warnings: Array.from(new Set(warnings))
  };
}
