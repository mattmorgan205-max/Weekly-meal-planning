import assert from "node:assert/strict";
import test from "node:test";
import { commonExtraUsageForProfile, seedState, type AppState } from "../lib/domain";
import {
  withdrawKitchenExtra,
  addedShopExtras,
  isKitchenExtra,
  reconcileKitchenShopping,
  completeGuidedShop,
  changeShopDates,
  createShop,
  finalizeGuidedList,
  nextKitchenReview,
  setBasketItem,
  resolveShop,
  migrateGuidedState,
  requiredShopItems,
  requirementSignature,
  startNextShop,
} from "../lib/guided-shop";
import { applyKitchenAction, kitchenView, parseKitchenAction } from "../lib/kitchen-dashboard";
import { HouseholdSync, jsonState, type Json } from "../lib/household-sync";
import { serveKitchen, type KitchenStore } from "../lib/kitchen-http";

function household(): AppState {
  const state = seedState();
  state.guidedShop = createShop("2026-12-10", "2026-12-19");
  state.plannedMeals = [
    {
      id: "first",
      date: "2026-12-10",
      slot: "dinner",
      recipeId: "recipe_traybake",
      peopleCount: 3,
      portionSource: "diners",
    },
    { id: "second", date: "2026-12-18", slot: "dinner", manualTitle: "Soup", peopleCount: 2, portionSource: "manual" },
    { id: "side", date: "2026-12-10", slot: "dinner", manualTitle: "Pasta", peopleCount: 1 },
  ];
  state.dinnerAttendance = {
    "2026-12-18": { confirmed: true, portions: { adult: 1 }, guests: 1, sophiaEating: false },
  };
  return state;
}
function finishShopping(state: AppState, at: string): AppState {
  const ready = finalizeGuidedList(state, "shopper", at);
  const result = completeGuidedShop(ready, ready.guidedShop!.id, at);
  assert.equal(result.guidedShop!.completedAt, at);
  return result;
}

test("wall swaps a named dinner across weeks and preserves the second dish on that evening", () => {
  const before = household();
  const week = kitchenView(before, 3, "2026-12-07");
  assert.equal(week.days[3].meals.length, 2);
  assert.ok(week.otherDays.some((d) => d.date === "2026-12-18"));
  const after = applyKitchenAction(before, { type: "swap", first: "first", second: "second" });
  assert.deepEqual(after.plannedMeals.map((m) => [m.id, m.date, m.peopleCount]).sort(), [
    ["first", "2026-12-18", 2],
    ["second", "2026-12-10", 2],
    ["side", "2026-12-10", 1],
  ]);
  const empty = applyKitchenAction(after, { type: "choose", date: "2026-12-12", recipe: "recipe_lentil_ragu" });
  assert.equal(empty.plannedMeals.length, 4);
  assert.throws(
    () => applyKitchenAction(empty, { type: "choose", date: "2026-12-12", recipe: "recipe_traybake" }),
    /already/,
  );
  assert.equal(before.plannedMeals[0].date, "2026-12-10");
});
test("household extras are undated and late additions immediately appear in Ingredients and extras", () => {
  let state = household();
  const extra = { type: "extra", line: "2 cartons of oat milk", requestId: "a".repeat(32) } as const;
  state.guidedShop!.finalizedAt = "2026-12-10T11:00:00Z";
  state = applyKitchenAction(state, extra);
  assert.equal(addedShopExtras(state, state.guidedShop!).length, 1);
  assert.equal(applyKitchenAction(state, extra), state);
  const bought = state.manualShoppingItems[0];
  state.guidedShop!.basketChecks[bought.id] = requirementSignature(bought);
  state = finishShopping(state, "2026-12-10T13:00:00Z");
  const queued = { ...extra, line: "Dish soap", requestId: "b".repeat(32) };
  state = applyKitchenAction(state, queued);
  assert.equal(state.manualShoppingItems.at(-1)?.shoppingRangeKey, undefined);
  assert.equal(state.kitchenShoppingRequests?.[state.manualShoppingItems.at(-1)!.id]?.shopId, undefined);
  assert.deepEqual(addedShopExtras(state, state.guidedShop!).map(i => i.name.toLowerCase()), ["dish soap"]);
  let next = startNextShop(state, "2026-12-20", "2026-12-26");
  assert.deepEqual(
    addedShopExtras(next, next.guidedShop!).map((i) => i.name.toLowerCase()),
    ["dish soap"],
  );
  assert.equal(applyKitchenAction(next, queued), next);
  const soap = addedShopExtras(next, next.guidedShop!)[0];
  next.guidedShop!.basketChecks[soap.id] = requirementSignature(soap);
  next = finishShopping(next, "2026-12-26T12:00:00Z");
  next = startNextShop(next, "2026-12-27", "2027-01-02");
  assert.equal(addedShopExtras(next, next.guidedShop!).length, 0);
  const first = household();
  delete first.guidedShop;
  const initial = migrateGuidedState(applyKitchenAction(first, queued), "2026-12-10", "2026-12-16");
  assert.equal(addedShopExtras(initial, initial.guidedShop!).length, 1);
  assert.throws(() => parseKitchenAction({ type: "extra", line: "  ", requestId: "a".repeat(32) }));
});
test("a stale swap is rejected; concurrent extra submissions are added once despite a concurrent shop completion", async () => {
  let state = household(),
    rev = 4;
  let compete = true;
  const store: KitchenStore = {
    read: async () => ({ state, revision: rev }),
    write: async (expected, next) => {
      if (compete) {
        compete = false;
        state = { ...state, guidedShop: { ...state.guidedShop!, completedAt: "2026-12-10T13:00:00Z" } };
        rev++;
        return false;
      }
      if (expected !== rev) return false;
      state = next;
      rev++;
      return true;
    },
  };
  const send = (body: unknown) =>
    serveKitchen(
      new Request("https://sample.invalid/api/kitchen?start=2026-12-07", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
      store,
    );
  assert.equal((await send({ revision: 3, type: "swap", first: "first", second: "second" })).status, 409);
  const command = { type: "extra", line: "Washing up liquid", requestId: "f".repeat(32), revision: 3 };
  assert.equal((await send(command)).status, 200);
  assert.equal((await send(command)).status, 200);
  assert.equal(addedShopExtras(state, state.guidedShop!).filter((i) => !i.shoppingRangeKey && isKitchenExtra(i.id)).length, 1);
  const result = await serveKitchen(new Request("https://sample.invalid/api/kitchen?start=2026-02-30"), store);
  assert.equal(result.status, 400);
});

test("opening another shop preserves a concurrent household extra without assigning dates", async () => {
  const original = finishShopping(household(), "2026-12-19T12:00:00Z");
  let local = jsonState(original);
  let shared = jsonState(original);
  let version = 1;
  const sync = new HouseholdSync({
    read: async () => ({ version, state: shared, applied: false }),
    write: async (expected, value) => {
      assert.equal(expected, version);
      shared = value;
      return { version: ++version, state: value, applied: true };
    },
    getLocal: () => local,
    setLocal: (value) => {
      local = value;
    },
    prepare: (value) => reconcileKitchenShopping(value as AppState) as Json,
    persist: () => {},
    report: () => {},
  });
  await sync.open(local);
  local = jsonState(startNextShop(original, "2026-12-20", "2026-12-26"));
  const wall = applyKitchenAction(original, { type: "extra", line: "Dishwasher salt", requestId: "e".repeat(32) });
  shared = jsonState(wall);
  version++;
  assert.equal(await sync.sync(), true);
  assert.deepEqual(local, shared);
  const saved = shared as AppState;
  const extras = addedShopExtras(saved, saved.guidedShop!);
  assert.deepEqual(
    extras.map((item) => item.name.toLowerCase()),
    ["dishwasher salt"],
  );
  assert.equal(await sync.sync(), true);
  assert.equal(version, 3);
  const reopened = { ...wall, guidedShop: { ...original.guidedShop!, completedAt: undefined } };
  assert.equal(addedShopExtras(reopened, reopened.guidedShop)[0].id, extras[0].id);
  assert.equal(reconcileKitchenShopping(reopened).manualShoppingItems[0].shoppingRangeKey, undefined);
  sync.close();
});

test("only wall requests are returned, with their original text, after edits or a missing storage row without an explicit withdrawal", () => {
  let state = household();
  const request = {type: "extra", line: "2 lemons", requestId: "1".repeat(32)} as const;
  state = applyKitchenAction(state, request);
  const row = state.manualShoppingItems[0];
  const kitchen = (s: AppState) => kitchenView(s, 1, "2026-12-07").extras.map(({id, name, quantity}) => ({id, name, quantity}));
  const original = kitchen(state);
  state.manualShoppingItems = [{...row, name: "Changed in Weekwise"}, {...row, id: "manual_native", name: "Weekwise only"}];
  assert.deepEqual(kitchen(state), original);
  state.manualShoppingItems = state.manualShoppingItems.filter(item => item.id !== row.id);
  assert.deepEqual(kitchen(state), original);
  assert.ok(addedShopExtras(state, state.guidedShop!).some(item => item.id === row.id));
  assert.equal(applyKitchenAction(state, request), state);
  state = startNextShop(state, "2026-12-20", "2026-12-26");
  assert.deepEqual(kitchen(state), original);
  assert.equal(addedShopExtras(state, state.guidedShop!).filter(item => item.id === row.id).length, 1);
});

test("both a current basket tick and shop completion are required; unbought requests follow the next shop", () => {
  let state = household();
  const submit = (s: AppState, line: string, id: string) => applyKitchenAction(s, {type: "extra", line, requestId: id.repeat(32)});
  for (const [line, id] of [["Apples","1"], ["Soap","2"], ["Oats","3"]]) state = submit(state, line, id);
  const [apples, soap, oats] = state.manualShoppingItems;
  const visible = (s: AppState) => kitchenView(s, 5, "2026-12-07").extras.map(i => i.id);
  state.guidedShop!.basketChecks[apples.id] = requirementSignature(apples);
  state.guidedShop!.basketChecks[oats.id] = "obsolete quantity";
  assert.deepEqual(visible(state), [apples.id, soap.id, oats.id]);
  state = finishShopping(state, "2026-12-19T12:00:00Z");
  assert.deepEqual(visible(state), [soap.id, oats.id]);
  state = submit(state, "Shampoo", "4");
  const shampoo = state.manualShoppingItems.at(-1)!;
  assert.deepEqual(addedShopExtras(state, state.guidedShop!).map(i => i.id).sort(), visible(state).sort());
  const next = startNextShop(state, "2026-12-20", "2026-12-26");
  assert.deepEqual(addedShopExtras(next, next.guidedShop!).map(i => i.id).sort(), [soap.id,oats.id,shampoo.id].sort());
  assert.deepEqual(visible(next), [soap.id, oats.id, shampoo.id]);
  assert.deepEqual(submit(next, "Apples", "1"), next);
  const unfinished = {...state, guidedShop: {...state.guidedShop!, completedAt: undefined},
    kitchenShoppingRequests: undefined, manualShoppingItems: [apples, soap]};
  assert.deepEqual(visible(startNextShop(unfinished, "2026-12-20", "2026-12-26")), [apples.id, soap.id]);
});

test("purchasing a matched shopping row fulfils its dashboard contributions", () => {
  let state = applyKitchenAction(household(), {type:"extra", line:"2 lemons", requestId:"c".repeat(32)});
  const row = state.manualShoppingItems[0];
  state.manualShoppingItems.push({...row, id:"manual_limes", name:"Limes", canonicalName:"limes", shoppingRangeKey:"2026-12-10__2026-12-19"});
  state.settings.shoppingMatches = {limes: row.canonicalName!};
  const matched = requiredShopItems(state, state.guidedShop!).find(item => item.matchedParts?.some(part => part.id === row.id))!;
  assert.ok(matched);
  state.guidedShop!.basketChecks[matched.id] = requirementSignature(matched);
  assert.equal(kitchenView(state, 1, "2026-12-07").extras.length, 1);
  state = finishShopping(state, "2026-12-19T12:00:00Z");
  assert.equal(kitchenView(state, 1, "2026-12-07").extras.length, 0);
});

test("review and common-extra tracking use the same dashboard requests, including late and duplicate submissions", () => {
  let state = household();
  const send = (line: string, key: string) => {
    state = applyKitchenAction(state, { type: "extra", line, requestId: key.repeat(32) });
  };
  send("Milk", "a");
  send("Milk", "b");
  const review = () => resolveShop(requiredShopItems(state, state.guidedShop!), state.guidedShop!).flatMap(row => row.buy ?? []);
  assert.equal(review().filter(row => row.manual && row.name.toLowerCase() === "milk").length, 2);
  assert.equal(commonExtraUsageForProfile(state.settings, "shopper", "Milk"), undefined);
  state = finalizeGuidedList(state, "shopper");
  assert.equal(commonExtraUsageForProfile(state.settings, "shopper", "Milk")?.count, 1);
  send("Soda water", "c");
  assert.ok(review().some(row => row.id === "wall_" + "c".repeat(32)));
  state = finalizeGuidedList(state, "shopper");
  assert.equal(commonExtraUsageForProfile(state.settings, "shopper", "Soda water")?.count, 1);
  assert.equal(commonExtraUsageForProfile(state.settings, "shopper", "Milk")?.count, 1);
  assert.equal(finalizeGuidedList(state, "shopper"), state);
  assert.equal(commonExtraUsageForProfile(state.settings, "another-shopper", "Milk"), undefined);
});

test("upcoming review includes outstanding extras automatically without changing the finished basket or its counts", () => {
  const submit = (s: AppState, line: string, key: string) => applyKitchenAction(s, {type: "extra", line, requestId: key.repeat(32)});
  const date = "2026-12-19T13:00:00Z";
  let original = submit(household(), "Apples", "1");
  original = finalizeGuidedList(original, "shopper", date);
  original = setBasketItem(original, "wall_" + "1".repeat(32), true);
  original = finishShopping(original, date);
  assert.equal(nextKitchenReview(original), null);
  original = submit(original, "Oats", "2");
  original = submit(original, "Rice", "3");
  const before = structuredClone(original);
  const draft = nextKitchenReview(original)!;
  assert.deepEqual(original, before);
  assert.equal(draft.guidedShop!.id, nextKitchenReview(original)!.guidedShop!.id);
  assert.equal(draft.guidedShop!.step, 4);
  assert.equal(draft.guidedShop!.startDate, "2026-12-20");
  assert.equal(draft.guidedShop!.endDate, "2026-12-26");
  const stored = draft.completedShopReviews![original.guidedShop!.id];
  assert.ok(stored.items.some(i => i.id === "wall_" + "1".repeat(32) && i.checked));
  assert.ok(!stored.items.some(i => /oats|rice/i.test(i.name) && isKitchenExtra(i.id)));
  const rows = resolveShop(requiredShopItems(draft, draft.guidedShop!), draft.guidedShop!).flatMap(row => row.buy ?? []);
  assert.deepEqual(rows.filter(i => isKitchenExtra(i.id)).map(i => i.name.toLowerCase()).sort(), ["oats", "rice"]);
  assert.equal(commonExtraUsageForProfile(draft.settings, "shopper", "Oats"), undefined);
  assert.equal(setBasketItem(draft, "wall_" + "2".repeat(32), true, "stale quantity"), draft);
  const id = "wall_" + "2".repeat(32);
  const after = finalizeGuidedList(setBasketItem(draft, id, true), "shopper");
  assert.equal(nextKitchenReview(after), null);
  assert.ok(after.guidedShop!.basketChecks[id]);
  assert.equal(commonExtraUsageForProfile(after.settings, "shopper", "Oats")?.count, 1);
  assert.equal(commonExtraUsageForProfile(after.settings, "shopper", "Rice")?.count, 1);
  assert.equal(commonExtraUsageForProfile(after.settings, "shopper", "Apples")?.count, 1);
  assert.deepEqual(after.settings.commonExtraProfiles?.shopper.completedShops?.[original.guidedShop!.id],
    original.settings.commonExtraProfiles?.shopper.completedShops?.[original.guidedShop!.id]);
  assert.deepEqual(after.completedShopReviews![original.guidedShop!.id], stored);
  assert.deepEqual(finalizeGuidedList(after, "shopper"), after);
});

test("older dated, queued and receipt-only dashboard extras stay visible across date changes", () => {
  const range = "2026-12-10__2026-12-19";
  let state = household();
  for (const [key, line] of [["a", "Bread"], ["b", "Milk"], ["c", "Rice"], ["d", "Soap"]]) {
    state = applyKitchenAction(state, { type: "extra", line, requestId: key.repeat(32) });
  }
  const [bread, milk, rice, soap] = state.manualShoppingItems;
  state.manualShoppingItems = [
    { ...bread, shoppingRangeKey: range }, { ...milk, shoppingRangeKey: range },
    { ...rice, shoppingRangeKey: "next-kitchen-shop", kitchenAfterShopId: state.guidedShop!.id },
    { ...soap, id: "manual_weekwise", name: "Teabags", shoppingRangeKey: range }
  ];
  state.guidedShop!.basketChecks[bread.id] = requirementSignature(bread);
  state.guidedShop!.completedAt = "2026-12-19T14:00:00Z";
  const migrated = migrateGuidedState(state, "2026-12-10", "2026-12-19");
  const shop = migrated.guidedShop!;
  assert.deepEqual(migrated.completedShopReviews![shop.id].dashboardItemIds?.slice().sort(), [bread.id, milk.id].sort());
  const remaining = [milk.id, rice.id, soap.id].sort();
  assert.deepEqual(kitchenView(migrated, 1, "2026-12-07").extras.map(i => i.id).sort(), remaining);
  assert.deepEqual(addedShopExtras(migrated, shop).map(i => i.id).sort(), [...remaining, "manual_weekwise"].sort());
  const next = startNextShop(migrated, "2026-12-20", "2026-12-26");
  const changed = changeShopDates(next, "2026-12-21", "2026-12-27");
  for (const s of [next, changed]) {
    assert.deepEqual(addedShopExtras(s, s.guidedShop!).map(i => i.id).sort(), remaining);
    assert.deepEqual(s.completedShopReviews, migrated.completedShopReviews);
  }
});

test("edits keep a dashboard item's identity and clear old basket ticks; deletion survives retries and shop changes", () => {
  let state = household();
  const add = { type: "extra", line: "2 lemons", requestId: "1".repeat(32) } as const;
  state = applyKitchenAction(state, add);
  const view = (s: AppState) => kitchenView(s, 1, "2026-12-07").extras;
  const first = view(state)[0];
  state = setBasketItem(state, first.id, true);
  const edit = { type: "editExtra", id: first.id, version: first.version, line: "3 limes", requestId: "2".repeat(32) } as const;
  assert.deepEqual(parseKitchenAction(edit), edit);
  state = applyKitchenAction(state, edit);
  assert.equal(applyKitchenAction(state, edit), state);
  const changed = view(state)[0];
  assert.equal(changed.id, first.id);
  assert.equal(changed.name.toLowerCase(), "limes");
  assert.equal(changed.quantity, "3 item");
  assert.notEqual(changed.version, first.version);
  assert.equal(state.guidedShop!.basketChecks[first.id], undefined);
  assert.deepEqual(addedShopExtras(state, state.guidedShop!).map(i => i.id), [first.id]);
  assert.equal(requiredShopItems(state, state.guidedShop!).find(i => i.id === first.id)?.quantity, 3);
  const remove = { type: "deleteExtra", id: first.id, version: changed.version } as const;
  assert.deepEqual(parseKitchenAction(remove), remove);
  assert.throws(() => applyKitchenAction(state, { ...remove, version: first.version }), /changed/);
  assert.throws(() => parseKitchenAction({ ...remove, id: "manual_weekwise" }));
  assert.throws(() => parseKitchenAction({ ...edit, line: " " }));
  assert.throws(() => parseKitchenAction({ ...edit, version: undefined }));
  const oldRow = state.manualShoppingItems[0];
  state = applyKitchenAction(state, remove);
  assert.equal(applyKitchenAction(state, remove), state);
  assert.equal(applyKitchenAction(state, add), state);
  assert.throws(() => applyKitchenAction(state, edit), /no longer/);
  const reopened = startNextShop({ ...state, manualShoppingItems: [oldRow] }, "2026-12-20", "2026-12-26");
  assert.deepEqual(view(reopened), []);
  assert.ok(!addedShopExtras(reopened, reopened.guidedShop!).some(i => i.id === first.id));
  assert.ok(!requiredShopItems(reopened, reopened.guidedShop!).some(i => i.id === first.id));
});

test("withdrawals and edits between shops preserve the previous reviewed basket and purchased requests", () => {
  let state = household();
  for (const [key, line] of [["1","Oats"],["2","Bread"],["3","Tea"]]) {
    state = applyKitchenAction(state, {type:"extra", line, requestId:key.repeat(32)});
  }
  const read = (s: AppState) => kitchenView(s, 1, "2026-12-07").extras;
  const [oats, bread, tea] = read(state);
  state = finishShopping(setBasketItem(state, tea.id, true), "2026-12-19T14:00:00Z");
  const original = resolveShop(requiredShopItems(state, state.guidedShop!), state.guidedShop!);
  const history = state.completedShopReviews![state.guidedShop!.id].items;
  state = applyKitchenAction(state, {type:"editExtra", id:oats.id, version:oats.version, line:"Porridge", requestId:"e".repeat(32)});
  state = applyKitchenAction(state, {type:"deleteExtra", id:bread.id, version:bread.version});
  assert.deepEqual(read(state).map(i => i.name.toLowerCase()), ["porridge"]);
  assert.deepEqual(state.completedShopReviews![state.guidedShop!.id].items, history);
  assert.deepEqual(resolveShop(requiredShopItems(state, state.guidedShop!), state.guidedShop!), original);
  assert.deepEqual(addedShopExtras(state, state.guidedShop!).map(i => i.name.toLowerCase()), ["porridge"]);
  assert.throws(() => applyKitchenAction(state, {type:"deleteExtra", id:tea.id, version:tea.version}), /no longer/);
});

test("the API retries unrelated household writes and rejects a concurrent change to the same ingredient", async () => {
  let state = applyKitchenAction(household(), { type: "extra", line: "Salt", requestId: "1".repeat(32) });
  const original = kitchenView(state, 1, "2026-12-07").extras[0];
  let revision = 1;
  let race = true;
  const store: KitchenStore = {
    read: async () => ({state, revision}),
    write: async (expected, next) => {
      if (race) {
        race = false;
        state = applyKitchenAction(state, {type: "extra", line: "Soap", requestId: "2".repeat(32)});
        revision++;
        return false;
      }
      assert.equal(expected, revision);
      state = next;
      revision++;
      return true;
    },
  };
  const send = (body: unknown) => serveKitchen(new Request("https://sample.invalid/api/kitchen?start=2026-12-07", {
    method: "POST", headers: {"content-type":"application/json"}, body: JSON.stringify(body),
  }), store);
  const edit = {type:"editExtra", id:original.id, version:original.version, line:"Pepper", requestId:"3".repeat(32), revision:1};
  assert.equal((await send(edit)).status, 200);
  assert.equal((await send(edit)).status, 200);
  assert.equal((await send({type:"deleteExtra", id:original.id, version:original.version, revision:1})).status, 409);
  const visible = kitchenView(state, revision, "2026-12-07").extras;
  assert.deepEqual(visible.map(i => i.name.toLowerCase()), ["pepper","soap"]);
  state = {...state, manualShoppingItems: state.manualShoppingItems.map(row => row.id === original.id ? {...row, name:"White pepper"} : row)};
  assert.equal((await send({...edit, version:visible[0].version, requestId:"4".repeat(32)})).status, 409);
});

test("a planned dinner card uses Weekwise portions, selected sides and the saved method without modifying the household", async () => {
  const state = household();
  const recipe = state.recipes.find(r => r.id === "recipe_traybake")!;
  recipe.ingredients.push({id:"opt", name:"peas", category:"Produce", role:"optional"});
  recipe.instructions = [" Toss on a tray. ", "Add cooking instructions.", "Roast until done."];
  recipe.photoDataUrl = "private photo";
  state.plannedMeals[0].extraSideIngredients = [{id:"side", quantity:50, unit:"g", name:"salad", category:"Produce"}];
  const start = "2026-12-07";
  const store: KitchenStore = { read: async () => ({state, revision:4}), write: async () => assert.fail("A recipe read cannot write") };
  const read = (fields = {}) => serveKitchen(new Request("https://sample.invalid/api/kitchen?start="+start, {
    method:"POST", headers:{"content-type":"application/json"},
    body: JSON.stringify({type:"recipeCard", date:"2026-12-10", mealId:"first", recipeId:recipe.id, ...fields}),
  }), store);
  const week = kitchenView(state, 4, start);
  assert.equal(week.days[3].meals[0].recipeId, recipe.id);
  assert.equal(week.days[3].meals[1].recipeId, null);
  const response = await read();
  assert.equal(response.status, 200);
  const card = await response.json();
  assert.equal(card.plannedPortions, 3);
  assert.equal(card.baseServings, 4);
  assert.equal(card.minutes, 60);
  assert.ok(card.ingredients.includes("6 chicken thighs"));
  assert.ok(card.ingredients.includes("50 g salad"));
  assert.ok(!card.ingredients.includes("peas"));
  assert.deepEqual(card.steps, ["Toss on a tray.", "Roast until done."]);
  assert.equal(card.photoDataUrl, undefined);
  assert.equal(card.sessionKey, (await (await read()).json()).sessionKey);
  for (const fields of [{mealId:"side"}, {recipeId:"recipe_lentil_ragu"}, {date:"2026-12-11"}, {date:"2026-12-18"}]) {
    assert.equal((await read(fields)).status, 409);
  }
  assert.equal((await read({mealId:12})).status, 400);
  state.plannedMeals[0].peopleCount = 0;
  state.plannedMeals[0].notes = "Leftovers";
  recipe.instructions = ["Review the photo for instructions."];
  const original = await (await read()).json();
  assert.equal(original.plannedPortions, null);
  assert.ok(original.ingredients.includes("8 chicken thighs"));
  assert.deepEqual(original.steps, []);
  assert.notEqual(original.sessionKey, card.sessionKey);
});

test("deleting a household extra from Weekwise withdraws just that request and it stays gone on retry", () => {
  let state = household();
  const add = (id: string) => ({type: "extra", line: "2 pears", requestId: id.repeat(32)} as const);
  state = applyKitchenAction(applyKitchenAction(state, add("1")), add("2"));
  const [first, second] = kitchenView(state, 1, "2026-12-07").extras;
  state = withdrawKitchenExtra(state, first.id);
  state = applyKitchenAction(state, add("1"));
  assert.deepEqual(kitchenView(state, 2, "2026-12-07").extras.map(row => row.id), [second.id]);
  assert.equal(addedShopExtras(state, state.guidedShop!).some(row => row.id === first.id), false);
  assert.equal(withdrawKitchenExtra(state, first.id), state);
});

test("the paired feed serves pictures for planned dinners only and scopes private paths to the household", async () => {
  const state = household();
  const recipe = state.recipes.find(r => r.id === "recipe_traybake")!;
  state.recipes.find(r => r.id === "recipe_lentil_ragu")!.mealImagePath = "this-house/unplanned.jpg";
  recipe.mealImageUrl = "/recipe-images/dish.jpg";
  const signed: string[][] = [];
  const store: KitchenStore = { read: async () => ({state, revision:1}), write: async () => false,
    photoStorage: {household:"this-house", sign:async (paths) => {
      signed.push(paths);
      return new Map(paths.map(p => [p,"https://storage.example/signed/dish"]));
    }} };
  const read = async () => (await serveKitchen(new Request("https://week.example/api/kitchen?start=2026-12-07"),store)).json();
  for (const path of ["other-house/private.jpg", "this-house/../other.jpg", "this-house/%2e%2e%2fother.jpg"]) {
    recipe.mealImagePath = path;
    const view = await read();
    assert.equal(view.days[3].meals[0].imageUrl, "https://week.example/recipe-images/dish.jpg");
    assert.equal(view.days[3].meals[1].imageUrl, undefined);
    assert.equal(JSON.stringify(view).includes(path),false);
  }
  assert.deepEqual(signed,[]);
  recipe.mealImagePath = "this-house/private.jpg";
  assert.equal((await read()).days[3].meals[0].imageUrl,"https://storage.example/signed/dish");
  await read();
  assert.deepEqual(signed,[["this-house/private.jpg"]]);
  recipe.mealImagePath = undefined;
  recipe.mealImageUrl = undefined;
  recipe.photoDataUrl = "private recipe scan";
  assert.equal((await read()).days[3].meals[0].imageUrl,undefined);
});
