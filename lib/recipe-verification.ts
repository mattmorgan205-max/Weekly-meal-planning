import { groceryCategories, standardIngredientUnits, normalizeIngredientAliasKey, normalizeUnit, type ImportDraft, type Ingredient, type GroceryCategory } from "./domain";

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
const normal = (s: string) => s.normalize("NFKC").trim().toLowerCase()
  .replace(/[\u2018\u2019]/g, "'").replace(/[\u2010-\u2014]/g, "-").replace(/\s+/g, " ");

function readFinding(item: unknown, input: VerificationInput, source: string): Finding | undefined {
  if (!item || typeof item !== "object") return;
  const { row, field, certain, suggestion, quote } = item as Finding;
  if (!Number.isInteger(row) || !aiFields.includes(field) || typeof certain !== "boolean" ||
      typeof suggestion !== "string" || suggestion.length > 160 ||
      typeof quote !== "string" || !quote.trim() || quote.length > 200) return;
  const ingredient = input.recipe.ingredients[row];
  if (recipeFields.has(field) ? row !== -1 : !ingredient) return;
  let value = suggestion.trim();
  if (field === "category" && value) {
    value = groceryCategories.find(category => normal(category) === normal(value)) ?? "";
    if (!value) return;
  }
  if (field === "unit" && value) {
    value = normalizeUnit(value);
    if (!standardIngredientUnits.includes(value)) return;
  }
  if (["quantity", "packSize", "servings", "prepMinutes", "cookMinutes", "totalMinutes"].includes(field) &&
      value && !/^\d{1,6}(\.\d{1,5})?$/.test(value)) return;
  const evidence = normal(quote);
  const inText = source.includes(evidence);
  if (!inText && !input.image) return;
  // Photo-only evidence and uncertain (blank) suggestions are never automatic edits.
  const supported = inText && (!ingredient || normal(ingredient.originalLine || "").includes(evidence));
  return { row, field, certain: certain && supported && !!value, suggestion: value, quote: quote.trim() };
}

export function parseFindings(json: unknown, input: VerificationInput): { uncertain: boolean; findings: Finding[] } {
  if (!json || typeof json !== "object" || !("uncertain" in json) || typeof json.uncertain !== "boolean" ||
      !("findings" in json) || !Array.isArray(json.findings) || json.findings.length > 32) throw Error("Invalid verification");
  const source = normal(input.source);
  const byField = new Map<string, Finding | null>();
  let uncertain = json.uncertain;
  for (const item of json.findings) {
    const finding = readFinding(item, input, source);
    if (!finding) { uncertain = true; continue; }
    const key = finding.row + ":" + finding.field + (finding.field === "missing" ? ":" + normal(finding.quote) : "");
    const previous = byField.get(key);
    if (previous === undefined) byField.set(key, finding);
    else if (previous && previous.suggestion === finding.suggestion) previous.certain &&= finding.certain;
    else {
      // Conflicts invalidate both alternatives, not unrelated checks on the same recipe.
      byField.set(key, null);
      uncertain = true;
    }
  }
  const findings = [...byField.values()].filter((f): f is Finding => f !== null);
  if (json.findings.length && !findings.length) throw Error("No supported findings");
  return { uncertain, findings };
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
