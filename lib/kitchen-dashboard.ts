import { addDays, formatDateKey, type AppState, type PlannedMeal } from "./domain";
import { attendanceForSlot, dinnerNeedsMeal, pendingKitchenRange, shopDates } from "./guided-shop";
import { placeGuidedMeal } from "./guided-planning";
import { createManualShoppingItemFromLine } from "./shopping-extras";

const keyPattern = /^[a-zA-Z0-9_-]{1,100}$/;
export type KitchenAction =
  | { type: "choose"; date: string; recipe: string }
  | { type: "swap"; first: string; second: string }
  | { type: "extra"; line: string; requestId: string };

export function parseKitchenAction(input: unknown): KitchenAction {
  if (input && typeof input === "object") {
    const a = input as Record<string, unknown>;
    const id = (v: unknown): v is string => typeof v === "string" && keyPattern.test(v);
    if (a.type === "choose" && typeof a.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(a.date) && id(a.recipe))
      return { type: "choose", date: a.date, recipe: a.recipe };
    if (a.type === "swap" && id(a.first) && id(a.second) && a.first !== a.second)
      return { type: "swap", first: a.first, second: a.second };
    if (
      a.type === "extra" &&
      typeof a.line === "string" &&
      a.line.trim().length > 0 &&
      a.line.trim().length <= 180 &&
      typeof a.requestId === "string" &&
      /^[0-9a-f]{32}$/i.test(a.requestId)
    )
      return { type: "extra", line: a.line.trim(), requestId: a.requestId.toLowerCase() };
  }
  throw new Error("Check the dinner or shopping item and try again.");
}

function kitchenDinner(meal: PlannedMeal) {
  return meal.slot === "dinner" && meal.notes !== "Guided dinner status";
}

export function kitchenView(state: AppState, revision: number, start: string) {
  const dates = Array.from({ length: 7 }, (_, n) => formatDateKey(addDays(new Date(start + "T12:00:00"), n)));
  const recipes = state.recipes.filter((recipe) => recipe.mealTypes.includes("dinner"));
  const byId = new Map(state.recipes.map((recipe) => [recipe.id, recipe.title]));
  const shop = state.guidedShop;
  const range = shop ? shop.startDate + "__" + shop.endDate : "";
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
    extras: state.manualShoppingItems
      .filter((i) => i.shoppingRangeKey === range || i.shoppingRangeKey === pendingKitchenRange)
      .map((i) => ({
        id: i.id,
        name: i.name,
        quantity: i.displayQuantity,
        pending: i.shoppingRangeKey === pendingKitchenRange,
      })),
  };
}

export function applyKitchenAction(state: AppState, action: KitchenAction): AppState {
  const shop = state.guidedShop;
  if (action.type === "extra") {
    const id = "wall_" + action.requestId;
    if (state.manualShoppingItems.some((i) => i.id === id)) return state;
    const range = shop && !shop.completedAt ? shop.startDate + "__" + shop.endDate : pendingKitchenRange;
    const item = createManualShoppingItemFromLine(action.line, range);
    if (!item) throw new Error("Enter a shopping item.");
    return {
      ...state,
      manualShoppingItems: [
        ...state.manualShoppingItems,
        { ...item, id, ...(shop?.completedAt ? { kitchenAfterShopId: shop.id } : {}) },
      ],
    };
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
