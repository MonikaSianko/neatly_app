import { paymentLabel, labelChipStyle } from "@/lib/payment-labels";

/**
 * Etykieta platnosci przy tytule wiersza. Pozycja bez etykiety nie rysuje nic — zdecydowana
 * wiekszosc wierszy jej nie ma i pusty placeholder tylko rozpychalby tytul.
 */
export function PaymentLabelChip({ value }: { value: string | null | undefined }) {
  const label = paymentLabel(value);
  if (!label) return null;

  return (
    <span
      className="shrink-0 rounded-full px-1.5 py-0.5 text-[11px] font-semibold"
      style={labelChipStyle(label.color)}
    >
      {label.name}
    </span>
  );
}
