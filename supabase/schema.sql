-- ============================================================
-- REMO · Esquema de base de datos para Supabase
-- Ejecutalo una vez en: Supabase → SQL Editor → New query → Run.
-- Se puede volver a ejecutar sin perder datos.
-- No toca las tablas de la versión anterior (entrenamientos, regatas…).
-- ============================================================

create extension if not exists pgcrypto;

-- Clubes
create table if not exists public.clubes (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null,
  codigo      text not null unique,
  created_at  timestamptz not null default now()
);

-- La clave de Gemini ya no se guarda acá (la podía leer cualquier miembro):
-- ahora es un secreto de la función "gemini" (ver README → Foto + IA).
alter table public.clubes drop column if exists gemini_key;

-- Quién pertenece a qué club y con qué rol (un usuario = un club)
create table if not exists public.miembros (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  club_id     uuid not null references public.clubes(id) on delete cascade,
  rol         text not null check (rol in ('entrenador', 'deportista', 'pendiente')),
  rol_pedido  text check (rol_pedido in ('entrenador', 'deportista')),
  nombre      text not null,
  email       text,
  created_at  timestamptz not null default now()
);
create index if not exists miembros_club_idx on public.miembros(club_id);

-- Todos los datos del club: equipos, entrenos, resultados, asistencia, barcos…
-- Una fila por objeto; `data` guarda el objeto en JSON.
create table if not exists public.registros (
  club_id     uuid not null references public.clubes(id) on delete cascade,
  coleccion   text not null,
  id          text not null,
  data        jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now(),
  primary key (club_id, coleccion, id)
);

-- La hora de cada cambio la pone el servidor (la app baja "lo que cambió desde…")
create or replace function public.registros_hora() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists registros_hora on public.registros;
create trigger registros_hora before insert or update on public.registros for each row execute function public.registros_hora();
create index if not exists registros_club_updated_idx on public.registros(club_id, updated_at);

-- ---------- Funciones auxiliares (evitan recursión en las políticas) ----------
create or replace function public.mi_rol(p_club uuid)
returns text language sql stable security definer set search_path = public as $$
  select rol from public.miembros where club_id = p_club and user_id = auth.uid()
$$;

create or replace function public.es_miembro(p_club uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.mi_rol(p_club) in ('entrenador', 'deportista'), false)
$$;

create or replace function public.es_entrenador(p_club uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.mi_rol(p_club) = 'entrenador', false)
$$;

-- Qué puede escribir cada uno:
--   entrenador → todo lo de su club
--   deportista → sus resultados y su asistencia, su propia ficha e incidencias del hangar
create or replace function public.puede_escribir(p_club uuid, p_col text, p_id text, p_data jsonb)
returns boolean language sql stable security definer set search_path = public as $$
  select case
    when public.es_entrenador(p_club) then true
    when public.mi_rol(p_club) = 'deportista' then
         (p_col in ('resultados', 'asistencia') and p_data->>'deportistaId' = auth.uid()::text)
      or (p_col = 'deportistas' and p_id = auth.uid()::text)
      or (p_col = 'incidencias' and p_data->>'autorId' = auth.uid()::text)
    else false
  end
$$;

-- ---------- Alta de clubes y solicitudes ----------
create or replace function public.crear_club(p_nombre_club text, p_nombre text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_club uuid; v_codigo text;
begin
  if auth.uid() is null then raise exception 'Tenés que iniciar sesión'; end if;
  if exists (select 1 from public.miembros where user_id = auth.uid()) then
    raise exception 'Tu usuario ya pertenece a un club';
  end if;
  loop
    v_codigo := upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 6));
    exit when not exists (select 1 from public.clubes where codigo = v_codigo);
  end loop;
  insert into public.clubes (nombre, codigo) values (trim(p_nombre_club), v_codigo) returning id into v_club;
  insert into public.miembros (user_id, club_id, rol, nombre, email)
    values (auth.uid(), v_club, 'entrenador', trim(p_nombre), auth.jwt()->>'email');
  return v_club;
end $$;

create or replace function public.unirse_club(p_codigo text, p_nombre text, p_rol text default 'deportista')
returns uuid language plpgsql security definer set search_path = public as $$
declare v_club uuid;
begin
  if auth.uid() is null then raise exception 'Tenés que iniciar sesión'; end if;
  select id into v_club from public.clubes where codigo = upper(trim(p_codigo));
  if v_club is null then raise exception 'No existe ningún club con ese código'; end if;
  if exists (select 1 from public.miembros where user_id = auth.uid()) then
    raise exception 'Tu usuario ya pertenece a un club';
  end if;
  -- Deportistas: entran directo, sin aprobación. Entrenadores: quedan pendientes hasta que otro entrenador los apruebe.
  insert into public.miembros (user_id, club_id, rol, rol_pedido, nombre, email)
    values (auth.uid(), v_club, case when p_rol = 'entrenador' then 'pendiente' else 'deportista' end,
            case when p_rol = 'entrenador' then 'entrenador' else 'deportista' end, trim(p_nombre), auth.jwt()->>'email');
  return v_club;
end $$;

-- Por ahora hay un solo club: nadie puede crear clubes nuevos desde la app.
-- (El club y su primer entrenador se crean a mano desde el SQL Editor.)
revoke execute on function public.crear_club(text, text) from public, anon, authenticated;
grant execute on function public.unirse_club(text, text, text) to authenticated;

-- ---------- Seguridad por filas (RLS) ----------
alter table public.clubes    enable row level security;
alter table public.miembros  enable row level security;
alter table public.registros enable row level security;

drop policy if exists clubes_ver on public.clubes;
create policy clubes_ver on public.clubes for select using (public.es_miembro(id));
drop policy if exists clubes_editar on public.clubes;
create policy clubes_editar on public.clubes for update using (public.es_entrenador(id)) with check (public.es_entrenador(id));

drop policy if exists miembros_ver on public.miembros;
create policy miembros_ver on public.miembros for select using (user_id = auth.uid() or public.es_miembro(club_id));
drop policy if exists miembros_editar on public.miembros;
create policy miembros_editar on public.miembros for update using (public.es_entrenador(club_id)) with check (public.es_entrenador(club_id));
drop policy if exists miembros_borrar on public.miembros;
create policy miembros_borrar on public.miembros for delete using (public.es_entrenador(club_id));

drop policy if exists registros_ver on public.registros;
create policy registros_ver on public.registros for select using (public.es_miembro(club_id));
drop policy if exists registros_crear on public.registros;
create policy registros_crear on public.registros for insert with check (public.puede_escribir(club_id, coleccion, id, data));
drop policy if exists registros_editar on public.registros;
create policy registros_editar on public.registros for update
  using (public.puede_escribir(club_id, coleccion, id, data))
  with check (public.puede_escribir(club_id, coleccion, id, data));
drop policy if exists registros_borrar on public.registros;
create policy registros_borrar on public.registros for delete using (public.puede_escribir(club_id, coleccion, id, data));
