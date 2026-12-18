-- ============================================================
-- REMO · Actualización de la base (seguridad y sincronización)
-- Pegalo entero en Supabase → SQL Editor → Run. Se puede correr
-- más de una vez. No borra datos de entrenamientos ni de usuarios.
--
-- Qué hace:
--   1. Borra la clave de Gemini de la tabla clubes (la podía leer
--      cualquier miembro). Ahora va como secreto de la función
--      "gemini" (ver README → Foto + IA).
--   2. Nadie puede crear clubes desde la app.
--   3. Cierra las tablas viejas que no tienen seguridad por filas:
--      con la clave pública de config.js (que está en GitHub)
--      cualquiera podía leerlas y modificarlas. Los datos quedan,
--      solo se dejan de ver desde afuera.
--   4. La hora de cada cambio la pone el servidor (no el celular,
--      que puede tener la hora mal): así la app baja solo lo que
--      cambió sin perderse nada.
--   5. Muestra cómo quedó todo.
-- ============================================================

-- 1) Clave de Gemini fuera de la base
alter table public.clubes drop column if exists gemini_key;

-- 2) Crear clubes, solo desde el SQL Editor
revoke execute on function public.crear_club(text, text) from public, anon, authenticated;

-- 3) Activar la seguridad por filas en TODAS las tablas públicas que no la tienen
do $$
declare t record;
begin
  for t in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
  loop
    execute format('alter table public.%I enable row level security', t.relname);
    raise notice 'Cerrada: %', t.relname;
  end loop;
end $$;

-- 4) Hora del servidor en cada cambio + índice para pedir "lo que cambió desde…"
create or replace function public.registros_hora() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists registros_hora on public.registros;
create trigger registros_hora before insert or update on public.registros for each row execute function public.registros_hora();
create index if not exists registros_club_updated_idx on public.registros(club_id, updated_at);

-- 5) Cómo quedó
select 'Tabla ' || c.relname as que,
  case when not c.relrowsecurity then 'ABIERTA (cualquiera la lee)'
       when c.relname in ('clubes', 'miembros', 'registros') then 'protegida, la usa la app'
       when exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname) then 'protegida, con reglas propias (revisar si se usa)'
       else 'cerrada (tabla vieja, nadie la ve desde la app)' end as estado
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
union all
select 'Crear clubes desde la app',
  case when has_function_privilege('authenticated', 'public.crear_club(text, text)', 'execute')
         or has_function_privilege('anon', 'public.crear_club(text, text)', 'execute')
       then 'PERMITIDO (revisar)' else 'bloqueado' end
union all
select 'Hora del servidor en cada cambio',
  case when exists (select 1 from pg_trigger where tgname = 'registros_hora') then 'activa' else 'FALTA (revisar)' end
union all
select 'Clave de Gemini en la tabla clubes',
  case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'clubes' and column_name = 'gemini_key')
       then 'SIGUE AHÍ (revisar)' else 'borrada' end
order by 1;
