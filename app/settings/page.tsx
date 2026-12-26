import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PeriodEndForm, PeriodSettingsForm } from "@/components/period-settings";
import { createClient } from "@/lib/supabase/server";
import { resolveLocale } from "@/lib/locale";
import { t as translate } from "@/lib/i18n";
import { isoToday, monthKey, shiftMonth } from "@/lib/month";
import { periodOf, settingsFor } from "@/lib/period";
import { loadPeriodConfig } from "@/lib/period-config";

export default async function SettingsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/settings");

  const { data: profile } = await supabase
    .from("profiles")
    .select("active_household_id, locale")
    .eq("user_id", user.id)
    .single();

  const householdId = profile?.active_household_id;
  if (!householdId) redirect("/household");
  const dict = translate(await resolveLocale(profile?.locale));

  const config = await loadPeriodConfig(supabase, householdId);
  const today = isoToday();
  const nextKey = monthKey(shiftMonth(periodOf(config, today), 1));

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-6 p-4 md:p-6">
      <div className="flex items-center gap-2">
        <Link
          href="/"
          aria-label={dict.back}
          className="tap-target -ml-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-muted-foreground hover:bg-muted"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <h1 className="text-xl font-semibold">{dict.settings}</h1>
      </div>

      <section className="flex flex-col gap-2">
        <h2 className="text-base font-medium text-muted-foreground">{dict.budgetPeriod}</h2>
        <PeriodSettingsForm householdId={householdId} config={config} today={today} />
      </section>

      {/* Miesiac kalendarzowy konczy sie sam z siebie, wiec przesuwac jest co tylko przy wyplacie. */}
      {settingsFor(config, nextKey).mode === "payday" && (
        <section className="flex flex-col gap-2">
          <h2 className="text-base font-medium text-muted-foreground">{dict.periodEnd}</h2>
          <PeriodEndForm householdId={householdId} config={config} today={today} />
        </section>
      )}
    </main>
  );
}
