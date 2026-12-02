const assert = require("node:assert/strict");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({ viewport: { width: 1380, height: 888 } });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.addInitScript(() => {
      const start = "2026-12-01";
      const recipes = ["samphire", "samphire", "samphire", "salsify"].map((name, i) => ({
        id: "fixture-" + i, title: "Test dinner " + i, servings: 2, createdAt: start, updatedAt: start,
        mealTypes: ["dinner"], tags: [], ingredients: [{ id: "i" + i, name, quantity: 200, unit: "g", category: "Produce" }],
        instructions: ["Cook test dinner " + i]
      }));
      localStorage.setItem("weekwise-meal-planner-v1", JSON.stringify({ recipes, plannedMeals: [], useUpIngredients: ["samphire, salsify"],
        guidedShop: { id: "test", startDate: start, endDate: "2026-12-07", step: 1, excludedRecipeIds: [], supplyChecks: {}, basketChecks: {}, method: "checklist" } }));
      sessionStorage.setItem("weekwise.activeView", "guided");
    });
    await page.goto(process.env.TEST_URL || "http://127.0.0.1:3012");
    const group = page.getByRole("group", { name: "Matching meals" });
    const prev = group.getByRole("button", { name: "Previous combinations" }), next = group.getByRole("button", { name: "Next combinations" });
    const titles = group.locator(".use-up-recipe-title");
    await titles.first().waitFor();
    const firstPage = await titles.allTextContents();
    assert.ok(await prev.isDisabled());
    await next.focus(); await page.keyboard.press("Enter");
    const secondPage = await titles.allTextContents(); assert.notDeepEqual(secondPage, firstPage);
    await page.keyboard.press("ArrowLeft"); assert.deepEqual(await titles.allTextContents(), firstPage);
    await page.keyboard.press("ArrowRight"); assert.deepEqual(await titles.allTextContents(), secondPage);
    const selection = group.getByRole("checkbox").first();
    await selection.check();
    const title = await titles.first().textContent(), dialog = page.getByRole("dialog", { name: title, exact: true });
    await titles.first().focus(); await page.keyboard.press("Enter");
    await dialog.getByRole("heading", { name: "Ingredients" }).waitFor();
    await dialog.getByRole("heading", { name: "Method" }).waitFor();
    await page.keyboard.press("Escape"); await dialog.waitFor({ state: "detached" });
    assert.ok(await selection.isChecked()); assert.deepEqual(await titles.allTextContents(), secondPage);
    assert.ok(await titles.first().evaluate(el => el === document.activeElement));
    for (let i = 0; i < 10 && await next.isEnabled(); i++) await next.click();
    assert.ok(await next.isDisabled()); assert.ok(await prev.isEnabled());
    await prev.click();
    await page.setViewportSize({ width: 390, height: 844 });
    await titles.first().click(); const mobileDialog = page.getByRole("dialog");
    await mobileDialog.getByRole("button", { name: "Close", exact: true }).click();
    await mobileDialog.waitFor({ state: "detached" });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.equal(await page.locator(".meal-calendar-title").count(), 0);
    assert.deepEqual(errors, []);
    console.log("Guided combination pagination, recipe details, keyboard focus and mobile layout passed.");
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
