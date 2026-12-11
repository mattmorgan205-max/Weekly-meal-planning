import test from "node:test";
import assert from "node:assert/strict";
import { parseBasket, verifyBasketWithGemini } from "../lib/gemini-basket";
import { verificationCost, lite } from "../lib/gemini-verifier";

const shop = parseBasket({requirements:[{name:"Oats",need:"1 kg",avoid:[],notes:"private"}],
  trolley:[{name:"Porridge oats",packs:1,size:500,unit:"g",url:"private URL"}]});
test("only purchase fields leave Weekwise; malformed or oversized inputs fail", () => {
  assert.doesNotMatch(JSON.stringify(shop),/private/);
  assert.throws(()=>parseBasket({...shop,requirements:Array(251).fill(shop.requirements[0])}));
  assert.throws(()=>parseBasket({...shop,trolley:[{...shop.trolley[0],packs:-1}]}));
});
test("basket checks reserve the shared budget first and never call Google when denied", async t => {
  const provider=t.mock.method(globalThis,"fetch",async()=>{throw Error("Unexpected paid call")});
  for(const reason of ["budget","rate","duplicate","forbidden"])
    assert.deepEqual(await verifyBasketWithGemini(shop,{reserve:async(hash,model,amount)=>{
      assert.match(hash,/^[a-f0-9]{64}$/);assert.equal(model,lite);assert.ok(amount>0);return reason;
    },settle:async()=>assert.fail()},"fake"),{status:reason});
  assert.equal(provider.mock.callCount(),0);
});
test("settle once on measured usage; reject partial outputs and out-of-basket references",async t=>{
  let settled=0;
  const ledger={reserve:async()=>"00000000-0000-0000-0000-000000000001",settle:async(_id:string,n:number)=>{
    assert.equal(n,verificationCost(lite,300,60));settled++;
  }};
  const row={lines:[0],uncertain:false};
  let matches:unknown=[row], measured=true, reason="STOP";
  t.mock.method(globalThis,"fetch",async()=>Response.json({
    usageMetadata:measured?{promptTokenCount:300,totalTokenCount:360}:undefined,
    candidates:[{finishReason:reason,content:{parts:[{text:JSON.stringify({matches})}]}}]
  }));
  assert.deepEqual(await verifyBasketWithGemini(shop,ledger,"fake"),{status:"ok",matches:[row]});
  assert.equal(settled,1); measured=false;
  for(matches of [[],[{lines:[1],uncertain:false}],[{lines:[0,0],uncertain:false}],[{lines:[],uncertain:"no"}]])
    assert.equal((await verifyBasketWithGemini(shop,ledger,"fake")).status,"unreadable");
  matches=[row];reason="MAX_TOKENS";
  assert.equal((await verifyBasketWithGemini(shop,ledger,"fake")).status,"unreadable");
  assert.equal(settled,1);
});
