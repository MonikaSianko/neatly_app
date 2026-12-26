"use client";

import { useState, useTransition } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { type YearMonth, monthKey, shiftMonth } from "@/lib/month";
import { useLocale } from "@/components/locale-provider";
import { usePendingSignal } from "@/components/pending-provider";

const INTL_LOCALE = { pl: "pl-PL", en: "en-GB" } as const;

/** Etykieta przychodzi z serwera: okres budzetowy podpisujemy datami, pelny miesiac — nazwa. */
export function MonthNav({ ym, label }: { ym: YearMonth; label: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { locale } = useLocale();
  const [open, setOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(ym.y);
  // Zmiana miesiaca to zapytanie do serwera — pasek u gory mowi o niej tak samo jak o zapisie.
  const [pending, startTransition] = useTransition();
  usePendingSignal(pending);

  function go(next: YearMonth) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("month", monthKey(next));
    startTransition(() => router.push(`${pathname}?${params.toString()}`));
  }

  const monthShort = (i: number) =>
    new Intl.DateTimeFormat(INTL_LOCALE[locale], { month: "short" }).format(new Date(2026, i, 1));

  return (
    <div className="relative flex min-w-0 items-center justify-center gap-0.5">
      <button
        type="button"
        aria-label="Poprzedni miesiąc"
        onClick={() => go(shiftMonth(ym, -1))}
        className="tap-target flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] text-muted-foreground hover:bg-muted sm:h-9 sm:w-9"
      >
        <ChevronLeft className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => {
          setPickerYear(ym.y);
          setOpen(!open);
        }}
        className="min-h-11 min-w-0 truncate rounded-[10px] px-2 sm:min-w-28 text-center text-base font-medium transition-opacity hover:bg-muted sm:min-h-9"
        style={{ opacity: pending ? 0.5 : 1 }}
      >
        {label}
      </button>
      <button
        type="button"
        aria-label="Następny miesiąc"
        onClick={() => go(shiftMonth(ym, 1))}
        className="tap-target flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] text-muted-foreground hover:bg-muted sm:h-9 sm:w-9"
      >
        <ChevronRight className="h-4 w-4" />
      </button>

      {open && (
        <div className="absolute top-10 z-40 w-64 rounded-[14px] border border-border bg-card p-3 shadow-md">
          <div className="mb-2 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setPickerYear((y) => y - 1)}
              aria-label="Poprzedni rok"
              className="flex h-9 w-9 items-center justify-center rounded-[10px] hover:bg-muted"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-base font-medium">{pickerYear}</span>
            <button
              type="button"
              onClick={() => setPickerYear((y) => y + 1)}
              aria-label="Następny rok"
              className="flex h-9 w-9 items-center justify-center rounded-[10px] hover:bg-muted"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {Array.from({ length: 12 }, (_, i) => {
              const active = ym.y === pickerYear && ym.m === i + 1;
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => {
                    go({ y: pickerYear, m: i + 1 });
                    setOpen(false);
                  }}
                  className="min-h-11 rounded-[10px] text-base capitalize hover:bg-muted sm:min-h-9"
                  style={active ? { background: "var(--primary)", color: "var(--primary-foreground)" } : undefined}
                >
                  {monthShort(i)}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
