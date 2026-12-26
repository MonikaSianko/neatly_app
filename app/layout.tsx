import type { Metadata, Viewport } from "next";
import { Noto_Sans_JP } from "next/font/google";
import "./globals.css";
import { LocaleProvider } from "@/components/locale-provider";
import { PendingProvider } from "@/components/pending-provider";
import { PwaSetup } from "@/components/pwa-setup";
import { createClient } from "@/lib/supabase/server";
import { resolveLocale } from "@/lib/locale";

const notoSansJP = Noto_Sans_JP({
  variable: "--font-sans",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Neatly — Family Budget",
  description: "Budżet rodzinny. Money, neatly.",
  // Nazwa pod ikona na iPhonie; pasek stanu zostaje jasny, z ciemnymi znakami.
  appleWebApp: { capable: true, title: "Neatly", statusBarStyle: "default" },
  // Safari zamienialo dlugie kwoty i numery w linki do dzwonienia.
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Bez tego env(safe-area-inset-*) zwraca zero i przycisk "+" siada na pasku gestow iPhone'a.
  viewportFit: "cover",
  themeColor: "#FBFBFB",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let profileLocale: string | null = null;
  if (user) {
    const { data: profile } = await supabase.from("profiles").select("locale").eq("user_id", user.id).single();
    profileLocale = profile?.locale ?? null;
  }
  const locale = await resolveLocale(profileLocale);

  return (
    <html lang={locale} className={`${notoSansJP.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">
        <PwaSetup />
        <PendingProvider>
          <LocaleProvider initialLocale={locale}>{children}</LocaleProvider>
        </PendingProvider>
      </body>
    </html>
  );
}
