import assert from "node:assert/strict";
import test from "node:test";
import { seedState, type AppState } from "../lib/domain";
import {
  addedShopExtras,
  assignPendingKitchenExtras,
  createShop,
  migrateGuidedState,
  pendingKitchenRange,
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
