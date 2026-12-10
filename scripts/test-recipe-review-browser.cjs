const assert = require("node:assert/strict");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");

(async () => {
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || "chromium" });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const button = name => page.getByRole("button", { name, exact: true });
    const selected = name => button(name).and(page.locator('[aria-pressed="true"]')).waitFor();
    const rows = page.locator(".ingredient-row:visible");
    await page.goto(process.env.TEST_URL || "http://127.0.0.1:3012");
    await button("Add recipe").click();
    await button("Blank recipe").click();
    await selected("All ingredients (1)");
    assert.equal(await page.locator('.recipe-issues, [data-review="true"]').count(), 0);
    await page.getByLabel("Recipe name", { exact: true }).fill("Soup");
    assert.equal(await page.locator(".recipe-issues").count(), 0);
    await button("Save recipe").click();
    await page.getByText(/Required: Ingredient name is missing/).waitFor();
    assert.equal(await button("Save recipe").isDisabled(), true);
    await button("Blank recipe").click();
    await page.locator(".recipe-issues").waitFor({ state: "hidden" });
    await button("Paste").click();
    async function extract(lines) {
      await page.getByLabel("Recipe text").fill(["Noodle bowl", "Serves 2", "Ingredients", ...lines, "Method", "Combine."].join("\n"));
      await button("Extract to review").click();
    }
    await extract(["200g egg noodles", "2 tbsp fish sauce"]);
    await selected("All ingredients (2)");
    assert.equal(await rows.count(), 2);
    await extract(["200g egg noodles", "2 tbsp soy sauce, preferably low sodium", "200g tofu, pressed"]);
    await selected("Needs checking (2)");
    assert.equal(await rows.count(), 2);
    const shopping = page.locator('[aria-label="Shopping name"][data-review="true"]');
    await shopping.fill("low sodium soy sauce");
    await page.keyboard.press("Tab");
    await selected("Needs checking (1)");
    await page.locator('[aria-label="Category"][data-review="true"]').selectOption("Pantry");
    await selected("All ingredients (3)");
    assert.equal(await rows.count(), 3);
    assert.equal(await page.locator('[aria-label="Shopping name"]').nth(1).inputValue(), "low sodium soy sauce");
    await extract(["200g egg noodles", "2 tbsp fish sauce"]);
    await button("Save recipe").click();
    async function editBowl() {
      await button("Noodle bowl").click();
      await page.getByRole("dialog").getByRole("button", { name: "Edit", exact: true }).click();
      await button("Update recipe").waitFor();
    }
    await editBowl();
    const sauce = rows.filter({ has: page.locator('input[aria-label="Ingredient"][value="fish sauce"]') });
    const category = sauce.getByLabel("Category", { exact: true });
    await category.selectOption("Other");
    await page.locator("details.recipe-issues").getByRole("button", { name: "Apply: Pantry", exact: true }).click();
    assert.equal(await category.inputValue(), "Pantry");
    await category.selectOption("Other");
    await sauce.getByRole("button", { name: "Apply: Pantry", exact: true }).click();
    assert.equal(await category.inputValue(), "Pantry");
    await category.selectOption("Other");
    await button("Update recipe").click();
    const confirm = page.getByRole("dialog");
    await confirm.getByRole("button", { name: "Apply: Pantry", exact: true }).click();
    await confirm.getByRole("heading", { name: "Review complete" }).waitFor();
    await confirm.getByRole("button", { name: "Update recipe", exact: true }).click();
    await editBowl();
    assert.equal(await category.inputValue(), "Pantry");
    assert.equal(await sauce.getByLabel("Quantity", { exact: true }).inputValue(), "2");
    assert.deepEqual(errors, []);
    console.log("Passed: blank draft, save validation, clean import and one-click corrections in a saved recipe.");
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
