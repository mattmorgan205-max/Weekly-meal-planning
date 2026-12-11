import { createHash } from "node:crypto";
import type { Recipe } from "./domain";

type PhotoStorage = {
  household: string;
  sign(paths: string[], seconds: number): Promise<ReadonlyMap<string, string>>;
};
const hour = 3_600_000;
const cache = new Map<string, { url: string; until: number }>();

function cached(key: string) {
  const entry = cache.get(key);
  if (entry && entry.until > Date.now()) return entry.url;
  cache.delete(key);
}

function remember(key: string, url: string, until: number) {
  if (cache.size >= 256) cache.delete(cache.keys().next().value!);
  cache.set(key, { url, until });
}

async function displayUrl(raw: string, origin: URL) {
  if (/^data:image\/(?:jpeg|png|webp);base64,/i.test(raw)) {
    if (raw.length > 1_500_000) return;
    if (raw.length <= 16_384) return raw;
    const key = createHash("sha256").update(raw).digest("hex");
    const existing = cached(key);
    if (existing) return existing;
    try {
      const sharp = (await import("sharp")).default;
      const image = await sharp(Buffer.from(raw.slice(raw.indexOf(",") + 1), "base64"), { limitInputPixels: 32_000_000 })
        .rotate().resize(160, 160, { fit: "inside", withoutEnlargement: true }).webp({ quality: 72 }).toBuffer();
      const url = "data:image/webp;base64," + image.toString("base64");
      remember(key, url, Date.now() + hour);
      return url;
    } catch { return; }
  }
  try {
    const url = raw.startsWith("/recipe-images/") ? new URL(raw, origin) : new URL(raw);
    if (!url.username && !url.password && (url.protocol === "https:" ||
        (url.protocol === "http:" && url.origin === origin.origin && url.hostname === "127.0.0.1"))) return url.href;
  } catch { /* A broken image must not prevent reading the meal plan. */ }
}

// Only planned dinners reach this function. A service-role signer must never
// sign a storage path from a different household, even if it appears in a recipe.
export async function dinnerPhotos(recipes: Recipe[], origin: URL, storage?: PhotoStorage) {
  const urls = new Map<string, string>();
  const byPath = new Map<string, string[]>();
  for (const recipe of recipes) {
    const path = recipe.mealImagePath;
    if (storage && path?.startsWith(storage.household + "/") &&
        /^[\w-]+\.(?:jpe?g|png|webp)$/i.test(path.slice(storage.household.length + 1))) {
      const existing = cached(path);
      if (existing) urls.set(recipe.id, existing);
      else byPath.set(path, [...(byPath.get(path) ?? []), recipe.id]);
    }
  }
  if (storage && byPath.size) {
    const until = Date.now() + hour - 5 * 60_000;
    try {
      const signed = await storage.sign([...byPath.keys()], hour / 1000);
      for (const [path, ids] of byPath) {
        const url = signed.get(path);
        if (!url) continue;
        remember(path, url, until);
        for (const id of ids) urls.set(id, url);
      }
    } catch { /* Keep the dinners and any available fallback pictures. */ }
  }
  for (const recipe of recipes) {
    if (urls.has(recipe.id) || !recipe.mealImageUrl) continue;
    const url = await displayUrl(recipe.mealImageUrl, origin);
    if (url) urls.set(recipe.id, url);
  }
  return urls;
}

export type { PhotoStorage };
