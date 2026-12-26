/**
 * Okres budzetowy: od wyplaty do wyplaty zamiast od pierwszego do ostatniego dnia miesiaca.
 *
 * Kazdy okres ma klucz "RRRR-MM" — miesiac, w ktorym nominalnie sie zaczyna. Tym samym kluczem
 * podpisane sa limity (category_budgets.month), wiec przejscie na okres od wyplaty nie wymaga
 * przepisywania zadnych danych.
 *
 * Koniec okresu nie jest nigdzie zapisany: to zawsze dzien przed poczatkiem nastepnego.
 * Dzieki temu miedzy okresami nie moze powstac ani dziura, ani zakladka.
 */
import { shortDate } from "./format";
import type { Locale } from "./i18n";
import { addDays, daysInMonth, diffDays, isoOf, monthKey, monthLabel, parseMonthParam, shiftMonth, toDate, type YearMonth } from "./month";

export type PeriodMode = "calendar" | "payday";
/** Co zrobic, gdy dzien wyplaty wypada w weekend. */
export type WeekendRule = "prev" | "next" | "none";

export type PeriodSettings = { mode: PeriodMode; day: number; weekend: WeekendRule };
/** Ustawienie obowiazuje od okresu effectiveMonth wzwyz — starsze okresy licza sie po staremu. */
export type PeriodRule = PeriodSettings & { effectiveMonth: string };
export type PeriodConfig = {
  rules: PeriodRule[];
  /** Reczna zmiana poczatku pojedynczego okresu: klucz okresu -> data. */
  overrides: Record<string, string>;
};

export type DateRange = { from: string; to: string };

export const CALENDAR: PeriodSettings = { mode: "calendar", day: 1, weekend: "none" };

/** Ile dni przed koncem okresu wyplata wyglada juz na wyplate na okres nastepny. */
const EARLY_INCOME_DAYS = 3;

export function settingsFor(config: PeriodConfig, key: string): PeriodSettings {
  let found: PeriodRule | null = null;
  for (const rule of config.rules) {
    if (rule.effectiveMonth <= key && (!found || rule.effectiveMonth > found.effectiveMonth)) found = rule;
  }
  return found ?? CALENDAR;
}

export function periodStart(config: PeriodConfig, ym: YearMonth): string {
  const key = monthKey(ym);
  const override = config.overrides[key];
  if (override) return override;

  const { mode, day, weekend } = settingsFor(config, key);
  if (mode === "calendar") return `${key}-01`;

  const start = new Date(ym.y, ym.m - 1, Math.min(day, daysInMonth(ym.y, ym.m)));
  const weekday = start.getDay();
  if (weekend === "prev" && (weekday === 6 || weekday === 0)) return isoOf(addDays(start, weekday === 6 ? -1 : -2));
  if (weekend === "next" && (weekday === 6 || weekday === 0)) return isoOf(addDays(start, weekday === 6 ? 2 : 1));
  return isoOf(start);
}

export function periodRange(config: PeriodConfig, ym: YearMonth): DateRange {
  return {
    from: periodStart(config, ym),
    to: isoOf(addDays(toDate(periodStart(config, shiftMonth(ym, 1))), -1)),
  };
}

/** Okres, w ktorym wypada dana data. Poczatek moze wypasc tuz przed albo sporo po pierwszym dniu miesiaca. */
export function periodOf(config: PeriodConfig, date: string): YearMonth {
  let ym = shiftMonth(parseMonthParam(date.slice(0, 7)), 1);
  while (periodStart(config, ym) > date) ym = shiftMonth(ym, -1);
  return ym;
}

/** Pelny miesiac podpisujemy nazwa, kazdy inny zakres — datami. */
export function periodLabel(range: DateRange, locale: Locale, today: string): string {
  const ym = parseMonthParam(range.from.slice(0, 7));
  if (range.from === `${monthKey(ym)}-01` && range.to === `${monthKey(ym)}-${daysInMonth(ym.y, ym.m)}`) {
    return monthLabel(ym, locale);
  }
  const year = today.slice(0, 4);
  const suffix = range.from.slice(0, 4) !== year && range.to.slice(0, 4) !== year ? ` ${range.to.slice(0, 4)}` : "";
  return `${shortDate(range.from, locale)} – ${shortDate(range.to, locale)}${suffix}`;
}

export const rangeDays = (range: DateRange): number => diffDays(toDate(range.to), toDate(range.from)) + 1;

/** Miesiace kalendarzowe, o ktore zahacza zakres — materializacja rat liczy miesiacami. */
export function monthsIn(range: DateRange): YearMonth[] {
  const months: YearMonth[] = [];
  const last = range.to.slice(0, 7);
  for (let ym = parseMonthParam(range.from.slice(0, 7)); monthKey(ym) <= last; ym = shiftMonth(ym, 1)) months.push(ym);
  return months;
}

/**
 * Wyplata, ktora przyszla kilka dni za wczesnie, jest pieniedzmi na nastepny okres.
 * To tylko podpowiedz w formularzu — rozstrzyga uzytkownik.
 */
export function suggestedIncomePeriod(config: PeriodConfig, date: string): YearMonth {
  const ym = periodOf(config, date);
  if (settingsFor(config, monthKey(shiftMonth(ym, 1))).mode === "calendar") return ym;
  const left = diffDays(toDate(periodRange(config, ym).to), toDate(date));
  return left < EARLY_INCOME_DAYS ? shiftMonth(ym, 1) : ym;
}

/**
 * Konfiguracja po zapisaniu nowych ustawien. Ta sama funkcja karmi podglad i zapis,
 * wiec to, co widac w ustawieniach, jest dokladnie tym, co zacznie obowiazywac.
 */
export function applySettings(
  config: PeriodConfig,
  settings: PeriodSettings,
  when: "current" | "next",
  today: string
): { config: PeriodConfig; effective: YearMonth } {
  const everywhere: PeriodConfig = { rules: [{ ...settings, effectiveMonth: "0000-00" }], overrides: {} };
  const current = periodOf(everywhere, today);
  const effective = when === "current" ? current : shiftMonth(current, 1);
  const key = monthKey(effective);
  return {
    effective,
    config: {
      rules: [...config.rules.filter((r) => r.effectiveMonth < key), { ...settings, effectiveMonth: key }],
      overrides: Object.fromEntries(Object.entries(config.overrides).filter(([month]) => month < key)),
    },
  };
}

/** Skrajne przejscia miedzy ustawieniami moglyby dac okres bez ani jednego dnia. */
export function isOrdered(config: PeriodConfig, around: YearMonth): boolean {
  const starts = [-1, 0, 1, 2].map((k) => periodStart(config, shiftMonth(around, k)));
  return starts.every((start, i) => i === 0 || starts[i - 1] < start);
}

/** Zakres, w ktorym wolno przesunac koniec okresu: nie przed dzis i zeby nastepny mial choc jeden dzien. */
export function periodEndLimits(config: PeriodConfig, ym: YearMonth, today: string): { min: string; max: string } {
  const start = periodStart(config, ym);
  return {
    min: today > start ? today : start,
    max: isoOf(addDays(toDate(periodStart(config, shiftMonth(ym, 2))), -2)),
  };
}

/** Klucz okresu w postaci, w jakiej trzyma go baza (pierwszy dzien miesiaca). */
export const periodDate = (key: string | null | undefined): string | null => (key ? `${key}-01` : null);

/**
 * Filtr PostgREST dla pozycji okresu: te, ktore wypadaja w nim data, chyba ze recznie
 * zaliczono je gdzie indziej, plus te zaliczone tu mimo innej daty.
 */
export const inPeriodFilter = (range: DateRange, key: string): string =>
  `and(budget_month.is.null,date.gte.${range.from},date.lte.${range.to}),budget_month.eq.${key}-01`;
