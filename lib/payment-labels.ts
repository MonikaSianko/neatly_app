/**
 * Etykiety platnosci: czym zaplacono. Kolejnosc tutaj jest kolejnoscia w formularzu.
 *
 * Kolory z palety kategorii, zeby etykieta nie wprowadzala do aplikacji nowych barw.
 * Nazwy sa markami, wiec nie tlumacza sie miedzy wersjami jezykowymi.
 *
 * Dolozenie etykiety: wpis tutaj plus ta sama wartosc w checku migracji 0018.
 */
export const PAYMENT_LABELS = [
  { key: "allegro_pay", name: "Allegro Pay", color: "#C9732F" },
  { key: "paypo", name: "PayPo", color: "#00A577" },
  { key: "cc", name: "CC", color: "#C6679A" },
] as const;

export type PaymentLabel = (typeof PAYMENT_LABELS)[number]["key"];

export function paymentLabel(key: string | null | undefined) {
  return PAYMENT_LABELS.find((label) => label.key === key) ?? null;
}

/**
 * Tlo chipa to ta sama barwa rozcienczona do kilkunastu procent — trzyma sie jasnego
 * i ciemnego motywu bez osobnej palety, bo przepuszcza kolor tla karty.
 */
export function labelChipStyle(color: string) {
  return { background: `${color}24`, color };
}
