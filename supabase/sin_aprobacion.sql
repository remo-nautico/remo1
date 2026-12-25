-- ============================================================
-- REMO · Los deportistas entran sin que los apruebe un entrenador
-- Pegalo entero en Supabase → SQL Editor → Run. Se puede correr
-- más de una vez. No borra nada.
--
-- Qué hace:
--   1. Quien se registra como deportista entra directo al club.
--      Quien se registra como entrenador sigue quedando pendiente
--      (lo aprueba otro entrenador en Solicitudes).
--   2. Aprueba como deportistas a los que ya estaban esperando.
-- ============================================================

-- 1) Registro: deportistas directo, entrenadores pendientes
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
  insert into public.miembros (user_id, club_id, rol, rol_pedido, nombre, email)
    values (auth.uid(), v_club, case when p_rol = 'entrenador' then 'pendiente' else 'deportista' end,
            case when p_rol = 'entrenador' then 'entrenador' else 'deportista' end, trim(p_nombre), auth.jwt()->>'email');
  return v_club;
end $$;
grant execute on function public.unirse_club(text, text, text) to authenticated;

-- 2) Los deportistas que estaban esperando, adentro
update public.miembros set rol = 'deportista'
where rol = 'pendiente' and coalesce(rol_pedido, 'deportista') <> 'entrenador';

-- Cómo quedó
select rol, count(*) from public.miembros group by rol order by rol;
