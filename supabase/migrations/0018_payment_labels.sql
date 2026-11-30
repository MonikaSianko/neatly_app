-- Etap 27: etykiety platnosci.
--
-- Czym zaplacono, a nie na co poszlo — kategoria odpowiada na drugie pytanie, wiec jedno
-- z drugim sie nie gryzie. Odroczona platnosc (Allegro Pay, PayPo, karta) wyglada w miesiacu
-- jak kazdy inny wydatek, a rozliczyc trzeba ja osobno; etykieta pozwala takie pozycje
-- wylowic z listy.
--
-- Zamkniety zbior w constraincie zamiast osobnej tabeli: etykiet jest kilka i zmieniaja sie
-- rzadko, a nazwa i kolor i tak musza byc w kodzie, zeby dalo sie je narysowac. Klucze sa
-- techniczne, wiec zmiana widocznej nazwy nie rusza danych. Dolozenie czwartej etykiety to
-- jedna linia tutaj i jedna w lib/payment-labels.ts.

alter table public.transactions add column payment_label text;
alter table public.recurring_rules add column payment_label text;

alter table public.transactions
  add constraint transactions_payment_label_check
  check (payment_label is null or payment_label in ('allegro_pay', 'paypo', 'cc'));

alter table public.recurring_rules
  add constraint recurring_rules_payment_label_check
  check (payment_label is null or payment_label in ('allegro_pay', 'paypo', 'cc'));
