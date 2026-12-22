-- =====================================================================
-- 0001 · Perfiles, roles y CAMAL
-- Virgen de Chapi · Control de menudos
-- Dinero: numeric(10,2). Pesos: numeric(8,2) en kg.
-- =====================================================================

-- Esquema privado (no expuesto por la API) para funciones de seguridad.
create schema if not exists private;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------------
-- PERFILES: una fila por usuaria de Supabase Auth
-- ---------------------------------------------------------------------
create table public.perfiles (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  nombre     text not null,
  rol        text not null check (rol in ('camal', 'mercado', 'especial', 'admin')),
  activo     boolean not null default true,
  created_at timestamptz not null default now()
);

-- Rol de la usuaria conectada (null si no tiene perfil activo).
create or replace function private.mi_rol()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.rol
  from public.perfiles p
  where p.user_id = (select auth.uid()) and p.activo
$$;

-- ¿La usuaria conectada tiene alguno de estos roles? El admin siempre sí.
create or replace function private.es(variadic roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.perfiles p
    where p.user_id = (select auth.uid())
      and p.activo
      and (p.rol = 'admin' or p.rol = any (roles))
  )
$$;

grant execute on function private.mi_rol() to authenticated;
grant execute on function private.es(text[]) to authenticated;

-- Crea las políticas RLS estándar de una tabla:
--   lectura   → roles que pueden ver (select)
--   escritura → roles que pueden crear, editar y borrar
-- El admin entra siempre (lo maneja private.es).
create or replace function private.politicas(tabla regclass, lectura text[], escritura text[])
returns void
language plpgsql
set search_path = ''
as $$
begin
  execute format('alter table %s enable row level security', tabla);
  execute format(
    'create policy leer on %s for select to authenticated using ((select private.es(variadic %L::text[])))',
    tabla, lectura);
  execute format(
    'create policy crear on %s for insert to authenticated with check ((select private.es(variadic %L::text[])))',
    tabla, escritura);
  execute format(
    'create policy editar on %s for update to authenticated using ((select private.es(variadic %L::text[]))) with check ((select private.es(variadic %L::text[])))',
    tabla, escritura, escritura);
  execute format(
    'create policy borrar on %s for delete to authenticated using ((select private.es(variadic %L::text[])))',
    tabla, escritura);
end;
$$;

-- Trigger genérico: solo Especial puede cambiar una columna.
--   TG_ARGV[0] columna protegida
--   TG_ARGV[1] valor neutro al crear (texto; 'null' = vacío)
--   TG_ARGV[2] columna donde guardar quién lo cambió (opcional)
--   TG_ARGV[3] columna donde guardar cuándo (opcional)
-- Desde el SQL Editor (sin usuaria conectada) se permite todo.
create or replace function private.solo_especial()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  col      text := tg_argv[0];
  neutro   text := nullif(tg_argv[1], 'null');
  nuevo    text := to_jsonb(new) ->> col;
  anterior text;
  cambio   boolean;
begin
  if tg_op = 'INSERT' then
    cambio := nuevo is distinct from neutro;
  else
    anterior := to_jsonb(old) ->> col;
    cambio := nuevo is distinct from anterior;
  end if;

  if not cambio then
    return new;
  end if;

  if (select auth.uid()) is not null and private.mi_rol() is distinct from 'especial' then
    raise exception 'Solo Especial puede cambiar "%" en %', col, tg_table_name
      using errcode = '42501';
  end if;

  if tg_nargs >= 4 then
    new := jsonb_populate_record(
      new,
      jsonb_build_object(tg_argv[2], (select auth.uid()), tg_argv[3], now())
    );
  end if;
  return new;
end;
$$;

alter table public.perfiles enable row level security;

-- Cada una ve su propio perfil; el admin ve y administra todos.
create policy leer on public.perfiles for select to authenticated
  using (user_id = (select auth.uid()) or (select private.es('admin')));
create policy crear on public.perfiles for insert to authenticated
  with check ((select private.es('admin')));
create policy editar on public.perfiles for update to authenticated
  using ((select private.es('admin'))) with check ((select private.es('admin')));
create policy borrar on public.perfiles for delete to authenticated
  using ((select private.es('admin')));

-- ---------------------------------------------------------------------
-- PROVEEDORES DEL CAMAL (con historial de precios)
-- ---------------------------------------------------------------------
create table public.proveedores (
  id              bigint generated always as identity primary key,
  nombre          text not null unique,
  color           text,
  precio_kg       numeric(10,2) not null default 0 check (precio_kg >= 0),
  agua_por_menudo numeric(10,2) not null default 0 check (agua_por_menudo >= 0),
  tiene_lavador   boolean not null default false,
  tarifa_lavador  numeric(10,2) not null default 0 check (tarifa_lavador >= 0),
  activo          boolean not null default true,
  created_at      timestamptz not null default now()
);

-- Cada cambio de precio queda guardado con su fecha.
create table public.proveedor_precios (
  id              bigint generated always as identity primary key,
  proveedor_id    bigint not null references public.proveedores (id) on delete cascade,
  precio_kg       numeric(10,2) not null,
  agua_por_menudo numeric(10,2) not null,
  tiene_lavador   boolean not null,
  tarifa_lavador  numeric(10,2) not null,
  vigente_desde   timestamptz not null default now(),
  cambiado_por    uuid default auth.uid()
);
create index on public.proveedor_precios (proveedor_id, vigente_desde desc);

create or replace function private.historial_precio_proveedor()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT'
     or new.precio_kg is distinct from old.precio_kg
     or new.agua_por_menudo is distinct from old.agua_por_menudo
     or new.tiene_lavador is distinct from old.tiene_lavador
     or new.tarifa_lavador is distinct from old.tarifa_lavador then
    insert into public.proveedor_precios (proveedor_id, precio_kg, agua_por_menudo, tiene_lavador, tarifa_lavador)
    values (new.id, new.precio_kg, new.agua_por_menudo, new.tiene_lavador, new.tarifa_lavador);
  end if;
  return new;
end;
$$;

create trigger historial_precio
  after insert or update on public.proveedores
  for each row execute function private.historial_precio_proveedor();

-- ---------------------------------------------------------------------
-- TRABAJADORES Y TARIFAS FIJAS
-- ---------------------------------------------------------------------
create table public.trabajadores (
  id            bigint generated always as identity primary key,
  nombre        text not null unique,
  tarifa_camal  numeric(10,2) not null default 0 check (tarifa_camal >= 0),
  tarifa_chacra numeric(10,2) not null default 0 check (tarifa_chacra >= 0),
  activo        boolean not null default true,
  created_at    timestamptz not null default now()
);

create table public.tarifas (
  clave      text primary key check (clave in ('mototaxi_por_menudo', 'flete_por_viaje', 'descarne_por_cabeza')),
  monto      numeric(10,2) not null default 0 check (monto >= 0),
  updated_at timestamptz not null default now()
);
insert into public.tarifas (clave) values ('mototaxi_por_menudo'), ('flete_por_viaje'), ('descarne_por_cabeza');

-- ---------------------------------------------------------------------
-- DÍAS DE CAMAL Y MENUDOS
-- ---------------------------------------------------------------------
create table public.dias_camal (
  id              bigint generated always as identity primary key,
  fecha           date not null default current_date,
  proveedor_id    bigint not null references public.proveedores (id),
  especial        boolean not null default false,
  -- Precios congelados del día: si el proveedor cambia de precio, este día no cambia.
  precio_kg       numeric(10,2),
  agua_por_menudo numeric(10,2),
  tiene_lavador   boolean,
  tarifa_lavador  numeric(10,2),
  notas           text,
  creado_por      uuid default auth.uid(),
  created_at      timestamptz not null default now(),
  unique (fecha, proveedor_id, especial)
);
create index on public.dias_camal (proveedor_id);
create index on public.dias_camal (fecha desc);

create or replace function private.congelar_precio_dia()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.proveedores;
begin
  select * into p from public.proveedores where id = new.proveedor_id;
  new.precio_kg       := coalesce(new.precio_kg, p.precio_kg);
  new.agua_por_menudo := coalesce(new.agua_por_menudo, p.agua_por_menudo);
  new.tiene_lavador   := coalesce(new.tiene_lavador, p.tiene_lavador);
  new.tarifa_lavador  := coalesce(new.tarifa_lavador, p.tarifa_lavador);
  return new;
end;
$$;

create trigger congelar_precio
  before insert on public.dias_camal
  for each row execute function private.congelar_precio_dia();

create table public.menudos (
  id         bigint generated always as identity primary key,
  dia_id     bigint not null references public.dias_camal (id) on delete cascade,
  numero     integer not null check (numero > 0),
  tipo       text check (tipo in ('toro', 'vaca')),
  -- El peso llega después: queda vacío hasta tenerlo. Nunca se estima.
  peso_kg    numeric(8,2) check (peso_kg > 0),
  created_at timestamptz not null default now(),
  unique (dia_id, numero)
);

-- ---------------------------------------------------------------------
-- JORNADAS (lavado) Y GASTOS DEL CAMAL
-- ---------------------------------------------------------------------
create table public.jornadas (
  id             bigint generated always as identity primary key,
  dia_id         bigint not null references public.dias_camal (id) on delete cascade,
  trabajador_id  bigint not null references public.trabajadores (id),
  tipo           text not null check (tipo in ('camal', 'chacra')),
  menudos        integer not null default 0 check (menudos >= 0),
  tarifa         numeric(10,2) not null check (tarifa >= 0), -- congelada al registrar
  monto          numeric(10,2) generated always as (menudos * tarifa) stored,
  created_at     timestamptz not null default now()
);
create index on public.jornadas (dia_id);
create index on public.jornadas (trabajador_id);

create table public.gastos_camal (
  id          bigint generated always as identity primary key,
  fecha       date not null default current_date,
  dia_id      bigint references public.dias_camal (id) on delete cascade,
  tipo        text not null check (tipo in ('movilidad', 'flete', 'descarne', 'otro')),
  cantidad    numeric(10,2) not null default 1 check (cantidad >= 0), -- menudos, viajes o cabezas
  tarifa      numeric(10,2) not null default 0 check (tarifa >= 0),
  monto       numeric(10,2) not null check (monto >= 0),
  descripcion text,
  creado_por  uuid default auth.uid(),
  created_at  timestamptz not null default now()
);
create index on public.gastos_camal (dia_id);
create index on public.gastos_camal (fecha desc);

-- ---------------------------------------------------------------------
-- ÓRDENES DE PAGO (las arma Camal, solo Especial las marca pagadas)
-- ---------------------------------------------------------------------
create table public.ordenes_pago (
  id                  bigint generated always as identity primary key,
  fecha               date not null default current_date,
  dia_id              bigint references public.dias_camal (id) on delete set null,
  destinatario_tipo   text not null check (destinatario_tipo in ('proveedor', 'trabajador', 'descarne', 'movilidad')),
  proveedor_id        bigint references public.proveedores (id),
  trabajador_id       bigint references public.trabajadores (id),
  destinatario_nombre text,
  monto               numeric(10,2) not null check (monto >= 0),
  anterior            numeric(10,2) not null default 0, -- saldo que venía de antes
  total               numeric(10,2) generated always as (monto + anterior) stored,
  estado              text not null default 'por_ordenar' check (estado in ('por_ordenar', 'enviada', 'pagada')),
  metodo              text check (metodo in ('yape', 'efectivo', 'transferencia')),
  constancia_url      text,
  pagado_por          uuid references auth.users (id),
  pagado_en           timestamptz,
  creado_por          uuid default auth.uid(),
  created_at          timestamptz not null default now(),
  check (destinatario_tipo <> 'proveedor' or proveedor_id is not null),
  check (destinatario_tipo <> 'trabajador' or trabajador_id is not null)
);
create index on public.ordenes_pago (dia_id);
create index on public.ordenes_pago (proveedor_id);
create index on public.ordenes_pago (trabajador_id);
create index on public.ordenes_pago (fecha desc);
create index on public.ordenes_pago (estado) where estado <> 'pagada';

create or replace function private.orden_pago_estado()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  antes text := case when tg_op = 'UPDATE' then old.estado end;
begin
  if (new.estado = 'pagada') <> coalesce(antes = 'pagada', false) then
    if (select auth.uid()) is not null and private.mi_rol() is distinct from 'especial' then
      raise exception 'Solo Especial puede marcar o desmarcar una orden como pagada'
        using errcode = '42501';
    end if;
    if new.estado = 'pagada' then
      new.pagado_por := (select auth.uid());
      new.pagado_en  := now();
    else
      new.pagado_por := null;
      new.pagado_en  := null;
    end if;
  end if;
  return new;
end;
$$;

create trigger estado_pagada
  before insert or update on public.ordenes_pago
  for each row execute function private.orden_pago_estado();

-- ---------------------------------------------------------------------
-- RLS del camal
-- ---------------------------------------------------------------------
select private.politicas('public.proveedores',       '{camal,especial}', '{camal}');
select private.politicas('public.proveedor_precios', '{camal,especial}', '{}');
select private.politicas('public.trabajadores',      '{camal,especial}', '{camal}');
select private.politicas('public.tarifas',           '{camal,especial}', '{camal}');
select private.politicas('public.dias_camal',        '{camal,especial}', '{camal}');
select private.politicas('public.menudos',           '{camal,especial}', '{camal}');
select private.politicas('public.jornadas',          '{camal,especial}', '{camal}');
select private.politicas('public.gastos_camal',      '{camal,especial}', '{camal}');
select private.politicas('public.ordenes_pago',      '{camal,especial}', '{camal}');

-- Especial además puede actualizar órdenes (para marcarlas pagadas y subir la constancia).
create policy especial_paga on public.ordenes_pago for update to authenticated
  using ((select private.es('especial'))) with check ((select private.es('especial')));
