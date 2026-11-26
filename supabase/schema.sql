-- AUTO IMPORT platform schema for Supabase (PostgreSQL)
-- Run once in Supabase Dashboard -> SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  role text not null default 'staff' check (role in ('admin','staff')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.promo_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  employee_name text not null,
  employee_id uuid references public.profiles(id) on delete set null,
  reward_per_contract integer not null default 3000 check (reward_per_contract >= 0),
  reward_per_delivery integer not null default 2000 check (reward_per_delivery >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text not null,
  messenger text,
  country text,
  budget text,
  comment text,
  consent_at timestamptz not null default now(),
  promo_code_id uuid references public.promo_codes(id) on delete set null,
  status text not null default 'Новая'
    check (status in ('Новая','Связались','Подбор','Расчёт','Договор','Автомобиль получен','Неактуально')),
  manager_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists leads_created_at_idx on public.leads(created_at desc);
create index if not exists leads_promo_code_idx on public.leads(promo_code_id);
create index if not exists promo_codes_employee_idx on public.promo_codes(employee_id);

create or replace function public.current_user_role()
returns text language sql stable security definer set search_path = public
as $$ select role from public.profiles where id = auth.uid() and active = true $$;

alter table public.profiles enable row level security;
alter table public.promo_codes enable row level security;
alter table public.leads enable row level security;

drop policy if exists "profile self or admin read" on public.profiles;
create policy "profile self or admin read" on public.profiles
for select to authenticated using (id = auth.uid() or public.current_user_role() = 'admin');

drop policy if exists "admin manages profiles" on public.profiles;
create policy "admin manages profiles" on public.profiles
for all to authenticated using (public.current_user_role() = 'admin')
with check (public.current_user_role() = 'admin');

drop policy if exists "staff sees own promo and admin sees all" on public.promo_codes;
create policy "staff sees own promo and admin sees all" on public.promo_codes
for select to authenticated using (
  public.current_user_role() = 'admin' or employee_id = auth.uid()
);

drop policy if exists "admin manages promo codes" on public.promo_codes;
create policy "admin manages promo codes" on public.promo_codes
for all to authenticated using (public.current_user_role() = 'admin')
with check (public.current_user_role() = 'admin');

drop policy if exists "admin sees all leads staff sees own" on public.leads;
create policy "admin sees all leads staff sees own" on public.leads
for select to authenticated using (
  public.current_user_role() = 'admin' or exists (
    select 1 from public.promo_codes p
    where p.id = leads.promo_code_id and p.employee_id = auth.uid()
  )
);

drop policy if exists "admin or lead owner updates leads" on public.leads;
create policy "admin or lead owner updates leads" on public.leads
for update to authenticated using (
  public.current_user_role() = 'admin' or exists (
    select 1 from public.promo_codes p
    where p.id = leads.promo_code_id and p.employee_id = auth.uid()
  )
) with check (
  public.current_user_role() = 'admin' or exists (
    select 1 from public.promo_codes p
    where p.id = leads.promo_code_id and p.employee_id = auth.uid()
  )
);

-- Public form inserts only through this function; anonymous users cannot directly read leads.
create or replace function public.submit_public_lead(
  p_name text, p_phone text, p_messenger text default null,
  p_country text default null, p_budget text default null,
  p_comment text default null, p_promo_code text default null
) returns uuid
language plpgsql security definer set search_path = public
as $$
declare v_promo_id uuid; v_id uuid;
begin
  if length(trim(coalesce(p_name,''))) < 2 or length(trim(coalesce(p_phone,''))) < 6 then
    raise exception 'INVALID_CONTACT';
  end if;
  if p_promo_code is not null and trim(p_promo_code) <> '' then
    select id into v_promo_id from public.promo_codes
    where upper(code) = upper(trim(p_promo_code)) and active = true;
    if v_promo_id is null then raise exception 'INVALID_PROMO_CODE'; end if;
  end if;
  insert into public.leads(name,phone,messenger,country,budget,comment,promo_code_id,consent_at)
  values (trim(p_name),trim(p_phone),nullif(trim(p_messenger),''),nullif(trim(p_country),''),
          nullif(trim(p_budget),''),nullif(trim(p_comment),''),v_promo_id,now())
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.submit_public_lead(text,text,text,text,text,text,text) from public;
grant execute on function public.submit_public_lead(text,text,text,text,text,text,text) to anon, authenticated;

-- Create auth users in Supabase Dashboard -> Authentication -> Users.
-- Then insert their profiles below, replacing UUIDs with the corresponding Auth user IDs.
-- First account: role='admin'; all other accounts: role='staff'.
-- Example:
-- insert into public.profiles(id,full_name,role) values ('AUTH-USER-UUID','Ваше имя','admin');
-- insert into public.profiles(id,full_name,role) values ('AUTH-USER-UUID','Имя сотрудника','staff');
-- To assign an employee to a promo code, set employee_id to that staff profile UUID.
