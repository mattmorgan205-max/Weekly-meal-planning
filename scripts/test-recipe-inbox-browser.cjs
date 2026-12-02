const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const path = require("node:path");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const base = process.env.TEST_URL || "http://127.0.0.1:3012";
const urls = ["roasted-peppers", "unavailable", "green-soup"].map(slug => "https://recipes.example.org/" + slug);

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    const errors = [], reads = [];
    page.on("pageerror", e => errors.push(e.message));
    await context.route("**/api/import/url", async route => {
      const { url } = route.request().postDataJSON();
      reads.push(url);
      if (url === urls[1]) return route.fulfill({ status: 422, json: { error: "Test page unavailable" } });
      const title = url === urls[0] ? "Roasted peppers" : "Green soup";
      await route.fulfill({ json: { id: "fixture-" + reads.length, title, servings: 2, mealTypes: ["dinner"], tags: [], sourceUrl: url, importedFrom: "url", warnings: [],
        ingredients: [{ id: "pepper", name: "red pepper", quantity: 100, unit: "g", category: "Produce" }], instructions: ["Roast until tender."] } });
    });
    const native = new URL(base);
    native.searchParams.set("share-text", urls[0] + "?utm_source=test\n" + urls[1] + "\n" + urls[2]);
    native.searchParams.set("share-url", urls[0]);
    await page.goto(native.href);
    await page.getByRole("button", { name: "Add 3 links to inbox" }).click();
    assert.equal(new URL(page.url()).search, "");
    await page.reload();
    await page.getByRole("button", { name: "Review batch" }).waitFor();
    assert.deepEqual(reads, []);

    const phone = await context.newPage();
    await phone.setViewportSize({ width: 390, height: 844 });
    await phone.goto(base + "/#share=" + encodeURIComponent(urls.join("\n")));
    await phone.getByText("(already in inbox)", { exact: false }).first().waitFor();
    assert.equal(await phone.getByRole("button", { name: /Add .* to inbox/ }).count(), 0);
    assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await phone.getByRole("button", { name: "Done", exact: true }).click();

    await page.getByRole("button", { name: "Review batch" }).click();
    // Device storage does not promise enumeration order; review whichever page is next.
    for (let i = 0; i < 3; i++) {
      await page.getByText(`Reviewing ${i + 1} of 3`, { exact: true }).waitFor();
      const url = await page.locator(".inbox-progress a").getAttribute("href");
      if (url === urls[1]) {
        await page.getByText("This page could not be read.", { exact: false }).first().waitFor();
        await page.getByRole("button", { name: "Skip for now" }).click();
      } else {
        const save = page.getByRole("button", { name: i < 2 ? "Save and review next" : "Save recipe", exact: true });
        await save.click();
        const confirmation = page.getByRole("dialog");
        if (await confirmation.count()) await confirmation.getByRole("button", {name: /save/i}).last().click();
      }
    }
    await page.getByRole("button", { name: "Review batch" }).waitFor();
    assert.equal(reads.length, 3);
    await phone.getByRole("button", { name: "Show links" }).click();
    await phone.locator(".inbox-links li").filter({ hasText: "unavailable" }).waitFor();
    assert.equal(await phone.locator(".inbox-links li").count(), 1);
    await page.reload();
    await page.getByRole("button", { name: "Show links" }).click();
    assert.equal(await page.locator(".inbox-links li").count(), 1);
    await page.getByTitle(/Remove .* from inbox/).click();
    assert.equal(await page.getByRole("button", { name: "Review batch" }).count(), 0);
    assert.deepEqual(errors, []);
    const manifest = await (await context.request.get(base + "/manifest.json")).json();
    assert.equal(manifest.share_target.params.url, "share-url");
    for (const asset of ["/Send%20to%20Weekwise.shortcut", "/weekwise-recipe-sender.zip", "/icons/icon-192.png", "/icons/icon-512.png"]) {
      assert.equal((await context.request.get(base + asset)).status(), 200, asset);
    }
    const popup = await context.newPage();
    await popup.addInitScript(tabs => {
      window.chrome ??= {};
      window.chrome.tabs = {
        query: async filter => { window.tabFilter = filter; return tabs; },
        create: async ({ url }) => { window.sentUrl = url; }
      };
      window.close = () => {};
    }, [...urls, urls[0], "chrome://extensions"].map(url => ({url})));
    await popup.goto(pathToFileURL(path.resolve(__dirname, "../extension/recipe-sender/popup.html")).href);
    await popup.getByRole("button", {name: "Open Weekwise inbox"}).click();
    assert.deepEqual(await popup.evaluate(() => window.tabFilter), {currentWindow:true, highlighted:true});
    const sent = new URL(await popup.evaluate(() => window.sentUrl));
    assert.deepEqual(decodeURIComponent(sent.hash.slice(7)).split("\n"), urls);
    console.log("Passed: native share formats, desktop sender, downloads, deduplication, deferred import, persistence, save-next, skip, cross-tab updates and mobile width.");
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
