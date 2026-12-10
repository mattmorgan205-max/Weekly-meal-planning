import test from "node:test";
import assert from "node:assert/strict";
import { completedTotalMinutes, draftFromOcrText, draftToRecipe, ingredientIncludedInShopping, parseRecipeText } from "../lib/domain";
import { photoDraft, type PhotoInput } from "../lib/gemini-photo";
import sharp from "sharp";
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
  assert(!("mode" in check));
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
const photoInput: PhotoInput = { mode: "photo", crop: "whole", image: "data:image/jpeg;base64,/9j/2Q==" };
const recipePhoto = {
  title: "Bean stew", servings: 4, prepMinutes: 10, cookMinutes: 20,
  ingredients: [
    { line: "1 tbsp olive or vegetable oil", name: "olive or vegetable oil" },
    { line: "2 x 400g tins of beans", name: "beans", quantity: 2, unit: "can", packSize: 400, packUnit: "g" },
    { line: "150ml boiling water", name: "water", quantity: 150, unit: "ml" },
    { line: "Rice, to serve", name: "rice", role: "side" }
  ],
  instructions: ["Heat the oil.", "Add the beans and water."],
  checks: [{ row: 2, field: "quantity", quote: "150ml boiling water", suggestion: "750" }]
};
test("structured photos preserve choices, side dishes, packs and field-specific review after a split row", () => {
  const result = photoDraft(recipePhoto, photoInput, flash);
  assert.equal(result.ingredients.length, 5);
  const [olive, vegetable, beans, water, rice] = result.ingredients;
  assert(olive.choiceGroup && olive.choiceGroup === vegetable.choiceGroup);
  assert.deepEqual([beans.quantity, beans.unit, beans.packSize, beans.packUnit], [2, "can", 400, "g"]);
  assert.equal(rice.role, "side");
  assert.equal(ingredientIncludedInShopping(water), false);
  assert.equal(water.quantity, 150);
  assert.equal(completedTotalMinutes(result), 30);
  assert.equal(result.verification?.photoExtraction, true);
  assert.deepEqual(result.instructions, recipePhoto.instructions);
  const check = reviewRecipe(result).find(issue => issue.proposal)!;
  assert.equal(check.ingredientId, water.id);
  assert.equal(check.proposal?.after, "750 ml");
  assert.equal(acceptSuggestion(result, check.key).ingredients[3].quantity, 750);
  assert(!reviewRecipe(acknowledgeReviewIssues(result, [check])).some(i => i.proposal));
  const edited = { ...result, ingredients: result.ingredients.map(i => i.id === water.id ? { ...i, quantity: 300 } : i) };
  assert.equal(acceptSuggestion(edited, check.key), edited);
  assert(!reviewRecipe(edited).some(i => i.proposal));
});

test("invalid, redundant or conflicting photo alternatives leave one targeted manual check", () => {
  for (const alternatives of [["750ml"], ["150"], ["750", "250"]]) {
    const checks = alternatives.map(suggestion => ({ ...recipePhoto.checks[0], suggestion }));
    const result = photoDraft({ ...recipePhoto, checks }, photoInput, flash);
    const issues = reviewRecipe(result).filter(i => i.key.startsWith("ai:"));
    assert.equal(issues.length, 1);
    assert.equal(issues[0].ingredientId, result.ingredients[3].id);
    assert.equal(issues[0].proposal, undefined);
    assert.equal(result.ingredients[3].quantity, 150);
  }
});

test("invalid photo data is rejected, partial crops and manual checks remain editable", () => {
  assert.throws(() => parseInput({ ...photoInput, image: "https://private.invalid" }));
  assert.throws(() => parseInput({ ...photoInput, crop: "unsupported" }));
  assert.deepEqual(parseInput({ ...photoInput, secret: "ignored", recipe: {} }), photoInput);
  for (const ingredients of [[], [{ name: "rice", line: "rice", quantity: -5 }], [{ line: "missing" }]]) {
    assert.throws(() => photoDraft({ ...recipePhoto, ingredients, checks: [] }, photoInput, flash));
  }
  const partial = photoDraft({ ...recipePhoto, ingredients: [], checks: [
    { row: -1, field: "method", suggestion: "", quote: "Heat the oil." }
  ] }, { ...photoInput, crop: "method" }, flash);
  assert(reviewRecipe(partial).some(i => !i.proposal && i.message.includes("Heat the oil.")));
  assert.equal(partial.ingredients.length, 0);
});

test("direct photo reads use a single budgeted Flash request and report truncation without accepting partial JSON", async t => {
  const image = await sharp({ create: { width: 2, height: 2, channels: 3, background: "white" } }).jpeg().toBuffer();
  const photo = { ...photoInput, image: "data:image/jpeg;base64," + image.toString("base64") };
  const events: string[] = [];
  const budget: Ledger = {
    reserve: async (_, model, cost) => {
      events.push(model);
      assert(cost > verificationCost(flash, 8192, 8192));
      return reservation;
    },
    settle: async (_, cost) => { events.push(String(cost)); }
  };
  let reason = "STOP";
  const fetch = t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert(url.includes(flash));
    const body = JSON.parse(String(init.body));
    assert.equal(body.generationConfig.maxOutputTokens, 8192);
    assert(body.generationConfig.responseJsonSchema.properties.ingredients);
    assert.equal(body.contents[0].parts[1].inlineData.mimeType, "image/jpeg");
    assert(!body.contents[0].parts[0].text.includes("draft"));
    events.push("call");
    return Response.json({ usageMetadata: { promptTokenCount: 2720, totalTokenCount: 4768 },
      candidates: [{ finishReason: reason, content: { parts: [{ text: JSON.stringify(recipePhoto) }] } }] });
  });
  const denied = await verifyWithGemini(photo, { ...budget, reserve: async () => "budget" }, "test");
  assert.equal(denied.status, "budget");
  assert.equal(fetch.mock.callCount(), 0);
  const read = await verifyWithGemini(photo, budget, "test");
  assert(read.status === "extracted" && read.draft.title === recipePhoto.title);
  assert.deepEqual(events, [flash, "call", "23328"]);
  reason = "MAX_TOKENS";
  const incomplete = await verifyWithGemini(photo, budget, "test");
  assert.deepEqual(incomplete, { status: "truncated" });
  assert.deepEqual(events, [flash, "call", "23328", flash, "call", "23328"]);
});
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
