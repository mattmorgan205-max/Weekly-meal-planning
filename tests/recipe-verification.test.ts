import test from "node:test";
import assert from "node:assert/strict";
import { draftToRecipe, parseRecipeText } from "../lib/domain";
import { acknowledgeReviewIssues, ingredientReviewFields, reviewRecipe } from "../lib/recipe-review";
import { applyVerification, parseFindings, verificationInput, type Finding } from "../lib/recipe-verification";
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

test("evidence and allowed fields are checked before any changes", () => {
  const parse = (finding: Finding) => parseFindings({ uncertain: false, findings: [finding] }, input);
  assert.throws(() => parse({ ...aisle, row: 27 }));
  assert.throws(() => parse({ ...aisle, suggestion: "Cleaning" }));
  assert.throws(() => parse({ ...name, quote: "invented line" }));
  assert.throws(() => parse({ ...amount, suggestion: "-2" }));
  assert.equal(parse({ ...aisle, quote: name.quote }).findings[0].certain, false);
  assert.equal(parseFindings({ uncertain: false, findings: [aisle] }, { ...input, image: "photo", source: "" }).findings[0].certain, false);
});

test("safe corrections are draft-only; numeric ambiguity is highlighted and dismissible", () => {
  const result = parseFindings({ uncertain: false, findings: [name, aisle, amount] }, input);
  const updated = applyVerification(draft, draft, result.findings, lite);
  assert.equal(updated.ingredients[0].canonicalName, "eggs");
  assert.equal(updated.ingredients[1].category, "Pantry");
  assert.equal(updated.ingredients[0].quantity, 2);
  assert.equal(updated.verification?.changes.length, 2);
  assert.equal("verification" in draftToRecipe(updated), false);
  const issues = reviewRecipe(updated);
  assert(ingredientReviewFields(issues, draft.ingredients[0].id).has("quantity"));
  assert(!reviewRecipe(acknowledgeReviewIssues(updated, issues)).some(i => i.key.startsWith("ai:")));
  assert(!reviewRecipe({ ...updated, ingredients: updated.ingredients.map(row => ({ ...row, quantity: 5 })) }).some(i => i.key.startsWith("ai:")));
});

test("never clobber edits, aliases, product descriptors or a different draft", () => {
  const edited = { ...draft, ingredients: draft.ingredients.map(i => ({ ...i, canonicalName: "edited" })) };
  assert.equal(applyVerification(edited, draft, [name], lite).ingredients[0].canonicalName, "edited");
  assert.equal(applyVerification(draft, draft, [name], lite, { eggs: "large eggs" }).verification?.changes.length, 0);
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

test("provider timeout or missing usage never refunds a potentially billed request", async t => {
  const settle = t.mock.fn(ledger.settle);
  t.mock.method(globalThis, "fetch", async () => Response.json({ candidates: [] }));
  await assert.rejects(verifyWithGemini(input, { ...ledger, settle }, "test"));
  assert.equal(settle.mock.callCount(), 0);
});
