// Exercise the shipped service worker without opening a retailer or paying for an AI call.
const {test}=require("node:test"), assert=require("node:assert/strict"), vm=require("node:vm"), fs=require("node:fs");
const source=fs.readFileSync("extension/asda-helper/build/basket-worker.js","utf8");
const origin="https://weekly-meal-planning-alpha.vercel.app", basket={requirements:[{name:"rice"}]};
function fixture(sender, fail=false) {
  const calls=[]; let connect, click, receive, closed=false, result;
  const port={name:"weekwise-basket",sender,disconnect(){closed=true;},postMessage(r){result=r;},onMessage:{addListener(fn){receive=fn;}}};
  const queue={createdAt:"shop",householdId:"home",sourceUrl:origin,items:[]};
  const runtime={id:"extension",onConnect:{addListener(fn){connect=fn;}},getManifest:()=>({content_scripts:[{js:["build/app-content.js"],matches:[origin+"/*"]}]})};
  const tabs={query:()=>[{id:1,url:"https://other.example/"},{id:2,url:origin},{id:3,url:origin},{id:4,url:origin}],
    async sendMessage(id,m,opts){calls.push({id,m,opts});if(m.type==="BASKET_HOUSEHOLD")return {matches:id>2};
      if(fail)throw Error("tab closed"); return {status:"ok",matches:[]};}};
  runtime.openOptionsPage=async()=>{calls.push("open helper tab");};
  vm.runInNewContext(source,{chrome:{runtime,tabs,action:{onClicked:{addListener(fn){click=fn;}}},storage:{local:{get:async()=>({queue})}}},importScripts(){},URL});
  connect(port);
  return {calls,click,isClosed:()=>closed,request:async(shop="shop")=>{await receive({shop,basket});return result;}};
}
const asda={id:"extension",url:"https://www.asda.com/groceries/trolley",frameId:0};
test("toolbar launches the packaged helper tab without a popup intercepting the click",async()=>{
  const dir="extension/asda-helper", manifest=JSON.parse(fs.readFileSync(dir+"/manifest.json"));
  assert.equal(manifest.action.default_popup,undefined);
  assert.equal(manifest.options_ui.open_in_tab,true);
  assert.ok(fs.existsSync(dir+"/"+manifest.options_ui.page));
  const f=fixture(asda); await f.click(); assert.deepEqual(f.calls,["open helper tab"]);
});
test("only the top-level ASDA trolley of our extension can initiate a review",()=>{
  for(const bad of [{...asda,frameId:1},{...asda,id:"other"},{...asda,url:"https://www.asda.com.evil.invalid/groceries/trolley"}])
    assert.ok(fixture(bad).isClosed());
});
test("probe household before sending; only one delivery even with multiple matching tabs",async()=>{
  const f=fixture(asda);assert.equal((await f.request()).status,"ok");
  assert.deepEqual(f.calls.map(c=>[c.id,c.m.type,c.opts.frameId]),[[2,"BASKET_HOUSEHOLD",0],[3,"BASKET_HOUSEHOLD",0],[3,"CHECK_WITH_GEMINI",0]]);
  assert.ok(!("basket" in f.calls[0].m));assert.deepEqual(f.calls[2].m.basket,basket);
});
test("stale shops and failed delivery do not send a second paid request",async()=>{
  const stale=fixture(asda);assert.equal((await stale.request("old")).status,"stale");assert.equal(stale.calls.length,0);
  const bad=fixture(asda,true);assert.equal((await bad.request()).status,"unavailable");
  assert.equal(bad.calls.filter(c=>c.m.type==="CHECK_WITH_GEMINI").length,1);
});
