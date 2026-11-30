"use client";

import { useEffect, useRef, useState } from "react";
import { getSupabaseClient } from "@/lib/supabase-client";
import { AccountAccess } from "@/components/AccountAccess";

type Link =
  | { kind: "email"; hash: string; type: "email" | "signup" | "magiclink" }
  | { kind: "code"; code: string }
  | { kind: "session"; access_token: string; refresh_token: string };

const unusable = "This link cannot be used again. Request a fresh email below and open only the newest link.";

function readLink(url: URL): Link | null {
  const fragment = new URLSearchParams(url.hash.slice(1));
  const get = (name: string) => fragment.get(name) ?? url.searchParams.get(name);
  if (get("error") || get("error_code") || get("error_description")) return null;
  const hash = get("token_hash"), type = get("type") ?? "email";
  if (hash && (type === "email" || type === "signup" || type === "magiclink")) return { kind: "email", hash, type };
  const code = get("code");
  if (code) return { kind: "code", code };
  const access = fragment.get("access_token"), refresh = fragment.get("refresh_token");
  return access && refresh ? { kind: "session", access_token: access, refresh_token: refresh } : null;
}

export default function AuthCallbackPage() {
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submitting = useRef(false);

  useEffect(() => {
    // Reading or previewing an email must never redeem its one-time token.
    if (readLink(new URL(window.location.href))) setReady(true);
    else setError(unusable);
    // A second email opened in this same tab can change only the fragment.
    const reopen = () => window.location.reload();
    window.addEventListener("hashchange", reopen);
    return () => window.removeEventListener("hashchange", reopen);
  }, []);

  async function confirm() {
    if (submitting.current) return;
    const link = readLink(new URL(window.location.href));
    if (!link) return setError(unusable);
    const client = getSupabaseClient();
    if (!client) return setError("Account access is not configured on this site.");
    submitting.current = true;
    setBusy(true);
    try {
      const result = link.kind === "email"
        ? await client.auth.verifyOtp({ token_hash: link.hash, type: link.type })
        : link.kind === "code"
          ? await client.auth.exchangeCodeForSession(link.code)
          : await client.auth.setSession({ access_token: link.access_token, refresh_token: link.refresh_token });
      if (result.error || !result.data.session) {
        setError(result.error?.code === "otp_expired" ? unusable : "We couldn't finish signing you in. Request a fresh email and open it in the browser where you requested it.");
        return;
      }
      window.location.replace("/");
    } catch {
      setError("Weekwise could not reach the sign-in service. Check your connection and request a fresh email.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="auth-callback">
    <section>
      <h1>{error ? "Couldn't sign in" : "Confirm your Weekwise sign-in"}</h1>
      {error ? <><p role="alert">{error}</p><a href="/">Return to Weekwise</a></> :
        <button className="primary-button" type="button" disabled={!ready || busy} onClick={confirm}>
          {busy ? "Signing in..." : "Confirm and open Weekwise"}
        </button>}
    </section>
    {error && <AccountAccess />}
  </main>;
}
