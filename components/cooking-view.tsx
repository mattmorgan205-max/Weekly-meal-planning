"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, ExternalLink, List, Monitor } from "lucide-react";
import { cookingQuantity, type Ingredient, type PlannedRecipePortions, type Recipe } from "@/lib/domain";

function KeepScreenAwake() {
  const supported = typeof window !== "undefined" && window.isSecureContext && !!navigator.wakeLock?.request;
  const [wanted, setWanted] = useState(false);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    if (!wanted || !supported) return;
    let lock: WakeLockSentinel | undefined;
    let attempt = 0;
    function release() {
      attempt++;
      const previous = lock;
      lock = undefined;
      if (previous && !previous.released) void previous.release().catch(() => {});
    }
    async function acquire() {
      const id = ++attempt;
      try {
        const granted = await navigator.wakeLock.request("screen");
        if (id !== attempt) {
          await granted.release();
          return;
        }
        lock = granted;
        function released() {
          if (lock !== granted) return;
          lock = undefined;
          if (document.visibilityState === "visible") {
            setWanted(false);
            setNotice("Your device released the screen. You can switch it on again.");
          }
        }
        if (granted.released) released();
        else {
          setNotice("");
          granted.addEventListener("release", released, { once: true });
        }
      } catch {
        if (attempt !== id || document.visibilityState !== "visible") return;
        setWanted(false);
        setNotice("Your device couldn't keep the screen awake. Check its power-saving settings.");
      }
    }
    function visibility() {
      if (document.visibilityState !== "visible") release();
      else if (!lock || lock.released) {
        setNotice("Requesting screen wake lock...");
        void acquire();
      }
    }
    visibility();
    document.addEventListener("visibilitychange", visibility);
    return () => { document.removeEventListener("visibilitychange", visibility); release(); };
  }, [wanted, supported]);

  return <div className="cook-wake">
    <label><Monitor size={17} aria-hidden="true" />Keep screen awake
      <input type="checkbox" role="switch" checked={wanted} disabled={!supported}
        onChange={e => { setNotice(""); setWanted(e.target.checked); }} />
    </label>
    <small role="status">{supported ? notice : "Screen wake lock isn't available in this browser."}</small>
  </div>;
}

export function CookingView({ active, recipe, ingredients, portions, sourceUrl, minutes, onFinish }: {
  active: boolean; recipe: Recipe; ingredients: Ingredient[]; portions?: PlannedRecipePortions;
  sourceUrl?: string; minutes?: number; onFinish: () => void;
}) {
  const steps = recipe.instructions.map(s => s.trim()).filter(s => s && !/^(?:add cooking instructions\.?|review the photo.*)$/i.test(s));
  const [step, setStep] = useState(0);
  const methodList = useRef<HTMLOListElement>(null);
  if (!active) return null;
  const index = Math.min(step, Math.max(0, steps.length - 1));
  function selectStep(next: number) {
    setStep(next);
    methodList.current?.children[next]?.scrollIntoView({ block: "nearest" });
  }
  return <div className="cooking-view">
    <div className="cook-summary">
      <p><strong>{portions ? `${cookingQuantity(portions.peopleCount)} planned portion${portions.peopleCount === 1 ? "" : "s"}` : `Serves ${recipe.servings}`}</strong>
        {minutes ? ` · ${minutes} mins total` : ""}</p>
      <KeepScreenAwake />
    </div>
    <div className="cook-columns">
      <section className="cook-method" aria-label="Method">
        {steps.length ? <>
          <h3>Method</h3>
          {portions && portions.peopleCount !== recipe.servings && <small>Method as written for {recipe.servings} portions.</small>}
          <div className="cook-controls">
            <button className="icon-button" type="button" title="Previous step" aria-label="Previous step" disabled={!index} onClick={() => selectStep(index - 1)}>
              <ArrowLeft size={18} /></button>
            <span className="eyebrow" role="status">Step {index + 1} of {steps.length}</span>
            {index + 1 < steps.length ?
              <button className="primary-button" type="button" onClick={() => selectStep(index + 1)}>Next step <ArrowRight size={16} /></button>
              : <button className="primary-button" type="button" aria-label="Finish cooking" onClick={onFinish}><Check size={16} />Finish</button>}
          </div>
          <ol className="cook-steps" role="list" ref={methodList}>{steps.map((instruction, n) =>
            <li key={n}>
              <button type="button" aria-current={n === index ? "step" : undefined}
                aria-label={`Step ${n + 1}: ${instruction}`} onClick={() => setStep(n)}>
                <strong aria-hidden="true">{n + 1}.</strong><span>{instruction}</span>
              </button>
            </li>
          )}</ol>
        </> : <><h3>Method</h3><p>No method saved for this recipe.</p></>}
        {sourceUrl && <a className="cook-source" href={sourceUrl} target="_blank" rel="noreferrer">Original recipe <ExternalLink size={15} /></a>}
        {recipe.notes && <details><summary>Recipe notes</summary><p className="cook-notes">{recipe.notes}</p></details>}
      </section>
      <section className="cook-ingredients" aria-label="Ingredients">
        <h3><List size={19} aria-hidden="true" />Ingredients</h3>
        {ingredients.length ? <ul>{ingredients.map(i => {
          const amount = [i.quantity !== undefined && cookingQuantity(i.quantity), i.unit,
            i.packSize && i.packUnit && `(${i.packSize} ${i.packUnit} each)`].filter(Boolean).join(" ");
          const note = separateNote(i, amount);
          return <li key={i.id}><strong>{amount}</strong> {i.name}
            {i.role === "side" && <small> · side</small>}{note && <small> · {note}</small>}
          </li>;
        })}</ul> : <p>{portions?.peopleCount === 0 ? (portions.notes === "Leftovers" ?
          "Leftovers: no extra ingredients to cook." : "No portions planned for this meal.") : "No ingredients listed."}</p>}
      </section>
    </div>
  </div>;
}

function separateNote(ingredient: Ingredient, amount: string) {
  const comparable = (s = "") => s.trim().toLowerCase().replace(/\s+/g, " ");
  const note = comparable(ingredient.note);
  // Imported cookbook notes often copy the unscaled source line verbatim.
  if (!note || [ingredient.originalLine, ingredient.name, amount + " " + ingredient.name].some(s => comparable(s) === note)) return;
  return ingredient.note?.trim();
}
