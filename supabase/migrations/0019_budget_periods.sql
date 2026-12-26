-- Okres budzetowy niezalezny od miesiaca kalendarzowego (od wyplaty do wyplaty).
--
-- Migracja tylko dodaje: bez wpisow w nowych tabelach wszystko liczy sie jak dotad, od
-- pierwszego do ostatniego dnia miesiaca. Klucz okresu to miesiac, w ktorym sie zaczyna,
-- ten sam co w category_budgets.month, wiec istniejace limity zostaja nietkniete.

-- Ustawienia z data wejscia w zycie: zmiana dnia wyplaty nie przelicza starych okresow.
create table budget_period_rules (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households on delete cascade,
  effective_month date not null check (extract(day from effective_month) = 1),
  mode text not null check (mode in ('calendar', 'payday')),
  start_day smallint not null default 1 check (start_day between 1 and 31),
  weekend text not null default 'none' check (weekend in ('prev', 'next', 'none')),
  created_at timestamptz not null default now(),
  unique (household_id, effective_month)
);

-- Reczne przesuniecie poczatku pojedynczego okresu.
create table budget_period_overrides (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households on delete cascade,
  month date not null check (extract(day from month) = 1),
  starts_on date not null,
  created_at timestamptz not null default now(),
  unique (household_id, month)
);

alter table budget_period_rules enable row level security;
alter table budget_period_overrides enable row level security;

create policy "select own household budget_period_rules" on budget_period_rules
  for select to authenticated using (household_id in (select public.user_households()));
create policy "insert own household budget_period_rules" on budget_period_rules
  for insert to authenticated with check (household_id in (select public.user_households()));
create policy "update own household budget_period_rules" on budget_period_rules
  for update to authenticated
  using (household_id in (select public.user_households()))
  with check (household_id in (select public.user_households()));
create policy "delete own household budget_period_rules" on budget_period_rules
  for delete to authenticated using (household_id in (select public.user_households()));

create policy "select own household budget_period_overrides" on budget_period_overrides
  for select to authenticated using (household_id in (select public.user_households()));
create policy "insert own household budget_period_overrides" on budget_period_overrides
  for insert to authenticated with check (household_id in (select public.user_households()));
create policy "update own household budget_period_overrides" on budget_period_overrides
  for update to authenticated
  using (household_id in (select public.user_households()))
  with check (household_id in (select public.user_households()));
create policy "delete own household budget_period_overrides" on budget_period_overrides
  for delete to authenticated using (household_id in (select public.user_households()));

-- Wyplata, ktora przyszla za wczesnie, moze liczyc sie do nastepnego okresu mimo swojej daty.
-- Null = decyduje data; stan konta zawsze idzie za data.
alter table transactions
  add column budget_month date check (budget_month is null or extract(day from budget_month) = 1);

create index transactions_budget_month_idx on transactions (wallet_id, budget_month)
  where budget_month is not null;
