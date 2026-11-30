"use client";

import { Loader2, Mail } from "lucide-react";
import { type FormEvent, useState } from "react";
import { getSupabaseClient } from "@/lib/supabase-client";

export function AccountAccess() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const creating = mode === "signup";

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const client = getSupabaseClient();
    if (!client) return setMessage("Account access is not configured on this site.");
    const address = email.trim().toLowerCase();
    setBusy(true);
    setMessage("");
    try {
      const { error } = await client.auth.signInWithOtp({
        email: address,
        options: {
          emailRedirectTo: window.location.origin + "/auth/callback",
          shouldCreateUser: creating,
          ...(creating ? { data: { weekwise_fresh_household: true } } : {})
        }
      });
      if (error?.status === 429) {
        setMessage("Too many email requests. Wait a few minutes before trying again.");
      } else if (error?.code === "email_address_not_authorized") {
        setMessage("Weekwise cannot send email to this address yet. Contact the person running the pilot.");
      } else if (error && (!creating && ["otp_disabled", "signup_disabled", "user_not_found"].includes(error.code ?? ""))) {
        setMessage("Check your address. If this is your first visit, choose Create account.");
      } else if (error) {
        setMessage(creating && error.code === "signup_disabled" ? "New accounts are not enabled on this site yet." : "Could not send the email link. Check the address and try again.");
      } else {
        setMessage(creating
          ? `Check ${address} for a link. Open it to finish setting up Weekwise or return to your existing account.`
          : `If ${address} has a Weekwise account, a sign-in link is on its way. First visit? Choose Create account.`);
      }
    } catch {
      setMessage("Could not reach Weekwise. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="settings-section account-access" aria-labelledby="account-heading">
    <h2 id="account-heading">Your Weekwise account</h2>
    <div className="segmented-control" role="group" aria-label="Account access">
      {(["signin", "signup"] as const).map(value => <button type="button" key={value}
        className={mode === value ? "active" : ""} aria-pressed={mode === value} disabled={busy}
        onClick={() => { setMode(value); setMessage(""); }}>{value === "signup" ? "Create account" : "Sign in"}</button>)}
    </div>
    <p className="muted">{creating
      ? "Start your own household, or use an invited email address to join that household."
      : "Sign in by email, without a password. New to Weekwise? Choose Create account."}</p>
    <form className="cloud-form" onSubmit={submit}>
      <label htmlFor="weekwise-account-email">Email address
        <input id="weekwise-account-email" name="email" type="email" autoComplete="email" inputMode="email"
          enterKeyHint="done" spellCheck={false} required disabled={busy} value={email}
          onChange={event => { setEmail(event.target.value); setMessage(""); }} />
      </label>
      <button type="submit" className="primary-button" disabled={busy}>
        {busy ? <Loader2 size={16} className="spin" /> : <Mail size={16} />}
        {creating ? "Send confirmation link" : "Send sign-in link"}
      </button>
    </form>
    <div role="status">{message}</div>
  </section>;
}
