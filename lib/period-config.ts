import type { SupabaseClient } from "@supabase/supabase-js";
import type { PeriodConfig } from "./period";

export async function loadPeriodConfig(supabase: SupabaseClient, householdId: string): Promise<PeriodConfig> {
  const [{ data: rules }, { data: overrides }] = await Promise.all([
    supabase
      .from("budget_period_rules")
      .select("effective_month, mode, start_day, weekend")
      .eq("household_id", householdId),
    supabase.from("budget_period_overrides").select("month, starts_on").eq("household_id", householdId),
  ]);

  return {
    rules: (rules ?? []).map((r) => ({
      effectiveMonth: r.effective_month.slice(0, 7),
      mode: r.mode,
      day: r.start_day,
      weekend: r.weekend,
    })),
    overrides: Object.fromEntries((overrides ?? []).map((o) => [o.month.slice(0, 7), o.starts_on])),
  };
}
