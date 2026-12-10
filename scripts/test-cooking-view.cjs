const assert = require("node:assert/strict");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    for (const width of [1366, 390, 320]) {
      const page = await browser.newPage({ viewport: { width, height: width === 320 ? 568 : 800 }, hasTouch: width < 600 });
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await page.route(/^https:/, route => route.abort());
      await page.addInitScript(({ width }) => {
        const now = new Date();
        const date = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
        const recipe = {
          id: "curry", title: "Chickpea curry", servings: 4, mealTypes: ["dinner"], tags: ["vegetarian"], prepMinutes: 10, cookMinutes: 20,
          createdAt: date, updatedAt: date, instructions: ["Soften the onion.", "Stir in the chickpeas and simmer.", "Serve with rice."],
          ingredients: [{ id: "beans", name: "chickpeas", quantity: 2, unit: "can", packSize: 400, packUnit: "g", category: "Pantry",
            originalLine: "2 x 400g tins of chickpeas", note: "2 x 400g tins of chickpeas" },
            { id: "naan", name: "naan", quantity: 2, unit: "item", role: "side", category: "Bakery" }]
        };
        const meal = { id: "dinner", date, slot: "dinner", recipeId: recipe.id, peopleCount: 2, portionSource: "manual",
          extraSideIngredients: [{ id: "rice", name: "rice", quantity: 80, unit: "g", category: "Pantry", note: "Rinse before cooking" }] };
        const soup = { ...recipe, id: "soup", title: "Lentil soup" };
        const pie = { ...recipe, id: "pie", title: "Sweet potato and lentil pie" };
        const monday = new Date(now);
        monday.setDate(now.getDate() - (now.getDay() + 6) % 7);
        const plannedMeals = [];
        for (let n = 0; n < 7; n++) {
          const day = new Date(monday);
          day.setDate(monday.getDate() + n);
          const key = [day.getFullYear(), String(day.getMonth() + 1).padStart(2, "0"), String(day.getDate()).padStart(2, "0")].join("-");
          plannedMeals.push(key === date ? meal : { ...meal, id: "d" + n, date: key, recipeId: pie.id },
            { ...meal, id: "l" + n, date: key, slot: "lunch", recipeId: soup.id });
        }
        localStorage.setItem("weekwise-meal-planner-v1", JSON.stringify({ recipes: [recipe, soup, pie], plannedMeals }));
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
      if (width < 600) {
        const planner = page.getByRole("region", { name: "Mobile meal planner" });
        const days = planner.locator(".mobile-overview-day");
        await planner.getByRole("button", { name: /Lunch Lentil soup/i }).first().waitFor();
        assert.equal(await days.count(), 7);
        for (const day of await days.all()) assert.deepEqual(await day.locator(".mobile-overview-meal em").allTextContents(), ["Lunch", "Dinner"]);
        assert.deepEqual(await days.locator(".mobile-overview-date strong").allTextContents(), ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
        assert(await days.last().evaluate(el => el.getBoundingClientRect().bottom <= document.querySelector(".sidebar").getBoundingClientRect().top));
        assert.equal(await planner.getByRole("button", { name: /Auto-plan|Use up food|14 days/i }).count(), 0);
        const range = planner.locator(".mobile-range-title");
        const thisWeek = await range.innerText();
        const mondayDate = Number(await days.first().locator(".mobile-overview-date b").innerText());
        await planner.getByRole("button", { name: "Next week" }).click();
        assert.notEqual(await range.innerText(), thisWeek);
        const expectedMonday = new Date();
        expectedMonday.setDate(expectedMonday.getDate() + 7 - (expectedMonday.getDay() + 6) % 7);
        assert.equal(Number(await days.first().locator(".mobile-overview-date b").innerText()), expectedMonday.getDate());
        assert.equal(await days.count(), 7);
        await planner.getByRole("button", { name: "Previous week" }).click();
        assert.equal(await range.innerText(), thisWeek);
        assert.equal(Number(await days.first().locator(".mobile-overview-date b").innerText()), mondayDate);
        await days.last().getByRole("button", { name: /^Edit / }).click();
        assert.equal(await planner.locator(".mobile-date-strip button").count(), 7);
        await planner.getByRole("button", { name: "Week overview" }).click();
        if (process.env.COOK_SCREENSHOTS) await page.screenshot({path: "/tmp/weekwise-planner-" + width + ".png"});
      }
      const trigger = page.locator(width > 600 ? ".meal-card-main:visible" : ".mobile-overview-meal:visible")
        .filter({ hasText: "Chickpea curry" });
      await trigger.click();
      const dialog = page.getByRole("dialog", { name: "Chickpea curry" });
      const wake = dialog.getByRole("switch", { name: "Keep screen awake" });
      const cook = dialog.getByRole("button", { name: "Cook", exact: true });
      await dialog.getByText("2 planned portions", { exact: true }).waitFor();
      await dialog.getByText("30 mins total", { exact: true }).waitFor();
      async function checkDetails() {
        const edit = dialog.getByRole("button", { name: "Edit", exact: true });
        const cookBox = await cook.boundingBox();
        const editBox = await edit.boundingBox();
        assert(cookBox && editBox && editBox.x > cookBox.x && Math.abs(editBox.y - cookBox.y) < 2);
        assert.deepEqual(await dialog.getByRole("heading", { level: 3 }).allTextContents(), ["Your rating", "Ingredients", "Method"]);
        assert.match(await dialog.locator(".ingredient-list").innerText(), /1 can \(400 g each\) chickpeas/);
        assert.equal(await dialog.locator(".method-list li").first().innerText(), "Soften the onion.");
        if (width < 600) {
          const more = dialog.locator("summary", { hasText: "More recipe details" });
          await more.waitFor();
          assert(!await dialog.locator(".tag-row").isVisible());
          await more.click();
          assert(await dialog.locator(".tag-row").isVisible());
          await more.click();
        }
      }
      await checkDetails();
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
      await checkDetails();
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
      await checkDetails();
      await cook.click();
      await currentStep(0);
      if (width !== 320) await wake.check();
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "detached" });
      if (width !== 320) await page.waitForFunction(() => window.locks.last.released);
      await trigger.click();
      await dialog.getByRole("button", { name: "Edit", exact: true }).click();
      const recipeName = page.getByRole("textbox", { name: "Recipe name", exact: true });
      await recipeName.waitFor();
      assert.equal(await recipeName.inputValue(), "Chickpea curry");
      assert.deepEqual(errors, []);
      await page.close();
      console.log("Cooking view passed at " + width + "px.");
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
