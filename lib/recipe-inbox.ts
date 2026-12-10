import type { ImportDraft } from "./domain";

export type RecipeInbox = Record<string, true>;
const linkLimit = 40;
const devicePrefix = "weekwise-recipe-inbox-link:";

export function recipeLink(value?: string): string | undefined {
  if (!value || value.length > 4096 || !/^https?:\/\//i.test(value)) return;
  try {
    const url = new URL(value);
    const host = url.hostname;
    if (url.username || url.password || !host.includes(".") || /^\d+\.\d+\.\d+\.\d+$/.test(host) || /\.(local|localhost|internal)\.?$/i.test(host)) return;
    url.hash = "";
    for (const key of Array.from(url.searchParams.keys())) {
      if (/^(utm_.*|fbclid|gclid)$/i.test(key)) url.searchParams.delete(key);
    }
    return url.href;
  } catch { return; }
}

export function sharedLinks(values: string[]) {
  const links = new Set<string>();
  for (const text of values) {
    for (const match of text.matchAll(/https?:\/\/[^\s<>"\u201c\u201d]+/gi)) {
      let raw = match[0].replace(/[.,;!]+$/, "");
      if (raw.endsWith(")") && !raw.includes("(")) raw = raw.slice(0, -1);
      const url = recipeLink(raw);
      if (url) links.add(url);
    }
  }
  return { urls: [...links].slice(0, linkLimit), extra: Math.max(0, links.size - linkLimit) };
}

export function captureFromLocation(href: string) {
  const url = new URL(href);
  if (url.hash.startsWith("#share=")) {
    try { return sharedLinks([decodeURIComponent(url.hash.slice(7))]); }
    catch { return { urls: [], extra: 0 }; }
  }
  const keys = ["share-url", "share-text", "share-title"];
  return keys.some(key => url.searchParams.has(key)) ? sharedLinks(keys.flatMap(key => url.searchParams.getAll(key))) : null;
}

export function cleanCaptureLocation(href: string) {
  const url = new URL(href);
  if (url.hash.startsWith("#share=")) url.hash = "";
  for (const key of ["share-url", "share-text", "share-title"]) url.searchParams.delete(key);
  return url.pathname + url.search + url.hash;
}

export function readDeviceInbox(storage: Storage): RecipeInbox {
  const inbox: RecipeInbox = {};
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key?.startsWith(devicePrefix)) {
      const url = recipeLink(key.slice(devicePrefix.length));
      if (url) inbox[url] = true;
    }
  }
  return inbox;
}
export function setDeviceLink(storage: Storage, url: string, included: boolean) {
  if (included) storage.setItem(devicePrefix + url, "1");
  else storage.removeItem(devicePrefix + url);
}
export function deviceInboxChanged(key: string | null) { return !key || key.startsWith(devicePrefix); }

type SenderReceipt = { ok: boolean; message: string };

export const householdInboxSignal = "weekwise-household-inbox-changed";

export function inboxMatches(inbox: RecipeInbox | undefined, urls: string[], include: boolean) {
  return urls.every(url => (inbox?.[url] === true) === include);
}

export function senderReceipt(added: number, pending: number, saved: number, destination: string): string {
  const links = (n: number) => n === 1 ? "link" : "links";
  return [
    added && `Added ${added} ${links(added)} to ${destination}.`,
    pending && `${pending} ${links(pending)} already in ${destination}.`,
    saved && `${saved} already in Recipes; ${saved === 1 ? "that link was" : "those links were"} not added to the inbox.`
  ].filter(Boolean).join(" ");
}

// Only the Weekwise page can dispatch this DOM event. Ordinary share URLs
// still need approval: a link on an unrelated website is not a send gesture.
export function listenForRecipeSender(deliver: (urls: string[], open: boolean) => Promise<SenderReceipt>) {
  async function receive(event: Event) {
    const request = (event as CustomEvent).detail;
    if (!request || typeof request.id !== "string" || typeof request.open !== "boolean") return;
    event.preventDefault(); // The bridge can stop waiting for account hydration.
    const { id, urls, open } = request;
    const reply = (result: SenderReceipt) => window.dispatchEvent(new CustomEvent("weekwise:inbox-result", { detail: { id, ...result } }));
    if (!Array.isArray(urls) || !urls.length || urls.length > linkLimit || urls.some(url =>
      typeof url !== "string" || !recipeLink(url) || new URL(url).origin === location.origin)) {
      reply({ ok: false, message: "Select up to 40 public recipe webpages." });
      return;
    }
    try {
      reply(await deliver([...new Set(urls.map(url => recipeLink(url)!))], open));
    } catch {
      reply({ ok: false, message: "Could not confirm delivery. Check Weekwise and try again." });
    }
  }
  window.addEventListener("weekwise:inbox-send", receive);
  window.dispatchEvent(new Event("weekwise:inbox-ready"));
  return () => window.removeEventListener("weekwise:inbox-send", receive);
}

export async function readRecipePage(url: string, signal?: AbortSignal): Promise<ImportDraft> {
  const response = await fetch("/api/import/url", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url }), signal });
  const data = await response.json();
  if (!response.ok || data.error || !Array.isArray(data.ingredients) || !Array.isArray(data.instructions)) throw new Error(data.error || "This page could not be read.");
  return data as ImportDraft;
}
