import { groceryCategories, standardIngredientUnits, normalizeIngredientAliasKey, type ImportDraft, type Ingredient, type GroceryCategory } from "./domain";

export const aiFields = ["canonicalName", "category", "quantity", "unit", "name", "packSize", "role",
  "shoppingIncluded", "duplicate", "missing", "servings", "prepMinutes", "cookMinutes", "totalMinutes", "method", "title"] as const;
type Field = typeof aiFields[number];
export type Finding = { row: number; field: Field; quote: string; suggestion: string; certain: boolean };
export type Verification = {
  model: string;
  uncertain: boolean;
  changes: { ingredientId: string; field: "category" | "canonicalName"; before: string; after: string }[];
  notes: { key: string; ingredientId?: string; message: string; field: Field; original: string }[];
};

export function verificationInput(draft: ImportDraft) {
  const { title, servings, prepMinutes, cookMinutes, totalMinutes, instructions } = draft;
  return {
    source: draft.sourceText || draft.rawText || "",
    recipe: { title, servings, prepMinutes, cookMinutes, totalMinutes, instructions,
      ingredients: draft.ingredients.map(({ name, quantity, unit, packSize, packUnit, category, canonicalName, role,
        originalLine, choiceGroup, shoppingIncluded }) =>
        ({ name, quantity, unit, packSize, packUnit, category, canonicalName, role, originalLine, choiceGroup, shoppingIncluded })) },
    image: draft.importedFrom === "photo" ? draft.photoDataUrl : undefined
  };
}

export type VerificationInput = ReturnType<typeof verificationInput>;
const labels: Record<Field, string> = {
  canonicalName: "Shopping name", category: "Shopping category", quantity: "Quantity", unit: "Unit",
  name: "Ingredient", packSize: "Pack size", role: "Side or choice", shoppingIncluded: "Shopping inclusion",
  duplicate: "Possible duplicate", missing: "Possibly missing ingredient", servings: "Servings",
  prepMinutes: "Prep minutes", cookMinutes: "Cook minutes", totalMinutes: "Total minutes", method: "Method", title: "Title"
};
const recipeFields = new Set<Field>(["missing", "servings", "prepMinutes", "cookMinutes", "totalMinutes", "method", "title"]);
const keySuffix = { canonicalName: "matching", unit: "measure", packSize: "pack", duplicate: "name", role: "name", shoppingIncluded: "matching" };
const normal = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

export function parseFindings(json: unknown, input: VerificationInput): { uncertain: boolean; findings: Finding[] } {
  if (!json || typeof json !== "object" || !("uncertain" in json) || typeof json.uncertain !== "boolean" ||
      !("findings" in json) || !Array.isArray(json.findings) || json.findings.length > 32) throw Error("Invalid verification");
  const findings: Finding[] = [];
  for (const item of json.findings) {
    if (!item || !Number.isInteger(item.row) || !aiFields.includes(item.field) ||
        typeof item.certain !== "boolean" || typeof item.suggestion !== "string" || item.suggestion.length > 160 ||
        typeof item.quote !== "string" || !item.quote.trim() || item.quote.length > 200) throw Error("Invalid finding");
    const { row, field, certain, suggestion, quote } = item as Finding;
    const ingredient = input.recipe.ingredients[row];
    if (recipeFields.has(field) ? row !== -1 : !ingredient) throw Error("Unknown row");
    if (field === "category" && !groceryCategories.includes(suggestion as GroceryCategory) ||
        field === "unit" && !standardIngredientUnits.includes(suggestion) ||
        ["quantity", "packSize", "servings", "prepMinutes", "cookMinutes", "totalMinutes"].includes(field) &&
        suggestion && !/^\d{1,6}(\.\d{1,5})?$/.test(suggestion)) throw Error("Invalid value");
    const inText = normal(input.source).includes(normal(quote));
    if (!inText && !input.image) throw Error("Unverified quote");
    // A photo-only reading is useful to the reviewer but not eligible for automatic edits.
    const supported = inText && (!ingredient || normal(ingredient.originalLine || "").includes(normal(quote)));
    if (findings.some(f => f.row === row && f.field === field && (field !== "missing" || f.quote === quote))) throw Error("Conflicting changes");
    findings.push({ row, field, certain: certain && supported, suggestion: suggestion.trim(), quote: quote.trim() });
  }
  return { uncertain: json.uncertain, findings };
}

function currentValue(draft: ImportDraft, field: Field, row?: Ingredient) {
  if (field === "method") return JSON.stringify(draft.instructions);
  if (field === "missing") return JSON.stringify(draft.ingredients.map(i => i.name));
  if (field === "duplicate") return JSON.stringify(draft.ingredients.map(i => i.id));
  return String((row ? row[field as keyof Ingredient] : draft[field as keyof ImportDraft]) ?? "");
}

export function openVerificationNotes(draft: ImportDraft) {
  return (draft.verification?.notes ?? []).filter(note => {
    const row = draft.ingredients.find(i => i.id === note.ingredientId);
    return (!note.ingredientId || row && !row.reviewed) && currentValue(draft, note.field, row) === note.original;
  });
}

// Only remove known preparation suffixes. Never silently lose e.g. "smoked" or "gluten free".
function safeTrim(before: string, after: string) {
  if (!after || !before.startsWith(after + " ")) return false;
  return /^(?:(?:finely|roughly|lightly|thinly|freshly) )?(?:chopped|sliced|beaten|grated|diced|peeled|crushed|mashed|drained|rinsed|to serve|for serving|to garnish)(?: with a fork)?$/.test(before.slice(after.length + 1));
}

export function applyVerification(draft: ImportDraft, snapshot: ImportDraft, findings: Finding[], model: string,
  aliases: Record<string, string> = {}, uncertain = false): ImportDraft {
  if (draft.id !== snapshot.id || draft.verification) return draft;
  const verification: Verification = { model, uncertain, changes: [], notes: [] };
  const ingredients = [...draft.ingredients];
  for (const [index, finding] of findings.entries()) {
    const { field, suggestion, quote, certain } = finding;
    const original = snapshot.ingredients[finding.row];
    const row = draft.ingredients[finding.row];
    if (original && (row !== original || row.reviewed)) continue;
    const before = currentValue(draft, field, row);
    if (before !== currentValue(snapshot, field, original) || (suggestion && normal(before) === normal(suggestion))) continue;
    const after = field === "canonicalName" ? normalizeIngredientAliasKey(suggestion) : suggestion;
    const alias = row && (aliases[normalizeIngredientAliasKey(row.name)] || aliases[normalizeIngredientAliasKey(row.canonicalName || "")]);
    if (row && certain && !uncertain && !alias && (field === "category" && groceryCategories.includes(after as GroceryCategory) && after !== "Other" ||
        field === "canonicalName" && safeTrim(before, after))) {
      ingredients[finding.row] = { ...ingredients[finding.row], [field]: after, reviewed: false };
      verification.changes.push({ ingredientId: row.id, field, before, after });
      continue;
    }
    const suffix = field in keySuffix ? keySuffix[field as keyof typeof keySuffix] : field;
    verification.notes.push({ key: "ai:" + index + ":" + suffix, field, original: before, ingredientId: row?.id,
      message: labels[field] + (row ? " (" + row.name + ")" : "") + ": \"" + quote + "\"" + (suggestion ? " - check: " + suggestion : "") });
  }
  return { ...draft, ingredients, verification };
}
