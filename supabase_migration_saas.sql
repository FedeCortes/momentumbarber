-- ============================================================
-- MOMENTUM SaaS — registro propio + prueba gratis
-- SOLO AGREGA: columnas nuevas con valores por defecto y una función.
-- Las barberías que ya existen quedan plan = 'legacy' y
-- subscription_status = 'active' → nunca ven prueba ni cobro.
-- Se puede correr más de una vez sin romper nada.
-- ============================================================

alter table public.tenants add column if not exists plan text not null default 'legacy';
alter table public.tenants add column if not exists subscription_status text not null default 'active';
alter table public.tenants add column if not exists trial_ends_at timestamptz;
alter table public.tenants add column if not exists mp_preapproval_id text;

do $$ begin
  alter table public.tenants add constraint tenants_plan_chk check (plan in ('legacy', 'saas'));
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.tenants add constraint tenants_sub_status_chk
    check (subscription_status in ('trial', 'active', 'past_due', 'cancelled'));
exception when duplicate_object then null; end $$;

-- ------------------------------------------------------------
-- Códigos de acceso: quien compró el primer mes (Impultienda) entra con
-- un código que le da más días antes de que arranque la suscripción.
-- Nadie los lee desde la app (sin políticas = cerrado); solo los usa la función.
-- ------------------------------------------------------------
create table if not exists public.saas_access_codes (
  code       text primary key,
  days       int  not null check (days between 1 and 365),
  is_active  boolean not null default true,
  note       text,
  created_at timestamptz default now()
);
alter table public.saas_access_codes enable row level security;
insert into public.saas_access_codes (code, days, note)
values ('MES1', 30, 'Primer mes comprado en Impultienda')
on conflict (code) do nothing;

-- ------------------------------------------------------------
-- Alta de una barbería por el propio dueño (después de registrarse).
-- Corre con permisos elevados pero SOLO para el usuario logueado y
-- SOLO si todavía no tiene barbería: no puede tocar otras.
-- ------------------------------------------------------------
drop function if exists public.saas_create_barbershop(text, text, text);
create or replace function public.saas_create_barbershop(
  p_name text,
  p_phone text,
  p_admin_pin text,
  p_code text default null
) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_uid    uuid := auth.uid();
  v_email  text;
  v_base   text;
  v_slug   text;
  v_n      int := 1;
  v_tenant uuid;
  v_days   int := 7;
begin
  if v_uid is null then raise exception 'no_session'; end if;
  if exists (select 1 from public.profiles where id = v_uid) then
    raise exception 'ya_tiene_barberia';
  end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'falta_nombre'; end if;
  if length(coalesce(p_admin_pin, '')) < 4 then raise exception 'clave_corta'; end if;

  if coalesce(trim(p_code), '') <> '' then
    select days into v_days from public.saas_access_codes
     where code = upper(trim(p_code)) and is_active;
    v_days := coalesce(v_days, 7);
  end if;

  select email into v_email from auth.users where id = v_uid;
  if v_email is null then raise exception 'no_session'; end if;
  if exists (select 1 from public.tenants where lower(email) = lower(v_email)) then
    raise exception 'email_en_uso';
  end if;

  -- slug a partir del nombre: "Barbería Don José" → "barberia-don-jose"
  v_base := lower(translate(trim(p_name), 'ÁÉÍÓÚÜÑáéíóúüñ', 'AEIOUUNaeiouun'));
  v_base := trim(both '-' from regexp_replace(v_base, '[^a-z0-9]+', '-', 'g'));
  if v_base = '' then v_base := 'barberia'; end if;
  v_base := left(v_base, 40);
  v_slug := v_base;
  while exists (select 1 from public.tenants where slug = v_slug) loop
    v_n := v_n + 1;
    v_slug := v_base || '-' || v_n;
  end loop;

  insert into public.tenants (name, slug, email, phone, is_active, plan, subscription_status, trial_ends_at)
  values (trim(p_name), v_slug, v_email, nullif(trim(p_phone), ''), true, 'saas', 'trial', now() + make_interval(days => v_days))
  returning id into v_tenant;

  insert into public.profiles (id, role, tenant_id, full_name)
  values (v_uid, 'admin', v_tenant, trim(p_name));

  insert into public.tenant_config (tenant_id, admin_password)
  values (v_tenant, p_admin_pin);

  insert into public.payment_methods (name, sort_order, tenant_id) values
    ('Efectivo', 0, v_tenant),
    ('Transferencia', 1, v_tenant);

  return v_slug;
end $$;

revoke all on function public.saas_create_barbershop(text, text, text, text) from public, anon;
grant execute on function public.saas_create_barbershop(text, text, text, text) to authenticated;
