"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Po tylu milisekundach w tle kwoty mogly sie zmienic, np. druga osoba cos dodala. */
const STALE_AFTER = 60_000;

/**
 * Rejestruje service worker, ktory odpowiada za ekran "brak internetu", i odswieza dane po powrocie
 * do zainstalowanej aplikacji. Nie ma ona paska przegladarki, wiec nie ma tez przycisku odswiezania.
 */
export function PwaSetup() {
  const router = useRouter();

  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      // Bez niego aplikacja dziala normalnie, brakuje jej tylko wlasnego ekranu offline.
      navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (!window.matchMedia("(display-mode: standalone)").matches) return;
    let hiddenAt = 0;
    function onVisibility() {
      if (document.hidden) hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > STALE_AFTER && navigator.onLine) router.refresh();
    }
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [router]);

  return null;
}
