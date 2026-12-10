import assert from "node:assert/strict";
import test from "node:test";
import { draftFromOcrText, ingredientChoiceGroups, plannedRecipeIngredients } from "../lib/domain";
import { upgradeSavedRecipeOptions } from "../lib/saved-recipe-options";
import { reviewedCookbookRecipes } from "../lib/reviewed-cookbook-recipes";
import { autoAddedRecipes } from "../lib/auto-added-recipes";
import { actionableImportWarnings, applyReviewSuggestion } from "../lib/recipe-review";
import { canonicalizeIngredientName, completedTotalMinutes, draftToRecipe, generateShoppingList, ingredientIncludedInShopping, parseIngredientLine, parseRecipeText, recipeToDraft, seedState, type Ingredient } from "../lib/domain";
import { acknowledgeReviewIssues, draftStorageKey, ingredientIssues, ingredientReviewFields, readDraftArchive, reviewRecipe, upsertDraftArchive, type SavedRecipeDraft } from "../lib/recipe-review";

const draft = () => parseRecipeText("Test soup\nServes 4\nIngredients\n500g carrots\nMethod\nRoast until tender.", "paste");
test("shopping names and categories keep the product, not preparation or flavour keywords", () => {
  const examples = [
    ["500ml chicken stock, made up according to packet instructions", "chicken stock", "Pantry"],
    ["2 tbsp fish sauce", "fish sauce", "Pantry"],
    ["1 tbsp peanut butter", "peanut butter", "Pantry"],
    ["2 tbsp sundried tomato pesto", "sundried tomato pesto", "Pantry"],
    ["1 tin chopped tomatoes", "chopped tomatoes", "Pantry"],
    ["2 lemons, zest finely grated and juice reserved", "lemon", "Produce"],
    ["1 red chilli, deseeded and finely chopped", "red chilli", "Produce"],
    ["1 tsp red chilli flakes", "red chilli flake", "Spices"],
    ["30g fresh basil, leaves picked and stalks discarded", "fresh basil", "Produce"],
    ["100g feta, crumbled", "feta", "Dairy & Eggs"],
    ["1 cucumber, seeds scooped out", "cucumber", "Produce"],
    ["2 bananas, very ripe, mashed with a fork", "banana", "Produce"],
    ["150g frozen raspberries", "frozen raspberry", "Frozen"],
    ["2 skinless salmon fillets, pin bones removed", "skinless salmon", "Meat & Fish"],
    ["150g low-fat crème fraîche", "low-fat creme fraiche", "Dairy & Eggs"],
    ["1 tbsp honey, plus a little more for drizzling", "honey", "Pantry"],
  ];
  const source = ["Test ingredients", "Serves 4", "Ingredients", ...examples.map(([line]) => line), "Method", "Combine ingredients."].join("\n");
  for (const mode of ["url", "paste", "photo"] as const) {
    const result = parseRecipeText(source, mode);
    assert.deepEqual(result.ingredients.map(i => [i.originalLine, i.canonicalName, i.category]), examples);
    assert.deepEqual(reviewRecipe(result), []);
  }
});

test("uncertain shopping fields are highlighted, correctable and dismissible without blocking", () => {
  const sauce = parseIngredientLine("2 tbsp soy sauce, preferably low sodium");
  const unknown = parseIngredientLine("100g mystery greens");
  const source = { ...draft(), ingredients: [sauce, unknown, parseIngredientLine("50ml boiling water")] };
  const issues = reviewRecipe(source);
  assert.equal(issues.length, 2);
  assert.deepEqual([...ingredientReviewFields(issues, sauce.id)], ["shoppingName"]);
  assert.deepEqual([...ingredientReviewFields(issues, unknown.id)], ["category"]);
  assert.deepEqual(reviewRecipe(acknowledgeReviewIssues(source, issues)), []);
  assert.deepEqual(ingredientIssues({ ...unknown, shoppingIncluded: false }), []);
  assert.deepEqual(ingredientIssues({ ...sauce, reviewed: true }), []);
  assert.deepEqual(ingredientIssues({ ...sauce, canonicalName: "low sodium soy sauce" }), []);
  assert.deepEqual(ingredientIssues({ ...unknown, category: "Produce" }), []);
  const mismatch = { ...parseIngredientLine("2 tbsp fish sauce"), category: "Meat & Fish" as const };
  assert.ok(ingredientReviewFields(ingredientIssues(mismatch), mismatch.id).has("category"));
});

test("editing a saved recipe: apply each local correction without dismissing other checks or saving over newer edits", () => {
  const original = recipeToDraft(draftToRecipe(draft()));
  const row = { ...original.ingredients[0], category: "Other" as const, canonicalName: "carrot roughly chopped", note: "Use the whole carrot" };
  const source = { ...original, ingredients: [row], prepMinutes: 5, cookMinutes: 15, totalMinutes: 2 };
  const aliases = { carrot: "fresh carrot" };
  const issues = reviewRecipe(source, [], null, [], aliases);
  const category = issues.find(i => i.fix?.field === "category")!;
  const name = issues.find(i => i.fix?.field === "canonicalName")!;
  const time = issues.find(i => i.fix?.field === "totalMinutes")!;
  assert.equal(category.fix?.value, "Produce");
  assert.equal(name.fix?.value, "fresh carrot");
  assert.equal(time.fix?.value, 20);
  const categorized = applyReviewSuggestion(source, category, [], aliases);
  assert.deepEqual(categorized.ingredients[0], { ...row, category: "Produce" });
  assert.equal(applyReviewSuggestion(categorized, category, [], aliases), categorized);
  const renamed = applyReviewSuggestion(categorized, name, [], aliases);
  assert.equal(renamed.ingredients[0].canonicalName, "fresh carrot");
  assert.equal(reviewRecipe(renamed).length, 1);
  const done = applyReviewSuggestion(renamed, time);
  assert.equal(done.totalMinutes, 20);
  assert.equal(source.totalMinutes, 2);
  assert.deepEqual(reviewRecipe(recipeToDraft(draftToRecipe(done))), []);
  const edited = { ...source, cookMinutes: 30 };
  assert.equal(applyReviewSuggestion(edited, time), edited);
  const excluded = { ...source, ingredients: [{ ...row, shoppingIncluded: false }] };
  assert.equal(applyReviewSuggestion(excluded, category), excluded);
  const uncertain = reviewRecipe({ ...draft(), ingredients: [parseIngredientLine("100g mystery greens")], instructions: [] });
  assert(uncertain.some(i => i.key === "method") && uncertain.some(i => i.key.endsWith(":category")));
  assert(uncertain.every(i => !i.fix && !i.proposal));
});

test("saved options upgrade preserves edits, shopping overrides and IDs on every device", () => {
  const primary: Ingredient = { ...parseIngredientLine("400g chicken or tofu"), quantity: 350,
    canonicalName: "free range chicken", category: "Other", reviewed: true, shoppingIncluded: false, note: "use leftovers" };
  const saved = { ...draftToRecipe(draft()), ingredientOptionsVersion: undefined, title: "My edited bowl",
    ingredients: [primary, parseIngredientLine("100g rice or 80g noodles"), parseIngredientLine("4 flatbreads")],
    sourceText: "Old title\nIngredients\n400g chicken or tofu\n2 eggs\nTo serve\n4 flatbreads\nMethod\nOld method.",
    instructions: ["My method. Serve with salad."], favorite: true, tags:["family"], notes: "My notes" };
  const before = JSON.stringify(saved);
  const next = upgradeSavedRecipeOptions(saved);
  assert.equal(JSON.stringify(saved), before);
  assert.deepEqual(JSON.parse(JSON.stringify(next)), JSON.parse(JSON.stringify(upgradeSavedRecipeOptions(JSON.parse(before)))));
  assert.equal(next, upgradeSavedRecipeOptions(next));
  assert.deepEqual({ ...next, ingredientOptionsVersion: undefined, ingredients:saved.ingredients }, saved);
  const [chicken, tofu, rice, noodles, flatbreads, salad] = next.ingredients;
  assert.deepEqual(chicken, { ...primary, name: "chicken", role: "optional", choiceGroup: "chicken / tofu" });
  assert.equal(tofu.quantity, 350); assert.equal(tofu.canonicalName, "tofu");
  assert.equal(noodles.quantity, 80); assert.equal(rice.quantity, 100);
  assert.equal(flatbreads.role, "side"); assert.equal(salad.role, "side");
  assert.equal(next.ingredients.length, 6);
  const meal = { peopleCount: 2, selectedIngredientIds: [tofu.id, rice.id] };
  assert.deepEqual(plannedRecipeIngredients(next, meal).map(i => [i.name,i.quantity]), [["tofu",175],["rice",50]]);
  const changed = { ...next, ingredients: next.ingredients.slice(0,-1) };
  assert.equal(upgradeSavedRecipeOptions(changed), changed);
});
test("does not resurrect deleted ingredients or overwrite edited choices and sides", () => {
  const existing = { ...draftToRecipe(draft()), ingredientOptionsVersion: undefined,
    ingredients: [{ ...parseIngredientLine("400g chicken or tofu"), name:"tofu", canonicalName:"tofu" },
      { ...parseIngredientLine("rice or noodles"), role:"side" as const },
      { ...parseIngredientLine("cream or milk"), role:"optional" as const, choiceGroup:"Existing" },
      parseIngredientLine("1 carrot, chopped or grated")],
    sourceText: "Ingredients\n2 flatbreads\nMethod\nServe with flatbreads.", instructions:["Serve with flatbreads."] };
  assert.equal(upgradeSavedRecipeOptions(existing), existing);
  const explicitlyEdited = draftToRecipe({ ...draft(), ingredients:[parseIngredientLine("rice or noodles")] });
  assert.equal(upgradeSavedRecipeOptions(explicitlyEdited), explicitlyEdited);
});
test("the bundled cookbook and note-based options are upgraded once", () => {
  const recipes = [...reviewedCookbookRecipes, ...autoAddedRecipes].map(upgradeSavedRecipeOptions);
  for (const item of recipes) {
    assert.equal(upgradeSavedRecipeOptions(item), item);
    assert.equal(new Set(item.ingredients.map(i => i.id)).size, item.ingredients.length);
  }
  const halloumi = recipes.find(r => r.id === "photo-20261006-09")!;
  assert.ok(halloumi.ingredients.some(i => i.name === "halloumi" && i.role === "optional"));
  assert.ok(halloumi.ingredients.some(i => i.name === "maple syrup" && i.role === "side"));
  const burgers = recipes.find(r => r.id === "photo-20261006-15")!;
  assert.deepEqual(burgers.ingredients.filter(i => i.choiceGroup).map(i => i.canonicalName), ["chicken stock", "boiling water"]);
  assert.ok(recipes.some(r => r.ingredients.some(i => i.name === "noodles" && i.role === "side" && i.quantity === 300)));
});
test("generic URL alerts are hidden in legacy drafts while specific warnings remain", () => {
  const generic = [
    "This URL did not provide structured recipe data, so only likely recipe sections were imported.",
    "Review the imported recipe before saving it to your library.",
    "Some extracted ingredient lines need review."
  ];
  assert.deepEqual(actionableImportWarnings(generic), []);
  assert.deepEqual(actionableImportWarnings([...generic, "Servings were not found; 4 is an unconfirmed default."]), ["Servings were not found; 4 is an unconfirmed default."]);
});
test("shopping names omit preparation clauses while retaining product identity and original text", () => {
  for (const [input, expected] of [
    ["egg lightly beaten", "egg"], ["harissa - shop-bought or see below, to serve", "harissa"],
    ["olive oil, plus extra for greasing", "olive oil"], ["chicken breast, cut into large chunks", "chicken breast"],
    ["Greek yogurt, at room temperature", "greek yogurt"], ["red chilli, seeds removed", "red chilli"],
    ["lemon, zest and juice of half", "lemon"], ["icing sugar, for dusting", "icing sugar"],
    ["parsley, leaves picked and finely chopped", "parsley"], ["egg, well whisked", "egg"],
    ["frozen spinach, thawed", "frozen spinach"]
  ]) assert.equal(canonicalizeIngredientName(input).canonicalName, expected, input);
  const line = "2 eggs lightly beaten";
  const ingredient = parseIngredientLine(line);
  assert.equal(ingredient.originalLine, line);
  assert.equal(ingredient.canonicalName, "egg");
  assert.equal(shopping([{ ...ingredient, canonicalName: "egg lightly beaten" }, parseIngredientLine("2 eggs")])[0].quantity, 4);
});
test("review acknowledgements survive saving but relevant edits and blocking errors reopen checks", () => {
  const initial = { ...draft(), instructions: [] };
  const checked = acknowledgeReviewIssues(initial, reviewRecipe(initial));
  assert.ok(!reviewRecipe(checked).some(issue => issue.key === "method"));
  assert.ok(!reviewRecipe(recipeToDraft(draftToRecipe(checked))).some(issue => issue.key === "method"));
  const blankStep = { ...draft(), instructions: [""] };
  assert.ok(!reviewRecipe(recipeToDraft(draftToRecipe(acknowledgeReviewIssues(blankStep, reviewRecipe(blankStep))))).some(issue => issue.key === "method"));
  assert.ok(reviewRecipe({ ...checked, instructions: ["Add cooking instructions."] }).some(issue => issue.key === "method"));
  const invalid = { ...initial, title: "", servings: 0 };
  assert.ok(reviewRecipe(acknowledgeReviewIssues(invalid, reviewRecipe(invalid))).filter(issue => issue.blocking).length >= 2);
  const ingredient = parseIngredientLine("1-2 eggs");
  const withIngredient = { ...draft(), ingredients: [ingredient] };
  const issues = reviewRecipe(withIngredient);
  assert.ok(ingredientReviewFields(issues, ingredient.id).has("quantity"));
  assert.ok(!reviewRecipe(acknowledgeReviewIssues(withIngredient, issues)).some(issue => issue.ingredientId));
});
test("missing totals are filled only when both durations exist and explicit totals win", () => {
  assert.equal(completedTotalMinutes({ prepMinutes: 10, cookMinutes: 20 }), 30);
  assert.equal(completedTotalMinutes({ prepMinutes: 0, cookMinutes: 20 }), 20);
  assert.equal(completedTotalMinutes({ prepMinutes: 10 }), undefined);
  assert.equal(completedTotalMinutes({ prepMinutes: 10, cookMinutes: 20, totalMinutes: 45 }), 45);
  assert.equal(draftToRecipe({ ...draft(), prepMinutes: 10, cookMinutes: 20 }).totalMinutes, 30);
});
function shopping(ingredients: Ingredient[]) {
  const recipe = draftToRecipe({ ...draft(), ingredients });
  return generateShoppingList([recipe], [{ id: "meal", date: "2026-11-23", slot: "dinner", recipeId: recipe.id, peopleCount: 4 }], { ...seedState().settings, includeStaples: true }, {}, {}, []);
}
test("known spellings and plurals combine without collapsing product identity", () => {
  for (const [a,b] of [["onions, finely chopped", "onion"], ["yogurt", "yoghurt"], ["eggplant", "aubergine"], ["tomato purée", "tomato puree"]]) assert.equal(canonicalizeIngredientName(a).canonicalName, canonicalizeIngredientName(b).canonicalName);
  for (const [a,b] of [["fresh coriander", "dried coriander"], ["cooked rice", "rice"], ["coconut cream", "coconut milk"], ["garlic powder", "garlic"], ["peanut butter", "butter"], ["black pepper", "red pepper"], ["frozen peas", "peas"], ["gluten free pasta", "pasta"]]) assert.notEqual(canonicalizeIngredientName(a).canonicalName, canonicalizeIngredientName(b).canonicalName);
});
test("compatible units combine and originals remain intact", () => {
  const ingredients = [parseIngredientLine("500g carrots"), parseIngredientLine("0.5kg carrot")];
  const before = JSON.stringify(ingredients);
  assert.equal(shopping(ingredients)[0].quantity, 1000);
  assert.equal(JSON.stringify(ingredients), before);
  assert.equal(shopping([parseIngredientLine("250ml milk"), parseIngredientLine("0.5l milk")])[0].quantity, 750);
  assert.equal(shopping([parseIngredientLine("500g carrots"), parseIngredientLine("2 carrots")]).length, 2);
});
test("fractions, packs and drained weights retain meaning", () => {
  assert.equal(parseIngredientLine("1 1/2 tbsp oil").quantity, 1.5);
  assert.equal(parseIngredientLine("1/2 tsp salt").quantity, 0.5);
  const pack = parseIngredientLine("2 x 400g tins chickpeas, drained");
  assert.equal(pack.quantity, 2); assert.equal(pack.packSize, 400); assert.equal(pack.weightBasis, "net");
  assert.equal(shopping([pack, parseIngredientLine("400g chickpeas")])[0].quantity, 1200);
  assert.equal(shopping([pack, { ...parseIngredientLine("400g chickpeas"), weightBasis: "drained" }]).length, 2);
  assert.equal(parseIngredientLine("2 x 300ml bottles milk").unit, "bottle");
});
test("ambiguous volume stays separate until a convention is explicitly selected", () => {
  const cup = parseIngredientLine("1 cup milk"), ml = parseIngredientLine("100ml milk");
  assert.equal(shopping([cup, ml]).length, 2);
  assert.deepEqual(ingredientIssues(cup), []);
  assert.equal(shopping([{ ...cup, measurementSystem: "metric" }, ml])[0].quantity, 350);
  assert.ok(Math.abs(shopping([{ ...cup, measurementSystem: "us" }, ml])[0].quantity! - 336.588) < 0.00001);
});
test("shopping exclusions preserve recipe ingredients and allow explicit overrides", () => {
  const water = parseIngredientLine("50ml boiling water");
  assert.equal(ingredientIncludedInShopping(water), false);
  assert.equal(ingredientIncludedInShopping(parseIngredientLine("50ml sparkling water")), true);
  assert.equal(ingredientIncludedInShopping({ ...water, shoppingIncluded: true }), true);
  assert.equal(ingredientIncludedInShopping(parseIngredientLine("1 tsp salt"), ["salt"]), false);
  assert.equal(shopping([water, { ...parseIngredientLine("1 tsp salt"), shoppingIncluded: false }]).length, 0);
  const recipe = draftToRecipe({ ...draft(), ingredients: [{ ...water, shoppingIncluded: false }] });
  assert.equal(recipeToDraft(recipe).ingredients[0].shoppingIncluded, false);
  assert.equal(recipe.ingredients.length, 1);
});
test("household measurement convention applies across saved recipes without rewriting source quantities", () => {
  const ingredients: Ingredient[] = [{ ...parseIngredientLine("1 cup milk"), measurementSystem: "us" }, parseIngredientLine("100ml milk")];
  const recipe = draftToRecipe({ ...draft(), ingredients });
  const before = JSON.stringify(recipe);
  const meals = [{ id: "meal", date: "2026-11-23", slot: "dinner" as const, recipeId: recipe.id, peopleCount: 4 }];
  const settings = { ...seedState().settings, includeStaples: true };
  const metric = generateShoppingList([recipe], meals, { ...settings, measurementSystem: "metric" }, {}, {}, []);
  assert.equal(metric.length, 1);
  assert.equal(metric[0].quantity, 350);
  const us = generateShoppingList([recipe], meals, { ...settings, measurementSystem: "us" }, {}, {}, []);
  assert.ok(Math.abs(us[0].quantity! - 336.588) < 0.00001);
  assert.equal(JSON.stringify(recipe), before);
});
test("review catches duplicates, invalid values and missing methods, not incidental method ingredients", () => {
  const recipe = draftToRecipe(draft());
  assert.ok(reviewRecipe(draft(), [recipe]).some(row => row.key === "duplicate"));
  assert.ok(!reviewRecipe(draft(), [recipe], recipe.id).some(row => row.key === "duplicate"));
  assert.ok(reviewRecipe({ ...draft(), servings: 0 }).some(row => row.blocking));
  assert.ok(reviewRecipe({ ...draft(), instructions: [] }).some(row => row.key === "method"));
  assert.deepEqual(reviewRecipe({ ...draft(), instructions: ["Stir in cold water and cornflour. Season with salt."] }), []);
  assert.deepEqual(ingredientIssues(parseIngredientLine("parsley, to taste")), []);
  assert.ok(ingredientIssues({ ...parseIngredientLine("1g salt"), quantity: -1, reviewed: true }).some(row => row.blocking));
});
test("text import preserves source and separates time fields", () => {
  const source = "Soup\nServes 4\nPrep: 10 mins\nCook: 1 hour 20 mins\nTotal: 90 mins\nIngredients\n2 carrots\nMethod\nRoast.";
  const result = parseRecipeText(source, "paste");
  assert.equal(result.sourceText, source); assert.equal(result.prepMinutes, 10); assert.equal(result.cookMinutes, 80); assert.equal(result.totalMinutes, 90);
});
test("paste and OCR retain independent alternatives, quantities and opt-in sides after saving", () => {
  const source = "Weeknight bowl\nServes 4\nIngredients\n400g chicken or tofu\n200g rice or 100g noodles\n1 carrot, chopped or grated\nSides:\n2 flatbreads\nMethod\nCook until tender.";
  for (const result of [parseRecipeText(source, "paste"), draftFromOcrText(source)]) {
    const recipe = draftToRecipe(result);
    const groups = ingredientChoiceGroups(recipe.ingredients);
    assert.deepEqual(groups.map(group => group.options.map(i => i.name)), [["chicken","tofu"],["rice","noodles"]]);
    const base = { peopleCount: 2, selectedIngredientIds: [] as string[] };
    assert.deepEqual(plannedRecipeIngredients(recipe, base).map(i => i.quantity), [200,100,0.5]);
    const alt = groups.map(g => g.options[1].id);
    const side = recipe.ingredients.find(i => i.role === "side")!;
    assert.equal(side.name, "flatbreads");
    const meal = { ...base, id:"meal", recipeId:recipe.id, date:"2026-12-08", slot:"dinner" as const,
      selectedIngredientIds:alt, extraSideIngredients:[{ ...side, quantity:1 }] };
    const list = generateShoppingList([recipe], [meal], { ...seedState().settings, includeStaples:true }, {}, {}, []);
    assert.deepEqual(list.map(i => [i.name,i.quantity]).sort(), [["carrot",0.5],["flatbread",1],["noodle",50],["tofu",200]].sort());
    assert.equal(recipe.ingredients[1].originalLine, "400g chicken or tofu");
    const anotherDinner = { ...meal, id:"second", shoppingInclusions:{ [alt[1]]:false } };
    const twoDinners = generateShoppingList([recipe], [meal, anotherDinner], { ...seedState().settings, includeStaples:true }, {}, {}, []);
    assert.equal(twoDinners.find(i => i.name === "noodle")?.quantity, 50);
    assert.equal(twoDinners.find(i => i.name === "tofu")?.quantity, 400);
  }
});
test("a simple serving suggestion is optional and never doubles a listed ingredient", () => {
  const source = "Dinner\n2 chicken breasts or thighs\nTo serve\nnaan\nMethod\nRoast. Serve with rice or naan.";
  const rows = parseRecipeText(source, "paste").ingredients;
  assert.deepEqual(rows.map(i => [i.name, i.role]), [["chicken breasts","optional"],["chicken thighs","optional"],["naan","side"],["rice","side"]]);
  assert.equal(rows[2].choiceGroup, rows[3].choiceGroup);
});
test("draft archive round trips source and changes without overwriting other drafts or accounts", () => {
  const record: SavedRecipeDraft = { draft: draft(), editingRecipeId: null, tagInput: "test", importMode: "paste", importText: "source", importUrl: "", photoRawText: "", savedAt: "2026-11-23" };
  const second = { ...record, draft: { ...record.draft, id: "another" } };
  const records = upsertDraftArchive(upsertDraftArchive([], record), second);
  assert.equal(upsertDraftArchive(records, { ...record, tagInput: "changed" }).length, 2);
  assert.equal(JSON.stringify(readDraftArchive(JSON.stringify(records))), JSON.stringify(records));
  assert.notEqual(draftStorageKey("account:a"), draftStorageKey("account:b"));
  assert.throws(() => readDraftArchive("{}"));
});
