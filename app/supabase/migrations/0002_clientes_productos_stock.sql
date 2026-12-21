-- =====================================================================
-- 0002 · Clientes (compartidos camal y mercado), productos, stock y reparto
-- Los clientes van aquí y no en la parte 3 porque los precios especiales
-- y los pedidos ya los necesitan.
-- =====================================================================

-- ---------------------------------------------------------------------
-- CLIENTES
-- ---------------------------------------------------------------------
create table public.clientes (
  id           bigint generated always as identity primary key,
  nombre       text not null,
  telefono     text,
  referido_por bigint references public.clientes (id) on delete set null,
  mercado      text,                          -- en qué mercado vende
  frecuente    boolean not null default false,
  color        text,                          -- solo para clientes frecuentes
  activo       boolean not null default true,
  created_at   timestamptz not null default now(),
  check (color is null or frecuente)
);
create index on public.clientes (referido_por);
create index on public.clientes (lower(nombre));

-- Una casera puede yapear desde varios nombres (el suyo, el del hijo...).
create table public.cliente_yapes (
  id          bigint generated always as identity primary key,
  cliente_id  bigint not null references public.clientes (id) on delete cascade,
  nombre_yape text not null,
  created_at  timestamptz not null default now(),
  unique (cliente_id, nombre_yape)
);
create index on public.cliente_yapes (lower(nombre_yape));

-- ---------------------------------------------------------------------
-- PRODUCTOS Y PRECIOS ESPECIALES
-- ---------------------------------------------------------------------
create table public.productos (
  id                bigint generated always as identity primary key,
  nombre            text not null unique,
  piezas_por_menudo integer not null default 1 check (piezas_por_menudo > 0),
  se_parte_en       smallint not null default 1 check (se_parte_en in (1, 2, 3)),
  cobra_por         text not null default 'unidad' check (cobra_por in ('kilo', 'unidad', 'monto')),
  precio_base       numeric(10,2) not null default 0 check (precio_base >= 0),
  muestra_kilos     boolean not null default false,
  orden             integer not null default 0,
  activo            boolean not null default true,
  created_at        timestamptz not null default now()
);

create table public.cliente_precios (
  cliente_id  bigint not null references public.clientes (id) on delete cascade,
  producto_id bigint not null references public.productos (id) on delete cascade,
  precio      numeric(10,2) not null check (precio >= 0),
  updated_at  timestamptz not null default now(),
  primary key (cliente_id, producto_id)
);
create index on public.cliente_precios (producto_id);

-- ---------------------------------------------------------------------
-- STOCK DIARIO (en piezas)
-- ---------------------------------------------------------------------
-- Cuántos menudos de toro y de vaca entran ese día.
create table public.stock_diario (
  fecha      date primary key default current_date,
  toro       integer not null default 0 check (toro >= 0),
  vaca       integer not null default 0 check (vaca >= 0),
  updated_at timestamptz not null default now()
);

-- Ajustes a mano, siempre con motivo (+ suma piezas, - resta piezas).
create table public.stock_ajustes (
  id          bigint generated always as identity primary key,
  fecha       date not null default current_date,
  producto_id bigint not null references public.productos (id),
  tipo        text not null check (tipo in ('toro', 'vaca')),
  piezas      numeric(8,3) not null check (piezas <> 0),
  motivo      text not null check (length(trim(motivo)) > 0),
  creado_por  uuid default auth.uid(),
  created_at  timestamptz not null default now()
);
create index on public.stock_ajustes (fecha desc);
create index on public.stock_ajustes (producto_id);

-- ---------------------------------------------------------------------
-- PEDIDOS DE WHATSAPP Y REPARTO
-- ---------------------------------------------------------------------
create table public.pedidos (
  id         bigint generated always as identity primary key,
  fecha      date not null default current_date,
  cliente_id bigint not null references public.clientes (id),
  mensaje    text,                     -- texto original del WhatsApp
  estado     text not null default 'pendiente' check (estado in ('pendiente', 'listo', 'entregado')),
  creado_por uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index on public.pedidos (cliente_id);
create index on public.pedidos (fecha desc);

create table public.pedido_lineas (
  id            bigint generated always as identity primary key,
  pedido_id     bigint not null references public.pedidos (id) on delete cascade,
  producto_id   bigint not null references public.productos (id),
  tipo          text check (tipo in ('toro', 'vaca')),
  pide_cantidad numeric(8,2) check (pide_cantidad > 0),   -- lo que pidió: piezas...
  pide_kg       numeric(8,2) check (pide_kg > 0),         -- ...o kilos
  le_doy        numeric(8,3) check (le_doy >= 0),         -- piezas que se le dan (admite ½, ⅓)
  check (pide_cantidad is not null or pide_kg is not null)
);
create index on public.pedido_lineas (pedido_id);
create index on public.pedido_lineas (producto_id);

-- Piezas por día y producto: entradas + ajustes − repartido.
create view public.stock_piezas
with (security_invoker = true) as
with entradas as (
  select s.fecha, p.id as producto_id, 'toro'::text as tipo, (s.toro * p.piezas_por_menudo)::numeric as piezas
  from public.stock_diario s cross join public.productos p
  union all
  select s.fecha, p.id, 'vaca', (s.vaca * p.piezas_por_menudo)::numeric
  from public.stock_diario s cross join public.productos p
  union all
  select a.fecha, a.producto_id, a.tipo, a.piezas
  from public.stock_ajustes a
  union all
  select pe.fecha, l.producto_id, l.tipo, -l.le_doy
  from public.pedido_lineas l join public.pedidos pe on pe.id = l.pedido_id
  where l.tipo is not null and l.le_doy is not null
)
select fecha, producto_id, tipo, sum(piezas) as piezas
from entradas
group by fecha, producto_id, tipo;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
select private.politicas('public.clientes',        '{camal,mercado,especial}', '{camal,mercado}');
select private.politicas('public.cliente_yapes',   '{camal,mercado,especial}', '{camal,mercado,especial}');
select private.politicas('public.productos',       '{camal,mercado,especial}', '{camal}');
select private.politicas('public.cliente_precios', '{camal,mercado,especial}', '{camal}');
select private.politicas('public.stock_diario',    '{camal,especial}',         '{camal}');
select private.politicas('public.stock_ajustes',   '{camal,especial}',         '{camal}');
select private.politicas('public.pedidos',         '{camal,especial}',         '{camal}');
select private.politicas('public.pedido_lineas',   '{camal,especial}',         '{camal}');
