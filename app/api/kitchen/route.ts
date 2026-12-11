import { createHash, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { reply, serveKitchen } from "@/lib/kitchen-http";
import type { AppState } from "@/lib/domain";

export const dynamic = "force-dynamic";

// Single-household deployment. The binding and credential hash are set by
// the Weekwise operator; no request parameter can select another household.
async function handle(request: Request) {
  const hash = process.env.WEEKWISE_KITCHEN_TOKEN_SHA256;
  const household = process.env.WEEKWISE_KITCHEN_HOUSEHOLD_ID;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!hash || !/^[a-f0-9]{64}$/i.test(hash) || !household || !url || !secret)
    return reply({ error: "Dashboard connection is not configured." }, 503);
  const token = /^Bearer ([A-Za-z0-9_-]{40,128})$/.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token || !timingSafeEqual(createHash("sha256").update(token).digest(), Buffer.from(hash, "hex")))
    return reply({ error: "Pair the dashboard again." }, 401);
  const db = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
  try {
    return await serveKitchen(request, {
      photoStorage: {
        household,
        async sign(paths, seconds) {
          const { data, error } = await db.storage.from("recipe-images").createSignedUrls(paths, seconds);
          if (error) throw error;
          const urls = new Map<string, string>();
          for (const row of data ?? []) if (row.path && row.signedUrl && !row.error) urls.set(row.path, row.signedUrl);
          return urls;
        },
      },
      async read() {
        const { data, error } = await db
          .from("household_app_snapshots")
          .select("app_state,revision")
          .eq("household_id", household)
          .single();
        if (error || !data?.app_state || !Number.isSafeInteger(data.revision)) throw new Error();
        return { state: data.app_state as AppState, revision: data.revision };
      },
      async write(previous, next) {
        // The same monotonic revision used by Weekwise's phone and desktop sync.
        const { data, error } = await db
          .from("household_app_snapshots")
          .update({ app_state: next, revision: previous + 1, updated_at: new Date().toISOString() })
          .eq("household_id", household)
          .eq("revision", previous)
          .select("revision");
        if (error) throw new Error();
        return data.length === 1;
      },
    });
  } catch {
    return reply({ error: "Weekwise could not load or save this household." }, 503);
  }
}
export { handle as GET, handle as POST };
