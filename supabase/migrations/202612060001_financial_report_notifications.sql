begin;

create table if not exists public.financial_report_notifications (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('week', 'month', 'year')),
  period_start date not null,
  period_end date not null,
  title text not null,
  body text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  constraint financial_report_notifications_period_check check (period_end >= period_start),
  constraint financial_report_notifications_user_kind_period_key unique (user_id, kind, period_start)
);

create index if not exists financial_report_notifications_user_created_idx
  on public.financial_report_notifications (user_id, created_at desc);

alter table public.financial_report_notifications enable row level security;
drop policy if exists financial_report_notifications_owner_select on public.financial_report_notifications;
drop policy if exists financial_report_notifications_owner_insert on public.financial_report_notifications;
drop policy if exists financial_report_notifications_owner_update on public.financial_report_notifications;
create policy financial_report_notifications_owner_select on public.financial_report_notifications
  for select to authenticated using (auth.uid() = user_id);
create policy financial_report_notifications_owner_insert on public.financial_report_notifications
  for insert to authenticated with check (auth.uid() = user_id);
create policy financial_report_notifications_owner_update on public.financial_report_notifications
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update on public.financial_report_notifications to authenticated;

commit;
