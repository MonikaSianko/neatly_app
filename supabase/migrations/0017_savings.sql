-- Etap 26: oszczednosci jako trzeci typ pozycji.
--
-- Do tej pory odkladanie pieniedzy dalo sie zapisac tylko jako wydatek (wplata) albo
-- przychod (wyplata). Te same pieniadze raz podnosily wydatki miesiaca, raz przychody,
-- choc nikt ich nie zarobil ani nie wydal — zmienily tylko konto. Osobny typ wyjmuje je
-- z obu sum i pokazuje w podsumowaniu jako wlasna pozycje.
--
-- Oszczednosc ma kierunek: wplata zdejmuje pieniadze z konta i podnosi odlozona kwote,
-- wyplata robi odwrotnie. Kierunek siedzi w saving_flow, a nie w znaku kwoty — amount_cents
-- jest w calej bazie dodatni (constraint) i tak zostaje.

alter table public.categories drop constraint categories_kind_check;
alter table public.categories
  add constraint categories_kind_check check (kind in ('income', 'expense', 'saving'));

alter table public.transactions drop constraint transactions_kind_check;
alter table public.transactions
  add constraint transactions_kind_check check (kind in ('income', 'expense', 'saving'));

alter table public.recurring_rules drop constraint recurring_rules_kind_check;
alter table public.recurring_rules
  add constraint recurring_rules_kind_check check (kind in ('income', 'expense', 'saving'));

alter table public.transactions add column saving_flow text;
alter table public.recurring_rules add column saving_flow text;

-- Kierunek obowiazkowy dokladnie dla oszczednosci i tylko dla nich. Bez tego dalaby sie
-- zapisac oszczednosc bez kierunku albo wydatek z kierunkiem, a kazde miejsce liczace kwoty
-- musialoby zgadywac, co z taka pozycja zrobic.
alter table public.transactions
  add constraint transactions_saving_flow_kind check (
    (kind = 'saving' and saving_flow in ('deposit', 'withdrawal'))
    or (kind <> 'saving' and saving_flow is null)
  );
alter table public.recurring_rules
  add constraint recurring_rules_saving_flow_kind check (
    (kind = 'saving' and saving_flow in ('deposit', 'withdrawal'))
    or (kind <> 'saving' and saving_flow is null)
  );

-- Nowe gospodarstwo dostaje "Oszczednosci" juz jako kategorie oszczednosciowa, a nie
-- wydatkowa. Reszta listy bez zmian; "Inne" przesuwa sie na zwolnione miejsce.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  new_household_id uuid;
begin
  insert into public.profiles (user_id, email, display_name, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.raw_user_meta_data ->> 'avatar_url'
  );

  insert into public.households (name)
  values ('Gospodarstwo domowe')
  returning id into new_household_id;

  insert into public.household_members (household_id, user_id, role)
  values (new_household_id, new.id, 'owner');

  update public.profiles
  set active_household_id = new_household_id
  where user_id = new.id;

  insert into public.wallets (household_id, name, emoji, position)
  values (new_household_id, 'Płatności miesięczne', '💵', 0);

  insert into public.categories (household_id, name, name_en, emoji, color, kind, position) values
    (new_household_id, 'Zakupy spożywcze', 'Groceries', '🛒', '#36A467', 'expense', 0),
    (new_household_id, 'Jedzenie na mieście', 'Eating out', '🍔', '#C9732F', 'expense', 1),
    (new_household_id, 'Dom', 'House', '🏠', '#BF7B0F', 'expense', 2),
    (new_household_id, 'Rachunki', 'Utilities', '💡', '#AE8600', 'expense', 3),
    (new_household_id, 'Samochód', 'Car', '🚗', '#4390DA', 'expense', 4),
    (new_household_id, 'Transport', 'Transport', '🚌', '#0099CF', 'expense', 5),
    (new_household_id, 'Subskrypcje', 'Subscriptions', '📺', '#9977D1', 'expense', 6),
    (new_household_id, 'Prezenty i darowizny', 'Gifts & donations', '🎁', '#D06676', 'expense', 7),
    (new_household_id, 'Rozrywka', 'Entertainment', '🎉', '#B96CB3', 'expense', 8),
    (new_household_id, 'Zdrowie', 'Health', '💊', '#00A68C', 'expense', 9),
    (new_household_id, 'Higiena i uroda', 'Personal care', '💄', '#C6679A', 'expense', 10),
    (new_household_id, 'Zwierzęta', 'Pets', '🐾', '#CF6D45', 'expense', 11),
    (new_household_id, 'Dziecko', 'Kids', '👶', '#009EC4', 'expense', 12),
    (new_household_id, 'Edukacja', 'Education', '📚', '#6389DE', 'expense', 13),
    (new_household_id, 'Sport', 'Sports', '⚽', '#58A051', 'expense', 14),
    (new_household_id, 'Kredyt / raty', 'Loans', '💳', '#D16766', 'expense', 15),
    (new_household_id, 'Inne', 'Other', '📦', '#867EDA', 'expense', 16),
    (new_household_id, 'Wynagrodzenie', 'Salary', '💼', '#36A467', 'income', 0),
    (new_household_id, 'Premia', 'Bonus', '🌟', '#AA8800', 'income', 1),
    (new_household_id, 'Zwrot', 'Refund', '↩️', '#00A3AC', 'income', 2),
    (new_household_id, 'Odsetki', 'Interest', '📈', '#00A683', 'income', 3),
    (new_household_id, 'Prezent', 'Gift', '🎁', '#B06FBF', 'income', 4),
    (new_household_id, 'Sprzedaż', 'Sale', '🏷️', '#749B38', 'income', 5),
    (new_household_id, 'Inne', 'Other', '📦', '#867EDA', 'income', 6),
    (new_household_id, 'Oszczędności', 'Savings', '🐖', '#00A577', 'saving', 0);

  return new;
end;
$function$;
