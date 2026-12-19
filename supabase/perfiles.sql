-- PERFILES Y GUARDADO EN LA NUBE · Guardianes Salvajes (CATAC 7)
-- Pégalo entero en Supabase → SQL Editor → New query → Run. Se puede ejecutar más de una vez sin problema.
--
-- Seguridad: la tabla NO se puede leer ni escribir directamente con la clave pública. Solo se accede mediante las
-- funciones de abajo, y cada una exige el CÓDIGO DE ACCESO secreto del perfil (se guarda cifrado con SHA-256, nunca en claro).
-- Quien no conozca el código de un perfil no puede ver, cambiar ni borrar su partida. El id (UUID) es único por perfil,
-- así que dos jugadores con el mismo nombre nunca se mezclan.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.perfiles (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (char_length(nombre) between 1 and 24),
  codigo_hash text not null unique,
  datos jsonb not null default '{}'::jsonb,
  creado timestamptz not null default now(),
  actualizado timestamptz not null default now()
);

alter table public.perfiles enable row level security;       -- sin políticas: acceso directo denegado
revoke all on public.perfiles from anon, authenticated;

-- hash del código de acceso
create or replace function public._hash_codigo(p_codigo text) returns text
language sql immutable set search_path = public, extensions as $$
  select encode(extensions.digest(p_codigo, 'sha256'), 'hex')
$$;

create or replace function public.perfil_crear(p_nombre text, p_codigo text, p_datos jsonb)
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare nuevo uuid;
begin
  if p_codigo is null or char_length(p_codigo) < 16 then raise exception 'codigo_corto'; end if;
  if p_nombre is null or char_length(btrim(p_nombre)) < 1 or char_length(p_nombre) > 24 then raise exception 'nombre_invalido'; end if;
  if pg_column_size(p_datos) > 300000 then raise exception 'datos_grandes'; end if;
  insert into public.perfiles (nombre, codigo_hash, datos) values (btrim(p_nombre), public._hash_codigo(p_codigo), coalesce(p_datos, '{}'::jsonb))
  returning id into nuevo;
  return nuevo;
end $$;

create or replace function public.perfil_entrar(p_codigo text)
returns table (id uuid, nombre text, datos jsonb, actualizado timestamptz)
language sql security definer set search_path = public, extensions as $$
  select p.id, p.nombre, p.datos, p.actualizado from public.perfiles p where p.codigo_hash = public._hash_codigo(p_codigo)
$$;

create or replace function public.perfil_guardar(p_id uuid, p_codigo text, p_datos jsonb)
returns timestamptz language plpgsql security definer set search_path = public, extensions as $$
declare t timestamptz;
begin
  if pg_column_size(p_datos) > 300000 then raise exception 'datos_grandes'; end if;
  update public.perfiles set datos = p_datos, actualizado = now()
   where id = p_id and codigo_hash = public._hash_codigo(p_codigo) returning actualizado into t;
  if t is null then raise exception 'no_autorizado'; end if;
  return t;
end $$;

create or replace function public.perfil_renombrar(p_id uuid, p_codigo text, p_nombre text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if p_nombre is null or char_length(btrim(p_nombre)) < 1 or char_length(p_nombre) > 24 then raise exception 'nombre_invalido'; end if;
  update public.perfiles set nombre = btrim(p_nombre), actualizado = now() where id = p_id and codigo_hash = public._hash_codigo(p_codigo);
  if not found then raise exception 'no_autorizado'; end if;
end $$;

create or replace function public.perfil_borrar(p_id uuid, p_codigo text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  delete from public.perfiles where id = p_id and codigo_hash = public._hash_codigo(p_codigo);
  if not found then raise exception 'no_autorizado'; end if;
end $$;

revoke all on function public._hash_codigo(text) from public, anon, authenticated;
grant execute on function public.perfil_crear(text, text, jsonb), public.perfil_entrar(text), public.perfil_guardar(uuid, text, jsonb),
  public.perfil_renombrar(uuid, text, text), public.perfil_borrar(uuid, text) to anon, authenticated;
