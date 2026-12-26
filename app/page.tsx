import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Header } from "@/components/header";
import { MonthContent } from "@/components/month-content";
import { MonthSkeleton } from "@/components/month-skeleton";
import { FabAddButton } from "@/components/fab-add-button";
import { createClient } from "@/lib/supabase/server";
import { PeriodProvider } from "@/components/period-provider";
import { ViewToggle, type BudgetView } from "@/components/view-toggle";
import { parseMonthParam, monthKey, monthRange, isoToday } from "@/lib/month";
import { periodLabel, periodOf, periodRange } from "@/lib/period";
import { loadPeriodConfig } from "@/lib/period-config";
import { WALLETS_ENABLED, visibleWallets } from "@/lib/wallets";
import { resolveLocale } from "@/lib/locale";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ wallet?: string; month?: string; tab?: string; view?: string }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("active_household_id, locale")
    .eq("user_id", user.id)
    .single();

  const householdId = profile?.active_household_id;
  if (!householdId) redirect("/household");
  const locale = await resolveLocale(profile?.locale);

  const [{ data: allWallets }, { data: categories }, periods] = await Promise.all([
    supabase
      .from("wallets")
      .select("id, name, emoji")
      .eq("household_id", householdId)
      .eq("is_archived", false)
      .order("position", { ascending: true }),
    supabase
      .from("categories")
      .select("id, name, name_en, emoji, color, kind, position, is_archived")
      .eq("household_id", householdId)
      .order("position", { ascending: true }),
    loadPeriodConfig(supabase, householdId),
  ]);
  const wallets = visibleWallets(allWallets);

  const params = await searchParams;
  const activeWalletId =
    (params.wallet && wallets.some((w) => w.id === params.wallet) ? params.wallet : wallets[0]?.id) ?? "";
  const today = isoToday();
  const view: BudgetView = params.view === "account" ? "account" : "budget";
  // Bez miesiaca w adresie: w budzecie okres, ktory trwa, na koncie biezacy miesiac.
  const ym = params.month || view === "account" ? parseMonthParam(params.month) : periodOf(periods, today);
  const range = view === "budget" ? periodRange(periods, ym) : monthRange(ym);
  const isCurrent = range.from <= today && today <= range.to;
  const label = periodLabel(range, locale, today);
  const activeTab = (["upcoming", "expense", "income"] as const).includes(params.tab as never)
    ? (params.tab as "upcoming" | "expense" | "income")
    : "upcoming";

  /**
   * Nowy wpis dziedziczy date pozycji wpisanej ostatnio — przy przepisywaniu wyciagu
   * kolejne pozycje maja zwykle te sama albo bliska date, wiec to oszczedza klikania.
   *
   * "Ostatnia" znaczy dodana najpozniej (created_at), czyli ta na koncu listy oplaconych
   * przy domyslnym sortowaniu. Ani termin, ani paid_at sie tu nie nadaja: subskrypcja z
   * terminem na 22. bywa odhaczona z gory, automat stempluje paid_at przy samym wejsciu
   * na strone, a odhaczenie starej zaleglosci to nie jest wpisywanie nowej pozycji —
   * zadne z tych zdarzen nie powinno przestawiac daty w formularzu.
   *
   * Ten sam porzadek wybiera 5 pozycji widocznych w sekcji "Oplacone" (upcoming-table),
   * zeby domysl zgadzal sie z tym, co widac na ekranie.
   *
   * Szukamy tylko w ogladanym okresie: data z innego wypchnelaby swiezy wpis
   * poza widok, w ktorym sie go dodaje. Gdy nic nie jest jeszcze oplacone, zostaje
   * dotychczasowa regula — dzis w biezacym okresie, pierwszy dzien w kazdym innym.
   */
  const { data: lastPaid } = activeWalletId
    ? await supabase
        .from("transactions")
        .select("date")
        .eq("household_id", householdId)
        .eq("wallet_id", activeWalletId)
        .eq("is_paid", true)
        .gte("date", range.from)
        .lte("date", range.to)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle()
    : { data: null };

  const defaultDate = lastPaid?.date ?? (isCurrent ? today : range.from);

  return (
    <PeriodProvider config={periods}>
      <Header
        wallets={wallets}
        activeWalletId={activeWalletId}
        householdId={householdId}
        categories={categories ?? []}
        email={user.email ?? null}
        ym={ym}
        label={label.charAt(0).toUpperCase() + label.slice(1)}
        showWalletSwitcher={WALLETS_ENABLED}
      />

      {/* Boczna kolumna dopiero od xl: wczesniej zabierala 320px i tabela nie miala gdzie sie zmiescic. */}
      {/* Dol strony odsuniety o wysokosc przycisku "+" razem z jego odstepem od krawedzi —
          inaczej przycisk siedzi na ostatnim wierszu tabeli i zasłania go na kazdym ekranie. */}
      <main className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-4 px-2 pt-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:px-4 md:pt-5 xl:grid xl:grid-cols-[1fr_320px] xl:content-start xl:items-start xl:gap-5">
        <ViewToggle view={view} isCurrent={isCurrent} />

        {/* Klucz przelacza granice przy zmianie widoku/okresu, wiec szkielet pojawia sie od razu. */}
        <Suspense key={`${view}-${activeWalletId}-${monthKey(ym)}`} fallback={<MonthSkeleton />}>
          <MonthContent
            householdId={householdId}
            walletId={activeWalletId}
            ym={ym}
            view={view}
            range={range}
            locale={locale}
            categories={categories ?? []}
            activeTab={activeTab}
            defaultDate={defaultDate}
          />
        </Suspense>
      </main>

      <FabAddButton
        householdId={householdId}
        walletId={activeWalletId}
        categories={categories ?? []}
        defaultDate={defaultDate}
      />
    </PeriodProvider>
  );
}
