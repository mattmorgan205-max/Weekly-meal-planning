const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const base = process.env.TEST_URL || "http://127.0.0.1:3012";
const urls = ["roasted-peppers", "unavailable", "green-soup"].map(slug => "https://recipes.example.org/" + slug);

// Use Playwright Chromium (playwright install chromium) for unpacked extensions.
async function testDesktopSender() {
  const extension = fs.mkdtempSync(path.join(os.tmpdir(), "weekwise-test-sender-"));
  const destination = new URL("/", base).href;
  assert.ok(["127.0.0.1", "localhost"].includes(new URL(base).hostname));
  // Point only the test copy at localhost, including cold starts from the worker.
  for (const file of ["manifest.json", "background.js", "inbox.js", "popup.html", "popup.js"]) {
    const source = fs.readFileSync(path.resolve(__dirname, "../extension/recipe-sender", file), "utf8");
    const target = file === "manifest.json" ? "http://" + new URL(base).hostname + "/" : destination;
    fs.writeFileSync(path.join(extension, file), source.replaceAll("https://weekly-meal-planning-alpha.vercel.app/", target));
  }
  const context = await chromium.launchPersistentContext("", {
    channel: "chromium", headless: true,
    args: ["--disable-extensions-except=" + extension, "--load-extension=" + extension]
  });
  try {
    const worker = context.serviceWorkers()[0] || await context.waitForEvent("serviceworker");
    const errors = [];
    context.on("page", page => page.on("pageerror", e => errors.push(e.message)));
    await context.route(/^https?:/, async route => {
      const url = route.request().url();
      if (url.startsWith("https://recipes.example.org/")) return route.fulfill({ body: "<title>Test recipe</title>", contentType: "text/html" });
      if (!url.startsWith(destination)) return route.abort();
      if (url.includes("/api/import/")) { errors.push("Imported before review"); return route.abort(); }
      await route.continue();
    });
    for (const url of [urls[0], urls[0] + "?utm_source=test", urls[2], urls[1]]) {
      await (await context.newPage()).goto(url);
    }
    async function popupFor(selected) {
      // Open the real popup document in a background tab so the selection is intact.
      const opening = context.waitForEvent("page");
      await worker.evaluate(async selected => {
        const tabs = await chrome.tabs.query({ currentWindow: true });
        const indices = tabs.filter(tab => selected.includes(tab.url)).map(tab => tab.index);
        await chrome.tabs.highlight({ tabs: indices });
        await chrome.tabs.create({ url: chrome.runtime.getURL("popup.html"), active: false });
      }, selected);
      const popup = await opening;
      await popup.getByText(/pages? selected/).waitFor();
      return popup;
    }
    const activeUrl = () => worker.evaluate(async () => (await chrome.tabs.query({ active: true, currentWindow: true }))[0].url);
    const first = await popupFor([urls[0], urls[0] + "?utm_source=test", urls[2]]);
    const transient = context.waitForEvent("page").then(page => page.waitForEvent("close"));
    await first.getByRole("button", { name: "Just send" }).click();
    await first.getByText(/Added 2 links/).waitFor();
    await transient;
    assert.equal(await activeUrl(), urls[0]);
    await first.close();
    const existing = await context.newPage();
    await existing.goto(destination);
    await existing.getByRole("button", {name: "Planner", exact: true}).first().click();
    const repeat = await popupFor([urls[0]]);
    await repeat.getByRole("button", {name: "Just send"}).click();
    await repeat.getByText(/1 link already in this browser's signed-out inbox/).waitFor();
    assert.equal(await activeUrl(), urls[0]);
    await existing.getByRole("heading", {name: "Weekly planner"}).waitFor();
    await repeat.close();
    const open = await popupFor([urls[1]]);
    await open.getByRole("button", {name: "Send and open Weekwise"}).click();
    await existing.getByRole("button", {name: "Hide links"}).waitFor();
    assert.equal(await activeUrl(), destination);
    assert.equal(await existing.locator(".inbox-incoming").count(), 0);
    const received = await existing.locator(".inbox-links a").evaluateAll(links => links.map(link => link.href));
    assert.deepEqual(received.sort(), [...urls].sort());
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
    fs.rmSync(extension, { recursive: true, force: true });
  }
}

(async () => {
  const browser = await chromium.launch({ channel: "chromium" });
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
    // A paired shortcut has already delivered the batch before navigating.
    await phone.getByRole("button", { name: "Planner", exact: true }).filter({visible:true}).first().click();
    await phone.goto(base + "/#recipe-inbox");
    await phone.getByRole("button", { name: "Review batch" }).waitFor();
    assert.equal(new URL(phone.url()).hash, "");
    assert.equal(await phone.locator(".inbox-incoming").count(), 0);
    assert.deepEqual(reads, []);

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
    await phone.getByRole("button", { name: "Hide links" }).waitFor();
    await phone.locator(".inbox-links li").filter({ hasText: "unavailable" }).waitFor();
    assert.equal(await phone.locator(".inbox-links li").count(), 1);
    await page.reload();
    await page.getByRole("button", { name: "Hide links" }).waitFor();
    assert.equal(await page.locator(".inbox-links li").count(), 1);
    await page.getByTitle(/Remove .* from inbox/).click();
    assert.equal(await page.getByRole("button", { name: "Review batch" }).count(), 0);
    assert.deepEqual(errors, []);
    const manifest = await (await context.request.get(base + "/manifest.json")).json();
    assert.equal(manifest.share_target.params.url, "share-url");
    for (const asset of ["/Send%20to%20Weekwise.shortcut", "/weekwise-recipe-sender.zip", "/icons/icon-192.png", "/icons/icon-512.png"]) {
      assert.equal((await context.request.get(base + asset)).status(), 200, asset);
    }
    await testDesktopSender();
    console.log("Passed: native share formats, desktop sender, downloads, deduplication, deferred import, persistence, save-next, skip, cross-tab updates and mobile width.");
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
