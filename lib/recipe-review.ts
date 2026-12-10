import { acceptSuggestion, openVerificationNotes, suggestionFor } from "./recipe-verification";
import { canonicalizeIngredientName, inferCategory, ingredientIncludedInShopping, normalizeUnit, type GroceryCategory, type ImportDraft, type Ingredient, type Recipe } from "./domain";

type ReviewFix =
  | { field: "category"; before: GroceryCategory; value: GroceryCategory }
  | { field: "canonicalName"; before: string; value: string }
  | { field: "totalMinutes"; before: number; value: number };
export type ReviewIssue = { key: string; message: string; ingredientId?: string; blocking?: boolean;
  proposal?: ReturnType<typeof suggestionFor>; fix?: ReviewFix };
const genericImportWarnings = new Set([
  "This URL did not provide structured recipe data, so only likely recipe sections were imported.",
  "Review the imported recipe before saving it to your library.",
  "Some extracted ingredient lines need review.",
  "Some ingredient quantities or units need review.",
  "Nothing has been saved to the recipe library yet."
]);

export function actionableImportWarnings(warnings: string[]) {
  return [...new Set(warnings)].filter(warning => !genericImportWarnings.has(warning.trim())
    && !/^(?:(?:Browser|Online) OCR was used|(?:Online )?OCR crop mode:|Online OCR received the |The image was compressed|Raw OCR text was re-parsed|A raw OCR line was moved|Selected file:)/i.test(warning));
}
export function reviewIssueSignature(draft: ImportDraft, issue: ReviewIssue) {
  // Keeping one Gemini value shouldn't be undone by accepting another on the same row.
  if (issue.proposal) return JSON.stringify([issue.message, issue.ingredientId, issue.proposal.before, issue.proposal.after]);
  const method = draft.instructions.map(step => step.trim()).filter(Boolean);
  if (issue.ingredientId) {
    const row = draft.ingredients.find(row => row.id === issue.ingredientId);
    if (issue.key.endsWith(":category")) return JSON.stringify([issue.message, row?.category, row?.canonicalName, row?.name]);
    if (issue.key.endsWith(":matching")) return JSON.stringify([issue.message, row?.canonicalName, row?.name]);
    return JSON.stringify([issue.message, row && [row.name.trim(), row.quantity, normalizeUnit(row.unit),
      canonicalizeIngredientName(row.canonicalName || row.name).canonicalName, row.packSize, row.packUnit,
      row.measurementSystem, row.weightBasis, row.originalLine, Boolean(row.needsReview)]]);
  }
  const value = issue.key === "method" ? method
    : issue.key === "time" ? [draft.prepMinutes, draft.cookMinutes, draft.totalMinutes]
    : issue.key === "page" ? [draft.sourceText ?? draft.rawText, method]
    : issue.key === "duplicate" ? [draft.title, draft.sourceUrl]
    : issue.key.startsWith("method:") ? [method, draft.ingredients.map(row => row.name)] : issue.message;
  return JSON.stringify([issue.message, value]);
}

export function acknowledgeReviewIssues(draft: ImportDraft, issues: ReviewIssue[]): ImportDraft {
  return { ...draft, reviewAcknowledgements: { ...draft.reviewAcknowledgements,
    ...Object.fromEntries(issues.filter(issue => !issue.blocking).map(issue => [issue.key, reviewIssueSignature(draft, issue)])) } };
}

export function ingredientReviewFields(issues: ReviewIssue[], id: string) {
  const fields = new Set<string>();
  for (const issue of issues.filter(issue => issue.ingredientId === id)) {
    const key = issue.key.split(":").pop();
    if (["amount", "quantity", "choice", "extraction"].includes(key!)) fields.add("quantity");
    if (["measure", "extraction"].includes(key!)) fields.add("unit");
    if (["name", "extraction", "choice"].includes(key!)) fields.add("name");
    if (key === "matching" || issue.key.startsWith("repeat:")) fields.add("shoppingName");
    if (key === "category") fields.add("category");
    if (["pack", "drained"].includes(key!)) fields.add("pack");
  }
  return fields;
}
function unclearShoppingName(name: string) {
  return !name.trim() || name === "other"
    || /\b(?:reserved?|discard(?:ed)?|reserving|scooped|separated|removed?|discarding|drizzling|scattering|serving|bashed|beaten|roughly|finely|preferably|instructions?|according|plus|garnish)\b/i.test(name)
    || /\b(?:if (?:needed|using|you)|as (?:needed|required)|to (?:serve|make|taste|finish)|check (?:it|the)|set aside|soaked overnight|keep (?:the|half)|made up|with a fork)\b/i.test(name)
    || name.trim().split(/\s+/).length >= 8;
}

export function ingredientIssues(ingredient: Ingredient, aliases: Record<string, string> = {}): ReviewIssue[] {
  const issues: ReviewIssue[] = [];
  const add = (key: string, message: string, blocking = false, fix?: ReviewFix) => issues.push({ key: `${ingredient.id}:${key}`, message, ingredientId: ingredient.id, blocking, fix });
  if (!ingredient.name.trim()) add("name", "Ingredient name is missing.", true);
  if (ingredient.quantity !== undefined && (!Number.isFinite(ingredient.quantity) || ingredient.quantity < 0)) add("quantity", "Quantity must be a non-negative number.", true);
  if (ingredient.packSize !== undefined && (!Number.isFinite(ingredient.packSize) || ingredient.packSize <= 0 || !ingredient.packUnit)) add("pack", "Enter a positive pack size and its unit.", true);
  if (ingredient.reviewed || issues.length) return issues;
  if (ingredient.originalLine && ingredientIncludedInShopping(ingredient)) {
    const shoppingName = ingredient.canonicalName ?? canonicalizeIngredientName(ingredient.name).canonicalName;
    // Flag uncertain leftovers instead of silently cutting off possible product details.
    if (unclearShoppingName(shoppingName)) {
      const candidate = canonicalizeIngredientName(ingredient.name, aliases).canonicalName;
      add("matching", "Check the shopping name for preparation notes.", false,
        unclearShoppingName(candidate) ? undefined : { field: "canonicalName", before: shoppingName, value: candidate });
    }
    const expected = inferCategory(ingredient.name);
    if (ingredient.category === "Other" || (ingredient.reviewed !== false && expected !== "Other" && ingredient.category !== expected)) {
      add("category", expected === "Other" ? "Choose a shopping category or keep Other." : "Check the shopping category. Suggested: " + expected + ".", false,
        expected === "Other" ? undefined : { field: "category", before: ingredient.category, value: expected });
    }
  }
  if (/\d\s*[-–]\s*\d/.test(ingredient.originalLine ?? "")) add("choice", "Check which amount to use for this quantity range.");
  else if (ingredient.confidence === "low" && ingredient.originalLine && /\d/.test(ingredient.originalLine)) add("extraction", "Check the extracted amount against the source.");
  else if (ingredient.reviewed === false && ingredient.needsReview) add("manual", "Marked for review.");
  return issues;
}

export function reviewRecipe(draft: ImportDraft, recipes: Recipe[] = [], editingId?: string | null, excluded: string[] = [], aliases: Record<string, string> = {}): ReviewIssue[] {
  const issues = draft.ingredients.flatMap(row => ingredientIssues({ ...row, shoppingIncluded: ingredientIncludedInShopping(row, excluded) }, aliases));
  if (!draft.title.trim()) issues.push({ key: "title", message: "Recipe name is required.", blocking: true });
  if (!Number.isFinite(draft.servings) || draft.servings <= 0) issues.push({ key: "servings", message: "Servings must be greater than zero.", blocking: true });
  if (!draft.ingredients.length) issues.push({ key: "ingredients", message: "Add at least one ingredient.", blocking: true });
  for (const field of ["prepMinutes", "cookMinutes", "totalMinutes"] as const) if (draft[field] !== undefined && (!Number.isFinite(draft[field]) || draft[field]! < 0)) issues.push({ key: field, message: "Times must be non-negative numbers.", blocking: true });
  if (!draft.instructions.some(step => step.trim() && !/^(add cooking instructions|review the photo)/i.test(step))) issues.push({ key: "method", message: "The method is missing or incomplete." });
  if (draft.totalMinutes !== undefined && draft.totalMinutes < Math.max(draft.prepMinutes ?? 0, draft.cookMinutes ?? 0)) {
    const { prepMinutes, cookMinutes, totalMinutes } = draft;
    const sum = prepMinutes !== undefined && prepMinutes >= 0 && cookMinutes !== undefined && cookMinutes >= 0
      ? prepMinutes + cookMinutes : undefined;
    issues.push({ key: "time", message: "Total time is shorter than preparation or cooking time.",
      fix: sum !== undefined && Number.isFinite(sum) ? { field: "totalMinutes", before: totalMinutes, value: sum } : undefined });
  }
  if (/\bcontinued\b|→/.test(draft.sourceText ?? draft.rawText ?? "")) issues.push({ key: "page", message: "The source may continue on another page. Check the method is complete." });
  const titleKey = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");
  const urlKey = (value?: string) => { try { const url = new URL(value!); return url.origin + url.pathname.replace(/\/$/, ""); } catch { return ""; } };
  const duplicate = recipes.find(recipe => recipe.id !== editingId && (titleKey(recipe.title) === titleKey(draft.title) || (urlKey(draft.sourceUrl) && urlKey(recipe.sourceUrl) === urlKey(draft.sourceUrl))));
  if (duplicate) issues.push({ key: "duplicate", message: `Possible duplicate: ${duplicate.title}. Saving will create a separate recipe.` });
  for (const note of openVerificationNotes(draft)) {
    const issue = { ...note, proposal: suggestionFor(draft, note, excluded) };
    const same = issues.findIndex(issue => note.ingredientId && issue.ingredientId === note.ingredientId &&
      !issue.blocking && issue.key === note.ingredientId + ":" + note.key.split(":").pop());
    if (same >= 0) issues[same] = issue;
    else issues.push(issue);
  }
  return issues.filter(issue => issue.blocking || draft.reviewAcknowledgements?.[issue.key] !== reviewIssueSignature(draft, issue));
}

export function applyReviewSuggestion(draft: ImportDraft, issue: ReviewIssue, excluded: string[] = [], aliases: Record<string, string> = {}): ImportDraft {
  if (issue.proposal) return acceptSuggestion(draft, issue.key, excluded);
  if (!issue.fix) return draft;
  // Recompute against the live draft; never apply a suggestion for an older field value.
  const fix = reviewRecipe(draft, [], undefined, excluded, aliases).find(item => item.key === issue.key)?.fix;
  if (!fix || fix.field !== issue.fix.field || fix.before !== issue.fix.before || fix.value !== issue.fix.value) return draft;
  if (fix.field === "totalMinutes") return { ...draft, totalMinutes: fix.value };
  return { ...draft, ingredients: draft.ingredients.map(row => row.id === issue.ingredientId ? { ...row, [fix.field]: fix.value } : row) };
}

export type SavedRecipeDraft = { draft: ImportDraft; editingRecipeId: string | null; editingBaseRecipe?: Recipe; tagInput: string; importMode: ImportDraft["importedFrom"]; importText: string; importUrl: string; photoRawText: string; savedAt: string };
export const draftStorageKey = (scope: string) => `weekwise-recipe-drafts-v1:${encodeURIComponent(scope)}`;
export function readDraftArchive(value: string | null): SavedRecipeDraft[] {
  if (!value) return [];
  const parsed: unknown = JSON.parse(value);
  if (!Array.isArray(parsed) || !parsed.every(row => row && typeof row.draft?.id === "string" && Array.isArray(row.draft.ingredients) && Array.isArray(row.draft.instructions))) throw new Error("Saved drafts could not be read. Existing drafts have not been overwritten.");
  return parsed;
}
export function upsertDraftArchive(records: SavedRecipeDraft[], record: SavedRecipeDraft) {
  return [record, ...records.filter(row => row.draft.id !== record.draft.id)];
}
