import {
  canonicalizeIngredientName, ingredientLinesWithRoles, normalizeIngredientAliasKey,
  parseRecipeIngredients, type Ingredient, type Recipe
} from "./domain";

const key = (text: string) => text.trim().replace(/^[-*•]\s*/, "").replace(/\s+/g, " ").toLowerCase();
const shoppingName = (text: string) => canonicalizeIngredientName(text).canonicalName;

// Old imports sometimes kept "To serve" only in the source. Use it as a
// hint for surviving rows, never as a list of ingredients to import again.
function sideSection(source: string) {
  const lines = source.split(/\r?\n/).map(key);
  const end = lines.findIndex(line => /^(method|directions|instructions):?$/.test(line));
  const rows = ingredientLinesWithRoles(end < 0 ? lines : lines.slice(0, end));
  const mains = new Set(rows.filter(row => !row.side).map(row => row.line));
  return new Set(rows.filter(row => row.side && !mains.has(row.line)).map(row => row.line));
}

export function upgradeSavedRecipeOptions(recipe: Recipe): Recipe {
  if (recipe.ingredientOptionsVersion) return recipe;
  const section = sideSection(recipe.sourceText ?? "");
  const ids = new Set(recipe.ingredients.map(row => row.id));
  const groups = new Set(recipe.ingredients.map(row => row.choiceGroup));
  // The same household can be upgraded on several devices before they sync.
  function unique(base: string, used: Set<string | undefined>) {
    let value = base;
    for (let n = 2; used.has(value); n++) value = base + "_" + n;
    used.add(value);
    return value;
  }
  let changed = false;
  const ingredients = recipe.ingredients.flatMap<Ingredient>(row => {
    if (row.choiceGroup || (row.role && row.role !== "required") || !row.name.trim()) return [row];
    const note = row.note?.trim() ?? "";
    const name = row.name.trim();
    const line = /^or\s/i.test(note) && !/\bor\b/i.test(name) ? name + " " + note : name;
    const side = section.has(key(row.originalLine || name)) ||
      [row.originalLine, note].some(text => text && (/^(to serve|serve with|for serving|optional side)$/i.test(text.trim()) ||
        ingredientLinesWithRoles([text.trim()])[0]?.side));
    const candidate = ingredientLinesWithRoles([line])[0];
    if (!candidate || !(side || candidate.side || /\bor\b/i.test(line))) return [row];
    const parsed = parseRecipeIngredients([line], [], false, true).ingredients;
    if (parsed.length < 2) {
      if (!side && !candidate.side) return [row];
      changed = true;
      return [{ ...row, role: "side" }];
    }
    // A separately saved alternative may already be a hand-edited row.
    if (parsed.some(part => recipe.ingredients.some(other =>
      other.id !== row.id && shoppingName(other.name) === part.canonicalName))) return [row];

    const customName = row.canonicalName &&
      normalizeIngredientAliasKey(row.canonicalName) !== normalizeIngredientAliasKey(shoppingName(name));
    // Some reviewed recipes already use the second product as the shopping
    // name. Keep that product first, with the saved ID and edited amount.
    const preferred = customName ? parsed.findIndex(part =>
      shoppingName(part.name.split(",")[0]) === shoppingName(row.canonicalName!)) : -1;
    if (preferred > 0) {
      if (parsed[preferred].quantity !== undefined) return [row];
      parsed.unshift(...parsed.splice(preferred, 1));
    }
    changed = true;
    const choiceGroup = unique(parsed[0].choiceGroup!, groups);
    return parsed.map((part, index): Ingredient => {
      const explicitAmount = index > 0 && part.quantity !== undefined;
      return {
        ...row,
        id: index ? unique(row.id + "_option_" + (index + 1), ids) : row.id,
        name: part.name, originalLine: row.originalLine ?? line,
        canonicalName: !index && customName ? row.canonicalName : part.canonicalName,
        category: index ? part.category : row.category,
        choiceGroup, role: side ? "side" : part.role,
        ...(explicitAmount ? { quantity: part.quantity, unit: part.unit, packSize: part.packSize,
          packUnit: part.packUnit, weightBasis: part.weightBasis } : {})
      };
    });
  });

  // Only simple accompaniments from the current method are eligible. Avoid
  // adding "rice" again when a more specific "basmati rice" already exists.
  const source = recipe.sourceText?.split(/^(?:method|instructions|directions):?\s*$/im)[0] ?? "";
  for (const side of parseRecipeIngredients([], recipe.instructions ?? []).ingredients) {
    const name = shoppingName(side.name);
    const listed = ingredients.some(row => {
      const existing = shoppingName(row.name);
      return existing === name || existing.endsWith(" " + name) || name.endsWith(" " + existing);
    });
    if (listed || key(source).includes(key(side.name))) continue;
    changed = true;
    ingredients.push({ ...side, id: unique(recipe.id + "_side_" + name.replace(/\s+/g, "_"), ids) });
  }
  return changed ? { ...recipe, ingredientOptionsVersion: 1, ingredients } : recipe;
}
