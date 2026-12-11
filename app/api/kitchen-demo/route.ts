import { addDays, formatDateKey, seedState, startOfWeek, type AppState, type PlannedMeal } from "@/lib/domain";
import { greenRoastingTinRecipes } from "@/lib/green-roasting-tin-recipes";
import { createShop, defaultAttendance } from "@/lib/guided-shop";
import { serveKitchen, reply, type KitchenRecord } from "@/lib/kitchen-http";
export const dynamic = "force-dynamic";

// This fixture is available only on the explicitly started development server.
// The real household API uses an entirely separate store and authorization.
const demoOrigin = "http://127.0.0.1:3018";
const fixture = globalThis as typeof globalThis & { kitchenDemo?: KitchenRecord };
function seed(): KitchenRecord {
  const state = seedState(),
    monday = startOfWeek(new Date());
  const date = (n: number) => formatDateKey(addDays(monday, n));
  state.guidedShop = createShop(date(0), date(6));
  state.settings.householdName = "Kitchen test household";
  state.plannedMeals = state.plannedMeals.filter((m) => m.slot !== "dinner");
  function dinner(id: string, day: number, fields: Partial<PlannedMeal>) {
    state.plannedMeals.push({
      id,
      date: date(day),
      slot: "dinner",
      peopleCount: 4,
      portionSource: "diners",
      ...fields,
    });
  }
  dinner("sample-ragu", 0, { recipeId: "recipe_lentil_ragu" });
  dinner("sample-leftovers", 1, { recipeId: "recipe_lentil_ragu", peopleCount: 0, notes: "Leftovers" });
  dinner("sample-traybake", 3, { recipeId: "recipe_traybake" });
  dinner("sample-pasta", 3, { manualTitle: "Vegetable pasta" });
  const pictured = greenRoastingTinRecipes.find(recipe => recipe.mealTypes.includes("dinner") && recipe.mealImageUrl)!;
  state.recipes.push(pictured);
  dinner("sample-pictured", 6, { recipeId: pictured.id });
  dinner("sample-curry", 5, { manualTitle: "Chickpea curry" });
  state.dinnerAttendance = { [date(4)]: { ...defaultAttendance(state.settings.diners ?? []), dinnerStatus: "out" } };
  return { state, revision: 1 };
}
async function handle(request: Request) {
  const origin = request.headers.get("origin");
  if (
    process.env.NODE_ENV !== "development" ||
    process.env.WEEKWISE_KITCHEN_FIXTURE !== "1" ||
    request.headers.get("host") !== "127.0.0.1:3018" ||
    (origin && origin !== demoOrigin)
  )
    return reply({ error: "Not available." }, 404);
  const record = (fixture.kitchenDemo ??= seed());
  if (new URL(request.url).searchParams.has("snapshot")) {
    let applied = false;
    if (request.method === "POST") {
      if (origin !== demoOrigin || !request.headers.get("content-type")?.startsWith("application/json"))
        return reply({}, 403);
      const data = await request.json();
      if (
        data.version === record.revision &&
        Array.isArray(data.state?.plannedMeals) &&
        Array.isArray(data.state?.recipes)
      ) {
        record.state = data.state as AppState;
        record.revision++;
        applied = true;
      }
    }
    return reply({ state: record.state, version: record.revision, applied });
  }
  return serveKitchen(request, {
    publicOrigin: demoOrigin,
    read: async () => ({ ...record }),
    write: async (previous, next) => {
      if (record.revision !== previous) return false;
      record.state = next;
      record.revision++;
      return true;
    },
  });
}
export { handle as GET, handle as POST };
