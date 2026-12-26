"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { money } from "@/lib/format";
import { InfoPopover } from "@/components/note-popover";
import { useLocale } from "@/components/locale-provider";
import { pendingSummary } from "@/lib/pending-signal";
import { budgetOverview, type Summary } from "@/lib/summary";
import type { BudgetView } from "@/components/view-toggle";

/** Etykieta wartosci, w razie potrzeby z wyjasnieniem, jak jest liczona. */
function Label({ text, info }: { text: string; info?: string }) {
  const { t } = useLocale();
  return (
    <span className="flex min-w-0 items-center gap-1 text-sm text-muted-foreground">
      {text}
      {info && <InfoPopover text={info} label={`${t.howCounted}: ${text}`} />}
    </span>
  );
}

type Row = { label: string; value: number; info?: string; color?: string };

/**
 * Jedna duza liczba odpowiada na pytanie widoku: w budzecie "ile jeszcze mozemy wydac",
 * na koncie "ile mamy teraz". Pod nia skladniki, z ktorych wynika, i jedna prognoza.
 * Na telefonie skladniki czekaja pod strzalka.
 */
export function SummaryCard({
  summary,
  view,
  ended,
  daysLeft,
  opening,
}: {
  summary: Summary;
  view: BudgetView;
  /** Okres juz minal, wiec nic sie w nim nie wyda — liczba mowi, ile z niego zostalo. */
  ended: boolean;
  /** Dni do konca okresu razem z dzisiejszym; null, gdy okres nie trwa. */
  daysLeft: number | null;
  opening: ReactNode;
}) {
  const { locale, t } = useLocale();
  const [open, setOpen] = useState(false);
  const recalculating = pendingSummary.useCount() > 0;

  // Nowe podsumowanie = liczby sa juz przeliczone, szkielet moze zejsc.
  useEffect(() => {
    pendingSummary.clear();
  }, [summary]);

  if (recalculating) return <SummaryCardSkeleton opening={opening} />;

  const { waiting, left, afterLimits } = budgetOverview(summary);
  const budget = view === "budget";
  const toReceive = summary.income - summary.paidIn;

  /**
   * Oszczednosci pokazujemy tylko wtedy, gdy w okresie cokolwiek sie z nimi dzialo.
   * Komu nie sluza, temu nie dokladaja do karty wiersza z zerem.
   */
  const savings: Row[] =
    summary.savings !== 0 || summary.paidSavings !== 0
      ? [{ label: t.savings, value: summary.savings, info: t.savingsInfo, color: "var(--neatly-success)" }]
      : [];

  const main = budget
    ? { label: ended ? t.leftOver : t.leftToSpend, value: left, info: t.leftToSpendInfo }
    : { label: t.accountBalance, value: summary.accountBalance, info: t.accountBalanceInfo };

  const rows: Row[] = budget
    ? [
        { label: t.income, value: summary.income, info: t.incomeInfo },
        { label: t.spentPaid, value: summary.paidOut, info: t.spentPaidInfo },
        { label: t.waitingToPay, value: waiting, info: t.waitingToPayInfo },
        ...savings,
      ]
    : [
        { label: t.receivedIn, value: summary.paidIn },
        { label: t.paidOutTotal, value: summary.paidOut },
        { label: t.waitingToPay, value: waiting, info: t.waitingToPayInfo },
        // Bez tego wiersza stan konta i balans rozjezdzalyby sie o wyplate, ktora dopiero przyjdzie.
        ...(toReceive !== 0 ? [{ label: t.toReceive, value: toReceive }] : []),
      ];

  const forecast: Row = budget
    ? { label: t.afterLimits, value: afterLimits, info: t.afterLimitsInfo }
    : { label: t.balanceNow, value: summary.balanceNow, info: t.balanceNowInfo };

  // Pelny pasek to przychody; gdy wydatki je przerosly — wydatki, zeby nic nie wyszlo poza brzeg.
  const scale = Math.max(summary.income, summary.actualExpenses, 1);
  const share = (cents: number) => `${Math.max(0, Math.min(100, (cents / scale) * 100))}%`;

  return (
    <section className="rounded-[14px] border border-border bg-card p-4">
      {opening && <div className="mb-3 flex items-center justify-between text-base">{opening}</div>}

      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <Label text={main.label} info={main.info} />
          <div
            className="tabular text-3xl font-semibold tracking-tight"
            style={{ color: main.value < 0 ? "var(--destructive)" : undefined }}
          >
            {money(main.value, locale)}
          </div>
          {budget && daysLeft !== null && (
            <p className="tabular mt-1 text-sm text-muted-foreground">
              {left > 0 && `${money(Math.floor(left / daysLeft), locale)} ${t.perDay} · `}
              {daysLeft === 1 ? t.lastDay : `${daysLeft} ${t.daysLeft}`}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-label={t.details}
          className="tap-target -mr-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-muted text-muted-foreground sm:hidden"
        >
          <ChevronDown
            className="h-5 w-5 transition-transform"
            style={{ transform: open ? "rotate(180deg)" : undefined }}
          />
        </button>
      </div>

      {/* Ciemna czesc jest juz wydana, jasna czeka na oplacenie, puste miejsce to reszta z przychodow. */}
      {budget && (
        <div className="mt-3 flex h-1.5 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
          <div style={{ width: share(summary.paidOut), background: "var(--primary)" }} />
          <div style={{ width: share(waiting), background: "var(--primary)", opacity: 0.35 }} />
        </div>
      )}

      <div className={`mt-3 ${open ? "" : "hidden"} sm:block`}>
        {rows.map((row) => (
          <div key={row.label} className="flex items-baseline justify-between gap-3 py-1.5">
            <Label text={row.label} info={row.info} />
            <span className="tabular shrink-0 text-base font-medium" style={{ color: row.color }}>
              {money(row.value, locale)}
            </span>
          </div>
        ))}
      </div>

      <div className="mt-2 flex items-baseline justify-between gap-3 border-t border-border pt-3">
        <Label text={forecast.label} info={forecast.info} />
        <span
          className="tabular shrink-0 text-lg font-semibold"
          style={{ color: forecast.value < 0 ? "var(--destructive)" : "var(--neatly-success)" }}
        >
          {money(forecast.value, locale)}
        </span>
      </div>
    </section>
  );
}

/**
 * Cala karta w oczekiwaniu na przeliczenie. Zmiana stanu poczatkowego albo limitu rusza
 * kilka kwot naraz, wiec podmieniamy je razem — pojedyncze liczby aktualizujace sie jedna
 * po drugiej wygladaja jak blad rachunku.
 *
 * Arkusz stanu poczatkowego zostaje w drzewie (tylko schowany): to on prowadzi zapis,
 * wiec jego odmontowanie zgubiloby komunikat o nieudanej probie.
 */
function SummaryCardSkeleton({ opening }: { opening: ReactNode }) {
  return (
    <section className="rounded-[14px] border border-border bg-card p-4" aria-busy>
      {opening && <div className="hidden">{opening}</div>}
      <SummaryCardBones />
    </section>
  );
}

/** Wspolne dla karty i szkieletu calej strony, zeby podmiana na dane niczego nie przesuwala. */
export function SummaryCardBones() {
  return (
    <>
      <div className="h-4 w-32 animate-pulse rounded bg-muted" />
      <div className="mt-2 h-8 w-44 animate-pulse rounded bg-muted" />
      <div className="mt-3 h-1.5 w-full animate-pulse rounded-full bg-muted" />
      <div className="mt-3 hidden sm:block">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="flex items-center justify-between py-2">
            <div className="h-3 w-24 animate-pulse rounded bg-muted" />
            <div className="h-4 w-20 animate-pulse rounded bg-muted" />
          </div>
        ))}
      </div>
      <div className="mt-2 flex items-center justify-between border-t border-border pt-3">
        <div className="h-3 w-32 animate-pulse rounded bg-muted" />
        <div className="h-5 w-24 animate-pulse rounded bg-muted" />
      </div>
    </>
  );
}
