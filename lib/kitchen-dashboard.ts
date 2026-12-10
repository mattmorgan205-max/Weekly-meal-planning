import { createHash } from "node:crypto";
import { addDays, cookingQuantity, formatDateKey, plannedRecipeIngredients, totalRecipeMinutes, type Ingredient, type AppState, type KitchenShoppingRequest, type PlannedMeal, type ShoppingListItem } from "./domain";
import { reconcileKitchenShopping, reviseKitchenShoppingItem, isKitchenExtra, attendanceForSlot, dinnerNeedsMeal, kitchenShoppingList, shopDates } from "./guided-shop";
import { placeGuidedMeal } from "./guided-planning";
import { createManualShoppingItemFromLine } from "./shopping-extras";

const keyPattern = /^[a-zA-Z0-9_-]{1,100}$/;
export type KitchenAction =
  | { type: "choose"; date: string; recipe: string }
  | { type: "swap"; first: string; second: string }
  | { type: "extra"; line: string; requestId: string }
  | { type: "editExtra"; id: string; version: string; line: string; requestId: string }
  | { type: "deleteExtra"; id: string; version: string };

const validLine = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0 && value.trim().length <= 180;
const validRequestId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{32}$/i.test(value);

// Only the item being edited needs to match what the screen last saw.
function extraVersion(request: KitchenShoppingRequest, row: ShoppingListItem) {
  const fields = [row.id, request.name, request.displayQuantity, request.lastEditId,
    row.name, row.displayQuantity, row.quantity, row.unit, row.category];
  return createHash("sha256").update(JSON.stringify(fields)).digest("hex");
}

export class KitchenItemConflict extends Error {}

export function parseKitchenAction(input: unknown): KitchenAction {
  if (input && typeof input === "object") {
    const a = input as Record<string, unknown>;
    const id = (v: unknown): v is string => typeof v === "string" && keyPattern.test(v);
    if (a.type === "choose" && typeof a.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(a.date) && id(a.recipe))
      return { type: "choose", date: a.date, recipe: a.recipe };
    if (a.type === "swap" && id(a.first) && id(a.second) && a.first !== a.second)
      return { type: "swap", first: a.first, second: a.second };
    if (a.type === "extra" && validLine(a.line) && validRequestId(a.requestId))
      return { type: "extra", line: a.line.trim(), requestId: a.requestId.toLowerCase() };
    if (typeof a.id === "string" && isKitchenExtra(a.id) && typeof a.version === "string" && /^[a-f0-9]{64}$/.test(a.version)) {
      if (a.type === "deleteExtra") return { type: "deleteExtra", id: a.id, version: a.version };
      if (a.type === "editExtra" && validLine(a.line) && validRequestId(a.requestId))
        return { type: "editExtra", id: a.id, version: a.version, line: a.line.trim(), requestId: a.requestId.toLowerCase() };
    }
  }
  throw new Error("Check the dinner or shopping item and try again.");
}

function kitchenDinner(meal: PlannedMeal) {
  return meal.slot === "dinner" && meal.notes !== "Guided dinner status";
}

function ingredientLine(ingredient: Ingredient) {
  const quantity = ingredient.quantity == null ? "" : cookingQuantity(ingredient.quantity);
  const unit = ingredient.unit === "item" ? "" : ingredient.unit;
  const pack = ingredient.packSize && ingredient.packUnit ? `(${ingredient.packSize} ${ingredient.packUnit} each)` : "";
  const line = [quantity, unit, pack, ingredient.name].filter(Boolean).join(" ");
  const normal = (value?: string) => value?.trim().toLowerCase().replace(/\s+/g, " ");
  const note = ingredient.note?.trim();
  return note && ![line, ingredient.name, ingredient.originalLine].some(text => normal(text) === normal(note))
    ? `${line} · ${note}` : line;
}

// A wall screen can read the recipe attached to the dinner it selected. A read
// never switches to another recipe if a household member has changed that plan.
export function kitchenRecipeCard(state: AppState, start: string, date: string, mealId: string, recipeId: string) {
  const end = formatDateKey(addDays(new Date(start + "T12:00:00"), 6));
  if (date < start || date > end) return null;
  const meal = state.plannedMeals.find(m => m.id === mealId && m.date === date && m.recipeId === recipeId && kitchenDinner(m));
  const recipe = meal && state.recipes.find(r => r.id === recipeId);
  if (!meal || !recipe) return null;
  const planned = meal.peopleCount > 0;
  const ingredients = planned ? plannedRecipeIngredients(recipe, meal) : recipe.ingredients;
  const card = {
    title: recipe.title, baseServings: recipe.servings, plannedPortions: planned ? meal.peopleCount : null,
    minutes: totalRecipeMinutes(recipe) || null,
    ingredients: ingredients.map(ingredientLine),
    steps: recipe.instructions.map(text => text.trim()).filter(text => text && !/^(?:add cooking instructions\.?|review the photo.*)$/i.test(text)),
    notes: recipe.notes?.trim() || null,
  };
  const signature = createHash("sha256").update(JSON.stringify([meal.id, recipe.id, card])).digest("hex");
  return { ...card, sessionKey: "weekwise:" + signature };
}

export function kitchenView(state: AppState, revision: number, start: string) {
  state = reconcileKitchenShopping(state);
  const shoppingRows = new Map(state.manualShoppingItems.map(row => [row.id, row]));
  const dates = Array.from({ length: 7 }, (_, n) => formatDateKey(addDays(new Date(start + "T12:00:00"), n)));
  const recipes = state.recipes.filter((recipe) => recipe.mealTypes.includes("dinner"));
  const byId = new Map(state.recipes.map((recipe) => [recipe.id, recipe.title]));
  const shop = state.guidedShop;
  function dinnerDay(date: string) {
    const diners = attendanceForSlot(state, date, "dinner");
    return {
      date,
      status: diners.dinnerStatus ?? "plan",
      editable: Boolean(shop && date >= shop.startDate && date <= shop.endDate && dinnerNeedsMeal(diners)),
      meals: state.plannedMeals
        .filter((m) => m.date === date && kitchenDinner(m))
        .map((m) => ({
          id: m.id,
          recipeId: m.recipeId && byId.has(m.recipeId) ? m.recipeId : null,
          title: (m.recipeId && byId.get(m.recipeId)) || m.manualTitle || "Unavailable recipe",
          portions: m.peopleCount,
          leftover: m.notes === "Leftovers",
        })),
    };
  }
  return {
    revision,
    start,
    shop: shop ? { start: shop.startDate, end: shop.endDate, complete: Boolean(shop.completedAt) } : null,
    days: dates.map(dinnerDay),
    otherDays: shop
      ? shopDates(shop.startDate, shop.endDate)
          .filter((date) => !dates.includes(date))
          .map(dinnerDay)
      : [],
    recipes: recipes.map((r) => ({ id: r.id, title: r.title })).sort((a, b) => a.title.localeCompare(b.title)),
    extras: kitchenShoppingList(state).map(extra => ({
      ...extra, version: extraVersion(state.kitchenShoppingRequests![extra.id], shoppingRows.get(extra.id)!),
    })),
  };
}

export function applyKitchenAction(state: AppState, action: KitchenAction): AppState {
  const shop = state.guidedShop;
  if (action.type === "extra") {
    const id = "wall_" + action.requestId;
    if (state.kitchenShoppingRequests?.[id] || state.manualShoppingItems.some((i) => i.id === id)) return state;
    const item = createManualShoppingItemFromLine(action.line);
    if (!item) throw new Error("Enter a shopping item.");
    return reconcileKitchenShopping({ ...state, manualShoppingItems: [...state.manualShoppingItems, { ...item, id }] });
  }
  if (action.type === "editExtra" || action.type === "deleteExtra") {
    if (!isKitchenExtra(action.id)) throw new Error("Choose a dashboard shopping item.");
    const current = reconcileKitchenShopping(state);
    const request = current.kitchenShoppingRequests?.[action.id];
    if (action.type === "deleteExtra" && request?.removed) return current;
    if (!request || request.bought || request.removed)
      throw new KitchenItemConflict("This item is no longer on the shopping list.");
    if (action.type === "editExtra" && request.lastEditId === action.requestId) return current;
    const row = current.manualShoppingItems.find(item => item.id === action.id);
    if (!row || extraVersion(request, row) !== action.version)
      throw new KitchenItemConflict("This item changed. Close and reopen it to see the latest version.");
    if (action.type === "deleteExtra") return reviseKitchenShoppingItem(current, row.id, { ...request, removed: true });
    const parsed = createManualShoppingItemFromLine(action.line);
    if (!parsed) throw new Error("Enter a shopping item.");
    const replacement = { ...row, name: parsed.name, canonicalName: parsed.canonicalName, quantity: parsed.quantity,
      displayQuantity: parsed.displayQuantity, unit: parsed.unit, checked: false,
      category: row.canonicalName === parsed.canonicalName ? row.category : parsed.category };
    return reviseKitchenShoppingItem(current, row.id, { ...request,
      name: parsed.name, displayQuantity: parsed.displayQuantity, lastEditId: action.requestId }, replacement);
  }
  if (!shop) throw new Error("Start a weekly shop in Weekwise first.");
  const dates = shopDates(shop.startDate, shop.endDate);
  if (action.type === "choose") {
    const recipe = state.recipes.find((r) => r.id === action.recipe && r.mealTypes.includes("dinner"));
    if (!recipe || !dates.includes(action.date)) throw new Error("Choose a dinner recipe and a day in this shop.");
    if (state.plannedMeals.some((m) => m.date === action.date && kitchenDinner(m)))
      throw new Error("That evening already has dinner planned.");
    const meal: PlannedMeal = {
      id: crypto.randomUUID(),
      slot: "dinner",
      date: action.date,
      recipeId: recipe.id,
      peopleCount: 0,
      portionSource: "diners",
    };
    const placed = placeGuidedMeal(state, { kind: "new", meal }, action.date);
    if (placed.error) throw new Error(placed.error);
    return placed.state;
  }
  const first = state.plannedMeals.find((m) => m.id === action.first && kitchenDinner(m));
  const second = state.plannedMeals.find((m) => m.id === action.second && kitchenDinner(m));
  if (!first || !second || first.date === second.date || !dates.includes(first.date) || !dates.includes(second.date))
    throw new Error("Choose two dinners on different days of this shop.");
  const moved = placeGuidedMeal(state, { kind: "planned", meal: first }, second.date, "dinner", second.id);
  if (moved.error) throw new Error(moved.error);
  return moved.state;
}
