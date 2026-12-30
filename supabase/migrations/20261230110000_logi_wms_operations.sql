-- LOGI BARCODE · Etapas 2 a 6 · recebimento colaborativo, pedidos e sincronização
create table if not exists public.warehouse_receiving_sessions (
 id uuid primary key,
 company_id uuid not null references public.companies(id) on delete cascade,
 nf text not null,
 blind boolean not null default false,
 expected jsonb not null default '[]'::jsonb,
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now()
);
create table if not exists public.warehouse_receiving_events (
 id uuid primary key,
 session_id uuid not null references public.warehouse_receiving_sessions(id) on delete cascade,
 company_id uuid not null references public.companies(id) on delete cascade,
 user_id uuid references auth.users(id),
 user_name text not null,
 code text not null,
 lot text not null default '',
 quantity integer not null check (quantity > 0),
 unit text not null check (unit in ('UN','CX')),
 damaged boolean not null default false,
 created_at timestamptz not null default now()
);
create index if not exists warehouse_receiving_events_session_idx on public.warehouse_receiving_events(session_id,created_at);
create index if not exists warehouse_receiving_events_company_idx on public.warehouse_receiving_events(company_id,created_at desc);
create table if not exists public.warehouse_orders (
 id uuid not null,
 company_id uuid not null references public.companies(id) on delete cascade,
 order_number text not null,
 customer text not null,
 payload jsonb not null,
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 primary key(company_id,id),
 unique(company_id,order_number)
);
alter table public.warehouse_receiving_sessions enable row level security;
alter table public.warehouse_receiving_events enable row level security;
alter table public.warehouse_orders enable row level security;
drop policy if exists "Company members read receiving sessions" on public.warehouse_receiving_sessions;
create policy "Company members read receiving sessions" on public.warehouse_receiving_sessions for select to authenticated using(public.is_company_member(company_id));
drop policy if exists "Company members create receiving sessions" on public.warehouse_receiving_sessions;
create policy "Company members create receiving sessions" on public.warehouse_receiving_sessions for insert to authenticated with check(public.is_company_member(company_id) and created_by=auth.uid());
drop policy if exists "Company members update receiving sessions" on public.warehouse_receiving_sessions;
create policy "Company members update receiving sessions" on public.warehouse_receiving_sessions for update to authenticated using(public.is_company_member(company_id)) with check(public.is_company_member(company_id));
drop policy if exists "Company members read receiving events" on public.warehouse_receiving_events;
create policy "Company members read receiving events" on public.warehouse_receiving_events for select to authenticated using(public.is_company_member(company_id));
drop policy if exists "Company members create receiving events" on public.warehouse_receiving_events;
create policy "Company members create receiving events" on public.warehouse_receiving_events for insert to authenticated with check(public.is_company_member(company_id) and (user_id is null or user_id=auth.uid()));
drop policy if exists "Company members read orders" on public.warehouse_orders;
create policy "Company members read orders" on public.warehouse_orders for select to authenticated using(public.is_company_member(company_id));
drop policy if exists "Company members create orders" on public.warehouse_orders;
create policy "Company members create orders" on public.warehouse_orders for insert to authenticated with check(public.is_company_member(company_id) and created_by=auth.uid());
drop policy if exists "Company members update orders" on public.warehouse_orders;
create policy "Company members update orders" on public.warehouse_orders for update to authenticated using(public.is_company_member(company_id)) with check(public.is_company_member(company_id));
grant select,insert,update on public.warehouse_receiving_sessions to authenticated;
grant select,insert on public.warehouse_receiving_events to authenticated;
grant select,insert,update on public.warehouse_orders to authenticated;
do $$ begin
 alter publication supabase_realtime add table public.warehouse_receiving_events;
exception when duplicate_object then null; when undefined_object then null;
end $$;

alter table public.warehouse_receiving_events add column if not exists expiry text not null default '';

drop policy if exists "Operators can undo own receiving events" on public.warehouse_receiving_events;
create policy "Operators can undo own receiving events" on public.warehouse_receiving_events for delete to authenticated using(public.is_company_member(company_id) and user_id=auth.uid());
grant delete on public.warehouse_receiving_events to authenticated;

create unique index if not exists warehouse_receiving_sessions_company_nf_uidx on public.warehouse_receiving_sessions(company_id,nf);

create unique index if not exists warehouse_receiving_sessions_company_id_uidx on public.warehouse_receiving_sessions(company_id,id);
do $$ begin
 alter table public.warehouse_receiving_events add constraint warehouse_receiving_events_same_company_fk foreign key(company_id,session_id) references public.warehouse_receiving_sessions(company_id,id) on delete cascade;
exception when duplicate_object then null;
end $$;
