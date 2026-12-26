"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { PeriodConfig } from "@/lib/period";

const PeriodContext = createContext<PeriodConfig>({ rules: [], overrides: {} });

/** Formularz pozycji otwiera sie z wielu miejsc, a okresy sa jedne dla calego gospodarstwa. */
export function PeriodProvider({ config, children }: { config: PeriodConfig; children: ReactNode }) {
  return <PeriodContext.Provider value={config}>{children}</PeriodContext.Provider>;
}

export function usePeriodConfig(): PeriodConfig {
  return useContext(PeriodContext);
}
