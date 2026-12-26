"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { savingFields } from "@/lib/saving";
import { periodDate } from "@/lib/period";
import { createRecurringEntry, type RecurrencePattern } from "@/lib/actions/recurring";
import { createSplitTransaction, type SplitPart } from "@/lib/actions/splits";
import type { TransactionInput } from "@/lib/actions/transactions";

export type DraftRowInput = TransactionInput & {
  /** Klucz wiersza roboczego — po nim lista poznaje, co juz zostalo zapisane. */
  key: string;
  pattern?: RecurrencePattern | null;
  splitParts?: SplitPart[] | null;
};

/**
 * Zapisuje wiersze robocze. Zwykle ida jednym insertem, cykliczne i dzielone — tymi samymi
 * akcjami co z formularza. Gdy ktorys zawiedzie, "saved" mowi, ktore juz sa w bazie:
 * lista zdejmuje tylko je, wiec ponowny zapis nie zdubluje zadnej pozycji.
 */
export async function saveDraftRows(
  householdId: string,
  walletId: string,
  rows: DraftRowInput[]
): Promise<{ error: string | null; saved: string[] }> {
  const saved: string[] = [];
  const plain = rows.filter((r) => !r.pattern && !r.splitParts?.length);

  if (plain.length) {
    const supabase = await createClient();
    const { error } = await supabase.from("transactions").insert(
      plain.map((r) => ({
        household_id: householdId,
        wallet_id: walletId,
        kind: r.kind,
        ...savingFields(r),
        payment_label: r.paymentLabel ?? null,
        title: r.title.trim(),
        amount_cents: r.amountCents,
        category_id: r.categoryId,
        date: r.date,
        is_paid: r.isPaid,
        paid_at: r.isPaid ? new Date().toISOString() : null,
        payment_url: r.paymentUrl,
        grace_days: r.graceDays,
        note: r.note,
        is_automatic: r.isAutomatic,
        is_refund: r.isRefund ?? false,
        refund_of_id: r.isRefund ? (r.refundOfId ?? null) : null,
        budget_month: periodDate(r.budgetMonth),
      }))
    );
    if (error) return { error: error.message, saved };
    saved.push(...plain.map((r) => r.key));
  }

  for (const row of rows) {
    if (!row.pattern && !row.splitParts?.length) continue;
    const { error } = row.splitParts?.length
      ? await createSplitTransaction(householdId, walletId, { ...row, parts: row.splitParts })
      : await createRecurringEntry(householdId, walletId, { ...row, pattern: row.pattern! });
    if (error) {
      revalidatePath("/");
      return { error: `${row.title.trim()}: ${error}`, saved };
    }
    saved.push(row.key);
  }

  revalidatePath("/");
  return { error: null, saved };
}
