-- Add per-plan selection and account-scoped home summary / monthly allowance settings.
begin;

alter table public.planned_expenses
  add column if not exists include_in_summary boolean not null default false;

create table if not exists public.home_calculation_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  daily_allowance_enabled boolean not null default false,
  planned_expense_deduction_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.monthly_spending_budgets (
  user_id uuid not null references auth.users(id) on delete cascade,
  month date not null,
  monthly_budget numeric not null default 0 check (monthly_budget >= 0),
  weekday_allowance numeric not null default 0 check (weekday_allowance >= 0),
  weekend_allowance numeric not null default 0 check (weekend_allowance >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, month),
  constraint monthly_spending_budgets_month_start_check check (extract(day from month) = 1)
);

create index if not exists monthly_spending_budgets_user_month_idx
  on public.monthly_spending_budgets (user_id, month desc);

alter table public.home_calculation_settings enable row level security;
alter table public.monthly_spending_budgets enable row level security;

drop policy if exists home_calculation_settings_owner_select on public.home_calculation_settings;
drop policy if exists home_calculation_settings_owner_insert on public.home_calculation_settings;
drop policy if exists home_calculation_settings_owner_update on public.home_calculation_settings;
create policy home_calculation_settings_owner_select on public.home_calculation_settings
  for select to authenticated using (auth.uid() = user_id);
create policy home_calculation_settings_owner_insert on public.home_calculation_settings
  for insert to authenticated with check (auth.uid() = user_id);
create policy home_calculation_settings_owner_update on public.home_calculation_settings
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists monthly_spending_budgets_owner_select on public.monthly_spending_budgets;
drop policy if exists monthly_spending_budgets_owner_insert on public.monthly_spending_budgets;
drop policy if exists monthly_spending_budgets_owner_update on public.monthly_spending_budgets;
create policy monthly_spending_budgets_owner_select on public.monthly_spending_budgets
  for select to authenticated using (auth.uid() = user_id);
create policy monthly_spending_budgets_owner_insert on public.monthly_spending_budgets
  for insert to authenticated with check (auth.uid() = user_id);
create policy monthly_spending_budgets_owner_update on public.monthly_spending_budgets
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

grant select, insert, update on public.home_calculation_settings to authenticated;
grant select, insert, update on public.monthly_spending_budgets to authenticated;
commit;
