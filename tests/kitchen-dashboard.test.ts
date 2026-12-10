import assert from "node:assert/strict";
import test from "node:test";
import { seedState, type AppState } from "../lib/domain";
import {
  addedShopExtras,
  assignPendingKitchenExtras,
  createShop,
  migrateGuidedState,
  pendingKitchenRange,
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
test("an extra follows the active shop through finalisation; late extras enter the next shop once", () => {
  let state = household();
  const extra = { type: "extra", line: "2 cartons of oat milk", requestId: "a".repeat(32) } as const;
  state.guidedShop!.finalizedAt = "2026-12-10T11:00:00Z";
  state = applyKitchenAction(state, extra);
  assert.equal(addedShopExtras(state, state.guidedShop!).length, 1);
  assert.equal(applyKitchenAction(state, extra), state);
  const bought = state.manualShoppingItems[0];
  state.guidedShop!.basketChecks[bought.id] = requirementSignature(bought);
  state.guidedShop!.completedAt = "2026-12-10T13:00:00Z";
  const queued = { ...extra, line: "Dish soap", requestId: "b".repeat(32) };
  state = applyKitchenAction(state, queued);
  assert.equal(state.manualShoppingItems.at(-1)?.shoppingRangeKey, pendingKitchenRange);
  let next = startNextShop(state, "2026-12-20", "2026-12-26");
  assert.deepEqual(
    addedShopExtras(next, next.guidedShop!).map((i) => i.name.toLowerCase()),
    ["dish soap"],
  );
  assert.equal(applyKitchenAction(next, queued), next);
  const soap = addedShopExtras(next, next.guidedShop!)[0];
  next.guidedShop!.basketChecks[soap.id] = requirementSignature(soap);
  next.guidedShop!.completedAt = "2026-12-26T12:00:00Z";
  next = startNextShop(next, "2026-12-27", "2027-01-02");
  assert.equal(addedShopExtras(next, next.guidedShop!).length, 0);
  const first = household();
  delete first.guidedShop;
  const initial = migrateGuidedState(applyKitchenAction(first, queued), "2026-12-10", "2026-12-16");
  assert.equal(addedShopExtras(initial, initial.guidedShop!).length, 1);
  assert.throws(() => parseKitchenAction({ type: "extra", line: "  ", requestId: "a".repeat(32) }));
});
test("a stale swap is rejected; concurrent extra submissions are added once to the latest shop", async () => {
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
  assert.equal(state.manualShoppingItems.filter((i) => i.shoppingRangeKey === pendingKitchenRange).length, 1);
  const result = await serveKitchen(new Request("https://sample.invalid/api/kitchen?start=2026-02-30"), store);
  assert.equal(result.status, 400);
});

test("a device opening the next shop claims an extra queued concurrently by the wall", async () => {
  const original = household();
  original.guidedShop!.completedAt = "2026-12-19T12:00:00Z";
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
    prepare: (value) => assignPendingKitchenExtras(value as AppState) as Json,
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
  assert.equal(assignPendingKitchenExtras(reopened).manualShoppingItems[0].shoppingRangeKey, pendingKitchenRange);
  sync.close();
});

test("only wall requests are returned, with their original text, even after Weekwise edits or removes a row", () => {
  let state = household();
  const request = {type: "extra", line: "2 lemons", requestId: "1".repeat(32)} as const;
  state = applyKitchenAction(state, request);
  const row = state.manualShoppingItems[0];
  const kitchen = (s: AppState) => kitchenView(s, 1, "2026-12-07").extras;
  const original = kitchen(state);
  state.manualShoppingItems = [{...row, name: "Changed in Weekwise"}, {...row, id: "manual_native", name: "Weekwise only"}];
  assert.deepEqual(kitchen(state), original);
  state.manualShoppingItems = state.manualShoppingItems.filter(item => item.id !== row.id);
  assert.equal(kitchen(state)[0].pending, true);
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
  state.guidedShop!.completedAt = "2026-12-19T12:00:00Z";
  assert.deepEqual(visible(state), [soap.id, oats.id]);
  state = submit(state, "Shampoo", "4");
  const shampoo = state.manualShoppingItems.at(-1)!;
  assert.ok(kitchenView(state, 5, "2026-12-07").extras.every(i => i.pending));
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
  state.manualShoppingItems.push({...row, id:"manual_limes", name:"Limes", canonicalName:"limes"});
  state.settings.shoppingMatches = {limes: row.canonicalName!};
  const matched = requiredShopItems(state, state.guidedShop!).find(item => item.matchedParts?.some(part => part.id === row.id))!;
  assert.ok(matched);
  state.guidedShop!.basketChecks[matched.id] = requirementSignature(matched);
  assert.equal(kitchenView(state, 1, "2026-12-07").extras.length, 1);
  state.guidedShop!.completedAt = "2026-12-19T12:00:00Z";
  assert.equal(kitchenView(state, 1, "2026-12-07").extras.length, 0);
});
