import { type AppState } from "./domain";
import { applyKitchenAction, KitchenItemConflict, kitchenRecipeCard, kitchenView, parseKitchenAction } from "./kitchen-dashboard";

export type KitchenRecord = { state: AppState; revision: number };
export type KitchenStore = {
  read(): Promise<KitchenRecord>;
  write(previous: number, next: AppState): Promise<boolean>;
};
export const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function serveKitchen(request: Request, store: KitchenStore) {
  const start = new URL(request.url).searchParams.get("start") ?? "";
  const date = new Date(start + "T12:00:00Z");
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(start) ||
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== start
  )
    return reply({ error: "Choose a valid week." }, 400);
  let record = await store.read();
  if (request.method === "GET") return reply(kitchenView(record.state, record.revision, start));
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return reply({ error: "Expected JSON." }, 415);
  const raw = await request.text();
  if (raw.length > 1800) return reply({ error: "Request too large." }, 413);
  let action, revision;
  try {
    const body = JSON.parse(raw);
    if (body?.type === "recipeCard") {
      const { date, mealId, recipeId } = body;
      if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
          typeof mealId !== "string" || !mealId || typeof recipeId !== "string" || !recipeId)
        return reply({ error: "Choose a planned dinner." }, 400);
      const card = kitchenRecipeCard(record.state, start, date, mealId, recipeId);
      return card ? reply(card) : reply({ error: "This dinner has changed. Reopen it from the dashboard." }, 409);
    }
    action = parseKitchenAction(body);
    revision = body.revision;
    if (!Number.isSafeInteger(revision) || revision < 0) throw new Error();
  } catch {
    return reply({ error: "Check the requested change." }, 400);
  }
  for (let attempt = 0; attempt < 3; attempt++) {
    if ((action.type === "choose" || action.type === "swap") && revision !== record.revision)
      return reply({ error: "The plan changed. Review the latest dinners and try again." }, 409);
    let next;
    try {
      next = applyKitchenAction(record.state, action);
    } catch (error) {
      return reply({ error: error instanceof Error ? error.message : "Change unavailable." }, error instanceof KitchenItemConflict ? 409 : 422);
    }
    if (next === record.state) return reply(kitchenView(record.state, record.revision, start));
    if (await store.write(record.revision, next)) return reply(kitchenView(next, record.revision + 1, start));
    record = await store.read();
  }
  return reply({ error: "The household is updating. Try again." }, 409);
}
