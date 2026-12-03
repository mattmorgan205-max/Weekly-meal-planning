import { createClient } from "@supabase/supabase-js";
import { recipeLink } from "@/lib/recipe-inbox";

const reply = (body: string, status = 200) => new Response(body, {
  status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }
});

export async function POST(request: Request) {
  const limit = 180_000;
  const reader = request.body?.getReader();
  if (!reader) return reply("Not saved: no links received.", 400);
  const decoder = new TextDecoder();
  let body = "", bytes = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.length;
    if (bytes > limit) { await reader.cancel(); return reply("Not saved: send a smaller batch.", 413); }
    body += decoder.decode(value, { stream: true });
  }
  const [key, ...lines] = (body + decoder.decode()).trimEnd().split(/\r?\n/);
  if (!/^[0-9a-f]{64}$/.test(key)) return reply("Not saved: pair the shortcut in Weekwise under Add recipe > Set up sharing.", 403);
  const urls = [...new Set(lines.map(line => /\s/.test(line.trim()) ? undefined : recipeLink(line.trim())))];
  if (lines.length > 40 || !urls.length || urls.includes(undefined))
    return reply("Not saved: send between 1 and 40 recipe webpage addresses.", 400);
  const endpoint = process.env.NEXT_PUBLIC_SUPABASE_URL, publicKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!endpoint || !publicKey) return reply("Not saved: household sharing is unavailable.", 503);
  const client = createClient(endpoint, publicKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.rpc("receive_shortcut_links", { shortcut_key: key, links: urls });
  if (error?.message === "Pair shortcut") return reply("Not saved: your key expired, was replaced, or no longer has editor access. Pair the shortcut again.", 403);
  if (error?.message === "Inbox full") return reply("Not saved: review or remove some inbox links first.", 409);
  if (error || typeof data !== "number") return reply("Could not confirm delivery. Try again; duplicate links are skipped.", 503);
  return reply(data ? `Added ${data} recipe ${data === 1 ? "link" : "links"} to your Weekwise inbox.` : "Already in your Weekwise inbox or recipes.");
}
