"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { addDays, isoOf, isoToday, monthKey, shiftMonth, toDate } from "@/lib/month";
import { applySettings, isOrdered, periodEndLimits, periodOf, type PeriodSettings } from "@/lib/period";
import { loadPeriodConfig } from "@/lib/period-config";

function refresh() {
  revalidatePath("/");
  revalidatePath("/summary");
  revalidatePath("/settings");
}

export async function savePeriodSettings(
  householdId: string,
  settings: PeriodSettings,
  when: "current" | "next"
) {
  if (settings.mode === "payday" && !(Number.isInteger(settings.day) && settings.day >= 1 && settings.day <= 31)) {
    return { error: "Podaj dzień od 1 do 31." };
  }

  const supabase = await createClient();
  const { config, effective } = applySettings(await loadPeriodConfig(supabase, householdId), settings, when, isoToday());
  if (!isOrdered(config, effective)) return { error: "Przy tych ustawieniach jeden z okresów nie miałby ani jednego dnia." };

  const month = `${monthKey(effective)}-01`;
  const { error } = await supabase.from("budget_period_rules").upsert(
    { household_id: householdId, effective_month: month, mode: settings.mode, start_day: settings.day, weekend: settings.weekend },
    { onConflict: "household_id,effective_month" }
  );
  if (error) return { error: error.message };

  // Nowe ustawienie zastepuje wszystko, co bylo zaplanowane na pozniej, lacznie z recznymi datami.
  const { error: rulesError } = await supabase
    .from("budget_period_rules")
    .delete()
    .eq("household_id", householdId)
    .gt("effective_month", month);
  if (rulesError) return { error: rulesError.message };

  const { error: overridesError } = await supabase
    .from("budget_period_overrides")
    .delete()
    .eq("household_id", householdId)
    .gte("month", month);
  if (overridesError) return { error: overridesError.message };

  refresh();
  return { error: null };
}

/** Zmienia ostatni dzien trwajacego okresu; null przywraca date wynikajaca z ustawien. */
export async function setCurrentPeriodEnd(householdId: string, end: string | null) {
  const supabase = await createClient();
  const config = await loadPeriodConfig(supabase, householdId);
  const today = isoToday();
  const current = periodOf(config, today);
  const nextMonth = `${monthKey(shiftMonth(current, 1))}-01`;

  if (end === null) {
    const { error } = await supabase
      .from("budget_period_overrides")
      .delete()
      .eq("household_id", householdId)
      .eq("month", nextMonth);
    if (error) return { error: error.message };
    refresh();
    return { error: null };
  }

  const { min, max } = periodEndLimits(config, current, today);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(end) || end < min || end > max) {
    return { error: `Koniec okresu musi wypaść między ${min} a ${max}.` };
  }

  const { error } = await supabase
    .from("budget_period_overrides")
    .upsert(
      { household_id: householdId, month: nextMonth, starts_on: isoOf(addDays(toDate(end), 1)) },
      { onConflict: "household_id,month" }
    );
  if (error) return { error: error.message };
  refresh();
  return { error: null };
}
