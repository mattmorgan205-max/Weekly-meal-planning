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

export async function readRecipePage(url: string, signal?: AbortSignal): Promise<ImportDraft> {
  const response = await fetch("/api/import/url", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url }), signal });
  const data = await response.json();
  if (!response.ok || data.error || !Array.isArray(data.ingredients) || !Array.isArray(data.instructions)) throw new Error(data.error || "This page could not be read.");
  return data as ImportDraft;
}
