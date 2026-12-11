import { createClient } from "@supabase/supabase-js";
import { flash, lite, parseInput, verifyWithGemini } from "@/lib/gemini-verifier";
import type { Ledger } from "@/lib/gemini-verifier";
import { parseBasket, verifyBasketWithGemini } from "@/lib/gemini-basket";

export const runtime = "nodejs";
export const maxDuration = 60;
const maxBytes = 4_000_000;
const reply = (status: string, code = 200) => Response.json({ status }, { status: code });

function configuration() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const key = process.env.GEMINI_API_KEY;
  if (process.env.RECIPE_AI_ENABLED !== "true" || !url || !secret || !key ||
      (process.env.RECIPE_AI_MODEL || lite) !== lite || (process.env.RECIPE_AI_FALLBACK_MODEL || flash) !== flash) return null;
  return { url, secret, key };
}

export function GET() {
  return Response.json({ enabled: !!configuration() }, { headers: { "Cache-Control": "no-store" } });
}

async function readBody(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) throw Error("Missing body");
  const chunks = [];
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > maxBytes) { await reader.cancel(); throw Error("Oversize"); }
    chunks.push(value);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

export async function POST(request: Request) {
  const config = configuration();
  if (!config) return reply("disabled");
  const jwt = request.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (!jwt) return reply("forbidden", 401);
  if (Number(request.headers.get("content-length")) > maxBytes) return reply("invalid", 413);
  const db = createClient(config.url, config.secret, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  try {
    const { data: { user }, error } = await db.auth.getUser(jwt);
    if (error || !user || user.is_anonymous) return reply("forbidden", 403);
    let household: string;
    let input;
    try {
      const body = await readBody(request);
      household = body.householdId;
      if (typeof household !== "string" || !/^[a-f0-9-]{36}$/i.test(household)) return reply("invalid", 400);
      input = body.mode === "basket" ? { basket: parseBasket(body.basket) } : parseInput(body);
    } catch { return reply("invalid", 400); }

    const ledger: Ledger = {
      async reserve(fingerprint, model, microGBP) {
        const { data, error } = await db.rpc("reserve_recipe_check", {
          p_household: household, p_user: user.id, p_fingerprint: fingerprint, p_model: model, p_micro_gbp: microGBP
        });
        if (error || typeof data !== "string") throw Error("Reservation failed");
        return data;
      },
      async settle(id, microGBP) {
        const { error } = await db.rpc("settle_recipe_check", { p_id: id, p_micro_gbp: microGBP });
        if (error) console.warn("Recipe check kept full reservation:", error.code);
      }
    };
    const result = "basket" in input ? await verifyBasketWithGemini(input.basket, ledger, config.key)
      : await verifyWithGemini(input, ledger, config.key);
    return Response.json(result);
  } catch (error) {
    // Never log recipe contents, provider response bodies, keys or bearer tokens.
    const message = error instanceof Error ? error.message : "";
    console.warn("Recipe verification unavailable", /^(Gemini HTTP \d+|Reservation failed|Incomplete Gemini response)$/.test(message) ? message : "");
    return reply("unavailable", 503);
  }
}
