-- Piedras del Caribe · esquema de base de datos (Supabase / PostgreSQL)
-- Ejecuta TODO este archivo en Supabase → SQL Editor, DESPUÉS de crear los 4 usuarios (ver LEEME).

create table if not exists public.profiles (
  id        uuid primary key references auth.users(id) on delete cascade,
  user_key  text unique not null check (user_key ~ '^u[0-9]+$'),
  name      text not null,
  theme     text not null default 'light' check (theme in ('light','dark')),
  role      text not null default 'staff' check (role in ('staff','admin'))
);

-- Cada cuenta (ingreso, consumo y pagos) se guarda completa en `data`.
create table if not exists public.visits (
  id         text primary key,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.band_log (
  id       text primary key,
  at       text not null,
  user_key text,
  adults   int  not null,
  kids     int  not null
);

-- rate = tipo de cambio · prices/names/extra = carta · noKey = casilleros sin llave
create table if not exists public.settings (
  key        text primary key check (key in ('rate','prices','names','extra','noKey')),
  value      jsonb not null,
  updated_at timestamptz not null default now()
);

create or replace function public.touch() returns trigger language plpgsql as $$
begin new.updated_at=now(); return new; end $$;
drop trigger if exists visits_touch on public.visits;
create trigger visits_touch before update on public.visits for each row execute function public.touch();
drop trigger if exists settings_touch on public.settings;
create trigger settings_touch before update on public.settings for each row execute function public.touch();

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.profiles where id=auth.uid() and role='admin')
$$;

-- Lista de usuarios para la pantalla de entrada (solo nombres, sin datos sensibles).
create or replace function public.login_users() returns table(user_key text, name text)
language sql stable security definer set search_path=public as $$
  select user_key, name from public.profiles order by user_key
$$;
grant execute on function public.login_users() to anon, authenticated;

-- Seguridad por filas
alter table public.profiles enable row level security;
alter table public.visits   enable row level security;
alter table public.band_log enable row level security;
alter table public.settings enable row level security;

drop policy if exists p_sel on public.profiles;
drop policy if exists p_upd on public.profiles;
create policy p_sel on public.profiles for select to authenticated using (true);
create policy p_upd on public.profiles for update to authenticated using (id=auth.uid()) with check (id=auth.uid());
revoke update on public.profiles from authenticated;
grant  update (name, theme) on public.profiles to authenticated;   -- nadie puede cambiarse el rol

drop policy if exists v_all on public.visits;
create policy v_all on public.visits for all to authenticated using (true) with check (true);
drop policy if exists b_all on public.band_log;
create policy b_all on public.band_log for all to authenticated using (true) with check (true);

drop policy if exists s_sel on public.settings;
drop policy if exists s_ins on public.settings;
drop policy if exists s_upd on public.settings;
drop policy if exists s_del on public.settings;
create policy s_sel on public.settings for select to authenticated using (true);
-- Todos pueden cambiar el tipo de cambio; precios, nombres, productos y llaves: solo Admin.
create policy s_ins on public.settings for insert to authenticated with check (key='rate' or public.is_admin());
create policy s_upd on public.settings for update to authenticated using (key='rate' or public.is_admin()) with check (key='rate' or public.is_admin());
create policy s_del on public.settings for delete to authenticated using (public.is_admin());

-- Perfiles a partir de los usuarios creados (u1@…, u2@…, u3@…, u4@piedrasdelcaribe.app)
insert into public.profiles (id, user_key, name, role)
select id, split_part(email,'@',1),
       case when email like 'u4@%' then 'Admin' else 'usuario '||substr(split_part(email,'@',1),2) end,
       case when email like 'u4@%' then 'admin' else 'staff' end
from auth.users
where email ~ '^u[0-9]+@piedrasdelcaribe\.app$'
on conflict (id) do nothing;

-- Actualización en vivo entre equipos
do $$ begin
  begin alter publication supabase_realtime add table public.visits;   exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.band_log; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.settings; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.profiles; exception when duplicate_object then null; end;
end $$;
