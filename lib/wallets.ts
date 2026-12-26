/**
 * Portfele sa na razie wylaczone: aplikacja pracuje na pierwszym, a przelacznik i rozbicie
 * na portfele znikaja z ekranu. Dane pozostalych zostaja w bazie nietkniete, wiec powrot
 * do funkcji to zmiana tej jednej stalej.
 */
export const WALLETS_ENABLED = false;

export function visibleWallets<T>(wallets: T[] | null): T[] {
  return WALLETS_ENABLED ? (wallets ?? []) : (wallets ?? []).slice(0, 1);
}
