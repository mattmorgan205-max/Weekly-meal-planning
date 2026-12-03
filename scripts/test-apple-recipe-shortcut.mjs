import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const source = JSON.parse(read("../extension/recipe-sender/shortcut.json"));
const workflow = process.argv[2] ? JSON.parse(readFileSync(process.argv[2], "utf8")) : source;
assert.deepEqual(workflow.WFWorkflowActions, source.WFWorkflowActions, "Signed actions must match their source");
const actions = workflow.WFWorkflowActions.map(a => ({ id: a.WFWorkflowActionIdentifier, p: a.WFWorkflowActionParameters }));
const byId = id => actions.filter(a => a.id === "is.workflow.actions." + id);
const one = id => { const matches = byId(id); assert.equal(matches.length, 1, id); return matches[0]; };
function connection(input, expected) {
  assert.ok(expected.p.UUID, expected.id + " must publish an output");
  assert.equal(input?.WFSerializationType, "WFTextTokenAttachment");
  assert.equal(input.Value.Type, "ActionOutput");
  assert.equal(input.Value.OutputUUID, expected.p.UUID, "Wrong input from " + expected.id);
}

const [share, tabBranch, shareEnd, guard, otherwise, guardEnd] = byId("conditional");
function branches(start, alternate, end) {
  assert.deepEqual([start, alternate, end].map(a => a.p.WFControlFlowMode), [0, 1, 2]);
  assert.equal(start.p.WFCondition, 100); // Has any value
  assert.ok([alternate, end].every(a => a.p.GroupingIdentifier === start.p.GroupingIdentifier));
}
branches(share, tabBranch, shareEnd);
branches(guard, otherwise, guardEnd);
assert.equal(share.p.WFInput.Variable.Value.Type, "ExtensionInput");
assert.equal(one("detect.link").p.WFInput.Value.Type, "ExtensionInput");
const tabs = actions.find(a => a.id === "com.apple.mobilesafari.TabEntity");
const choose = one("choosefromlist"), [loop, endLoop] = byId("repeat.each");
connection(choose.p.WFInput, tabs);
assert.equal(choose.p.WFSelectMultiple, true);
connection(loop.p.WFInput, choose);
assert.equal(endLoop.p.GroupingIdentifier, loop.p.GroupingIdentifier);
const item = one("gettext").p.WFTextActionText.Value.attachmentsByRange["{0, 1}"];
assert.equal(item.VariableName, "Repeat Item");
assert.equal(item.Aggrandizements[0].PropertyName, "url");
const combine = one("text.combine"), encode = one("urlencode"), destination = one("url"), open = one("openurl");
connection(combine.p.text, shareEnd);
assert.equal(combine.p.WFTextSeparator, "New Lines");
connection(guard.p.WFInput.Variable, combine);
connection(encode.p.WFInput, combine);
assert.equal(encode.p.WFEncodeMode, "Encode");
connection(open.p.WFInput, destination);
// Unknown actions can prevent iOS from running even when their branch is not taken.
const order = [share, one("detect.link"), tabBranch, tabs, choose, loop, one("gettext"), endLoop, shareEnd, combine, guard, encode, destination, open, otherwise, guardEnd];
assert.deepEqual(actions, order, "The shortcut must contain only the expected actions, with an empty Otherwise after Open URL");

const template = destination.p.WFURLActionURL.Value;
const token = template.attachmentsByRange["{" + template.string.indexOf("\uFFFC") + ", 1}"];
assert.equal(token.Type, "ActionOutput");
assert.equal(token.OutputUUID, encode.p.UUID);
const { outputText } = ts.transpileModule(read("../lib/recipe-inbox.ts"), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } });
const { captureFromLocation } = await import("data:text/javascript;base64," + Buffer.from(outputText).toString("base64"));
const first = "https://recipes.example/soup?size=2&label=cr%C3%A8me";
const second = "https://recipes.example/pasta?recipe=a%2Fb";
for (const urls of [[first], [first, second]]) {
  const link = new URL(template.string.replace("\uFFFC", encodeURIComponent(urls.join("\n"))));
  assert.equal(link.origin, "https://weekly-meal-planning-alpha.vercel.app");
  assert.deepEqual(captureFromLocation(link.href), { urls, extra: 0 });
}
console.log("Apple shortcut connections, empty-input branch and Weekwise single/multiple link handoff passed.");
