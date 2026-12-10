import { completedTotalMinutes, groceryCategories, ingredientIncludedInShopping, standardIngredientUnits, normalizeIngredientAliasKey, normalizeUnit, type ImportDraft, type Ingredient, type GroceryCategory } from "./domain";

export const aiFields = ["canonicalName", "category", "quantity", "unit", "name", "packSize", "role",
  "shoppingIncluded", "duplicate", "missing", "servings", "prepMinutes", "cookMinutes", "totalMinutes", "method", "title"] as const;
type Field = typeof aiFields[number];
export type Finding = { row: number; field: Field; quote: string; suggestion: string; certain: boolean };
export type Verification = {
  model: string;
  photoExtraction?: boolean;
  uncertain: boolean;
  changes: { ingredientId: string; field: "category" | "canonicalName"; before: string; after: string }[];
  notes: { key: string; ingredientId?: string; message: string; field: Field; original: string;
    quote?: string; suggestion?: string }[];
};
type Note = Verification["notes"][number];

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

export function readFinding(item: unknown, input: VerificationInput, source = normal(input.source)): Finding | undefined {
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
  if (field === "totalMinutes") return String(completedTotalMinutes(draft) ?? "");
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

export function applyVerification(draft: ImportDraft, snapshot: ImportDraft, findings: Finding[], model: string,
  uncertain = false, photoExtraction = false): ImportDraft {
  if (draft.id !== snapshot.id || draft.verification) return draft;
  const verification: Verification = { model, uncertain, changes: [], notes: [] };
  if (photoExtraction) verification.photoExtraction = true;
  for (const [index, finding] of findings.entries()) {
    const { field, quote } = finding;
    const original = snapshot.ingredients[finding.row];
    const row = draft.ingredients[finding.row];
    if (original && (row !== original || row.reviewed)) continue;
    const before = currentValue(draft, field, row);
    if (before !== currentValue(snapshot, field, original)) continue;
    const unchanged = finding.suggestion && normal(before) === normal(finding.suggestion);
    if (unchanged && !photoExtraction) continue;
    const suggestion = unchanged ? "" : finding.suggestion;
    const suffix = field in keySuffix ? keySuffix[field as keyof typeof keySuffix] : field;
    verification.notes.push({ key: "ai:" + index + ":" + suffix, field, original: before, ingredientId: row?.id, quote, suggestion,
      message: labels[field] + (row ? " (" + row.name + ")" : "") + ": \"" + quote + "\"" + (suggestion ? " - check: " + suggestion : "") });
  }
  return { ...draft, verification };
}

// Only single-field replacements are actionable. Never interpret a review message as an edit.
export function suggestionFor(draft: ImportDraft, note: Note, excluded: string[] = []) {
  const { field, original, suggestion, quote } = note;
  if (!quote || !suggestion?.trim() || suggestion.length > 160 || /[\r\n]/.test(suggestion)) return;
  const row = draft.ingredients.find(i => i.id === note.ingredientId);
  if (recipeFields.has(field) ? note.ingredientId !== undefined : !row || row.reviewed) return;
  if (currentValue(draft, field, row) !== original) return;
  const text = suggestion.trim();
  const number = /^\d{1,6}(?:\.\d{1,5})?$/.test(text) ? Number(text) : NaN;
  let before = original;
  let value: string | number | boolean;
  let suffix = "";
  switch (field) {
    case "servings":
      if (!Number.isInteger(number) || number < 1) return;
      value = number;
      break;
    case "prepMinutes": case "cookMinutes": case "totalMinutes":
      if (!Number.isFinite(number)) return;
      value = number;
      suffix = " min";
      break;
    case "quantity":
      if (!Number.isFinite(number)) return;
      value = number;
      suffix = row?.unit ? " " + row.unit : "";
      break;
    case "packSize":
      if (!(number > 0) || !row?.packUnit) return;
      value = number;
      suffix = " " + row.packUnit;
      break;
    case "unit":
      value = normalizeUnit(text);
      if (!standardIngredientUnits.includes(value) || (row?.packSize && !["can", "jar", "pack", "bottle"].includes(value))) return;
      break;
    case "category":
      if (!groceryCategories.includes(text as GroceryCategory)) return;
      value = text;
      break;
    case "canonicalName":
      value = normalizeIngredientAliasKey(text);
      if (!value) return;
      break;
    case "name": case "title":
      value = text;
      break;
    case "role":
      if (!["required", "optional", "side"].includes(text) || row?.choiceGroup) return;
      value = text;
      before ||= "required";
      break;
    case "shoppingIncluded":
      if (!row || !/^(true|false)$/i.test(text)) return;
      value = text.toLowerCase() === "true";
      before = String(ingredientIncludedInShopping(row, excluded));
      break;
    default: return;
  }
  const after = String(value);
  if (normal(before) === normal(after) || (typeof value === "number" && before && Number(before) === value)) return;
  function display(raw: string) {
    if (!raw) return "Not set";
    if (field === "shoppingIncluded") return raw === "true" ? "Included" : "Excluded";
    if (field === "role") return raw === "side" ? "Optional side" : raw === "optional" ? "Choose in planner" : "Always include";
    return raw + suffix;
  }
  return { label: labels[field] + (row ? " (" + row.name + ")" : ""), before: display(before), after: display(after), quote, value };
}

export function acceptSuggestion(draft: ImportDraft, key: string, excluded: string[] = []): ImportDraft {
  const verification = draft.verification;
  const note = verification?.notes.find(n => n.key === key);
  if (!verification || !note) return draft;
  const proposal = suggestionFor(draft, note, excluded);
  if (!proposal) return draft;
  const next = { ...draft, verification: { ...verification, notes: verification.notes.filter(n => n !== note) } };
  if (!note.ingredientId) return { ...next, [note.field]: proposal.value };
  return { ...next, ingredients: draft.ingredients.map(row => row.id === note.ingredientId
    ? { ...row, [note.field]: proposal.value } : row) };
}
