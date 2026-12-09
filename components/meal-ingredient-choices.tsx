"use client";

import { ingredientChoiceGroups, type Ingredient } from "@/lib/domain";

export function MealIngredientChoices({ ingredients, ids = [], title, onChange }: {
  ingredients: Ingredient[]; ids?: string[]; title: string; onChange: (ids: string[]) => void;
}) {
  return <>{ingredientChoiceGroups(ingredients).map(({ key, options }) => <label key={key} className="meal-choice-control">
    <span>{key || "Meal choice"}</span>
    <select aria-label={key || `Ingredient choice for ${title}`} value={options.find(i => ids.includes(i.id))?.id ?? (key ? options[0].id : "")}
      onChange={event => onChange([...ids.filter(id => !options.some(i => i.id === id)), ...(event.target.value ? [event.target.value] : [])])}>
      {!key && <option value="">Choose when cooking</option>}
      {options.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}
    </select>
  </label>)}</>;
}
