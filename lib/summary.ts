/**
 * Jedno miejsce liczace podsumowanie miesiaca. Wywolywane z karty
 * podsumowania i z kafelkow budzetow — musi dawac ten sam wynik.
 *
 * Model wydatkow (specyfikacja.md #4): dla kazdej kategorii wydatkowej
 * wkladC = max(budzetC, transakcjeC); Wydatki = suma wkladow.
 * Budzet i transakcje z tej samej kategorii nigdy sie nie sumuja.
 *
 * Zwrot (is_refund) liczy sie wszedzie jako ujemny wydatek swojej kategorii,
 * a nie jako przychod — inaczej te same 147,00 zl raz podniosloby przychody,
 * a raz obnizylo wydatki i balans wyszedlby dwa razy.
 *
 * Oszczednosci (kind "saving") licza sie po stronie ruchu, ktory robia na koncie: wplata
 * jak wydatek, wyplata jak przychod. Na wyciagu wygladaja tak samo jak kazda inna pozycja
 * i tak samo zmieniaja stan konta, wiec wypadniecie ich z tych sum rozjechaloby budzet
 * z rzeczywistoscia.
 *
 * Osobno licza sie jeszcze raz jako "savings" — wplaty minus wyplaty — zeby bylo widac,
 * ile z tego miesiaca zostalo odlozone. Ta liczba nie wchodzi do zadnego balansu, bo te
 * same pieniadze sa juz w wydatkach albo przychodach; sluzy wylacznie do pokazania.
 */

export type TxKind = "expense" | "income" | "saving";

/** Kierunek oszczednosci: wplata odklada pieniadze, wyplata je stamtad zabiera. */
export type SavingFlow = "deposit" | "withdrawal";

export type SummaryTransaction = {
  kind: TxKind;
  amount_cents: number;
  is_paid: boolean;
  category_id: string;
  /** Przychod zwracajacy konkretny wydatek. Brak pola = zwykla pozycja. */
  is_refund?: boolean;
  /** Tylko dla kind "saving" — baza pilnuje, zeby tam bylo zawsze, a gdzie indziej nigdy. */
  saving_flow?: SavingFlow | null;
};

export type SummaryBudget = {
  category_id: string;
  amount_cents: number;
};

export type Summary = {
  /** Przychody miesiaca z wyplatami z oszczednosci. Bez zwrotow — te siedza w wydatkach. */
  income: number;
  /** Plan wydatkow: per kategoria wieksza z dwoch wartosci — budzet albo realne pozycje. */
  plannedExpenses: number;
  /** Realne pozycje wydatkowe pomniejszone o zwroty, bez rezerwacji budzetowych. */
  actualExpenses: number;
  paidIn: number;
  paidOut: number;
  /**
   * Ile netto odlozono: wplaty minus wyplaty. Ujemnie, gdy wyjeto wiecej, niz wlozono.
   * Liczba wylacznie informacyjna — te kwoty sa juz policzone w wydatkach i przychodach,
   * wiec zadnego balansu sie nia nie koryguje.
   */
  savings: number;
  /** Ta czesc oszczednosci, ktora juz przeszla przez konto. Tez tylko do pokazania. */
  paidSavings: number;
  opening: number;
  /** Ile faktycznie jest na koncie: stan poczatkowy + to, co juz wplynelo i wyszlo. */
  accountBalance: number;
  /** Co zostanie po calym planie miesiaca, razem z nietknietymi limitami budzetow. */
  balanceWithBudgets: number;
  /** Co zostanie, gdy wszystkie wpisane pozycje zostana rozliczone. Bez rezerwacji limitow. */
  balanceNow: number;
};

const isRefund = (t: SummaryTransaction) => t.is_refund === true;
const isSaving = (t: SummaryTransaction) => t.kind === "saving";
/** Wyplata z oszczednosci wraca na konto, wiec stoi po stronie przychodow. */
const isPlainIncome = (t: SummaryTransaction) =>
  (t.kind === "income" && !isRefund(t)) || (isSaving(t) && t.saving_flow === "withdrawal");
/** Wplata na oszczednosci schodzi z konta, wiec stoi po stronie wydatkow. */
const isSpending = (t: SummaryTransaction) =>
  t.kind === "expense" || (isSaving(t) && t.saving_flow !== "withdrawal");
const sum = (list: SummaryTransaction[]) => list.reduce((s, t) => s + t.amount_cents, 0);
/** Wplata odklada, wyplata zabiera — suma po tym daje stan odlozonego, a nie obrot. */
const saved = (list: SummaryTransaction[]) =>
  list.reduce((s, t) => s + (t.saving_flow === "withdrawal" ? -t.amount_cents : t.amount_cents), 0);

/**
 * Ile naprawde poszlo na kategorie: wydatki (z wplatami na oszczednosci) minus zwroty
 * do nich. Moze wyjsc ujemnie. Wyplaty z oszczednosci sie tu nie licza — stoja po stronie
 * przychodow, tak samo jak wyplata wynagrodzenia nie pomniejsza zadnej kategorii wydatkow.
 */
export function categorySpent(transactions: SummaryTransaction[], categoryId: string): number {
  const inCategory = transactions.filter((t) => t.category_id === categoryId);
  return sum(inCategory.filter(isSpending)) - sum(inCategory.filter(isRefund));
}

export function categoryContribution(
  transactions: SummaryTransaction[],
  budgets: SummaryBudget[],
  categoryId: string
): number {
  const spent = categorySpent(transactions, categoryId);
  const budget = budgets.find((b) => b.category_id === categoryId)?.amount_cents ?? 0;
  // Bez budzetu liczy sie sama roznica — rowniez ujemna, gdy zwroty przewyzszyly wydatki.
  return budget > 0 ? Math.max(budget, spent) : spent;
}

export function computeSummary(
  transactions: SummaryTransaction[],
  budgets: SummaryBudget[],
  openingCents: number
): Summary {
  const income = sum(transactions.filter(isPlainIncome));
  const refunds = sum(transactions.filter(isRefund));

  const expenseCategoryIds = new Set<string>([
    ...transactions.filter((t) => isSpending(t) || isRefund(t)).map((t) => t.category_id),
    ...budgets.map((b) => b.category_id),
  ]);
  const plannedExpenses = [...expenseCategoryIds].reduce(
    (total, categoryId) => total + categoryContribution(transactions, budgets, categoryId),
    0
  );

  const actualExpenses = sum(transactions.filter(isSpending)) - refunds;

  const paidIn = sum(transactions.filter((t) => isPlainIncome(t) && t.is_paid));
  // Zwrot, ktory juz wplynal, oddaje czesc tego, co z konta zeszlo.
  const paidOut =
    sum(transactions.filter((t) => isSpending(t) && t.is_paid)) -
    sum(transactions.filter((t) => isRefund(t) && t.is_paid));

  const savings = saved(transactions.filter(isSaving));
  const paidSavings = saved(transactions.filter((t) => isSaving(t) && t.is_paid));

  return {
    income,
    plannedExpenses,
    actualExpenses,
    paidIn,
    paidOut,
    savings,
    paidSavings,
    opening: openingCents,
    // Oszczednosci siedza juz w paidIn/paidOut i w income/expenses, wiec zadnego z tych
    // balansow nie wolno nimi korygowac drugi raz.
    accountBalance: openingCents + paidIn - paidOut,
    /*
     * Oba balanse ida od stanu poczatkowego, bo odpowiadaja na pytanie "ile mi zostanie",
     * a nie "ile wyszlo na plus w tym miesiacu". Bez tego skladnika nie zgadzalyby sie
     * z tym, co widac obok: stan konta minus pozycje jeszcze nieoplacone to dokladnie
     * balans na teraz, i tak tez te liczby sa czytane.
     */
    balanceWithBudgets: openingCents + income - plannedExpenses,
    balanceNow: openingCents + income - actualExpenses,
  };
}

export type BudgetOverview = {
  /** Wpisane, ale jeszcze nieoplacone pozycje (pomniejszone o zwroty w drodze). */
  waiting: number;
  /** Ile z przychodow okresu zostaje po oplaceniu wszystkiego, co wpisane. */
  left: number;
  /** To samo po wykorzystaniu limitow do konca — tyle mozna bezpiecznie odlozyc. */
  afterLimits: number;
};

/**
 * Budzet okresu, czyli "ile mozemy wydac z wyplat". Stan poczatkowy konta celowo tu nie
 * wchodzi: to pieniadze z poprzednich okresow, widoczne w stanie konta.
 */
export function budgetOverview(summary: Summary): BudgetOverview {
  return {
    waiting: summary.actualExpenses - summary.paidOut,
    left: summary.income - summary.actualExpenses,
    afterLimits: summary.income - summary.plannedExpenses,
  };
}

/**
 * Podsumowanie wielu portfeli. Kazda pozycja Summary jest addytywna, wiec calosc liczymy
 * jako sume podsumowan poszczegolnych portfeli — nie przez wrzucenie wszystkich transakcji
 * do jednego worka. To roznica, ktora widac w liczbach: wklad kategorii to max(budzet, wydatki),
 * a ta reguła obowiazuje w obrebie portfela. Dzieki sumowaniu ekran zbiorczy zawsze zgadza sie
 * z suma ekranow pojedynczych portfeli, a to pierwsze, co ktokolwiek sprawdzi.
 */
export function sumSummaries(parts: Summary[]): Summary {
  return parts.reduce<Summary>(
    (total, part) => ({
      income: total.income + part.income,
      plannedExpenses: total.plannedExpenses + part.plannedExpenses,
      actualExpenses: total.actualExpenses + part.actualExpenses,
      paidIn: total.paidIn + part.paidIn,
      paidOut: total.paidOut + part.paidOut,
      savings: total.savings + part.savings,
      paidSavings: total.paidSavings + part.paidSavings,
      opening: total.opening + part.opening,
      accountBalance: total.accountBalance + part.accountBalance,
      balanceWithBudgets: total.balanceWithBudgets + part.balanceWithBudgets,
      balanceNow: total.balanceNow + part.balanceNow,
    }),
    { income: 0, plannedExpenses: 0, actualExpenses: 0, paidIn: 0, paidOut: 0, savings: 0, paidSavings: 0, opening: 0, accountBalance: 0, balanceWithBudgets: 0, balanceNow: 0 }
  );
}

export type CategoryTotal = {
  categoryId: string;
  /** Wydatki pomniejszone o zwroty — suma ze wszystkich portfeli. */
  spent: number;
  /** Suma limitow z wszystkich portfeli; 0 = kategoria bez budzetu. */
  budget: number;
};

/**
 * Ile poszlo na kazda kategorie w calym gospodarstwie. Wydatki i limity sa addytywne miedzy
 * portfelami, wiec tu wystarczy plaska lista. Posortowane malejaco — wykres i lista czytaja
 * sie od najwiekszej pozycji.
 */
export function categoryTotals(transactions: SummaryTransaction[], budgets: SummaryBudget[]): CategoryTotal[] {
  const ids = new Set<string>([
    ...transactions.filter((t) => isSpending(t) || isRefund(t)).map((t) => t.category_id),
    ...budgets.map((b) => b.category_id),
  ]);

  return [...ids]
    .map((categoryId) => ({
      categoryId,
      spent: categorySpent(transactions, categoryId),
      budget: budgets.filter((b) => b.category_id === categoryId).reduce((sum, b) => sum + b.amount_cents, 0),
    }))
    .filter((row) => row.spent !== 0 || row.budget > 0)
    .sort((a, b) => b.spent - a.spent);
}

export type CategoryAmount = { categoryId: string; amount: number };

/**
 * Przychody per kategoria, malejaco. Razem z wyplatami z oszczednosci, bo to tez pieniadze,
 * ktore w tym miesiacu wrocily na konto. Zwroty sie tu nie licza — siedza w kategorii wydatku,
 * ktory pomniejszaja, wiec doliczenie ich tutaj pokazaloby te same pieniadze dwa razy.
 */
export function incomeByCategory(transactions: SummaryTransaction[]): CategoryAmount[] {
  const rows = transactions.filter(isPlainIncome);
  const ids = new Set(rows.map((t) => t.category_id));

  return [...ids]
    .map((categoryId) => ({
      categoryId,
      amount: sum(rows.filter((t) => t.category_id === categoryId)),
    }))
    .filter((row) => row.amount !== 0)
    .sort((a, b) => b.amount - a.amount);
}

/**
 * Oszczednosci per kategoria, malejaco. Kwota jest netto — wplaty minus wyplaty — wiec
 * kategoria, z ktorej w tym miesiacu wyjeto wiecej, niz wlozono, wychodzi ujemnie i tak
 * tez sie pokazuje. Zerowe wychodza z listy: wplata i wyplata tej samej kwoty nie jest
 * zadnym oszczedzaniem i tylko dolozylaby pusty wiersz.
 */
export function savingsByCategory(transactions: SummaryTransaction[]): CategoryAmount[] {
  const rows = transactions.filter(isSaving);
  const ids = new Set(rows.map((t) => t.category_id));

  return [...ids]
    .map((categoryId) => ({
      categoryId,
      amount: saved(rows.filter((t) => t.category_id === categoryId)),
    }))
    .filter((row) => row.amount !== 0)
    .sort((a, b) => b.amount - a.amount);
}
