import type { SavingFlow, TxKind } from "@/lib/summary";

/**
 * Kierunek trafia do bazy tylko przy oszczednosci i zawsze wtedy, gdy pozycja nia jest —
 * dokladnie tego pilnuje constraint (migracja 0017), wiec pozycja innego typu z ustawionym
 * kierunkiem albo oszczednosc bez niego zostalaby odrzucona przy zapisie.
 *
 * Brak wyboru znaczy wplate: tak wyglada wiekszosc zapisow, a wyplate i tak trzeba
 * zaznaczyc swiadomie.
 */
export function savingFields(input: { kind: TxKind; savingFlow?: SavingFlow | null }) {
  return { saving_flow: input.kind === "saving" ? (input.savingFlow ?? "deposit") : null };
}
