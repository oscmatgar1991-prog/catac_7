-- GUARDADO EN LA NUBE POR NOMBRE DE JUGADOR · Guardianes Salvajes (CATAC 7)
-- Pégalo entero en Supabase → SQL Editor → New query → Run. Se puede ejecutar más de una vez.
--
-- El nombre de jugador (normalizado: sin mayúsculas ni tildes) es la clave de la partida. No hay contraseñas.
-- Consecuencia: quien escriba el mismo nombre accederá a esa partida. Medidas de protección incluidas:
--  · la clave pública NO puede leer ni escribir la tabla directamente, solo usar las dos funciones de abajo;
--  · una subida con datos más antiguos que los guardados se rechaza (un equipo desfasado no pisa el progreso nuevo);
--  · cada subida conserva la versión anterior en `datos_prev` (se puede recuperar a mano desde el panel).
-- Si esta tabla ya existía de la versión anterior (con códigos de acceso), se sustituye: aún no contenía partidas.

drop function if exists public.perfil_crear(text, text, jsonb);
drop function if exists public.perfil_entrar(text);
drop function if exists public.perfil_guardar(uuid, text, jsonb);
drop function if exists public.perfil_renombrar(uuid, text, text);
drop function if exists public.perfil_borrar(uuid, text);
drop function if exists public._hash_codigo(text);
drop table if exists public.perfiles;

create table public.perfiles (
  clave text primary key check (char_length(clave) between 2 and 40),
  nombre text not null check (char_length(nombre) between 1 and 24),
  datos jsonb not null default '{}'::jsonb,
  datos_prev jsonb,
  creado timestamptz not null default now(),
  actualizado timestamptz not null default now()
);
alter table public.perfiles enable row level security;       -- sin políticas: acceso directo denegado
revoke all on public.perfiles from anon, authenticated;

create or replace function public.perfil_entrar(p_clave text)
returns table (clave text, nombre text, datos jsonb, actualizado timestamptz)
language sql security definer set search_path = public as $$
  select p.clave, p.nombre, p.datos, p.actualizado from public.perfiles p where p.clave = p_clave
$$;

create or replace function public.perfil_guardar(p_clave text, p_nombre text, p_datos jsonb)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare viejo jsonb; t_viejo bigint; t_nuevo bigint; r timestamptz;
begin
  if p_clave is null or char_length(p_clave) < 2 or char_length(p_clave) > 40 then raise exception 'clave_invalida'; end if;
  if p_nombre is null or char_length(btrim(p_nombre)) < 1 or char_length(p_nombre) > 24 then raise exception 'nombre_invalido'; end if;
  if pg_column_size(p_datos) > 300000 then raise exception 'datos_grandes'; end if;
  select datos into viejo from public.perfiles where clave = p_clave for update;
  if found then
    t_viejo := coalesce((viejo->>'t')::bigint, 0); t_nuevo := coalesce((p_datos->>'t')::bigint, 0);
    if t_nuevo < t_viejo then raise exception 'datos_antiguos'; end if;       -- no pisar una partida más reciente
    update public.perfiles set datos_prev = viejo, datos = coalesce(p_datos, '{}'::jsonb), actualizado = now()
     where clave = p_clave returning actualizado into r;
  else
    insert into public.perfiles (clave, nombre, datos) values (p_clave, btrim(p_nombre), coalesce(p_datos, '{}'::jsonb)) returning actualizado into r;
  end if;
  return r;
end $$;

grant execute on function public.perfil_entrar(text), public.perfil_guardar(text, text, jsonb) to anon, authenticated;
