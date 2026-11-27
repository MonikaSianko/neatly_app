"use client";

import { useState } from "react";
import { ArrowUp, ArrowDown, Pencil, Trash2, Archive, RotateCcw, Plus } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { EmojiPicker } from "@/components/emoji-picker";
import {
  createCategory,
  updateCategory,
  reorderCategory,
  restoreCategory,
  deleteOrArchiveCategory,
  type CategoryKind,
} from "@/lib/actions/categories";
import { useLocale } from "@/components/locale-provider";
import { Spinner } from "@/components/ui/spinner";
import { useAction } from "@/lib/use-action";
import { categoryDisplayName } from "@/lib/i18n";

const PALETTE = [
  "#5865F2", "#6389DE", "#4390DA", "#0099CF", "#009EC4", "#00A3AC",
  "#00A68C", "#00A683", "#00A577", "#36A467", "#58A051", "#749B38",
  "#AE8600", "#AA8800", "#BF7B0F", "#C9732F", "#CF6D45", "#D16766",
  "#D06676", "#C6679A", "#B06FBF", "#B96CB3", "#9977D1", "#867EDA",
];

export type Category = {
  id: string;
  name: string;
  name_en: string | null;
  emoji: string;
  color: string;
  kind: CategoryKind;
  position: number;
  is_archived: boolean;
};

type Draft = {
  id: string | null;
  name: string;
  emoji: string;
  color: string;
};

export function CategoryManager({
  open,
  onOpenChange,
  householdId,
  categories,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  householdId: string;
  categories: Category[];
}) {
  const { locale, t } = useLocale();
  const [kind, setKind] = useState<CategoryKind>("expense");
  const [edit, setEdit] = useState<Draft | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const { pending, error, run } = useAction();
  // Kazda akcja przestawia kolejnosc albo sklad listy, wiec do czasu odpowiedzi serwera
  // zastepuje ja szkielet — inaczej przez moment widac stary uklad jak gdyby nigdy nic.
  const [refreshing, setRefreshing] = useState(false);
  const [lastCategories, setLastCategories] = useState(categories);

  if (categories !== lastCategories) {
    setLastCategories(categories);
    setRefreshing(false);
  }

  function runOnList(action: () => Promise<{ error: string | null }>, options: { onSuccess?: () => void } = {}) {
    setRefreshing(true);
    run(action, { ...options, onError: () => setRefreshing(false) });
  }

  const list = categories
    .filter((c) => c.kind === kind && !c.is_archived)
    .sort((a, b) => a.position - b.position);
  const archived = categories.filter((c) => c.kind === kind && c.is_archived);

  function move(id: string, direction: -1 | 1) {
    runOnList(() => reorderCategory(householdId, kind, id, direction));
  }

  function remove(id: string) {
    runOnList(() => deleteOrArchiveCategory(id));
  }

  function restore(id: string) {
    runOnList(() => restoreCategory(id));
  }

  function submitEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!edit) return;
    runOnList(
      () =>
        edit.id
          ? updateCategory(edit.id, { name: edit.name, emoji: edit.emoji, color: edit.color }, locale)
          : createCategory(householdId, list.length, { ...edit, kind }),
      { onSuccess: () => setEdit(null) }
    );
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{t.categories}</SheetTitle>
        </SheetHeader>
        <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4">
          <div className="flex w-fit gap-1 rounded-full border border-border bg-card p-1">
            {(
              [
                ["expense", t.expenses],
                ["income", t.income],
                ["saving", t.savings],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setKind(k);
                  setEdit(null);
                }}
                /* Trzeci typ nie mieścił się w rzędzie na najwęższych telefonach. */
                className="rounded-full px-2.5 py-1.5 text-sm font-medium sm:px-3 sm:text-base"
                style={
                  kind === k
                    ? { background: "var(--neatly-primary-soft)", color: "var(--neatly-primary-dark)" }
                    : { color: "var(--muted-foreground)" }
                }
              >
                {label}
              </button>
            ))}
          </div>

          {refreshing ? (
            <div className="rounded-[14px] border border-border" aria-busy>
              {Array.from({ length: Math.max(1, list.length) }, (_, i) => (
                <div
                  key={i}
                  className={`flex items-center gap-2 px-3 py-2 ${i > 0 ? "border-t border-border" : ""}`}
                >
                  <div className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-muted" />
                  <div className="h-4 w-4 shrink-0 animate-pulse rounded bg-muted" />
                  <div className="h-4 flex-1 animate-pulse rounded bg-muted" />
                  <div className="h-4 w-16 shrink-0 animate-pulse rounded bg-muted" />
                </div>
              ))}
            </div>
          ) : (
          <div className="rounded-[14px] border border-border">
            {list.map((c, i) => (
              <div
                key={c.id}
                className={`flex items-center gap-2 px-3 py-2 ${i > 0 ? "border-t border-border" : ""}`}
              >
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: c.color }} />
                <span aria-hidden>{c.emoji}</span>
                <span className="flex-1 truncate text-base">{categoryDisplayName(c.name, locale, c.name_en)}</span>
                <button
                  type="button"
                  onClick={() => move(c.id, -1)}
                  disabled={i === 0 || pending}
                  className="p-1 text-muted-foreground disabled:opacity-30"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => move(c.id, 1)}
                  disabled={i === list.length - 1 || pending}
                  className="p-1 text-muted-foreground disabled:opacity-30"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setEdit({
                      id: c.id,
                      name: categoryDisplayName(c.name, locale, c.name_en),
                      emoji: c.emoji,
                      color: c.color,
                    })
                  }
                  className="p-1 text-muted-foreground"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => remove(c.id)}
                  disabled={pending}
                  className="p-1 disabled:opacity-50"
                  style={{ color: "var(--destructive)" }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
          )}

          <button
            type="button"
            onClick={() => setEdit({ id: null, name: "", emoji: "📦", color: PALETTE[0] })}
            className="flex w-full items-center justify-center gap-1.5 rounded-[10px] border border-border py-2 text-base font-medium hover:bg-muted"
          >
            <Plus className="h-4 w-4" /> {t.newCategory}
          </button>

          {archived.length > 0 && (
            <div>
              <button
                type="button"
                onClick={() => setShowArchived(!showArchived)}
                className="flex items-center gap-1.5 text-base text-muted-foreground"
              >
                <Archive className="h-3.5 w-3.5" /> {t.archived} ({archived.length})
              </button>
              {showArchived && (
                <div className="mt-2 rounded-[14px] border border-border">
                  {archived.map((c, i) => (
                    <div
                      key={c.id}
                      className={`flex items-center gap-2 bg-muted px-3 py-2 ${i > 0 ? "border-t border-border" : ""}`}
                    >
                      <span aria-hidden>{c.emoji}</span>
                      <span className="flex-1 truncate text-base text-muted-foreground">
                        {categoryDisplayName(c.name, locale, c.name_en)}
                      </span>
                      <button
                        type="button"
                        onClick={() => restore(c.id)}
                        disabled={pending}
                        className="flex items-center gap-1 p-1 text-sm disabled:opacity-50"
                        style={{ color: "var(--neatly-primary-dark)" }}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        {t.restore}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {error && <p className="text-sm" style={{ color: "var(--destructive)" }}>{error}</p>}

          {edit && (
            <form onSubmit={submitEdit} className="flex flex-col gap-4 border-t border-border pt-4">
              <div>
                <label className="mb-1.5 flex items-center gap-2 text-base font-medium">
                  {t.walletName}
                  <span className="rounded-full bg-muted px-1.5 py-0.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                    {locale}
                  </span>
                </label>
                <input
                  autoFocus
                  value={edit.name}
                  onChange={(e) => setEdit({ ...edit, name: e.target.value })}
                  className="w-full rounded-[10px] border border-border bg-muted px-3 py-2 text-base"
                />
                <p className="mt-1 text-sm text-muted-foreground">{t.categoryNameHint}</p>
              </div>
              <div>
                <label className="mb-1.5 block text-base font-medium">{t.icon}</label>
                <EmojiPicker value={edit.emoji} onChange={(emoji) => setEdit({ ...edit, emoji })} />
              </div>
              <div>
                <label className="mb-1.5 block text-base font-medium">{t.color}</label>
                <div className="flex flex-wrap gap-1.5">
                  {PALETTE.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setEdit({ ...edit, color: p })}
                      className="h-7 w-7 rounded-full"
                      style={{
                        background: p,
                        outline: edit.color === p ? "2px solid var(--foreground)" : "none",
                        outlineOffset: 2,
                      }}
                    />
                  ))}
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={pending}
                  className="flex flex-1 items-center justify-center gap-2 rounded-[10px] px-4 py-2 text-base font-medium text-primary-foreground disabled:opacity-50"
                  style={{ background: "var(--primary)" }}
                >
                  {pending && <Spinner />}
                  {t.saveCategory}
                </button>
                <button
                  type="button"
                  onClick={() => setEdit(null)}
                  className="rounded-[10px] border border-border px-4 py-2 text-base font-medium hover:bg-muted"
                >
                  {t.cancel}
                </button>
              </div>
            </form>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
