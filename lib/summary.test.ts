import { describe, expect, it } from "vitest";
import {
  computeSummary,
  categoryContribution,
  categorySpent,
  sumSummaries,
  categoryTotals,
  incomeByCategory,
  savingsByCategory, budgetOverview } from "./summary";

const groceries = "cat-groceries";
const car = "cat-car";
const salary = "cat-salary";

describe("categoryContribution", () => {
  it("uses the budget when spending is under it", () => {
    const tx = [{ kind: "expense" as const, amount_cents: 30000, is_paid: false, category_id: groceries }];
    const budgets = [{ category_id: groceries, amount_cents: 250000 }];
    expect(categoryContribution(tx, budgets, groceries)).toBe(250000);
  });

  it("uses actual spend when it exceeds the budget", () => {
    const tx = [{ kind: "expense" as const, amount_cents: 270000, is_paid: false, category_id: car }];
    const budgets = [{ category_id: car, amount_cents: 50000 }];
    expect(categoryContribution(tx, budgets, car)).toBe(270000);
  });

  it("falls back to plain spend with no budget set", () => {
    const tx = [{ kind: "expense" as const, amount_cents: 5000, is_paid: false, category_id: groceries }];
    expect(categoryContribution(tx, [], groceries)).toBe(5000);
  });

  it("never sums budget and spend for the same category", () => {
    const tx = [{ kind: "expense" as const, amount_cents: 30000, is_paid: false, category_id: groceries }];
    const budgets = [{ category_id: groceries, amount_cents: 250000 }];
    const contribution = categoryContribution(tx, budgets, groceries);
    expect(contribution).not.toBe(30000 + 250000);
  });
});

describe("computeSummary", () => {
  it("matches spec acceptance criteria 3 and 4", () => {
    const budgets = [{ category_id: groceries, amount_cents: 250000 }];

    const under = computeSummary(
      [{ kind: "expense", amount_cents: 30000, is_paid: false, category_id: groceries }],
      budgets,
      0
    );
    expect(under.plannedExpenses).toBe(250000);

    const over = computeSummary(
      [{ kind: "expense", amount_cents: 270000, is_paid: false, category_id: groceries }],
      budgets,
      0
    );
    expect(over.plannedExpenses).toBe(270000);
  });

  it("checking 'paid' changes the account balance, never the planned balance", () => {
    const tx = [
      { kind: "income" as const, amount_cents: 100000, is_paid: false, category_id: salary },
      { kind: "expense" as const, amount_cents: 40000, is_paid: false, category_id: groceries },
    ];
    const before = computeSummary(tx, [], 0);
    expect(before.balanceWithBudgets).toBe(60000);
    expect(before.accountBalance).toBe(0);

    const paidTx = tx.map((t) => ({ ...t, is_paid: true }));
    const after = computeSummary(paidTx, [], 0);
    expect(after.balanceWithBudgets).toBe(60000);
    expect(after.accountBalance).toBe(60000);
  });

  it("account balance = opening + what actually moved", () => {
    const tx = [{ kind: "income" as const, amount_cents: 50000, is_paid: true, category_id: salary }];
    const summary = computeSummary(tx, [], 100000);
    expect(summary.accountBalance).toBe(150000);
  });

  it("a surplus in one month never leaks into another (opening defaults to 0)", () => {
    const septemberLeftover = computeSummary(
      [{ kind: "income", amount_cents: 500000, is_paid: true, category_id: salary }],
      [],
      0
    );
    expect(septemberLeftover.accountBalance).toBe(500000);

    const october = computeSummary([], [], 0);
    expect(october.accountBalance).toBe(0);
  });

  it("balanceNow ignores the budget reservation, balanceWithBudgets keeps it", () => {
    const tx = [
      { kind: "income" as const, amount_cents: 300000, is_paid: true, category_id: salary },
      { kind: "expense" as const, amount_cents: 30000, is_paid: true, category_id: groceries },
      { kind: "expense" as const, amount_cents: 20000, is_paid: false, category_id: car },
    ];
    const budgets = [{ category_id: groceries, amount_cents: 250000 }];
    const summary = computeSummary(tx, budgets, 0);

    // Plan rezerwuje caly budzet na zakupy: 250000 + 20000 na auto.
    expect(summary.plannedExpenses).toBe(270000);
    expect(summary.balanceWithBudgets).toBe(30000);

    // Na teraz licza sie tylko realne pozycje: 30000 + 20000.
    expect(summary.actualExpenses).toBe(50000);
    expect(summary.balanceNow).toBe(250000);

    // Stan konta widzi wylacznie to, co juz zaplacone.
    expect(summary.accountBalance).toBe(270000);
  });
});

describe("zwroty", () => {
  const eatingOut = "cat-eating-out";
  // Ramenownia 234,00 zl i zwrot Asi 147,00 zl — przyklad z zycia.
  const ramen = { kind: "expense" as const, amount_cents: 23400, is_paid: true, category_id: eatingOut };
  const asia = {
    kind: "income" as const,
    amount_cents: 14700,
    is_paid: true,
    category_id: eatingOut,
    is_refund: true,
  };

  it("odejmuje zwrot od wydatkow kategorii", () => {
    expect(categorySpent([ramen, asia], eatingOut)).toBe(8700);
  });

  it("zwrot schodzi z budzetu kategorii, a nie doklada sie do przychodow", () => {
    const summary = computeSummary([ramen, asia], [], 0);
    expect(summary.income).toBe(0);
    expect(summary.actualExpenses).toBe(8700);
  });

  it("daje ten sam balans, co zwykly przychod w kategorii przychodowej", () => {
    const asRefund = computeSummary([ramen, asia], [], 0);
    const asPlainIncome = computeSummary(
      [ramen, { ...asia, category_id: salary, is_refund: false }],
      [],
      0
    );
    expect(asRefund.balanceNow).toBe(asPlainIncome.balanceNow);
    expect(asRefund.accountBalance).toBe(asPlainIncome.accountBalance);
    expect(asRefund.accountBalance).toBe(-8700);
  });

  it("zwrot, ktory jeszcze nie wplynal, nie rusza stanu konta", () => {
    const summary = computeSummary([ramen, { ...asia, is_paid: false }], [], 0);
    expect(summary.accountBalance).toBe(-23400);
    expect(summary.actualExpenses).toBe(8700);
  });

  it("budzet kategorii nadal rezerwuje caly limit, gdy roznica sie w nim miesci", () => {
    const budgets = [{ category_id: eatingOut, amount_cents: 50000 }];
    expect(categoryContribution([ramen, asia], budgets, eatingOut)).toBe(50000);
  });

  it("zwrot wiekszy od wydatku schodzi ponizej zera", () => {
    const summary = computeSummary([ramen, { ...asia, amount_cents: 30000 }], [], 0);
    expect(categorySpent([ramen, { ...asia, amount_cents: 30000 }], eatingOut)).toBe(-6600);
    expect(summary.balanceNow).toBe(6600);
  });
});

describe("wiele portfeli", () => {
  const groceriesTx = { kind: "expense" as const, amount_cents: 30000, is_paid: true, category_id: groceries };
  const salaryTx = { kind: "income" as const, amount_cents: 500000, is_paid: true, category_id: salary };

  it("calosc jest suma portfeli, nie osobnym rachunkiem", () => {
    // Ten sam budzet w dwoch portfelach: kazdy rezerwuje swoj limit.
    const walletA = computeSummary([groceriesTx], [{ category_id: groceries, amount_cents: 250000 }], 100000);
    const walletB = computeSummary([salaryTx], [], 0);
    const total = sumSummaries([walletA, walletB]);

    expect(total.opening).toBe(100000);
    expect(total.income).toBe(500000);
    expect(total.plannedExpenses).toBe(250000);
    expect(total.balanceWithBudgets).toBe(walletA.balanceWithBudgets + walletB.balanceWithBudgets);
    expect(total.accountBalance).toBe(walletA.accountBalance + walletB.accountBalance);
  });

  it("pusta lista portfeli daje zera", () => {
    expect(sumSummaries([])).toMatchObject({ income: 0, plannedExpenses: 0, accountBalance: 0 });
  });
});

describe("categoryTotals", () => {
  const eatingOut = "cat-eating-out";

  it("sumuje wydatki i limity po kategoriach, malejaco", () => {
    const tx = [
      { kind: "expense" as const, amount_cents: 23400, is_paid: true, category_id: eatingOut },
      { kind: "income" as const, amount_cents: 14700, is_paid: true, category_id: eatingOut, is_refund: true },
      { kind: "expense" as const, amount_cents: 50000, is_paid: false, category_id: groceries },
      { kind: "income" as const, amount_cents: 900000, is_paid: true, category_id: salary },
    ];
    // Ta sama kategoria z limitem w dwoch portfelach.
    const budgets = [
      { category_id: groceries, amount_cents: 200000 },
      { category_id: groceries, amount_cents: 50000 },
    ];

    const totals = categoryTotals(tx, budgets);

    expect(totals.map((r) => r.categoryId)).toEqual([groceries, eatingOut]);
    expect(totals[0]).toMatchObject({ spent: 50000, budget: 250000 });
    // Zwrot pomniejsza kategorie: 234,00 - 147,00.
    expect(totals[1]).toMatchObject({ spent: 8700, budget: 0 });
    // Przychod nie jest kategoria wydatkowa.
    expect(totals.some((r) => r.categoryId === salary)).toBe(false);
  });
});

describe("incomeByCategory", () => {
  const gifts = "cat-gifts";

  it("sumuje przychody po kategoriach i pomija zwroty", () => {
    const tx = [
      { kind: "income" as const, amount_cents: 900000, is_paid: true, category_id: salary },
      { kind: "income" as const, amount_cents: 20000, is_paid: false, category_id: gifts },
      { kind: "income" as const, amount_cents: 14700, is_paid: true, category_id: groceries, is_refund: true },
      { kind: "expense" as const, amount_cents: 23400, is_paid: true, category_id: groceries },
    ];

    const rows = incomeByCategory(tx);

    expect(rows).toEqual([
      { categoryId: salary, amount: 900000 },
      { categoryId: gifts, amount: 20000 },
    ]);
  });
});

describe("oszczednosci", () => {
  const piggy = "cat-piggy";
  const vacation = "cat-vacation";

  const base = [
    { kind: "income" as const, amount_cents: 900000, is_paid: true, category_id: salary },
    { kind: "expense" as const, amount_cents: 100000, is_paid: true, category_id: groceries },
  ];

  it("wplata wchodzi do wydatkow, wyplata do przychodow", () => {
    const without = computeSummary(base, [], 0);

    const deposit = computeSummary(
      [...base, { kind: "saving", amount_cents: 200000, is_paid: true, category_id: piggy, saving_flow: "deposit" }],
      [],
      0
    );
    expect(deposit.actualExpenses).toBe(without.actualExpenses + 200000);
    expect(deposit.income).toBe(without.income);
    expect(deposit.savings).toBe(200000);

    const withdrawal = computeSummary(
      [...base, { kind: "saving", amount_cents: 80000, is_paid: true, category_id: piggy, saving_flow: "withdrawal" }],
      [],
      0
    );
    expect(withdrawal.income).toBe(without.income + 80000);
    expect(withdrawal.actualExpenses).toBe(without.actualExpenses);
    expect(withdrawal.savings).toBe(-80000);
  });

  it("wplata pokazuje sie w kategorii po stronie wydatkow", () => {
    const tx = [
      ...base,
      { kind: "saving" as const, amount_cents: 200000, is_paid: true, category_id: piggy, saving_flow: "deposit" as const },
      { kind: "saving" as const, amount_cents: 50000, is_paid: true, category_id: piggy, saving_flow: "withdrawal" as const },
    ];

    // Wyplata nie pomniejsza kategorii wydatkow — stoi po stronie przychodow, nie jest zwrotem.
    expect(categorySpent(tx, piggy)).toBe(200000);
    expect(categoryTotals(tx, []).find((row) => row.categoryId === piggy)?.spent).toBe(200000);
    expect(incomeByCategory(tx).find((row) => row.categoryId === piggy)?.amount).toBe(50000);
  });

  it("wplata schodzi z konta i obniza balans tak samo jak wydatek", () => {
    const saving = computeSummary(
      [...base, { kind: "saving", amount_cents: 200000, is_paid: true, category_id: piggy, saving_flow: "deposit" }],
      [],
      50000
    );
    const spending = computeSummary(
      [...base, { kind: "expense", amount_cents: 200000, is_paid: true, category_id: groceries }],
      [],
      50000
    );

    expect(saving.accountBalance).toBe(spending.accountBalance);
    expect(saving.balanceNow).toBe(spending.balanceNow);
  });

  it("wyplata wraca na konto i podnosi balans", () => {
    const out = computeSummary(
      [...base, { kind: "saving", amount_cents: 30000, is_paid: true, category_id: piggy, saving_flow: "withdrawal" }],
      [],
      0
    );
    const none = computeSummary(base, [], 0);

    expect(out.savings).toBe(-30000);
    expect(out.income).toBe(none.income + 30000);
    expect(out.accountBalance).toBe(none.accountBalance + 30000);
    expect(out.balanceNow).toBe(none.balanceNow + 30000);
  });

  it("odlozone to wplaty minus wyplaty, a nieoplacone nie ruszaja konta", () => {
    const summary = computeSummary(
      [
        { kind: "saving", amount_cents: 200000, is_paid: true, category_id: piggy, saving_flow: "deposit" },
        { kind: "saving", amount_cents: 50000, is_paid: true, category_id: piggy, saving_flow: "withdrawal" },
        { kind: "saving", amount_cents: 70000, is_paid: false, category_id: vacation, saving_flow: "deposit" },
      ],
      [],
      300000
    );

    expect(summary.savings).toBe(220000);
    expect(summary.paidSavings).toBe(150000);
    expect(summary.accountBalance).toBe(300000 - 150000);
    expect(summary.balanceNow).toBe(300000 - 220000);
  });

  it("sumowanie portfeli przenosi oszczednosci", () => {
    const one = computeSummary(
      [{ kind: "saving", amount_cents: 100000, is_paid: true, category_id: piggy, saving_flow: "deposit" }],
      [],
      0
    );
    const two = computeSummary(
      [{ kind: "saving", amount_cents: 40000, is_paid: false, category_id: vacation, saving_flow: "deposit" }],
      [],
      0
    );

    const total = sumSummaries([one, two]);

    expect(total.savings).toBe(140000);
    expect(total.paidSavings).toBe(100000);
    expect(total.accountBalance).toBe(one.accountBalance + two.accountBalance);
  });
});

describe("savingsByCategory", () => {
  const piggy = "cat-piggy";
  const vacation = "cat-vacation";

  it("netuje wplaty z wyplatami i pomija kategorie, ktore wyszly na zero", () => {
    const tx = [
      { kind: "saving" as const, amount_cents: 200000, is_paid: true, category_id: piggy, saving_flow: "deposit" as const },
      { kind: "saving" as const, amount_cents: 50000, is_paid: true, category_id: piggy, saving_flow: "withdrawal" as const },
      { kind: "saving" as const, amount_cents: 80000, is_paid: true, category_id: vacation, saving_flow: "deposit" as const },
      { kind: "saving" as const, amount_cents: 80000, is_paid: true, category_id: vacation, saving_flow: "withdrawal" as const },
      { kind: "expense" as const, amount_cents: 23400, is_paid: true, category_id: groceries },
    ];

    expect(savingsByCategory(tx)).toEqual([{ categoryId: piggy, amount: 150000 }]);
  });
});

describe("balans na teraz trzyma sie stanu konta", () => {
  /**
   * Tak te liczby czyta sie na ekranie: stan konta minus to, co zostalo do oplacenia.
   * Jesli ta rownosc pada, dwie kwoty stojace obok siebie przestaja do siebie pasowac.
   */
  it("to stan konta pomniejszony o pozycje jeszcze nieoplacone", () => {
    const tx = [
      { kind: "income" as const, amount_cents: 800000, is_paid: true, category_id: salary },
      { kind: "expense" as const, amount_cents: 120000, is_paid: true, category_id: groceries },
      { kind: "expense" as const, amount_cents: 15000, is_paid: false, category_id: groceries },
      { kind: "expense" as const, amount_cents: 4297, is_paid: false, category_id: car },
      { kind: "income" as const, amount_cents: 60000, is_paid: false, category_id: salary },
    ];
    const summary = computeSummary(tx, [], 564720);

    const doZaplaty = 15000 + 4297 - 60000;
    expect(summary.balanceNow).toBe(summary.accountBalance - doZaplaty);
  });

  it("rezerwacje budzetowe sa jedyna roznica miedzy oboma balansami", () => {
    const tx = [{ kind: "expense" as const, amount_cents: 30000, is_paid: false, category_id: groceries }];
    const budgets = [{ category_id: groceries, amount_cents: 250000 }];
    const summary = computeSummary(tx, budgets, 100000);

    expect(summary.balanceNow - summary.balanceWithBudgets).toBe(summary.plannedExpenses - summary.actualExpenses);
  });
});

describe("budgetOverview", () => {
  const tx = [
    { kind: "income" as const, amount_cents: 1150000, is_paid: true, category_id: salary },
    { kind: "expense" as const, amount_cents: 112000, is_paid: true, category_id: groceries },
    { kind: "expense" as const, amount_cents: 230000, is_paid: false, category_id: car },
  ];
  const budgets = [{ category_id: groceries, amount_cents: 200000 }];

  it("splits the period's income into paid, waiting and left", () => {
    const summary = computeSummary(tx, budgets, 0);
    const view = budgetOverview(summary);
    expect(view.waiting).toBe(230000);
    expect(view.left).toBe(808000);
    expect(view.afterLimits).toBe(720000);
    expect(summary.paidOut + view.waiting + view.left).toBe(summary.income);
  });

  it("ignores money carried over on the account", () => {
    expect(budgetOverview(computeSummary(tx, budgets, 999999))).toEqual(budgetOverview(computeSummary(tx, budgets, 0)));
  });
});
