"use client";

import type { TxKind } from "@/lib/summary";
import { useState } from "react";
import { Plus } from "lucide-react";
import { TransactionForm } from "@/components/transaction-form";
import { useLocale } from "@/components/locale-provider";

type Category = { id: string; name: string; name_en: string | null; emoji: string; kind: TxKind };

export function FabAddButton({
  householdId,
  walletId,
  categories,
  defaultDate,
}: {
  householdId: string;
  walletId: string;
  categories: Category[];
  defaultDate: string;
}) {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        aria-label={t.addEntry}
        onClick={() => setOpen(true)}
        // Odsuniety od dolnej krawedzi o pasek Safari, zeby nie chowal sie pod chrome przegladarki.
        className="fixed right-4 bottom-[calc(1.5rem+env(safe-area-inset-bottom))] flex h-14 w-14 items-center justify-center rounded-full text-primary-foreground shadow-lg sm:right-6"
        style={{ background: "var(--primary)" }}
      >
        <Plus className="h-6 w-6" />
      </button>
      <TransactionForm
        open={open}
        onOpenChange={setOpen}
        householdId={householdId}
        walletId={walletId}
        categories={categories}
        defaultDate={defaultDate}
      />
    </>
  );
}
