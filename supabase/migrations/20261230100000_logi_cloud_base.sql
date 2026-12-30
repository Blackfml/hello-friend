-- LOGI BARCODE · Etapa 1: empresas, usuários e dados isolados por empresa
create extension if not exists pgcrypto;

create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 120),
  invite_code text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  created_at timestamptz not null default now()
);

create table if not exists public.company_members (
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  created_at timestamptz not null default now(),
  primary key (company_id, user_id),
  unique (user_id)
);

create table if not exists public.warehouse_records (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  record_type text not null check (record_type in ('product', 'nf_batch')),
  record_id text not null,
  identity_key text not null,
  payload jsonb not null,
  updated_at timestamptz not null default now(),
  unique (company_id, record_type, identity_key),
  unique (company_id, record_type, record_id)
);

create index if not exists warehouse_records_company_updated_idx on public.warehouse_records(company_id, updated_at desc);

create or replace function public.is_company_member(target_company uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.company_members
    where company_id = target_company and user_id = auth.uid()
  );
$$;

create or replace function public.bootstrap_logi_company()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target_company uuid;
  requested_invite text;
  requested_name text;
begin
  requested_invite := upper(trim(coalesce(new.raw_user_meta_data ->> 'invite_code', '')));
  requested_name := trim(coalesce(new.raw_user_meta_data ->> 'company_name', ''));

  if requested_invite <> '' then
    select id into target_company from public.companies where invite_code = requested_invite;
    if target_company is null then
      raise exception 'Código de convite inválido.';
    end if;
    insert into public.company_members(company_id, user_id, role)
    values (target_company, new.id, 'member');
  else
    if length(requested_name) < 2 then
      requested_name := 'Empresa de ' || coalesce(nullif(split_part(new.email, '@', 1), ''), 'usuário');
    end if;
    insert into public.companies(name) values (requested_name) returning id into target_company;
    insert into public.company_members(company_id, user_id, role)
    values (target_company, new.id, 'owner');
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_logi_company on auth.users;
create trigger on_auth_user_created_logi_company
after insert on auth.users
for each row execute function public.bootstrap_logi_company();

alter table public.companies enable row level security;
alter table public.company_members enable row level security;
alter table public.warehouse_records enable row level security;

drop policy if exists "Company members can read their company" on public.companies;
create policy "Company members can read their company" on public.companies
for select to authenticated using (public.is_company_member(id));

drop policy if exists "Users can read their company memberships" on public.company_members;
create policy "Users can read their company memberships" on public.company_members
for select to authenticated using (public.is_company_member(company_id));

drop policy if exists "Company members can read warehouse records" on public.warehouse_records;
create policy "Company members can read warehouse records" on public.warehouse_records
for select to authenticated using (public.is_company_member(company_id));

drop policy if exists "Company members can insert warehouse records" on public.warehouse_records;
create policy "Company members can insert warehouse records" on public.warehouse_records
for insert to authenticated with check (public.is_company_member(company_id));

drop policy if exists "Company members can update warehouse records" on public.warehouse_records;
create policy "Company members can update warehouse records" on public.warehouse_records
for update to authenticated using (public.is_company_member(company_id)) with check (public.is_company_member(company_id));

drop policy if exists "Company members can delete warehouse records" on public.warehouse_records;
create policy "Company members can delete warehouse records" on public.warehouse_records
for delete to authenticated using (public.is_company_member(company_id));

grant select on public.companies, public.company_members to authenticated;
grant select, insert, update, delete on public.warehouse_records to authenticated;
