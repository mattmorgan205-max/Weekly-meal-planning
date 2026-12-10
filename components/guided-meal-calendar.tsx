"use client";

import { useEffect, useState } from "react";
import { CornerDownRight, Plus, SlidersHorizontal, Trash2, Undo2, Wand2 } from "lucide-react";
import { GuidedMealOptions } from "./guided-meal-options";
import { addDays, formatDateKey, type AppState, type DinnerAttendance, type MealSlot, type PlannedMeal } from "@/lib/domain";
import { attendanceForSlot, attendancePortions, dinerIsSelected, dinnerNeedsMeal, recipeAllowedForState, scaleMealPortions } from "@/lib/guided-shop";
import { mealCalendarDays, mealSource } from "@/lib/guided-planning";
import type { GuidedDragControls } from "./guided-meal-workspace";
import { DinerBadge, dinerBadgeCodes } from "./diner-badge";

const dayLabel = (date: string) => new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" }).format(new Date(`${date}T12:00:00`));

export function GuidedMealCalendar({ state, updateState, controls, onOpenMeal, onOpenRecipe, onRemove, onAddLeftovers }: {
  state: AppState; updateState: (updater: (state: AppState) => AppState) => void; controls: GuidedDragControls;
  onOpenMeal: (date: string, slot: MealSlot) => void; onOpenRecipe: (id: string, portions: PlannedMeal) => void;
  onRemove: (id: string) => void; onAddLeftovers: (meal: PlannedMeal) => void;
}) {
  const shop = state.guidedShop!, diners = state.settings.diners ?? [];
  const codes = dinerBadgeCodes(diners);
  const [today, setToday] = useState(() => formatDateKey(new Date()));
  const [notice, setNotice] = useState("");
  const [optionsId, setOptionsId] = useState("");
  const editing = state.plannedMeals.find(row => row.id === optionsId);
  const editingRecipe = editing && state.recipes.find(row => row.id === editing.recipeId);
  const [deleted, setDeleted] = useState<{ meal: PlannedMeal; excluded: boolean; remainingIds: string[]; attendance?: DinnerAttendance } | null>(null);
  useEffect(() => {
    const refresh = () => setToday(formatDateKey(new Date()));
    const timer = setInterval(refresh, 60_000); window.addEventListener("focus", refresh);
    return () => { clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, []);
  function slotWasRefilled(current: AppState, deletion: NonNullable<typeof deleted>) {
    return current.plannedMeals.some(row => row.date === deletion.meal.date && row.slot === deletion.meal.slot && !deletion.remainingIds.includes(row.id));
  }
  const canUndo = deleted && !slotWasRefilled(state, deleted);
  function undo() {
    if (!deleted) return;
    updateState(current => {
      if (slotWasRefilled(current, deleted)) return current;
      let meal = deleted.meal;
      if (meal.portionSource === "diners" && meal.notes !== "Leftovers" && (meal.slot === "dinner" || meal.slot === "lunch")) meal = scaleMealPortions(meal, dinnerNeedsMeal(attendanceForSlot(current, meal.date, meal.slot)) ? attendancePortions(attendanceForSlot(current, meal.date, meal.slot), current.settings.defaultPeople) + (meal.extraPortions ?? 0) : 0);
      return { ...current, plannedMeals: [...current.plannedMeals, meal],
        dinnerAttendance: meal.notes === "Guided dinner status" && deleted.attendance ? { ...current.dinnerAttendance, [meal.date]: deleted.attendance } : current.dinnerAttendance,
        guidedShop: { ...current.guidedShop!, excludedRecipeIds: deleted.excluded ? current.guidedShop!.excludedRecipeIds : current.guidedShop!.excludedRecipeIds.filter(id => id !== meal.recipeId) } };
    });
    setDeleted(null); setNotice("Meal restored.");
  }
  return <>
    {notice && (!deleted || canUndo) && <div className="meal-calendar-notice" role="status">{notice}{deleted && <button className="text-button" type="button" onClick={undo}><Undo2 size={14} />Undo</button>}</div>}
    <div className="meal-calendar-scroll" tabIndex={0} aria-label="Lunch and dinner calendar">
      <div className="meal-calendar-grid">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(day => <div className="meal-calendar-weekday" key={day}>{day}</div>)}
        {mealCalendarDays(shop.startDate, shop.endDate).map(date => {
          const selected = date >= shop.startDate && date <= shop.endDate;
          return <section key={date} className={`meal-calendar-day ${selected ? "is-shopping-day" : "outside-shop"} ${selected && date === today ? "is-today" : ""}`} aria-label={dayLabel(date)} aria-current={selected && date === today ? "date" : undefined}>
            <header><time dateTime={date}>{new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(new Date(`${date}T12:00:00`))}</time>{selected && date === today && <span>Today</span>}</header>
            <div className="meal-calendar-day-meta">
              {state.dayNotes[date] && <p title={state.dayNotes[date]}>{state.dayNotes[date]}</p>}
            </div>
            {(["lunch", "dinner"] as const).map(slot => {
              const meals = state.plannedMeals.filter(meal => meal.date === date && meal.slot === slot);
              const attendance = attendanceForSlot(state, date, slot);
              const names = diners.filter(diner => dinerIsSelected(attendance, diner.id)).map(diner => diner.name).join(", ");
              const summary = [names, attendance.guests ? `${attendance.guests} guest portions` : ""].filter(Boolean).join(" + ") || "No diners";
              const allowed = selected && dinnerNeedsMeal(attendance);
              const drop = selected ? controls.dropProps(date, slot) : {};
              const noDiners = selected && attendancePortions(attendance, 0) === 0;
              return <div {...drop} className={`meal-calendar-slot ${slot} ${noDiners ? "no-diners" : ""} ${drop.className ?? ""}`} key={slot} aria-label={`${slot} on ${date}`}>
                <div className="meal-slot-top"><div className="meal-calendar-slot-heading"><span>{slot === "lunch" ? "Lunch" : "Dinner"}</span>{allowed && <button className="icon-button" type="button" title={`Add ${slot} on ${date}`} onClick={() => onOpenMeal(date, slot)}><Plus size={13} /></button>}</div>
                {selected && <div className="meal-slot-diners" aria-label={`${slot} diners: ${summary}`}>
                  {diners.map((diner, index) => dinerIsSelected(attendance, diner.id) && <DinerBadge key={diner.id} diner={diner} index={index} code={codes[index]} />)}
                  {attendance.guests > 0 && <span className="diner-guest-badge">{attendance.guests} guest portions</span>}
                  {!names && !attendance.guests && <span>No diners</span>}
                </div>}</div>
                {meals.map(meal => {
                  const recipe = state.recipes.find(row => row.id === meal.recipeId), title = recipe?.title ?? meal.manualTitle ?? "Meal";
                  const placeholder = meal.notes === "Guided dinner status", source = mealSource(recipe);
                  const tileDrop = selected && !placeholder ? controls.dropProps(date, slot, meal.id) : {};
                  return <article key={meal.id} {...(selected && !placeholder ? controls.mealDragProps(meal) : {})} {...tileDrop} className={`meal-calendar-tile ${tileDrop.className ?? ""}`} aria-label={title}>
                    <button className="meal-calendar-title" type="button" title={title} disabled={!recipe} onClick={() => recipe && onOpenRecipe(recipe.id, meal)}>{title}</button>
                    {!placeholder && (source.href ? <a className="meal-calendar-source" title={source.href} href={source.href} target="_blank" rel="noreferrer" draggable={false}>{source.label}</a> : <small className="meal-calendar-source" title={source.label}>{source.label}</small>)}
                    {meal.notes === "Leftovers" && <small className="meal-calendar-leftovers">Leftovers</small>}
                    {selected && slot === "lunch" && !allowed && <small className="meal-calendar-warning">Not shopping for this lunch</small>}
                    {selected && slot === "dinner" && recipe && !recipeAllowedForState(state, recipe, date) && <small className="meal-calendar-warning">{dinnerNeedsMeal(attendance) ? "Check diners" : "Not shopping for this dinner"}</small>}
                    {selected && <div className="meal-calendar-actions">
                      {!placeholder && controls.moveControl(meal)}
                      {recipe && !placeholder && <button type="button" className="icon-button" aria-haspopup="dialog" title={`Meal options for ${title}`} onClick={() => setOptionsId(meal.id)}><SlidersHorizontal size={14}/></button>}
                      {!placeholder && meal.notes !== "Leftovers" && <button className="icon-button" type="button" title={`Add leftovers of ${title} to tomorrow's lunch`} onClick={() => {
                        onAddLeftovers(meal); setDeleted(null);
                        const tomorrow = formatDateKey(addDays(new Date(`${date}T12:00:00`), 1));
                        setNotice(`Leftovers added to lunch on ${dayLabel(tomorrow)}${tomorrow > shop.endDate ? ", outside this shopping period" : ""}. No extra shopping ingredients added.`);
                      }}><CornerDownRight size={14} /></button>}
                      <button className="icon-button danger" type="button" title={`Remove ${title} from ${slot} on ${date}`} onClick={() => { setDeleted({ meal, remainingIds: meals.filter(row => row.id !== meal.id).map(row => row.id), excluded: shop.excludedRecipeIds.includes(meal.recipeId ?? ""), attendance: state.dinnerAttendance?.[date] }); setNotice(`${title} removed from ${dayLabel(date)} ${slot}.`); onRemove(meal.id); }}><Trash2 size={14} /></button>
                    </div>}
                  </article>;
                })}
                {!meals.length && slot === "dinner" && allowed && !state.settings.hiddenSlots.includes("dinner") ? <button type="button" className="meal-calendar-suggest" aria-label={`Suggest dinner for ${dayLabel(date)}`} onClick={() => controls.suggestDinner(date)}><Wand2 size={13} />Suggest</button> : !meals.length && <span className="meal-calendar-empty">{selected && !allowed ? (attendance.dinnerStatus === "out" ? "Eating out" : attendance.dinnerStatus === "leftovers" ? "Leftovers" : `No ${slot} needed`) : "-"}</span>}
              </div>;
            })}
          </section>;
        })}
      </div>
    </div>
    {editing && editingRecipe && <GuidedMealOptions key={editing.id} recipe={editingRecipe} meal={editing} exclusions={state.settings.excludedShoppingIngredients} onClose={() => setOptionsId("")}
      onEdit={edit => updateState(current => ({ ...current, plannedMeals: current.plannedMeals.map(row => row.id === editing.id && row.recipeId === editingRecipe.id ? edit(row) : row) }))} />}
  </>;
}
