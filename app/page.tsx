"use client";

import { RecipeInboxPanel } from "@/components/recipe-inbox";
import { CookingView } from "@/components/cooking-view";
import { useRecipeVerification, VerificationSummary } from "@/components/recipe-verification";
import { captureFromLocation, cleanCaptureLocation, deviceInboxChanged, householdInboxSignal, inboxMatches, listenForRecipeSender, readDeviceInbox, senderReceipt, setDeviceLink, readRecipePage, recipeLink, type RecipeInbox } from "@/lib/recipe-inbox";

import {
  CalendarDays,
  Camera,
  Check,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  CircleOff,
  Clock,
  Clipboard,
  Copy,
  Crop,
  Download,
  Eye,
  EyeOff,
  Heart,
  ImagePlus,
  Link,
  ListChecks,
  Loader2,
  MoreHorizontal,
  Minus,
  Merge,
  Move,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  RotateCw,
  Search,
  Settings,
  ShoppingCart,
  Sparkles,
  Star,
  Tags,
  Trash2,
  Users,
  Wand2,
  X
} from "lucide-react";
import {
  type ClipboardEvent as ReactClipboardEvent,
  type DragEvent,
  type FormEvent,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState
} from "react";
import {
  addDays,
  canonicalizeIngredientName,
  cleanOcrRecipeText,
  commonExtraItemsForProfile,
  commonExtraUsageForProfile,
  dueOccasionalItems,
  occasionalItemsForProfile,
  updateOccasionalItems,
  createId,
  defaultCommonExtraItems,
  draftToRecipe,
  draftFromOcrText,
  formatDateKey,
  generateShoppingList,
  groceryCategories,
  inferCategory,
  inferRecipeMealTypes,
  itemsForAsdaHelper,
  labelMealSlot,
  labelRecipeMealType,
  mealSlots,
  normalizeIngredientAliasKey,
  normalizeMealTypes,
  normalizeSuppressedAutomaticTags,
  normalizeUnit,
  parseIngredientLine,
  parseRecipeText,
  plannedChoiceIds,
  parseTags,
  recipeToDraft,
  seedState,
  shoppingItemCategoryKey,
  shoppingListIncludesExtra,
  startOfWeek,
  standardIngredientUnits,
  totalRecipeMinutes,
  updateCommonExtraProfileChoices,
  type AsdaProductSelection,
  type AppState,
  type GroceryCategory,
  type ImportDraft,
  type Ingredient,
  type IngredientRole,
  type PlannedRecipePortions,
  plannedRecipeIngredients,
  cookingQuantity,
  type MealSlot,
  type OccasionalItem,
  type Recipe,
  type RecipePopularitySummary,
  type RecipeReaction,
  type RecipeVisibility,
  type ShoppingListItem,
  type StoreShoppingStatus
} from "@/lib/domain";
import {
  buildAutoDinnerPlan,
  type AutoDinnerPlanEntry,
  type AutoDinnerPlanMode,
  type AutoDinnerPlanResult,
  type DinnerCategory
} from "@/lib/dinner-planner";
import { installAutoAddedRecipePack } from "@/lib/auto-added-recipes";
import { installAutoAddedRecipePackV2 } from "@/lib/auto-added-recipes-v2";
import { installAutoAddedRecipePackV3 } from "@/lib/auto-added-recipes-v3";
import { installAutoAddedLunchPack } from "@/lib/auto-added-lunch-recipes";
import { installReviewedCookbookPack } from "@/lib/reviewed-cookbook-recipes";
import { upgradeSavedRecipeOptions } from "@/lib/saved-recipe-options";
import { installGreenRoastingTinRecipePack } from "@/lib/green-roasting-tin-recipes";
import { catalogRecipeForHousehold, recipeForCatalog, shouldReplaceRecipeWithCatalog, mergeEditedRecipe } from "@/lib/recipe-sync";
import { getSupabaseClient } from "@/lib/supabase-client";
import { readJournal, writeJournal } from "@/lib/sync-journal";
import type { User } from "@supabase/supabase-js";
import { AccountAccess } from "@/components/AccountAccess";
import { HouseholdSync, jsonState, same, mergeHousehold, type Checkpoint, type Snapshot, type ConflictDetail } from "@/lib/household-sync";
import { RecipeFilterControls } from "@/components/recipe-filter-controls";
import { RecipeTagEditor } from "@/components/recipe-tag-editor";
import { RecipeTagCleanup } from "@/components/recipe-tag-cleanup";
import { addRecipeTags, cleanRecipeTags, customRecipeTags, displayRecipeTags, preferenceTags, recipeSearchText, sourceTags, type TagDecisions } from "@/lib/recipe-tags";
import { emptyRecipeFilters, hasRecipeFilters, matchesRecipeFilters, type RecipeFilters } from "@/lib/recipe-filters";
import { GuidedShopView, KitchenReview, ShopDatesEditor, ShopReviewActions, SupplyCheckList, HouseholdDinersEditor } from "@/components/guided-shop";
import { SnackSelections } from "@/components/snack-selections";
import { MealIngredientChoices } from "@/components/meal-ingredient-choices";
import { addLeftoverMeal } from "@/lib/guided-planning";
import { assignSnackGroup, defaultSnackGroups, snackColumn } from "@/lib/snacks";
import { BatchRecipeGroups } from "@/components/batch-recipe-groups";
import { BatchExtras } from "@/components/batch-extras";
import { createManualShoppingItemFromLine, oldestShoppingAddFirst } from "@/lib/shopping-extras";
import { withdrawKitchenExtra, reconcileKitchenShopping, addedShopExtras, isKitchenExtra, completeGuidedShop, attendanceForSlot, attendancePortions, changeDiners, changeShopDates, createShop, defaultAttendance, dinnerNeedsMeal, migrateGuidedState, recipeAllowedForDinner, removeMealFromPlan, requiredShopItems, requirementSignature, resolveShop, supplyRequirement, scaleMealPortions, shopDates, finalizeGuidedList, nextKitchenReview, setBasketItem } from "@/lib/guided-shop";
import type { DinnerAttendance, GuidedShop, SupplyCheck } from "@/lib/domain";
import { ingredientIncludedInShopping } from "@/lib/domain";
import { draftStorageKey, readDraftArchive, upsertDraftArchive, reviewRecipe, applyReviewSuggestion, acknowledgeReviewIssues, ingredientReviewFields, type ReviewIssue, type SavedRecipeDraft } from "@/lib/recipe-review";
import { completedTotalMinutes } from "@/lib/domain";
import { actionableImportWarnings } from "@/lib/recipe-review";
import { RecipeSaveDialog } from "@/components/recipe-save-dialog";
import { ShoppingIngredientEditor } from "@/components/shopping-ingredient-editor";
import { changeShoppingMatch, correctShoppingIngredients } from "@/lib/guided-shop";
import { ShoppingMatchDialog } from "@/components/shopping-match-dialog";
import { WeeklyDinerSettings } from "@/components/weekly-diner-settings";
import { planningDefaultsForDates, recipeAllowedForState, refreshDinerPortions, weekdayForDate } from "@/lib/guided-shop";

type View = "guided" | "planner" | "recipes" | "add" | "shopping" | "settings";
type ImportMode = "manual" | "paste" | "url" | "photo";
type SyncStatus = "local" | "loading" | "saving" | "saved" | "offline" | "error";
type MealPickerGroup = MealSlot | "all";
type RecipeGroupFilter = MealSlot | "all";
type PhotoCropMode = "whole" | "ingredients" | "method";
const photoFormats = "image/*,image/heic,image/heif,.heic,.heif";
type MobilePlannerMode = "overview" | "day";
type CloudHouseholdRole = "owner" | "editor" | "viewer";
type CloudHousehold = {
  id: string;
  name: string;
  role: CloudHouseholdRole;
};
type AsdaHelperQueueItem = {
  itemId: string;
  shoppingKey: string;
  statusKey: string;
  name: string;
  canonicalName?: string;
  displayQuantity: string;
  quantity?: number;
  unit?: string;
  requiredQuantity?: number;
  requiredUnit?: string;
  category: GroceryCategory;
  sourceMeals: string[];
  sourceIngredients?: string[];
  avoidTerms?: string[];
  savedProductUrl: string;
  savedProductName?: string;
  savedPackSizeText?: string;
  savedPackQuantity?: number;
  savedPackUnit?: string;
  searchUrl: string;
  status?: StoreShoppingStatus;
};
type AsdaHelperQueue = {
  version: 1;
  householdId?: string;
  createdAt: string;
  sourceUrl: string;
  rangeStartDate: string;
  rangeEndDate: string;
  items: AsdaHelperQueueItem[];
};
type AsdaHelperExtensionMessage = {
  source?: string;
  type?: string;
  payload?: {
    itemId?: string;
    shoppingKey?: string;
    statusKey?: string;
    productUrl?: string;
    productName?: string;
    packSizeText?: string;
    packQuantity?: number;
    packUnit?: string;
    status?: StoreShoppingStatus;
  };
};
type AsdaHelperWindow = Window & {
  __WEEKWISE_ASDA_QUEUE__?: AsdaHelperQueue;
};
type UseUpTarget = {
  name: string;
  canonicalName: string;
};
type UseUpSuggestion = {
  recipeIds: string[];
  coveredIngredients: string[];
  missingIngredients: string[];
  extraIngredientCount: number;
  favoriteCount: number;
  preferenceScore: number;
};
type AutoPlanPreviewRow = {
  portions?: PlannedRecipePortions;
  key: string;
  date: string;
  title: string;
  recipeId?: string;
  detail?: string;
  badges: string[];
  preserved: boolean;
  entry?: AutoDinnerPlanEntry;
};

const storageKey = "weekwise-meal-planner-v1";
const backupStorageKey = "weekwise-meal-planner-cloud-backup-v1";
const activeHouseholdStoragePrefix = "weekwise-active-household-v1";
const localReactionStorageKey = "weekwise-recipe-reactions-local-v1";
const asdaHelperAppSource = "weekwise-meal-planner";
const asdaHelperExtensionSource = "weekwise-asda-helper-extension";
const asdaHelperQueueElementId = "weekwise-asda-helper-queue";
const recipeImageBucket = "recipe-images";
const recipeImageSignedUrlSeconds = 60 * 60 * 24 * 7;

const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short"
});

const mobileWeekdayFormatter = new Intl.DateTimeFormat("en-GB", { weekday: "short" });
const mobileDayFormatter = new Intl.DateTimeFormat("en-GB", { day: "numeric" });
const mobileWeekFormatter = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });

const dinnerCategoryLabels: Record<DinnerCategory, string> = {
  vegetarian: "Vegetarian",
  chicken: "Chicken",
  fish: "Fish",
  "pork-beef": "Pork/beef",
  other: "Other"
};

const recipeReactionLabels: Record<RecipeReaction, string> = {
  love: "Love it",
  like: "Like it",
  okay: "It's okay",
  not_again: "Not again"
};

function recipePopularityCopy(popularity?: RecipePopularitySummary) {
  if (!popularity || popularity.ratingCount < 3) return "New to ratings";
  const positiveCount = popularity.loveCount + popularity.likeCount;
  return `${positiveCount} of ${popularity.ratingCount} positive across ${popularity.householdCount} household${popularity.householdCount === 1 ? "" : "s"}`;
}

const legacyBroadShoppingNames: Record<string, string[]> = {
  onion: ["red onion", "white onion"],
  pepper: ["red pepper", "yellow pepper", "green pepper"],
  pasta: ["tortelloni", "spaghetti", "penne", "fusilli", "tagliatelle", "linguine"],
  rice: ["basmati rice", "long grain rice", "jasmine rice", "flat rice noodles", "rice noodles"]
};

function isBundledGlobalRecipe(recipeId: string) {
  return (
    recipeId === "recipe_lentil_ragu" ||
    recipeId === "recipe_traybake" ||
    recipeId === "recipe_oats" ||
    recipeId.startsWith("auto_recipe_") ||
    recipeId.startsWith("auto_recipe_v2_") ||
    recipeId.startsWith("green_tin_recipe_")
  );
}

function hydrateRecipe(recipe: Recipe): Recipe {
  return upgradeSavedRecipeOptions({
    ...recipe,
    visibility: recipe.visibility ?? "global",
    mealTypes: normalizeMealTypes(recipe.mealTypes, inferRecipeMealTypes(recipe)[0]),
    ingredients: recipe.ingredients.map((ingredient) => {
      const suggestedShoppingName = canonicalizeIngredientName(ingredient.name).canonicalName;
      const storedShoppingName = normalizeIngredientAliasKey(ingredient.canonicalName ?? "");
      const shouldUpgradeBroadName = legacyBroadShoppingNames[storedShoppingName]?.includes(suggestedShoppingName) ?? false;

      return {
        ...ingredient,
        unit: normalizeUnit(ingredient.unit),
        canonicalName: shouldUpgradeBroadName ? suggestedShoppingName : storedShoppingName || suggestedShoppingName,
        needsReview: ingredient.needsReview ?? ingredient.confidence === "low",
        role: ingredient.role === "optional" || ingredient.role === "side" ? ingredient.role : "required"
      };
    }),
    source: recipe.source ?? recipe.sourceUrl,
    suppressedAutoTags: normalizeSuppressedAutomaticTags(recipe.suppressedAutoTags)
  });
}

function hydratePlannedMeal(
  meal: AppState["plannedMeals"][number],
  defaultPeople: number,
  recipes: Recipe[]
): AppState["plannedMeals"][number] {
  const parsedPeopleCount = Number(meal.peopleCount);
  const peopleCount = Number.isFinite(parsedPeopleCount) ? Math.max(0, parsedPeopleCount) : defaultPeople;
  const recipe = meal.recipeId ? recipes.find((item) => item.id === meal.recipeId) : undefined;
  const selectedIngredientIds = Array.isArray(meal.selectedIngredientIds)
    ? meal.selectedIngredientIds.filter((id): id is string => typeof id === "string")
    : [];
  const selectedIdSet = new Set(selectedIngredientIds);
  const migratedRecipeSides = (recipe?.ingredients ?? [])
    .filter((ingredient) => ingredient.role === "side" && selectedIdSet.has(ingredient.id))
    .map((ingredient) => ({
      ...ingredient,
      id: `planned_side_${meal.id}_${ingredient.id}`,
      quantity:
        typeof ingredient.quantity === "number"
          ? ingredient.quantity * (peopleCount / Math.max(1, recipe?.servings ?? 1))
          : undefined,
      role: "side" as const
    }));
  const storedSides = Array.isArray(meal.extraSideIngredients)
    ? meal.extraSideIngredients
        .filter((ingredient) => ingredient && typeof ingredient.name === "string" && ingredient.name.trim())
        .map((ingredient) => ({
          ...ingredient,
          role: "side" as const,
          category: ingredient.category || inferCategory(ingredient.name),
          canonicalName: ingredient.canonicalName || canonicalizeIngredientName(ingredient.name).canonicalName
        }))
    : [];
  const storedSideIds = new Set(storedSides.map((ingredient) => ingredient.id));

  return {
    ...meal,
    peopleCount,
    manualTitle: meal.manualTitle?.trim() || undefined,
    selectedIngredientIds: recipe ? plannedChoiceIds(recipe.ingredients, selectedIngredientIds) : selectedIngredientIds,
    extraSideIngredients: [
      ...storedSides,
      ...migratedRecipeSides.filter((ingredient) => !storedSideIds.has(ingredient.id))
    ]
  };
}

function hydrateState(value: unknown): AppState {
  const parsed = (value ?? {}) as Partial<AppState>;
  const seeded = seedState();
  const hydratedRecipes = (parsed.recipes ?? seeded.recipes).map(hydrateRecipe);
  const installedPackV1 = installAutoAddedRecipePack(hydratedRecipes, parsed.installedRecipePacks ?? []);
  const installedPackV2 = installAutoAddedRecipePackV2(installedPackV1.recipes, installedPackV1.installedRecipePacks);
  const installedCookbookPack = installGreenRoastingTinRecipePack(
    installedPackV2.recipes,
    installedPackV2.installedRecipePacks
  );
  const installedPackV3 = installAutoAddedRecipePackV3(installedCookbookPack.recipes, installedCookbookPack.installedRecipePacks);
  const installedLunchPack = installAutoAddedLunchPack(installedPackV3.recipes, installedPackV3.installedRecipePacks);
  const installedReviewedPack = installReviewedCookbookPack(installedLunchPack.recipes, installedLunchPack.installedRecipePacks);
  const recipes = installedReviewedPack.recipes.map(hydrateRecipe);
  const currentWeekStart = formatDateKey(startOfWeek(new Date()));
  const legacyManualItemRangeKey = shoppingRangeKeyForRange({
    startDate: currentWeekStart,
    endDate: formatDateKey(addDays(new Date(`${currentWeekStart}T12:00:00`), 6))
  });

  return migrateGuidedState({
    ...seeded,
    ...parsed,
    recipes,
    installedRecipePacks: installedReviewedPack.installedRecipePacks,
    plannedMeals: (parsed.plannedMeals ?? seeded.plannedMeals)
      .map((meal) => hydratePlannedMeal(meal, parsed.settings?.defaultPeople ?? seeded.settings.defaultPeople, recipes))
      .filter((meal) => meal.recipeId || meal.manualTitle),
    dayNotes: parsed.dayNotes ?? {},
    useUpIngredients: Array.isArray(parsed.useUpIngredients) ? parsed.useUpIngredients.filter((item): item is string => typeof item === "string") : [],
    settings: {
      ...seeded.settings,
      ...parsed.settings,
      ingredientAliases: parsed.settings?.ingredientAliases ?? {},
      shoppingNameVariants: parsed.settings?.shoppingNameVariants ?? {},
      shoppingCategoryOverrides: parsed.settings?.shoppingCategoryOverrides ?? {},
      commonExtraItems: Array.isArray(parsed.settings?.commonExtraItems) ? parsed.settings.commonExtraItems : [...defaultCommonExtraItems],
      commonExtraProfiles:
        parsed.settings?.commonExtraProfiles && typeof parsed.settings.commonExtraProfiles === "object"
          ? parsed.settings.commonExtraProfiles
          : {}
    },
    shoppingChecks: parsed.shoppingChecks ?? {},
    hiddenShoppingItems: parsed.hiddenShoppingItems ?? {},
    manualShoppingItems: (parsed.manualShoppingItems ?? []).map((item) => ({
      ...item,
      ...(!isKitchenExtra(item.id) ? { shoppingRangeKey: item.shoppingRangeKey ?? legacyManualItemRangeKey } : {}),
      category: item.category === "Other" ? inferCategory(item.name) : item.category
    })),
    asdaProductLinks: parsed.asdaProductLinks ?? {},
    asdaProductSelections: parsed.asdaProductSelections ?? {},
    asdaShoppingStatus: parsed.asdaShoppingStatus ?? {}
  }, currentWeekStart, formatDateKey(addDays(new Date(`${currentWeekStart}T12:00:00`), 6)));
}

function loadState(): AppState {
  if (typeof window === "undefined") return seedState();
  try {
    const stored = window.localStorage.getItem(storageKey);
    if (!stored) return hydrateState(seedState());
    return hydrateState(JSON.parse(stored));
  } catch {
    return hydrateState(seedState());
  }
}

function writeLocalStorage(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function emptyDraft(): ImportDraft {
  return {
    id: createId("draft"),
    title: "",
    servings: 4,
    mealTypes: ["dinner"],
    tags: [],
    visibility: "household",
    ingredients: [
      {
        id: createId("ing"),
        name: "",
        quantity: undefined,
        unit: "",
        category: "Other",
        canonicalName: "",
        confidence: "medium",
        role: "required"
      }
    ],
    instructions: [""],
    source: "",
    suppressedAutoTags: [],
    warnings: [],
    importedFrom: "manual"
  };
}

function classNames(...values: Array<string | false | undefined>) {
  return values.filter(Boolean).join(" ");
}

function normalizeDateRange(startDate: string, endDate: string) {
  return startDate <= endDate ? { startDate, endDate } : { startDate: endDate, endDate: startDate };
}

function dateRangeDates(startDate: string, dayCount: number) {
  const start = new Date(`${startDate}T12:00:00`);
  return Array.from({ length: dayCount }, (_, index) => addDays(start, index));
}

function shoppingHiddenPrefixForRange(range: ReturnType<typeof normalizeDateRange>) {
  return `${range.startDate}__${range.endDate}__`;
}

function shoppingRangeKeyForRange(range: ReturnType<typeof normalizeDateRange>) {
  return `${range.startDate}__${range.endDate}`;
}

function shoppingHiddenItemKey(range: ReturnType<typeof normalizeDateRange>, itemId: string) {
  return `${shoppingHiddenPrefixForRange(range)}${itemId}`;
}

function storeStatusPrefixForRange(range: ReturnType<typeof normalizeDateRange>) {
  return `asda__${range.startDate}__${range.endDate}__`;
}

function storeStatusItemKey(range: ReturnType<typeof normalizeDateRange>, itemId: string) {
  return `${storeStatusPrefixForRange(range)}${itemId}`;
}

function parseNumberInput(value: string) {
  if (value.trim() === "") return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}


function shoppingPreferenceKey(item: Pick<ShoppingListItem, "name">) {
  return item.name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function asdaSearchUrl(item: ShoppingListItem) {
  return `https://groceries.asda.com/search/${encodeURIComponent(item.name.trim())}`;
}

function asdaAvoidTerms(item: Pick<ShoppingListItem, "canonicalName" | "name">) {
  const canonicalName = canonicalizeIngredientName(item.canonicalName || item.name).canonicalName;
  const avoidTermsByName: Record<string, string[]> = {
    "tomato puree": ["cherry tomato", "cherry tomatoes", "chopped tomato", "chopped tomatoes", "tinned tomato", "passata", "ketchup"],
    "chopped tomatoes": ["cherry tomato", "cherry tomatoes", "tomato puree", "tomato paste", "ketchup"],
    "cherry tomatoes": ["chopped tomato", "chopped tomatoes", "tomato puree", "tomato paste", "tinned tomato", "canned tomato"],
    onion: ["spring onion", "spring onions", "pickled onion", "onion rings"],
    "red onion": ["spring onion", "white onion", "pickled onion", "onion rings"],
    "white onion": ["spring onion", "red onion", "pickled onion", "onion rings"],
    "spring onion": ["red onion", "white onion", "brown onion", "yellow onion", "pickled onion"],
    potato: ["sweet potato", "sweet potatoes", "crisps", "chips", "waffles"],
    "sweet potato": ["white potato", "new potato", "baby potato", "crisps", "chips"],
    milk: ["milk chocolate", "milkshake"],
    pasta: ["pasta sauce", "ready meal"],
    tortelloni: ["dried pasta", "pasta sauce", "ready meal"],
    spaghetti: ["pasta sauce", "ready meal"],
    penne: ["pasta sauce", "ready meal"],
    fusilli: ["pasta sauce", "ready meal"],
    rice: ["rice pudding", "rice cakes"],
    stock: ["gravy", "soup"]
  };

  return avoidTermsByName[canonicalName] ?? [];
}

const approximateProduceWeightGrams: Record<string, number> = {
  apple: 150,
  banana: 120,
  broccoli: 350,
  carrot: 80,
  courgette: 200,
  cucumber: 300,
  lemon: 100,
  lime: 70,
  onion: 150,
  "red onion": 150,
  "white onion": 150,
  pepper: 160,
  potato: 175,
  "sweet potato": 250
};

type PurchaseQuantity = { quantity: number; family: "mass" | "volume" | "count"; unit: "g" | "ml" | "item" };

function comparablePurchaseQuantity(quantity?: number, unit?: string): PurchaseQuantity | null {
  if (typeof quantity !== "number" || !Number.isFinite(quantity) || quantity <= 0) return null;
  const normalizedUnit = normalizeUnit(unit);

  if (normalizedUnit === "kg") return { quantity: quantity * 1000, family: "mass", unit: "g" };
  if (normalizedUnit === "g") return { quantity, family: "mass", unit: "g" };
  if (normalizedUnit === "l") return { quantity: quantity * 1000, family: "volume", unit: "ml" };
  if (normalizedUnit === "ml") return { quantity, family: "volume", unit: "ml" };
  if (!normalizedUnit || ["item", "pack", "can", "jar", "bottle", "bunch", "head"].includes(normalizedUnit)) {
    return { quantity, family: "count", unit: "item" };
  }

  return null;
}

function formatPackQuantity(quantity: number, unit: string) {
  if (unit === "g" && quantity >= 1000) return `${Number((quantity / 1000).toFixed(2))} kg`;
  if (unit === "ml" && quantity >= 1000) return `${Number((quantity / 1000).toFixed(2))} l`;
  return `${Number(quantity.toFixed(2))} ${unit}`;
}

function asdaPurchaseSummary(item: ShoppingListItem, selection?: AsdaProductSelection) {
  if (!selection) return null;
  const required = comparablePurchaseQuantity(item.quantity, item.unit);
  const offered = comparablePurchaseQuantity(selection.packQuantity, selection.packUnit);
  if (!required || !offered) return null;

  let comparableRequired = required;
  let estimated = false;
  if (required.family !== offered.family) {
    const canonicalName = canonicalizeIngredientName(item.canonicalName || item.name).canonicalName;
    const approximateWeight = approximateProduceWeightGrams[canonicalName];
    if (required.family !== "count" || offered.family !== "mass" || !approximateWeight) return null;
    comparableRequired = { quantity: required.quantity * approximateWeight, family: "mass", unit: "g" };
    estimated = true;
  }

  const packCount = Math.max(1, Math.ceil(comparableRequired.quantity / offered.quantity));
  const packSize = selection.packSizeText?.trim() || formatPackQuantity(offered.quantity, offered.unit);
  return {
    packCount,
    display: `${packCount} x ${packSize}`,
    estimated
  };
}

const builtInShoppingNameVariantGroups: Record<string, string[]> = {
  onion: ["onion", "red onion", "white onion", "spring onion"],
  potato: ["potato", "new potato", "baby potato", "sweet potato"],
  tomato: ["tomato", "cherry tomatoes", "chopped tomatoes", "tomato puree", "passata"],
  pepper: ["pepper", "red pepper", "yellow pepper", "green pepper"],
  chicken: ["chicken", "chicken breast", "chicken thigh"],
  mince: ["beef mince", "pork mince", "turkey mince"],
  milk: ["milk", "semi skimmed milk", "whole milk", "skimmed milk"],
  pasta: ["pasta", "tortelloni", "spaghetti", "penne", "fusilli", "tagliatelle", "linguine"],
  noodles: ["noodles", "flat rice noodles", "rice noodles", "egg noodles", "udon noodles"],
  rice: ["rice", "basmati rice", "long grain rice", "jasmine rice"]
};

function shoppingNameVariantGroupKey(...names: string[]) {
  const normalizedNames = names.map(normalizeIngredientAliasKey).filter(Boolean);
  const matchingGroup = Object.entries(builtInShoppingNameVariantGroups).find(([, variants]) =>
    normalizedNames.some((name) => variants.includes(name))
  );
  return matchingGroup?.[0] ?? normalizedNames[0] ?? "other";
}

function shoppingNameVariants(
  name: string,
  ingredientAliases: Record<string, string>,
  savedVariantGroups: Record<string, string[]>
) {
  const canonicalName = canonicalizeIngredientName(name, ingredientAliases).canonicalName;
  const groupKey = shoppingNameVariantGroupKey(name, canonicalName);
  const variants = [canonicalName, ...(builtInShoppingNameVariantGroups[groupKey] ?? []), ...(savedVariantGroups[groupKey] ?? [])]
    .map(normalizeIngredientAliasKey)
    .filter(Boolean);

  return Array.from(new Set(variants));
}

function aliasKeysForIngredientName(name: string) {
  const normalizedName = normalizeIngredientAliasKey(name);
  const simpleSingular = normalizedName.replace(/\b([a-z]{4,})s\b/g, "$1");
  return Array.from(new Set([normalizedName, simpleSingular].filter(Boolean)));
}

function useUpTargets(values: string[], ingredientAliases: Record<string, string>): UseUpTarget[] {
  const targets = values
    .flatMap((value) => value.split(/[,;\n]+/))
    .map((name) => name.trim())
    .filter(Boolean)
    .map((name) => ({
      name,
      canonicalName: canonicalizeIngredientName(name, ingredientAliases).canonicalName
    }))
    .filter((target) => target.canonicalName && target.canonicalName !== "other");

  return targets.filter(
    (target, index) => targets.findIndex((candidate) => candidate.canonicalName === target.canonicalName) === index
  );
}

function useUpNamesMatch(targetName: string, recipeIngredientName: string) {
  if (targetName === recipeIngredientName) return true;

  const interchangeableGroups = [
    new Set(["onion", "red onion", "white onion"]),
    new Set(["pepper", "red pepper", "yellow pepper", "green pepper"])
  ];

  return interchangeableGroups.some((group) => group.has(targetName) && group.has(recipeIngredientName));
}

function suggestUseUpRecipes(
  recipes: Recipe[],
  values: string[],
  ingredientAliases: Record<string, string>,
  recipeReactions: Record<string, RecipeReaction>,
  recipePreferenceScores: Record<string, number>
): { targets: UseUpTarget[]; suggestions: UseUpSuggestion[] } {
  const targets = useUpTargets(values, ingredientAliases);
  if (targets.length === 0) return { targets, suggestions: [] };

  const recipeMatches = recipes
    .filter((recipe) => recipeReactions[recipe.id] !== "not_again")
    .map((recipe) => {
      const ingredientNames = recipe.ingredients.map((ingredient) =>
        canonicalizeIngredientName(ingredient.canonicalName || ingredient.name, ingredientAliases).canonicalName
      );
      const coveredIngredients = targets
        .filter((target) => ingredientNames.some((ingredientName) => useUpNamesMatch(target.canonicalName, ingredientName)))
        .map((target) => target.canonicalName);

      return {
        recipe,
        coveredIngredients,
        extraIngredientCount: Math.max(0, recipe.ingredients.length - coveredIngredients.length)
      };
    })
    .filter((match) => match.coveredIngredients.length > 0)
    .sort(
      (a, b) =>
        b.coveredIngredients.length - a.coveredIngredients.length ||
        a.extraIngredientCount - b.extraIngredientCount ||
        (recipePreferenceScores[b.recipe.id] ?? 0) - (recipePreferenceScores[a.recipe.id] ?? 0) ||
        Number(b.recipe.favorite) - Number(a.recipe.favorite)
    )
    .slice(0, 80);

  const plans: UseUpSuggestion[] = recipeMatches.map((match) => ({
    recipeIds: [match.recipe.id],
    coveredIngredients: match.coveredIngredients,
    missingIngredients: targets
      .filter((target) => !match.coveredIngredients.includes(target.canonicalName))
      .map((target) => target.canonicalName),
    extraIngredientCount: match.extraIngredientCount,
    favoriteCount: Number(match.recipe.favorite),
    preferenceScore: recipePreferenceScores[match.recipe.id] ?? 0
  }));

  for (let firstIndex = 0; firstIndex < recipeMatches.length; firstIndex += 1) {
    for (let secondIndex = firstIndex + 1; secondIndex < recipeMatches.length; secondIndex += 1) {
      const first = recipeMatches[firstIndex];
      const second = recipeMatches[secondIndex];
      const coveredIngredients = Array.from(new Set([...first.coveredIngredients, ...second.coveredIngredients]));

      if (coveredIngredients.length <= Math.max(first.coveredIngredients.length, second.coveredIngredients.length)) continue;

      plans.push({
        recipeIds: [first.recipe.id, second.recipe.id],
        coveredIngredients,
        missingIngredients: targets
          .filter((target) => !coveredIngredients.includes(target.canonicalName))
          .map((target) => target.canonicalName),
        extraIngredientCount: first.extraIngredientCount + second.extraIngredientCount,
        favoriteCount: Number(first.recipe.favorite) + Number(second.recipe.favorite),
        preferenceScore: (recipePreferenceScores[first.recipe.id] ?? 0) + (recipePreferenceScores[second.recipe.id] ?? 0)
      });
    }
  }

  plans.sort((a, b) => {
    const aComplete = Number(a.missingIngredients.length === 0);
    const bComplete = Number(b.missingIngredients.length === 0);
    return (
      bComplete - aComplete ||
      b.coveredIngredients.length - a.coveredIngredients.length ||
      a.recipeIds.length - b.recipeIds.length ||
      a.extraIngredientCount - b.extraIngredientCount ||
      b.preferenceScore - a.preferenceScore ||
      b.favoriteCount - a.favoriteCount
    );
  });

  const uniquePlans = plans.filter((plan, index) => {
    const key = plan.recipeIds.slice().sort().join("|");
    return plans.findIndex((candidate) => candidate.recipeIds.slice().sort().join("|") === key) === index;
  });

  return { targets, suggestions: uniquePlans.slice(0, 3) };
}

function normalizeStoreUrl(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return "";
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function publishAsdaHelperQueue(queue: AsdaHelperQueue) {
  if (typeof window === "undefined") return;

  (window as AsdaHelperWindow).__WEEKWISE_ASDA_QUEUE__ = queue;

  let queueElement = document.getElementById(asdaHelperQueueElementId) as HTMLScriptElement | null;
  if (!queueElement) {
    queueElement = document.createElement("script");
    queueElement.id = asdaHelperQueueElementId;
    queueElement.type = "application/json";
    queueElement.hidden = true;
    document.body.append(queueElement);
  }

  queueElement.textContent = JSON.stringify(queue);
}

function syncAsdaHelperItemStatus(itemId: string, statusKey: string, status?: StoreShoppingStatus) {
  if (typeof window === "undefined") return;
  window.postMessage(
    {
      source: asdaHelperAppSource,
      type: "ASDA_HELPER_SYNC_ITEM",
      payload: { itemId, statusKey, status }
    },
    window.location.origin
  );
}

function mergeManualShoppingItems(items: ShoppingListItem[]) {
  const merged = new Map<string, ShoppingListItem>();

  items.forEach((item) => {
    const canonicalName = canonicalizeIngredientName(item.canonicalName || item.name).canonicalName;
    const key = [item.shoppingRangeKey ?? "legacy", canonicalName, item.category, item.displayQuantity.trim().toLowerCase(), item.additional || isKitchenExtra(item.id) ? item.id : ""].join("::");
    const existing = merged.get(key);

    if (existing) {
      merged.set(key, {
        ...existing,
        checked: existing.checked || item.checked
      });
    } else {
      merged.set(key, {
        ...item,
        canonicalName,
        manual: true,
        sourceMeals: ["Manual"]
      });
    }
  });

  return Array.from(merged.values());
}

function likelyHeicPhoto(file: File) {
  const name = file.name.toLowerCase();
  return name.endsWith(".heic") || name.endsWith(".heif") || file.type.includes("heic") || file.type.includes("heif");
}

function isHttpUrl(value?: string) {
  if (!value) return false;

  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function fileToDataUrl(file: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Image could not be loaded. Try exporting the recipe photo as a standard JPEG or PNG."));
    image.src = src;
  });
}

async function loadImageSource(file: File) {
  const fromBitmap = (bitmap: ImageBitmap) => ({
    source: bitmap as CanvasImageSource, width: bitmap.width, height: bitmap.height, close: () => bitmap.close()
  });
  if (typeof createImageBitmap === "function") {
    try {
      return fromBitmap(await createImageBitmap(file, { imageOrientation: "from-image" }));
    } catch {
      // Prefer native decoding where available, particularly on iPhone.
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    return { source: image as CanvasImageSource, width: image.naturalWidth, height: image.naturalHeight,
      close: () => URL.revokeObjectURL(url) };
  } catch (error) {
    URL.revokeObjectURL(url);
    if (!likelyHeicPhoto(file)) throw error;
    try {
      const { heicTo } = await import("heic-to/csp");
      return fromBitmap(await heicTo({ blob: file, type: "bitmap" }));
    } catch {
      throw new Error("This HEIC photo could not be opened. Try another photo or export it as JPEG.");
    }
  }
}

function cropForMode(width: number, height: number, cropMode: PhotoCropMode) {
  if (cropMode === "ingredients") {
    return { x: 0, y: 0, width: Math.round(width * 0.52), height };
  }

  if (cropMode === "method") {
    return { x: Math.round(width * 0.4), y: 0, width: Math.round(width * 0.6), height };
  }

  return { x: 0, y: 0, width, height };
}

function normalizeRotation(rotation: number) {
  return ((rotation % 360) + 360) % 360;
}

async function prepareRecipePhoto(file: File, cropMode: PhotoCropMode, rotation: number) {
  const loaded = await loadImageSource(file);

  try {
    const crop = cropForMode(loaded.width, loaded.height, cropMode);
    const scale = Math.min(1, 1800 / Math.max(crop.width, crop.height));
    const cropWidth = Math.max(1, Math.round(crop.width * scale));
    const cropHeight = Math.max(1, Math.round(crop.height * scale));
    const normalizedRotation = normalizeRotation(rotation);
    const rotatedSideways = normalizedRotation === 90 || normalizedRotation === 270;
    const width = rotatedSideways ? cropHeight : cropWidth;
    const height = rotatedSideways ? cropWidth : cropHeight;
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");

    if (!context) throw new Error("Image processing is not available in this browser.");

    canvas.width = width;
    canvas.height = height;
    context.fillStyle = "#fff";
    context.fillRect(0, 0, width, height);
    context.save();

    if (normalizedRotation === 90) {
      context.translate(width, 0);
      context.rotate(Math.PI / 2);
    } else if (normalizedRotation === 180) {
      context.translate(width, height);
      context.rotate(Math.PI);
    } else if (normalizedRotation === 270) {
      context.translate(0, height);
      context.rotate((Math.PI * 3) / 2);
    }

    context.drawImage(loaded.source, crop.x, crop.y, crop.width, crop.height, 0, 0, cropWidth, cropHeight);
    context.restore();

    // OCR.Space gets a greyscale copy on the server. Preserve colour for the preview and Gemini.
    const encode = (quality: number) => new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((nextBlob) => (nextBlob ? resolve(nextBlob) : reject(new Error("Photo compression failed."))), "image/jpeg", quality);
    });
    let blob = await encode(0.86);
    if (blob.size > 2_500_000) blob = await encode(0.68);
    if (blob.size > 2_500_000) throw new Error("The photo is too large. Try a smaller crop.");
    const compressedFile = new File([blob], "recipe.jpg", { type: "image/jpeg" });

    return {
      original: file,
      file: compressedFile,
      dataUrl: await fileToDataUrl(compressedFile),
      cropMode,
      rotation: normalizedRotation
    };
  } finally {
    loaded.close?.();
  }
}

async function prepareMealImage(file: File) {
  if (!file.type.startsWith("image/") && !likelyHeicPhoto(file)) {
    throw new Error("Choose an image file.");
  }

  const loaded = await loadImageSource(file);

  try {
    const sizeSteps = [1200, 1000, 800];
    const qualitySteps = [0.82, 0.72, 0.62, 0.52];
    const targetBytes = 190_000;
    let smallestBlob: Blob | null = null;

    for (const maxSide of sizeSteps) {
      const scale = Math.min(1, maxSide / Math.max(loaded.width, loaded.height));
      const width = Math.max(1, Math.round(loaded.width * scale));
      const height = Math.max(1, Math.round(loaded.height * scale));
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d");

      if (!context) throw new Error("Image processing is not available in this browser.");

      canvas.width = width;
      canvas.height = height;
      context.fillStyle = "#fff";
      context.fillRect(0, 0, width, height);
      context.drawImage(loaded.source, 0, 0, loaded.width, loaded.height, 0, 0, width, height);

      for (const quality of qualitySteps) {
        const blob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob(
            (nextBlob) => (nextBlob ? resolve(nextBlob) : reject(new Error("Meal picture compression failed."))),
            "image/jpeg",
            quality
          );
        });
        if (!smallestBlob || blob.size < smallestBlob.size) smallestBlob = blob;
        if (blob.size <= targetBytes) return fileToDataUrl(blob);
      }
    }

    if (!smallestBlob) throw new Error("Meal picture compression failed.");
    return fileToDataUrl(smallestBlob);
  } finally {
    loaded.close?.();
  }
}

async function dataUrlToBlob(dataUrl: string) {
  const response = await fetch(dataUrl);
  if (!response.ok) throw new Error("The saved meal picture could not be prepared for upload.");
  return response.blob();
}

function syncStatusCopy(status: SyncStatus) {
  const labels: Record<SyncStatus, string> = {
    local: "Local only",
    loading: "Loading",
    saving: "Saving",
    saved: "Saved",
    offline: "Offline",
    error: "Sync error"
  };

  return labels[status];
}

export default function Home() {
  const [state, setState] = useState<AppState>(() => seedState());
  const [hasHydratedLocalState, setHasHydratedLocalState] = useState(false);
  const [kitchenPreview, setKitchenPreview] = useState<"off" | "loading" | "ready" | "error">("off");
  const [activeView, setActiveView] = useState<View>("planner");
  const [incomingLinks, setIncomingLinks] = useState<ReturnType<typeof captureFromLocation>>(null);
  const [deviceInbox, setDeviceInbox] = useState<RecipeInbox>({});
  const [inboxMessage, setInboxMessage] = useState("");
  const [inboxBatch, setInboxBatch] = useState<{ scope: string; urls: string[]; index: number } | null>(null);
  const [editingShopItem, setEditingShopItem] = useState<{ item: ShoppingListItem; range: string; merge?: boolean } | null>(null);
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem("weekwise.activeView");
      if (saved === "guided" || saved === "planner" || saved === "shopping" || saved === "recipes" || saved === "add" || saved === "settings") setActiveView(saved);
    } catch { /* Storage may be unavailable in private browsing. */ }
  }, []);
  useEffect(() => {
    const capture = () => {
      const incoming = captureFromLocation(window.location.href);
      setIncomingLinks(incoming);
      if (incoming) { setActiveView("add"); setInboxMessage(""); }
      else if (window.location.hash === "#recipe-inbox") {
        // The paired shortcut has already saved the links. This is navigation only.
        history.replaceState(history.state, "", location.pathname + location.search);
        setActiveView("add");
        setInboxMessage("");
        window.scrollTo(0, 0);
        if (householdSyncRef.current?.ready) void householdSyncRef.current.sync();
      }
    };
    capture();
    refreshDeviceInbox();
    const storageChanged = (event: StorageEvent) => {
      if (deviceInboxChanged(event.key)) refreshDeviceInbox();
      if (event.key === householdInboxSignal && event.newValue?.split("|")[0] === cloudHouseholdIdRef.current)
        void householdSyncRef.current?.sync();
    };
    window.addEventListener("storage", storageChanged);
    window.addEventListener("hashchange", capture);
    return () => { window.removeEventListener("storage", storageChanged); window.removeEventListener("hashchange", capture); };
  }, []);
  useEffect(() => {
    if (hasHydratedLocalState) {
      try { sessionStorage.setItem("weekwise.activeView", activeView); } catch { /* Navigation still works without storage. */ }
    }
  }, [activeView, hasHydratedLocalState]);
  const [weekStart, setWeekStart] = useState(() => formatDateKey(startOfWeek(new Date())));
  const [plannerDayCount, setPlannerDayCount] = useState<7 | 14>(14);
  const activeShop = state.guidedShop ?? createShop(formatDateKey(startOfWeek(new Date())), formatDateKey(addDays(startOfWeek(new Date()), 6)), "initial");
  const shoppingStartDate = activeShop.startDate, shoppingEndDate = activeShop.endDate;
  const [settingsGroup, setSettingsGroup] = useState<SettingsGroup>("Household");
  const [accountChecked, setAccountChecked] = useState(false);
  const [returnToGuided, setReturnToGuided] = useState(false);
  const [returnFromSnackRecipe, setReturnFromSnackRecipe] = useState(false);
  const [assigningRecipeGroups, setAssigningRecipeGroups] = useState(false);
  useEffect(() => { if (activeView !== "add") setReturnFromSnackRecipe(false); }, [activeView]);
  const [recipeSearch, setRecipeSearch] = useState("");
  const [recipeGroupFilter, setRecipeGroupFilter] = useState<RecipeGroupFilter>("all");
  const [recipeFilters, setRecipeFilters] = useState<RecipeFilters>(emptyRecipeFilters);
  const [mealPicker, setMealPicker] = useState<{ date: string; slot: MealSlot; replaceMealId?: string } | null>(null);
  const [mealPickerQuery, setMealPickerQuery] = useState("");
  const [recipeView, setRecipeView] = useState<{ id: string; portions?: PlannedRecipePortions; compact: boolean } | null>(null);
  function openRecipe(id: string, portions?: PlannedRecipePortions, compact = false) { setRecipeView({ id, portions, compact }); }
  const [importMode, setImportMode] = useState<ImportMode>("manual");
  const [importText, setImportText] = useState(samplePasteText);
  const [importUrl, setImportUrl] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [preparedPhoto, setPreparedPhoto] = useState<Awaited<ReturnType<typeof prepareRecipePhoto>> | null>(null);
  const [photoError, setPhotoError] = useState("");
  const photoRequest = useRef<AbortController | null>(null);
  const [photoCropMode, setPhotoCropMode] = useState<PhotoCropMode>("whole");
  const [photoRotation, setPhotoRotation] = useState(0);
  const [photoRawText, setPhotoRawText] = useState("");
  const [draft, setDraft] = useState<ImportDraft>(() => emptyDraft());
  const currentPhoto = preparedPhoto && preparedPhoto.original === photoFile &&
    preparedPhoto.cropMode === photoCropMode && preparedPhoto.rotation === photoRotation ? preparedPhoto : null;
  const photoPreview = photoFile ? currentPhoto?.dataUrl ?? "" : draft.photoDataUrl ?? "";
  useEffect(() => {
    if (!photoFile) return;
    let cancelled = false;
    setPhotoError("");
    prepareRecipePhoto(photoFile, photoCropMode, photoRotation).then(photo => {
      if (!cancelled) setPreparedPhoto(photo);
    }).catch(error => {
      if (!cancelled) setPhotoError(error instanceof Error ? error.message : "Could not open this photo.");
    });
    return () => { cancelled = true; };
  }, [photoFile, photoCropMode, photoRotation]);
  const [tagInput, setTagInput] = useState("");
  const [tagCleanupOpen, setTagCleanupOpen] = useState(false);
  const [editingRecipeId, setEditingRecipeId] = useState<string | null>(null);
  const editingRecipeBaseRef = useRef<Recipe | null>(null);
  const [importStatus, setImportStatus] = useState("");
  const [manualBulkItems, setManualBulkItems] = useState("");
  const [cloudUser, setCloudUser] = useState<string | null>(null);
  const [cloudLoaded, setCloudLoaded] = useState(false);
  const [cloudMessage, setCloudMessage] = useState("");
  const [cloudBusy, setCloudBusy] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("local");
  const [cloudHouseholds, setCloudHouseholds] = useState<CloudHousehold[]>([]);
  const [activeHouseholdId, setActiveHouseholdId] = useState<string | null>(null);
  const [multiHouseholdReady, setMultiHouseholdReady] = useState(false);
  const draftScope = `${cloudUser ?? "local"}:${activeHouseholdId ?? "local"}`;
  const [draftOwner, setDraftOwner] = useState(draftScope);
  const [draftArchive, setDraftArchive] = useState<SavedRecipeDraft[]>([]);
  const [draftStorageStatus, setDraftStorageStatus] = useState("");
  const [draftStorageReady, setDraftStorageReady] = useState(false);
  const pendingSavedDraftRef = useRef<{ id: string; recipeId: string; scope: string; deviceInboxUrl?: string } | null>(null);
  useEffect(() => {
    setDraftStorageReady(false);
    setDraft(emptyDraft()); setTagInput(""); setEditingRecipeId(null); handlePhotoChange(null); setImportText(""); setImportUrl(""); setDraftOwner(draftScope);
    try { setDraftArchive(readDraftArchive(localStorage.getItem(draftStorageKey(draftScope)))); setDraftStorageReady(true); setDraftStorageStatus(""); }
    catch (error) { setDraftArchive([]); setDraftStorageStatus(String(error)); }
  }, [draftScope]);
  useEffect(() => {
    if (!draftStorageReady || draftOwner !== draftScope || activeView !== "add") return;
    if (!draft.title.trim() && !draft.ingredients.some(row => row.name.trim()) && !(importMode === "paste" && importText.trim()) && !(importMode === "url" && importUrl.trim())) return;
    const record: SavedRecipeDraft = { draft, tagInput, editingRecipeId, editingBaseRecipe: editingRecipeId ? editingRecipeBaseRef.current ?? undefined : undefined, importMode, importText, importUrl, photoRawText, savedAt: new Date().toISOString() };
    try {
      const records = upsertDraftArchive(readDraftArchive(localStorage.getItem(draftStorageKey(draftScope))), record);
      localStorage.setItem(draftStorageKey(draftScope), JSON.stringify(records)); setDraftArchive(records); setDraftStorageStatus("Draft saved on this device");
    } catch { setDraftStorageStatus("Draft not saved: device storage is unavailable or full. Keep this tab open."); }
  }, [draft, tagInput, editingRecipeId, importMode, importText, importUrl, photoRawText, draftStorageReady, draftOwner, draftScope, activeView]);

  function forgetDraft(id: string) {
    try { const records = readDraftArchive(localStorage.getItem(draftStorageKey(draftScope))).filter(row => row.draft.id !== id); localStorage.setItem(draftStorageKey(draftScope), JSON.stringify(records)); setDraftArchive(records); return true; }
    catch { setDraftStorageStatus("Saved draft could not be removed."); return false; }
  }
  const [recipeReactions, setRecipeReactions] = useState<Record<string, RecipeReaction>>({});
  const [recipePopularity, setRecipePopularity] = useState<Record<string, RecipePopularitySummary>>({});
  const [recipeImageUrls, setRecipeImageUrls] = useState<Record<string, string>>({});
  const stateRef = useRef(state);
  const cloudAccountIdRef = useRef<string | null>(null);
  const sessionUserRef = useRef<User | null>(null);
  const cloudHouseholdIdRef = useRef<string | null>(null);
  const multiHouseholdReadyRef = useRef(false);
  const cloudLoadedRef = useRef(false);
  const householdSyncRef = useRef<HouseholdSync | null>(null);
  const connectEpochRef = useRef(0);
  const [syncConflicts, setSyncConflicts] = useState<ConflictDetail[]>([]);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const migratingRecipeImagesRef = useRef(false);

  useEffect(() => {
    const hydratedState = loadState();
    stateRef.current = hydratedState;
    setState(hydratedState);
    setHasHydratedLocalState(true);
  }, []);

  useEffect(() => {
    if (cloudUser) return;
    try {
      const stored = window.localStorage.getItem(localReactionStorageKey);
      setRecipeReactions(stored ? JSON.parse(stored) as Record<string, RecipeReaction> : {});
    } catch {
      setRecipeReactions({});
    }
  }, [cloudUser]);

  const visibleSlots = useMemo(
    () => mealSlots.filter((slot) => !state.settings.hiddenSlots.includes(slot)),
    [state.settings.hiddenSlots]
  );
  const commonExtraProfileKey = cloudUser?.trim().toLowerCase() || "local";
  const days = useMemo(() => dateRangeDates(weekStart, plannerDayCount), [plannerDayCount, weekStart]);
  const planningState = useMemo(() => planningDefaultsForDates(state, [...new Set([
    ...days.map(formatDateKey), ...(state.guidedShop ? shopDates(state.guidedShop.startDate, state.guidedShop.endDate) : [])
  ])]), [state, days]);
  const shoppingDateRange = useMemo(() => normalizeDateRange(shoppingStartDate, shoppingEndDate), [shoppingStartDate, shoppingEndDate]);
  const shoppingRangeKey = useMemo(() => shoppingRangeKeyForRange(shoppingDateRange), [shoppingDateRange]);
  const shoppingHiddenPrefix = useMemo(
    () => shoppingHiddenPrefixForRange(shoppingDateRange),
    [shoppingDateRange.startDate, shoppingDateRange.endDate]
  );
  const asdaStatusPrefix = useMemo(
    () => storeStatusPrefixForRange(shoppingDateRange),
    [shoppingDateRange.startDate, shoppingDateRange.endDate]
  );
  const requiredShoppingItems = useMemo(() => requiredShopItems(state, activeShop), [state, activeShop]);
  const supplyResults = resolveShop(requiredShoppingItems, activeShop);
  const buyItems = supplyResults.flatMap(row => row.buy ? [row.buy] : []);
  const exportBlocked = supplyResults.some(row => row.reviewReason);
  const rangeAsdaShoppingStatus = useMemo(() => {
    const scopedStatus: Record<string, StoreShoppingStatus> = {};

    Object.entries(state.asdaShoppingStatus).forEach(([key, status]) => {
      if (key.startsWith(asdaStatusPrefix)) {
        const id = key.slice(asdaStatusPrefix.length);
        const item = requiredShoppingItems.find(row => row.id === id);
        if (status !== "added" || (item && activeShop.basketChecks[id] === requirementSignature(item))) scopedStatus[id] = status;
      }
    });

    return scopedStatus;
  }, [asdaStatusPrefix, state.asdaShoppingStatus, activeShop, requiredShoppingItems]);
  const shoppingList = buyItems.filter(item => state.settings.includeStaples || !item.staple);
  const filteredRecipes = useMemo(() => {
    const query = recipeSearch.toLowerCase().trim();
    return state.recipes
      .filter((recipe) => {
        if (recipeGroupFilter !== "all" && !recipe.mealTypes.includes(recipeGroupFilter)) return false;
        if (!matchesRecipeFilters(recipe, recipeFilters)) return false;
        if (!query) return true;
        return recipeSearchText(recipe).includes(query);
      })
      .sort((a, b) => Number(b.favorite) - Number(a.favorite) || a.title.localeCompare(b.title));
  }, [recipeGroupFilter, recipeSearch, recipeFilters, state.recipes]);
  const recipeTags = useMemo(() => customRecipeTags(state.recipes.flatMap(recipe => recipe.tags)).sort(), [state.recipes]);
  const recipeFrequencies = useMemo(() => {
    return state.plannedMeals.reduce<Record<string, number>>((counts, meal) => {
      if (meal.recipeId) counts[meal.recipeId] = (counts[meal.recipeId] ?? 0) + 1;
      return counts;
    }, {});
  }, [state.plannedMeals]);
  const mealPickerRecipes = useMemo(() => {
    const query = mealPickerQuery.toLowerCase().trim();
    return state.recipes
      .filter((recipe) => {
        if (!query) return true;
        return recipeSearchText(recipe).includes(query);
      })
      .sort((a, b) => {
        const frequencySort = (recipeFrequencies[b.id] ?? 0) - (recipeFrequencies[a.id] ?? 0);
        return frequencySort || Number(b.favorite) - Number(a.favorite) || a.title.localeCompare(b.title);
      });
  }, [mealPickerQuery, recipeFrequencies, state.recipes]);
  const autoPlannerPreferenceScores = useMemo(
    () => Object.fromEntries(state.recipes.map((recipe) => {
      const personalWeights: Record<RecipeReaction, number> = { love: 6, like: 3, okay: 0, not_again: -12 };
      const personalScore = recipeReactions[recipe.id] ? personalWeights[recipeReactions[recipe.id]] : 0;
      const popularity = recipePopularity[recipe.id];
      const communityScore = popularity && popularity.ratingCount >= 3 ? popularity.score * 0.75 : 0;
      return [recipe.id, personalScore + communityScore];
    })),
    [recipePopularity, recipeReactions, state.recipes]
  );
  const selectedRecipe = recipeView ? state.recipes.find(recipe => recipe.id === recipeView.id) : undefined;
  const plannedRecipeIds = new Set(state.plannedMeals.map((meal) => meal.recipeId).filter((recipeId): recipeId is string => Boolean(recipeId)));
  const weekMeals = state.plannedMeals.filter((meal) => days.some((date) => formatDateKey(date) === meal.date));
  const generatedCount = shoppingList.filter((item) => !item.manual).length;
  const checkedCount = shoppingList.filter((item) => item.checked).length;
  const supabaseConfigured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const inboxReadOnly = cloudHouseholds.some(h => h.id === activeHouseholdId && h.role === "viewer");
  useEffect(() => {
    if (!cloudUser || !cloudLoaded || inboxReadOnly || !activeHouseholdId) return;
    const controller = new AbortController();
    const review = async (event: MessageEvent) => {
      const msg = event.data;
      if (event.source !== window || event.origin !== location.origin || msg?.source !== asdaHelperExtensionSource ||
        msg.type !== "ASDA_GEMINI_REQUEST" || msg.householdId !== activeHouseholdId || typeof msg.id !== "string") return;
      let result: unknown = {status:"forbidden"};
      try {
        const session = (await getSupabaseClient()?.auth.getSession())?.data.session;
        if (session && !controller.signal.aborted && cloudHouseholdIdRef.current === activeHouseholdId) {
          const res = await fetch("/api/import/verify", {method:"POST", signal:controller.signal,
            headers:{"Content-Type":"application/json",Authorization:"Bearer " + session.access_token},
            body:JSON.stringify({mode:"basket",householdId:activeHouseholdId,basket:msg.basket})});
          result = await res.json();
        }
      } catch { result = {status:"unavailable"}; }
      window.postMessage({source:asdaHelperAppSource,type:"ASDA_GEMINI_RESPONSE",id:msg.id,
        result:controller.signal.aborted ? {status:"forbidden"} : result},location.origin);
    };
    window.addEventListener("message",review);
    return () => { controller.abort(); window.removeEventListener("message",review); };
  }, [cloudUser,cloudLoaded,activeHouseholdId,inboxReadOnly]);
  const verification = useRecipeVerification(cloudUser, cloudLoaded && !inboxReadOnly ? activeHouseholdId : null,
    draft.id, setDraft);
  // A slow photo response must not replace a draft edited or switched during the read.
  useEffect(() => {
    if (photoRequest.current) {
      photoRequest.current.abort();
      photoRequest.current = null;
      setImportStatus("");
    }
  }, [draft, tagInput, importMode, verification.enabled]);
  const inboxReady = hasHydratedLocalState && (!supabaseConfigured || accountChecked) && draftOwner === draftScope && (!cloudUser || cloudLoaded) && !inboxReadOnly;
  const inbox = cloudUser ? (cloudLoaded && draftOwner === draftScope ? state.recipeInbox ?? {} : {}) : deviceInbox;
  const savedLinks = useMemo(() => new Set(state.recipes.map(recipe => recipeLink(recipe.sourceUrl)).filter((url): url is string => Boolean(url))), [state.recipes]);
  const browserOnlyLinks = cloudUser && inboxReady ? Object.keys(deviceInbox).filter(url => !savedLinks.has(url)) : [];
  const batch = activeView === "add" && inboxReady && inboxBatch?.scope === draftScope ? inboxBatch : null;
  const batchUrl = batch?.urls[batch.index];
  useEffect(() => {
    if (cloudUser && cloudLoaded && captureFromLocation(location.href)) setActiveView("add");
  }, [cloudUser, cloudLoaded]);
  useEffect(() => { setInboxBatch(null); setInboxMessage(""); }, [draftScope]);
  useEffect(() => { if (activeView !== "add") { setInboxBatch(null); setInboxMessage(""); } }, [activeView]);
  useEffect(() => {
    if (!inboxReady && !inboxReadOnly) return;
    return listenForRecipeSender(async (urls, open) => {
      if (inboxReadOnly) return { ok: false, message: "This household is read-only. Switch to one you can edit." };
      // Background tabs pause polling. Check the current household before
      // treating a link removed or reviewed on another device as a duplicate.
      if (cloudUser) {
        const session = householdSyncRef.current;
        if (!session?.ready || !await session.sync() || session !== householdSyncRef.current) {
          return { ok: false, message: "Could not confirm household sync. Check Weekwise and try again." };
        }
        const chosen = multiHouseholdReadyRef.current && localStorage.getItem(`${activeHouseholdStoragePrefix}:${cloudAccountIdRef.current}`);
        if (chosen && chosen !== cloudHouseholdIdRef.current) {
          return { ok: false, message: "This Weekwise tab is on a different household. Refresh it and send again." };
        }
      }
      if (open) {
        setActiveView("add");
        window.scrollTo(0, 0);
      }
      const current = cloudUser ? stateRef.current.recipeInbox ?? {} : readDeviceInbox(localStorage);
      const saved = new Set(stateRef.current.recipes.map(recipe => recipeLink(recipe.sourceUrl)));
      const fresh = urls.filter(url => !current[url] && !saved.has(url));
      const pending = urls.filter(url => current[url]).length;
      if (fresh.length && !await changeInbox(fresh, true, false)) {
        return { ok: false, message: "Could not confirm delivery. Keep Weekwise open and try again." };
      }
      const destination = cloudUser ? `the inbox for ${stateRef.current.settings.householdName}` : "this browser's signed-out inbox";
      const message = senderReceipt(fresh.length, pending, urls.length - fresh.length - pending, destination);
      setInboxMessage(message);
      return { ok: true, message };
    });
  }, [inboxReady, inboxReadOnly, draftScope, cloudUser]);
  useEffect(() => {
    if (!batchUrl) return;
    const controller = new AbortController();
    const url = batchUrl;
    const syncSession = householdSyncRef.current;
    const archived = draftArchive.find(record => record.draft.inboxUrl === url && !record.editingRecipeId &&
      (record.draft.title.trim() || record.draft.ingredients.some(row => row.name.trim())));
    async function openLink() {
      let next: ImportDraft;
      try { next = archived?.draft ?? await readRecipePage(url, controller.signal); }
      catch (error) {
        if (controller.signal.aborted) return;
        next = { ...emptyDraft(), importedFrom: "url", sourceUrl: url, source: url, warnings: ["This page could not be read. Enter its details manually or skip it for now."] };
      }
      if (controller.signal.aborted || householdSyncRef.current !== syncSession) return;
      editingRecipeBaseRef.current = null; setEditingRecipeId(null); setReturnFromSnackRecipe(false);
      setImportMode("url"); setImportUrl(url); setImportText(""); handlePhotoChange(null);
      applyDraft({ ...next, sourceUrl: next.sourceUrl || url, inboxUrl: url }, !archived);
      if (archived) setTagInput(archived.tagInput);
    }
    void openLink();
    return () => controller.abort();
  }, [batchUrl, draftScope]);

  function refreshDeviceInbox() {
    try { setDeviceInbox(readDeviceInbox(localStorage)); } catch { /* Writes report storage errors before dismissing a share. */ }
  }
  function dismissCapture() {
    history.replaceState(history.state, "", cleanCaptureLocation(location.href));
    setIncomingLinks(null);
  }
  async function changeInbox(urls: string[], include: boolean, fromPreview = true) {
    if (!inboxReady || (cloudUser && !householdSyncRef.current?.ready)) return false;
    try {
      if (cloudUser) {
        const target = cloudHouseholdIdRef.current;
        updateState(current => {
          const recipeInbox = { ...current.recipeInbox };
          for (const url of urls) { if (include) recipeInbox[url] = true; else delete recipeInbox[url]; }
          return { ...current, recipeInbox };
        });
        const session = householdSyncRef.current!;
        if (include && fromPreview) dismissCapture();
        setInboxMessage("Syncing your recipe inbox...");
        const synced = await session.sync();
        if (householdSyncRef.current !== session) return false;
        if (!synced || !inboxMatches((session.base as AppState | null)?.recipeInbox, urls, include)) {
          setInboxMessage("Delivery not confirmed. Keep Weekwise open and retry after household sync finishes.");
          return false;
        }
        // Wake other tabs without putting recipe URLs or household data in the signal.
        if (target) writeLocalStorage(householdInboxSignal, `${target}|${crypto.randomUUID()}`);
      } else {
        for (const url of urls) setDeviceLink(localStorage, url, include);
        if (!inboxMatches(readDeviceInbox(localStorage), urls, include)) return false;
        if (include && fromPreview) dismissCapture();
      }
      setInboxMessage(include ? `${urls.length} ${urls.length === 1 ? "link" : "links"} added to ${cloudUser ? "the household inbox" : "this browser's inbox"}.` : "Link removed from the inbox.");
      return true;
    } catch { setInboxMessage("Your browser could not store all the changes. Keep this page open and try again."); return false; }
    finally { if (!cloudUser) refreshDeviceInbox(); }
  }
  async function moveBrowserLinks() {
    const session = householdSyncRef.current;
    const links = browserOnlyLinks;
    if (!session?.ready || !links.length || !await changeInbox(links, true, false) || session !== householdSyncRef.current) return;
    try { for (const url of links) setDeviceLink(localStorage, url, false); }
    catch { setInboxMessage("Saved to the household inbox. Some browser copies could not be removed."); }
    finally { refreshDeviceInbox(); }
  }
  function advanceInbox() {
    setInboxBatch(current => current && current.index + 1 < current.urls.length ? { ...current, index: current.index + 1 } : null);
  }

  useEffect(() => {
    // A previous render's effect must never re-journal state after switching accounts.
    if (!hasHydratedLocalState || stateRef.current !== state) return;
    householdSyncRef.current?.remember();
    const saved = writeLocalStorage(storageKey, JSON.stringify(state));
    const pendingDraft = pendingSavedDraftRef.current;
    if (saved && pendingDraft?.scope === draftScope && state.recipes.some(recipe => recipe.id === pendingDraft.recipeId)) {
      forgetDraft(pendingDraft.id);
      if (pendingDraft.deviceInboxUrl) {
        try { setDeviceLink(localStorage, pendingDraft.deviceInboxUrl, false); refreshDeviceInbox(); } catch { setInboxMessage("Recipe saved; the inbox link could not be removed."); }
      }
      pendingSavedDraftRef.current = null;
    }
    if (!saved) {
      setCloudMessage(cloudUser ? "The browser backup is full. Recipe data will continue syncing to Supabase; review drafts are retained where possible." : "The browser backup could not be saved. Keep this tab open; any saved review draft has been retained.");
    }
  }, [hasHydratedLocalState, state]);

  useEffect(() => {
    if (!hasHydratedLocalState) return;
    const client = getSupabaseClient();
    if (!client && process.env.NODE_ENV === "development" && location.origin === "http://127.0.0.1:3018" && new URLSearchParams(location.search).has("kitchen-demo")) {
      setKitchenPreview("loading");
      const request = async (version?: number, state?: unknown): Promise<Snapshot> => {
        const result = await fetch("/api/kitchen-demo?snapshot=1", version === undefined
          ? {cache: "no-store"} : {method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify({ version, state })});
        if (!result.ok) throw new Error("The local kitchen preview is unavailable.");
        return result.json() as Promise<Snapshot>;
      };
      const session = new HouseholdSync({
        prepare: merged => reconcileKitchenShopping(merged as AppState) as typeof merged,
        read: () => request(),
        write: (version, value) => request(version, value),
        getLocal: () => jsonState(stateRef.current),
        setLocal: value => {
          if (!session.active) return;
          const next = value as AppState;
          if (!same(jsonState(stateRef.current), value)) { stateRef.current = next; setState(next); }
        },
        persist: () => {}, // This disposable household lives in the local preview server.
        report: (status, message) => {
          setSyncStatus(status === "conflict" ? "error" : status);
          if (message) setCloudMessage(message);
        }
      });
      householdSyncRef.current = session;
      void session.open(jsonState(stateRef.current)).then(() => {
        if (session.active) setKitchenPreview("ready");
      }).catch(() => { if (session.active) setKitchenPreview("error"); });
      const timer = setInterval(() => { if (session.ready) void session.sync(); }, 1200);
      return () => { clearInterval(timer); session.close(); householdSyncRef.current = null; };
    }
    if (!client) {
      setSyncStatus("local");
      return;
    }

    let active = true;

    client.auth.getUser().then(({ data, error }) => {
      if (!active || error) return;
      void connectCloudUser(data.user);
    });

    const {
      data: { subscription }
    } = client.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      void connectCloudUser(session?.user ?? null);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
      connectEpochRef.current++;
      householdSyncRef.current?.close(); householdSyncRef.current = null;
    };
  }, [hasHydratedLocalState]);

  useEffect(() => {
    if (!hasHydratedLocalState) return;
    if (!supabaseConfigured || !cloudHouseholdIdRef.current) {
      setSyncStatus("local");
      return;
    }

    if (!cloudLoadedRef.current) return;

    if (!navigator.onLine) { setSyncStatus("offline"); return; }
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => { void householdSyncRef.current?.sync(); }, 900);
    return () => { if (saveTimerRef.current) clearTimeout(saveTimerRef.current); };
  }, [hasHydratedLocalState, state, supabaseConfigured]);

  useEffect(() => {
    const sync = () => { if (navigator.onLine && document.visibilityState === "visible") void householdSyncRef.current?.sync(); };
    const offline = () => { householdSyncRef.current?.remember(); if (cloudHouseholdIdRef.current) setSyncStatus("offline"); };
    const timer = setInterval(sync, 10000);
    window.addEventListener("online", sync); window.addEventListener("focus", sync);
    document.addEventListener("visibilitychange", sync); window.addEventListener("offline", offline);
    window.addEventListener("pagehide", offline);
    return () => { clearInterval(timer); window.removeEventListener("online", sync); window.removeEventListener("focus", sync); document.removeEventListener("visibilitychange", sync); window.removeEventListener("offline", offline); window.removeEventListener("pagehide", offline); };
  }, []);

  useEffect(() => {
    if (!hasHydratedLocalState || !cloudUser || !cloudLoaded) return;

    const recipesWithStoredImages = state.recipes.filter((recipe) => recipe.mealImagePath);
    if (recipesWithStoredImages.length > 0) {
      void refreshRecipeImageUrls(recipesWithStoredImages);
    }

    const recipesWithEmbeddedImages = state.recipes.filter(
      (recipe) => !recipe.mealImagePath && recipe.mealImageUrl?.startsWith("data:image/")
    );
    if (recipesWithEmbeddedImages.length > 0 && !migratingRecipeImagesRef.current) {
      void migrateEmbeddedRecipeImages(recipesWithEmbeddedImages);
    }
  }, [cloudLoaded, cloudUser, hasHydratedLocalState, state.recipes]);

  function updateState(updater: (current: AppState) => AppState) {
    if (cloudHouseholdIdRef.current && !householdSyncRef.current?.ready) {
      setCloudMessage("Wait for the household to load before changing it. Your recipe draft can still be edited.");
      return;
    }
    const current = stateRef.current;
    let next = reconcileKitchenShopping(updater(reconcileKitchenShopping(current)));
    if (next.guidedShop?.id !== current.guidedShop?.id && next.guidedShop) next = migrateGuidedState(next, next.guidedShop.startDate, next.guidedShop.endDate);
    stateRef.current = next;
    setState(next);
    householdSyncRef.current?.remember();
  }

  async function createRecipeImageSignedUrl(path: string) {
    const client = getSupabaseClient();
    if (!client) throw new Error("Cloud image storage is not configured.");

    const { data, error } = await client.storage.from(recipeImageBucket).createSignedUrl(path, recipeImageSignedUrlSeconds);
    if (error || !data?.signedUrl) throw new Error(error?.message || "The meal picture could not be opened.");
    return data.signedUrl;
  }

  async function refreshRecipeImageUrls(recipes: Recipe[]) {
    const client = getSupabaseClient();
    const recipesWithPaths = recipes.filter((recipe): recipe is Recipe & { mealImagePath: string } => Boolean(recipe.mealImagePath));
    if (!client || recipesWithPaths.length === 0) return;

    const paths = Array.from(new Set(recipesWithPaths.map((recipe) => recipe.mealImagePath)));
    const { data, error } = await client.storage.from(recipeImageBucket).createSignedUrls(paths, recipeImageSignedUrlSeconds);
    if (error || !data) return;

    const signedUrlByPath = Object.fromEntries(
      data.filter((item) => item.signedUrl).map((item) => [item.path, item.signedUrl as string])
    );
    const nextUrls = Object.fromEntries(
      recipesWithPaths
        .map((recipe) => [recipe.id, signedUrlByPath[recipe.mealImagePath]] as const)
        .filter((entry): entry is readonly [string, string] => Boolean(entry[1]))
    );

    setRecipeImageUrls((current) => ({ ...current, ...nextUrls }));
  }

  async function uploadRecipeImage(recipeId: string, dataUrl: string) {
    const client = getSupabaseClient();
    const snapshotOwnerId = cloudHouseholdIdRef.current;
    if (!client || !snapshotOwnerId) {
      throw new Error("Sign in to Cloud Sync before saving an uploaded meal picture.");
    }

    let blob = await dataUrlToBlob(dataUrl);
    if (blob.size > 900_000) {
      const compressedDataUrl = await prepareMealImage(
        new File([blob], `${recipeId}-meal-image`, { type: blob.type || "image/jpeg" })
      );
      blob = await dataUrlToBlob(compressedDataUrl);
    }

    const path = `${snapshotOwnerId}/${recipeId}-${crypto.randomUUID()}.jpg`;
    const { error } = await client.storage.from(recipeImageBucket).upload(path, blob, {
      cacheControl: "3600",
      contentType: blob.type || "image/jpeg",
      upsert: false
    });

    if (error) {
      const setupHint = /bucket|not found|row-level|policy|permission/i.test(error.message)
        ? " Run supabase/recipe-images.sql in the Supabase SQL editor."
        : "";
      throw new Error(`The meal picture could not be saved: ${error.message}.${setupHint}`);
    }

    const signedUrl = await createRecipeImageSignedUrl(path);
    setRecipeImageUrls((current) => ({ ...current, [recipeId]: signedUrl }));
    return path;
  }

  async function migrateEmbeddedRecipeImages(recipes: Recipe[]) {
    migratingRecipeImagesRef.current = true;
    const householdId = cloudHouseholdIdRef.current;
    const migratedPaths = new Map<string, string>();

    try {
      for (const recipe of recipes) {
        if (householdId !== cloudHouseholdIdRef.current) return;
        if (!recipe.mealImageUrl?.startsWith("data:image/")) continue;
        const path = await uploadRecipeImage(recipe.id, recipe.mealImageUrl);
        migratedPaths.set(recipe.id, path);
      }

      if (migratedPaths.size > 0 && householdId === cloudHouseholdIdRef.current) {
        updateState((current) => ({
          ...current,
          recipes: current.recipes.map((recipe) => {
            const mealImagePath = migratedPaths.get(recipe.id);
            return mealImagePath && recipe.mealImageUrl === recipes.find(original => original.id === recipe.id)?.mealImageUrl ? { ...recipe, mealImagePath, mealImageUrl: undefined } : recipe;
          })
        }));
        setCloudMessage(`Moved ${migratedPaths.size} saved recipe photo${migratedPaths.size === 1 ? "" : "s"} into private cloud image storage.`);
      }
    } catch (error) {
      setCloudMessage(error instanceof Error ? error.message : "Existing recipe photos could not be moved into cloud image storage.");
    } finally {
      migratingRecipeImagesRef.current = false;
    }
  }

  useEffect(() => {
    if (!hasHydratedLocalState) return;

    function handleAsdaHelperMessage(event: MessageEvent<AsdaHelperExtensionMessage>) {
      if (event.source !== window || event.origin !== window.location.origin) return;
      const message = event.data;
      if (!message || message.source !== asdaHelperExtensionSource || message.type !== "ASDA_HELPER_UPDATE_ITEM") return;

      const payload = message.payload ?? {};
      const status = payload.status;
      const validStatus = status === "opened" || status === "added" || status === "unavailable" ? status : undefined;
      const normalizedUrl = typeof payload.productUrl === "string" ? normalizeStoreUrl(payload.productUrl) : "";
      const shoppingKey = typeof payload.shoppingKey === "string" ? payload.shoppingKey : "";
      const statusKey = typeof payload.statusKey === "string" ? payload.statusKey : "";
      const itemId = typeof payload.itemId === "string" ? payload.itemId : "";
      const productName = typeof payload.productName === "string" ? payload.productName.trim() : "";
      const packSizeText = typeof payload.packSizeText === "string" ? payload.packSizeText.trim() : "";
      const packQuantity = typeof payload.packQuantity === "number" && Number.isFinite(payload.packQuantity) ? payload.packQuantity : undefined;
      const packUnit = typeof payload.packUnit === "string" ? normalizeUnit(payload.packUnit) : "";

      if (!shoppingKey && !statusKey && !itemId) return;

      updateState((current) => {
        const asdaProductLinks = { ...current.asdaProductLinks };
        const asdaProductSelections = { ...current.asdaProductSelections };
        const asdaShoppingStatus = { ...current.asdaShoppingStatus };
        const shop = current.guidedShop;
        const basketChecks = { ...shop?.basketChecks };

        if (shoppingKey && normalizedUrl) {
          asdaProductLinks[shoppingKey] = normalizedUrl;
          if (productName) {
            asdaProductSelections[shoppingKey] = {
              productUrl: normalizedUrl,
              productName,
              packSizeText: packSizeText || undefined,
              packQuantity,
              packUnit: packUnit || undefined,
              lastSeenAt: new Date().toISOString()
            };
          }
        }

        if (statusKey && validStatus) {
          asdaShoppingStatus[statusKey] = validStatus;
        }

        if (itemId && validStatus === "added" && shop && statusKey === storeStatusItemKey(shop, itemId)) {
          const item = requiredShopItems(current, shop).find(row => row.id === itemId);
          if (item) basketChecks[itemId] = requirementSignature(item);
        }

        return {
          ...current,
          asdaProductLinks,
          asdaProductSelections,
          asdaShoppingStatus,
          guidedShop: shop ? { ...shop, basketChecks } : shop
        };
      });
    }

    window.addEventListener("message", handleAsdaHelperMessage);
    return () => window.removeEventListener("message", handleAsdaHelperMessage);
  }, [hasHydratedLocalState]);

  function applyDraft(nextDraft: ImportDraft, verifyImport = false) {
    if (nextDraft.id !== draft.id && !draft.title.trim() && !draft.ingredients.some(row => row.name.trim())) {
      forgetDraft(draft.id);
    }
    const hydratedDraft = {
      ...nextDraft,
      mealTypes: normalizeMealTypes(nextDraft.mealTypes, inferRecipeMealTypes(nextDraft)[0]),
      source: nextDraft.source ?? nextDraft.sourceUrl ?? "",
      ingredients: nextDraft.ingredients.map((ingredient) => {
        return {
          ...ingredient,
          unit: normalizeUnit(ingredient.unit),
          canonicalName:
            normalizeIngredientAliasKey(ingredient.canonicalName ?? "") ||
            canonicalizeIngredientName(ingredient.name, state.settings.ingredientAliases).canonicalName,
          role: ingredient.role ?? "required"
        };
      }),
      suppressedAutoTags: normalizeSuppressedAutomaticTags(nextDraft.suppressedAutoTags)
    };
    setDraft(hydratedDraft);
    if (verifyImport) void verification.check(hydratedDraft);
    setTagInput(customRecipeTags(hydratedDraft.tags).join(", "));
  }

  function addPlannedMeal(date: string, slot: MealSlot, recipeId: string) {
    if (!recipeId) return;

    updateState((current) => {
      if (mealPicker?.replaceMealId) return { ...current, plannedMeals: current.plannedMeals.map(meal => meal.id === mealPicker.replaceMealId ? { ...meal, recipeId, manualTitle: undefined, selectedIngredientIds: [], extraSideIngredients: [] } : meal) };
      return {
        ...current,
        plannedMeals: [
          ...current.plannedMeals,
          {
            id: createId("meal"),
            date,
            slot,
            recipeId,
            peopleCount: slot === "dinner" || (slot === "lunch" && (current.lunchAttendance?.[date] || current.settings.weeklyDefaults?.[weekdayForDate(date)]?.lunch !== undefined)) ? attendancePortions(attendanceForSlot(current, date, slot), current.settings.defaultPeople) : current.settings.defaultPeople,
            portionSource: slot === "dinner" || slot === "lunch" ? "diners" as const : "manual" as const,
            selectedIngredientIds: [],
            extraSideIngredients: []
          }
        ]
      };
    });
    setMealPicker(null);
    setMealPickerQuery("");
  }

  function planSuggestedRecipes(recipeIds: string[]) {
    const displayedDates = days.map(formatDateKey);
    const displayedDateSet = new Set(displayedDates);

    updateState((current) => {
      const plannedMeals = [...current.plannedMeals];
      const occupiedSlots = new Set(plannedMeals.map((meal) => `${meal.date}:${meal.slot}`));
      const alreadyPlannedRecipeIds = new Set(
        plannedMeals
          .filter((meal) => displayedDateSet.has(meal.date) && meal.recipeId)
          .map((meal) => meal.recipeId as string)
      );

      recipeIds.forEach((recipeId) => {
        if (alreadyPlannedRecipeIds.has(recipeId)) return;
        const recipe = current.recipes.find((item) => item.id === recipeId);
        if (!recipe) return;

        const recipeSlots = normalizeMealTypes(recipe.mealTypes).filter((slot) => !current.settings.hiddenSlots.includes(slot));
        const candidateSlots = recipeSlots.length > 0 ? recipeSlots : visibleSlots.length > 0 ? visibleSlots : ["dinner" as MealSlot];
        let target: { date: string; slot: MealSlot } | null = null;

        for (const date of displayedDates) {
          const availableSlot = candidateSlots.find((slot) =>
            !occupiedSlots.has(`${date}:${slot}`) &&
            (slot !== "dinner" || recipeAllowedForState(current, recipe, date)) &&
            (slot !== "lunch" || dinnerNeedsMeal(attendanceForSlot(current, date, "lunch")))
          );
          if (availableSlot) {
            target = { date, slot: availableSlot };
            break;
          }
        }

        if (!target) return;
        const selectedTarget = target;
        plannedMeals.push({
          id: createId("meal"),
          date: selectedTarget.date,
          slot: selectedTarget.slot,
          recipeId,
          peopleCount: selectedTarget.slot === "dinner"
            ? attendancePortions(attendanceForSlot(current, selectedTarget.date, "dinner"), current.settings.defaultPeople)
            : selectedTarget.slot === "lunch"
              ? attendancePortions(attendanceForSlot(current, selectedTarget.date, "lunch"), current.settings.defaultPeople)
              : current.settings.defaultPeople,
          portionSource: selectedTarget.slot === "dinner" || selectedTarget.slot === "lunch" ? "diners" : "manual",
          notes: "Uses food already at home"
        });
        occupiedSlots.add(`${selectedTarget.date}:${selectedTarget.slot}`);
        alreadyPlannedRecipeIds.add(recipeId);
      });

      return { ...current, plannedMeals };
    });
  }

  function applyAutoDinnerPlan(plan: AutoDinnerPlanResult) {
    updateState((current) => {
      const retainedMeals = plan.mode === "replace"
        ? current.plannedMeals.filter(
            (meal) => !(meal.slot === "dinner" && meal.date >= plan.startDate && meal.date <= plan.endDate && dinnerNeedsMeal(attendanceForSlot(current, meal.date, "dinner")))
          )
        : current.plannedMeals;
      const occupiedDinnerDates = new Set(
        retainedMeals
          .filter((meal) => meal.slot === "dinner" && meal.date >= plan.startDate && meal.date <= plan.endDate)
          .map((meal) => meal.date)
      );
      const generatedMeals = plan.entries
        .filter((entry) => plan.mode === "replace" || !occupiedDinnerDates.has(entry.date))
        .filter((entry) => current.recipes.some((recipe) => recipe.id === entry.recipeId && recipeAllowedForState(current, recipe, entry.date)))
        .map((entry) => ({
          id: createId("meal"),
          date: entry.date,
          slot: "dinner" as const,
          recipeId: entry.recipeId,
          peopleCount: attendancePortions(attendanceForSlot(current, entry.date, "dinner"), current.settings.defaultPeople),
          portionSource: "diners" as const,
          selectedIngredientIds: [...entry.selectedIngredientIds],
          extraSideIngredients: entry.extraSideIngredients.map((ingredient) => ({
            ...ingredient,
            quantity: typeof ingredient.quantity === "number" ? ingredient.quantity * attendancePortions(attendanceForSlot(current, entry.date, "dinner"), current.settings.defaultPeople) / Math.max(0.25, entry.peopleCount ?? current.settings.defaultPeople) : ingredient.quantity,
            id: createId("planned_side")
          })),
          notes: entry.coveredUseUpIngredients.length
            ? `Auto planned · uses ${entry.coveredUseUpIngredients.join(", ")}`
            : "Auto planned"
        }));

      return { ...current, plannedMeals: [...retainedMeals, ...generatedMeals] };
    });
    setWeekStart(plan.startDate);
  }

  function addManualPlannedMeal(date: string, slot: MealSlot, title: string) {
    const manualTitle = title.trim();
    if (!manualTitle) return;

    if (mealPicker?.replaceMealId) {
      updateState(current => ({ ...current, plannedMeals: current.plannedMeals.map(meal => meal.id === mealPicker.replaceMealId
        ? { ...meal, recipeId: undefined, manualTitle, selectedIngredientIds: [], extraSideIngredients: [], notes: undefined } : meal) }));
      setMealPicker(null);
      setMealPickerQuery("");
      return;
    }
    updateState((current) => ({
      ...current,
      plannedMeals: [
        ...current.plannedMeals,
        {
          id: createId("meal"),
          date,
          slot,
          manualTitle,
          peopleCount: current.settings.defaultPeople
        }
      ]
    }));
    setMealPicker(null);
    setMealPickerQuery("");
  }

  function movePlannedMeal(id: string, date: string, slot: MealSlot) {
    updateState((current) => ({
      ...current,
      plannedMeals: current.plannedMeals.map((meal) => (meal.id === id ? { ...(meal.portionSource === "diners" && meal.notes !== "Leftovers" && (slot === "dinner" || slot === "lunch") ? scaleMealPortions(meal, dinnerNeedsMeal(attendanceForSlot(current, date, slot)) ? attendancePortions(attendanceForSlot(current, date, slot), current.settings.defaultPeople) + (meal.extraPortions ?? 0) : 0) : meal), date, slot } : meal))
    }));
  }

  function updatePlannedMeal(id: string, patch: Partial<AppState["plannedMeals"][number]>) {
    const normalizedPatch =
      typeof patch.peopleCount === "number" ? { ...patch, peopleCount: Math.max(0, patch.peopleCount) } : patch;

    updateState((current) => ({
      ...current,
      plannedMeals: current.plannedMeals.map((meal) => (meal.id === id ? { ...(typeof normalizedPatch.peopleCount === "number" ? { ...scaleMealPortions(meal, normalizedPatch.peopleCount), portionSource: "manual" as const } : meal), ...normalizedPatch } : meal))
    }));
  }

  function removePlannedMeal(id: string) {
    updateState(current => removeMealFromPlan(current, id));
  }

  function addLeftoverLunch(meal: (typeof state.plannedMeals)[number]) {
    updateState(current => addLeftoverMeal(current, meal));
  }

  function moveWeek(direction: -1 | 1) {
    setWeekStart((current) => formatDateKey(addDays(new Date(`${current}T12:00:00`), direction * plannerDayCount)));
  }

  function updateDayNote(date: string, note: string) {
    updateState((current) => {
      const dayNotes = { ...current.dayNotes };
      dayNotes[date] = note;

      return { ...current, dayNotes };
    });
  }

  async function syncPublishedRecipe(recipe: Recipe) {
    const householdId = cloudHouseholdIdRef.current;
    if (!householdId || !multiHouseholdReadyRef.current || isBundledGlobalRecipe(recipe.id)) return;
    if (recipe.catalogSourceHouseholdId && recipe.catalogSourceHouseholdId !== householdId) return;
    await householdSyncRef.current?.sync();
  }

  async function updateRecipeReaction(recipeId: string, reaction?: RecipeReaction) {
    const previousReaction = recipeReactions[recipeId];
    const nextReactions = { ...recipeReactions };
    if (reaction) nextReactions[recipeId] = reaction;
    else delete nextReactions[recipeId];
    setRecipeReactions(nextReactions);

    const client = getSupabaseClient();
    const householdId = cloudHouseholdIdRef.current;
    const accountId = cloudAccountIdRef.current;
    if (!client || !householdId || !accountId || !multiHouseholdReadyRef.current) {
      window.localStorage.setItem(localReactionStorageKey, JSON.stringify(nextReactions));
      return;
    }

    const result = reaction
      ? await client.from("recipe_reactions").upsert({
          household_id: householdId,
          recipe_id: recipeId,
          user_id: accountId,
          reaction,
          updated_at: new Date().toISOString()
        }, { onConflict: "household_id,recipe_id,user_id" })
      : await client
          .from("recipe_reactions")
          .delete()
          .eq("household_id", householdId)
          .eq("recipe_id", recipeId)
          .eq("user_id", accountId);

    if (result.error) {
      const restored = { ...nextReactions };
      if (previousReaction) restored[recipeId] = previousReaction;
      else delete restored[recipeId];
      setRecipeReactions(restored);
      setCloudMessage(`Meal rating could not be saved: ${result.error.message}`);
      return;
    }

    await loadRecipeCommunityData(householdId, stateRef.current.recipes);
  }

  async function saveDraft() {
    if (reviewRecipe(draft, state.recipes, editingRecipeId).some(issue => issue.blocking)) return;
    setImportStatus("Saving recipe...");

    try {
      if (draft.inboxUrl && !inboxReady) throw new Error("Open an editable household before saving this shared recipe.");
      if (cloudHouseholdIdRef.current && !householdSyncRef.current?.ready) throw new Error("Load your cloud household before saving this recipe. Your draft is retained.");
      const saveScope = cloudHouseholdIdRef.current;
      const recipeId = editingRecipeId ?? createId("recipe");
      let mealImagePath = draft.mealImagePath;
      let mealImageUrl = draft.mealImageUrl;

      if (mealImageUrl?.startsWith("data:image/")) {
        mealImagePath = await uploadRecipeImage(recipeId, mealImageUrl);
        mealImageUrl = undefined;
      }
      if (saveScope !== cloudHouseholdIdRef.current) throw new Error("Household changed while saving. Reopen your draft in its original household.");

      const cleanedDraft: ImportDraft = cleanRecipeTags({
        ...draft,
        mealImagePath,
        mealImageUrl,
        title: draft.title.trim() || "Untitled recipe",
        servings: Math.max(1, Number(draft.servings) || 4),
        mealTypes: normalizeMealTypes(draft.mealTypes),
        source: draft.source?.trim(),
        suppressedAutoTags: normalizeSuppressedAutomaticTags(draft.suppressedAutoTags),
        tags: parseTags(tagInput),
        householdTags: preferenceTags(draft),
        provenanceTags: sourceTags(draft),
        ingredients: draft.ingredients
          .filter((ingredient) => ingredient.name.trim())
          .map((ingredient) => {
            return {
              ...ingredient,
              id: ingredient.id || createId("ing"),
              unit: normalizeUnit(ingredient.unit),
              category: ingredient.category || inferCategory(ingredient.name),
              canonicalName:
                normalizeIngredientAliasKey(ingredient.canonicalName ?? "") ||
                canonicalizeIngredientName(ingredient.name, state.settings.ingredientAliases).canonicalName,
              needsReview: ingredient.needsReview ?? ingredient.confidence === "low",
              role: ingredient.role ?? "required"
            };
          }),
        instructions: draft.instructions.map((step) => step.trim()).filter(Boolean)
      });
      const existingRecipe = editingRecipeId ? state.recipes.find((item) => item.id === editingRecipeId) : undefined;
      let recipe: Recipe = {
        ...draftToRecipe(cleanedDraft),
        id: recipeId,
        favorite: existingRecipe?.favorite ?? cleanedDraft.tags.includes("favorite"),
        createdAt: existingRecipe?.createdAt ?? new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        catalogSourceHouseholdId: existingRecipe?.catalogSourceHouseholdId,
        catalogEntryId: existingRecipe?.catalogEntryId
      };

      if (editingRecipeId && !editingRecipeBaseRef.current) throw new Error("This older draft has no saved comparison version. Save it as a new recipe, or reopen the latest recipe before editing, to avoid overwriting another device's changes.");
      if (editingRecipeId && editingRecipeBaseRef.current?.id === editingRecipeId) {
        const currentRecipe = stateRef.current.recipes.find(item => item.id === editingRecipeId);
        const merged = mergeEditedRecipe(editingRecipeBaseRef.current, recipe, currentRecipe);
        if (merged.conflicts.length || !merged.recipe) throw new Error(`This recipe changed on another device while you were editing (${merged.conflicts.join(", ") || "recipe removed"}). Your draft is retained. Compare it with the latest recipe before updating it.`);
        recipe = merged.recipe;
      }

      updateState((current) => {
        if (editingRecipeId) {
          const existing = current.recipes.find((item) => item.id === editingRecipeId);
          return {
            ...current,
            recipes: current.recipes.map((item) =>
              item.id === editingRecipeId
                ? recipe
                : item
            )
          };
        }

        return {
          ...current,
          ...(draft.inboxUrl && cloudUser ? { recipeInbox: Object.fromEntries(Object.entries(current.recipeInbox ?? {}).filter(([url]) => url !== draft.inboxUrl)) } : {}),
          recipes: [recipe, ...current.recipes]
        };
      });

      pendingSavedDraftRef.current = { id: draft.id, recipeId, scope: draftScope, deviceInboxUrl: !cloudUser ? draft.inboxUrl : undefined };
      setImportText(""); setImportUrl(""); handlePhotoChange(null);
      applyDraft(emptyDraft());
      setEditingRecipeId(null);
      setImportMode("manual");
      if (draft.inboxUrl) {
        setInboxMessage(`Saved ${recipe.title}.`); advanceInbox();
      } else setActiveView(returnFromSnackRecipe ? "guided" : "recipes");
      void syncPublishedRecipe(recipe).catch((error) => {
        const message = error instanceof Error ? error.message : "The shared recipe catalogue could not be updated.";
        setCloudMessage(`Recipe saved to this household. ${message}`);
      });
    } catch (error) {
      const warning = error instanceof Error ? error.message : "The recipe could not be saved.";
      setDraft((current) => ({ ...current, warnings: Array.from(new Set([...current.warnings, warning])) }));
    } finally {
      setImportStatus("");
    }
  }

  function editRecipe(recipe: Recipe) {
    editingRecipeBaseRef.current = structuredClone(recipe);
    const fromAnotherHousehold =
      Boolean(recipe.catalogSourceHouseholdId) && recipe.catalogSourceHouseholdId !== cloudHouseholdIdRef.current;
    applyDraft({
      ...recipeToDraft(recipe),
      title: fromAnotherHousehold ? `${recipe.title} copy` : recipe.title,
      visibility: fromAnotherHousehold ? "household" : recipe.visibility
    });
    setEditingRecipeId(fromAnotherHousehold ? null : recipe.id);
    if (fromAnotherHousehold) setCloudMessage("This shared recipe will be saved as an editable copy for the current household.");
    setImportMode("manual");
    setActiveView("add");
  }

  function duplicateRecipe(recipe: Recipe) {
    const copy = draftToRecipe({
      ...recipeToDraft(recipe),
      title: `${recipe.title} copy`,
      visibility: "household",
      ingredients: recipe.ingredients.map((ingredient) => ({ ...ingredient, id: createId("ing") })),
      importedFrom: "manual"
    });
    updateState((current) => ({ ...current, recipes: [{ ...copy, favorite: false }, ...current.recipes] }));
  }

  function deleteRecipe(recipeId: string) {
    const recipe = state.recipes.find((item) => item.id === recipeId);
    updateState((current) => ({
      ...current,
      recipes: current.recipes.filter((recipe) => recipe.id !== recipeId),
      plannedMeals: current.plannedMeals.filter((meal) => meal.recipeId !== recipeId)
    }));
    if (recipe) {
      void syncPublishedRecipe({ ...recipe, visibility: "household" }).catch((error) => {
        setCloudMessage(error instanceof Error ? error.message : "The shared recipe catalogue could not be updated.");
      });
    }
  }

  function toggleFavorite(recipeId: string) {
    updateState((current) => ({
      ...current,
      recipes: current.recipes.map((recipe) =>
        recipe.id === recipeId ? { ...recipe, favorite: !recipe.favorite, updatedAt: new Date().toISOString() } : recipe
      )
    }));
  }

  function batchAddRecipeTags(recipeIds: string[], tags: string[]) {
    const selectedIds = new Set(recipeIds);
    const cleanTags = parseTags(tags.join(","));
    if (!selectedIds.size || !cleanTags.length) return;

    const updatedAt = new Date().toISOString();
    const updatedRecipes = state.recipes
      .filter((recipe) => selectedIds.has(recipe.id))
      .map((recipe) => ({ ...addRecipeTags(recipe, cleanTags), updatedAt }));
    const updatedById = new Map(updatedRecipes.map((recipe) => [recipe.id, recipe]));

    updateState((current) => ({
      ...current,
      recipes: current.recipes.map((recipe) => updatedById.get(recipe.id) ?? recipe)
    }));
    void Promise.all(updatedRecipes.map((recipe) => syncPublishedRecipe(recipe))).catch((error) => {
      setCloudMessage(error instanceof Error ? error.message : "The shared recipe tags could not be updated.");
    });
  }

  function batchAssignRecipeGroups(ids: string[], group: string) {
    const updatedAt = new Date().toISOString();
    updateState(current => ({ ...current, recipes: assignSnackGroup(current.recipes, ids, group, updatedAt) }));
    const selected = new Set(ids);
    void Promise.all(assignSnackGroup(state.recipes, ids, group, updatedAt).filter(recipe => selected.has(recipe.id)).map(syncPublishedRecipe)).catch(error => {
      setCloudMessage(error instanceof Error ? error.message : "The shared recipe columns could not be updated.");
    });
  }

  function applyTagCleanup(ids: string[], decisions: TagDecisions) {
    const selected = new Set(ids);
    const updatedAt = new Date().toISOString();
    const updatedRecipes = stateRef.current.recipes.filter(recipe => selected.has(recipe.id)).map(recipe => ({ ...cleanRecipeTags(recipe, decisions), updatedAt }));
    const updatedById = new Map(updatedRecipes.map(recipe => [recipe.id, recipe]));
    updateState(current => ({ ...current, recipes: current.recipes.map(recipe => updatedById.get(recipe.id) ?? recipe) }));
    setTagCleanupOpen(false);
    void Promise.all(updatedRecipes.map(syncPublishedRecipe)).catch(error => setCloudMessage(error instanceof Error ? error.message : "The shared recipe tags could not be updated."));
  }

  function updateDraftIngredient(id: string, patch: Partial<Ingredient>) {
    const hasCanonicalNamePatch = Object.prototype.hasOwnProperty.call(patch, "canonicalName");

    setDraft((current) => ({
      ...current,
      ingredients: current.ingredients.map((ingredient) =>
        ingredient.id === id
          ? {
              ...ingredient,
              ...patch,
              reviewed: patch.reviewed ?? false,
              category: patch.name && !patch.category ? inferCategory(patch.name) : patch.category ?? ingredient.category,
              canonicalName: hasCanonicalNamePatch
                ? patch.canonicalName
                : patch.name
                  ? canonicalizeIngredientName(patch.name, state.settings.ingredientAliases).canonicalName
                  : ingredient.canonicalName,
              needsReview: patch.needsReview ?? ingredient.needsReview
            }
          : ingredient
      )
    }));
  }

  function addDraftIngredient() {
    setDraft((current) => ({
      ...current,
      ingredients: [
        { id: createId("ing"), name: "", unit: "", category: "Other", canonicalName: "", confidence: "medium", role: "required" },
        ...current.ingredients
      ]
    }));
  }

  function rememberShoppingNameVariant(ingredientName: string, shoppingName: string) {
    const cleanShoppingName = normalizeIngredientAliasKey(shoppingName);
    if (!ingredientName.trim() || !cleanShoppingName) return;

    const aliasEntries = aliasKeysForIngredientName(ingredientName).map((aliasKey) => [aliasKey, cleanShoppingName] as const);
    const variantGroupKey = shoppingNameVariantGroupKey(ingredientName, cleanShoppingName);
    updateState((current) => ({
      ...current,
      settings: {
        ...current.settings,
        ingredientAliases: {
          ...current.settings.ingredientAliases,
          ...Object.fromEntries(aliasEntries)
        },
        shoppingNameVariants: {
          ...current.settings.shoppingNameVariants,
          [variantGroupKey]: Array.from(
            new Set([...(current.settings.shoppingNameVariants[variantGroupKey] ?? []), cleanShoppingName])
          )
        }
      }
    }));
  }

  function removeDraftIngredient(id: string) {
    setDraft((current) => ({
      ...current,
      ingredients: current.ingredients.filter((ingredient) => ingredient.id !== id)
    }));
  }

  function updateInstruction(index: number, value: string) {
    setDraft((current) => ({
      ...current,
      instructions: current.instructions.map((step, stepIndex) => (stepIndex === index ? value : step))
    }));
  }

  function addInstruction() {
    setDraft((current) => ({ ...current, instructions: ["", ...current.instructions] }));
  }

  function removeInstruction(index: number) {
    setDraft((current) => ({
      ...current,
      instructions: current.instructions.filter((_step, stepIndex) => stepIndex !== index)
    }));
  }

  async function extractFromText(event: FormEvent) {
    event.preventDefault();
    setImportStatus("Extracting recipe text...");

    try {
      const response = await fetch("/api/import/text", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: importText })
      });
      if (!response.ok) throw new Error("Import failed");
      applyDraft((await response.json()) as ImportDraft, true);
    } catch {
      applyDraft(parseRecipeText(importText, "paste"), true);
    } finally {
      setImportStatus("");
    }
  }

  async function extractFromUrl(event: FormEvent) {
    event.preventDefault();
    setImportStatus("Reading recipe page...");

    try {
      applyDraft(await readRecipePage(importUrl), true);
    } catch (error) {
      applyDraft({
        ...emptyDraft(),
        title: "URL import draft",
        source: importUrl,
        sourceUrl: importUrl,
        importedFrom: "url",
        warnings: [
          error instanceof Error ? error.message : "The page could not be imported automatically.",
          "Paste the recipe text into the text importer or fill the review fields manually."
        ]
      });
    } finally {
      setImportStatus("");
    }
  }

  async function readRecipePhoto(useGemini: boolean) {
    if (!currentPhoto || importStatus) return;
    const consent = useGemini
      ? "Send this preview to Google Gemini to read the recipe?"
      : "Send this preview to OCR.Space for text extraction? This will not run Gemini.";
    if (!window.confirm(consent)) return;

    const controller = new AbortController();
    photoRequest.current = controller;
    setPhotoError("");
    setImportStatus(useGemini ? "Reading photo with Gemini..." : "Reading photo with OCR.Space...");
    try {
      let payload: ImportDraft;
      if (useGemini) {
        payload = await verification.extractPhoto(currentPhoto.dataUrl, currentPhoto.cropMode, controller.signal);
      } else {
        const formData = new FormData();
        formData.append("source", "ocr-space");
        formData.append("cropMode", currentPhoto.cropMode);
        formData.append("photo", currentPhoto.file);
        const response = await fetch("/api/import/photo", { method: "POST", body: formData, signal: controller.signal });
        const result: ImportDraft | { error: string } | null = await response.json().catch(() => null);
        if (!result || !response.ok || "error" in result) {
          throw new Error(result && "error" in result ? result.error : "Online OCR failed. Please try again.");
        }
        payload = result;
      }
      if (controller.signal.aborted) return;
      const raw = payload.rawText || payload.sourceText || "";
      setPhotoRawText(useGemini ? raw : cleanOcrRecipeText(raw));
      applyDraft({ ...payload, importedFrom: "photo", source: currentPhoto.original.name, photoDataUrl: currentPhoto.dataUrl });
    } catch (error) {
      if (!controller.signal.aborted) {
        setPhotoError(error instanceof Error ? error.message : "Photo import failed.");
      }
    } finally {
      if (photoRequest.current === controller) {
        photoRequest.current = null;
        setImportStatus("");
      }
    }
  }

  function handlePhotoChange(file: File | null) {
    if (photoRequest.current) {
      photoRequest.current.abort();
      photoRequest.current = null;
      setImportStatus("");
    }
    setPhotoFile(file);
    setPhotoError("");
    setPreparedPhoto(null);
    setPhotoRawText("");
    setPhotoRotation(0);
    setPhotoCropMode("whole");
  }

  function reparsePhotoRawText() {
    const text = cleanOcrRecipeText(photoRawText);
    if (!text.trim()) return;
    const payload = draftFromOcrText(text, photoFile?.name || "Photo import");
    applyDraft({
      ...payload,
      source: payload.source ?? photoFile?.name ?? draft.source,
      photoDataUrl: draft.photoDataUrl,
      warnings: Array.from(new Set(["Raw OCR text was re-parsed. Review before saving.", ...payload.warnings]))
    });
    setPhotoRawText(text);
  }

  function moveOcrLineToIngredients(line: string) {
    const cleanedLine = line.trim();
    if (!cleanedLine) return;
    const parsed = parseIngredientLine(cleanedLine, { strict: false });
    setDraft((current) => ({
      ...current,
      ingredients: [
        ...current.ingredients,
        {
          ...parsed,
          originalLine: cleanedLine,
          confidence: parsed.confidence === "high" ? "medium" : parsed.confidence,
          needsReview: true
        }
      ],
      warnings: Array.from(new Set([...current.warnings, "A raw OCR line was moved into ingredients. Check the quantity and unit."]))
    }));
  }

  function moveOcrLineToMethod(line: string) {
    const cleanedLine = line.trim();
    if (!cleanedLine) return;
    setDraft((current) => ({
      ...current,
      instructions: [...current.instructions.filter((step) => step.trim() !== "Add cooking instructions."), cleanedLine],
      warnings: Array.from(new Set([...current.warnings, "A raw OCR line was moved into the method."]))
    }));
  }

  function addBulkManualShoppingItems(items: ShoppingListItem[]) {
    updateState(current => ({ ...current, manualShoppingItems: mergeManualShoppingItems([...current.manualShoppingItems, ...items]) }));
  }

  function addCommonManualShoppingItem(itemName: string, extraQuantity?: string) {
    const item = createManualShoppingItemFromLine(itemName, shoppingRangeKey);
    if (!item) return;
    if (extraQuantity?.trim()) {
      item.displayQuantity = extraQuantity.trim();
      const parsed = parseIngredientLine(`${extraQuantity} ${itemName}`, { strict: false });
      item.quantity = parsed.quantity;
      item.unit = parsed.unit;
      item.additional = true;
    }

    updateState((current) => ({
      ...current,
      manualShoppingItems: extraQuantity?.trim()
        ? [...current.manualShoppingItems, item]
        : mergeManualShoppingItems([...current.manualShoppingItems, item])
    }));
  }

  function updateShoppingItemCategory(item: ShoppingListItem, category: GroceryCategory) {
    updateState((current) => ({
      ...current,
      settings: {
        ...current.settings,
        shoppingCategoryOverrides: {
          ...current.settings.shoppingCategoryOverrides,
          [shoppingItemCategoryKey(item, current.settings.ingredientAliases)]: category
        }
      },
      manualShoppingItems: current.manualShoppingItems.map((manual) => manual.id === item.id ? { ...manual, category } : manual)
    }));
  }

  function updateCommonExtraItems(items: string[]) {
    updateState((current) => ({
      ...current,
      settings: updateCommonExtraProfileChoices(current.settings, commonExtraProfileKey, items)
    }));
  }

  function completeShoppingList() {
    updateState(current => finalizeGuidedList(current, commonExtraProfileKey));
  }

  function updateSupply(item: ShoppingListItem, check: SupplyCheck) {
    updateState(current => {
      const shop = current.guidedShop!;
      const basketChecks = { ...shop.basketChecks }, asdaShoppingStatus = { ...current.asdaShoppingStatus };
      delete basketChecks[item.id];
      delete asdaShoppingStatus[storeStatusItemKey(shop, item.id)];
      return { ...current, asdaShoppingStatus, guidedShop: { ...shop, supplyChecks: { ...shop.supplyChecks, [item.id]: check }, basketChecks } };
    });
  }

  function applyShoppingDates(start: string, end: string) { updateState(current => changeShopDates(current, start, end)); }

  function removeGuidedMeal(id: string) {
    updateState(current => removeMealFromPlan(current, id, true));
  }

  function saveOccasionalItems(items: OccasionalItem[]) {
    updateState(current => ({
      ...current,
      settings: updateOccasionalItems(current.settings, commonExtraProfileKey, items)
    }));
  }

  function clearManualShoppingItemsForRange() {
    updateState((current) => {
      const removedIds = new Set(
        current.manualShoppingItems.filter((item) => !isKitchenExtra(item.id) && item.shoppingRangeKey === shoppingRangeKey).map((item) => item.id)
      );
      if (!removedIds.size) return current;
      const removedStatusKeys = new Set(Array.from(removedIds, (itemId) => storeStatusItemKey(shoppingDateRange, itemId)));

      return {
        ...current,
        manualShoppingItems: current.manualShoppingItems.filter((item) => isKitchenExtra(item.id) || item.shoppingRangeKey !== shoppingRangeKey),
        shoppingChecks: Object.fromEntries(Object.entries(current.shoppingChecks).filter(([itemId]) => !removedIds.has(itemId))),
        asdaShoppingStatus: Object.fromEntries(
          Object.entries(current.asdaShoppingStatus).filter(([statusKey]) => !removedStatusKeys.has(statusKey))
        )
      };
    });
  }

  function toggleShoppingItem(id: string, checked: boolean) {
    const statusKey = storeStatusItemKey(shoppingDateRange, id);
    updateState(current => setBasketItem(current, id, checked));
    syncAsdaHelperItemStatus(id, statusKey, checked ? "added" : undefined);
  }

  function unselectAllShoppingItems() {
    const checkedItems = buyItems.filter((item) => item.checked);
    if (!checkedItems.length) return;
    const checkedIds = new Set(checkedItems.map((item) => item.id));
    const statusKeys = new Map(
      checkedItems.map((item) => [item.id, storeStatusItemKey(shoppingDateRange, item.id)] as const)
    );

    updateState((current) => {
      const basketChecks = { ...current.guidedShop!.basketChecks };
      const asdaShoppingStatus = { ...current.asdaShoppingStatus };

      checkedIds.forEach((itemId) => {
        delete basketChecks[itemId];
        const statusKey = statusKeys.get(itemId);
        if (statusKey && asdaShoppingStatus[statusKey] === "added") delete asdaShoppingStatus[statusKey];
      });

      return {
        ...current,
        guidedShop: { ...current.guidedShop!, basketChecks },
        asdaShoppingStatus,
        manualShoppingItems: current.manualShoppingItems.map((item) =>
          checkedIds.has(item.id) ? { ...item, checked: false } : item
        )
      };
    });

    statusKeys.forEach((statusKey, itemId) => syncAsdaHelperItemStatus(itemId, statusKey));
  }

  function updateManualShoppingItem(id: string, patch: Partial<ShoppingListItem>) {
    updateState((current) => {
      const existingItem = current.manualShoppingItems.find((item) => item.id === id);
      if (typeof patch.displayQuantity === "string") {
        const parsed = parseIngredientLine(`${patch.displayQuantity} ${patch.name ?? existingItem?.name ?? "item"}`, { strict: false });
        patch = { ...patch, quantity: parsed.quantity, unit: parsed.unit };
      }
      const updatedPatch = patch.name?.trim()
        ? { ...patch, canonicalName: canonicalizeIngredientName(patch.name, current.settings.ingredientAliases).canonicalName }
        : patch;
      const asdaProductLinks = { ...current.asdaProductLinks };
      const asdaProductSelections = { ...current.asdaProductSelections };

      if (existingItem && patch.name?.trim()) {
        const previousKey = shoppingPreferenceKey(existingItem);
        const nextKey = shoppingPreferenceKey({ name: patch.name.trim() });
        const rememberedProductUrl = asdaProductLinks[previousKey];

        if (nextKey && previousKey !== nextKey && rememberedProductUrl && !asdaProductLinks[nextKey]) {
          asdaProductLinks[nextKey] = rememberedProductUrl;
        }
        if (nextKey && previousKey !== nextKey && asdaProductSelections[previousKey] && !asdaProductSelections[nextKey]) {
          asdaProductSelections[nextKey] = asdaProductSelections[previousKey];
        }
      }

      return {
        ...current,
        asdaProductLinks,
        asdaProductSelections,
        settings: existingItem && patch.category ? {
          ...current.settings,
          shoppingCategoryOverrides: {
            ...current.settings.shoppingCategoryOverrides,
            [shoppingItemCategoryKey({ ...existingItem, ...updatedPatch }, current.settings.ingredientAliases)]: patch.category
          }
        } : current.settings,
        manualShoppingItems: mergeManualShoppingItems(
          current.manualShoppingItems.map((item) =>
            item.id === id ? { ...item, ...updatedPatch, manual: true } : item
          )
        )
      };
    });
  }

  function deleteShoppingItem(item: ShoppingListItem) {
    const dashboardParts = (item.matchedParts ?? [item]).filter(part => isKitchenExtra(part.id));
    if (dashboardParts.length) {
      updateState(current => dashboardParts.reduce((next, part) => withdrawKitchenExtra(next, part.id), current));
      return;
    }
    const hiddenItemKey = shoppingHiddenItemKey(shoppingDateRange, item.id);

    updateState((current) => {
      if (item.manual) {
        return {
          ...current,
          manualShoppingItems: current.manualShoppingItems.filter((manual) => manual.id !== item.id)
        };
      }

      return {
        ...current,
        hiddenShoppingItems: { ...current.hiddenShoppingItems, [hiddenItemKey]: true }
      };
    });
  }

  function restoreHiddenGeneratedShoppingItems() {
    updateState((current) => ({
      ...current,
      hiddenShoppingItems: Object.fromEntries(
        Object.entries(current.hiddenShoppingItems).filter(([key]) => !key.startsWith(shoppingHiddenPrefix))
      )
    }));
  }

  function updateAsdaProductLink(itemKey: string, value: string) {
    const normalizedUrl = normalizeStoreUrl(value);

    updateState((current) => {
      const asdaProductLinks = { ...current.asdaProductLinks };
      const asdaProductSelections = { ...current.asdaProductSelections };
      const previousSelection = asdaProductSelections[itemKey];

      if (normalizedUrl) {
        asdaProductLinks[itemKey] = normalizedUrl;
        if (previousSelection && normalizeStoreUrl(previousSelection.productUrl) !== normalizedUrl) {
          delete asdaProductSelections[itemKey];
        }
      } else {
        delete asdaProductLinks[itemKey];
        delete asdaProductSelections[itemKey];
      }

      return { ...current, asdaProductLinks, asdaProductSelections };
    });
  }

  function updateAsdaShoppingStatus(itemId: string, status?: StoreShoppingStatus) {
    const statusKey = storeStatusItemKey(shoppingDateRange, itemId);

    updateState((current) => {
      const asdaShoppingStatus = { ...current.asdaShoppingStatus };

      if (status) {
        asdaShoppingStatus[statusKey] = status;
      } else {
        delete asdaShoppingStatus[statusKey];
      }

      const basketChecks = { ...current.guidedShop!.basketChecks };
      if (status !== "added") delete basketChecks[itemId];
      return { ...current, asdaShoppingStatus, guidedShop: { ...current.guidedShop!, basketChecks } };
    });
  }

  function resetCurrentAsdaRun() {
    updateState((current) => ({
      ...current,
      guidedShop: { ...current.guidedShop!, basketChecks: {} },
      asdaShoppingStatus: Object.fromEntries(
        Object.entries(current.asdaShoppingStatus).filter(([key]) => !key.startsWith(asdaStatusPrefix))
      )
    }));
  }

  async function copyShoppingList() {
    if (exportBlocked) return;
    const text = buyItems.filter(item => !item.checked)
      .map((item) => {
        const conversion = item.conversionNotes?.length ? ` (${item.conversionNotes.join("; ")})` : "";
        return `${item.checked ? "[x]" : "[ ]"} ${item.displayQuantity ? `${item.displayQuantity} ` : ""}${item.name}${conversion}`;
      })
      .join("\n");
    await navigator.clipboard.writeText(text);
  }

  function updateSettings(patch: Partial<AppState["settings"]>) {
    updateState((current) => {
      const next = { ...current, settings: { ...current.settings, ...patch } };
      return patch.weeklyDefaults ? refreshDinerPortions(next, current) : next;
    });
  }

  async function resolveSnapshotOwnerForUser(userId: string, email?: string | null) {
    const client = getSupabaseClient();
    const normalizedEmail = email?.trim().toLowerCase();

    if (!client || !normalizedEmail) return userId;

    const { data, error } = await client
      .from("household_snapshot_members")
      .select("owner_user_id")
      .eq("member_email", normalizedEmail)
      .limit(1)
      .maybeSingle();

    if (error) {
      setCloudMessage(`Shared household lookup failed: ${error.message}. Using your own household.`);
      return userId;
    }

    const ownerUserId = typeof data?.owner_user_id === "string" ? data.owner_user_id : userId;

    if (ownerUserId !== userId) {
      setCloudMessage(`Using shared household for ${normalizedEmail}.`);
    }

    return ownerUserId;
  }

  function parseCloudHouseholds(value: unknown): CloudHousehold[] {
    if (!Array.isArray(value)) return [];
    return value.flatMap((item) => {
      const row = item as Partial<CloudHousehold>;
      if (typeof row.id !== "string" || typeof row.name !== "string") return [];
      const role: CloudHouseholdRole = row.role === "owner" || row.role === "viewer" ? row.role : "editor";
      return [{ id: row.id, name: row.name, role }];
    });
  }

  async function loadCatalogRecipes(snapshot: AppState) {
    const client = getSupabaseClient();
    if (!client || !multiHouseholdReadyRef.current) return snapshot;

    const { data, error } = await client
      .from("shared_recipe_catalog")
      .select("id, source_household_id, source_recipe_id, recipe_data, updated_at")
      .eq("active", true);

    if (error || !Array.isArray(data)) return snapshot;

    const recipes = [...snapshot.recipes];
    const recipeIndex = new Map(recipes.map((recipe, index) => [recipe.id, index]));

    data.forEach((row) => {
      if (row.source_household_id === cloudHouseholdIdRef.current) return;
      if (!row.recipe_data || typeof row.recipe_data !== "object") return;
      const rawRecipe = row.recipe_data as Recipe;
      if (typeof rawRecipe.id !== "string" || !rawRecipe.title) return;
      const catalogRecipe = hydrateRecipe({
        ...rawRecipe,
        visibility: "global",
        catalogEntryId: typeof row.id === "string" ? row.id : undefined,
        catalogSourceHouseholdId: typeof row.source_household_id === "string" ? row.source_household_id : undefined
      });
      const existingIndex = recipeIndex.get(catalogRecipe.id);

      if (existingIndex === undefined) {
        recipeIndex.set(catalogRecipe.id, recipes.length);
        recipes.push(catalogRecipeForHousehold(catalogRecipe));
        return;
      }

      const existing = recipes[existingIndex];
      const catalogOwnsExisting =
        existing.visibility === "global" &&
        (!existing.catalogSourceHouseholdId || existing.catalogSourceHouseholdId === catalogRecipe.catalogSourceHouseholdId);
      if (catalogOwnsExisting && catalogRecipe.catalogSourceHouseholdId !== cloudHouseholdIdRef.current && shouldReplaceRecipeWithCatalog(existing, catalogRecipe, row.updated_at)) {
        recipes[existingIndex] = catalogRecipeForHousehold(catalogRecipe, existing);
      }
    });

    return { ...snapshot, recipes };
  }

  async function loadRecipeCommunityData(householdId: string, recipes: Recipe[]) {
    const client = getSupabaseClient();
    const accountId = cloudAccountIdRef.current;
    if (!client || !accountId || !multiHouseholdReadyRef.current) return;

    const recipeIds = recipes.map((recipe) => recipe.id);
    const [reactionResult, popularityResult] = await Promise.all([
      client
        .from("recipe_reactions")
        .select("recipe_id, reaction")
        .eq("household_id", householdId)
        .eq("user_id", accountId),
      client.rpc("get_weekwise_recipe_popularity", { recipe_ids: recipeIds })
    ]);
    if (accountId !== cloudAccountIdRef.current || householdId !== cloudHouseholdIdRef.current) return;

    if (!reactionResult.error && Array.isArray(reactionResult.data)) {
      const reactions = Object.fromEntries(
        reactionResult.data.flatMap((row) => {
          const reaction = row.reaction as RecipeReaction;
          return typeof row.recipe_id === "string" && ["love", "like", "okay", "not_again"].includes(reaction)
            ? [[row.recipe_id, reaction] as const]
            : [];
        })
      );
      setRecipeReactions(reactions);
    }

    if (!popularityResult.error && Array.isArray(popularityResult.data)) {
      const popularity = Object.fromEntries(
        popularityResult.data.flatMap((row) => {
          if (typeof row.recipe_id !== "string") return [];
          return [[
            row.recipe_id,
            {
              loveCount: Number(row.love_count) || 0,
              likeCount: Number(row.like_count) || 0,
              okayCount: Number(row.okay_count) || 0,
              notAgainCount: Number(row.not_again_count) || 0,
              ratingCount: Number(row.rating_count) || 0,
              householdCount: Number(row.household_count) || 0,
              score: Number(row.popularity_score) || 0
            } satisfies RecipePopularitySummary
          ] as const];
        })
      );
      setRecipePopularity(popularity);
    }
  }

  async function connectCloudUser(user: User | null) {
    sessionUserRef.current = user;
    setAccountChecked(true);
    setCloudUser(user?.email ?? null);
    if (user && cloudAccountIdRef.current === user.id && householdSyncRef.current) { void householdSyncRef.current.sync(); return; }
    if (cloudAccountIdRef.current !== (user?.id ?? null)) {
      cloudHouseholdIdRef.current = null;
      setActiveHouseholdId(null);
      setCloudHouseholds([]);
      setMultiHouseholdReady(false);
      multiHouseholdReadyRef.current = false;
      setCloudMessage("");
    }
    const epoch = ++connectEpochRef.current;
    householdSyncRef.current?.close(); householdSyncRef.current = null;
    cloudLoadedRef.current = false; setSyncConflicts([]);
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);

    if (!user) {
      cloudAccountIdRef.current = null;
      cloudHouseholdIdRef.current = null;
      cloudLoadedRef.current = false;
      multiHouseholdReadyRef.current = false;
      setCloudLoaded(false);
      setCloudHouseholds([]);
      setActiveHouseholdId(null);
      setMultiHouseholdReady(false);
      setRecipePopularity({});
      setSyncStatus("local");
      return;
    }

    cloudAccountIdRef.current = user.id;
    setCloudLoaded(false);
    setSyncStatus("loading");
    const client = getSupabaseClient();
    const { data, error } = client
      ? await client.rpc("bootstrap_weekwise_households")
      : { data: null, error: new Error("Cloud sync is not configured.") };
    if (epoch !== connectEpochRef.current) return;
    const households = parseCloudHouseholds(data);

    if (error && !("code" in error && error.code === "PGRST202")) {
      // A network outage is not evidence that the multi-household schema is
      // missing. Reuse the selected household and its journal while offline.
      const storedHouseholdId = localStorage.getItem(`${activeHouseholdStoragePrefix}:${user.id}`);
      if (storedHouseholdId) {
        multiHouseholdReadyRef.current = true; setMultiHouseholdReady(true);
        cloudHouseholdIdRef.current = storedHouseholdId; setActiveHouseholdId(storedHouseholdId);
        await loadCloudSnapshotForUser(storedHouseholdId);
      } else {
        setSyncStatus("error"); setCloudMessage("Could not load your households. Reconnect and sign in again; your local data has not been replaced.");
      }
      return;
    }

    if (!error && households.length > 0) {
      multiHouseholdReadyRef.current = true;
      setMultiHouseholdReady(true);
      setCloudHouseholds(households);
      const storedHouseholdId = window.localStorage.getItem(`${activeHouseholdStoragePrefix}:${user.id}`);
      const householdId = households.some((household) => household.id === storedHouseholdId)
        ? storedHouseholdId as string
        : households[0].id;
      cloudHouseholdIdRef.current = householdId;
      setActiveHouseholdId(householdId);
      window.localStorage.setItem(`${activeHouseholdStoragePrefix}:${user.id}`, householdId);
      await loadCloudSnapshotForUser(householdId);
      return;
    }

    multiHouseholdReadyRef.current = false;
    setMultiHouseholdReady(false);
    setCloudHouseholds([]);
    const snapshotOwnerId = await resolveSnapshotOwnerForUser(user.id, user.email);
    if (epoch !== connectEpochRef.current) return;
    cloudHouseholdIdRef.current = snapshotOwnerId;
    setActiveHouseholdId(snapshotOwnerId);
    setCloudMessage(
      error
        ? `Using the existing household sync. Run supabase/multi-household.sql to enable household switching and meal ratings. ${error.message}`
        : "Using the existing household sync."
    );
    await loadCloudSnapshotForUser(snapshotOwnerId);
  }

  async function saveCloudSnapshotForUser(userId: string, _snapshot: AppState, message?: string) {
    if (userId !== cloudHouseholdIdRef.current || !householdSyncRef.current) return false;
    const saved = await householdSyncRef.current.sync();
    if (saved && message) setCloudMessage(message);
    return saved;
  }

  async function loadCloudSnapshotForUser(userId: string, manual = false, initialState?: AppState) {
    const client = getSupabaseClient();
    const account = cloudAccountIdRef.current;
    if (!client || !account) return;
    if (manual && householdSyncRef.current?.ready) { await householdSyncRef.current.sync(); return; }
    householdSyncRef.current?.close();
    cloudLoadedRef.current = false; setCloudLoaded(false); setSyncConflicts([]);
    setCloudBusy(true); setSyncStatus("loading");
    const legacy = !multiHouseholdReadyRef.current;
    const ownerKey = `${account}:${legacy ? "legacy" : "household"}:${userId}`;
    const previousOwner = localStorage.getItem("weekwise-local-owner");
    // New signups must not publish an unclaimed device backup as their first snapshot.
    // A matching cloud snapshot or account-scoped journal still takes precedence.
    const keepDeviceState = previousOwner === ownerKey || (!previousOwner && !sessionUserRef.current?.user_metadata?.weekwise_fresh_household);
    const initial = initialState ?? (keepDeviceState ? stateRef.current : hydrateState({ plannedMeals: [] }));
    // Separate journals for each account, household and tab retain offline edits
    // across reloads without mixing households or clobbering another open tab.
    let tab = sessionStorage.getItem("weekwise-sync-tab");
    if (!tab) { tab = crypto.randomUUID(); sessionStorage.setItem("weekwise-sync-tab", tab); }
    let journal: Awaited<ReturnType<typeof readJournal>>;
    let lastJournalState: AppState | undefined;
    let lastBase: Checkpoint["base"] | undefined;
    let lastVersion: number | undefined;
    const request = async (version?: number, state?: unknown): Promise<Snapshot> => {
      const catalogRecipes = state && !legacy ? (state as AppState).recipes.filter(recipe => recipe.visibility === "global" && !isBundledGlobalRecipe(recipe.id) && (!recipe.catalogSourceHouseholdId || recipe.catalogSourceHouseholdId === userId)).map(recipeForCatalog) : null;
      const { data, error } = await client.rpc("sync_weekwise_household", { target_id: userId, legacy, expected_revision: version ?? null, new_state: state ?? null, catalog_recipes: catalogRecipes });
      if (error) throw new Error(error.code === "PGRST202" ? "Cloud sync needs the conflict-safe-sync.sql migration. Local changes are retained; old unsafe writes are disabled." : error.message);
      if (!data || !Number.isSafeInteger(data.version) || data.version < 0 || typeof data.applied !== "boolean" || (data.state !== null && (!data.state || typeof data.state !== "object"))) throw new Error("Invalid sync response. Local changes are retained.");
      return data as Snapshot;
    };
    const session = new HouseholdSync({
      prepare: merged => reconcileKitchenShopping(merged as AppState) as typeof merged,
      read: () => request(),
      write: (version, state) => request(version, state),
      getLocal: () => jsonState(stateRef.current),
      setLocal: value => {
        if (householdSyncRef.current !== session) return;
        const next = hydrateState(value as AppState);
        if (!same(jsonState(stateRef.current), jsonState(next))) { stateRef.current = next; setState(next); }
      },
      persist: value => {
        if (!journal || (lastJournalState === stateRef.current && lastBase === value.base && lastVersion === value.version)) return;
        lastJournalState = stateRef.current; lastBase = value.base; lastVersion = value.version;
        const current = lastJournalState;
        void writeJournal(journal.key, value, journal.recovered).catch(() => {
          if (lastJournalState !== current) return;
          lastJournalState = undefined;
          window.setTimeout(() => {
            if (session.active && !session.conflict && !same(session.base, jsonState(stateRef.current)) && !lastJournalState) {
              setSyncStatus("error"); setCloudMessage("This device could not back up your pending edits. Keep this tab open and retry sync.");
            }
          }, 2500);
        });
      },
      report: (status, message) => {
        if (householdSyncRef.current !== session) return;
        setSyncStatus(status === "conflict" ? "error" : !navigator.onLine ? "offline" : status);
        setSyncConflicts(session.conflict?.details ?? []);
        if (message) setCloudMessage(message);
      }
    });
    householdSyncRef.current = session;
    try {
      journal = await readJournal(ownerKey, tab);
      if (householdSyncRef.current !== session || !session.active) return;
      if (!journal.recovered && !keepDeviceState) { stateRef.current = initial; setState(initial); }
      await session.open(jsonState(initial), journal.recovered?.value);
      if (householdSyncRef.current !== session) return;
      writeLocalStorage("weekwise-local-owner", ownerKey);
      cloudLoadedRef.current = true; setCloudLoaded(true);
      const beforeCatalog = stateRef.current;
      const catalogState = await loadCatalogRecipes(beforeCatalog);
      if (householdSyncRef.current !== session) return;
      const combined = mergeHousehold(jsonState(beforeCatalog), jsonState(stateRef.current), jsonState(catalogState));
      if (!combined.conflicts.length && !same(combined.state, jsonState(stateRef.current))) updateState(() => combined.state as AppState);
      await loadRecipeCommunityData(userId, stateRef.current.recipes);
    } catch (error) {
      if (householdSyncRef.current === session) {
        cloudLoadedRef.current = session.ready; setCloudLoaded(session.ready);
        setSyncStatus(navigator.onLine ? "error" : "offline");
        setCloudMessage(error instanceof Error ? error.message : "Unable to load household data.");
      }
    } finally { if (householdSyncRef.current === session) setCloudBusy(false); }
  }

  async function saveCloudSnapshot() {
    const userId = cloudHouseholdIdRef.current;
    if (!userId) return setCloudMessage("Sign in before syncing to cloud.");
    setCloudBusy(true);
    await saveCloudSnapshotForUser(userId, stateRef.current, "Saved this household plan to Supabase.");
    setCloudBusy(false);
  }

  async function loadCloudSnapshot() {
    const userId = cloudHouseholdIdRef.current;
    if (!userId && sessionUserRef.current) { await connectCloudUser(sessionUserRef.current); return; }
    if (!userId) return setCloudMessage("Sign in before loading cloud data.");
    await loadCloudSnapshotForUser(userId, true);
  }

  async function switchCloudHousehold(householdId: string) {
    if (!multiHouseholdReadyRef.current || householdId === cloudHouseholdIdRef.current) return;
    const nextHousehold = cloudHouseholds.find((household) => household.id === householdId);
    if (!nextHousehold) return;

    setCloudBusy(true);
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    const previousHouseholdId = cloudHouseholdIdRef.current;
    if (previousHouseholdId && cloudLoadedRef.current) {
      if (!await saveCloudSnapshotForUser(previousHouseholdId, stateRef.current)) { setCloudBusy(false); return; }
    }
    writeLocalStorage(
      backupStorageKey,
      JSON.stringify({ backedUpAt: new Date().toISOString(), reason: "before-household-switch", appState: stateRef.current })
    );
    householdSyncRef.current?.close(); householdSyncRef.current = null;
    cloudHouseholdIdRef.current = householdId;
    setActiveHouseholdId(householdId);
    setRecipeReactions({});
    setRecipePopularity({});
    cloudLoadedRef.current = false;
    setCloudLoaded(false);
    if (cloudAccountIdRef.current) {
      window.localStorage.setItem(`${activeHouseholdStoragePrefix}:${cloudAccountIdRef.current}`, householdId);
    }
    await loadCloudSnapshotForUser(householdId, false, hydrateState({ ...seedState(), plannedMeals: [], settings: { ...seedState().settings, householdName: nextHousehold.name } }));
    setCloudMessage(`Switched to ${nextHousehold.name}.`);
    setCloudBusy(false);
  }

  async function createCloudHousehold(name: string) {
    const client = getSupabaseClient();
    if (!client || !multiHouseholdReadyRef.current) {
      return setCloudMessage("Run supabase/multi-household.sql before creating another household.");
    }
    setCloudBusy(true);
    if (householdSyncRef.current && !await householdSyncRef.current.sync()) { setCloudBusy(false); return; }
    const { data, error } = await client.rpc("create_weekwise_household", { household_name: name });
    if (error || typeof data !== "string") {
      setCloudBusy(false);
      return setCloudMessage(error?.message ?? "The household could not be created.");
    }

    const household: CloudHousehold = { id: data, name: name.trim() || "New household", role: "owner" };
    setCloudHouseholds((current) => [...current, household]);
    cloudHouseholdIdRef.current = household.id;
    setActiveHouseholdId(household.id);
    const freshState = hydrateState({
      ...seedState(),
      plannedMeals: [],
      dayNotes: {},
      useUpIngredients: [],
      shoppingChecks: {},
      hiddenShoppingItems: {},
      manualShoppingItems: [],
      asdaShoppingStatus: {},
      settings: { ...seedState().settings, householdName: household.name }
    });
    cloudLoadedRef.current = false;
    setCloudLoaded(false);
    await loadCloudSnapshotForUser(household.id, false, freshState);
    if (cloudAccountIdRef.current) {
      window.localStorage.setItem(`${activeHouseholdStoragePrefix}:${cloudAccountIdRef.current}`, household.id);
    }
    setCloudMessage(`Created ${household.name}. Its recipe library includes the shared Weekwise recipes.`);
    setCloudBusy(false);
  }

  async function inviteCloudHouseholdMember(email: string, role: Exclude<CloudHouseholdRole, "owner">) {
    const client = getSupabaseClient();
    const householdId = cloudHouseholdIdRef.current;
    if (!client || !householdId || !multiHouseholdReadyRef.current) {
      return { ok: false, message: "Household invitations are not available on this connection." };
    }
    setCloudBusy(true);
    const address = email.trim().toLowerCase();
    let granted = false;
    try {
      if (address === sessionUserRef.current?.email?.toLowerCase()) throw new Error("You already own this household.");
      const { error } = await client.rpc("invite_weekwise_household_member", {
        target_household_id: householdId, invite_email: address, invite_role: role
      });
      if (error) throw new Error(error.message);
      granted = true;
      const { error: mailError } = await client.auth.signInWithOtp({ email: address, options: {
        shouldCreateUser: true, emailRedirectTo: window.location.origin + "/auth/callback",
        data: { weekwise_fresh_household: true }
      } });
      if (mailError) throw new Error(mailError.status === 429 ? "Email rate limit reached. Wait before retrying." : mailError.message);
      return { ok: true, message: `Sign-in email requested for ${address}. After signing in, they can select the household in Settings.` };
    } catch (error) {
      return { ok: false, message: (granted ? "Access saved, but the email request failed. " : "") +
        (error instanceof Error ? error.message : "Check your connection and try again.") };
    } finally { setCloudBusy(false); }
  }

  async function signOutCloud() {
    const client = getSupabaseClient();
    if (!client) return;
    if (householdSyncRef.current && !await householdSyncRef.current.sync()) { setCloudMessage("Sync or resolve your pending changes before signing out."); return; }
    householdSyncRef.current?.close(); householdSyncRef.current = null;
    await client.auth.signOut();
    setCloudMessage("Signed out. This device will continue using its local backup.");
  }

  const editShopItem = (item: ShoppingListItem) => setEditingShopItem({ item, range: shoppingRangeKey });
  const openMerge = () => {
    if (!editingShopItem) return;
    const id = editingShopItem.item.id;
    const full = requiredShoppingItems.find(row => row.id === id || row.matchedParts?.some(part => part.id === id));
    setEditingShopItem({ ...editingShopItem, item: full ?? editingShopItem.item, merge: true });
  };
  const supplies = <SupplyCheckList items={requiredShoppingItems} shop={activeShop} onChange={updateSupply} onEdit={editShopItem}
    renderCategory={item => <SupplyCategoryControl item={item} onChange={category => updateShoppingItemCategory(item, category)} />} />;
  const reviewActions = <ShopReviewActions items={requiredShoppingItems} shop={activeShop} onFinish={completeShoppingList}
    onComplete={() => updateState(current => completeGuidedShop(current, activeShop.id))}
    onMethod={method => updateState(current => ({ ...current, guidedShop: { ...current.guidedShop!, method } }))}
    onCopy={copyShoppingList} onPrint={() => window.print()} />;
  const renderShopping = (mode: "all" | "extras" | "review") => <ShoppingView mode={mode} householdId={activeHouseholdId}
    addedExtras={addedShopExtras(state, activeShop)}
    items={mode === "all" ? shoppingList : buyItems} requiredItems={requiredShoppingItems} shop={activeShop} exportBlocked={exportBlocked}
    supplies={supplies} reviewActions={reviewActions} onApplyDates={applyShoppingDates}
    settings={state.settings} commonExtraProfileKey={commonExtraProfileKey}
    rangeStartDate={shoppingStartDate} rangeEndDate={shoppingEndDate}
    manualBulkItems={manualBulkItems}
    asdaProductLinks={state.asdaProductLinks} asdaProductSelections={state.asdaProductSelections} asdaShoppingStatus={rangeAsdaShoppingStatus}
    setManualBulkItems={setManualBulkItems}
    onToggleIncludeStaples={includeStaples => updateSettings({ includeStaples })}
    onAddBulkManualItems={addBulkManualShoppingItems} onAddCommonManualItem={addCommonManualShoppingItem}
    onClearManualItems={clearManualShoppingItemsForRange} onUpdateCommonExtras={updateCommonExtraItems}
    onManageOccasionalItems={() => { setSettingsGroup("Shopping"); setReturnToGuided(activeView === "guided"); setActiveView("settings"); }}
    onToggleItem={toggleShoppingItem} onUnselectAll={unselectAllShoppingItems} onEditItem={editShopItem}
    onUpdateCategory={updateShoppingItemCategory} onDeleteItem={deleteShoppingItem} onOpenRecipe={openRecipe}
    onUpdateAsdaProductLink={updateAsdaProductLink} onUpdateAsdaShoppingStatus={updateAsdaShoppingStatus} onResetAsdaRun={resetCurrentAsdaRun}
    onCopy={copyShoppingList} onPrint={() => window.print()} onRestoreGenerated={restoreHiddenGeneratedShoppingItems} />;

  return (
    <main className="app-shell" data-asda-household={cloudUser && cloudLoaded && !inboxReadOnly ? activeHouseholdId : undefined}>
      {editingShopItem && (editingShopItem.merge || editingShopItem.item.matchedParts ? <ShoppingMatchDialog source={editingShopItem.item}
        items={requiredShoppingItems} settings={state.settings} onClose={() => setEditingShopItem(null)} onEdit={editShopItem}
        onChange={choice => {
          if (cloudHouseholdIdRef.current && !householdSyncRef.current?.ready) throw new Error("Wait for the household to finish loading.");
          updateState(current => changeShoppingMatch(current, editingShopItem.range, editingShopItem.item, choice));
        }} /> : editingShopItem.item.manual ? <ManualShoppingItemModal item={editingShopItem.item} onMerge={openMerge}
        onClose={() => setEditingShopItem(null)} onSave={patch => { updateManualShoppingItem(editingShopItem.item.id, patch); setEditingShopItem(null); }}
        onDelete={() => { deleteShoppingItem(editingShopItem.item); setEditingShopItem(null); }} />
        : <ShoppingIngredientEditor item={editingShopItem.item} onMerge={openMerge} names={requiredShoppingItems.filter(row => !row.manual).map(row => row.name)}
          onClose={() => setEditingShopItem(null)} onSave={edits => {
            if (cloudHouseholdIdRef.current && !householdSyncRef.current?.ready) throw new Error("Wait for the household to finish loading.");
            updateState(current => correctShoppingIngredients(current, editingShopItem.range, editingShopItem.item.ingredientSources ?? [], edits));
          }} />)}
      {assigningRecipeGroups && <BatchRecipeGroups recipes={state.recipes} onAssign={batchAssignRecipeGroups} onClose={() => setAssigningRecipeGroups(false)} />}
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">
            <ChefHat size={24} />
          </div>
          <div>
            <strong>Weekwise</strong>
            <span>Meal planning</span>
          </div>
        </div>

        <nav className="nav-list" aria-label="Primary navigation">
          <NavButton view="guided" activeView={activeView} setActiveView={setActiveView} icon={<ListChecks />} label="Guided shop" />
          <NavButton view="planner" activeView={activeView} setActiveView={setActiveView} icon={<CalendarDays />} label="Planner" />
          <NavButton view="recipes" activeView={activeView} setActiveView={setActiveView} icon={<ChefHat />} label="Recipes" />
          <NavButton view="add" activeView={activeView} setActiveView={setActiveView} icon={<Plus />} label="Add recipe" />
          <NavButton view="shopping" activeView={activeView} setActiveView={setActiveView} icon={<ShoppingCart />} label="Shopping" />
          <NavButton view="settings" activeView={activeView} setActiveView={setActiveView} icon={<Settings />} label="Settings" />
        </nav>

        <div className="sidebar-summary">
          <span>{weekMeals.length} meals planned</span>
          <strong>{checkedCount}/{shoppingList.length}</strong>
          <span>shopping items done</span>
        </div>
      </aside>

      <section className="workspace" inert={Boolean((cloudUser && !cloudLoaded && syncStatus === "loading") || kitchenPreview === "loading" || kitchenPreview === "error")} aria-busy={Boolean((cloudUser && !cloudLoaded && syncStatus === "loading") || kitchenPreview === "loading" || kitchenPreview === "error")}>
        <header className="topbar">
          <div>
            <p className="eyebrow">{state.settings.householdName}</p>
            <h1>{viewTitle[activeView]}</h1>
          </div>
          <div className="topbar-actions">
            {supabaseConfigured && !cloudUser
              ? <button type="button" className="sync-badge" onClick={() => { setActiveView("settings"); window.scrollTo(0, 0); }}>Account</button>
              : <span className={classNames("sync-badge", `sync-${syncStatus}`)}>{kitchenPreview === "ready" ? "Kitchen test household connected" : kitchenPreview === "error" ? "Kitchen preview unavailable. Reload to retry." : syncStatusCopy(syncStatus)}</span>}
            <button className="icon-text-button" onClick={() => setActiveView("shopping")}>
              <ListChecks size={18} />
              {generatedCount} generated
            </button>
          </div>
        </header>

        {cloudUser && syncStatus === "error" && syncConflicts.length === 0 && <section className="sync-conflict-notice" role="alert">
          <h2>Changes waiting to sync</h2>
          <p>{cloudMessage || "Could not reach your household. Your changes remain on this device."}</p>
          <button className="icon-text-button" disabled={cloudBusy} onClick={() => { void loadCloudSnapshot(); }}><RefreshCw size={16} />Retry sync</button>
        </section>}
        {syncConflicts.length > 0 && <section className="sync-conflict-notice" role="alert">
          <h2>Changes need your choice</h2>
          <p>Another device edited the same information. Neither version has been discarded. Independent changes will still be combined.</p>
          <div className="sync-conflict-list">{syncConflicts.map(conflict => <details key={conflict.path} open>
            <summary>{conflict.path.replace(/\[([^\]]+)\]/g, (_, id: string) => `: ${state.recipes.find(recipe => recipe.id === id)?.title ?? id}`).replace(/\./g, " / ")}</summary>
            <div className="sync-conflict-versions">
              <div><strong>This device</strong><pre>{conflict.local === undefined ? "Removed" : typeof conflict.local === "string" ? conflict.local : JSON.stringify(conflict.local, null, 2)}</pre></div>
              <div><strong>Shared version</strong><pre>{conflict.remote === undefined ? "Removed" : typeof conflict.remote === "string" ? conflict.remote : JSON.stringify(conflict.remote, null, 2)}</pre></div>
            </div>
          </details>)}</div>
          <div className="button-row">
            <button className="primary-button" onClick={() => { void householdSyncRef.current?.resolve("local"); }}>Keep this device's conflicting changes</button>
            <button className="text-button" onClick={() => { void householdSyncRef.current?.resolve("remote"); }}>Use shared conflicting changes</button>
          </div>
        </section>}
        {activeView === "guided" && state.guidedShop && <>
          <GuidedShopView state={planningState} updateState={updateState} onDates={applyShoppingDates}
            onOpenMeal={(date, slot) => { setMealPicker({ date, slot }); setMealPickerQuery(""); }}
            onRemove={removeGuidedMeal} preferenceScores={autoPlannerPreferenceScores} reactions={recipeReactions} onOpenRecipe={openRecipe}
            onAddLeftovers={addLeftoverLunch}
            extras={<><SnackSelections state={state} updateState={updateState} onOpenRecipe={openRecipe} onManageGroups={() => setAssigningRecipeGroups(true)} onAddRecipe={group => {
              applyDraft({ ...emptyDraft(), mealTypes: [group === "Breakfast" ? "breakfast" : "snack"], snackGroup: group });
              setEditingRecipeId(null); setImportMode("manual"); setReturnFromSnackRecipe(true); setActiveView("add");
            }} />{renderShopping("extras")}</>} supplies={supplies} review={<KitchenReview state={state} onDeleteItem={deleteShoppingItem} currentReview={renderShopping("review")}
              onStart={(shopId, item) => updateState(current => {
                const next = current.guidedShop?.id === shopId && !current.guidedShop.completedAt ? current : nextKitchenReview(current);
                if (!next || next.guidedShop?.id !== shopId) return current;
                const result = item ? setBasketItem(next, item.id, true, requirementSignature(item)) : finalizeGuidedList(next, commonExtraProfileKey);
                return result === next ? current : result;
              })} />} />
        </>}

        {activeView === "planner" && (
          <PlannerView
            days={days}
            weekStart={weekStart}
            plannerDayCount={plannerDayCount}
            dayNotes={planningState.dayNotes}
            dinnerAttendance={planningState.dinnerAttendance ?? {}}
            resolvePlanningDefaults={(start, end) => planningDefaultsForDates(state, shopDates(start, end))}
            recipes={state.recipes}
            plannedMeals={state.plannedMeals}
            visibleSlots={visibleSlots}
            recipeFrequencies={recipeFrequencies}
            useUpIngredients={state.useUpIngredients}
            ingredientAliases={state.settings.ingredientAliases}
            defaultPeople={state.settings.defaultPeople}
            recipePreferenceScores={autoPlannerPreferenceScores}
            recipeReactions={recipeReactions}
            onPlanSuggestedRecipes={planSuggestedRecipes}
            onApplyAutoDinnerPlan={applyAutoDinnerPlan}
            onMoveMeal={movePlannedMeal}
            onRemoveMeal={removePlannedMeal}
            onUpdateMeal={updatePlannedMeal}
            onAddLeftovers={addLeftoverLunch}
            onOpenMealPicker={(date, slot) => {
              setMealPicker({ date, slot });
              setMealPickerQuery("");
            }}
            onOpenRecipe={openRecipe}
            onMoveWeek={moveWeek}
            onSetPlannerStart={setWeekStart}
            onSetPlannerDayCount={setPlannerDayCount}
            onUpdateDayNote={updateDayNote}
            onUpdateUseUpIngredients={(value) =>
              updateState((current) => ({ ...current, useUpIngredients: value.split(/\r?\n/) }))
            }
            onThisWeek={() => setWeekStart(formatDateKey(startOfWeek(new Date())))}
          />
        )}

        {tagCleanupOpen && <RecipeTagCleanup recipes={state.recipes} onApply={applyTagCleanup} onClose={() => setTagCleanupOpen(false)} />}
        {activeView === "recipes" && (
          <RecipeLibrary
            recipes={filteredRecipes}
            recipeImageUrls={recipeImageUrls}
            recipeSearch={recipeSearch}
            setRecipeSearch={setRecipeSearch}
            recipeGroupFilter={recipeGroupFilter}
            setRecipeGroupFilter={setRecipeGroupFilter}
            recipeFilters={recipeFilters}
            setRecipeFilters={setRecipeFilters}
            recipeTags={recipeTags}
            plannedRecipeIds={plannedRecipeIds}
            recipeReactions={recipeReactions}
            recipePopularity={recipePopularity}
            onAddRecipe={() => {
              applyDraft(emptyDraft());
              setEditingRecipeId(null);
              setImportMode("manual");
              setActiveView("add");
            }}
            onEditRecipe={editRecipe}
            onDuplicateRecipe={duplicateRecipe}
            onDeleteRecipe={deleteRecipe}
            onToggleFavorite={toggleFavorite}
            onBatchAddTags={batchAddRecipeTags}
            onManageGroups={() => setAssigningRecipeGroups(true)}
            onCleanupTags={() => setTagCleanupOpen(true)}
            onOpenRecipe={openRecipe}
          />
        )}

        {activeView === "add" && (
          <>
          {returnFromSnackRecipe && <button className="icon-text-button" type="button" onClick={() => setActiveView("guided")}><ChevronLeft size={16} />Return to snacks and extras</button>}
          <RecipeInboxPanel key={draftScope} pairingHousehold={cloudUser && multiHouseholdReady && inboxReady && activeHouseholdId || undefined} urls={Object.keys(inbox)} incoming={incomingLinks} destination={cloudUser ? state.settings.householdName : "this browser only"}
            browserTransfer={browserOnlyLinks.length ? { count: browserOnlyLinks.length, move: moveBrowserLinks } : undefined}
            onSignIn={supabaseConfigured && accountChecked && !cloudUser ? () => { setSettingsGroup("Household"); setActiveView("settings"); } : undefined}
            writable={inboxReady} readOnly={inboxReadOnly} inLibrary={savedLinks} message={inboxMessage} busy={Boolean(importStatus)}
            batch={batch && batchUrl ? { current: batch.index + 1, total: batch.urls.length, url: batchUrl } : null}
            onCollect={urls => changeInbox(urls, true)} onDismiss={dismissCapture} onRemove={url => changeInbox([url], false)}
            onReview={urls => { setInboxMessage(""); setInboxBatch({ scope: draftScope, urls, index: 0 }); }}
            onPause={() => { setInboxBatch(null); setInboxMessage("Review paused. Unsaved links remain in your inbox."); }}
            onSkip={() => { advanceInbox(); setInboxMessage("Skipped for now. The link remains in your inbox."); if (draft.inboxUrl === batchUrl) { applyDraft(emptyDraft()); setImportMode("manual"); setImportUrl(""); } }} />
          {batchUrl && draft.inboxUrl !== batchUrl ? <p role="status">Reading recipe page...</p> : <AddRecipeView
            verification={verification}
            reviewingBatch={Boolean(batchUrl)}
            hasNextInboxRecipe={Boolean(batch && batch.index + 1 < batch.urls.length)}
            recipes={state.recipes}
            excludedShoppingIngredients={state.settings.excludedShoppingIngredients ?? []}
            draftStorageStatus={draftStorageStatus}
            draftArchive={draftArchive}
            measurementSystem={state.settings.measurementSystem}
            onDeleteDraft={id => {
              if (!forgetDraft(id)) return;
              if (draft.id === id) {
                setDraft(emptyDraft()); setTagInput(""); setEditingRecipeId(null); setImportMode("manual"); setImportText(""); setImportUrl(""); handlePhotoChange(null);
                setDraftStorageStatus("Recipe cleared; no draft retained.");
              }
            }}
            onRestoreDraft={record => { editingRecipeBaseRef.current = record.editingBaseRecipe ?? null; setDraft(record.draft); setTagInput(record.tagInput); setEditingRecipeId(record.editingRecipeId && state.recipes.some(recipe => recipe.id === record.editingRecipeId) ? record.editingRecipeId : null); setImportMode(record.importMode); setImportText(record.importText); setImportUrl(record.importUrl); handlePhotoChange(null); setPhotoRawText(record.photoRawText); }}
            importMode={importMode}
            setImportMode={setImportMode}
            importText={importText}
            setImportText={setImportText}
            importUrl={importUrl}
            setImportUrl={setImportUrl}
	            photoFile={photoFile}
	            photoPreview={photoPreview}
	            photoCropMode={photoCropMode}
	            setPhotoCropMode={setPhotoCropMode}
	            photoRotation={photoRotation}
	            setPhotoRotation={setPhotoRotation}
	            photoRawText={photoRawText}
	            setPhotoRawText={setPhotoRawText}
	            onPhotoChange={handlePhotoChange}
            draft={draft}
            setDraft={setDraft}
            storedMealImageUrl={editingRecipeId ? recipeImageUrls[editingRecipeId] : undefined}
            ingredientAliases={state.settings.ingredientAliases}
            savedShoppingNameVariants={state.settings.shoppingNameVariants}
            tagInput={tagInput}
            setTagInput={setTagInput}
            editingRecipeId={editingRecipeId}
            importStatus={importStatus}
            onExtractText={extractFromText}
            onExtractUrl={extractFromUrl}
            onReadPhoto={readRecipePhoto}
            photoError={photoError}
	            onReparsePhotoRawText={reparsePhotoRawText}
	            onMoveOcrLineToIngredients={moveOcrLineToIngredients}
	            onMoveOcrLineToMethod={moveOcrLineToMethod}
            onNewManual={() => {
              applyDraft(emptyDraft());
              setEditingRecipeId(null);
              setImportMode("manual");
            }}
            onSaveDraft={saveDraft}
            onUpdateIngredient={updateDraftIngredient}
            onRememberShoppingName={rememberShoppingNameVariant}
            onAddIngredient={addDraftIngredient}
            onRemoveIngredient={removeDraftIngredient}
            onUpdateInstruction={updateInstruction}
            onAddInstruction={addInstruction}
            onRemoveInstruction={removeInstruction}
          />}
          </>
        )}

        {activeView === "shopping" && renderShopping("all")}

        {activeView === "settings" && (
          <>
          {returnToGuided && <button className="icon-text-button" onClick={() => { setActiveView("guided"); setReturnToGuided(false); }}><ChevronLeft size={16} />Return to guided shop</button>}
          <SettingsView key={`${cloudUser}:${activeHouseholdId}`}
            accountChecked={accountChecked} group={settingsGroup} onGroup={setSettingsGroup}
            dinerEditor={<HouseholdDinersEditor expanded readOnly={cloudHouseholds.some(h => h.id === activeHouseholdId && h.role === "viewer")} diners={state.settings.diners ?? []} onChange={diners => updateState(current => changeDiners(current, diners))} />}
            settings={state.settings}
            commonExtraProfileKey={commonExtraProfileKey}
            onSaveOccasionalItems={saveOccasionalItems}
            updateSettings={updateSettings}
            supabaseConfigured={supabaseConfigured}
            cloudUser={cloudUser}
            cloudMessage={cloudMessage}
            cloudBusy={cloudBusy}
            syncStatus={syncStatus}
            households={cloudHouseholds}
            activeHouseholdId={activeHouseholdId}
            multiHouseholdReady={multiHouseholdReady}
            onSaveCloud={saveCloudSnapshot}
            onLoadCloud={loadCloudSnapshot}
            onSwitchHousehold={switchCloudHousehold}
            onCreateHousehold={createCloudHousehold}
            onInviteHouseholdMember={inviteCloudHouseholdMember}
            onSignOut={signOutCloud}
            onResetDemo={() => updateState(() => hydrateState(seedState()))}
          />
          </>
        )}

        {mealPicker && (
          <MealPickerModal
            target={mealPicker}
            recipes={mealPickerRecipes}
            recipeTags={recipeTags}
            recipeFrequencies={recipeFrequencies}
            query={mealPickerQuery}
            setQuery={setMealPickerQuery}
            onAdd={(recipeId) => addPlannedMeal(mealPicker.date, mealPicker.slot, recipeId)}
            onAddManual={(title) => addManualPlannedMeal(mealPicker.date, mealPicker.slot, title)}
            onClose={() => setMealPicker(null)}
          />
        )}

        {selectedRecipe && (
          <RecipeDetailModal
            key={selectedRecipe.id}
            recipe={selectedRecipe}
            initiallyCooking={activeView === "guided" && !!recipeView?.portions}
            compact={!!recipeView?.compact}
            portions={recipeView?.portions}
            imageUrl={recipeImageUrls[selectedRecipe.id] ?? selectedRecipe.mealImageUrl}
            reaction={recipeReactions[selectedRecipe.id]}
            popularity={recipePopularity[selectedRecipe.id]}
            onSetReaction={(reaction) => void updateRecipeReaction(selectedRecipe.id, reaction)}
            onClose={() => setRecipeView(null)}
            onEditRecipe={(recipe) => {
              setRecipeView(null);
              editRecipe(recipe);
            }}
          />
        )}
      </section>
    </main>
  );
}

function NavButton({
  view,
  activeView,
  setActiveView,
  icon,
  label
}: {
  view: View;
  activeView: View;
  setActiveView: (view: View) => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button data-view={view} className={classNames("nav-button", activeView === view && "active")} onClick={() => setActiveView(view)}>
      {icon}
      <span>{label}</span>
    </button>
  );
}

function MobileMealCard({
  meal,
  recipe,
  days,
  visibleSlots,
  ingredientAliases,
  recipeFrequency,
  onMoveMeal,
  onRemoveMeal,
  onUpdateMeal,
  onAddLeftovers,
  onOpenRecipe
}: {
  meal: AppState["plannedMeals"][number];
  recipe?: Recipe;
  days: Date[];
  visibleSlots: MealSlot[];
  ingredientAliases: Record<string, string>;
  recipeFrequency: number;
  onMoveMeal: (id: string, date: string, slot: MealSlot) => void;
  onRemoveMeal: (id: string) => void;
  onUpdateMeal: (id: string, patch: Partial<AppState["plannedMeals"][number]>) => void;
  onAddLeftovers: (meal: AppState["plannedMeals"][number]) => void;
  onOpenRecipe: (recipeId: string, portions?: PlannedRecipePortions) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [moveDate, setMoveDate] = useState(meal.date);
  const [moveSlot, setMoveSlot] = useState<MealSlot>(meal.slot);
  const title = recipe?.title ?? meal.manualTitle ?? "Planned meal";
  const optionalIngredients = recipe?.ingredients.filter((ingredient) => ingredient.role === "optional") ?? [];
  const recipeSideSuggestions = recipe?.ingredients.filter((ingredient) => ingredient.role === "side") ?? [];
  const plannedSides = meal.extraSideIngredients ?? [];
  const plannedSideNames = new Set(
    plannedSides.map((ingredient) => canonicalizeIngredientName(ingredient.name, ingredientAliases).canonicalName)
  );
  const availableRecipeSideSuggestions = recipeSideSuggestions.filter(
    (ingredient) => !plannedSideNames.has(canonicalizeIngredientName(ingredient.name, ingredientAliases).canonicalName) && (!ingredient.choiceGroup || !plannedSides.some(side => side.choiceGroup === ingredient.choiceGroup))
  );
  const selectedOptionNames = recipe
    ? recipe.ingredients
        .filter((ingredient) => ingredient.role === "optional" && plannedChoiceIds(recipe.ingredients, meal.selectedIngredientIds).includes(ingredient.id))
        .map((ingredient) => ingredient.name)
    : [];
  const additions = [...selectedOptionNames, ...plannedSides.map((ingredient) => ingredient.name).filter(Boolean)];
  const meta = recipe
    ? `${displayRecipeTags(recipe).slice(0, 2).join(" · ") || "Saved recipe"}${recipeFrequency > 1 ? ` · planned ${recipeFrequency}x` : ""}`
    : meal.notes || "Manual plan";

  useEffect(() => {
    setMoveDate(meal.date);
    setMoveSlot(meal.slot);
  }, [meal.date, meal.slot]);

  function updatePlannedSide(sideId: string, patch: Partial<Ingredient>) {
    const extraSideIngredients = plannedSides.map((ingredient) => {
      if (ingredient.id !== sideId) return ingredient;
      const nextIngredient = { ...ingredient, ...patch };
      if (typeof patch.name === "string") {
        nextIngredient.category = inferCategory(patch.name);
        nextIngredient.canonicalName = canonicalizeIngredientName(patch.name, ingredientAliases).canonicalName;
      }
      return nextIngredient;
    });
    onUpdateMeal(meal.id, { extraSideIngredients });
  }

  function addPlannedSide(source?: Ingredient) {
    const factor = recipe ? meal.peopleCount / Math.max(1, recipe.servings) : 1;
    const name = source?.name ?? "";
    onUpdateMeal(meal.id, {
      extraSideIngredients: [
        ...plannedSides,
        {
          ...(source ?? {}),
          id: createId("planned_side"),
          name,
          quantity: typeof source?.quantity === "number" ? source.quantity * factor : source ? undefined : 1,
          unit: source?.unit ?? "item",
          role: "side",
          category: source?.category ?? inferCategory(name),
          canonicalName: canonicalizeIngredientName(name, ingredientAliases).canonicalName,
          needsReview: false
        }
      ]
    });
  }

  return (
    <article className={classNames("mobile-meal-card", expanded && "expanded")}>
      <div className="mobile-meal-summary">
        {recipe ? (
          <button className="mobile-meal-title" type="button" onClick={() => onOpenRecipe(recipe.id, meal)}>
            <strong>{title}</strong>
            <span>{meta}</span>
            {additions.length > 0 ? <small>With {additions.join(", ")}</small> : null}
          </button>
        ) : (
          <div className="mobile-meal-title manual-meal-main">
            <strong>{title}</strong>
            <span>{meta}</span>
          </div>
        )}

        <div className="people-stepper" aria-label={`${meal.peopleCount} people eating`}>
          <button
            type="button"
            title="One fewer person"
            disabled={meal.peopleCount === 0}
            onClick={() => onUpdateMeal(meal.id, { peopleCount: Math.max(0, meal.peopleCount - 1) })}
          >
            <Minus size={15} />
          </button>
          <span><Users size={14} />{meal.peopleCount}</span>
          <button type="button" title="One more person" onClick={() => onUpdateMeal(meal.id, { peopleCount: meal.peopleCount + 1 })}>
            <Plus size={15} />
          </button>
        </div>

        <button
          className="mobile-more-button"
          type="button"
          title={expanded ? "Close meal controls" : "Edit meal options"}
          aria-expanded={expanded}
          onClick={() => setExpanded((current) => !current)}
        >
          {expanded ? <X size={18} /> : <MoreHorizontal size={19} />}
        </button>
      </div>

      {expanded ? (
        <div className="mobile-meal-editor">
          <MealIngredientChoices ingredients={optionalIngredients} ids={meal.selectedIngredientIds} title={title} onChange={selectedIngredientIds => onUpdateMeal(meal.id, { selectedIngredientIds })} />

          {recipe ? (
            <div className="mobile-side-editor">
              <div className="mobile-editor-heading">
                <strong>Sides</strong>
                <button className="icon-text-button" type="button" onClick={() => addPlannedSide()}>
                  <Plus size={15} />
                  Add side
                </button>
              </div>
              {availableRecipeSideSuggestions.length > 0 ? (
                <select
                  aria-label={`Add a saved side to ${title}`}
                  value=""
                  onChange={(event) => {
                    const suggestion = availableRecipeSideSuggestions.find((ingredient) => ingredient.id === event.target.value);
                    if (suggestion) addPlannedSide(suggestion);
                  }}
                >
                  <option value="">Add saved side...</option>
                  {availableRecipeSideSuggestions.map((ingredient) => (
                    <option value={ingredient.id} key={ingredient.id}>{ingredient.name}</option>
                  ))}
                </select>
              ) : null}
              {plannedSides.map((ingredient) => (
                <div className="mobile-side-row" key={ingredient.id}>
                  <input
                    aria-label="Side name"
                    value={ingredient.name}
                    onChange={(event) => updatePlannedSide(ingredient.id, { name: event.target.value })}
                    placeholder="Side"
                  />
                  <input
                    aria-label={`Quantity for ${ingredient.name || "side"}`}
                    type="number"
                    min={0}
                    step="any"
                    value={ingredient.quantity ?? ""}
                    onChange={(event) =>
                      updatePlannedSide(ingredient.id, {
                        quantity: event.target.value === "" ? undefined : Math.max(0, Number(event.target.value))
                      })
                    }
                  />
                  <select
                    aria-label={`Unit for ${ingredient.name || "side"}`}
                    value={ingredient.unit ?? ""}
                    onChange={(event) => updatePlannedSide(ingredient.id, { unit: event.target.value || undefined })}
                  >
                    <option value="">No unit</option>
                    {standardIngredientUnits.map((unit) => <option value={unit} key={unit}>{unit}</option>)}
                  </select>
                  <button
                    className="icon-button danger"
                    type="button"
                    title="Remove side"
                    onClick={() => onUpdateMeal(meal.id, { extraSideIngredients: plannedSides.filter((side) => side.id !== ingredient.id) })}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>
          ) : null}

          <div className="mobile-move-controls">
            <label>
              Move to day
              <select value={moveDate} onChange={(event) => setMoveDate(event.target.value)}>
                {days.map((date) => {
                  const dateKey = formatDateKey(date);
                  return <option value={dateKey} key={dateKey}>{dateFormatter.format(date)}</option>;
                })}
              </select>
            </label>
            <label>
              Meal
              <select value={moveSlot} onChange={(event) => setMoveSlot(event.target.value as MealSlot)}>
                {visibleSlots.map((slot) => <option value={slot} key={slot}>{labelMealSlot(slot)}</option>)}
              </select>
            </label>
            <button
              className="icon-text-button"
              type="button"
              disabled={moveDate === meal.date && moveSlot === meal.slot}
              onClick={() => {
                onMoveMeal(meal.id, moveDate, moveSlot);
                setExpanded(false);
              }}
            >
              <Move size={16} />
              Move
            </button>
          </div>

          <div className="mobile-meal-actions">
            {recipe ? (
              <button className="icon-text-button" type="button" onClick={() => onAddLeftovers(meal)}>
                <RefreshCw size={16} />
                Leftovers
              </button>
            ) : null}
            <button className="ghost-danger" type="button" onClick={() => onRemoveMeal(meal.id)}>
              <Trash2 size={16} />
              Remove
            </button>
          </div>
        </div>
      ) : null}
    </article>
  );
}

function PlannerView({
  days,
  weekStart,
  plannerDayCount,
  dayNotes,
  dinnerAttendance,
  resolvePlanningDefaults,
  recipes,
  plannedMeals,
  visibleSlots,
  recipeFrequencies,
  useUpIngredients,
  ingredientAliases,
  defaultPeople,
  recipePreferenceScores,
  recipeReactions,
  onPlanSuggestedRecipes,
  onApplyAutoDinnerPlan,
  onMoveMeal,
  onRemoveMeal,
  onUpdateMeal,
  onAddLeftovers,
  onOpenMealPicker,
  onOpenRecipe,
  onMoveWeek,
  onSetPlannerStart,
  onSetPlannerDayCount,
  onUpdateDayNote,
  onUpdateUseUpIngredients,
  onThisWeek
}: {
  days: Date[];
  weekStart: string;
  plannerDayCount: 7 | 14;
  dayNotes: Record<string, string>;
  dinnerAttendance: Record<string, DinnerAttendance>;
  resolvePlanningDefaults: (start: string, end: string) => AppState;
  recipes: Recipe[];
  plannedMeals: AppState["plannedMeals"];
  visibleSlots: MealSlot[];
  recipeFrequencies: Record<string, number>;
  useUpIngredients: string[];
  ingredientAliases: Record<string, string>;
  defaultPeople: number;
  recipePreferenceScores: Record<string, number>;
  recipeReactions: Record<string, RecipeReaction>;
  onPlanSuggestedRecipes: (recipeIds: string[]) => void;
  onApplyAutoDinnerPlan: (plan: AutoDinnerPlanResult) => void;
  onMoveMeal: (id: string, date: string, slot: MealSlot) => void;
  onRemoveMeal: (id: string) => void;
  onUpdateMeal: (id: string, patch: Partial<AppState["plannedMeals"][number]>) => void;
  onAddLeftovers: (meal: AppState["plannedMeals"][number]) => void;
  onOpenMealPicker: (date: string, slot: MealSlot) => void;
  onOpenRecipe: (recipeId: string, portions?: PlannedRecipePortions, compact?: boolean) => void;
  onMoveWeek: (direction: -1 | 1) => void;
  onSetPlannerStart: (date: string) => void;
  onSetPlannerDayCount: (dayCount: 7 | 14) => void;
  onUpdateDayNote: (date: string, note: string) => void;
  onUpdateUseUpIngredients: (value: string) => void;
  onThisWeek: () => void;
}) {
  const [dragOverSlot, setDragOverSlot] = useState<string | null>(null);
  const [todayKey, setTodayKey] = useState(() => formatDateKey(new Date()));
  useEffect(() => {
    const refreshToday = () => setTodayKey(formatDateKey(new Date()));
    const timer = setInterval(refreshToday, 60_000);
    window.addEventListener("focus", refreshToday);
    return () => { clearInterval(timer); window.removeEventListener("focus", refreshToday); };
  }, []);
  const [mobilePlannerMode, setMobilePlannerMode] = useState<MobilePlannerMode>("overview");
  const [selectedMobileDate, setSelectedMobileDate] = useState(weekStart);
  const mobileWeekStart = formatDateKey(startOfWeek(new Date(`${weekStart}T12:00:00`)));
  const mobileDays = useMemo(() => dateRangeDates(mobileWeekStart, 7), [mobileWeekStart]);
  function moveMobileWeek(direction: -1 | 1) {
    onSetPlannerStart(formatDateKey(addDays(mobileDays[0], direction * 7)));
  }
  function openMobileRecipe(id: string, meal?: PlannedRecipePortions) { onOpenRecipe(id, meal, true); }
  const [mobileOptionsOpen, setMobileOptionsOpen] = useState(false);
  const [autoPlanStart, setAutoPlanStart] = useState(weekStart);
  const [autoPlanEnd, setAutoPlanEnd] = useState(() =>
    formatDateKey(addDays(new Date(`${weekStart}T12:00:00`), plannerDayCount - 1))
  );
  const [autoPlanMode, setAutoPlanMode] = useState<AutoDinnerPlanMode>("fill");
  const [autoPlanVariation, setAutoPlanVariation] = useState(0);
  const [autoPlanPreview, setAutoPlanPreview] = useState<AutoDinnerPlanResult | null>(null);
  const [autoPlanExcludedRecipeIds, setAutoPlanExcludedRecipeIds] = useState<string[]>([]);
  const endDate = formatDateKey(addDays(new Date(`${weekStart}T12:00:00`), plannerDayCount - 1));
  const useUpText = useUpIngredients.join("\n");
  const useUpRecommendations = useMemo(
    () => suggestUseUpRecipes(recipes, useUpIngredients, ingredientAliases, recipeReactions, recipePreferenceScores),
    [ingredientAliases, recipes, useUpIngredients, recipeReactions, recipePreferenceScores]
  );
  const displayedDateKeys = new Set(days.map(formatDateKey));
  const dinnerPlanningAvailable = visibleSlots.includes("dinner");
  const autoPlanMaxEnd = formatDateKey(addDays(new Date(`${autoPlanStart}T12:00:00`), 13));
  const autoPlanPreviewRows = useMemo<AutoPlanPreviewRow[]>(() => {
    if (!autoPlanPreview) return [];
    const preservedRows = autoPlanPreview.preservedDinners.map<AutoPlanPreviewRow>((preserved) => {
      const recipe = preserved.meal.recipeId ? recipes.find((item) => item.id === preserved.meal.recipeId) : undefined;
      return {
        key: `preserved:${preserved.meal.id}`,
        portions: preserved.meal,
        date: preserved.meal.date,
        title: recipe?.title ?? preserved.meal.manualTitle ?? "Planned dinner",
        recipeId: recipe?.id,
        badges: [
          "Preserved",
          preserved.category ? dinnerCategoryLabels[preserved.category] : "Manual",
          preserved.quick ? "Quick" : "",
          preserved.familiar ? "Familiar" : "",
          preserved.previousWeekRepeat ? "Previous-week repeat" : ""
        ].filter(Boolean),
        preserved: true
      };
    });
    const generatedRows = autoPlanPreview.entries.map<AutoPlanPreviewRow>((entry) => {
      const recipe = recipes.find((item) => item.id === entry.recipeId);
      const choiceNames = recipe?.ingredients
        .filter((ingredient) => entry.selectedIngredientIds.includes(ingredient.id))
        .map((ingredient) => ingredient.name) ?? [];
      const sideNames = entry.extraSideIngredients.map((ingredient) => ingredient.name).filter(Boolean);
      const additions = [...choiceNames, ...sideNames];
      return {
        key: `generated:${entry.date}:${entry.recipeId}`,
        portions: { ...entry, peopleCount: entry.peopleCount ?? defaultPeople },
        date: entry.date,
        title: recipe?.title ?? "Suggested dinner",
        recipeId: recipe?.id,
        detail: additions.length ? `With ${additions.join(", ")}` : undefined,
        badges: entry.reasons,
        preserved: false,
        entry
      };
    });
    const plannedRows = [...preservedRows, ...generatedRows];
    const plannedDates = new Set(plannedRows.map((row) => row.date));
    const unfilledRows = dateRangeDates(autoPlanPreview.startDate, 14)
      .map(formatDateKey)
      .filter((date) => date <= autoPlanPreview.endDate && !plannedDates.has(date) && dinnerNeedsMeal(resolvePlanningDefaults(autoPlanPreview.startDate, autoPlanPreview.endDate).dinnerAttendance?.[date]))
      .map<AutoPlanPreviewRow>((date) => ({
        key: `unfilled:${date}`,
        date,
        title: "No eligible dinner found",
        badges: ["Unfilled"],
        preserved: false
      }));
    return [...plannedRows, ...unfilledRows].sort(
      (left, right) => left.date.localeCompare(right.date) || Number(right.preserved) - Number(left.preserved)
    );
  }, [autoPlanPreview, recipes, dinnerAttendance, resolvePlanningDefaults, defaultPeople]);
  const autoPlanUnfilledCount = autoPlanPreviewRows.filter((row) => row.badges.includes("Unfilled")).length;

  useEffect(() => {
    setAutoPlanStart(weekStart);
    setAutoPlanEnd(formatDateKey(addDays(new Date(`${weekStart}T12:00:00`), plannerDayCount - 1)));
    setAutoPlanVariation(0);
    setAutoPlanPreview(null);
    setAutoPlanExcludedRecipeIds([]);
  }, [plannerDayCount, weekStart]);

  useEffect(() => {
    setAutoPlanPreview(null);
  }, [recipes, recipeReactions, recipePreferenceScores, dinnerAttendance, dayNotes]);

  useEffect(() => {
    if (!mobileDays.some(day => formatDateKey(day) === selectedMobileDate)) setSelectedMobileDate(mobileWeekStart);
  }, [mobileDays, selectedMobileDate, mobileWeekStart]);

  function changeAutoPlanStart(value: string) {
    if (!value) return;
    const maximumEnd = formatDateKey(addDays(new Date(`${value}T12:00:00`), 13));
    setAutoPlanStart(value);
    if (autoPlanEnd < value || autoPlanEnd > maximumEnd) setAutoPlanEnd(maximumEnd);
    setAutoPlanVariation(0);
    setAutoPlanPreview(null);
    setAutoPlanExcludedRecipeIds([]);
  }

  function changeAutoPlanEnd(value: string) {
    if (!value) return;
    setAutoPlanEnd(value);
    setAutoPlanVariation(0);
    setAutoPlanPreview(null);
    setAutoPlanExcludedRecipeIds([]);
  }

  function buildAutoPlanPreview(variation: number) {
    const defaults = resolvePlanningDefaults(autoPlanStart, autoPlanEnd);
    setAutoPlanVariation(variation);
    setAutoPlanExcludedRecipeIds([]);
    setAutoPlanPreview(buildAutoDinnerPlan({
      startDate: autoPlanStart,
      endDate: autoPlanEnd,
      mode: autoPlanMode,
      recipes,
      plannedMeals,
      useUpIngredients,
      ingredientAliases,
      dayNotes: defaults.dayNotes,
      dinnerAttendance: defaults.dinnerAttendance,
      peopleCount: defaultPeople,
      recipePreferenceScores,
      recipeReactions,
      variationSeed: variation
    }));
  }

  function removeAutoPlanEntry(entry: AutoDinnerPlanEntry) {
    setAutoPlanExcludedRecipeIds((current) => Array.from(new Set([...current, entry.recipeId])));
    setAutoPlanPreview((current) => {
      if (!current) return current;
      const categoryCounts = { ...current.summary.categoryCounts };
      categoryCounts[entry.category] = Math.max(0, categoryCounts[entry.category] - 1);
      const entries = current.entries.filter(
        (candidate) => !(candidate.date === entry.date && candidate.recipeId === entry.recipeId)
      );
      const plannedDates = new Set([
        ...current.preservedDinners.map((dinner) => dinner.meal.date),
        ...entries.map((candidate) => candidate.date)
      ]);
      const missingCount = dateRangeDates(current.startDate, 14)
        .map(formatDateKey)
        .filter((date) => date <= current.endDate && !plannedDates.has(date) && dinnerNeedsMeal(resolvePlanningDefaults(current.startDate, current.endDate).dinnerAttendance?.[date])).length;
      const warnings = current.warnings.filter((warning) => !/dinner slots? ready to refill/i.test(warning));
      warnings.unshift(`${missingCount} dinner slot${missingCount === 1 ? " is" : "s are"} ready to refill.`);

      return {
        ...current,
        entries,
        summary: {
          ...current.summary,
          categoryCounts,
          quickCount: Math.max(0, current.summary.quickCount - Number(entry.quick)),
          familiarCount: Math.max(0, current.summary.familiarCount - Number(entry.familiar)),
          recipeDinnerCount: Math.max(0, current.summary.recipeDinnerCount - 1)
        },
        warnings
      };
    });
  }

  function refillAutoPlanPreview() {
    if (!autoPlanPreview || autoPlanUnfilledCount === 0) return;
    const previewMeals = autoPlanPreview.entries.map((entry) => ({
      id: `auto_preview_${entry.date}_${entry.recipeId}`,
      date: entry.date,
      slot: "dinner" as const,
      recipeId: entry.recipeId,
      peopleCount: entry.peopleCount ?? defaultPeople,
      selectedIngredientIds: [...entry.selectedIngredientIds],
      extraSideIngredients: entry.extraSideIngredients.map((ingredient) => ({ ...ingredient }))
    }));
    const retainedPlannedMeals = autoPlanPreview.mode === "replace"
      ? plannedMeals.filter(
          (meal) => !(meal.slot === "dinner" && meal.date >= autoPlanPreview.startDate && meal.date <= autoPlanPreview.endDate)
        )
      : plannedMeals;
    const nextVariation = autoPlanVariation + 1;
    const refilled = buildAutoDinnerPlan({
      startDate: autoPlanPreview.startDate,
      endDate: autoPlanPreview.endDate,
      mode: "fill",
      recipes,
      plannedMeals: [...retainedPlannedMeals, ...previewMeals],
      useUpIngredients,
      ingredientAliases,
      dayNotes: resolvePlanningDefaults(autoPlanPreview.startDate, autoPlanPreview.endDate).dayNotes,
      dinnerAttendance: resolvePlanningDefaults(autoPlanPreview.startDate, autoPlanPreview.endDate).dinnerAttendance,
      excludedRecipeIds: autoPlanExcludedRecipeIds,
      peopleCount: defaultPeople,
      recipePreferenceScores,
      recipeReactions,
      variationSeed: nextVariation
    });
    const previewMealIds = new Set(previewMeals.map((meal) => meal.id));

    setAutoPlanVariation(nextVariation);
    setAutoPlanPreview({
      ...refilled,
      mode: autoPlanPreview.mode,
      entries: [...autoPlanPreview.entries, ...refilled.entries].sort((left, right) => left.date.localeCompare(right.date)),
      preservedDinners: refilled.preservedDinners.filter((dinner) => !previewMealIds.has(dinner.meal.id))
    });
  }

  function handleDrop(event: DragEvent<HTMLDivElement>, date: string, slot: MealSlot) {
    event.preventDefault();
    const mealId = event.dataTransfer.getData("text/plain");
    setDragOverSlot(null);
    if (mealId) onMoveMeal(mealId, date, slot);
  }

  return (
    <div className="view-stack">
      <section className="toolbar-band desktop-planner-only">
        <div>
          <p className="eyebrow">Planner range</p>
          <h2>
            {dateFormatter.format(new Date(`${weekStart}T12:00:00`))} to {dateFormatter.format(new Date(`${endDate}T12:00:00`))}
          </h2>
        </div>
        <div className="button-row">
          <label className="compact-date-control">
            Start
            <input type="date" value={weekStart} onChange={(event) => onSetPlannerStart(event.target.value)} />
          </label>
          <div className="segmented-control" aria-label="Planner days shown">
            <button className={classNames(plannerDayCount === 7 && "active")} type="button" onClick={() => onSetPlannerDayCount(7)}>
              7 days
            </button>
            <button className={classNames(plannerDayCount === 14 && "active")} type="button" onClick={() => onSetPlannerDayCount(14)}>
              14 days
            </button>
          </div>
          <button className="icon-button" title="Previous range" onClick={() => onMoveWeek(-1)}>
            <Minus size={18} />
          </button>
          <button className="text-button" onClick={onThisWeek}>This week</button>
          <button className="icon-button" title="Next range" onClick={() => onMoveWeek(1)}>
            <Plus size={18} />
          </button>
        </div>
      </section>

      <section className="mobile-planner-shell" aria-label="Mobile meal planner">
        <div className="mobile-planner-toolbar">
          <div className="mobile-range-row">
            <button className="mobile-icon-button" type="button" aria-label="Previous week" onClick={() => moveMobileWeek(-1)}>
              <ChevronLeft size={20} />
            </button>
            <button className="mobile-range-title" type="button" title="Return to this week" onClick={onThisWeek}>
              <span>{mobileDays.some(day => formatDateKey(day) === todayKey) ? "This week" : "Week"}</span>
              <strong>{mobileWeekFormatter.format(mobileDays[0])} – {mobileWeekFormatter.format(mobileDays[6])}</strong>
            </button>
            <button className="mobile-icon-button" type="button" aria-label="Next week" onClick={() => moveMobileWeek(1)}>
              <ChevronRight size={20} />
            </button>
            <button
              className="mobile-icon-button"
              type="button"
              title="More planner options"
              aria-expanded={mobileOptionsOpen}
              onClick={() => setMobileOptionsOpen((current) => !current)}
            >
              <MoreHorizontal size={20} />
            </button>
          </div>

          {mobileOptionsOpen ? (
            <div className="mobile-planner-options">
              <label>
                Jump to week containing
                <input type="date" value={mobileWeekStart} onChange={event => {
                  if (!event.target.value) return;
                  setSelectedMobileDate(event.target.value);
                  onSetPlannerStart(formatDateKey(startOfWeek(new Date(`${event.target.value}T12:00:00`))));
                  setMobileOptionsOpen(false);
                }} />
              </label>
              <div className="button-row">
                <button className="icon-text-button" type="button" onClick={() => { onThisWeek(); setMobileOptionsOpen(false); }}>
                  <CalendarDays size={16} />
                  This week
                </button>
              </div>
            </div>
          ) : null}
        </div>

        {mobilePlannerMode === "overview" ? (
          <div className="mobile-week-overview">
            {mobileDays.map(date => {
              const dateKey = formatDateKey(date);
              const mealsForDay = plannedMeals.filter(
                (meal) => meal.date === dateKey && visibleSlots.includes(meal.slot) && (meal.recipeId || meal.manualTitle)
              ).sort((a, b) => mealSlots.indexOf(a.slot) - mealSlots.indexOf(b.slot));
              const note = dayNotes[dateKey]?.trim();

              return (
                <div
                  className={classNames("mobile-overview-day", dateKey === todayKey && "is-today")}
                  aria-current={dateKey === todayKey ? "date" : undefined}
                  key={dateKey}
                >
                  <span className="mobile-overview-date">
                    <strong>{mobileWeekdayFormatter.format(date)}</strong>
                    <b>{mobileDayFormatter.format(date)}</b>
                    {dateKey === todayKey ? <small className="today-label">Today</small> : null}
                  </span>
                  <span className="mobile-overview-content">
                    {note ? <small>{note}</small> : null}
                    {mealsForDay.length > 0 ? (
                      mealsForDay.map((meal) => {
                        const recipe = meal.recipeId ? recipes.find((item) => item.id === meal.recipeId) : undefined;
                        const Row = recipe ? "button" : "span";
                        return (
                          <Row className="mobile-overview-meal" key={meal.id} type={recipe ? "button" : undefined}
                            onClick={recipe ? () => openMobileRecipe(recipe.id, meal) : undefined}>
                            <em>{labelMealSlot(meal.slot)}</em>
                            <strong>{recipe?.title ?? meal.manualTitle}</strong>
                          </Row>
                        );
                      })
                    ) : (
                      <span className="mobile-overview-empty">No meals planned</span>
                    )}
                  </span>
                  <button type="button" className="overview-edit-day" aria-label={`Edit ${dateFormatter.format(date)}`}
                    onClick={() => { setSelectedMobileDate(dateKey); setMobilePlannerMode("day"); }}>
                    <ChevronRight size={18} />
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="mobile-day-planner">
            <button className="text-button mobile-week-back" type="button" onClick={() => setMobilePlannerMode("overview")}>
              <ChevronLeft size={16} /> Week overview
            </button>
            <div className="mobile-date-strip" aria-label="Choose a day to edit">
              {mobileDays.map((date) => {
                const dateKey = formatDateKey(date);
                const mealCount = plannedMeals.filter((meal) => meal.date === dateKey && visibleSlots.includes(meal.slot)).length;
                return (
                  <button
                    className={classNames(selectedMobileDate === dateKey && "active", dateKey === todayKey && "is-today")}
                    aria-current={dateKey === todayKey ? "date" : undefined}
                    title={dateKey === todayKey ? "Today" : undefined}
                    type="button"
                    key={dateKey}
                    onClick={() => setSelectedMobileDate(dateKey)}
                  >
                    <span>{mobileWeekdayFormatter.format(date)}</span>
                    <strong>{mobileDayFormatter.format(date)}</strong>
                    <small>{dateKey === todayKey ? "Today" : mealCount || ""}</small>
                  </button>
                );
              })}
            </div>

            <label className="mobile-day-note">
              Day note
              <input
                value={dayNotes[selectedMobileDate] ?? ""}
                onChange={(event) => onUpdateDayNote(selectedMobileDate, event.target.value)}
                placeholder="Add a note for this day"
              />
            </label>

            <div className="mobile-day-slots">
              {visibleSlots.map((slot) => {
                const slotMeals = plannedMeals.filter((meal) => meal.date === selectedMobileDate && meal.slot === slot);
                return (
                  <section className="mobile-day-slot" key={slot}>
                    <div className="mobile-slot-heading">
                      <strong>{labelMealSlot(slot)}</strong>
                      <button className="mobile-icon-button" type="button" title={`Add ${labelMealSlot(slot)}`} onClick={() => onOpenMealPicker(selectedMobileDate, slot)}>
                        <Plus size={18} />
                      </button>
                    </div>
                    {slotMeals.length > 0 ? (
                      <div className="mobile-slot-meals">
                        {slotMeals.map((meal) => (
                          <MobileMealCard
                            meal={meal}
                            recipe={meal.recipeId ? recipes.find((item) => item.id === meal.recipeId) : undefined}
                            days={mobileDays}
                            visibleSlots={visibleSlots}
                            ingredientAliases={ingredientAliases}
                            recipeFrequency={meal.recipeId ? recipeFrequencies[meal.recipeId] ?? 0 : 0}
                            onMoveMeal={onMoveMeal}
                            onRemoveMeal={onRemoveMeal}
                            onUpdateMeal={onUpdateMeal}
                            onAddLeftovers={onAddLeftovers}
                            onOpenRecipe={openMobileRecipe}
                            key={meal.id}
                          />
                        ))}
                      </div>
                    ) : (
                      <button className="mobile-empty-slot" type="button" onClick={() => onOpenMealPicker(selectedMobileDate, slot)}>
                        <Plus size={15} />
                        Add meal
                      </button>
                    )}
                  </section>
                );
              })}
            </div>
          </div>
        )}
      </section>

      <section className="use-up-planner">
        <div className="use-up-heading">
          <div>
            <p className="eyebrow">Use what is already at home</p>
            <h2>Plan meals around food to use up</h2>
          </div>
          {useUpText.trim() ? (
            <button className="ghost-danger" type="button" onClick={() => onUpdateUseUpIngredients("")}>
              <Trash2 size={17} />
              Clear list
            </button>
          ) : null}
        </div>

        <div className="use-up-layout">
          <label className="use-up-input">
            Food to use up
            <textarea
              value={useUpText}
              onChange={(event) => onUpdateUseUpIngredients(event.target.value)}
              placeholder={"Spinach\n2 carrots\nHalf a bunch of coriander"}
              rows={5}
            />
          </label>

          <div className="use-up-results">
            {!useUpText.trim() ? (
              <div className="use-up-empty">
                <Sparkles size={22} />
                <span>Add ingredients to see the best one- or two-meal match.</span>
              </div>
            ) : useUpRecommendations.suggestions.length === 0 ? (
              <div className="use-up-empty">
                <Search size={22} />
                <span>No saved recipe currently matches these ingredients.</span>
              </div>
            ) : (
              useUpRecommendations.suggestions.map((suggestion, index) => {
                const suggestionRecipes = suggestion.recipeIds
                  .map((recipeId) => recipes.find((recipe) => recipe.id === recipeId))
                  .filter((recipe): recipe is Recipe => Boolean(recipe));
                const plannedRecipeIds = new Set(
                  plannedMeals
                    .filter((meal) => meal.recipeId && displayedDateKeys.has(meal.date))
                    .map((meal) => meal.recipeId as string)
                );
                const allPlanned = suggestion.recipeIds.every((recipeId) => plannedRecipeIds.has(recipeId));
                const somePlanned = suggestion.recipeIds.some((recipeId) => plannedRecipeIds.has(recipeId));

                return (
                  <article className={classNames("use-up-suggestion", index === 0 && "best-match")} key={suggestion.recipeIds.join("|")}>
                    <div className="use-up-suggestion-heading">
                      <span>{index === 0 ? "Best match" : "Alternative"}</span>
                      <strong>
                        {suggestion.missingIngredients.length === 0
                          ? `Uses all ${suggestion.coveredIngredients.length}`
                          : `Uses ${suggestion.coveredIngredients.length} of ${useUpRecommendations.targets.length}`}
                      </strong>
                    </div>
                    <div className="use-up-recipe-links">
                      {suggestionRecipes.map((recipe) => (
                        <button type="button" key={recipe.id} onClick={() => onOpenRecipe(recipe.id)}>
                          {recipe.title}
                        </button>
                      ))}
                    </div>
                    <div className="use-up-coverage">
                      {suggestion.coveredIngredients.map((ingredient) => (
                        <span key={ingredient}>
                          <Check size={13} />
                          {ingredient}
                        </span>
                      ))}
                    </div>
                    {suggestion.missingIngredients.length > 0 ? (
                      <small>Still to use: {suggestion.missingIngredients.join(", ")}</small>
                    ) : null}
                    <button
                      className="primary-button"
                      type="button"
                      disabled={allPlanned}
                      onClick={() => onPlanSuggestedRecipes(suggestion.recipeIds)}
                    >
                      <CalendarDays size={17} />
                      {allPlanned ? "Added to planner" : somePlanned ? "Add remaining meal" : `Add ${suggestion.recipeIds.length === 1 ? "meal" : "both meals"}`}
                    </button>
                  </article>
                );
              })
            )}
          </div>
        </div>

        <div className="auto-plan-dinners">
          <div className="auto-plan-heading">
            <div>
              <p className="eyebrow">Automatic dinner planner</p>
              <h3>Auto-plan dinners</h3>
            </div>
            <button
              className="primary-button"
              type="button"
              disabled={!dinnerPlanningAvailable}
              title={dinnerPlanningAvailable ? "Build dinner plan" : "Enable Dinner in Settings before auto-planning"}
              onClick={() => buildAutoPlanPreview(0)}
            >
              <Wand2 size={17} />
              Build plan
            </button>
          </div>

          {!dinnerPlanningAvailable ? <p className="muted">Enable Dinner in Settings to use automatic dinner planning.</p> : null}

          <div className="auto-plan-controls">
            <label>
              Start date
              <input type="date" value={autoPlanStart} onChange={(event) => changeAutoPlanStart(event.target.value)} />
            </label>
            <label>
              End date
              <input
                type="date"
                min={autoPlanStart}
                max={autoPlanMaxEnd}
                value={autoPlanEnd}
                onChange={(event) => changeAutoPlanEnd(event.target.value)}
              />
            </label>
            <div className="auto-plan-mode" role="group" aria-label="Existing dinner behavior">
              <button
                className={classNames(autoPlanMode === "fill" && "active")}
                type="button"
                onClick={() => {
                  setAutoPlanMode("fill");
                  setAutoPlanVariation(0);
                  setAutoPlanPreview(null);
                  setAutoPlanExcludedRecipeIds([]);
                }}
              >
                Fill empty
              </button>
              <button
                className={classNames(autoPlanMode === "replace" && "active")}
                type="button"
                onClick={() => {
                  setAutoPlanMode("replace");
                  setAutoPlanVariation(0);
                  setAutoPlanPreview(null);
                  setAutoPlanExcludedRecipeIds([]);
                }}
              >
                Replace dinners
              </button>
            </div>
          </div>

          {autoPlanPreview ? (
            <div className="auto-plan-preview" aria-live="polite">
              <div className="auto-plan-metrics">
                {(["vegetarian", "chicken", "fish", "pork-beef"] as const).map((category) => (
                  <span key={category}>
                    <strong>{autoPlanPreview.summary.categoryCounts[category]}/{autoPlanPreview.summary.categoryTargets[category]}</strong>
                    {dinnerCategoryLabels[category]}
                  </span>
                ))}
                <span>
                  <strong>{autoPlanPreview.summary.quickCount}/{autoPlanPreview.summary.quickTarget}</strong>
                  Quick
                </span>
                <span>
                  <strong>{autoPlanPreview.summary.familiarCount}/{autoPlanPreview.summary.familiarTarget}</strong>
                  Familiar
                </span>
              </div>

              <div className="auto-plan-list">
                {autoPlanPreviewRows.map((row) => (
                  <article className={classNames("auto-plan-row", row.preserved && "preserved")} key={row.key}>
                    <time dateTime={row.date}>{dateFormatter.format(new Date(`${row.date}T12:00:00`))}</time>
                    <div className="auto-plan-meal">
                      {row.recipeId ? (
                        <button type="button" onClick={() => onOpenRecipe(row.recipeId as string, row.portions)}>{row.title}</button>
                      ) : (
                        <strong>{row.title}</strong>
                      )}
                      {row.detail ? <small>{row.detail}</small> : null}
                    </div>
                    <div className="auto-plan-badges">
                      {row.badges.map((badge) => (
                        <span className={classNames((badge === "Previous-week repeat" || badge === "Unfilled") && "warning")} key={badge}>{badge}</span>
                      ))}
                    </div>
                    {row.entry ? (
                      <button
                        className="icon-button danger auto-plan-remove"
                        type="button"
                        title={`Remove ${row.title} from this plan`}
                        onClick={() => removeAutoPlanEntry(row.entry as AutoDinnerPlanEntry)}
                      >
                        <Trash2 size={17} />
                      </button>
                    ) : null}
                  </article>
                ))}
              </div>

              {autoPlanPreview.warnings.length > 0 ? (
                <div className="auto-plan-warnings">
                  {autoPlanPreview.warnings.map((warning) => (
                    <span key={warning}>{warning}</span>
                  ))}
                </div>
              ) : null}

              <div className="auto-plan-actions">
                <button className="icon-text-button" type="button" onClick={() => buildAutoPlanPreview(autoPlanVariation + 1)}>
                  <RefreshCw size={17} />
                  Try another mix
                </button>
                <button
                  className="icon-text-button"
                  type="button"
                  disabled={autoPlanUnfilledCount === 0}
                  onClick={refillAutoPlanPreview}
                >
                  <Plus size={17} />
                  Fill {autoPlanUnfilledCount || "empty"} meal{autoPlanUnfilledCount === 1 ? "" : "s"}
                </button>
                <button
                  className="primary-button"
                  type="button"
                  disabled={autoPlanPreview.entries.length === 0}
                  onClick={() => {
                    onApplyAutoDinnerPlan(autoPlanPreview);
                    setAutoPlanPreview(null);
                    setAutoPlanExcludedRecipeIds([]);
                  }}
                >
                  <CalendarDays size={17} />
                  Apply dinner plan
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </section>

      <section className="planner-grid desktop-planner-grid">
        {days.map((date) => {
          const dateKey = formatDateKey(date);

          return (
            <div className={classNames("day-column", dateKey === todayKey && "is-today")} key={dateKey} aria-current={dateKey === todayKey ? "date" : undefined}>
              <div className="day-heading">
                <strong>{dateFormatter.format(date)}</strong>
                {dateKey === todayKey ? <small className="today-label">Today</small> : null}
              </div>
              <textarea
                className="day-note-input"
                value={dayNotes[dateKey] ?? ""}
                onChange={(event) => onUpdateDayNote(dateKey, event.target.value)}
                placeholder="Day note"
                rows={2}
              />

              {visibleSlots.map((slot) => {
                const slotMeals = plannedMeals.filter((meal) => meal.date === dateKey && meal.slot === slot);
                const slotKey = `${dateKey}-${slot}`;

                return (
                  <div
                    className={classNames("meal-slot", dragOverSlot === slotKey && "drop-target")}
                    key={slot}
                    onDragOver={(event) => {
                      event.preventDefault();
                      setDragOverSlot(slotKey);
                    }}
                    onDragLeave={(event) => {
                      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragOverSlot(null);
                    }}
                    onDrop={(event) => handleDrop(event, dateKey, slot)}
                  >
                    <div className="slot-heading">
                      <span>{labelMealSlot(slot)}</span>
                    </div>

                    <div className="meal-list">
                      {slotMeals.map((meal) => {
                        const recipe = meal.recipeId ? recipes.find((item) => item.id === meal.recipeId) : null;
                        const title = recipe?.title ?? meal.manualTitle;
                        if (!title) return null;
                        const optionalIngredients = recipe?.ingredients.filter((ingredient) => ingredient.role === "optional") ?? [];
                        const recipeSideSuggestions = recipe?.ingredients.filter((ingredient) => ingredient.role === "side") ?? [];
                        const plannedSides = meal.extraSideIngredients ?? [];
                        const plannedSideNames = new Set(
                          plannedSides.map((ingredient) => canonicalizeIngredientName(ingredient.name, ingredientAliases).canonicalName)
                        );
                        const availableRecipeSideSuggestions = recipeSideSuggestions.filter(
                          (ingredient) => !plannedSideNames.has(canonicalizeIngredientName(ingredient.name, ingredientAliases).canonicalName) && (!ingredient.choiceGroup || !plannedSides.some(side => side.choiceGroup === ingredient.choiceGroup))
                        );
                        const selectedOptionNames = recipe
                          ? recipe.ingredients
                              .filter((ingredient) => ingredient.role === "optional" && plannedChoiceIds(recipe.ingredients, meal.selectedIngredientIds).includes(ingredient.id))
                              .map((ingredient) => ingredient.name)
                          : [];
                        const extraSideNames = plannedSides.map((ingredient) => ingredient.name).filter(Boolean);
                        const mealAdditions = [...selectedOptionNames, ...extraSideNames];
                        const mealMeta = recipe
                          ? `${displayRecipeTags(recipe).slice(0, 2).join(" · ") || "Saved recipe"}${
                              (recipeFrequencies[recipe.id] ?? 0) > 1 ? ` · planned ${recipeFrequencies[recipe.id]}x` : ""
                            }${mealAdditions.length ? ` · with ${mealAdditions.join(", ")}` : ""}`
                          : meal.notes || "Manual plan";

                        function updatePlannedSide(sideId: string, patch: Partial<Ingredient>) {
                          const extraSideIngredients = plannedSides.map((ingredient) => {
                            if (ingredient.id !== sideId) return ingredient;
                            const nextIngredient = { ...ingredient, ...patch };
                            if (typeof patch.name === "string") {
                              nextIngredient.category = inferCategory(patch.name);
                              nextIngredient.canonicalName = canonicalizeIngredientName(patch.name, ingredientAliases).canonicalName;
                            }
                            return nextIngredient;
                          });
                          onUpdateMeal(meal.id, { extraSideIngredients });
                        }

                        function addPlannedSide(source?: Ingredient) {
                          const factor = recipe ? meal.peopleCount / Math.max(1, recipe.servings) : 1;
                          const name = source?.name ?? "";
                          const extraSideIngredients: Ingredient[] = [
                            ...plannedSides,
                            {
                              ...(source ?? {}),
                              id: createId("planned_side"),
                              name,
                              quantity:
                                typeof source?.quantity === "number" ? source.quantity * factor : source ? undefined : 1,
                              unit: source?.unit ?? "item",
                              role: "side",
                              category: source?.category ?? inferCategory(name),
                              canonicalName: canonicalizeIngredientName(name, ingredientAliases).canonicalName,
                              needsReview: false
                            }
                          ];
                          onUpdateMeal(meal.id, { extraSideIngredients });
                        }

                        return (
                          <article
                            className="meal-card"
                            key={meal.id}
                            draggable
                            onDragStart={(event) => {
                              if ((event.target as HTMLElement).closest("button, input, select, textarea")) {
                                event.preventDefault();
                                return;
                              }
                              event.dataTransfer.effectAllowed = "move";
                              event.dataTransfer.setData("text/plain", meal.id);
                            }}
                          >
                            {recipe ? (
                              <button className="meal-card-main" onClick={() => onOpenRecipe(recipe.id, meal)}>
                                <strong>{title}</strong>
                                <span>{mealMeta}</span>
                              </button>
                            ) : (
                              <div className="meal-card-main manual-meal-main">
                                <strong>{title}</strong>
                                <span>{mealMeta}</span>
                              </div>
                            )}
                            {recipe ? (
                              <div className="meal-card-controls">
                                <MealIngredientChoices ingredients={optionalIngredients} ids={meal.selectedIngredientIds} title={title} onChange={selectedIngredientIds => onUpdateMeal(meal.id, { selectedIngredientIds })} />

                                <div className="meal-side-editor">
                                  <div className="meal-side-heading">
                                    <span>Sides</span>
                                    <button className="icon-button" type="button" title="Add custom side" onClick={() => addPlannedSide()}>
                                      <Plus size={15} />
                                    </button>
                                  </div>

                                  {availableRecipeSideSuggestions.length > 0 ? (
                                    <select
                                      aria-label={`Add a saved side to ${title}`}
                                      value=""
                                      onChange={(event) => {
                                        const suggestion = availableRecipeSideSuggestions.find((ingredient) => ingredient.id === event.target.value);
                                        if (suggestion) addPlannedSide(suggestion);
                                      }}
                                    >
                                      <option value="">Add saved side...</option>
                                      {availableRecipeSideSuggestions.map((ingredient) => (
                                        <option value={ingredient.id} key={ingredient.id}>
                                          {ingredient.name}
                                        </option>
                                      ))}
                                    </select>
                                  ) : null}

                                  {plannedSides.map((ingredient) => (
                                    <div className="meal-side-row" key={ingredient.id}>
                                      <label>
                                        <span>Quantity</span>
                                        <input
                                          aria-label={`Quantity for ${ingredient.name || "side"}`}
                                          type="number"
                                          min={0}
                                          step="any"
                                          value={ingredient.quantity ?? ""}
                                          onChange={(event) =>
                                            updatePlannedSide(ingredient.id, {
                                              quantity: event.target.value === "" ? undefined : Math.max(0, Number(event.target.value))
                                            })
                                          }
                                        />
                                      </label>
                                      <label>
                                        <span>Unit</span>
                                        <select
                                          aria-label={`Unit for ${ingredient.name || "side"}`}
                                          value={ingredient.unit ?? ""}
                                          onChange={(event) => updatePlannedSide(ingredient.id, { unit: event.target.value || undefined })}
                                        >
                                          <option value="">No unit</option>
                                          {standardIngredientUnits.map((unit) => (
                                            <option value={unit} key={unit}>{unit}</option>
                                          ))}
                                        </select>
                                      </label>
                                      <label className="meal-side-name">
                                        <span>Side</span>
                                        <input
                                          aria-label="Side name"
                                          value={ingredient.name}
                                          onChange={(event) => updatePlannedSide(ingredient.id, { name: event.target.value })}
                                          placeholder="e.g. broccoli"
                                        />
                                      </label>
                                      <button
                                        className="icon-button danger meal-side-remove"
                                        type="button"
                                        title="Remove side"
                                        onClick={() =>
                                          onUpdateMeal(meal.id, {
                                            extraSideIngredients: plannedSides.filter((side) => side.id !== ingredient.id)
                                          })
                                        }
                                      >
                                        <Trash2 size={15} />
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ) : null}
                            <div className="meal-actions">
                              <label className="mini-input">
                                <Users size={15} />
                                <input
                                  aria-label="People eating"
                                  type="number"
                                  min={0}
                                  value={meal.peopleCount}
                                  onClick={(event) => event.stopPropagation()}
                                  onChange={(event) => {
                                    const peopleCount = Number(event.target.value);
                                    onUpdateMeal(meal.id, { peopleCount: Number.isFinite(peopleCount) ? Math.max(0, peopleCount) : 0 });
                                  }}
                                />
                              </label>
                              {recipe ? (
                                <button className="icon-button" title="Add leftovers to tomorrow lunch" onClick={() => onAddLeftovers(meal)}>
                                  <RefreshCw size={16} />
                                </button>
                              ) : null}
                              <button className="icon-button danger" title="Remove meal" onClick={() => onRemoveMeal(meal.id)}>
                                <Trash2 size={16} />
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>

                    <div className="quick-add">
                      <button className="add-meal-button" onClick={() => onOpenMealPicker(dateKey, slot)}>
                        <Plus size={16} />
                        Add meal
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })}
      </section>
    </div>
  );
}

function RecipeLibrary({
  recipes,
  recipeImageUrls,
  recipeSearch,
  setRecipeSearch,
  recipeGroupFilter,
  setRecipeGroupFilter,
  recipeFilters,
  setRecipeFilters,
  recipeTags,
  plannedRecipeIds,
  recipeReactions,
  recipePopularity,
  onAddRecipe,
  onEditRecipe,
  onDuplicateRecipe,
  onDeleteRecipe,
  onToggleFavorite,
  onBatchAddTags,
  onManageGroups,
  onCleanupTags,
  onOpenRecipe
}: {
  recipes: Recipe[];
  recipeImageUrls: Record<string, string>;
  recipeSearch: string;
  setRecipeSearch: (value: string) => void;
  recipeGroupFilter: RecipeGroupFilter;
  setRecipeGroupFilter: (value: RecipeGroupFilter) => void;
  recipeFilters: RecipeFilters;
  setRecipeFilters: (value: RecipeFilters) => void;
  recipeTags: string[];
  plannedRecipeIds: Set<string>;
  recipeReactions: Record<string, RecipeReaction>;
  recipePopularity: Record<string, RecipePopularitySummary>;
  onAddRecipe: () => void;
  onEditRecipe: (recipe: Recipe) => void;
  onDuplicateRecipe: (recipe: Recipe) => void;
  onDeleteRecipe: (recipeId: string) => void;
  onToggleFavorite: (recipeId: string) => void;
  onBatchAddTags: (recipeIds: string[], tags: string[]) => void;
  onManageGroups: () => void;
  onCleanupTags: () => void;
  onOpenRecipe: (recipeId: string) => void;
}) {
  const [batchTagMode, setBatchTagMode] = useState(false);
  const [selectedRecipeIds, setSelectedRecipeIds] = useState<Set<string>>(new Set());
  const [batchTagInput, setBatchTagInput] = useState("");
  const tagSuggestions = Array.from(new Set(recipes.flatMap((recipe) => recipe.tags))).sort((left, right) =>
    left.localeCompare(right)
  );

  function toggleSelectedRecipe(recipeId: string) {
    setSelectedRecipeIds((current) => {
      const next = new Set(current);
      if (next.has(recipeId)) next.delete(recipeId);
      else next.add(recipeId);
      return next;
    });
  }

  function closeBatchTagMode() {
    setBatchTagMode(false);
    setSelectedRecipeIds(new Set());
    setBatchTagInput("");
  }

  function applyBatchTags(event: FormEvent) {
    event.preventDefault();
    const tags = parseTags(batchTagInput);
    if (!selectedRecipeIds.size || !tags.length) return;
    onBatchAddTags(Array.from(selectedRecipeIds), tags);
    setBatchTagInput("");
  }

  return (
    <div className="view-stack">
      <section className="toolbar-band">
        <label className="search-box">
          <Search size={18} />
          <input value={recipeSearch} onChange={(event) => setRecipeSearch(event.target.value)} placeholder="Search meals, tags, sources, ingredients" />
        </label>
        <div className="button-row">
          <button
            className={classNames("icon-text-button", batchTagMode && "active")}
            type="button"
            onClick={() => (batchTagMode ? closeBatchTagMode() : setBatchTagMode(true))}
          >
            <Check size={18} />
            {batchTagMode ? "Done tagging" : "Batch tags"}
          </button>
          <button className="icon-text-button" type="button" onClick={onManageGroups}><Settings size={17} />Assign columns</button>
          <button className="icon-text-button" type="button" onClick={onCleanupTags}><Check size={17} />Review tag cleanup</button>
          <button className="primary-button" onClick={onAddRecipe}>
            <Plus size={18} />
            New recipe
          </button>
        </div>
      </section>

      <div className="meal-group-tabs recipe-filter-tabs" aria-label="Recipe meal group filter">
        <button className={classNames(recipeGroupFilter === "all" && "active")} type="button" onClick={() => setRecipeGroupFilter("all")}>
          All
        </button>
        {mealSlots.map((slot) => (
          <button
            className={classNames(recipeGroupFilter === slot && "active")}
            key={slot}
            type="button"
            onClick={() => setRecipeGroupFilter(slot)}
          >
            {labelRecipeMealType(slot)}
          </button>
        ))}
      </div>

      <RecipeFilterControls value={recipeFilters} onChange={setRecipeFilters} tags={recipeTags} />
      <p className="muted recipe-result-count" role="status">{recipes.length} matching {recipes.length === 1 ? "recipe" : "recipes"}</p>

      {batchTagMode ? (
        <form className="batch-tag-panel" onSubmit={applyBatchTags}>
          <div>
            <strong>{selectedRecipeIds.size} selected</strong>
            <span>Add one or more tags to every selected recipe.</span>
          </div>
          <label>
            Tags
            <input
              list="batch-recipe-tag-suggestions"
              value={batchTagInput}
              onChange={(event) => setBatchTagInput(event.target.value)}
              placeholder="e.g. freezer-friendly, packed lunch"
            />
            <datalist id="batch-recipe-tag-suggestions">
              {tagSuggestions.map((tag) => <option value={tag} key={tag} />)}
            </datalist>
          </label>
          <div className="button-row">
            <button
              className="text-button"
              type="button"
              onClick={() => setSelectedRecipeIds(new Set(recipes.map((recipe) => recipe.id)))}
              disabled={!recipes.length}
            >
              Select shown
            </button>
            <button className="text-button" type="button" onClick={() => setSelectedRecipeIds(new Set())} disabled={!selectedRecipeIds.size}>
              Clear selection
            </button>
            <button
              className="text-button"
              type="button"
              disabled={!selectedRecipeIds.size}
              onClick={() => onBatchAddTags(Array.from(selectedRecipeIds), ["familiar"])}
            >
              <Star size={16} />
              Mark familiar
            </button>
            <button className="primary-button" type="submit" disabled={!selectedRecipeIds.size || !parseTags(batchTagInput).length}>
              <Plus size={17} />
              Add tags
            </button>
          </div>
        </form>
      ) : null}

      <section className="recipe-grid">
        {recipes.map((recipe, index) => (
          <article className={classNames("recipe-card", selectedRecipeIds.has(recipe.id) && "batch-selected")} key={recipe.id}>
            <button
              className={`recipe-visual visual-${index % 6}`}
              type="button"
              title={`View ${recipe.title}`}
              onClick={() => onOpenRecipe(recipe.id)}
            >
              {recipeImageUrls[recipe.id] || recipe.mealImageUrl ? (
                <img src={recipeImageUrls[recipe.id] ?? recipe.mealImageUrl} alt="" />
              ) : null}
              {recipe.favorite && <Star size={20} fill="currentColor" />}
            </button>
            <div className="recipe-body">
              {batchTagMode ? (
                <label className="recipe-batch-selector">
                  <input
                    type="checkbox"
                    checked={selectedRecipeIds.has(recipe.id)}
                    onChange={() => toggleSelectedRecipe(recipe.id)}
                  />
                  Select recipe
                </label>
              ) : null}
              <div className="recipe-title-row">
                <h2>
                  <button className="recipe-title-button" type="button" onClick={() => onOpenRecipe(recipe.id)}>
                    {recipe.title}
                  </button>
                </h2>
                <button className="icon-button" title={recipe.favorite ? "Remove favorite" : "Favorite"} onClick={() => onToggleFavorite(recipe.id)}>
                  <Heart size={18} fill={recipe.favorite ? "currentColor" : "none"} />
                </button>
              </div>
              <p>{recipe.mealTypes.map(labelRecipeMealType).join(", ")} · {recipe.ingredients.length} ingredients · serves {recipe.servings}</p>
              <div className="tag-row">
                <span className={recipe.visibility !== "global" ? "household-only-tag" : undefined}>{recipe.visibility === "global" ? "all households" : "this household"}</span>
                {displayRecipeTags(recipe).slice(0, 4).map((tag) => (
                  <span key={tag}>{tag}</span>
                ))}
                {plannedRecipeIds.has(recipe.id) && <span>planned</span>}
              </div>
              {!!sourceTags(recipe).length && <div className="recipe-source-labels">{sourceTags(recipe).map(tag => <span key={tag}>{tag}</span>)}</div>}
              {recipeReactions[recipe.id] || (recipePopularity[recipe.id]?.ratingCount ?? 0) >= 3 ? (
                <div className="recipe-rating-summary">
                  <strong>{recipeReactions[recipe.id] ? recipeReactionLabels[recipeReactions[recipe.id]] : "Household ratings"}</strong>
                  <span>{recipePopularityCopy(recipePopularity[recipe.id])}</span>
                </div>
              ) : null}
              <div className="card-actions">
                <button className="text-button" onClick={() => onEditRecipe(recipe)}>Edit</button>
                <button className="icon-button" title="Duplicate" onClick={() => onDuplicateRecipe(recipe)}>
                  <Copy size={17} />
                </button>
                <button className="icon-button danger" title="Delete" onClick={() => onDeleteRecipe(recipe.id)}>
                  <Trash2 size={17} />
                </button>
              </div>
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}

function MealPickerModal({
  target,
  recipes,
  recipeTags,
  recipeFrequencies,
  query,
  setQuery,
  onAdd,
  onAddManual,
  onClose
}: {
  target: { date: string; slot: MealSlot };
  recipes: Recipe[];
  recipeTags: string[];
  recipeFrequencies: Record<string, number>;
  query: string;
  setQuery: (value: string) => void;
  onAdd: (recipeId: string) => void;
  onAddManual: (title: string) => void;
  onClose: () => void;
}) {
  const [selectedGroup, setSelectedGroup] = useState<MealPickerGroup>(target.slot);
  const [manualMealTitle, setManualMealTitle] = useState("");
  const [filters, setFilters] = useState<RecipeFilters>(emptyRecipeFilters);
  const searching = Boolean(query.trim()) || hasRecipeFilters(filters);
  const groupedRecipes = recipes.filter((recipe) => (selectedGroup === "all" || recipe.mealTypes.includes(selectedGroup)) && matchesRecipeFilters(recipe, filters));
  const frequentRecipes = groupedRecipes.filter((recipe) => (recipeFrequencies[recipe.id] ?? 0) > 0).slice(0, 5);
  const mainRecipes = searching
    ? groupedRecipes
    : frequentRecipes.length > 0
      ? groupedRecipes.filter((recipe) => !frequentRecipes.some((frequent) => frequent.id === recipe.id)).slice(0, 10)
      : groupedRecipes.slice(0, 10);
  const selectedGroupLabel = selectedGroup === "all" ? "All meals" : labelRecipeMealType(selectedGroup);

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section className="modal-panel meal-picker-modal" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
        <div className="modal-heading">
          <div>
            <p className="eyebrow">
              {dateFormatter.format(new Date(`${target.date}T12:00:00`))} · {labelMealSlot(target.slot)}
            </p>
            <h2>Add meal</h2>
          </div>
          <button className="icon-button" title="Close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <label className="search-box">
          <Search size={18} />
          <input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search meals, tags, ingredients" />
        </label>

        <div className="meal-group-tabs" aria-label="Recipe meal group">
          {mealSlots.map((slot) => (
            <button
              className={classNames(selectedGroup === slot && "active")}
              key={slot}
              type="button"
              onClick={() => setSelectedGroup(slot)}
            >
              {labelRecipeMealType(slot)}
            </button>
          ))}
          <button className={classNames(selectedGroup === "all" && "active")} type="button" onClick={() => setSelectedGroup("all")}>
            All
          </button>
        </div>

        <RecipeFilterControls value={filters} onChange={setFilters} tags={recipeTags} />
        <p className="muted recipe-result-count" role="status">{groupedRecipes.length} matching {groupedRecipes.length === 1 ? "recipe" : "recipes"}</p>

        <form
          className="manual-meal-form"
          onSubmit={(event) => {
            event.preventDefault();
            onAddManual(manualMealTitle);
          }}
        >
          <input value={manualMealTitle} onChange={(event) => setManualMealTitle(event.target.value)} placeholder="Type a meal, e.g. takeaway" />
          <button className="icon-text-button" type="submit" disabled={!manualMealTitle.trim()}>
            <Plus size={18} />
            Add typed meal
          </button>
        </form>

        <div className="picker-list">
          {!searching && frequentRecipes.length > 0 && (
            <>
              <span className="picker-section-label">Most chosen {selectedGroupLabel.toLowerCase()}</span>
              {frequentRecipes.map((recipe) => (
                <RecipePickerButton
                  key={recipe.id}
                  recipe={recipe}
                  recipeFrequencies={recipeFrequencies}
                  onSelect={onAdd}
                />
              ))}
            </>
          )}

          {(mainRecipes.length > 0 || groupedRecipes.length === 0) && (
            <span className="picker-section-label">{searching ? `Matching ${selectedGroupLabel.toLowerCase()}` : `${selectedGroupLabel} recipes`}</span>
          )}
          {mainRecipes.map((recipe) => (
            <RecipePickerButton
              key={recipe.id}
              recipe={recipe}
              recipeFrequencies={recipeFrequencies}
              onSelect={onAdd}
            />
          ))}
          {groupedRecipes.length === 0 && <p className="muted">No matching meals in this group yet.</p>}
        </div>
      </section>
    </div>
  );
}

function RecipePickerButton({
  recipe,
  recipeFrequencies,
  onSelect
}: {
  recipe: Recipe;
  recipeFrequencies: Record<string, number>;
  onSelect: (recipeId: string) => void;
}) {
  return (
    <button className="picker-recipe" type="button" onClick={() => onSelect(recipe.id)}>
      <span>
        <strong>{recipe.title}</strong>
        <small>
          {recipe.mealTypes.map(labelRecipeMealType).join(" · ")}
          {displayRecipeTags(recipe).slice(0, 2).length ? ` · ${displayRecipeTags(recipe).slice(0, 2).join(" · ")}` : ""}
          {(recipeFrequencies[recipe.id] ?? 0) > 0 ? ` · chosen ${recipeFrequencies[recipe.id]}x` : ""}
        </small>
      </span>
      <Plus size={18} />
    </button>
  );
}

function RecipeDetailModal({
  recipe,
  initiallyCooking,
  compact,
  portions,
  imageUrl,
  reaction,
  popularity,
  onSetReaction,
  onClose,
  onEditRecipe
}: {
  recipe: Recipe;
  initiallyCooking: boolean;
  compact: boolean;
  imageUrl?: string;
  reaction?: RecipeReaction;
  popularity?: RecipePopularitySummary;
  portions?: PlannedRecipePortions;
  onSetReaction: (reaction?: RecipeReaction) => void;
  onClose: () => void;
  onEditRecipe: (recipe: Recipe) => void;
}) {
  const totalMinutes = totalRecipeMinutes(recipe);
  const ingredients = portions ? plannedRecipeIngredients(recipe, portions) : recipe.ingredients;
  const [cooking, setCooking] = useState(initiallyCooking);
  const sourceLabel = recipe.source && !isHttpUrl(recipe.source) ? recipe.source : undefined;
  const sourceUrl = recipe.sourceUrl ?? (recipe.source && isHttpUrl(recipe.source) ? recipe.source : undefined);
  const photo = imageUrl && <img className="recipe-detail-image" src={imageUrl} alt={recipe.title} />;
  const tags = <div className="tag-row">
    <span className={recipe.visibility !== "global" ? "household-only-tag" : undefined}>{recipe.visibility === "global" ? "all households" : "this household"}</span>
    {[...displayRecipeTags(recipe), ...preferenceTags(recipe), ...sourceTags(recipe)].map(tag => <span key={tag}>{tag}</span>)}
  </div>;
  const notes = recipe.notes && <section>
    <h3>Recipe notes</h3>
    <p style={{ whiteSpace: "pre-line" }}>{recipe.notes}</p>
  </section>;
  const secondaryMeta = <>
    <span>{recipe.mealTypes.map(labelRecipeMealType).join(", ")}</span>
    {recipe.prepMinutes ? <span>{recipe.prepMinutes} mins prep</span> : null}
    {recipe.cookMinutes ? <span>{recipe.cookMinutes} mins cook</span> : null}
    {sourceLabel || sourceUrl ? <span>Source: {sourceUrl
      ? <a href={sourceUrl} target="_blank" rel="noreferrer">{sourceLabel ?? "link"}</a>
      : sourceLabel}</span> : null}
  </>;
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog?.showModal();
    return () => {
      dialog?.close();
      trigger?.focus({ preventScroll: true });
    };
  }, []);

  return (
    <dialog className={classNames("modal-backdrop recipe-detail-backdrop", cooking && "cook-backdrop")} ref={dialogRef} aria-label={recipe.title}
      onCancel={event => { event.preventDefault(); onClose(); }} onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <section className={classNames("modal-panel recipe-detail-modal", compact && !cooking && "planner-recipe-summary")}>
        <div className="modal-heading">
          <div>
            <p className="eyebrow">{cooking ? "Cooking" : "Recipe"}</p>
            <h2>{recipe.title}</h2>
          </div>
          <div className="button-row">
            <button className="icon-text-button" type="button" onClick={() => setCooking(value => !value)}>
              {cooking ? <ListChecks size={18} /> : <ChefHat size={18} />}{cooking ? "Recipe details" : "Cook"}
            </button>
            {!cooking && <button className="icon-text-button" type="button" onClick={() => onEditRecipe(recipe)}>
              <Pencil size={18} /> Edit
            </button>}
            <button className="icon-button" title="Close" onClick={onClose}>
              <X size={18} />
            </button>
          </div>
        </div>

        <CookingView active={cooking} recipe={recipe} ingredients={ingredients} portions={portions}
          sourceUrl={isHttpUrl(sourceUrl) ? sourceUrl : undefined} minutes={totalMinutes} onFinish={onClose} />
        {!cooking && <>
        {!compact && photo}

        <div className="recipe-meta-row">
          <span>
            <Users size={16} />
            {portions ? `${portions.peopleCount} planned portion${portions.peopleCount === 1 ? "" : "s"}` : `Serves ${recipe.servings}`}
          </span>
          <span>
            <Clock size={16} />
            {totalMinutes ? `${totalMinutes} mins total` : "Time not set"}
          </span>
          {!compact && secondaryMeta}
        </div>

        {!compact && tags}

        <section className="recipe-reaction-panel" aria-label="Your meal rating">
          <div>
            <h3>Your rating</h3>
            <span>{recipePopularityCopy(popularity)}</span>
          </div>
          <div className="recipe-reaction-options">
            {(Object.keys(recipeReactionLabels) as RecipeReaction[]).map((value) => (
              <button
                className={classNames(reaction === value && "active")}
                key={value}
                type="button"
                onClick={() => onSetReaction(reaction === value ? undefined : value)}
              >
                {recipeReactionLabels[value]}
              </button>
            ))}
          </div>
        </section>

        <div className="recipe-detail-grid">
          <section>
            <h3>Ingredients</h3>
            {portions?.peopleCount === 0 && <p>{portions.notes === "Leftovers" ? "Leftovers: no extra ingredients to cook." : "No portions planned for this meal."}</p>}
            <ul className="ingredient-list">
              {ingredients.map((ingredient) => (
                <li key={ingredient.id}>
                  <span>{ingredient.quantity !== undefined ? `${cookingQuantity(ingredient.quantity)} ` : ""}{ingredient.unit ? `${ingredient.unit} ` : ""}{ingredient.packSize && ingredient.packUnit ? `(${ingredient.packSize} ${ingredient.packUnit} each) ` : ""}</span>
                  {ingredient.name}
                  {(ingredient.role ?? "required") !== "required" ? (
                    <small className="ingredient-role-badge">{ingredient.role === "side" ? "side" : portions ? "selected" : "choose in planner"}</small>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h3>Method</h3>
            {portions && portions.peopleCount !== recipe.servings && <small>Original method for {recipe.servings} portions.</small>}
            <ol className="method-list">
              {recipe.instructions.map((step, index) => (
                <li key={`${index}-${step.slice(0, 12)}`}>{step}</li>
              ))}
            </ol>
          </section>
        </div>
        {compact ? <details>
          <summary>More recipe details</summary>
          {photo}
          <div className="recipe-meta-row">{secondaryMeta}</div>
          {tags}
          {notes}
        </details> : notes}
        </>}
      </section>
    </dialog>
  );
}

function AddRecipeView({
  verification,
  reviewingBatch, hasNextInboxRecipe,
  recipes, excludedShoppingIngredients, draftStorageStatus, draftArchive, onRestoreDraft, onDeleteDraft, measurementSystem,
  importMode,
  setImportMode,
  importText,
  setImportText,
  importUrl,
  setImportUrl,
  photoFile,
  photoPreview,
  photoCropMode,
  setPhotoCropMode,
  photoRotation,
  setPhotoRotation,
  photoRawText,
  setPhotoRawText,
  onPhotoChange,
  draft,
  setDraft,
  storedMealImageUrl,
  ingredientAliases,
  savedShoppingNameVariants,
  tagInput,
  setTagInput,
  editingRecipeId,
  importStatus,
  onExtractText,
  onExtractUrl,
  onReadPhoto,
  photoError,
  onReparsePhotoRawText,
  onMoveOcrLineToIngredients,
  onMoveOcrLineToMethod,
  onNewManual,
  onSaveDraft,
  onUpdateIngredient,
  onRememberShoppingName,
  onAddIngredient,
  onRemoveIngredient,
  onUpdateInstruction,
  onAddInstruction,
  onRemoveInstruction
}: {
  verification: ReturnType<typeof useRecipeVerification>;
  reviewingBatch: boolean;
  hasNextInboxRecipe: boolean;
  recipes: Recipe[];
  excludedShoppingIngredients: string[];
  draftStorageStatus: string;
  draftArchive: SavedRecipeDraft[];
  onDeleteDraft: (id: string) => void;
  measurementSystem: Ingredient["measurementSystem"];
  onRestoreDraft: (record: SavedRecipeDraft) => void;
  importMode: ImportMode;
  setImportMode: (mode: ImportMode) => void;
  importText: string;
  setImportText: (value: string) => void;
  importUrl: string;
  setImportUrl: (value: string) => void;
  photoFile: File | null;
  photoPreview: string;
  photoCropMode: PhotoCropMode;
  setPhotoCropMode: (mode: PhotoCropMode) => void;
  photoRotation: number;
  setPhotoRotation: (value: number | ((current: number) => number)) => void;
  photoRawText: string;
  setPhotoRawText: (value: string) => void;
  onPhotoChange: (file: File | null) => void;
  draft: ImportDraft;
  setDraft: (draft: ImportDraft | ((current: ImportDraft) => ImportDraft)) => void;
  storedMealImageUrl?: string;
  ingredientAliases: Record<string, string>;
  savedShoppingNameVariants: Record<string, string[]>;
  tagInput: string;
  setTagInput: (value: string) => void;
  editingRecipeId: string | null;
  importStatus: string;
  onExtractText: (event: FormEvent) => void;
  onExtractUrl: (event: FormEvent) => void;
  onReadPhoto: (useGemini: boolean) => void;
  photoError: string;
  onReparsePhotoRawText: () => void;
  onMoveOcrLineToIngredients: (line: string) => void;
  onMoveOcrLineToMethod: (line: string) => void;
  onNewManual: () => void;
  onSaveDraft: () => void | Promise<void>;
  onUpdateIngredient: (id: string, patch: Partial<Ingredient>) => void;
  onRememberShoppingName: (ingredientName: string, shoppingName: string) => void;
  onAddIngredient: () => void;
  onRemoveIngredient: (id: string) => void;
  onUpdateInstruction: (index: number, value: string) => void;
  onAddInstruction: () => void;
  onRemoveInstruction: (index: number) => void;
}) {
  const [mealImageStatus, setMealImageStatus] = useState("");
  const [photoPasteStatus, setPhotoPasteStatus] = useState("");
  const previewingDraft = draft.importedFrom === "photo" && Boolean(photoPreview) && photoPreview === draft.photoDataUrl;
  const readingPhoto = Boolean(importStatus) || (previewingDraft && verification.pending);
  function choosePhoto(file?: File) {
    if (!file || readingPhoto) return;
    setPhotoPasteStatus("");
    onPhotoChange(file);
  }
  async function pasteRecipePhoto() {
    try {
      if (!navigator.clipboard?.read) throw new Error("Use keyboard paste or choose a photo in this browser.");
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const type = item.types.find(type => type.startsWith("image/"));
        if (!type) continue;
        onPhotoChange(new File([await item.getType(type)], "pasted-recipe.png", { type }));
        setPhotoPasteStatus("");
        return;
      }
      setPhotoPasteStatus("No image was found on the clipboard.");
    } catch (error) { setPhotoPasteStatus(error instanceof Error ? error.message : "Unable to paste image. Choose a photo instead."); }
  }
  const [saveAttempted, setSaveAttempted] = useState(false);
  const [editingShoppingName, setEditingShoppingName] = useState<string | null>(null);
  const [confirmSave, setConfirmSave] = useState(false);
  const visibleWarnings = actionableImportWarnings(draft.warnings);
  const manualEntry = !editingRecipeId && draft.importedFrom === "manual";
  const showPhotoCheck = importMode === "photo" && previewingDraft && !reviewingBatch;
  const checkButton = verification.enabled && !verification.pending && !editingRecipeId && !manualEntry && !draft.verification &&
    (draft.sourceText || draft.rawText || draft.photoDataUrl) && (
      <button className="icon-text-button" type="button" disabled={Boolean(importStatus)}
        onClick={() => void verification.check(draft)}>
        <RefreshCw size={16} />{verification.message ? "Retry Gemini" : "Check with Gemini"}
      </button>
    );
  const checks = reviewRecipe({ ...draft, ingredients: draft.ingredients.map(row => ({
    ...row, measurementSystem: measurementSystem ?? row.measurementSystem
  })) }, recipes, editingRecipeId, excludedShoppingIngredients, ingredientAliases);
  const issues = manualEntry && !saveAttempted
    ? checks.filter(issue => !["title", "ingredients", "method"].includes(issue.key) && !issue.key.endsWith(":name"))
    : checks;
  const manualChecks = issues.filter(issue => !issue.proposal);
  const flagged = new Set(issues.flatMap(issue => issue.ingredientId ? [issue.ingredientId] : []));
  const initialFilter = !manualEntry && !editingRecipeId && flagged.size ? "needs-review" : "all";
  const [ingredientFilter, setIngredientFilter] = useState<"all" | "needs-review" | "reviewed">(initialFilter);
  const reviewedCount = draft.ingredients.filter(ingredient => ingredient.reviewed).length;
  function suggestionAction(issue: ReviewIssue) {
    const value = issue.proposal?.after ?? (issue.fix?.field === "totalMinutes" ? issue.fix.value + " mins (prep + cook)" : issue.fix?.value);
    if (value === undefined) return null;
    return <button type="button" className="text-button" onClick={() => setDraft(current =>
      applyReviewSuggestion(current, issue, excludedShoppingIngredients, ingredientAliases))}><Check size={15} />Apply: {value}</button>;
  }
  function acknowledgeChecks(checks: ReviewIssue[], clearWarnings = false) {
    setDraft(current => ({ ...current, warnings: clearWarnings ? [] : current.warnings,
      reviewAcknowledgements: acknowledgeReviewIssues({ ...current, ingredients: current.ingredients.map(row => ({ ...row, measurementSystem: measurementSystem ?? row.measurementSystem })) }, checks).reviewAcknowledgements }));
  }
  useEffect(() => {
    setIngredientFilter(initialFilter);
    setConfirmSave(false);
    setSaveAttempted(false);
    setEditingShoppingName(null);
  }, [draft.id, editingRecipeId, draft.verification?.model]);
  useEffect(() => {
    if (!flagged.size && ingredientFilter === "needs-review") setIngredientFilter("all");
  }, [flagged.size, ingredientFilter]);
  const mealImagePreview = draft.mealImageUrl ?? (draft.mealImagePath ? storedMealImageUrl : undefined);
  const ocrLines = photoRawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 40);

  async function useMealImage(file: File) {
    setMealImageStatus("Preparing picture...");
    try {
      const mealImageUrl = await prepareMealImage(file);
      setDraft((current) => ({ ...current, mealImageUrl, mealImagePath: undefined }));
      setMealImageStatus("Picture ready");
    } catch (error) {
      setMealImageStatus(error instanceof Error ? error.message : "The picture could not be added.");
    }
  }

  async function pasteMealImage() {
    setMealImageStatus("Reading clipboard...");
    try {
      if (!navigator.clipboard?.read) throw new Error("Clipboard images are not available here. Choose the screenshot instead.");
      const clipboardItems = await navigator.clipboard.read();
      for (const clipboardItem of clipboardItems) {
        const imageType = clipboardItem.types.find((type) => type.startsWith("image/"));
        if (!imageType) continue;
        const blob = await clipboardItem.getType(imageType);
        await useMealImage(new File([blob], "meal-screenshot", { type: imageType }));
        return;
      }
      setMealImageStatus("No picture was found on the clipboard.");
    } catch (error) {
      setMealImageStatus(error instanceof Error ? error.message : "The clipboard picture could not be added.");
    }
  }

  async function handleMealImagePaste(event: ReactClipboardEvent<HTMLDivElement>) {
    const imageFile = Array.from(event.clipboardData.items)
      .find((item) => item.type.startsWith("image/"))
      ?.getAsFile();
    if (!imageFile) return;
    event.preventDefault();
    await useMealImage(imageFile);
  }

  return (
    <div className="split-view recipe-review-workspace">
      <section className="import-panel">
        {verification.available && <label className="toggle-line">
          <input type="checkbox" checked={verification.enabled} onChange={event => verification.toggle(event.target.checked)} />
          Use Google Gemini to read photos and check recipe imports
        </label>}
        {!reviewingBatch && <>
        <div className="recipe-review-stage"><span>1 Import</span><span>2 Review</span><span>3 Save</span></div>
        {draftArchive.length > 0 && <details className="draft-library"><summary>Saved drafts ({draftArchive.length})</summary>{draftArchive.map(record => <div className="draft-library-row" key={record.draft.id}><button className="text-button" type="button" onClick={() => onRestoreDraft(record)}>{record.draft.title || "Untitled draft"}<small>{new Date(record.savedAt).toLocaleString("en-GB")}</small></button><button type="button" className="icon-button danger" title={`Delete draft: ${record.draft.title || "Untitled draft"}`} onClick={() => onDeleteDraft(record.draft.id)}><Trash2 size={16} /></button></div>)}</details>}
        <div className="segmented-control" role="tablist" aria-label="Recipe import method">
          <button className={classNames(importMode === "manual" && "active")} onClick={() => setImportMode("manual")}>
            <ChefHat size={17} />
            Manual
          </button>
          <button className={classNames(importMode === "paste" && "active")} onClick={() => setImportMode("paste")}>
            <Clipboard size={17} />
            Paste
          </button>
          <button className={classNames(importMode === "url" && "active")} onClick={() => setImportMode("url")}>
            <Link size={17} />
            URL
          </button>
          <button className={classNames(importMode === "photo" && "active")} onClick={() => setImportMode("photo")}>
            <Camera size={17} />
            Photo
          </button>
        </div>

        {importMode === "manual" && (
          <div className="import-box">
            <ImagePlus size={32} />
            <h2>{editingRecipeId ? "Editing saved recipe" : "Start from a blank recipe"}</h2>
            <button className="primary-button" onClick={onNewManual}>
              <Plus size={18} />
              Blank recipe
            </button>
          </div>
        )}

        {importMode === "paste" && (
          <form className="import-box" onSubmit={onExtractText}>
            <label>
              Recipe text
              <textarea value={importText} onChange={(event) => setImportText(event.target.value)} rows={12} />
            </label>
            <button className="primary-button" type="submit" disabled={!importText.trim() || Boolean(importStatus)}>
              {importStatus ? <Loader2 className="spin" size={18} /> : <Wand2 size={18} />}
              Extract to review
            </button>
          </form>
        )}

        {importMode === "url" && (
          <form className="import-box" onSubmit={onExtractUrl}>
            <label>
              Public recipe URL
              <input value={importUrl} onChange={(event) => setImportUrl(event.target.value)} placeholder="https://example.com/recipe" />
            </label>
            <button className="primary-button" type="submit" disabled={!importUrl.trim() || Boolean(importStatus)}>
              {importStatus ? <Loader2 className="spin" size={18} /> : <Sparkles size={18} />}
              Import URL
            </button>
          </form>
        )}

        {importMode === "photo" && (
          <div className="import-box" role="group" aria-label="Recipe photo"
            onDragOver={event => event.preventDefault()}
            onDrop={event => { event.preventDefault(); choosePhoto(event.dataTransfer.files[0]); }}
            onPaste={event => {
              const file = Array.from(event.clipboardData.files).find(f => f.type.startsWith("image/") || likelyHeicPhoto(f));
              if (file) { event.preventDefault(); choosePhoto(file); }
            }}>
            <button className="icon-text-button" type="button" disabled={readingPhoto} onClick={() => void pasteRecipePhoto()}><Clipboard size={18} />Paste recipe image</button>
            {photoPasteStatus && <p role="status">{photoPasteStatus}</p>}
            <div className="photo-actions">
              <label className="photo-choice">
                <Camera size={22} />
                <span>Take photo</span>
                <input type="file" accept={photoFormats} capture="environment" disabled={readingPhoto}
                  onChange={event => { choosePhoto(event.target.files?.[0]); event.target.value = ""; }} />
              </label>
              <label className="photo-choice">
                <ImagePlus size={22} />
                <span>Choose photo</span>
                <input type="file" accept={photoFormats} disabled={readingPhoto}
                  onChange={event => { choosePhoto(event.target.files?.[0]); event.target.value = ""; }} />
              </label>
            </div>
            <div className="photo-controls">
              <label>
                <Crop size={16} />
                Crop
                <select value={photoCropMode} disabled={readingPhoto || !photoFile} onChange={(event) => setPhotoCropMode(event.target.value as PhotoCropMode)}>
                  <option value="whole">Whole recipe</option>
                  <option value="ingredients">Ingredients only</option>
                  <option value="method">Method only</option>
                </select>
              </label>
              <button className="icon-text-button" type="button" disabled={readingPhoto || !photoFile} onClick={() => setPhotoRotation((current) => normalizeRotation(current + 90))}>
                <RotateCw size={18} />
                Rotate {photoRotation ? `${photoRotation}°` : ""}
              </button>
            </div>
            {photoFile && <span className="selected-photo-name">{photoFile.name}</span>}
            {photoPreview && <img className="photo-preview" src={photoPreview} alt="Recipe import preview" />}
            {photoError && <small role="alert">{photoError}</small>}
            {photoFile && !photoPreview && !photoError && <small role="status">Preparing preview...</small>}
            {photoFile && <button className="primary-button" type="button" onClick={() => onReadPhoto(verification.enabled)} disabled={!photoPreview || readingPhoto}>
              {readingPhoto ? <Loader2 className="spin" size={18} /> : <Sparkles size={18} />}
              {verification.enabled ? "Read photo with Gemini" : "Use free online OCR"}
            </button>}
            {verification.enabled && photoFile && photoPreview && photoError &&
              <button type="button" className="icon-text-button" disabled={readingPhoto} onClick={() => onReadPhoto(false)}>
                <RefreshCw size={16} />Try free online OCR
              </button>}
            {importStatus ? <span className="ocr-status" role="status">{importStatus}</span>
              : !photoError && previewingDraft && draft.verification?.photoExtraction ?
                <span className="ocr-status">{draft.ingredients.length} ingredients &middot; {draft.instructions.length} steps</span>
              : !verification.enabled && <small>{verification.available ? "Gemini checks are off." : "Gemini checks are unavailable for this session."}</small>}
            {showPhotoCheck && checkButton}
            {photoRawText && (
              <div className="ocr-review-tools">
                <label>
                  {draft.verification?.photoExtraction ? "Photo transcription" : "Raw OCR text"}
                  <textarea value={photoRawText} onChange={(event) => setPhotoRawText(event.target.value)} rows={7} />
                </label>
                <button className="icon-text-button" type="button" disabled={readingPhoto} onClick={onReparsePhotoRawText}>
                  <RefreshCw size={17} />
                  Re-parse text
                </button>
                <div className="ocr-line-list">
                  {ocrLines.map((line, index) => (
                    <div className="ocr-line" key={`${index}-${line}`}>
                      <span>{line}</span>
                      <button type="button" title="Move to ingredients" onClick={() => onMoveOcrLineToIngredients(line)}>
                        <Plus size={15} />
                        Ingredient
                      </button>
                      <button type="button" title="Move to method" onClick={() => onMoveOcrLineToMethod(line)}>
                        <Plus size={15} />
                        Method
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
        </>}
        <section className="recipe-source-preview" aria-label="Original recipe source">
          <h3>Original source</h3>
          {(draft.photoDataUrl || photoPreview) && <img src={draft.photoDataUrl || photoPreview} alt="Original recipe page" />}
          {draft.sourceUrl && /^https?:\/\//i.test(draft.sourceUrl) && <a href={draft.sourceUrl} target="_blank" rel="noreferrer">Open source recipe</a>}
          <pre>{draft.sourceText || draft.rawText || (draft.importedFrom === "photo" ? photoRawText : "") || draft.ingredients.map(row => row.originalLine).filter(Boolean).join("\n") || "No imported source"}</pre>
        </section>
      </section>

      <section className="review-panel">
        <div className="review-heading">
          <label className="recipe-title-label" data-review={issues.some(issue => issue.key === "title") || undefined}>
            <span className="eyebrow">Recipe name</span>
            <span className="recipe-title-field">
              <span aria-hidden="true">{draft.title || "Untitled recipe"}{"\n"}</span>
              <textarea aria-label="Recipe name" rows={1} value={draft.title} placeholder="Untitled recipe" onChange={event => setDraft(current => ({ ...current, title: event.target.value.replace(/\r?\n/g, " ") }))} />
            </span>
          </label>
          <button
            className="primary-button"
            onClick={() => {
              setSaveAttempted(true);
              if (checks.some(issue => issue.blocking)) { setIngredientFilter("all"); return; }
              if (checks.length || visibleWarnings.length) setConfirmSave(true);
              else void onSaveDraft();
            }}
            disabled={Boolean(importStatus) || issues.some(issue => issue.blocking)}
          >
            {importStatus === "Saving recipe..." ? <Loader2 className="spin" size={18} /> : <Check size={18} />}
            {importStatus === "Saving recipe..." ? "Saving..." : editingRecipeId ? "Update recipe" : hasNextInboxRecipe ? "Save and review next" : "Save recipe"}
          </button>
          {!reviewingBatch && <button type="button" className="icon-text-button danger" title="Discard this recipe draft without saving a recipe" disabled={Boolean(importStatus)} onClick={() => onDeleteDraft(draft.id)}><Trash2 size={16} />Clear recipe</button>}
        </div>

        <div className="recipe-review-summary" role="status"><strong>{draft.ingredients.length} {draft.ingredients.length === 1 ? "ingredient" : "ingredients"}{issues.length > 0 && ` · ${issues.length} ${issues.length === 1 ? "check" : "checks"}`}</strong><small>{draftStorageStatus}</small></div>
        {(verification.message || draft.verification) && <VerificationSummary key={draft.id} draft={draft} message={verification.message}
          setDraft={setDraft} issues={issues} excluded={excludedShoppingIngredients} />}
        {!showPhotoCheck && checkButton}
        {(manualChecks.some(issue => !issue.blocking) || visibleWarnings.length > 0) && <button className="icon-text-button" type="button" onClick={() => acknowledgeChecks(manualChecks, true)}><Check size={16} />Mark all review notes checked</button>}
        {manualChecks.length > 0 && <details className="recipe-issues" open={manualChecks.some(issue => issue.blocking || issue.fix) || undefined}>
          <summary>Review checks ({manualChecks.length})</summary>
          {manualChecks.map(issue => {
            const name = draft.ingredients.find(row => row.id === issue.ingredientId)?.name;
            return <div key={issue.key}>
              {name && <strong>{name}: </strong>}{issue.blocking ? "Required: " : ""}{issue.message}
              {suggestionAction(issue)}
              {issue.ingredientId && <button className="text-button" type="button" onClick={() => { setIngredientFilter("all"); requestAnimationFrame(() => document.getElementById(`ingredient-${issue.ingredientId}`)?.scrollIntoView({ block: "center" })); }}>Review ingredient</button>}
              {!issue.blocking && <button className="icon-button" type="button" title={`Mark checked: ${issue.message}`} onClick={() => acknowledgeChecks([issue])}><Check size={15} /></button>}
            </div>;
          })}
        </details>}

        {visibleWarnings.length > 0 && (
          <div className="warning-list">
            {visibleWarnings.map((warning) => (
              <span key={warning}>{warning}<button className="icon-button" type="button" title={`Dismiss: ${warning}`} onClick={() => setDraft(current => ({ ...current, warnings: current.warnings.filter(value => value !== warning) }))}><X size={14} /></button></span>
            ))}
          </div>
        )}

        <div className="form-grid">
          <label data-review={issues.some(issue => issue.key === "servings") || undefined}>
            Serves
            <input
              type="number"
              min={1}
              value={draft.servings}
              onChange={(event) => setDraft((current) => ({ ...current, servings: Number(event.target.value) || 1 }))}
            />
          </label>
          <label>
            Snacks and extras column
            <select value={snackColumn(draft.snackGroup) ?? draft.snackGroup ?? ""} onChange={event => setDraft(current => ({ ...current, snackGroup: event.target.value }))}>
              <option value="">Not included</option>
              {draft.snackGroup && !snackColumn(draft.snackGroup) && <option value={draft.snackGroup}>Unassigned: {draft.snackGroup}</option>}
              {defaultSnackGroups.map(group => <option key={group}>{group}</option>)}
            </select>
          </label>
          <label data-review={issues.some(issue => issue.key === "prepMinutes") || undefined}>
            Prep mins
            <input
              type="number"
              min={0}
              value={draft.prepMinutes ?? ""}
              onChange={(event) => setDraft((current) => ({ ...current, prepMinutes: parseNumberInput(event.target.value) }))}
            />
          </label>
          <label data-review={issues.some(issue => issue.key === "cookMinutes") || undefined}>
            Cook mins
            <input
              type="number"
              min={0}
              value={draft.cookMinutes ?? ""}
              onChange={(event) => setDraft((current) => ({ ...current, cookMinutes: parseNumberInput(event.target.value) }))}
            />
          </label>
          <label data-review={issues.some(issue => issue.key === "totalMinutes" || issue.key === "time") || undefined}>
            Total mins (optional)
            <input
              type="number"
              min={0}
              value={completedTotalMinutes(draft) ?? ""}
              onChange={(event) => setDraft((current) => ({ ...current, totalMinutes: parseNumberInput(event.target.value) }))}
            />
          </label>
        </div>

        <div className="recipe-details-fields">
        <label>
          Recipe notes
          <textarea
            rows={4}
            value={draft.notes ?? ""}
            onChange={(event) => setDraft((current) => ({ ...current, notes: event.target.value }))}
          />
        </label>

        <label>
          Recipe source
          <input
            value={draft.source ?? ""}
            onChange={(event) => setDraft((current) => ({ ...current, source: event.target.value }))}
            placeholder="URL, cookbook page, magazine, family recipe"
          />
        </label>

        <div className="editor-section">
          <div className="section-heading">
            <h3>Meal picture</h3>
            {mealImagePreview ? (
              <button
                className="icon-text-button danger"
                type="button"
                onClick={() => {
                  setDraft((current) => ({ ...current, mealImageUrl: undefined, mealImagePath: undefined }));
                  setMealImageStatus("");
                }}
              >
                <Trash2 size={17} />
                Remove
              </button>
            ) : null}
          </div>
          <div className="meal-image-editor" tabIndex={0} onPaste={handleMealImagePaste}>
            {mealImagePreview ? (
              <img src={mealImagePreview} alt="Meal preview" />
            ) : (
              <div className="meal-image-empty">
                <ImagePlus size={30} />
                <span>No meal picture</span>
              </div>
            )}
            <div className="meal-image-actions">
              <label className="icon-text-button">
                <ImagePlus size={17} />
                Choose image
                <input
                  type="file"
                  accept={photoFormats}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void useMealImage(file);
                    event.target.value = "";
                  }}
                />
              </label>
              <button className="icon-text-button" type="button" onClick={() => void pasteMealImage()}>
                <Clipboard size={17} />
                Paste screenshot
              </button>
            </div>
            {mealImageStatus ? <span className="meal-image-status">{mealImageStatus}</span> : null}
          </div>
        </div>

        <div className="editor-section">
          <div className="section-heading">
            <h3>Meal group</h3>
          </div>
          <div className="toggle-grid meal-type-grid">
            {mealSlots.map((slot) => {
              const active = draft.mealTypes.includes(slot);
              return (
                <button
                  className={classNames("toggle-tile", active && "active")}
                  key={slot}
                  type="button"
                  onClick={() =>
                    setDraft((current) => {
                      const currentlyActive = current.mealTypes.includes(slot);
                      const mealTypes = currentlyActive
                        ? current.mealTypes.filter((mealType) => mealType !== slot)
                        : [...current.mealTypes, slot];

                      return { ...current, mealTypes: mealTypes.length ? mealTypes : [slot] };
                    })
                  }
                >
                  {labelRecipeMealType(slot)}
                </button>
              );
            })}
          </div>
        </div>

        <div className="editor-section">
          <div className="section-heading">
            <h3>Recipe availability</h3>
          </div>
          <div className="toggle-grid recipe-visibility-grid">
            {([
              { value: "household", label: "This household", detail: "Personal to the active household" },
              { value: "global", label: "All households", detail: "Available to other Weekwise households" }
            ] as Array<{ value: RecipeVisibility; label: string; detail: string }>).map((option) => (
              <button
                className={classNames("toggle-tile recipe-visibility-option", (draft.visibility ?? "household") === option.value && "active")}
                key={option.value}
                type="button"
                onClick={() => setDraft((current) => ({ ...current, visibility: option.value }))}
              >
                <span>{option.label}</span>
                <small>{option.detail}</small>
              </button>
            ))}
          </div>
        </div>

        <RecipeTagEditor draft={draft} setDraft={setDraft} tagInput={tagInput} setTagInput={setTagInput} />

        </div>
        <div className="editor-section">
          <div className="section-heading">
            <h3>Ingredients</h3>
            <button className="icon-text-button" onClick={() => { setIngredientFilter("all"); onAddIngredient(); }}>
              <Plus size={17} />
              Add row
            </button>
          </div>
          <datalist id="ingredient-choice-groups">{[...new Set(draft.ingredients.flatMap(row => row.role === "optional" && row.choiceGroup ? [row.choiceGroup] : []))].map(group => <option key={group} value={group} />)}</datalist>
          <div className="ingredient-review-filters" role="group" aria-label="Ingredient review filter">
            <button type="button" aria-pressed={ingredientFilter === "all"} onClick={() => setIngredientFilter("all")}>All ingredients ({draft.ingredients.length})</button>
            <button type="button" disabled={!flagged.size} aria-pressed={ingredientFilter === "needs-review"} onClick={() => setIngredientFilter("needs-review")}>Needs checking ({flagged.size})</button>
            <button type="button" aria-pressed={ingredientFilter === "reviewed"} onClick={() => setIngredientFilter("reviewed")}><Check size={14} />Reviewed ({reviewedCount})</button>
          </div>
          {ingredientFilter === "reviewed" && !reviewedCount && <p>No ingredients marked as reviewed yet.</p>}
          <div className="ingredient-editor">
	            {draft.ingredients.map((ingredient) => {
                  const suggestedShoppingName = ingredient.name.trim() ? canonicalizeIngredientName(ingredient.name, ingredientAliases).canonicalName : "";
                  const shoppingName = ingredient.canonicalName ?? "";
                  const reviewFields = ingredientReviewFields(issues, ingredient.id);
                  const variantOptions = ingredient.name.trim()
                    ? shoppingNameVariants(ingredient.name, ingredientAliases, savedShoppingNameVariants)
                    : [];

                  return (
	              <div
	                className={classNames("ingredient-row", flagged.has(ingredient.id) && "needs-review", ingredient.reviewed && "is-reviewed")}
	                key={ingredient.id}
                    id={`ingredient-${ingredient.id}`}
                    hidden={ingredientFilter === "needs-review" ? !flagged.has(ingredient.id) && editingShoppingName !== ingredient.id : ingredientFilter === "reviewed" && !ingredient.reviewed}
	              >
	                <input
	                  aria-label="Quantity"
	                  data-review={reviewFields.has("quantity") || undefined}
	                  className="qty-input"
	                  type="number"
	                  min={0}
	                  step="0.25"
	                  value={ingredient.quantity ?? ""}
	                  onChange={(event) => onUpdateIngredient(ingredient.id, { quantity: parseNumberInput(event.target.value), needsReview: false })}
	                />
	                <select
	                  aria-label="Unit"
	                  data-review={reviewFields.has("unit") || undefined}
	                  className="unit-input"
	                  value={normalizeUnit(ingredient.unit)}
	                  onChange={(event) => onUpdateIngredient(ingredient.id, { unit: event.target.value, needsReview: false })}
	                >
                      <option value="">No unit</option>
                      {standardIngredientUnits.map((unit) => (
                        <option key={unit} value={unit}>
                          {unit}
                        </option>
                      ))}
	                </select>
	                <input
	                  aria-label="Ingredient"
	                  data-review={reviewFields.has("name") || undefined}
	                  value={ingredient.name}
	                  onChange={(event) => onUpdateIngredient(ingredient.id, { name: event.target.value })}
	                  onBlur={(event) => {
	                    if (!ingredient.quantity && !ingredient.unit && event.target.value.trim()) {
	                      const parsed = parseIngredientLine(event.target.value);
	                      if (parsed.name !== event.target.value) onUpdateIngredient(ingredient.id, { ...parsed, id: ingredient.id, needsReview: false });
	                    }
	                  }}
	                  placeholder="ingredient"
	                />
	                <select
	                  aria-label="Category"
                      data-review={reviewFields.has("category") || undefined}
	                  value={ingredient.category}
	                  onChange={(event) => onUpdateIngredient(ingredient.id, { category: event.target.value as GroceryCategory, needsReview: false })}
	                >
	                  {groceryCategories.map((category) => (
	                    <option key={category} value={category}>
	                      {category}
	                    </option>
	                  ))}
                  </select>
	                <button className="icon-button danger" type="button" title="Remove ingredient" onClick={() => onRemoveIngredient(ingredient.id)}>
	                  <Trash2 size={16} />
	                </button>
                  <label className="ingredient-shopping-name">
                    Shopping name
                    <input
                      aria-label="Shopping name"
                      data-review={reviewFields.has("shoppingName") || undefined}
                      list={`shopping-names-${ingredient.id}`}
                      value={shoppingName}
                      onChange={event => onUpdateIngredient(ingredient.id, { canonicalName: event.target.value, needsReview: false })}
                      onFocus={() => setEditingShoppingName(ingredient.id)}
                      onBlur={event => {
                        setEditingShoppingName(null);
                        onRememberShoppingName(ingredient.name, event.target.value);
                      }}
                      placeholder={suggestedShoppingName || "shopping name"}
                    />
                    <datalist id={`shopping-names-${ingredient.id}`}>
                      {variantOptions.map(variant => <option key={variant} value={variant} />)}
                    </datalist>
                  </label>
                  <div className="ingredient-review-actions">
                    <button className="text-button" type="button" aria-pressed={Boolean(ingredient.reviewed)} title={ingredient.reviewed ? "Mark ingredient as needing review" : "Confirm ingredient checked against source"} onClick={() => onUpdateIngredient(ingredient.id, { reviewed: !ingredient.reviewed, needsReview: Boolean(ingredient.reviewed) })}><Check size={14} />{ingredient.reviewed ? "Checked" : "Mark checked"}</button>
                  </div>
                  <details className="ingredient-standard-details" open={reviewFields.has("pack") || undefined} data-review={reviewFields.has("pack") || undefined}>
                    <summary>Optional? <small>{[ingredient.role === "side" ? "Side" : ingredient.role === "optional" ? "Planner choice" : "", !ingredientIncludedInShopping(ingredient, excludedShoppingIngredients) ? "Excluded from shopping" : ""].filter(Boolean).join(" · ")}</small></summary>
                    <div className="ingredient-standard-row">
                    <label className="toggle-line"><input type="checkbox" checked={!ingredientIncludedInShopping(ingredient, excludedShoppingIngredients)} onChange={event => onUpdateIngredient(ingredient.id, { shoppingIncluded: !event.target.checked })} />Exclude from shopping list</label>
                    <label className="ingredient-role-control">
                      Planner use
                      <select
                        aria-label="Planner use"
                        value={ingredient.role ?? "required"}
                        onChange={(event) => onUpdateIngredient(ingredient.id, { role: event.target.value as IngredientRole, choiceGroup: undefined })}
                      >
                        <option value="required">Always include</option>
                        <option value="optional">Choose in planner</option>
                        <option value="side">Optional side</option>
                      </select>
                    </label>
                    {ingredient.role === "optional" && <label>Choice group<input list="ingredient-choice-groups" placeholder="Meal choice" value={ingredient.choiceGroup ?? ""} onChange={event => onUpdateIngredient(ingredient.id, { choiceGroup: event.target.value || undefined })} /></label>}
                    {["can", "pack", "jar", "bottle"].includes(normalizeUnit(ingredient.unit)) && <><label>Pack size<input aria-label="Pack size" type="number" min="0" value={ingredient.packSize ?? ""} onChange={event => onUpdateIngredient(ingredient.id, { packSize: parseNumberInput(event.target.value) })} /></label><label>Pack unit<select aria-label="Pack unit" value={ingredient.packUnit ?? ""} onChange={event => onUpdateIngredient(ingredient.id, { packUnit: event.target.value as Ingredient["packUnit"] || undefined })}><option value="">Choose</option><option value="g">g</option><option value="ml">ml</option></select></label></>}
                    <button className="text-button" type="button" disabled={!suggestedShoppingName || shoppingName === suggestedShoppingName} onClick={() => onUpdateIngredient(ingredient.id, { canonicalName: suggestedShoppingName })}>Use suggested name: {suggestedShoppingName}</button>
                  </div></details>
	                {(ingredient.needsReview || ingredient.originalLine) && (
	                  <small className="ingredient-review-note">
	                    Imported line{ingredient.originalLine ? `: ${ingredient.originalLine}` : ""}
	                  </small>
	                )}
                    {flagged.has(ingredient.id) && <ul className="ingredient-field-checks">{issues.filter(issue => issue.ingredientId === ingredient.id).map(issue => <li key={issue.key}>{issue.message} {suggestionAction(issue)}</li>)}</ul>}
	              </div>
                  );
                })}
          </div>
        </div>

        <div className="editor-section">
          <div className="section-heading">
            <h3>Method</h3>
            <button className="icon-text-button" onClick={onAddInstruction}>
              <Plus size={17} />
              Add step
            </button>
          </div>
          <div className="method-editor" id="recipe-method-editor" data-review={issues.some(issue => issue.key === "method" || issue.key === "page" || issue.key.startsWith("method:")) || undefined}>
            {draft.instructions.map((step, index) => (
              <div className="method-row" key={`${index}-${step.slice(0, 8)}`}>
                <span>{index + 1}</span>
                <textarea aria-label={`Cooking instruction ${index + 1}`} value={step} onChange={(event) => onUpdateInstruction(index, event.target.value)} rows={2} />
                <button className="icon-button danger" title="Remove step" onClick={() => onRemoveInstruction(index)}>
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>
      {confirmSave && <RecipeSaveDialog draft={draft} issues={issues} suggestionAction={suggestionAction} editing={Boolean(editingRecipeId)} busy={Boolean(importStatus)} onClose={() => setConfirmSave(false)} onEditMethod={() => {
        setConfirmSave(false);
        if (!draft.instructions.length) onAddInstruction();
        requestAnimationFrame(() => {
          const editor = document.getElementById("recipe-method-editor");
          editor?.scrollIntoView({ block: "center" });
          editor?.querySelector("textarea")?.focus({ preventScroll: true });
        });
      }} onSave={() => { setConfirmSave(false); void onSaveDraft(); }} />}
    </div>
  );
}

function ShoppingView({
  householdId,
  mode, requiredItems, addedExtras, shop, supplies, reviewActions, onApplyDates, exportBlocked,
  items,
  settings,
  commonExtraProfileKey,
  rangeStartDate,
  rangeEndDate,
  manualBulkItems,
  asdaProductLinks,
  asdaProductSelections,
  asdaShoppingStatus,
  setManualBulkItems,
  onToggleIncludeStaples,
  onAddBulkManualItems,
  onAddCommonManualItem,
  onClearManualItems,
  onUpdateCommonExtras,
  onManageOccasionalItems,
  onToggleItem,
  onUnselectAll,
  onEditItem,
  onUpdateCategory,
  onDeleteItem,
  onOpenRecipe,
  onUpdateAsdaProductLink,
  onUpdateAsdaShoppingStatus,
  onResetAsdaRun,
  onCopy,
  onPrint,
  onRestoreGenerated
}: {
  mode: "all" | "extras" | "review";
  householdId: string | null;
  requiredItems: ShoppingListItem[];
  addedExtras: ShoppingListItem[];
  shop: GuidedShop;
  supplies: React.ReactNode;
  reviewActions: React.ReactNode;
  onApplyDates: (start: string, end: string) => void;
  exportBlocked: boolean;
  items: ShoppingListItem[];
  settings: AppState["settings"];
  commonExtraProfileKey: string;
  rangeStartDate: string;
  rangeEndDate: string;
  manualBulkItems: string;
  asdaProductLinks: Record<string, string>;
  asdaProductSelections: Record<string, AsdaProductSelection>;
  asdaShoppingStatus: Record<string, StoreShoppingStatus>;
  setManualBulkItems: (value: string) => void;
  onToggleIncludeStaples: (value: boolean) => void;
  onAddBulkManualItems: (items: ShoppingListItem[]) => void;
  onAddCommonManualItem: (itemName: string, extraQuantity?: string) => void;
  onClearManualItems: () => void;
  onUpdateCommonExtras: (items: string[]) => void;
  onManageOccasionalItems: () => void;
  onToggleItem: (id: string, checked: boolean) => void;
  onUnselectAll: () => void;
  onEditItem: (item: ShoppingListItem) => void;
  onUpdateCategory: (item: ShoppingListItem, category: GroceryCategory) => void;
  onDeleteItem: (item: ShoppingListItem) => void;
  onOpenRecipe: (recipeId: string) => void;
  onUpdateAsdaProductLink: (itemKey: string, value: string) => void;
  onUpdateAsdaShoppingStatus: (itemId: string, status?: StoreShoppingStatus) => void;
  onResetAsdaRun: () => void;
  onCopy: () => void;
  onPrint: () => void;
  onRestoreGenerated: () => void;
}) {
  const commonExtraItems = useMemo(
    () => commonExtraItemsForProfile(settings, commonExtraProfileKey),
    [commonExtraProfileKey, settings]
  );
  const [editingCategoryItemId, setEditingCategoryItemId] = useState<string | null>(null);
  const [addingMoreExtra, setAddingMoreExtra] = useState<string | null>(null);
  const [extraQuantity, setExtraQuantity] = useState("");
  const [editingCommonExtras, setEditingCommonExtras] = useState(false);
  const [commonExtrasDraft, setCommonExtrasDraft] = useState<string[]>(commonExtraItems);
  const [asdaHelperMessage, setAsdaHelperMessage] = useState("");
  const [showAllEssentials, setShowAllEssentials] = useState(false);
  const dueEssentials = oldestShoppingAddFirst(dueOccasionalItems(settings, commonExtraProfileKey, `${rangeEndDate}T12:00:00`));
  const dueIds = new Set(dueEssentials.map(item => item.id));
  const visibleEssentials = showAllEssentials ? [...dueEssentials, ...oldestShoppingAddFirst(occasionalItemsForProfile(settings, commonExtraProfileKey).filter(item => !dueIds.has(item.id)))] : dueEssentials;
  const asdaHelperTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const manualItemCount = addedExtras.filter(item => item.manual).length;
  const shopOnlyExtrasCount = addedExtras.filter(item => item.manual && !isKitchenExtra(item.id)).length;
  const hasExtra = (name: string) => shoppingListIncludesExtra(requiredItems, name, settings.ingredientAliases);
  const checkedItemCount = items.filter((item) => item.checked).length;
  const asdaAddedCount = items.filter((item) => asdaShoppingStatus[item.id] === "added").length;
  const pendingAsdaItems = exportBlocked ? [] : itemsForAsdaHelper(resolveShop(requiredItems, shop).flatMap(row => row.buy ? [row.buy] : []), asdaShoppingStatus);
  const grouped = groceryCategories
    .map((category) => ({
      category,
      items: items.filter((item) => item.category === category)
    }))
    .filter((group) => group.items.length > 0);

  useEffect(() => {
    if (!editingCommonExtras) setCommonExtrasDraft(commonExtraItems);
  }, [commonExtraItems, editingCommonExtras]);

  function buildAsdaHelperQueue(): AsdaHelperQueue {
    return {
      version: 1,
      householdId: householdId ?? undefined,
      createdAt: new Date().toISOString(),
      sourceUrl: window.location.href,
      rangeStartDate,
      rangeEndDate,
      items: pendingAsdaItems.map((item) => {
        const shoppingKey = shoppingPreferenceKey(item);
        const canonicalName = item.canonicalName || shoppingKey;
        const savedProductSelection = asdaProductSelections[shoppingKey];

        return {
          itemId: item.id,
          shoppingKey,
          statusKey: storeStatusItemKey({ startDate: rangeStartDate, endDate: rangeEndDate }, item.id),
          name: item.name,
          canonicalName,
          displayQuantity: item.displayQuantity,
          quantity: item.quantity,
          unit: item.unit,
          requiredQuantity: item.quantity,
          requiredUnit: item.unit,
          category: item.category,
          sourceMeals: item.sourceMeals,
          sourceIngredients: item.sourceIngredients,
          avoidTerms: asdaAvoidTerms(item),
          savedProductUrl: asdaProductLinks[shoppingKey] ?? "",
          savedProductName: savedProductSelection?.productName,
          savedPackSizeText: savedProductSelection?.packSizeText,
          savedPackQuantity: savedProductSelection?.packQuantity,
          savedPackUnit: savedProductSelection?.packUnit,
          searchUrl: asdaSearchUrl(item),
          status: asdaShoppingStatus[item.id]
        };
      })
    };
  }

  useEffect(() => {
    publishAsdaHelperQueue(buildAsdaHelperQueue());
  });

  useEffect(() => {
    function handleAsdaHelperResult(event: MessageEvent<{ source?: string; type?: string; payload?: { itemCount?: number; error?: string } }>) {
      if (event.source !== window || event.origin !== window.location.origin) return;
      const message = event.data;
      if (!message || message.source !== asdaHelperExtensionSource || message.type !== "ASDA_HELPER_IMPORT_RESULT") return;

      if (asdaHelperTimerRef.current) clearTimeout(asdaHelperTimerRef.current);

      if (message.payload?.error) {
        setAsdaHelperMessage(message.payload.error);
      } else {
        setAsdaHelperMessage(`Asda Helper imported ${message.payload?.itemCount ?? pendingAsdaItems.length} items.`);
      }
    }

    window.addEventListener("message", handleAsdaHelperResult);
    return () => {
      window.removeEventListener("message", handleAsdaHelperResult);
      if (asdaHelperTimerRef.current) clearTimeout(asdaHelperTimerRef.current);
    };
  }, [pendingAsdaItems.length]);

  function sendToAsdaHelper() {
    const queue = buildAsdaHelperQueue();

    if (exportBlocked) return;
    publishAsdaHelperQueue(queue);
    window.postMessage({ source: asdaHelperAppSource, type: "ASDA_HELPER_IMPORT_QUEUE", payload: queue }, window.location.origin);
    setAsdaHelperMessage("Sending shopping queue to Asda Helper...");
    if (asdaHelperTimerRef.current) clearTimeout(asdaHelperTimerRef.current);
    asdaHelperTimerRef.current = setTimeout(() => {
      setAsdaHelperMessage("Asda Helper did not respond. Reload the extension and this Weekwise tab, or open the extension and click Import from Weekwise.");
    }, 1500);
  }

  return (
    <div className="view-stack">
      {mode === "all" && <section className="toolbar-band">
        <div>
          <p className="eyebrow">Generated from selected dates</p>
          <h2>{items.length} shopping items</h2>
          <p className="muted">
            {dateFormatter.format(new Date(`${rangeStartDate}T12:00:00`))} to {dateFormatter.format(new Date(`${rangeEndDate}T12:00:00`))}
          </p>
        </div>
        <div className="button-row">
          <ShopDatesEditor key={`${shop.startDate}:${shop.endDate}`} shop={shop} extrasCount={shopOnlyExtrasCount} onApply={onApplyDates} />
          <label className="toggle-line">
            <input type="checkbox" checked={settings.includeStaples} onChange={(event) => onToggleIncludeStaples(event.target.checked)} />
            Include staples
          </label>
          <button className="icon-text-button" type="button" disabled={!checkedItemCount} onClick={onUnselectAll}>
            <CircleOff size={18} />
            Unselect all
          </button>
          <button className="icon-text-button" disabled={exportBlocked} onClick={onCopy}>
            <Download size={18} />
            Copy
          </button>
          <button className="icon-button" title="Print" disabled={exportBlocked} onClick={onPrint}>
            <Printer size={18} />
          </button>
          <button className="icon-button" title="Restore hidden generated items" onClick={onRestoreGenerated}>
            <RefreshCw size={18} />
          </button>
        </div>
      </section>}

      {mode !== "review" && <><div className="manual-items-heading">
        <div>
          <p className="eyebrow">Extra items</p>
          <h3>{manualItemCount} added {manualItemCount === 1 ? "item" : "items"}</h3>
        </div>
        <button className="icon-text-button danger" type="button" disabled={!shopOnlyExtrasCount} onClick={onClearManualItems}>
          <Trash2 size={16} />
          Clear shop-specific items
        </button>
      </div>

      <div className="extra-items-layout">
        <div className="extra-items-entry">
          <BatchExtras value={manualBulkItems} onChange={setManualBulkItems} rangeKey={`${rangeStartDate}__${rangeEndDate}`} existing={requiredItems} aliases={settings.ingredientAliases} onAdd={onAddBulkManualItems} />

          <section className="common-extra-panel">
            <div className="section-heading">
              <h3>Common extras</h3>
              {editingCommonExtras ? (
                <div className="button-row">
                  <button
                    className="text-button"
                    type="button"
                    onClick={() => {
                      setCommonExtrasDraft(commonExtraItems);
                      setEditingCommonExtras(false);
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    className="primary-button compact-button"
                    type="button"
                    onClick={() => {
                      onUpdateCommonExtras(commonExtrasDraft);
                      setEditingCommonExtras(false);
                    }}
                  >
                    <Check size={16} />
                    Save
                  </button>
                </div>
              ) : (
                <button
                  className="icon-text-button"
                  type="button"
                  onClick={() => {
                    setCommonExtrasDraft(commonExtraItems);
                    setEditingCommonExtras(true);
                  }}
                >
                  <Settings size={16} />
                  Manage
                </button>
              )}
            </div>
            {editingCommonExtras ? (
              <div className="common-extra-editor">
                {commonExtrasDraft.map((itemName, index) => (
                  <div className="common-extra-editor-row" key={index}>
                    <input
                      aria-label={`Common extra ${index + 1}`}
                      value={itemName}
                      onChange={(event) =>
                        setCommonExtrasDraft((current) => current.map((item, itemIndex) => (itemIndex === index ? event.target.value : item)))
                      }
                      placeholder="Extra item"
                    />
                    <button
                      className="icon-button danger"
                      type="button"
                      title="Remove common extra"
                      onClick={() => setCommonExtrasDraft((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
                <button className="icon-text-button common-extra-add" type="button" onClick={() => setCommonExtrasDraft((current) => [...current, ""])}>
                  <Plus size={16} />
                  Add button
                </button>
              </div>
            ) : (
              <div className="common-extra-list">
                {commonExtraItems.map((itemName) => {
                  const alreadyAdded = hasExtra(itemName);
                  const count = commonExtraUsageForProfile(settings, commonExtraProfileKey, itemName)?.count ?? 0;

                  return (
                    <button
                      className={classNames("text-button", alreadyAdded && "active")}
                      type="button"
                      key={itemName}
                      aria-label={alreadyAdded ? `${itemName}: already on list. Add more` : `Add ${itemName}`}
                      title={alreadyAdded ? "Already on list. Add more" : `Add ${itemName}`}
                      onClick={() => {
                        if (alreadyAdded) { setAddingMoreExtra(itemName); setExtraQuantity(""); }
                        else onAddCommonManualItem(itemName);
                      }}
                    >
                      {alreadyAdded ? <Check size={15} /> : <Plus size={15} />}
                      {itemName}
                      {alreadyAdded ? <Plus size={14} aria-hidden="true" /> : null}
                      <small className="extra-usage-count" title="Times included in a completed shopping list" aria-label={`${count} completed ${count === 1 ? "shop" : "shops"}`}>
                        {count}
                      </small>
                    </button>
                  );
                })}
              </div>
            )}
            {addingMoreExtra ? (
              <form className="extra-more-form" onSubmit={(event) => {
                event.preventDefault();
                if (!extraQuantity.trim()) return;
                onAddCommonManualItem(addingMoreExtra, extraQuantity);
                setAddingMoreExtra(null);
              }}>
                <label>More {addingMoreExtra}
                  <input autoFocus aria-label={`Extra quantity of ${addingMoreExtra}`} value={extraQuantity}
                    onChange={(event) => setExtraQuantity(event.target.value)} placeholder="e.g. 2 packs or 500 g" required />
                </label>
                <button className="icon-text-button" type="submit" disabled={!extraQuantity.trim()}><Plus size={16} />Add more</button>
                <button className="icon-button" type="button" title="Cancel extra quantity" onClick={() => setAddingMoreExtra(null)}><X size={16} /></button>
              </form>
            ) : null}
          </section>
          <section className="occasional-extras">
            <div className="section-heading"><h3>Occasional extras</h3><span>{dueEssentials.length} due</span></div>
            <div className="occasional-extras-heading">
              <button className="text-button" type="button" aria-pressed={showAllEssentials} onClick={() => setShowAllEssentials(value => !value)}>{showAllEssentials ? "Show due only" : "Show all"}</button>
              <button className="icon-text-button" type="button" onClick={onManageOccasionalItems}>
                <Settings size={16} /> Manage intervals
              </button>
            </div>
            <div className="common-extra-list">
              {visibleEssentials.map(item => {
                const added = hasExtra(item.name);
                return (
                  <button className={classNames("text-button", added && "active")} type="button" key={item.id}
                    title={item.lastAddedAt ? `Last included ${item.lastAddedAt.slice(0, 10)}; every ${item.intervalDays} days` : `Every ${item.intervalDays} days; not yet recorded`}
                    onClick={() => onAddCommonManualItem(item.name)} disabled={added}>
                    {added ? <Check size={15} /> : <Plus size={15} />}<span>{item.name}<small className="occasional-last-shop">{item.lastAddedAt ? `Last shop: ${new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(new Date(item.lastAddedAt))}` : "Not recorded yet"}{showAllEssentials && !dueIds.has(item.id) ? " · Not due" : ""}</small></span>
                  </button>
                );
              })}
            </div>
            {!visibleEssentials.length ? <p className="muted">Nothing due for this shop.</p> : null}
          </section>
        </div>

        <section className="added-extra-panel" aria-live="polite">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Already added</p>
              <h3>{addedExtras.length} ingredients and extras</h3>
            </div>
          </div>
          {addedExtras.length ? (
            <ul className="added-extra-list" role="list" aria-label="Ingredients and extras">
              {addedExtras.map((item) => {
                const hasSavedProduct = Boolean(asdaProductLinks[shoppingPreferenceKey(item)]);

                return (
                  <li className={classNames("added-extra-row", item.checked && "checked")} key={item.id}>
                    <div className="added-extra-copy">
                      <strong>{[item.displayQuantity, item.name].filter(Boolean).join(" ")}</strong>
                      <div className="added-extra-meta">
                        <span>{item.category}</span>
                        <span>{isKitchenExtra(item.id) ? "Family dashboard" : item.manual ? "Manual extra" : item.sourceMeals.join(", ")}</span>
                        {hasSavedProduct ? (
                          <span className="saved-product-indicator">
                            <Link size={13} />
                            Asda product saved
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <button className="icon-button" type="button" title={`Edit ${item.name}`} onClick={() => onEditItem(item)}>
                      <Pencil size={16} />
                    </button>
                    {item.manual && <button className="icon-button danger" type="button" title={`Delete ${item.name}`} onClick={() => onDeleteItem(item)}>
                      <Trash2 size={16} />
                    </button>}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="muted added-extra-empty">No snacks or extras added yet.</p>
          )}
        </section>
      </div>

      </>}
      {mode === "all" && <details className="shopping-supplies"><summary>Check supplies ({requiredItems.filter(supplyRequirement).length} items, including staples)</summary>{supplies}</details>}
      {mode !== "extras" && reviewActions}
      {mode !== "extras" && <>
      <h2 className="print-shop-heading">Shopping: {rangeStartDate} to {rangeEndDate}</h2>
      {shop.method === "asda" && <section className="asda-shop-panel">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Asda shop</p>
            <h3>
              {asdaAddedCount}/{items.length} added
            </h3>
          </div>
          <div className="asda-shop-header-actions">
            <button className="icon-text-button" type="button" onClick={sendToAsdaHelper} disabled={!pendingAsdaItems.length}>
              <ShoppingCart size={18} />
              Send to Asda Helper ({pendingAsdaItems.length})
            </button>
            <button className="text-button" type="button" onClick={onResetAsdaRun}>
              Reset run
            </button>
          </div>
        </div>
        {asdaHelperMessage ? <p className="helper-message">{asdaHelperMessage}</p> : null}

        <div className="asda-shop-list">
          {items.map((item) => {
            const itemKey = shoppingPreferenceKey(item);
            const savedProductUrl = asdaProductLinks[itemKey] ?? "";
            const savedProductSelection = asdaProductSelections[itemKey];
            const purchaseSummary = asdaPurchaseSummary(item, savedProductSelection);
            const openUrl = savedProductUrl || asdaSearchUrl(item);
            const status = asdaShoppingStatus[item.id];

            return (
              <div className={classNames("asda-shop-row", status && `status-${status}`)} key={item.id}>
                <div className="asda-shop-item">
                  <strong>
                    {purchaseSummary ? <span>{purchaseSummary.display}</span> : item.displayQuantity ? <span>{item.displayQuantity}</span> : null} {item.name}
                  </strong>
                  <small>
                    {savedProductSelection?.productName ?? (savedProductUrl ? "Saved product" : "Search Asda")}
                    {purchaseSummary ? ` · recipe needs ${item.displayQuantity ? `${item.displayQuantity} ${item.name}` : item.name}${purchaseSummary.estimated ? " (estimated pack conversion)" : ""}` : ""}
                  </small>
                </div>

                <input
                  aria-label={`Asda product link for ${item.name}`}
                  value={savedProductUrl}
                  onChange={(event) => onUpdateAsdaProductLink(itemKey, event.target.value)}
                  placeholder="Asda product link"
                />

                <div className="asda-shop-actions">
                  <a
                    className="text-button"
                    href={openUrl}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => {
                      if (!status) onUpdateAsdaShoppingStatus(item.id, "opened");
                    }}
                  >
                    <Link size={15} />
                    Open
                  </a>
                  <button
                    className={classNames("status-button", status === "added" && "active")}
                    type="button"
                    onClick={() => {
                      onUpdateAsdaShoppingStatus(item.id, "added");
                      onToggleItem(item.id, true);
                    }}
                  >
                    Added
                  </button>
                  <button
                    className={classNames("status-button", status === "unavailable" && "active")}
                    type="button"
                    onClick={() => onUpdateAsdaShoppingStatus(item.id, "unavailable")}
                  >
                    Unavailable
                  </button>
                  {status ? (
                    <button className="icon-button" type="button" title="Clear Asda status" onClick={() => onUpdateAsdaShoppingStatus(item.id)}>
                      <X size={15} />
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </section>}

      <section className="shopping-groups">
        <div className="section-heading"><h3>Buy list</h3><span className="muted">Tick when added to basket</span>
          {mode === "review" && <button type="button" className="icon-text-button" onClick={onUnselectAll} disabled={!checkedItemCount}><CircleOff size={16} />Unselect all</button>}
        </div>
        {grouped.map((group) => (
          <div className="shopping-group" key={group.category}>
            <h2>{group.category}</h2>
            <div className="shopping-list">
              {group.items.map((item) => {
                const sourceRecipeId = item.sourceRecipeIds?.[0];
                const hasDashboardPart = item.matchedParts?.some(part => isKitchenExtra(part.id));
                const itemIsClickable = item.category === "Other" || item.manual || Boolean(sourceRecipeId);
                const productSelection = asdaProductSelections[shoppingPreferenceKey(item)];
                const purchaseSummary = asdaPurchaseSummary(item, productSelection);
                const openItem = () => {
                  if (item.category === "Other") {
                    setEditingCategoryItemId(item.id);
                  } else if (item.manual) {
                    onEditItem(item);
                  } else if (sourceRecipeId) {
                    onOpenRecipe(sourceRecipeId);
                  }
                };

                return (
                  <article className={classNames("shopping-item", item.checked && "checked", editingCategoryItemId === item.id && "category-open")} key={item.id}>
                    <label className="check-control">
                      <input type="checkbox" aria-label={`Added ${item.name} to basket`} checked={item.checked} onChange={(event) => onToggleItem(item.id, event.target.checked)} />
                      <Check size={16} />
                    </label>

                    <div
                      className={classNames("shopping-text", itemIsClickable && "clickable")}
                      role={itemIsClickable ? "button" : undefined}
                      aria-label={item.category === "Other" ? `Choose category for ${item.name}` : undefined}
                      tabIndex={itemIsClickable ? 0 : undefined}
                      onClick={itemIsClickable ? openItem : undefined}
                      onKeyDown={(event) => {
                        if (!itemIsClickable || (event.key !== "Enter" && event.key !== " ")) return;
                        event.preventDefault();
                        openItem();
                      }}
                    >
                      <strong>
                        {purchaseSummary ? <span>{purchaseSummary.display}</span> : item.displayQuantity ? <span>{item.displayQuantity}</span> : null} {item.name}
                      </strong>
                      <small>
                        {item.manual ? "Added item" : item.sourceMeals.join(", ")}
                        {item.incompatible ? " · check unit" : ""}
                        {item.staple ? " · staple" : ""}
                      </small>
                      {purchaseSummary ? (
                        <small className="shopping-required-amount">
                          Recipe need: {item.displayQuantity ? `${item.displayQuantity} ${item.name}` : `${item.name} (quantity not specified)`}
                          {purchaseSummary.estimated ? " · pack count estimated from typical item weight" : ""}
                        </small>
                      ) : null}
                      {item.conversionNotes?.length ? <small className="shopping-note">Metric conversion: {item.conversionNotes.join("; ")}</small> : null}
                      {item.mergeWarnings?.length ? <small className="shopping-note">{item.mergeWarnings.join(" ")}</small> : null}
                    </div>

                    <div className="shopping-item-actions">
                      <button className="icon-button" type="button" title={`Edit ${item.name}`} onClick={() => onEditItem(item)}><Pencil size={16} /></button>
                      <ShoppingCategoryPicker item={item} open={editingCategoryItemId === item.id}
                        onOpen={() => setEditingCategoryItemId(item.id)} onClose={() => setEditingCategoryItemId(null)}
                        onDetails={item.manual ? () => onEditItem(item) : sourceRecipeId ? () => onOpenRecipe(sourceRecipeId) : undefined}
                        onChange={(category) => { onUpdateCategory(item, category); setEditingCategoryItemId(null); }} />
                      <button className="icon-button danger" title={hasDashboardPart ? "Remove dashboard extras from this combined item" : item.manual ? "Delete item" : "Hide generated item"} onClick={() => onDeleteItem(item)}>
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        ))}
      </section></>}

    </div>
  );
}

function SupplyCategoryControl({ item, onChange }: { item: ShoppingListItem; onChange: (category: GroceryCategory) => void }) {
  const [open, setOpen] = useState(false);
  return <ShoppingCategoryPicker item={item} open={open} onOpen={() => setOpen(true)} onClose={() => setOpen(false)}
    onChange={category => { onChange(category); setOpen(false); }} />;
}

function ShoppingCategoryPicker({ item, open, onOpen, onClose, onChange, onDetails }: {
  item: ShoppingListItem;
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  onChange: (category: GroceryCategory) => void;
  onDetails?: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [placement, setPlacement] = useState({ above: false, maxHeight: 360 });
  useLayoutEffect(() => {
    if (!open) return;
    function positionPopover() {
      const row = containerRef.current?.closest(".shopping-item, .supply-row")?.getBoundingClientRect();
      const popup = popoverRef.current;
      if (!row || !popup) return;
      const navigation = document.querySelector(".sidebar");
      const bottom = navigation && getComputedStyle(navigation).position === "fixed"
        ? navigation.getBoundingClientRect().top : window.innerHeight;
      const below = Math.max(0, bottom - row.bottom - 8);
      const above = Math.max(0, row.top - 64);
      const placeAbove = below < popup.scrollHeight && above > below;
      setPlacement({ above: placeAbove, maxHeight: Math.max(120, placeAbove ? above : below) });
    }
    positionPopover();
    popoverRef.current?.querySelector<HTMLButtonElement>(".shopping-category-options button")?.focus({ preventScroll: true });
    window.addEventListener("resize", positionPopover);
    window.addEventListener("scroll", positionPopover, true);
    return () => {
      window.removeEventListener("resize", positionPopover);
      window.removeEventListener("scroll", positionPopover, true);
    };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) onClose();
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") { event.stopPropagation(); onClose(); triggerRef.current?.focus(); }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, [open, onClose]);
  return (
    <div ref={containerRef} className="shopping-category-control">
      <button ref={triggerRef} className="icon-button" type="button" title={`Change category for ${item.name}`}
        aria-expanded={open} aria-haspopup="dialog" onClick={open ? onClose : onOpen}><Tags size={16} /></button>
      {open ? (
        <div ref={popoverRef} className={classNames("shopping-category-popover", placement.above && "above")}
          style={{ maxHeight: placement.maxHeight }} role="dialog" aria-label={`Category for ${item.name}`}>
          <div className="section-heading"><strong>{item.name}</strong><button className="icon-button" type="button" title="Close categories"
            onClick={() => { onClose(); triggerRef.current?.focus(); }}><X size={16} /></button></div>
          <div className="shopping-category-options">
            {groceryCategories.map((category) => (
              <button className={classNames("text-button", item.category === category && "active")}
                type="button" key={category} aria-pressed={item.category === category}
                onClick={() => onChange(category)}>{category}{item.category === category ? <Check size={14} /> : null}</button>
            ))}
          </div>
          {onDetails ? <button className="text-button" type="button" onClick={() => { onClose(); onDetails(); }}>
            <Eye size={15} />{item.manual ? "Edit item" : "View recipe"}
          </button> : null}
        </div>
      ) : null}
    </div>
  );
}

function ManualShoppingItemModal({
  item,
  onMerge,
  onClose,
  onSave,
  onDelete
}: {
  item: ShoppingListItem;
  onClose: () => void;
  onSave: (patch: Partial<ShoppingListItem>) => void;
  onMerge: () => void;
  onDelete: () => void;
}) {
  const [name, setName] = useState(item.name);
  const [quantity, setQuantity] = useState(item.displayQuantity);
  const [category, setCategory] = useState<GroceryCategory>(item.category);

  function saveItem(event: FormEvent) {
    event.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return;

    onSave({
      name: cleanName,
      canonicalName: canonicalizeIngredientName(cleanName).canonicalName,
      displayQuantity: quantity.trim(),
      category
    });
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <form className="modal-panel manual-item-modal" role="dialog" aria-modal="true" onSubmit={saveItem} onMouseDown={(event) => event.stopPropagation()}>
        <div className="modal-heading">
          <div>
            <p className="eyebrow">Added item</p>
            <h2>Edit shopping item</h2>
          </div>
          <button className="icon-button" type="button" title="Close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="form-grid">
          <label>
            Item
            <input value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          <label>
            Quantity
            <input value={quantity} onChange={(event) => setQuantity(event.target.value)} />
          </label>
          <label>
            Category
            <select value={category} onChange={(event) => setCategory(event.target.value as GroceryCategory)}>
              {groceryCategories.map((groceryCategory) => (
                <option key={groceryCategory} value={groceryCategory}>
                  {groceryCategory}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="button-row">
          <button className="icon-text-button" type="button" onClick={onMerge} disabled={name !== item.name || quantity !== item.displayQuantity || category !== item.category} title="Merge with another shopping ingredient (save any edits first)"><Merge size={16} />Merge with...</button>
          <button className="primary-button" type="submit">
            <Check size={18} />
            Save
          </button>
          <button className="ghost-danger" type="button" onClick={onDelete}>
            <Trash2 size={18} />
            Delete
          </button>
        </div>
      </form>
    </div>
  );
}

function OccasionalItemsSettings({ settings, profileKey, onSave }: {
  settings: AppState["settings"];
  profileKey: string;
  onSave: (items: OccasionalItem[]) => void;
}) {
  const [items, setItems] = useState(() => occasionalItemsForProfile(settings, profileKey));
  const [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!dirty) setItems(occasionalItemsForProfile(settings, profileKey));
  }, [settings, profileKey, dirty]);

  function edit(next: OccasionalItem[]) {
    setItems(next);
    setDirty(true);
    setSaved(false);
  }

  return (
    <section className="settings-section occasional-settings">
      <h2>Occasional essentials</h2>
      <form onSubmit={event => { event.preventDefault(); onSave(items); setDirty(false); setSaved(true); }}>
        <div className="occasional-settings-list">
          {items.map((item, index) => (
            <div className="occasional-settings-row" key={item.id}>
              <label>
                Item
                <input required aria-label={`Occasional item ${index + 1}`} value={item.name}
                  onChange={event => edit(items.map(entry => entry.id === item.id ? { ...entry, name: event.target.value } : entry))} />
                <small className="muted">{item.lastAddedAt ? `Last included: ${item.lastAddedAt.slice(0, 10)}` : "Not yet recorded"}</small>
              </label>
              <label>
                Every (days)
                <input type="number" min={1} max={3650} required aria-label={`Interval for ${item.name || `item ${index + 1}`}`}
                  value={item.intervalDays || ""} onChange={event => edit(items.map(entry => entry.id === item.id ? { ...entry, intervalDays: Number(event.target.value) } : entry))} />
              </label>
              <button className="icon-button danger" type="button" title={`Remove ${item.name || "item"}`}
                onClick={() => edit(items.filter(entry => entry.id !== item.id))}><Trash2 size={16} /></button>
            </div>
          ))}
        </div>
        <div className="button-row">
          <button type="button" className="icon-text-button" onClick={() => edit([...items, { id: createId("occasional"), name: "", intervalDays: 28 }])}>
            <Plus size={16} /> Add item
          </button>
          <button className="primary-button compact-button" type="submit" disabled={!dirty}><Check size={16} /> Save</button>
          {saved ? <span role="status" className="muted">Saved</span> : null}
        </div>
      </form>
    </section>
  );
}

const settingsGroups = ["Household", "Weekly defaults", "Shopping"] as const;
type SettingsGroup = typeof settingsGroups[number];

function SettingsView({
  accountChecked, group, onGroup, dinerEditor,
  settings,
  commonExtraProfileKey,
  onSaveOccasionalItems,
  updateSettings,
  supabaseConfigured,
  cloudUser,
  cloudMessage,
  cloudBusy,
  syncStatus,
  households,
  activeHouseholdId,
  multiHouseholdReady,
  onSaveCloud,
  onLoadCloud,
  onSwitchHousehold,
  onCreateHousehold,
  onInviteHouseholdMember,
  onSignOut,
  onResetDemo
}: {
  accountChecked: boolean;
  group: SettingsGroup;
  onGroup: (group: SettingsGroup) => void;
  dinerEditor: React.ReactNode;
  settings: AppState["settings"];
  commonExtraProfileKey: string;
  onSaveOccasionalItems: (items: OccasionalItem[]) => void;
  updateSettings: (patch: Partial<AppState["settings"]>) => void;
  supabaseConfigured: boolean;
  cloudUser: string | null;
  cloudMessage: string;
  cloudBusy: boolean;
  syncStatus: SyncStatus;
  households: CloudHousehold[];
  activeHouseholdId: string | null;
  multiHouseholdReady: boolean;
  onSaveCloud: () => void;
  onLoadCloud: () => void;
  onSwitchHousehold: (householdId: string) => void | Promise<void>;
  onCreateHousehold: (name: string) => void | Promise<void>;
  onInviteHouseholdMember: (email: string, role: Exclude<CloudHouseholdRole, "owner">) => Promise<{ ok: boolean; message: string }>;
  onSignOut: () => void | Promise<void>;
  onResetDemo: () => void;
}) {
  const [newHouseholdName, setNewHouseholdName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteStatus, setInviteStatus] = useState("");
  const [inviteRole, setInviteRole] = useState<Exclude<CloudHouseholdRole, "owner">>("editor");
  const activeHousehold = households.find((household) => household.id === activeHouseholdId);

  return (
    <div className="settings-workspace">
      {cloudUser ? <section className="settings-section settings-account" aria-labelledby="sync-heading">
        <div className="settings-account-row"><div>
          <h2 id="sync-heading">Cloud sync</h2>
          <p className="account-identity">Signed in as <strong>{cloudUser}</strong></p>
        </div><span role="status" className={classNames("sync-badge", `sync-${syncStatus}`)}>{syncStatusCopy(syncStatus)}</span>
        <div className="button-row">
          <button className="icon-text-button" onClick={onSaveCloud} disabled={cloudBusy}>
            <Download size={18} />
            Sync now
          </button>
          <button className="icon-text-button" onClick={onLoadCloud} disabled={cloudBusy}>
            <RefreshCw size={18} />
            Reload cloud
          </button>
          <button className="icon-text-button" onClick={() => void onSignOut()} disabled={cloudBusy}>
            <CircleOff size={18} />
            Sign out
          </button>
        </div></div>
        {activeHousehold && <p className="muted">Household: {activeHousehold.name} · {activeHousehold.role}</p>}
        {cloudMessage && <span className="status-line">{cloudMessage}</span>}
      </section> : supabaseConfigured && accountChecked ? <AccountAccess /> :
        <p role="status" className="muted">{supabaseConfigured ? "Checking your account…" : "Local only · Changes are saved on this device."}</p>}
      {cloudUser && multiHouseholdReady ? (
        <details className="settings-manage">
          <summary>Manage households{activeHousehold ? ` · ${activeHousehold.name}` : ""}</summary>
          <div className="settings-account-forms">
            <label>
              Active household
              <select
                value={activeHouseholdId ?? ""}
                onChange={(event) => void onSwitchHousehold(event.target.value)}
                disabled={cloudBusy}
              >
                {households.map((household) => (
                  <option key={household.id} value={household.id}>{household.name}</option>
                ))}
              </select>
            </label>

            <form aria-label="Create household"
              className="household-action-form"
              onSubmit={(event) => {
                event.preventDefault();
                if (!newHouseholdName.trim()) return;
                void onCreateHousehold(newHouseholdName);
                setNewHouseholdName("");
              }}
            >
              <label>New household name<input
                value={newHouseholdName}
                onChange={(event) => setNewHouseholdName(event.target.value)}
                autoComplete="off"
              /></label>
              <button className="icon-text-button" type="submit" disabled={cloudBusy || !newHouseholdName.trim()}>
                <Plus size={18} />
                Create
              </button>
            </form>

            {activeHousehold?.role === "owner" ? (
              <form aria-label="Invite household member"
                className="household-invite-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!inviteEmail.trim()) return;
                  setInviteStatus("");
                  void onInviteHouseholdMember(inviteEmail, inviteRole).then(result => {
                    setInviteStatus(result.message);
                    if (result.ok) setInviteEmail("");
                  });
                }}
              >
                <label>Invite by email<input
                  type="email"
                  value={inviteEmail}
                  onChange={(event) => setInviteEmail(event.target.value)}
                  autoComplete="email"
                /></label>
                <label>Access<select value={inviteRole} onChange={(event) => setInviteRole(event.target.value as Exclude<CloudHouseholdRole, "owner">)}>
                  <option value="editor">Can edit</option>
                  <option value="viewer">View only</option>
                </select></label>
                <button className="icon-text-button" type="submit" disabled={cloudBusy || !inviteEmail.trim()}>
                  <Users size={18} />
                  Invite
                </button>
                <span role="status">{inviteStatus}</span>
              </form>
            ) : null}
          </div>
        </details>
      ) : null}

      <div className="settings-group-switch" role="group" aria-label="Settings sections">
        {settingsGroups.map(name => <button type="button" key={name} aria-pressed={group === name} onClick={() => onGroup(name)}>{name}</button>)}
      </div>
      <div hidden={group !== "Household"}>
        <div className="settings-preferences">
          <section className="settings-section">
            <h2>Household defaults</h2>
            <label>Recipe measurement convention<select aria-label="Recipe measurement convention" value={settings.measurementSystem ?? ""} onChange={event => updateSettings({ measurementSystem: event.target.value as AppState["settings"]["measurementSystem"] || undefined })}><option value="">Choose a convention</option><option value="metric">Metric (250 ml cup, 15 ml tablespoon)</option><option value="uk">UK imperial (568 ml pint, 250 ml cup)</option><option value="us">US customary (237 ml cup, 473 ml pint)</option></select></label>
            <div className="form-grid">
              <label>
                Household name
                <input value={settings.householdName} onChange={(event) => updateSettings({ householdName: event.target.value })} />
              </label>
              <label>
                Default people
                <input
                  type="number"
                  min={1}
                  value={settings.defaultPeople}
                  onChange={(event) => updateSettings({ defaultPeople: Number(event.target.value) || 1 })}
                />
              </label>
            </div>
          </section>
          <section className="settings-section">
            <h2>Meal slots</h2>
            <div className="toggle-grid">
              {mealSlots.map((slot) => {
                const hidden = settings.hiddenSlots.includes(slot);
                return (
                  <button
                    className={classNames("toggle-tile", !hidden && "active")}
                    key={slot}
                    aria-pressed={!hidden}
                    onClick={() =>
                      updateSettings({
                        hiddenSlots: hidden ? settings.hiddenSlots.filter((item) => item !== slot) : [...settings.hiddenSlots, slot]
                      })
                    }
                  >
                    {hidden ? <EyeOff size={18} /> : <Eye size={18} />}
                    {labelMealSlot(slot)}
                  </button>
                );
              })}
            </div>
          </section>
        </div>
        {dinerEditor}
        <details className="settings-manage"><summary>Demo data</summary>
          <button className="ghost-danger" onClick={onResetDemo}><Trash2 size={16} />Reset sample data</button>
        </details>
      </div>
      <div hidden={group !== "Weekly defaults"}><WeeklyDinerSettings settings={settings} onChange={updateSettings} /></div>
      <div hidden={group !== "Shopping"}>
        <section className="settings-section">
          <h2>Shopping exclusions</h2>
          <label>Default shopping exclusions (one ingredient per line)<textarea aria-label="Default shopping exclusions" rows={3} value={(settings.excludedShoppingIngredients ?? []).join("\n")} onChange={event => updateSettings({ excludedShoppingIngredients: event.target.value.split("\n") })} /></label>
        </section>
        <OccasionalItemsSettings key={`${activeHouseholdId ?? "local"}:${commonExtraProfileKey}`}
          settings={settings} profileKey={commonExtraProfileKey} onSave={onSaveOccasionalItems} />
      </div>
    </div>
  );
}

const viewTitle: Record<View, string> = {
  guided: "Guided shop",
  planner: "Weekly planner",
  recipes: "Recipe library",
  add: "Add recipe",
  shopping: "Shopping list",
  settings: "Settings"
};

const samplePasteText = `Black bean tacos
Serves 4

Ingredients
1 tbsp olive oil
1 red onion
2 cans black beans
1 tsp cumin
8 tortillas
150 g cheddar
1 lime

Method
Soften the onion in olive oil.
Add beans and cumin, then warm through.
Serve in tortillas with cheddar and lime.`;
