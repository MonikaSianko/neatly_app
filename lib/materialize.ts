import type { SupabaseClient } from "@supabase/supabase-js";
import { monthRange, type YearMonth } from "./month";
import { occurrences } from "./recurrence";

/**
 * Leniwa materializacja: przy otwarciu miesiaca dolicza brakujace
 * wystapienia regul cyklicznych jako wiersze w transactions.
 *
 * Kolejnosc obrony przed duplikatami (najpierw logika, potem indeks):
 * 1. Sprawdzamy, ktore daty juz istnieja dla danej reguly w tym miesiacu.
 * 2. Pomijamy terminy wykreslone z serii (recurring_skips) — rata skasowana albo przeniesiona
 *    na inny dzien zostawia po sobie wolny termin, ktory inaczej wygladalby jak brakujacy.
 * 3. Wstawiamy tylko reszte.
 * 4. Unikalny indeks (recurring_rule_id, date) chroni na wypadek wyscigu.
 */
export async function ensureMonthMaterialized(
  supabase: SupabaseClient,
  householdId: string,
  walletId: string,
  ym: YearMonth
): Promise<void> {
  const range = monthRange(ym);

  const { data: rules } = await supabase
    .from("recurring_rules")
    .select(
      "id, kind, saving_flow, payment_label, title, amount_cents, category_id, freq, interval, weekdays, start_date, until_date, payment_url, grace_days, note, is_automatic"
    )
    .eq("household_id", householdId)
    .eq("wallet_id", walletId)
    .lte("start_date", range.to);

  if (!rules || rules.length === 0) return;

  const ruleIds = rules.map((r) => r.id);
  const { data: existing } = await supabase
    .from("transactions")
    .select("recurring_rule_id, date")
    .eq("wallet_id", walletId)
    .in("recurring_rule_id", ruleIds)
    .gte("date", range.from)
    .lte("date", range.to);

  const { data: skips } = await supabase
    .from("recurring_skips")
    .select("rule_id, date")
    .in("rule_id", ruleIds)
    .gte("date", range.from)
    .lte("date", range.to);

  const takenKeys = new Set([
    ...(existing ?? []).map((t) => `${t.recurring_rule_id}:${t.date}`),
    ...(skips ?? []).map((s) => `${s.rule_id}:${s.date}`),
  ]);

  const rows = rules.flatMap((rule) => {
    const dates = occurrences(
      {
        freq: rule.freq as "day" | "week" | "month" | "year",
        interval: rule.interval,
        weekdays: rule.weekdays,
        startDate: rule.start_date,
        untilDate: rule.until_date,
      },
      range.from,
      range.to
    );
    return dates
      .filter((date) => !takenKeys.has(`${rule.id}:${date}`))
      .map((date) => ({
        household_id: householdId,
        wallet_id: walletId,
        kind: rule.kind,
        // Wystapienie dziedziczy kierunek reguly — bez niego oszczednosc nie przeszlaby zapisu.
        saving_flow: rule.saving_flow,
        payment_label: rule.payment_label,
        title: rule.title,
        amount_cents: rule.amount_cents,
        category_id: rule.category_id,
        date,
        is_paid: false,
        recurring_rule_id: rule.id,
        is_exception: false,
        payment_url: rule.payment_url,
        grace_days: rule.grace_days,
        note: rule.note,
        is_automatic: rule.is_automatic,
      }));
  });

  if (rows.length === 0) return;

  // Ostatnia linia obrony: unikalny indeks (recurring_rule_id, date)
  // odrzuci ewentualny wyscig; blad wtedy jest nieszkodliwy.
  await supabase.from("transactions").insert(rows);
}

/**
 * Przy platnosci pobieranej automatycznie znacznik oplacenia wynika z daty: pieniadze schodza
 * same w dniu platnosci, wiec wtedy pozycja robi sie oplacona, a wczesniej czeka w "Nadchodzacych".
 * Dziala w obie strony, zeby data zawsze rozstrzygala. Wywolywane leniwie przy renderze,
 * tak samo jak materializacja regul cyklicznych.
 */
export async function settleAutomaticPayments(
  supabase: SupabaseClient,
  householdId: string,
  today: string
): Promise<void> {
  await supabase
    .from("transactions")
    .update({ is_paid: true, paid_at: new Date().toISOString() })
    .eq("household_id", householdId)
    .eq("is_automatic", true)
    .eq("is_paid", false)
    .lte("date", today);

  await supabase
    .from("transactions")
    .update({ is_paid: false, paid_at: null })
    .eq("household_id", householdId)
    .eq("is_automatic", true)
    .eq("is_paid", true)
    .gt("date", today);
}
