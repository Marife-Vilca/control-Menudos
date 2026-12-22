-- =====================================================================
-- 0014 · Yapes que llegan solos desde el celular de Especial
-- La app Android "Yapes Virgen de Chapi" lee solo las notificaciones
-- de Yape y las guarda aquí. La base de datos busca sola de qué
-- cliente es (por sus nombres de Yape: pueden ser uno o dos) y la une
-- con el Yape por confirmar de esa venta. Especial solo confirma.
-- =====================================================================

-- Texto sin tildes, en minúsculas y con un solo espacio, para comparar nombres.
create or replace function private.normalizar(t text)
returns text
language sql
immutable
set search_path = ''
as $$
  select btrim(regexp_replace(
           regexp_replace(
             translate(lower(coalesce(t, '')), 'áàäâéèëêíìïîóòöôúùüûñç', 'aaaaeeeeiiiioooouuuunc'),
             '[^a-z0-9 ]', ' ', 'g'),
           '\s+', ' ', 'g'));
$$;

create table public.yape_notificaciones (
  id             bigint generated always as identity primary key,
  clave          text not null unique,          -- evita contar dos veces la misma notificación
  nombre_yape    text not null,
  monto          numeric(10,2) not null check (monto > 0),
  texto_original text not null,
  recibido_en    timestamptz not null,
  cliente_id     bigint references public.clientes (id) on delete set null,
  yape_id        bigint references public.yapes (id) on delete set null,
  estado         text not null default 'nueva' check (estado in ('nueva', 'unida', 'ignorada')),
  creado_por     uuid default auth.uid(),
  created_at     timestamptz not null default now()
);
create index on public.yape_notificaciones (recibido_en desc);
create index on public.yape_notificaciones (cliente_id);
create index on public.yape_notificaciones (yape_id);
create index on public.yape_notificaciones (estado);

alter table public.yape_notificaciones enable row level security;
grant select, insert, update on public.yape_notificaciones to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Leer: Especial y Admin. Guardar y cambiar: solo Especial (su celular).
create policy leer on public.yape_notificaciones for select to authenticated
  using ((select private.es('especial')));
create policy crear on public.yape_notificaciones for insert to authenticated
  with check ((select private.mi_rol()) = 'especial');
create policy editar on public.yape_notificaciones for update to authenticated
  using ((select private.mi_rol()) = 'especial') with check ((select private.mi_rol()) = 'especial');

create trigger auditar after insert or update or delete on public.yape_notificaciones
  for each row execute function private.registrar_movimiento();

-- ¿De qué cliente es este nombre de Yape? Solo responde si hay uno solo.
-- Yape a veces corta los nombres ("Rosa Vilca M*"), por eso también
-- vale que uno empiece con el otro.
create or replace function private.cliente_por_nombre(p_nombre text)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  with n as (select private.normalizar(p_nombre) as v),
  candidatos as (
    select y.cliente_id, private.normalizar(y.nombre_yape) as v
    from public.cliente_yapes y join public.clientes c on c.id = y.cliente_id and c.activo
    union
    select c.id, private.normalizar(c.nombre) from public.clientes c where c.activo
  ),
  hallados as (
    select distinct k.cliente_id
    from candidatos k, n
    where length(n.v) >= 3 and length(k.v) >= 3
      and (k.v = n.v or (length(n.v) >= 6 and k.v like n.v || '%') or (length(k.v) >= 6 and n.v like k.v || '%'))
  )
  select case when (select count(*) from hallados) = 1 then (select cliente_id from hallados) end;
$$;

-- Busca el Yape por confirmar que corresponde a esta notificación:
-- mismo cliente, mismo monto, de ese día o de los dos días anteriores.
create or replace function private.yape_para(p_cliente bigint, p_monto numeric, p_cuando timestamptz)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select y.id
  from public.yapes y
  where not y.confirmado
    and y.cliente_id = p_cliente
    and y.monto = p_monto
    and y.fecha between (p_cuando at time zone 'America/Lima')::date - 2 and (p_cuando at time zone 'America/Lima')::date
    and not exists (select 1 from public.yape_notificaciones n where n.yape_id = y.id)
  order by abs(extract(epoch from ((y.fecha + coalesce(y.hora, '12:00')) - (p_cuando at time zone 'America/Lima'))))
  limit 1;
$$;

-- Al llegar una notificación: cliente y Yape por confirmar, si se encuentran.
create or replace function private.unir_notificacion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.cliente_id is null then
    new.cliente_id := private.cliente_por_nombre(new.nombre_yape);
  end if;
  if new.cliente_id is not null and new.yape_id is null and new.estado <> 'ignorada' then
    new.yape_id := private.yape_para(new.cliente_id, new.monto, new.recibido_en);
  end if;
  if new.yape_id is not null and new.estado = 'nueva' then
    new.estado := 'unida';
  end if;
  return new;
end;
$$;

create trigger unir before insert or update of cliente_id on public.yape_notificaciones
  for each row execute function private.unir_notificacion();

-- Si la venta se anota después de que llegó el Yape, se une al crearse el Yape por confirmar.
create or replace function private.unir_yape_nuevo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  nid bigint;
begin
  if new.confirmado or new.cliente_id is null then
    return new;
  end if;
  select n.id into nid
  from public.yape_notificaciones n
  where n.estado = 'nueva' and n.yape_id is null
    and n.cliente_id = new.cliente_id and n.monto = new.monto
    and (n.recibido_en at time zone 'America/Lima')::date between new.fecha - 1 and new.fecha + 2
  order by n.recibido_en
  limit 1;
  if nid is not null then
    update public.yape_notificaciones set yape_id = new.id, estado = 'unida' where id = nid;
  end if;
  return new;
end;
$$;

create trigger unir_notificacion after insert on public.yapes
  for each row execute function private.unir_yape_nuevo();

-- Especial dice de quién es una notificación que no se reconoció.
-- La app aprende ese nombre para la próxima vez.
create or replace function public.asignar_notificacion(p_id bigint, p_cliente bigint)
returns bigint             -- el Yape por confirmar con el que se unió (o null)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  n record;
begin
  if (select private.mi_rol()) is distinct from 'especial' then
    raise exception 'Solo Especial puede hacer esto.';
  end if;
  select * into n from public.yape_notificaciones where id = p_id;
  if n.id is null then
    raise exception 'No encontré esa notificación.';
  end if;

  insert into public.cliente_yapes (cliente_id, nombre_yape)
  values (p_cliente, btrim(regexp_replace(n.nombre_yape, '[*.…]+$', '')))
  on conflict (cliente_id, nombre_yape) do nothing;

  update public.yape_notificaciones set cliente_id = p_cliente where id = p_id;
  return (select yape_id from public.yape_notificaciones where id = p_id);
end;
$$;

revoke execute on function public.asignar_notificacion(bigint, bigint) from public, anon;
grant execute on function public.asignar_notificacion(bigint, bigint) to authenticated;
