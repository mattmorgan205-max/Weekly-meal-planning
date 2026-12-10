const assert = require("node:assert/strict");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    for (const width of [1366, 390, 320]) {
      const page = await browser.newPage({ viewport: { width, height: 800 }, hasTouch: width < 600 });
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await page.route(/^https:/, route => route.abort());
      await page.addInitScript(({ width }) => {
        const now = new Date();
        const date = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
        const recipe = {
          id: "curry", title: "Chickpea curry", servings: 4, mealTypes: ["dinner"], tags: [],
          createdAt: date, updatedAt: date, instructions: ["Soften the onion.", "Stir in the chickpeas and simmer.", "Serve with rice."],
          ingredients: [{ id: "beans", name: "chickpeas", quantity: 2, unit: "can", packSize: 400, packUnit: "g", category: "Pantry",
            originalLine: "2 x 400g tins of chickpeas", note: "2 x 400g tins of chickpeas" },
            { id: "naan", name: "naan", quantity: 2, unit: "item", role: "side", category: "Bakery" }]
        };
        const meal = { id: "dinner", date, slot: "dinner", recipeId: recipe.id, peopleCount: 2, portionSource: "manual",
          extraSideIngredients: [{ id: "rice", name: "rice", quantity: 80, unit: "g", category: "Pantry", note: "Rinse before cooking" }] };
        localStorage.setItem("weekwise-meal-planner-v1", JSON.stringify({ recipes: [recipe], plannedMeals: [meal] }));
        sessionStorage.setItem("weekwise.activeView", "planner");
        const mock = window.locks = { requests: 0, releases: 0, deny: false, last: null };
        Object.defineProperty(navigator, "wakeLock", { value: width === 320 ? undefined : { async request(type) {
          if (type !== "screen") throw Error("Wrong lock");
          mock.requests++;
          if (mock.deny) throw Error("Power saver");
          const sentinel = mock.last = Object.assign(new EventTarget(), { released: false, async release() {
            if (!this.released) { this.released = true; mock.releases++; this.dispatchEvent(new Event("release")); }
          } });
          return sentinel;
        } } });
      }, { width });
      await page.goto(process.env.TEST_URL || "http://127.0.0.1:3020");
      const trigger = page.locator(width > 600 ? ".meal-card-main:visible" : ".mobile-overview-meal:visible")
        .filter({ hasText: "Chickpea curry" });
      await trigger.click();
      const dialog = page.getByRole("dialog", { name: "Chickpea curry" });
      const wake = dialog.getByRole("switch", { name: "Keep screen awake" });
      const cook = dialog.getByRole("button", { name: "Cook", exact: true });
      await dialog.getByText("2 planned portions", { exact: true }).waitFor();
      await dialog.getByRole("heading", { name: "Your rating" }).waitFor();
      assert.equal(await wake.count(), 0);
      await cook.click();
      const ingredients = dialog.getByRole("region", { name: "Ingredients" });
      assert.equal(await ingredients.getByRole("checkbox").count(), 0);
      assert.deepEqual(await ingredients.getByRole("listitem").allTextContents(), [
        "1 can (400 g each) chickpeas", "80 g rice · side · Rinse before cooking"
      ]);
      const steps = dialog.getByRole("region", { name: "Method" }).getByRole("list").getByRole("button");
      async function currentStep(index) {
        const text = ["Soften the onion.", "Stir in the chickpeas and simmer.", "Serve with rice."];
        await dialog.getByText("Step " + (index + 1) + " of 3").waitFor();
        assert.equal(await steps.count(), text.length);
        for (let n = 0; n < text.length; n++) {
          assert(await steps.nth(n).isVisible());
          assert.equal(await steps.nth(n).getAttribute("aria-label"), `Step ${n + 1}: ${text[n]}`);
          assert.equal(await steps.nth(n).getAttribute("aria-current"), n === index ? "step" : null);
        }
      }
      await currentStep(0);
      if (width < 600) await steps.last().tap();
      else await steps.last().click();
      await currentStep(2);
      assert(await dialog.getByRole("button", { name: "Finish cooking" }).isVisible());
      await dialog.getByRole("button", { name: "Previous step" }).click();
      await currentStep(1);
      await steps.first().press("Space");
      await currentStep(0);
      await dialog.getByRole("button", { name: "Next step" }).click();
      await currentStep(1);
      assert.equal(await page.evaluate(() => window.locks.requests), 0);
      if (width === 320) {
        assert(await wake.isDisabled());
        await dialog.getByText(/isn't available in this browser/).waitFor();
      } else {
        await wake.check();
        await page.waitForFunction(() => window.locks.requests === 1);
        await page.evaluate(() => {
          Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
          document.dispatchEvent(new Event("visibilitychange"));
        });
        await page.waitForFunction(() => window.locks.releases === 1);
        await page.evaluate(() => {
          delete document.visibilityState;
          document.dispatchEvent(new Event("visibilitychange"));
        });
        await page.waitForFunction(() => window.locks.requests === 2);
        await wake.uncheck();
        await page.waitForFunction(() => window.locks.releases === 2);
        await page.evaluate(() => { window.locks.deny = true; });
        await wake.click();
        await dialog.getByText(/couldn't keep the screen awake/).waitFor();
        assert(!await wake.isChecked());
        await page.evaluate(() => { window.locks.deny = false; });
        await wake.check();
        await page.evaluate(() => window.locks.last.release());
        await dialog.getByText(/device released the screen/).waitFor();
        await wake.check();
      }
      assert(await dialog.locator(".modal-panel").evaluate(el => el.scrollWidth <= el.clientWidth + 1));
      if (process.env.COOK_SCREENSHOTS) await dialog.screenshot({ path: "/tmp/weekwise-cooking-" + width + ".png" });
      await dialog.getByRole("button", { name: "Recipe details" }).click();
      await dialog.getByRole("heading", { name: "Your rating" }).waitFor();
      if (width !== 320) await page.waitForFunction(() => window.locks.last.released);
      await cook.click();
      await currentStep(1);
      await dialog.getByRole("button", { name: "Previous step" }).click();
      await currentStep(0);
      if (width !== 320) await wake.check();
      await dialog.getByRole("button", { name: "Next step" }).click();
      await dialog.getByRole("button", { name: "Next step" }).click();
      await currentStep(2);
      await dialog.getByRole("button", { name: "Finish cooking" }).click();
      await dialog.waitFor({ state: "detached" });
      if (width !== 320) await page.waitForFunction(() => window.locks.last.released);
      assert(await trigger.evaluate(el => el === document.activeElement));
      await trigger.click();
      await dialog.getByRole("heading", { name: "Your rating" }).waitFor();
      await cook.click();
      await currentStep(0);
      if (width !== 320) await wake.check();
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "detached" });
      if (width !== 320) await page.waitForFunction(() => window.locks.last.released);
      assert.deepEqual(errors, []);
      await page.close();
      console.log("Cooking view passed at " + width + "px.");
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
