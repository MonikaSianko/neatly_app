import Link from "next/link";
import { UserMenu } from "@/components/user-menu";
import { WalletSwitcher } from "@/components/wallet-switcher";
import { MonthNav } from "@/components/month-nav";
import type { Category } from "@/components/category-manager";
import type { YearMonth } from "@/lib/month";

type Wallet = { id: string; name: string; emoji: string | null };

export function Header({
  wallets,
  activeWalletId,
  householdId,
  categories,
  email,
  ym,
  label,
  showWalletSwitcher = true,
}: {
  wallets: Wallet[];
  activeWalletId: string;
  householdId: string;
  categories: Category[];
  email: string | null;
  ym: YearMonth;
  /** Podpis ogladanego okresu miedzy strzalkami. */
  label: string;
  /** Podsumowanie zbiorcze stoi ponad portfelami, wiec tam przelacznik nie ma czego przelaczac. */
  showWalletSwitcher?: boolean;
}) {
  return (
    <header className="sticky top-0 z-10 border-b border-border bg-background">
      <div className="mx-auto flex h-14 w-full max-w-[1600px] items-center gap-2 px-2 sm:gap-3 md:px-4">
        <Link href="/" className="flex shrink-0 items-center gap-2">
          <img src="/neatly-icon.svg" alt="Neatly" className="h-7 w-7 rounded-[8px]" />
          <span className="hidden text-base font-medium sm:inline">Neatly</span>
        </Link>

        {showWalletSwitcher && (
          <WalletSwitcher wallets={wallets} activeWalletId={activeWalletId} householdId={householdId} />
        )}

        <div className="flex min-w-0 flex-1 items-center justify-center">
          <MonthNav ym={ym} label={label} />
        </div>

        <UserMenu email={email} householdId={householdId} categories={categories} />
      </div>
    </header>
  );
}
