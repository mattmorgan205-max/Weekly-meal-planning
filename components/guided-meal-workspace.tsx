"use client";

import { useMemo, useState, type DragEvent, type HTMLAttributes, type ReactNode } from "react";
import { CalendarPlus, GripVertical, Trash2, Wand2, X } from "lucide-react";
import { createId, type AppState, type PlannedMeal, type RecipeReaction } from "@/lib/domain";
import { type AutoDinnerPlanMode, type AutoDinnerPlanResult } from "@/lib/dinner-planner";
import { shopDates } from "@/lib/guided-shop";
import { applyGuidedDinnerPreview, buildGuidedCalendarPlan, placeGuidedMeal, type GuidedMealSource, type GuidedMealSlot } from "@/lib/guided-planning";

import { DinerBadge, dinerBadgeCodes } from "./diner-badge";

type Payload = { kind: "planned" | "parked" | "recipe"; id: string };
type Suggestion = { recipeIds: string[]; coveredIngredients: string[]; missingIngredients: string[] };
type UpdateState = (updater: (state: AppState) => AppState) => void;
export type GuidedDragControls = {
  dropProps: (date: string | null, slot?: GuidedMealSlot, targetMealId?: string) => HTMLAttributes<HTMLElement>;
  mealDragProps: (meal: PlannedMeal) => HTMLAttributes<HTMLElement>;
  moveControl: (meal: PlannedMeal) => ReactNode;
  suggestDinner: (date: string) => void;
  parkMeal: (meal: PlannedMeal) => void;
};
const dragType = "application/x-weekwise-guided-meal";
const dayLabel = (date: string) => new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" }).format(new Date(`${date}T12:00:00`));

export function GuidedMealWorkspace({ state, updateState, suggestions, preferenceScores, reactions, onOpenRecipe, children }: {
  state: AppState; updateState: UpdateState; suggestions: Suggestion[]; preferenceScores: Record<string, number>;
  reactions: Record<string, RecipeReaction>; onOpenRecipe: (id: string) => void; children: (controls: GuidedDragControls) => ReactNode;
}) {
  const shop = state.guidedShop!, dates = shopDates(shop.startDate, shop.endDate);
  const diners = state.settings.diners ?? [], codes = dinerBadgeCodes(diners);
  const [start, setStart] = useState(shop.startDate), [end, setEnd] = useState(shop.endDate);
  const [mode, setMode] = useState<AutoDinnerPlanMode>("fill"), [variation, setVariation] = useState(0);
  const [lastPlan, setLastPlan] = useState<AutoDinnerPlanResult | null>(null);
  const [dragging, setDragging] = useState<Payload | null>(null), [over, setOver] = useState<string | null>(null);
  const [placement, setPlacement] = useState<Payload | null>(null), [message, setMessage] = useState("");
  const enabled = !state.settings.hiddenSlots.includes("dinner");
  function build(date?: string) {
    updateState(current => {
      if (current.guidedShop?.id !== shop.id) return current;
      const plan = buildGuidedCalendarPlan(current, { startDate: date ? shop.startDate : start, endDate: date ? shop.endDate : end,
        targetDate: date, mode, variationSeed: variation, recipePreferenceScores: preferenceScores, recipeReactions: reactions });
      if (!plan) return current;
      const count = plan.entries.length;
      setLastPlan(date ? null : plan);
      setMessage(count ? (date ? `Dinner added for ${dayLabel(date)}.` : `${count} ${count === 1 ? "dinner" : "dinners"} added to the calendar.`)
        : date ? `No matching dinner for ${dayLabel(date)}. You can still choose one manually.`
        : plan.warnings[0] ?? "No dinners to add.");
      setVariation(variation + 1);
      return applyGuidedDinnerPreview(current, plan);
    });
  }
  function sourceFor(payload: Payload, current = state): GuidedMealSource | null {
    if (payload.kind === "planned" || payload.kind === "parked") {
      const meal = (payload.kind === "planned" ? current.plannedMeals : current.guidedShop?.unplannedMeals ?? []).find(row => row.id === payload.id);
      return meal ? { kind: payload.kind, meal } : null;
    }
    const recipe = current.recipes.find(row => row.id === payload.id);
    return recipe ? { kind: "new", meal: { id: createId("meal"), date: start, slot: "dinner", recipeId: recipe.id, peopleCount: current.settings.defaultPeople, portionSource: "diners", notes: "Uses food already at home" } } : null;
  }
  function place(payload: Payload, date: string | null, slot: GuidedMealSlot = "dinner", targetMealId?: string) {
    const source = sourceFor(payload);
    if (!source) return;
    const result = placeGuidedMeal(state, source, date, slot, targetMealId);
    if (result.error) { setMessage(result.error); return; }
    if (result.state === state) { setPlacement(null); return; }
    updateState(current => {
      const freshSource = payload.kind === "planned" || payload.kind === "parked" ? sourceFor(payload, current) : source;
      if (!freshSource) return current;
      const next = placeGuidedMeal(current, freshSource, date, slot, targetMealId);
      if (next.error) return current;
      return next.state;
    });
    setLastPlan(null);
    setPlacement(null); setDragging(null); setOver(null);
    setMessage(date ? `Meal scheduled for ${dayLabel(date)}, ${slot}.` : "Meal moved to Meals to place.");
  }
  function dragProps(payload: Payload): HTMLAttributes<HTMLElement> {
    return { draggable: true, onDragStart: event => { event.dataTransfer.setData(dragType, JSON.stringify(payload)); event.dataTransfer.effectAllowed = payload.kind === "recipe" ? "copy" : "move"; setDragging(payload); }, onDragEnd: () => { setDragging(null); setOver(null); } };
  }
  function dropProps(date: string | null, slot: GuidedMealSlot = "dinner", targetMealId?: string): HTMLAttributes<HTMLElement> {
    const key = date ? `${date}:${slot}:${targetMealId ?? ""}` : "parked";
    return { className: over === key ? "is-drop-target" : undefined,
      onDragOver: event => { if (!event.dataTransfer.types.includes(dragType)) return; event.preventDefault(); event.stopPropagation(); event.dataTransfer.dropEffect = dragging?.kind === "recipe" ? "copy" : "move"; setOver(key); },
      onDragLeave: event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setOver(null); },
      onDrop: (event: DragEvent<HTMLElement>) => { event.preventDefault(); event.stopPropagation(); setOver(null); try { const payload = JSON.parse(event.dataTransfer.getData(dragType)) as Payload; if (["planned", "parked", "recipe"].includes(payload.kind) && typeof payload.id === "string") place(payload, date, slot, targetMealId); } catch { setMessage("That item cannot be moved here."); } } };
  }
  function handle(payload: Payload, title: string) {
    return <button type="button" className="icon-button meal-drag-handle" title={`Move ${title}`} {...dragProps(payload)} onClick={() => { setPlacement(payload); setMessage(""); }}><GripVertical size={16} /></button>;
  }
  const suggestionRows = useMemo(() => suggestions.slice(0, 3), [suggestions]);
  function recipeRow(payload: Payload, recipeId: string | undefined, title: string, detail?: string, remove?: () => void) {
    const recipe = state.recipes.find(row => row.id === recipeId);
    return <article className="guided-recipe-option" {...dragProps(payload)} key={`${payload.kind}:${payload.id}`}>
      {handle(payload, title)}
      <div className="guided-option-title"><button type="button" onClick={() => recipeId ? onOpenRecipe(recipeId) : setPlacement(payload)}>{title}</button>{detail && <small>{detail}</small>}</div>
      {recipe?.mealImageUrl && <img src={recipe.mealImageUrl} alt="" loading="lazy" className="guided-recipe-thumb" />}
      <button type="button" className="icon-button" title={`Schedule ${title}`} onClick={() => { setPlacement(payload); setMessage(""); }}><CalendarPlus size={16} /></button>
      {remove && <button type="button" className="icon-button danger" title={`Remove ${title} from suggestions`} onClick={remove}><X size={15} /></button>}
    </article>;
  }
  const selectedSource = placement ? sourceFor(placement) : null;
  return <div className={`guided-meal-workspace ${dragging ? "is-dragging" : ""}`}>
    <aside className="guided-planning-tools" aria-label="Dinner planning tools">
      <section className="guided-tool-section">
        <div className="guided-tool-heading"><h3>Food to use up</h3>{state.useUpIngredients.some(value => value.trim()) && <button type="button" className="icon-button" title="Clear food to use up" onClick={() => updateState(current => ({ ...current, useUpIngredients: [] }))}><Trash2 size={16} /></button>}</div>
        <textarea aria-label="Food to use up" rows={2} value={state.useUpIngredients.join("\n")} onChange={event => updateState(current => ({ ...current, useUpIngredients: event.target.value.split("\n") }))} />
        {suggestionRows.length > 0 && <details className="guided-food-matches"><summary>Matching meals</summary><div>
        {suggestionRows.map((suggestion, index) => <div className="guided-use-up-match" key={suggestion.recipeIds.join(":")}>
          <small>{index === 0 ? "Best match" : "Alternative"} · {suggestion.coveredIngredients.join(", ")}</small>
          {suggestion.recipeIds.map(id => { const recipe = state.recipes.find(row => row.id === id); return recipe ? recipeRow({ kind: "recipe", id }, id, recipe.title) : null; })}
          {suggestion.missingIngredients.length > 0 && <small>Still to use: {suggestion.missingIngredients.join(", ")}</small>}
        </div>)}
        </div></details>}
        {state.useUpIngredients.some(value => value.trim()) && !suggestionRows.length && <p className="muted">No matching dinners.</p>}
      </section>
      <section className="guided-tool-section guided-auto-plan">
        <h3>Auto-plan dinners</h3>
        <div className="guided-auto-dates"><label>From<select aria-label="Auto-plan start date" value={start} onChange={event => { setStart(event.target.value); if (end < event.target.value) setEnd(event.target.value); setLastPlan(null); }}>{dates.map(date => <option key={date} value={date}>{dayLabel(date)}</option>)}</select></label>
          <label>To<select aria-label="Auto-plan end date" value={end} onChange={event => { setEnd(event.target.value); setLastPlan(null); }}>{dates.filter(date => date >= start).map(date => <option key={date} value={date}>{dayLabel(date)}</option>)}</select></label></div>
        <div className="segmented-control" role="group" aria-label="Existing dinner behavior">{(["fill", "replace"] as const).map(value => <button type="button" key={value} className={mode === value ? "active" : ""} onClick={() => { setMode(value); setLastPlan(null); }}>{value === "fill" ? "Fill empty" : "Replace dinners"}</button>)}</div>
        <button className="primary-button" type="button" disabled={!enabled} onClick={() => build()}><Wand2 size={16} />Build plan</button>
        {!enabled && <p className="muted">Enable Dinner in Settings to auto-plan.</p>}
        {lastPlan && <details className="guided-plan-details"><summary>Last plan balance{lastPlan.warnings.length ? ` · ${lastPlan.warnings.length} notes` : ""}</summary>
          <dl>{(["vegetarian", "chicken", "fish", "pork-beef"] as const).map(category => <div key={category}><dt>{category}</dt><dd>{lastPlan.summary.categoryCounts[category]} / {lastPlan.summary.categoryTargets[category]}</dd></div>)}
            <div><dt>Quick</dt><dd>{lastPlan.summary.quickCount} / {lastPlan.summary.quickTarget}</dd></div><div><dt>Familiar</dt><dd>{lastPlan.summary.familiarCount} / {lastPlan.summary.familiarTarget}</dd></div></dl>
          {lastPlan.warnings.map(warning => <p key={warning}>{warning}</p>)}
        </details>}
      </section>
    </aside>
    <div className="guided-selected-days">
      <div className="guided-calendar-toolbar"><h3>Selected days</h3>
      <div className="calendar-diner-key" aria-label="Diner colour key">{diners.map((diner, index) => <DinerBadge key={diner.id} diner={diner} index={index} code={codes[index]} legend />)}</div>
      {message && <span role="status">{message}</span>}
      <details open={dragging ? true : undefined} {...dropProps(null)} className={`guided-unscheduled guided-tool-section ${over === "parked" ? "is-drop-target" : ""}`} aria-label="Meals to place">
        <summary>Meals to place <span>{shop.unplannedMeals?.length ?? 0}</span></summary>
        {!shop.unplannedMeals?.length && <p className="muted">No meals waiting</p>}
        {shop.unplannedMeals?.map(meal => recipeRow({ kind: "parked", id: meal.id }, meal.recipeId, state.recipes.find(row => row.id === meal.recipeId)?.title ?? meal.manualTitle ?? "Dinner", undefined,
          () => updateState(current => ({ ...current, guidedShop: { ...current.guidedShop!, unplannedMeals: current.guidedShop!.unplannedMeals?.filter(row => row.id !== meal.id),
            excludedRecipeIds: [...new Set([...current.guidedShop!.excludedRecipeIds, ...(meal.recipeId ? [meal.recipeId] : [])])] } }))))}
      </details></div>
      {children({ dropProps, suggestDinner: build, mealDragProps: meal => dragProps({ kind: "planned", id: meal.id }), moveControl: meal => handle({ kind: "planned", id: meal.id }, state.recipes.find(row => row.id === meal.recipeId)?.title ?? meal.manualTitle ?? "Meal"), parkMeal: meal => place({ kind: "planned", id: meal.id }, null) })}
    </div>
    {placement && selectedSource && <div className="modal-backdrop"><section className="modal-panel guided-place-dialog" role="dialog" aria-modal="true" aria-label="Choose meal slot" onKeyDown={event => { if (event.key === "Escape") setPlacement(null); }}>
      <div className="section-heading"><h2>Choose meal slot</h2><button autoFocus className="icon-button" type="button" title="Close day chooser" onClick={() => setPlacement(null)}><X size={18} /></button></div>
      <strong>{state.recipes.find(row => row.id === selectedSource.meal.recipeId)?.title ?? selectedSource.meal.manualTitle}</strong>
      {message && <p role="status">{message}</p>}
      <div className="guided-destination-list">{dates.flatMap(date => (["lunch", "dinner"] as const).flatMap(slot => {
        const existing = state.plannedMeals.filter(row => row.date === date && row.slot === slot);
        return (existing.length ? existing : [undefined]).map(target => {
          const error = placeGuidedMeal(state, selectedSource, date, slot, target?.id).error;
          const title = target ? state.recipes.find(row => row.id === target.recipeId)?.title ?? target.manualTitle ?? "Meal" : "Empty";
          return <button type="button" disabled={Boolean(error)} title={error ?? undefined} key={`${date}:${slot}:${target?.id ?? ""}`} onClick={() => place(placement, date, slot, target?.id)}><strong>{dayLabel(date)}<br />{slot === "lunch" ? "Lunch" : "Dinner"}</strong><small>{error ?? title}</small></button>;
        });
      }))}</div>
      <button className="text-button" type="button" onClick={() => place(placement, null)}>Keep in Meals to place</button>
    </section></div>}
  </div>;
}
