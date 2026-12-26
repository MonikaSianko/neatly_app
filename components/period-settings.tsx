"use client";

import { useState } from "react";
import { useLocale } from "@/components/locale-provider";
import { Spinner } from "@/components/ui/spinner";
import { savePeriodSettings, setCurrentPeriodEnd } from "@/lib/actions/periods";
import { monthKey, shiftMonth } from "@/lib/month";
import {
  CALENDAR,
  applySettings,
  periodEndLimits,
  periodLabel,
  periodOf,
  periodRange,
  rangeDays,
  type PeriodConfig,
  type PeriodMode,
  type WeekendRule,
} from "@/lib/period";
import { useAction } from "@/lib/use-action";

const FIELD = "rounded-[10px] border border-border bg-muted px-3 py-2 text-base";
const PRIMARY =
  "flex w-fit items-center justify-center gap-2 rounded-[10px] px-4 py-2.5 text-base font-medium text-primary-foreground disabled:opacity-50";

export function PeriodSettingsForm({
  householdId,
  config,
  today,
}: {
  householdId: string;
  config: PeriodConfig;
  today: string;
}) {
  const { locale, t } = useLocale();
  // Pokazujemy ostatnie zapisane ustawienie, takze to, ktore wejdzie dopiero od nastepnego okresu.
  const latest = config.rules.reduce<PeriodConfig["rules"][number] | null>(
    (found, rule) => (!found || rule.effectiveMonth > found.effectiveMonth ? rule : found),
    null
  );
  const scheduled = !!latest && latest.effectiveMonth > monthKey(periodOf(config, today));

  const [mode, setMode] = useState<PeriodMode>((latest ?? CALENDAR).mode);
  const [day, setDay] = useState(String(latest?.mode === "payday" ? latest.day : 10));
  const [weekend, setWeekend] = useState<WeekendRule>(latest?.mode === "payday" ? latest.weekend : "prev");
  const [when, setWhen] = useState<"current" | "next">(scheduled ? "next" : "current");
  const [saved, setSaved] = useState(false);
  const { pending, error, run } = useAction();

  const dayNumber = Number(day);
  const valid = mode === "calendar" || (Number.isInteger(dayNumber) && dayNumber >= 1 && dayNumber <= 31);
  const settings = mode === "calendar" ? CALENDAR : { mode, day: dayNumber, weekend };

  const preview = valid ? applySettings(config, settings, when, today).config : null;
  const first = preview && periodOf(preview, today);

  /** Kazda zmiana pola chowa "Zapisano" — dotyczylo poprzednich wartosci. */
  const edit =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value);
      setSaved(false);
    };

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    run(() => savePeriodSettings(householdId, settings, when), { onSuccess: () => setSaved(true) });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 rounded-[14px] border border-border bg-card p-4">
      <p className="text-sm text-muted-foreground">{t.budgetPeriodHint}</p>

      <div className="flex flex-col gap-2">
        {(
          [
            ["payday", t.periodPayday, t.periodPaydayHint],
            ["calendar", t.periodCalendar, t.periodCalendarHint],
          ] as const
        ).map(([value, label, hint]) => (
          <label
            key={value}
            className="flex cursor-pointer items-start gap-3 rounded-[10px] border p-3"
            style={
              mode === value
                ? { background: "var(--neatly-primary-soft)", borderColor: "var(--primary)" }
                : { borderColor: "var(--border)" }
            }
          >
            <input
              type="radio"
              name="period-mode"
              checked={mode === value}
              onChange={() => edit(setMode)(value)}
              className="mt-1 h-4 w-4"
            />
            <span>
              <span className="block text-base font-medium">{label}</span>
              <span className="block text-sm text-muted-foreground">{hint}</span>
            </span>
          </label>
        ))}
      </div>

      {mode === "payday" && (
        <>
          <div>
            <label htmlFor="pay-day" className="mb-1.5 block text-base font-medium">{t.payDay}</label>
            <input
              id="pay-day"
              type="number"
              inputMode="numeric"
              min={1}
              max={31}
              required
              value={day}
              onChange={(e) => edit(setDay)(e.target.value)}
              className={`w-24 ${FIELD}`}
            />
            <p className="mt-1 text-sm text-muted-foreground">{t.payDayHint}</p>
          </div>

          <div>
            <label htmlFor="weekend-rule" className="mb-1.5 block text-base font-medium">{t.weekendRule}</label>
            <select
              id="weekend-rule"
              value={weekend}
              onChange={(e) => edit(setWeekend)(e.target.value as WeekendRule)}
              className={`w-full ${FIELD}`}
            >
              <option value="prev">{t.weekendPrev}</option>
              <option value="next">{t.weekendNext}</option>
              <option value="none">{t.weekendNone}</option>
            </select>
          </div>
        </>
      )}

      <div>
        <label htmlFor="apply-from" className="mb-1.5 block text-base font-medium">{t.applyFrom}</label>
        <select
          id="apply-from"
          value={when}
          onChange={(e) => edit(setWhen)(e.target.value as typeof when)}
          className={`w-full ${FIELD}`}
        >
          <option value="current">{t.applyCurrent}</option>
          <option value="next">{t.applyNext}</option>
        </select>
      </div>

      {preview && first && (
        <div>
          <h3 className="mb-1.5 text-base font-medium">{t.upcomingPeriods}</h3>
          <ul className="rounded-[10px] border border-border">
            {[0, 1, 2, 3].map((k) => {
              const range = periodRange(preview, shiftMonth(first, k));
              return (
                <li
                  key={k}
                  className={`flex items-center justify-between gap-3 px-3 py-2 text-base ${k > 0 ? "border-t border-border" : ""}`}
                >
                  <span className="min-w-0 first-letter:uppercase">{periodLabel(range, locale, today)}</span>
                  <span className="shrink-0 text-sm text-muted-foreground">
                    {rangeDays(range)} {t.days}
                    {k === 0 && ` · ${t.currentPeriod}`}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {error && <p className="text-sm" style={{ color: "var(--destructive)" }}>{error}</p>}

      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending || !valid} className={PRIMARY} style={{ background: "var(--primary)" }}>
          {pending && <Spinner />}
          {t.save}
        </button>
        <span role="status" className="text-sm" style={{ color: "var(--neatly-success)" }}>
          {saved && !pending && t.savedChange}
        </span>
      </div>
    </form>
  );
}

export function PeriodEndForm({
  householdId,
  config,
  today,
}: {
  householdId: string;
  config: PeriodConfig;
  today: string;
}) {
  const { t } = useLocale();
  const current = periodOf(config, today);
  const savedEnd = periodRange(config, current).to;
  const { min, max } = periodEndLimits(config, current, today);
  const changed = !!config.overrides[monthKey(shiftMonth(current, 1))];

  // Null = pole pokazuje date z bazy, wiec po zapisie i po przywroceniu samo przyjmuje nowa.
  const [draft, setDraft] = useState<string | null>(null);
  const { pending, busy, error, run } = useAction();
  const end = draft ?? savedEnd;

  function save(next: string | null, key: string) {
    run(() => setCurrentPeriodEnd(householdId, next), { key, onSuccess: () => setDraft(null) });
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save(end, "save");
      }}
      className="flex flex-col gap-3 rounded-[14px] border border-border bg-card p-4"
    >
      <p className="text-sm text-muted-foreground">{t.periodEndHint}</p>
      <input
        type="date"
        aria-label={t.periodEnd}
        required
        min={min}
        max={max}
        value={end}
        onChange={(e) => setDraft(e.target.value)}
        className={`w-full ${FIELD}`}
      />
      {error && <p className="text-sm" style={{ color: "var(--destructive)" }}>{error}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending || end === savedEnd}
          className={PRIMARY}
          style={{ background: "var(--primary)" }}
        >
          {busy("save") && <Spinner />}
          {t.save}
        </button>
        {changed && (
          <button
            type="button"
            onClick={() => save(null, "restore")}
            disabled={pending}
            className="flex items-center gap-2 rounded-[10px] border border-border px-4 py-2.5 text-base font-medium hover:bg-muted disabled:opacity-50"
          >
            {busy("restore") && <Spinner />}
            {t.restoreDate}
          </button>
        )}
      </div>
    </form>
  );
}
