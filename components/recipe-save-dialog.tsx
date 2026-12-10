"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { AlertTriangle, Check, Pencil, X } from "lucide-react";
import type { ImportDraft } from "@/lib/domain";
import { actionableImportWarnings, type ReviewIssue } from "@/lib/recipe-review";

export function RecipeSaveDialog({ draft, issues, suggestionAction, editing, busy, onClose, onEditMethod, onSave }: {
  draft: ImportDraft;
  issues: ReviewIssue[];
  suggestionAction?: (issue: ReviewIssue) => ReactNode;
  editing: boolean;
  busy: boolean;
  onClose: () => void;
  onEditMethod: () => void;
  onSave: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const missingMethod = issues.some(issue => issue.key === "method");
  const otherIssues = issues.filter(issue => issue.key !== "method");
  const warnings = actionableImportWarnings(draft.warnings);
  const ready = !issues.length && !warnings.length;

  useEffect(() => {
    const dialog = dialogRef.current;
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog?.showModal();
    editButtonRef.current?.focus({ preventScroll: true });
    return () => {
      dialog?.close();
      trigger?.focus({ preventScroll: true });
    };
  }, []);

  return (
    <dialog ref={dialogRef} className="modal-panel recipe-save-dialog" aria-modal="true" aria-labelledby="recipe-save-title" aria-describedby="recipe-save-description" onCancel={event => { event.preventDefault(); onClose(); }}>
      <div className="modal-heading">
        <div className="recipe-save-title">{ready ? <Check size={24} aria-hidden="true" /> : <AlertTriangle size={24} aria-hidden="true" />}<h2 id="recipe-save-title">{ready ? "Review complete" : missingMethod ? editing ? "Update without cooking instructions?" : "Save without cooking instructions?" : "Check recipe before saving"}</h2></div>
        <button type="button" className="icon-button" title="Close save warning" onClick={onClose}><X size={18} /></button>
      </div>
      <div className="recipe-save-body">
        <p id="recipe-save-description" role="status"><strong>{draft.title}</strong>{ready ? " is ready to save." : missingMethod ? " does not have cooking instructions yet." : " has review notes that still need your confirmation."}</p>
        {missingMethod && <p>{editing ? "Updating" : "Saving"} now will keep the ingredients and other details, but the method will remain incomplete.</p>}
        {(otherIssues.length > 0 || warnings.length > 0) && <><h3>{missingMethod ? "Other review notes" : "Review notes"}</h3><ul>
          {otherIssues.map(issue => <li key={issue.key}>
            {issue.ingredientId && <strong>{draft.ingredients.find(row => row.id === issue.ingredientId)?.name || "Unnamed ingredient"}: </strong>}
            {issue.message} {suggestionAction?.(issue)}
          </li>)}
          {warnings.map(message => <li key={message}>{message}</li>)}
        </ul></>}
      </div>
      <div className="recipe-save-actions">
        <button ref={editButtonRef} type="button" className="primary-button" onClick={missingMethod ? onEditMethod : onClose}><Pencil size={17} />{missingMethod ? "Add cooking instructions" : "Return to editing"}</button>
        <button type="button" className="text-button" disabled={busy || issues.some(issue => issue.blocking)} onClick={onSave}><Check size={17} />{ready ? editing ? "Update recipe" : "Save recipe" : missingMethod ? editing ? "Update without method" : "Save without method" : editing ? "Update recipe anyway" : "Save recipe anyway"}</button>
      </div>
    </dialog>
  );
}
