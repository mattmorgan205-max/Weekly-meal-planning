import {
  addDays, createId, displayQuantity, formatDateKey, generateShoppingList, normalizeUnit, recordCompletedShoppingList,
  type AppState, type DinnerAttendance, type GuidedShop,
  type KitchenShoppingRequest, type HouseholdDiner, type PlannedMeal, type Recipe, type ShoppingListItem, type ShoppingIngredientSource, type ShoppingCorrection, type SupplyCheck, type Weekday
} from "./domain";
import { createManualShoppingItemFromLine } from "./shopping-extras";
import { snackShoppingMeals } from "./snacks";
import { normalizeDinerColors } from "./diner-colors";
import { preferenceTags } from "./recipe-tags";
import { compatibleMatch, matchName, matchParts, projectShoppingMatches, rememberMatch } from "./shopping-matches";

export const guidedSteps = ["Dates & diners", "Meals", "Snacks and extras", "Check supplies", "Review & shop"];
export const shopRangeKey = (shop: Pick<GuidedShop, "startDate" | "endDate">) => `${shop.startDate}__${shop.endDate}`;

export function shopDates(start: string, end: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) return [];
  const first = new Date(`${start}T12:00:00`), last = new Date(`${end}T12:00:00`);
  if (!Number.isFinite(+first) || !Number.isFinite(+last) || last < first || formatDateKey(first) !== start || formatDateKey(last) !== end) return [];
  const dates: string[] = [];
  for (let date = first; date <= last; date = addDays(date, 1)) {
    dates.push(formatDateKey(date));
    if (dates.length > 14) return [];
  }
  return dates;
}

export function defaultDiners(people: number): HouseholdDiner[] {
  return Array.from({ length: Math.max(1, Math.ceil(people)) }, (_, index) => ({
    id: `diner-${index + 1}`, name: `Person ${index + 1}`, portions: index + 1 > people ? people % 1 : 1, usual: true
  }));
}
export function dinerIsSelected(attendance: Pick<DinnerAttendance, "portions">, dinerId: string) {
  return Object.hasOwn(attendance.portions, dinerId);
}
function sophiaSelected(diners: HouseholdDiner[], attendance: Pick<DinnerAttendance, "portions">) {
  return diners.some(diner => diner.name.trim().toLowerCase() === "sophia" && dinerIsSelected(attendance, diner.id));
}
export function defaultAttendance(diners: HouseholdDiner[]): DinnerAttendance {
  return { confirmed: false, portions: Object.fromEntries(diners.filter(diner => diner.usual).map(diner => [diner.id, diner.portions])), guests: 0,
    sophiaEating: diners.some(diner => diner.usual && diner.name.trim().toLowerCase() === "sophia") };
}
export function attendancePortions(attendance: DinnerAttendance | undefined, fallback: number) {
  return attendance ? Math.max(0, Object.values(attendance.portions).reduce((sum, value) => sum + Math.max(0, Number(value) || 0), 0) + (Number(attendance.guests) || 0)) : fallback;
}
export function dinnerNeedsMeal(attendance?: DinnerAttendance) {
  return (!attendance?.dinnerStatus || attendance.dinnerStatus === "plan") && (!attendance?.confirmed || attendancePortions(attendance, 0) > 0);
}
export function recipeAllowedForDinner(recipe: Recipe, date: string, attendance: Record<string, DinnerAttendance> = {}, notes: Record<string, string> = {}) {
  if (!dinnerNeedsMeal(attendance[date])) return false;
  if (!preferenceTags(recipe).includes("not sophia friendly")) return true;
  return attendance[date]?.confirmed ? !attendance[date].sophiaEating : /\bsophia\s+nursery\b/i.test(notes[date] ?? "");
}
export function scaleMealPortions(meal: PlannedMeal, portions: number): PlannedMeal {
  const next = Math.max(0, portions);
  const previous = meal.peopleCount > 0 ? meal.peopleCount : meal.sidePortions;
  return { ...meal, peopleCount: next, sidePortions: next > 0 ? next : previous, extraSideIngredients: meal.extraSideIngredients?.map(ingredient => ({
    ...ingredient, quantity: typeof ingredient.quantity === "number" && previous && next > 0 ? ingredient.quantity * next / previous : ingredient.quantity
  })) };
}
export function attendanceForSlot(state: AppState, date: string, slot: "lunch" | "dinner"): DinnerAttendance {
  const saved = (slot === "lunch" ? state.lunchAttendance : state.dinnerAttendance)?.[date];
  const ids = state.settings.weeklyDefaults?.[weekdayForDate(date)]?.[slot];
  if (!saved?.confirmed && ids !== undefined) return { ...attendanceFromIds(state, ids), dinnerStatus: saved?.dinnerStatus };
  if (saved) {
    const sophiaEating = sophiaSelected(state.settings.diners ?? [], saved);
    return saved.sophiaEating === sophiaEating ? saved : { ...saved, sophiaEating };
  }
  // Older planned lunches keep their requirements until attendance is explicitly changed.
  if (slot === "dinner" || state.plannedMeals.some(meal => meal.date === date && meal.slot === "lunch")) return defaultAttendance(state.settings.diners ?? defaultDiners(state.settings.defaultPeople));
  return { confirmed: true, portions: {}, guests: 0, sophiaEating: false };
}

export const weekdays: Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
export function weekdayForDate(date: string): Weekday {
  return weekdays[(new Date(`${date}T12:00:00`).getDay() + 6) % 7];
}
function attendanceFromIds(state: AppState, ids: string[]): DinnerAttendance {
  const diners = (state.settings.diners ?? defaultDiners(state.settings.defaultPeople)).filter(diner => ids.includes(diner.id));
  return { confirmed: true, portions: Object.fromEntries(diners.map(diner => [diner.id, diner.portions])), guests: 0,
    sophiaEating: diners.some(diner => diner.name.trim().toLowerCase() === "sophia") };
}
export function dayNoteForDate(state: AppState, date: string) {
  return state.dayNotes[date] ?? state.settings.weeklyDefaults?.[weekdayForDate(date)]?.note ?? "";
}
export function allDinersSelected(state: AppState, date: string, slots: ("lunch" | "dinner")[]) {
  const diners = state.settings.diners ?? defaultDiners(state.settings.defaultPeople);
  return diners.length > 0 && slots.every(slot => diners.every(diner => dinerIsSelected(attendanceForSlot(state, date, slot), diner.id)));
}
export function toggleAllDiners(state: AppState, date: string, slots: ("lunch" | "dinner")[] = ["lunch", "dinner"]) {
  const clear = allDinersSelected(state, date, slots);
  const ids = (state.settings.diners ?? defaultDiners(state.settings.defaultPeople)).map(diner => diner.id);
  return slots.reduce((next, slot) => setAttendance(next, date, {
    ...attendanceFromIds(next, clear ? [] : ids), dinnerStatus: attendanceForSlot(next, date, slot).dinnerStatus,
    guests: clear ? 0 : attendanceForSlot(next, date, slot).guests
  }, slot), state);
}
export function recipeAllowedForState(state: AppState, recipe: Recipe, date: string) {
  return recipeAllowedForDinner(recipe, date, { [date]: attendanceForSlot(state, date, "dinner") }, { [date]: dayNoteForDate(state, date) });
}
// Resolve weekly defaults for display/planning only; never save these as date overrides.
export function planningDefaultsForDates(state: AppState, dates: string[]): AppState {
  return { ...state,
    dinnerAttendance: { ...state.dinnerAttendance, ...Object.fromEntries(dates.map(date => [date, attendanceForSlot(state, date, "dinner")])) },
    lunchAttendance: { ...state.lunchAttendance, ...Object.fromEntries(dates.map(date => [date, attendanceForSlot(state, date, "lunch")])) },
    dayNotes: { ...state.dayNotes, ...Object.fromEntries(dates.map(date => [date, dayNoteForDate(state, date)])) }
  };
}
export function refreshDinerPortions(state: AppState, previous?: AppState): AppState {
  return { ...state, plannedMeals: state.plannedMeals.map(meal => {
    if (meal.portionSource !== "diners" || meal.notes === "Leftovers" || (meal.slot !== "lunch" && meal.slot !== "dinner")) return meal;
    const attendance = attendanceForSlot(state, meal.date, meal.slot);
    if (previous && JSON.stringify(attendance) === JSON.stringify(attendanceForSlot(previous, meal.date, meal.slot))) return meal;
    return scaleMealPortions(meal, dinnerNeedsMeal(attendance) ? attendancePortions(attendance, 0) + (meal.extraPortions ?? 0) : 0);
  }) };
}

export function setAttendance(state: AppState, date: string, attendance: DinnerAttendance, slot: "lunch" | "dinner" = "dinner"): AppState {
  const key = slot === "lunch" ? "lunchAttendance" : "dinnerAttendance";
  return { ...state, [key]: { ...state[key], [date]: { ...attendance, sophiaEating: sophiaSelected(state.settings.diners ?? [], attendance), portions: { ...attendance.portions } } }, plannedMeals: state.plannedMeals.map(meal =>
    meal.date === date && meal.slot === slot && meal.portionSource === "diners" && meal.notes !== "Leftovers"
      ? scaleMealPortions(meal, dinnerNeedsMeal(attendance) ? attendancePortions(attendance, state.settings.defaultPeople) + (meal.extraPortions ?? 0) : 0) : meal) };
}

export function removeMealFromPlan(state: AppState, id: string, excludeRecipe = false): AppState {
  const meal = state.plannedMeals.find(row => row.id === id);
  if (!meal) return state;
  const dinnerAttendance = { ...state.dinnerAttendance };
  if (meal.notes === "Guided dinner status" && dinnerAttendance[meal.date]) {
    dinnerAttendance[meal.date] = { ...dinnerAttendance[meal.date], dinnerStatus: "plan" };
  }
  return { ...state, dinnerAttendance, plannedMeals: state.plannedMeals.filter(row => row.id !== id),
    guidedShop: excludeRecipe && meal.recipeId && state.guidedShop ? { ...state.guidedShop,
      excludedRecipeIds: Array.from(new Set([...state.guidedShop.excludedRecipeIds, meal.recipeId])) } : state.guidedShop };
}

export function copyAttendanceToDates(state: AppState, sourceDate: string, slot: "lunch" | "dinner", targets: string[]): AppState {
  const source = attendanceForSlot(state, sourceDate, slot);
  const allowed = state.guidedShop ? shopDates(state.guidedShop.startDate, state.guidedShop.endDate) : [];
  return [...new Set(targets)].filter(date => allowed.includes(date)).reduce((next, date) => setAttendance(next, date, {
    ...source, confirmed: true, dinnerStatus: attendanceForSlot(next, date, slot).dinnerStatus
  }, slot), state);
}

export function createShop(startDate: string, endDate: string, id = createId("shop")): GuidedShop {
  return { id, startDate, endDate, step: 0, method: "checklist", supplyChecks: {}, basketChecks: {}, excludedRecipeIds: [] };
}

export const isKitchenExtra = (id: string) => /^wall_[a-f0-9]{32}$/.test(id);

// Retain the household's original requests. A manual row carries edits made in Weekwise.
export function reconcileKitchenShopping(state: AppState): AppState {
  const rows = new Map(state.manualShoppingItems.filter(item => isKitchenExtra(item.id)).map(item => [item.id, item]));
  const requests = { ...state.kitchenShoppingRequests };
  let changed = false;
  for (const [id, row] of rows) {
    if (!requests[id]) {
      requests[id] = { name: row.name, displayQuantity: row.displayQuantity };
      changed = true;
    }
  }
  const restored: ShoppingListItem[] = [];
  for (const [id, request] of Object.entries(requests)) {
    if (request.bought || request.removed || rows.has(id)) continue;
    const row = createManualShoppingItemFromLine([request.displayQuantity, request.name].filter(Boolean).join(" "));
    if (row) restored.push({ ...row, id, name: request.name, displayQuantity: request.displayQuantity });
  }
  const current = changed || restored.length ? { ...state, kitchenShoppingRequests: requests,
    manualShoppingItems: restored.length ? [...state.manualShoppingItems, ...restored] : state.manualShoppingItems } : state;
  const shop = current.guidedShop;
  if (shop?.completedAt && !current.completedShopReviews?.[shop.id]?.dashboardItemIds) {
    // Older releases stored the finished basket by date. Snapshot its original membership
    // before showing legacy queued items alongside the rest of the household extras.
    return recordCompletedBasket(current, shop, shop.completedAt);
  }
  return current;
}

export function kitchenShoppingList(state: AppState) {
  const current = reconcileKitchenShopping(state);
  return Object.entries(current.kitchenShoppingRequests ?? {}).flatMap(([id, item]) =>
    item.bought || item.removed ? [] : [{ id, name: item.name, quantity: item.displayQuantity }]);
}

// Both the wall and the shopping screens withdraw the original household request.
export function withdrawKitchenExtra(state: AppState, id: string): AppState {
  const current = reconcileKitchenShopping(state);
  const request = current.kitchenShoppingRequests?.[id];
  if (!isKitchenExtra(id) || !request || request.bought || request.removed) return current;
  return reviseKitchenShoppingItem(current, id, { ...request, removed: true });
}

// A closed basket must keep the label and quantity that were reviewed, even when
// an outstanding household request is edited or withdrawn after that shop.
export function reviseKitchenShoppingItem(state: AppState, id: string, receipt: KitchenShoppingRequest, replacement?: ShoppingListItem): AppState {
  const shop = state.guidedShop;
  let reviews = state.completedShopReviews;
  const archived = shop?.completedAt ? reviews?.[shop.id] : undefined;
  if (archived?.dashboardItemIds?.includes(id) && !archived.dashboardRows) {
    const included = new Set(archived.dashboardItemIds);
    reviews = { ...reviews, [shop!.id]: {
      ...archived, dashboardRows: state.manualShoppingItems.filter(row => included.has(row.id)),
    } };
  }
  const manualShoppingItems = replacement
    ? state.manualShoppingItems.map(row => row.id === id ? replacement : row)
    : state.manualShoppingItems.filter(row => row.id !== id);
  const next = { ...state, manualShoppingItems, completedShopReviews: reviews,
    kitchenShoppingRequests: { ...state.kitchenShoppingRequests, [id]: receipt } };
  if (!shop || shop.completedAt) return next;
  return reconcileShopEdit(next, shop, shopRangeKey(shop), requiredShopItems(state, shop), requiredShopItems(next, shop));
}

function recordCompletedBasket(state: AppState, shop: GuidedShop, completedAt: string): AppState {
  const resolved = resolveShop(requiredShopItems(state, shop), shop);
  const dashboardItemIds = resolved.flatMap(({ required }) => matchParts(required).map(part => part.id).filter(isKitchenExtra));
  const bought = resolved.flatMap(({ buy }) => buy?.checked ? matchParts(buy).map(part => part.id).filter(isKitchenExtra) : []);
  const requests = { ...state.kitchenShoppingRequests };
  for (const id of bought) {
    if (requests[id]) requests[id] = { ...requests[id], bought: true };
  }
  const items = resolved.flatMap(({ buy }) =>
    buy ? [{ id: buy.id, name: buy.name, displayQuantity: buy.displayQuantity, checked: buy.checked }] : []);
  const saved = state.completedShopReviews?.[shop.id];
  const archived = { startDate: shop.startDate, endDate: shop.endDate, completedAt, dashboardItemIds,
    items: saved?.completedAt === completedAt ? saved.items : items };
  return { ...state, guidedShop: { ...shop, completedAt }, kitchenShoppingRequests: requests,
    completedShopReviews: { ...state.completedShopReviews, [shop.id]: archived } };
}

export function completeGuidedShop(state: AppState, expectedShop: string, at = new Date().toISOString()): AppState {
  const current = reconcileKitchenShopping(state), shop = current.guidedShop;
  if (!shop || shop.id !== expectedShop || shop.completedAt || !shopIsFinalized(requiredShopItems(current, shop), shop)) return current;
  return recordCompletedBasket(current, shop, at);
}

export function startNextShop(state: AppState, start: string, end: string): AppState {
  const previous = reconcileKitchenShopping(state);
  const shop = previous.guidedShop;
  if (!shop?.completedAt) return { ...previous, guidedShop: createShop(start, end) };
  // Devices opening the same next shop share one basket and one inclusion record.
  const id = `shop_${shop.completedAt}_${start}_${end}`;
  return { ...previous, guidedShop: createShop(start, end, id) };
}

export function nextShopDates(shop: GuidedShop) {
  const start = addDays(new Date(`${shop.endDate}T12:00:00`), 1);
  return { start: formatDateKey(start), end: formatDateKey(addDays(start, 6)) };
}

// Project the normal next shop without saving or advancing the household on a read.
export function nextKitchenReview(state: AppState): AppState | null {
  const shop = state.guidedShop;
  if (!shop?.completedAt || !kitchenShoppingList(state).length) return null;
  const { start, end } = nextShopDates(shop);
  const next = migrateGuidedState(startNextShop(state, start, end), start, end);
  return { ...next, guidedShop: { ...next.guidedShop!, step: 4 } };
}

function shoppingItemsForMeals(state: AppState, shop: GuidedShop, meals: PlannedMeal[], outstandingExtras = false) {
  const range = shopRangeKey(shop);
  const hidden = Object.fromEntries(Object.entries(state.hiddenShoppingItems).filter(([key]) => key.startsWith(`${range}__`)).map(([key, value]) => [key.slice(range.length + 2), value]));
  const archivedRows = shop.completedAt && !outstandingExtras ? state.completedShopReviews?.[shop.id]?.dashboardRows : undefined;
  const manualRows = archivedRows
    ? [...state.manualShoppingItems.filter(row => !isKitchenExtra(row.id)), ...archivedRows]
    : state.manualShoppingItems;
  return generateShoppingList(state.recipes, meals,
    { ...state.settings, includeStaples: true }, {}, hidden,
    manualRows.filter(item => {
      if (!isKitchenExtra(item.id)) return item.shoppingRangeKey === range;
      const request = state.kitchenShoppingRequests?.[item.id];
      if (outstandingExtras || !shop.completedAt) return !request?.bought && !request?.removed;
      const archivedIds = state.completedShopReviews?.[shop.id]?.dashboardItemIds;
      if (archivedIds) return archivedIds.includes(item.id);
      return item.shoppingRangeKey === range && (!request?.bought || request.shopId === shop.id);
    }).map(item => ({ ...item, checked: false })));
}

export function requiredShopItems(state: AppState, shop: GuidedShop) {
  const dinnersIncluded = state.plannedMeals.filter(meal => meal.date >= shop.startDate && meal.date <= shop.endDate
    && ((meal.slot !== "dinner" && meal.slot !== "lunch") || dinnerNeedsMeal(attendanceForSlot(state, meal.date, meal.slot))));
  const items = shoppingItemsForMeals(state, shop, [...dinnersIncluded, ...snackShoppingMeals(shop)]);
  return projectShoppingMatches(items, state.settings, state.hiddenShoppingItems, shopRangeKey(shop) + "__");
}

// This is a projection, not a second shopping list: only snack contributions and manual extras.
export function addedShopExtras(state: AppState, shop: GuidedShop) {
  return shoppingItemsForMeals(reconcileKitchenShopping(state), shop, snackShoppingMeals(shop), true);
}

export function requirementSignature(item: ShoppingListItem) {
  return JSON.stringify([item.canonicalName || item.name.toLowerCase(), item.quantity ?? null, normalizeUnit(item.unit), item.displayQuantity]);
}

export function correctShoppingIngredients(state: AppState, range: string, sources: ShoppingIngredientSource[], edits: Record<string, ShoppingCorrection>): AppState {
  const shop = state.guidedShop;
  if (!shop || shopRangeKey(shop) !== range) throw new Error("The shop dates changed. Reopen the ingredient to edit it.");
  const before = requiredShopItems(state, shop);
  const currentSources = new Map(before.flatMap(row => (row.ingredientSources ?? []).map(s => [s.key, s] as const)));
  for (const source of sources) {
    if (JSON.stringify(currentSources.get(source.key)) !== JSON.stringify(source)) throw new Error("This ingredient changed. Reopen it to see the latest amount.");
  }
  const next = { ...state, settings: { ...state.settings, shoppingCorrections: { ...state.settings.shoppingCorrections, ...edits } } };
  const after = requiredShopItems(next, shop);
  const visible = new Set(after.flatMap(row => (row.ingredientSources ?? []).map(s => s.key)));
  if (Object.keys(edits).some(key => !visible.has(key))) throw new Error("The matching item is hidden. Restore hidden items before merging.");
  return reconcileShopEdit(next, shop, range, before, after);
}

function matchVersion(row: ShoppingListItem) {
  return JSON.stringify([requirementSignature(row), matchParts(row).map(part => [part.id, requirementSignature(part)]).sort()]);
}

export function changeShoppingMatch(state: AppState, range: string, source: ShoppingListItem, target: ShoppingListItem | string): AppState {
  const shop = state.guidedShop;
  if (!shop || shopRangeKey(shop) !== range) throw new Error("Shop dates changed. Reopen the ingredient.");
  const before = requiredShopItems(state, shop);
  function findCurrent(snapshot: ShoppingListItem) {
    const row = before.find(item => item.id === snapshot.id || matchParts(item).some(p => p.id === snapshot.id));
    const part = row?.id === snapshot.id ? row : row && matchParts(row).find(p => p.id === snapshot.id);
    if (!row || !part || matchVersion(part) !== matchVersion(snapshot)) throw new Error("The list changed. Reopen the ingredient and choose again.");
    return row;
  }
  const from = findCurrent(source), rules = { ...state.settings.shoppingMatches };
  let shoppingMatches = rules;
  if (typeof target === "string") {
    if (!Object.hasOwn(rules, target) || rules[target] !== matchName(from)) throw new Error("This match has already changed.");
    delete shoppingMatches[target];
  } else {
    const to = findCurrent(target);
    if (from.id === to.id) throw new Error("These ingredients are already together.");
    if (!compatibleMatch(from, to, state.settings)) throw new Error("Edit the amounts and units first. These quantities cannot be added safely.");
    shoppingMatches = rememberMatch(rules, matchName(from), matchName(to));
  }
  const next = { ...state, settings: { ...state.settings, shoppingMatches } };
  const after = requiredShopItems(next, shop);
  if (typeof target !== "string" && !after.some(row =>
    [...matchParts(from), ...matchParts(target)].every(part => matchParts(row).some(p => p.id === part.id)))) {
    throw new Error("The combined row is hidden. Restore hidden items before merging.");
  }
  return reconcileShopEdit(next, shop, range, before, after);
}

function reconcileShopEdit(next: AppState, shop: GuidedShop, range: string, before: ShoppingListItem[], after: ShoppingListItem[]) {
  const oldRows = new Map(before.map(row => [row.id, matchVersion(row)]));
  const newRows = new Map(after.map(row => [row.id, matchVersion(row)]));
  const newAmounts = new Map(after.map(row => [row.id, requirementSignature(row)]));
  const supplyChecks = { ...shop.supplyChecks }, basketChecks = { ...shop.basketChecks }, statuses = { ...next.asdaShoppingStatus };
  for (const id of new Set([...oldRows.keys(), ...newRows.keys()])) {
    if (oldRows.get(id) === newRows.get(id)) continue;
    delete basketChecks[id];
    delete statuses[`asda__${range}__${id}`];
    // Keep a changed total's supply check as a review prompt, never as already covered.
    if (!oldRows.has(id) || !newRows.has(id) || supplyChecks[id]?.requirement === newAmounts.get(id)) delete supplyChecks[id];
  }
  return { ...next, asdaShoppingStatus: statuses, guidedShop: { ...shop, supplyChecks, basketChecks } };
}

export function migrateGuidedState(state: AppState, startDate: string, endDate: string): AppState {
  state = reconcileKitchenShopping(state);
  const diners = normalizeDinerColors(state.settings.diners ?? defaultDiners(state.settings.defaultPeople));
  const attendance = { ...state.dinnerAttendance };
  for (const date of shopDates(state.guidedShop?.startDate ?? startDate, state.guidedShop?.endDate ?? endDate)) attendance[date] ??= defaultAttendance(diners);
  if (state.guidedShop) return { ...state, dinnerAttendance: attendance, settings: { ...state.settings, diners } };
  const shop = createShop(startDate, endDate, `${startDate}__${endDate}`);
  shop.method = "asda";
  state = { ...state, guidedShop: shop };
  const items = requiredShopItems(state, shop);
  for (const item of items) {
    const added = state.asdaShoppingStatus[`asda__${shopRangeKey(shop)}__${item.id}`] === "added";
    const checked = state.shoppingChecks[item.id] || state.manualShoppingItems.find(row => row.id === item.id)?.checked;
    if (added) shop.basketChecks[item.id] = requirementSignature(item);
    else if (checked) shop.supplyChecks[item.id] = { status: "enough", requirement: requirementSignature(item) };
  }
  return { ...state, guidedShop: shop, dinnerAttendance: attendance, settings: { ...state.settings, diners } };
}

export function changeShopDates(state: AppState, startDate: string, endDate: string): AppState {
  if (!state.guidedShop || !shopDates(startDate, endDate).length) return state;
  const previous = shopRangeKey(state.guidedShop), next = `${startDate}__${endDate}`;
  const statuses = { ...state.asdaShoppingStatus }, hidden = { ...state.hiddenShoppingItems };
  for (const [key, value] of Object.entries(statuses)) if (key.startsWith(`asda__${previous}__`)) statuses[key.replace(`asda__${previous}__`, `asda__${next}__`)] = value;
  for (const [key, value] of Object.entries(hidden)) if (key.startsWith(`${previous}__`)) hidden[key.replace(`${previous}__`, `${next}__`)] = value;
  return migrateGuidedState({ ...state, guidedShop: { ...state.guidedShop, startDate, endDate }, asdaShoppingStatus: statuses, hiddenShoppingItems: hidden,
    manualShoppingItems: state.manualShoppingItems.map(item => !isKitchenExtra(item.id) && item.shoppingRangeKey === previous ? { ...item, shoppingRangeKey: next } : item) }, startDate, endDate);
}

export type SupplyResult = { required: ShoppingListItem; buy: ShoppingListItem | null; check?: SupplyCheck; reviewReason?: string };
// Recipe parts of a matched row are already in its base unit; manual parts may not be.
export function supplyRequirement(item: ShoppingListItem): ShoppingListItem | null {
  const parts = matchParts(item).filter(p => !p.manual);
  if (!parts.length) return null;
  if (parts.length === matchParts(item).length) return item;
  const quantity = item.quantity === undefined ? undefined : parts.reduce((sum, p) => sum + (p.quantity ?? 0), 0);
  return { ...item, matchedParts: parts, quantity, displayQuantity: displayQuantity(quantity, item.unit),
    sourceMeals: [...new Set(parts.flatMap(p => p.sourceMeals))] };
}

export function resolveSupply(item: ShoppingListItem, shop: GuidedShop): SupplyResult {
  const signature = requirementSignature(item), required = supplyRequirement(item);
  const check = required ? shop.supplyChecks[item.id] : undefined;
  const result: SupplyResult = { required: item, check, buy: { ...item, checked: shop.basketChecks[item.id] === signature } };
  if (check && required && check.requirement !== requirementSignature(required)) return { ...result, reviewReason: "Required amount changed. Check supplies again." };
  if (!check || check.status === "need") return result;
  if (check.status === "enough") {
    if (!required || required === item) return { ...result, buy: null };
    const quantity = item.quantity === undefined ? undefined : Math.max(0, item.quantity - (required.quantity ?? 0));
    return { ...result, buy: { ...result.buy!, quantity, displayQuantity: displayQuantity(quantity, item.unit),
      matchedParts: matchParts(item).filter(p => p.manual), sourceMeals: [], sourceRecipeIds: [], ingredientSources: [] } };
  }
  return { ...result, reviewReason: "Previously marked as Have some. Choose Already got or Need to buy." };
}
export function resolveShop(items: ShoppingListItem[], shop: GuidedShop) { return items.map(item => resolveSupply(item, shop)); }
export function shopSignature(items: ShoppingListItem[], shop: GuidedShop) {
  return JSON.stringify([shop.startDate, shop.endDate, resolveShop(items, shop).map(row => [row.required.id, requirementSignature(row.required), row.buy?.displayQuantity ?? null, row.reviewReason ?? ""]).sort((a, b) => String(a[0]).localeCompare(String(b[0])))]);
}
export function shopIsFinalized(items: ShoppingListItem[], shop: GuidedShop) { return shop.finalizedSignature === shopSignature(items, shop); }

export function setBasketItem(state: AppState, id: string, checked: boolean, expectedRequirement?: string): AppState {
  const shop = state.guidedShop;
  if (!shop) return state;
  const item = requiredShopItems(state, shop).find(row => row.id === id);
  if (!item) return state;
  const signature = requirementSignature(item);
  if (expectedRequirement !== undefined && expectedRequirement !== signature) return state;
  const key = `asda__${shopRangeKey(shop)}__${id}`;
  const asdaShoppingStatus = { ...state.asdaShoppingStatus };
  if (checked) asdaShoppingStatus[key] = "added";
  else if (asdaShoppingStatus[key] === "added") delete asdaShoppingStatus[key];
  return { ...state, asdaShoppingStatus, guidedShop: {
    ...shop, basketChecks: { ...shop.basketChecks, [id]: checked ? signature : "" },
  } };
}

// Review and tracking use the same resolved buy list, including manual parts of matched rows.
export function finalizeGuidedList(state: AppState, profileKey: string, at = new Date().toISOString()): AppState {
  const current = reconcileKitchenShopping(state);
  const shop = current.guidedShop;
  if (!shop) return current;
  const items = requiredShopItems(current, shop);
  const resolved = resolveShop(items, shop);
  const signature = shopSignature(items, shop);
  if (resolved.some(row => row.reviewReason) || shop.finalizedSignature === signature) return current;
  const buyList = resolved.flatMap(row => row.buy ? [row.buy] : []);
  return {
    ...current,
    guidedShop: { ...shop, finalizedAt: shop.finalizedAt ?? at, finalizedSignature: signature, completedAt: undefined },
    settings: recordCompletedShoppingList(current.settings, profileKey, shop.id, buyList, at),
  };
}

export function changeDiners(state: AppState, diners: HouseholdDiner[]): AppState {
  diners = normalizeDinerColors(diners);
  let next: AppState = { ...state, settings: { ...state.settings, diners } };
  const attendanceFields = (rows: HouseholdDiner[]) => rows.map(({ id, name, portions, usual }) => [id, name, portions, usual]);
  if (JSON.stringify(attendanceFields(diners)) === JSON.stringify(attendanceFields(state.settings.diners ?? []))) return next;
  for (const slot of ["lunch", "dinner"] as const) for (const [date, attendance] of Object.entries((slot === "lunch" ? state.lunchAttendance : state.dinnerAttendance) ?? {})) {
    const portions = Object.fromEntries(Object.entries(attendance.portions).filter(([id]) => diners.some(diner => diner.id === id)));
    const updated = attendance.confirmed ? { ...attendance, portions } : { ...defaultAttendance(diners), dinnerStatus: attendance.dinnerStatus };
    next = setAttendance(next, date, updated, slot);
  }
  return refreshDinerPortions(next);
}
