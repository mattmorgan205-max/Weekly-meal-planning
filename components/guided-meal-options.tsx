"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { canonicalizeIngredientName, createId, displayQuantity, ingredientIncludedInShopping, parseIngredientLine, plannedRecipeIngredients, type Ingredient, type PlannedMeal, type Recipe } from "@/lib/domain";
import { MealIngredientChoices } from "./meal-ingredient-choices";

export function GuidedMealOptions({ recipe, meal, exclusions, onEdit, onClose }: {
  exclusions?: string[];
  recipe: Recipe; meal: PlannedMeal; onEdit: (edit: (current: PlannedMeal) => PlannedMeal) => void; onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null), titleId = useId();
  const [custom, setCustom] = useState("");
  useEffect(() => { const dialog = ref.current; dialog?.showModal(); return () => { dialog?.close(); }; }, []);
  const sides = meal.extraSideIngredients ?? [];
  const available = recipe.ingredients.filter(row => row.role === "side" && !sides.some(s =>
    (s.choiceGroup && s.choiceGroup === row.choiceGroup) || canonicalizeIngredientName(s.name).canonicalName === canonicalizeIngredientName(row.name).canonicalName));
  function addSide(row: Ingredient, scale: boolean) {
    const id = createId("planned_side");
    onEdit(current => ({ ...current, extraSideIngredients: [...(current.extraSideIngredients ?? []), {
      ...row, id, role: "side", quantity: row.quantity === undefined ? undefined : row.quantity * (scale ? current.peopleCount / Math.max(1, recipe.servings) : 1)
    }] }));
  }
  return <dialog ref={ref} className="guided-options-dialog" aria-labelledby={titleId} onClose={event => { if (!event.currentTarget.open) onClose(); }}>
    <header className="section-heading"><div><small>Meal options</small><h3 id={titleId}>{recipe.title}</h3></div>
      <button type="button" className="icon-button" aria-label="Close meal options" onClick={() => ref.current?.close()}><X size={16}/></button></header>
    <MealIngredientChoices ingredients={recipe.ingredients} ids={meal.selectedIngredientIds} title={recipe.title}
      onChange={selectedIngredientIds => onEdit(current => ({ ...current, selectedIngredientIds }))} />
    <section><h4>Sides</h4>
      {!!available.length && <select aria-label="Add optional side" value="" onChange={e => { const side = available.find(i => i.id === e.target.value); if (side) addSide(side, true); }}>
        <option value="">Add optional side...</option>{available.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}</select>}
      {sides.map(s => <div key={s.id} className="guided-option-side"><span>{s.name}</span><small>{displayQuantity(s.quantity, s.unit)}</small>
        <button type="button" className="icon-button danger" title={`Remove side: ${s.name}`} onClick={() => onEdit(current => ({ ...current, extraSideIngredients: current.extraSideIngredients?.filter(i => i.id !== s.id) }))}><Trash2 size={14}/></button></div>)}
      <form className="guided-option-side" onSubmit={e => { e.preventDefault(); if (custom.trim()) { addSide(parseIngredientLine(custom.trim()), false); setCustom(""); } }}>
        <input aria-label="Custom side for this meal" placeholder="Custom side, e.g. 200g rice" value={custom} onChange={e => setCustom(e.target.value)} />
        <button type="submit" className="icon-button" title="Add custom side" disabled={!custom.trim()}><Plus size={15}/></button></form>
    </section>
    {meal.peopleCount > 0 && <details><summary>Exclude from shopping list</summary>
      {plannedRecipeIngredients(recipe, meal).map(row => {
        const defaultIncluded = ingredientIncludedInShopping(row, exclusions);
        return <label className="toggle-line" key={row.id}><input type="checkbox" checked={!(meal.shoppingInclusions?.[row.id] ?? defaultIncluded)}
          onChange={e => {
            const include = !e.target.checked;
            onEdit(current => {
              const overrides = { ...current.shoppingInclusions };
              if (include === defaultIncluded) delete overrides[row.id]; else overrides[row.id] = include;
              return { ...current, shoppingInclusions: Object.keys(overrides).length ? overrides : undefined };
            });
          }} />{row.name}</label>;
      })}
    </details>}
    <button className="primary-button" onClick={() => ref.current?.close()}>Done</button>
  </dialog>;
}
