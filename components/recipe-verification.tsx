"use client";

import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import type { ImportDraft } from "@/lib/domain";
import type { PhotoInput } from "@/lib/gemini-photo";
import { Check, Undo2 } from "lucide-react";
import { acceptSuggestion, applyVerification, verificationInput } from "@/lib/recipe-verification";
import { acknowledgeReviewIssues, type ReviewIssue } from "@/lib/recipe-review";
import { getSupabaseClient } from "@/lib/supabase-client";

const messages: Record<string, string> = {
  truncated: "Gemini reached its reply limit before finishing.",
  timeout: "Gemini took too long to reply.",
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
  setDraft: Dispatch<SetStateAction<ImportDraft>>) {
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

  async function request(payload: PhotoInput | ReturnType<typeof verificationInput>, signal: AbortSignal) {
    const session = (await getSupabaseClient()?.auth.getSession())?.data.session;
    if (!enabled || consent.current !== scope || !session || session.user.email !== email || signal.aborted) {
      return { status: "forbidden" };
    }
    const response = await fetch("/api/import/verify", {
      method: "POST", signal,
      headers: { "content-type": "application/json", authorization: "Bearer " + session.access_token },
      body: JSON.stringify({ householdId, ...payload })
    });
    return response.json();
  }

  async function extractPhoto(image: string, crop: PhotoInput["crop"], signal: AbortSignal): Promise<ImportDraft> {
    const data = await request({ mode: "photo", crop, image }, signal).catch(() => null);
    if (data?.status === "extracted" && data.draft?.importedFrom === "photo") return data.draft;
    if (data?.status === "unreadable") throw Error("Gemini couldn't read a complete recipe from this crop.");
    const message = messages[data?.status] || messages.unavailable;
    throw Error(message.replace(" Local checks only.", ""));
  }

  async function check(snapshot: ImportDraft) {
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
      const data = await request(verificationInput(snapshot), controller.signal);
      if (controller.signal.aborted) return;
      if (data.status !== "checked") { message = messages[data.status] || messages.unavailable; return; }
      setDraft(current => applyVerification(current, snapshot, data.findings, data.model, data.uncertain));
      message = "";
    } catch { /* Local review always remains available. */ }
    finally {
      if (!controller.signal.aborted) setResult({ id, message, pending: false });
    }
  }

  return { available, enabled, toggle, check, extractPhoto, pending: result.id === draftId && result.pending,
    message: result.id === draftId ? result.message : "" };
}

export function VerificationSummary({ draft, message, setDraft, issues, excluded }: {
  draft: ImportDraft; message: string; setDraft: Dispatch<SetStateAction<ImportDraft>>;
  issues: ReviewIssue[]; excluded: string[];
}) {
  const changes = draft.verification?.changes ?? [];
  const proposals = issues.filter(issue => issue.proposal);
  const [decision, setDecision] = useState<{ before: ImportDraft; after: ImportDraft; message: string }>();
  const undo = useRef<HTMLButtonElement>(null);
  const canUndo = decision?.after === draft;
  function decide(issue: ReviewIssue, apply: boolean) {
    if (!issue.proposal) return;
    const after = apply ? acceptSuggestion(draft, issue.key, excluded) : acknowledgeReviewIssues(draft, [issue]);
    if (after === draft) return;
    setDecision({ before: draft, after, message: issue.proposal.label + (apply ? " updated" : " kept") });
    setDraft(current => current === draft ? after : current);
    requestAnimationFrame(() => undo.current?.focus({ preventScroll: true }));
  }
  return <>
    <div className="gemini-status">
      <strong role="status">{message || (proposals.length ? "Gemini suggestions (" + proposals.length + ")" :
        draft.verification?.photoExtraction ? "Photo read by Gemini" :
        draft.verification?.uncertain ? "Gemini was unsure. Check against the original." : "Gemini checked")}</strong>
      {canUndo && <span><span role="status">{decision.message}</span>
        <button ref={undo} className="text-button" type="button" onClick={() => {
          setDraft(current => current === decision.after ? decision.before : current);
          setDecision(undefined);
        }}><Undo2 size={14} />Undo</button></span>}
    </div>
    {proposals.length > 0 && <ul className="gemini-proposals" aria-label="Gemini suggestions">
      {proposals.map(issue => {
        const { label, quote, before, after } = issue.proposal!;
        return <li key={issue.key}>
          <div>
            <strong>{label}</strong>
            <div><span>{before}</span> &rarr; <b>{after}</b></div>
            <small>Source: {quote}</small>
          </div>
          <div className="button-row">
            <button type="button" className="text-button" aria-label={"Keep " + label + ": " + before}
              onClick={() => decide(issue, false)}>Keep</button>
            <button type="button" className="primary-button" aria-label={"Apply " + label + ": " + after}
              onClick={() => decide(issue, true)}><Check size={15} />Apply</button>
          </div>
        </li>;
      })}
    </ul>}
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
