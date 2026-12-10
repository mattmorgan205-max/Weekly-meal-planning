import test from "node:test";
import assert from "node:assert/strict";
import { draftFromOcrText, draftToRecipe, parseRecipeText } from "../lib/domain";
import { acknowledgeReviewIssues, ingredientReviewFields, reviewRecipe } from "../lib/recipe-review";
import { acceptSuggestion, applyVerification, parseFindings, verificationInput, type Finding } from "../lib/recipe-verification";
import { flash, lite, parseInput, verificationCost, verifyWithGemini, type Ledger } from "../lib/gemini-verifier";

const draft = parseRecipeText("Supper\nServes 2\nIngredients\n2 eggs lightly beaten\n1 tbsp fish sauce\nMethod\nStir.", "paste");
draft.ingredients[0].canonicalName = "eggs lightly beaten";
draft.ingredients[1].category = "Meat & Fish";
const input = verificationInput(draft);
const name: Finding = { row: 0, field: "canonicalName", quote: "eggs lightly beaten", certain: true, suggestion: "eggs" };
const aisle: Finding = { row: 1, field: "category", quote: "fish sauce", certain: true, suggestion: "Pantry" };
const amount: Finding = { ...name, field: "quantity", suggestion: "3", certain: false };

test("only the recipe and source are sent; household edits and metadata stay out", () => {
  const payload = verificationInput({ ...draft, sourceUrl: "https://private.invalid", notes: "personal", inboxUrl: "inbox", mealImageUrl: "photo" });
  assert.deepEqual(payload, input);
  assert.deepEqual(parseInput(payload), payload);
  assert.throws(() => parseInput({ ...input, image: "https://untrusted.invalid/" }));
  assert.throws(() => parseInput({ ...input, source: "a".repeat(90000) }));
});

test("online OCR supplies Gemini with the preview and source, never the original HEIC or filename", () => {
  const text = "Tomato soup\nServes 4\nIngredients\n2 onions\n400g tomatoes\nMethod\nSimmer.";
  const image = "data:image/jpeg;base64,/9j/2Q==";
  const photo = { ...draftFromOcrText(text, "private.HEIC"), source: "private.HEIC", photoDataUrl: image };
  const check = parseInput(verificationInput(photo));
  assert.equal(check.image, image);
  assert.equal(check.source, text);
  assert.equal(check.recipe.ingredients.length, 2);
  assert(!JSON.stringify(check).includes("private.HEIC"));
  assert.equal(verificationInput({ ...photo, importedFrom: "paste" }).image, undefined);
  assert.throws(() => parseInput({ ...check, image: "data:image/heic;base64,AAAA" }));
  assert(!draftFromOcrText("Soup").warnings.some(w => w.includes("OCR fallback")));
});

test("evidence and allowed fields are checked before any changes", () => {
  const parse = (finding: Finding) => parseFindings({ uncertain: false, findings: [finding] }, input);
  assert.throws(() => parse({ ...aisle, row: 27 }));
  assert.throws(() => parse({ ...aisle, suggestion: "Cleaning" }));
  assert.throws(() => parse({ ...name, quote: "invented line" }));
  assert.throws(() => parse({ ...amount, suggestion: "-2" }));
  assert.equal(parse({ ...aisle, quote: name.quote }).findings[0].certain, false);
  assert.equal(parseFindings({ uncertain: false, findings: [aisle] }, { ...input, image: "photo", source: "" }).findings[0].certain, false);
});

test("normalises common URL import differences without discarding supported findings", () => {
  const unit = { ...aisle, field: "unit", suggestion: "tablespoons" };
  const result = parseFindings({ uncertain: false, findings: [
    { ...aisle, suggestion: "pantry" }, aisle, unit
  ] }, input);
  assert.deepEqual(result, { uncertain: false, findings: [aisle, { ...unit, suggestion: "tbsp" }] });
  const noValue = parseFindings({ uncertain: false, findings: [{ ...unit, suggestion: "" }] }, input);
  assert.equal(noValue.findings[0].certain, false);
});

test("unsupported or conflicting suggestions leave other evidence available for review only", () => {
  for (const bad of [[{ ...name, quote: "invented" }], [null], [name, { ...name, suggestion: "yolks" }, name]]) {
    const partial = parseFindings({ uncertain: false, findings: [...bad, aisle] }, input);
    assert.deepEqual(partial, { uncertain: true, findings: [aisle] });
    const checked = applyVerification(draft, draft, partial.findings, lite, partial.uncertain);
    assert.equal(checked.verification?.changes.length, 0);
    assert.equal(checked.verification?.notes.length, 1);
  }
});

test("all suggestions wait for confirmation and survive restoring a draft", () => {
  const result = parseFindings({ uncertain: false, findings: [name, aisle, amount] }, input);
  const checked = applyVerification(draft, draft, result.findings, lite);
  assert.deepEqual(checked.ingredients, draft.ingredients);
  assert.equal(checked.verification?.changes.length, 0);
  const restored = JSON.parse(JSON.stringify(checked));
  assert.equal(reviewRecipe(restored).filter(i => i.proposal).length, 3);
  const [shopping, category, quantity] = checked.verification!.notes;
  const first = acceptSuggestion(restored, shopping.key);
  assert.equal(first.ingredients[1].category, "Meat & Fish");
  const updated = acceptSuggestion(first, category.key);
  assert.equal(updated.ingredients[0].canonicalName, "eggs");
  assert.equal(updated.ingredients[1].category, "Pantry");
  assert.equal(updated.ingredients[0].quantity, 2);
  assert.equal(updated.verification?.notes.length, 1);
  const accepted = acceptSuggestion(updated, quantity.key);
  assert.equal(accepted.ingredients[0].quantity, 3);
  assert.equal(accepted.ingredients[0].originalLine, draft.ingredients[0].originalLine);
  assert.equal(acceptSuggestion(accepted, quantity.key), accepted);
  assert.equal("verification" in draftToRecipe(updated), false);
  const issues = reviewRecipe(updated);
  assert(ingredientReviewFields(issues, draft.ingredients[0].id).has("quantity"));
  assert(!reviewRecipe(acknowledgeReviewIssues(updated, issues)).some(i => i.key.startsWith("ai:")));
  assert(!reviewRecipe({ ...updated, ingredients: updated.ingredients.map(row => ({ ...row, quantity: 5 })) }).some(i => i.key.startsWith("ai:")));
});

test("keeping the original sticks when another field on that ingredient changes", () => {
  const checked = applyVerification(draft, draft, [name, amount], lite);
  const keep = reviewRecipe(checked).find(i => i.key.endsWith(":quantity"))!;
  const next = acceptSuggestion(acknowledgeReviewIssues(checked, [keep]), checked.verification!.notes[0].key);
  assert.equal(next.ingredients[0].quantity, 2);
  assert.equal(next.ingredients[0].canonicalName, "eggs");
  assert(!reviewRecipe(next).some(i => i.proposal));
});

test("recipe fields, units and shopping inclusion use editor value types", () => {
  const checked = applyVerification(draft, draft, [
    { ...amount, row: -1, field: "servings", suggestion: "6" },
    { ...amount, row: -1, field: "prepMinutes", suggestion: "15" },
    { ...amount, row: -1, field: "title", suggestion: "Egg supper" },
    { ...aisle, field: "unit", suggestion: "teaspoons" },
    { ...aisle, field: "shoppingIncluded", suggestion: "false" },
    { ...name, field: "role", suggestion: "side" }
  ], lite);
  const next = checked.verification!.notes.reduce((d, note) => acceptSuggestion(d, note.key), checked);
  assert.equal(next.servings, 6);
  assert.equal(next.title, "Egg supper");
  assert.equal(next.prepMinutes, 15);
  assert.equal(next.ingredients[1].unit, "tsp");
  assert.equal(next.ingredients[1].shoppingIncluded, false);
  assert.equal(next.ingredients[0].role, "side");
});

test("stale, malformed and destructive findings cannot be applied", () => {
  const checked = applyVerification(draft, draft, [amount], lite);
  const key = checked.verification!.notes[0].key;
  const edited = { ...checked, ingredients: checked.ingredients.map(i => ({ ...i, quantity: 9 })) };
  assert.equal(acceptSuggestion(edited, key), edited);
  const reordered = { ...checked, ingredients: [...checked.ingredients].reverse() };
  assert.equal(acceptSuggestion(reordered, key).ingredients[1].quantity, 3);
  const removed = { ...checked, ingredients: checked.ingredients.slice(1) };
  assert.equal(acceptSuggestion(removed, key), removed);
  for (const finding of [
    { ...amount, suggestion: "-3" }, { ...name, suggestion: "" },
    { ...aisle, suggestion: "not a category" }, { ...name, field: "duplicate", suggestion: "remove row" },
    { ...name, row: -1, field: "method", suggestion: "replace all steps" },
    { ...name, row: -1, field: "servings", suggestion: "0" }
  ] as Finding[]) {
    const unsafe = applyVerification(draft, draft, [finding], lite);
    assert.equal(acceptSuggestion(unsafe, unsafe.verification!.notes[0].key), unsafe);
    assert(!reviewRecipe(unsafe).some(issue => issue.proposal));
  }
});

test("never clobber edits, aliases, product descriptors or a different draft", () => {
  const edited = { ...draft, ingredients: draft.ingredients.map(i => ({ ...i, canonicalName: "edited" })) };
  assert.equal(applyVerification(edited, draft, [name], lite).ingredients[0].canonicalName, "edited");
  const aliased = { ...draft, ingredients: [{ ...draft.ingredients[0], canonicalName: "large eggs" }] };
  assert.equal(applyVerification(aliased, aliased, [name], lite).ingredients[0].canonicalName, "large eggs");
  const other = { ...draft, id: "another" };
  assert.equal(applyVerification(other, draft, [name], lite), other);
  const protectedRow = { ...draft, ingredients: [{ ...draft.ingredients[0], canonicalName: "gluten free sausages" }] };
  const result = applyVerification(protectedRow, protectedRow, [{ ...name, suggestion: "sausages" }], lite);
  assert.equal(result.ingredients[0].canonicalName, "gluten free sausages");
  assert.equal(result.verification?.notes.length, 1);
});

const reservation = "00000000-0000-0000-0000-000000000001";
const ledger: Ledger = { reserve: async () => reservation, settle: async () => {} };
test("a denial or unavailable ledger never contacts Google", async t => {
  const fetch = t.mock.method(globalThis, "fetch", async () => { throw Error("unexpected"); });
  for (const status of ["budget", "duplicate", "forbidden", "rate"]) {
    const result = await verifyWithGemini(input, { ...ledger, reserve: async () => status }, "test");
    assert.equal(result.status, status);
  }
  await assert.rejects(verifyWithGemini(input, { ...ledger, reserve: async () => "" }, "test"));
  assert.equal(fetch.mock.callCount(), 0);
});

test("each model needs its own reservation and accounts for thinking tokens", async t => {
  const events: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    const uncertain = url.includes(lite);
    events.push("call");
    return Response.json({ usageMetadata: { promptTokenCount: 3000, candidatesTokenCount: 400, totalTokenCount: 3500 },
      candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify({ uncertain, findings: uncertain ? [amount] : [] }) }] } }] });
  });
  const result = await verifyWithGemini(input, {
    reserve: async (_, model, cost) => { assert(cost > verificationCost(model, 3000, 500)); events.push(model); return reservation; },
    settle: async (_, cost) => { events.push(String(cost)); }
  }, "test");
  assert.deepEqual(events, [lite, "call", "2580", flash, "call", "9900"]);
  assert("model" in result && result.model === flash);
  const partial = await verifyWithGemini(input, { ...ledger, reserve: async (_, model) => model === lite ? reservation : "budget" }, "test");
  assert("model" in partial && partial.model === lite && partial.uncertain);
});

test("a rejected reply falls back once, with separate reservations and settlements", async t => {
  const events: string[] = [];
  const fetch = t.mock.method(globalThis, "fetch", async (url: string) => {
    const json = JSON.stringify({ uncertain: false, findings: [url.includes(lite) ? { ...name, row: 85 } : aisle] });
    return Response.json({ usageMetadata: { promptTokenCount: 2000, totalTokenCount: 2100 },
      candidates: [{ finishReason: "STOP", content: { parts: [
        { thought: true, text: "ignore" }, { text: "```json\n" }, { text: json + "\n```" }
      ] } }] });
  });
  const result = await verifyWithGemini(input, {
    reserve: async (_, model) => { events.push(model); return reservation; },
    settle: async () => { events.push("settled"); }
  }, "test");
  assert.deepEqual(result, { status: "checked", model: flash, uncertain: false, findings: [aisle] });
  assert.deepEqual(events, [lite, "settled", flash, "settled"]);
  const denied = await verifyWithGemini(input, { ...ledger, reserve: async (_, model) =>
    model === lite ? reservation : "budget" }, "test");
  assert.equal(denied.status, "budget");
  assert.equal(fetch.mock.callCount(), 3);
});

test("blocked requests, quota errors and configuration errors never trigger a second model", async t => {
  const replies = [Response.json({ promptFeedback: { blockReason: "SAFETY" } }),
    new Response(null, { status: 429 }), new Response(null, { status: 403 })];
  const fetch = t.mock.method(globalThis, "fetch", async () => replies.shift());
  for (const status of ["blocked", "quota", "configuration"]) {
    assert.equal((await verifyWithGemini(input, ledger, "test")).status, status);
  }
  assert.equal(fetch.mock.callCount(), 3);
});

test("provider timeout or missing usage never refunds a potentially billed request", async t => {
  const settle = t.mock.fn(ledger.settle);
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({ candidates: [] }));
  assert.equal((await verifyWithGemini(input, { ...ledger, settle }, "test")).status, "unreadable");
  assert.equal(fetch.mock.callCount(), 2);
  fetch.mock.mockImplementation(async () => { throw Error("timeout"); });
  await assert.rejects(verifyWithGemini(input, { ...ledger, settle }, "test"), /timeout/);
  assert.equal(fetch.mock.callCount(), 3);
  assert.equal(settle.mock.callCount(), 0);
});
