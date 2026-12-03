// Exercise the route with an isolated RPC stub. Database behaviour is covered
// independently in test-household-sync-sql.mjs against PostgreSQL.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
function load(file, imports) {
  const src = fs.readFileSync(path.resolve(__dirname, "..", file), "utf8");
  const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  Function("exports", "require", js)(exports, id => { assert.ok(id in imports); return imports[id]; });
  return exports;
}
(async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://unused.example";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test";
  const calls = [];
  let result = { data: 1, error: null };
  const { POST } = load("app/api/recipe-inbox/route.ts", {
    "@/lib/recipe-inbox": load("lib/recipe-inbox.ts", {}),
    "@supabase/supabase-js": { createClient: () => ({ rpc: (name, args) => { calls.push([name, args]); return result; } }) }
  });
  const request = body => POST(new Request("https://unused.example/api/recipe-inbox", { method: "POST", body }));
  const key = "a".repeat(64), a = "https://food.example/pie", b = "https://food.example/soup?x=a%2Fb";
  for (const [body, status] of [["",403],[key,400],[key+"\nfile:///local",400],[key+"\n"+a+" "+b,400],
    [key+"\n"+Array(41).fill(a).join("\n"),400],["x".repeat(180001),413]]) assert.equal((await request(body)).status, status);
  assert.equal(calls.length, 0);
  const send = () => request([key,a+"?utm_source=test",b,a].join("\r\n"));
  const receipt = await send();
  assert.equal(receipt.status, 200);
  assert.match(await receipt.text(), /Added 1 recipe link/);
  assert.deepEqual(calls[0], ["receive_shortcut_links", { shortcut_key: key, links: [a,b] }]);
  result = { data: 0 }; assert.match(await (await send()).text(), /Already/);
  for (const [message, status] of [["Pair shortcut",403],["Inbox full",409],["Connection error",503]]) {
    result = { error: { message } };
    const res = await send(); assert.equal(res.status, status); assert.doesNotMatch(await res.text(), /Added|Already/);
  }
  console.log("Shortcut delivery validation, batch normalization, receipts and failure cases passed.");
})().catch(err => { console.error(err); process.exitCode = 1; });
