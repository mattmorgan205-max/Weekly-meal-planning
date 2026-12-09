const assert = require("node:assert/strict");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({ viewport: { width: 1380, height: 888 } });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.addInitScript(() => {
      const key = "weekwise-meal-planner-v1";
      if (localStorage.getItem(key)) return;
      const date = "2026-12-08";
      const recipe = {
        id: "options-test", title: "Fixture curry", createdAt: date, updatedAt: date, servings: 4, tags: [], mealTypes: ["dinner"],
        instructions: ["Cook until tender."],
        ingredients: ["chicken", "tofu", "rice", "noodles", "flatbread"].map((name, index) => ({
          id: name, name, quantity: index === 4 ? 4 : 200, unit: index === 4 ? "item" : "g", category: "Other",
          role: index === 4 ? "side" : "optional", choiceGroup: index < 2 ? "Protein" : index < 4 ? "Grain" : undefined
        }))
      };
      const legacy = { ...recipe, id:"legacy", title:"Edited legacy soup", favorite:true, notes:"Personal note",
        ingredients:[{ id:"legacy-grain", name:"rice or noodles", quantity:180, unit:"g", category:"Pantry", originalLine:"200g rice or noodles" }],
        instructions:["Simmer. Serve with naan."] };
      localStorage.setItem(key, JSON.stringify({ recipes:[recipe, legacy],
        plannedMeals:[{ id:"planned-test", recipeId:recipe.id, date, slot:"dinner", peopleCount:2, portionSource:"manual" },
          { id:"planned-old", recipeId:legacy.id, date:"2026-12-09", slot:"dinner", peopleCount:2, portionSource:"manual" }],
        guidedShop:{ id:"test", startDate:date, endDate:"2026-12-14", step:1, excludedRecipeIds:[], supplyChecks:{}, basketChecks:{}, method:"checklist" } }));
      sessionStorage.setItem("weekwise.activeView", "guided");
    });
    await page.goto(process.env.TEST_URL || "http://127.0.0.1:3015");
    const legacyOptions = page.getByRole("button", { name:"Meal options for Edited legacy soup" });
    await legacyOptions.click();
    const legacyDialog = page.getByRole("dialog", { name:"Edited legacy soup" });
    await legacyDialog.getByLabel("rice / noodles").selectOption({ label:"noodles" });
    await legacyDialog.getByLabel("Add optional side").selectOption({ label:"naan" });
    await legacyDialog.getByRole("button", { name:"Done" }).click();
    const options = page.getByRole("button", { name:"Meal options for Fixture curry" });
    await options.click();
    const dialog = page.getByRole("dialog", { name:"Fixture curry" });
    assert.equal(await dialog.getByLabel("Protein").inputValue(), "chicken");
    await dialog.getByLabel("Protein").selectOption("tofu");
    await dialog.getByLabel("Grain").selectOption("noodles");
    await dialog.getByLabel("Add optional side").selectOption("flatbread");
    await dialog.getByText("Exclude from shopping list", { exact:true }).click();
    await dialog.getByRole("checkbox", { name:"noodles" }).check();
    await dialog.getByRole("button", { name:"Done" }).click();
    await page.waitForFunction(() => {
      const state = JSON.parse(localStorage.getItem("weekwise-meal-planner-v1"));
      const meal = state.plannedMeals.find(m => m.id === "planned-test");
      return meal?.selectedIngredientIds?.includes("tofu") && meal.extraSideIngredients?.[0]?.quantity === 2 && meal.shoppingInclusions?.noodles === false;
    });
    await page.reload();
    await page.setViewportSize({ width:390, height:844 });
    await legacyOptions.click();
    assert.equal(await legacyDialog.getByLabel("rice / noodles").locator("option:checked").textContent(), "noodles");
    await legacyDialog.getByRole("button", { name:"Remove side: naan" }).waitFor();
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("weekwise-meal-planner-v1")).recipes.find(r => r.id === "legacy"));
    assert.deepEqual(saved.ingredients.map(i => i.quantity), [180,180,undefined]);
    assert.equal(saved.notes, "Personal note");
    assert.equal(saved.favorite, true);
    await legacyDialog.getByRole("button", { name:"Done" }).click();
    await options.click();
    assert.equal(await dialog.getByLabel("Protein").inputValue(), "tofu");
    assert.equal(await dialog.getByLabel("Grain").inputValue(), "noodles");
    assert.ok(await dialog.evaluate(el => { const r = el.getBoundingClientRect(); return r.x >= 0 && r.right <= innerWidth; }));
    await dialog.getByRole("button", { name:"Remove side: flatbread" }).click();
    await page.keyboard.press("Escape"); await dialog.waitFor({ state:"detached" });
    await page.locator(".guided-steps button").filter({ hasText: "Snacks and extras" }).click();
    await page.getByRole("tab", { name:/Starters/ }).click();
    await page.getByRole("button", { name:"Add recipe to Starters" }).click();
    assert.equal(await page.getByLabel("Snacks and extras column").inputValue(), "Starters");
    assert.ok(await page.getByRole("button", { name:"Other", exact:true }).evaluate(el => el.classList.contains("active")));
    await page.getByRole("button", { name:"Paste", exact:true }).click();
    await page.getByLabel("Recipe text", { exact:true }).fill("Test bowl\nServes 4\nIngredients\n300g chicken or tofu\n50ml water\nMethod\nCook in boiling water.");
    await page.getByRole("button", { name:"Extract to review" }).click();
    await page.getByRole("button", { name:"All ingredients (3)" }).click();
    const row = page.locator(".ingredient-row").filter({ has:page.getByRole("textbox", { name:"Ingredient", exact:true }) }).last();
    const exclude = row.getByRole("checkbox", { name:"Exclude from shopping list" });
    assert.ok(!await exclude.isVisible());
    await row.locator("summary").click();
    assert.ok(await exclude.isChecked());
    await exclude.uncheck(); assert.ok(!await exclude.isChecked());
    assert.deepEqual(errors, []);
    console.log("Meal choices, shopping exclusions, mobile dialog, Starters and ingredient review passed.");
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
