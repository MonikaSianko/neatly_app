import { describe, expect, it } from "vitest";
import {
  applySettings, inPeriodFilter, isOrdered, monthsIn, periodEndLimits, periodLabel, periodOf, periodRange,
  suggestedIncomePeriod, type PeriodConfig, type PeriodSettings,
} from "./period";
import { addDays, isoOf, shiftMonth, toDate } from "./month";

const none: PeriodConfig = { rules: [], overrides: {} };
const payday = (day: number, weekend: PeriodSettings["weekend"] = "prev"): PeriodConfig => ({
  rules: [{ effectiveMonth: "2000-01", mode: "payday", day, weekend }],
  overrides: {},
});
const today = "2026-12-26";

describe("periodRange", () => {
  it("is the calendar month when nothing is configured", () => {
    expect(periodRange(none, { y: 2026, m: 2 })).toEqual({ from: "2026-02-01", to: "2026-02-28" });
  });

  it("runs from payday to the day before the next one", () => {
    expect(periodRange(payday(15), { y: 2026, m: 12 })).toEqual({ from: "2026-12-15", to: "2027-01-14" });
  });

  it("moves a weekend payday to Friday, to Monday, or not at all", () => {
    // 15 listopada 2026 to niedziela
    expect(periodRange(payday(15, "prev"), { y: 2026, m: 11 }).from).toBe("2026-11-13");
    expect(periodRange(payday(15, "next"), { y: 2026, m: 11 }).from).toBe("2026-11-16");
    expect(periodRange(payday(15, "none"), { y: 2026, m: 11 }).from).toBe("2026-11-15");
  });

  it("clamps the 31st to shorter months", () => {
    expect(periodRange(payday(31, "none"), { y: 2027, m: 2 })).toEqual({ from: "2027-02-28", to: "2027-03-30" });
  });

  it("never leaves a gap or an overlap, for any day and weekend rule", () => {
    for (const weekend of ["prev", "next", "none"] as const) {
      for (let day = 1; day <= 31; day++) {
        const config = payday(day, weekend);
        for (let k = 0; k < 36; k++) {
          const ym = shiftMonth({ y: 2026, m: 1 }, k);
          const range = periodRange(config, ym);
          expect(range.from <= range.to).toBe(true);
          expect(periodRange(config, shiftMonth(ym, 1)).from).toBe(isoOf(addDays(toDate(range.to), 1)));
          expect(periodOf(config, range.from)).toEqual(ym);
          expect(periodOf(config, range.to)).toEqual(ym);
        }
      }
    }
  });
});

describe("applySettings", () => {
  const settings: PeriodSettings = { mode: "payday", day: 15, weekend: "prev" };

  it("from the current period: the previous one stretches up to payday", () => {
    const { config, effective } = applySettings(none, settings, "current", today);
    expect(effective).toEqual({ y: 2026, m: 12 });
    expect(periodRange(config, { y: 2026, m: 10 })).toEqual({ from: "2026-10-01", to: "2026-10-31" });
    expect(periodRange(config, { y: 2026, m: 11 })).toEqual({ from: "2026-11-01", to: "2026-12-14" });
    expect(periodRange(config, { y: 2026, m: 12 })).toEqual({ from: "2026-12-15", to: "2027-01-14" });
  });

  it("from the next period: the current one stretches", () => {
    const { config } = applySettings(none, settings, "next", today);
    expect(periodRange(config, { y: 2026, m: 12 })).toEqual({ from: "2026-12-01", to: "2027-01-14" });
  });

  it("keeps history when switching back to calendar months", () => {
    const first = applySettings(none, settings, "current", today).config;
    const { config } = applySettings(first, { mode: "calendar", day: 1, weekend: "none" }, "next", today);
    expect(periodRange(config, { y: 2026, m: 12 })).toEqual({ from: "2026-12-15", to: "2026-12-31" });
    expect(periodRange(config, { y: 2027, m: 1 })).toEqual({ from: "2027-01-01", to: "2027-01-31" });
    expect(isOrdered(config, { y: 2027, m: 1 })).toBe(true);
  });
});

describe("single period end", () => {
  it("shifts the start of the next period and nothing else", () => {
    const config: PeriodConfig = { ...payday(15), overrides: { "2027-01": "2027-01-13" } };
    expect(periodRange(config, { y: 2026, m: 12 }).to).toBe("2027-01-12");
    expect(periodRange(config, { y: 2027, m: 1 })).toEqual({ from: "2027-01-13", to: "2027-02-14" });
  });

  it("allows ends from today until the next period would be empty", () => {
    expect(periodEndLimits(payday(15), { y: 2026, m: 12 }, today)).toEqual({ min: today, max: "2027-02-13" });
  });
});

describe("suggestedIncomePeriod", () => {
  it("moves pay that lands just before the next period", () => {
    expect(suggestedIncomePeriod(payday(15), "2027-01-13")).toEqual({ y: 2027, m: 1 });
    expect(suggestedIncomePeriod(payday(15), "2027-01-10")).toEqual({ y: 2026, m: 12 });
  });

  it("leaves calendar months alone", () => {
    expect(suggestedIncomePeriod(none, "2026-12-31")).toEqual({ y: 2026, m: 12 });
  });
});

describe("helpers", () => {
  it("labels full months by name and other ranges by dates", () => {
    expect(periodLabel({ from: "2026-12-01", to: "2026-12-31" }, "pl", today)).toBe("grudzień 2026");
    expect(periodLabel({ from: "2026-12-15", to: "2027-01-14" }, "pl", today)).toBe("15 gru – 14 sty");
    expect(periodLabel({ from: "2025-05-15", to: "2025-06-14" }, "pl", today)).toBe("15 maj – 14 cze 2025");
  });

  it("lists the calendar months a period touches", () => {
    expect(monthsIn({ from: "2026-12-15", to: "2027-01-14" })).toEqual([{ y: 2026, m: 12 }, { y: 2027, m: 1 }]);
  });

  it("filters by date unless an entry was assigned by hand", () => {
    expect(inPeriodFilter({ from: "2026-12-15", to: "2027-01-14" }, "2026-12")).toBe(
      "and(budget_month.is.null,date.gte.2026-12-15,date.lte.2027-01-14),budget_month.eq.2026-12-01"
    );
  });
});
