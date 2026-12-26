"use client";

import { useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useLocale } from "@/components/locale-provider";
import { usePendingSignal } from "@/components/pending-provider";

export type BudgetView = "budget" | "account";

/**
 * Dwa pytania, dwa widoki: "Budzet" liczy od wyplaty do wyplaty, "Konto" pokazuje miesiac
 * kalendarzowy i pieniadze, ktore naprawde sa na rachunku.
 */
export function ViewToggle({ view, isCurrent }: { view: BudgetView; isCurrent: boolean }) {
  const { t } = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();
  usePendingSignal(pending);

  function select(next: BudgetView) {
    if (next === view) return;
    const params = new URLSearchParams(searchParams.toString());
    params.set("view", next);
    // Trwajacy okres i biezacy miesiac moga miec rozne klucze, wiec z "teraz" przechodzimy na "teraz".
    if (isCurrent) params.delete("month");
    startTransition(() => router.push(`${pathname}?${params.toString()}`));
  }

  return (
    <div
      role="group"
      aria-label={t.viewLabel}
      className="flex w-fit gap-1 rounded-full border border-border bg-card p-1 xl:col-span-2"
      style={{ opacity: pending ? 0.6 : 1 }}
    >
      {(["budget", "account"] as const).map((key) => (
        <button
          key={key}
          type="button"
          aria-pressed={view === key}
          onClick={() => select(key)}
          className="min-h-11 rounded-full px-4 text-base font-medium sm:min-h-8"
          style={
            view === key
              ? { background: "var(--neatly-primary-soft)", color: "var(--neatly-primary-dark)" }
              : { color: "var(--muted-foreground)" }
          }
        >
          {key === "budget" ? t.viewBudget : t.viewAccount}
        </button>
      ))}
    </div>
  );
}
