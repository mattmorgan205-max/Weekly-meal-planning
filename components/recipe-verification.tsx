"use client";

import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import type { ImportDraft } from "@/lib/domain";
import { applyVerification, verificationInput, type Finding } from "@/lib/recipe-verification";
import { getSupabaseClient } from "@/lib/supabase-client";

const messages: Record<string, string> = {
  budget: "Monthly Gemini limit reached. Local checks only.",
  rate: "Household check limit reached. Local checks only.",
  duplicate: "Recently submitted. Retry five minutes after the last check.",
  unreadable: "Gemini replied, but its suggestions could not be verified. Local checks only.",
  blocked: "Gemini declined this recipe. Local checks only.",
  configuration: "Gemini could not accept this request. Check the server configuration.",
  quota: "Google's Gemini limit was reached. Try again later.",
  forbidden: "Sign in with household editing access to use Gemini.",
  disabled: "Gemini checks are turned off on the server.",
  invalid: "Recipe too large or unsupported. Local checks only.",
  unavailable: "Gemini unavailable. Local checks only."
};

export function useRecipeVerification(email: string | null, householdId: string | null, draftId: string,
  setDraft: Dispatch<SetStateAction<ImportDraft>>, aliases: Record<string, string>) {
  const scope = email && householdId ? "weekwise-gemini:" + email + ":" + householdId : "";
  const [preference, setPreference] = useState({ scope: "", enabled: false });
  const [result, setResult] = useState({ id: "", message: "", pending: false });
  const active = useRef<AbortController | null>(null);
  const consent = useRef("");
  const available = !!scope && preference.scope === scope;
  const enabled = available && preference.enabled;

  useEffect(() => {
    if (!scope) return;
    const controller = new AbortController();
    fetch("/api/import/verify", { signal: controller.signal, cache: "no-store" })
      .then(r => r.json()).then(config => {
        if (!controller.signal.aborted && config.enabled) {
          let saved = false;
          try { saved = localStorage.getItem(scope) === "yes"; } catch { /* Require opt-in again. */ }
          consent.current = saved ? scope : "";
          setPreference({ scope, enabled: saved });
        }
      }).catch(() => {});
    return () => { consent.current = ""; controller.abort(); active.current?.abort(); };
  }, [scope]);

  function toggle(value: boolean) {
    consent.current = value ? scope : "";
    if (!value) {
      active.current?.abort();
      setResult({ id: "", message: "", pending: false });
    }
    setPreference({ scope, enabled: value });
    try { localStorage.setItem(scope, value ? "yes" : "no"); } catch { /* Session only. */ }
  }

  async function check(snapshot: ImportDraft, reviewOnly = false) {
    // A long-running OCR import may finish after an opt-out or household switch.
    if (!enabled || consent.current !== scope || snapshot.importedFrom === "manual" || snapshot.verification ||
        !(snapshot.sourceText || snapshot.rawText || snapshot.photoDataUrl)) return;
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    const id = snapshot.id;
    setResult({ id, message: "Checking with Gemini...", pending: true });
    let message = messages.unavailable;
    try {
      const session = (await getSupabaseClient()?.auth.getSession())?.data.session;
      if (!session || session.user.email !== email || controller.signal.aborted) { message = messages.forbidden; return; }
      const response = await fetch("/api/import/verify", {
        method: "POST", signal: controller.signal,
        headers: { "content-type": "application/json", authorization: "Bearer " + session.access_token },
        body: JSON.stringify({ householdId, ...verificationInput(snapshot) })
      });
      const data = await response.json();
      if (controller.signal.aborted) return;
      if (data.status !== "checked") { message = messages[data.status] || messages.unavailable; return; }
      // A restored draft may already contain edits made before the request started.
      const findings = reviewOnly ? data.findings.map((f: Finding) => ({ ...f, certain: false })) : data.findings;
      setDraft(current => applyVerification(current, snapshot, findings, data.model, aliases, data.uncertain));
      message = "";
    } catch { /* Local review always remains available. */ }
    finally {
      if (!controller.signal.aborted) setResult({ id, message, pending: false });
    }
  }

  return { available, enabled, toggle, check, pending: result.id === draftId && result.pending,
    message: result.id === draftId ? result.message : "" };
}

export function VerificationSummary({ draft, message, setDraft }: {
  draft: ImportDraft; message: string; setDraft: Dispatch<SetStateAction<ImportDraft>>;
}) {
  const changes = draft.verification?.changes ?? [];
  return <>
    <small role="status">{message || (draft.verification?.uncertain ? "Gemini was unsure. Check against the original." : "Gemini checked")}</small>
    {changes.length > 0 && <details className="recipe-issues">
      <summary>Gemini corrections ({changes.length})</summary>
      {changes.map(({ ingredientId, field, before, after }, index) => {
        const row = draft.ingredients.find(i => i.id === ingredientId);
        return <div key={index}>
          {row?.name}: {before} to {after}
          {row && row[field] === after && <button type="button" className="text-button" onClick={() =>
            setDraft(current => ({ ...current, ingredients: current.ingredients.map(i =>
              i.id === ingredientId && i[field] === after ? { ...i, [field]: before, reviewed: false } : i),
              verification: current.verification && { ...current.verification, changes: changes.filter((_, n) => n !== index) }
            }))}>Undo</button>}
        </div>;
      })}
    </details>}
  </>;
}
