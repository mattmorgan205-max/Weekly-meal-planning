"use client";

import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import type { ImportDraft } from "@/lib/domain";
import { applyVerification, verificationInput } from "@/lib/recipe-verification";
import { getSupabaseClient } from "@/lib/supabase-client";

const messages: Record<string, string> = {
  budget: "Monthly Gemini limit reached. Local checks only.",
  rate: "Household check limit reached. Local checks only.",
  duplicate: "Recently submitted. Local checks only on this copy.",
  invalid: "Recipe too large or unsupported. Local checks only.",
  unavailable: "Gemini unavailable. Local checks only."
};

export function useRecipeVerification(email: string | null, householdId: string | null, draftId: string,
  setDraft: Dispatch<SetStateAction<ImportDraft>>, aliases: Record<string, string>) {
  const scope = email && householdId ? "weekwise-gemini:" + email + ":" + householdId : "";
  const [preference, setPreference] = useState({ scope: "", enabled: false });
  const [result, setResult] = useState({ id: "", message: "" });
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
      setResult({ id: "", message: "" });
    }
    setPreference({ scope, enabled: value });
    try { localStorage.setItem(scope, value ? "yes" : "no"); } catch { /* Session only. */ }
  }

  async function check(snapshot: ImportDraft) {
    // A long-running OCR import may finish after an opt-out or household switch.
    if (!enabled || consent.current !== scope || snapshot.importedFrom === "manual" || snapshot.verification ||
        !(snapshot.sourceText || snapshot.rawText || snapshot.photoDataUrl)) return;
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    const id = snapshot.id;
    setResult({ id, message: "Checking with Gemini..." });
    let message = messages.unavailable;
    try {
      const session = (await getSupabaseClient()?.auth.getSession())?.data.session;
      if (!session || session.user.email !== email || controller.signal.aborted) return;
      const response = await fetch("/api/import/verify", {
        method: "POST", signal: controller.signal,
        headers: { "content-type": "application/json", authorization: "Bearer " + session.access_token },
        body: JSON.stringify({ householdId, ...verificationInput(snapshot) })
      });
      const data = await response.json();
      if (controller.signal.aborted) return;
      if (data.status !== "checked") { message = messages[data.status] || messages.unavailable; return; }
      setDraft(current => applyVerification(current, snapshot, data.findings, data.model, aliases, data.uncertain));
      message = "";
    } catch { /* Local review always remains available. */ }
    finally {
      if (!controller.signal.aborted) setResult({ id, message });
    }
  }

  return { available, enabled, toggle, check, message: result.id === draftId ? result.message : "" };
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
