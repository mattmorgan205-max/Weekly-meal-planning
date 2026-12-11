type BasketMatch = {lines:number[]; uncertain:boolean};
type BasketAnswer = {status:string; matches?:BasketMatch[]};
type GeminiShop = {requirements:{name:string;need:string;avoid:string[]}[]; trolley:{name:string;packs:number|null;size:number|null;unit:string}[]};
type AiReview = {signature:string; matches?:BasketMatch[]; message?:string; options:Map<string,AsdaProductCandidate[]>; busy?:string};
function asdaReviewProductUrl(value:unknown) {
  if (typeof value !== "string") return "";
  try {
    const u = new URL(value);
    if (u.username || u.password || !/^https:\/\/(?:www\.asda\.com\/groceries\/|groceries\.asda\.com\/(?:groceries\/)?)product\/[^/]/i.test(u.origin+u.pathname)) return "";
    return u.origin+u.pathname.replace(/\/$/,"");
  } catch { return ""; }
}
function basketRequest(msg:Record<string,unknown>):Promise<BasketAnswer> {
  return new Promise(resolve => {
    let port:any;
    const timer = setTimeout(() => done({status:"timeout"}),55000);
    let settled = false;
    function done(result:BasketAnswer) {
      if (settled) return;
      settled = true; clearTimeout(timer); port?.disconnect(); resolve(result);
    }
    try {
      port = chrome.runtime.connect({name:"weekwise-basket"});
      port.onMessage.addListener(done);
      port.onDisconnect.addListener(() => { void chrome.runtime.lastError; done({status:"unavailable"}); });
      port.postMessage(msg);
    } catch { done({status:"unavailable"}); }
  });
}
function basketFailure(code:string) {
  const reasons:Record<string,string> = {
    budget:"Weekwise's shared \u00a35 monthly AI budget has been reached. Use Verify basket for a free local check.",
    rate:"This household has reached its daily limit of AI checks.",
    duplicate:"This basket was checked recently. Wait five minutes before requesting the same AI check.",
    household:"Open Weekwise in this Chrome profile, sign in to the household that sent the list, and send the list again.",
    forbidden:"Sign in to Weekwise as an owner or editor of this household.",
    disabled:"Gemini is not enabled on this Weekwise deployment.",
    stale:"The shopping list changed. Check the current trolley again.",
    unreadable:"Gemini did not return a complete comparison. Use Verify basket to review locally.",
    quota:"Google's AI quota has been reached. The local verifier is still available.",
    timeout:"No confirmation arrived in time. Check the trolley before trying again.",
    invalid:"This shopping list could not be processed. Check the list size and quantities."
  };
  return reasons[code] ?? "Could not reach the verifier. Keep Weekwise open and refresh both tabs after updating the helper.";
}
