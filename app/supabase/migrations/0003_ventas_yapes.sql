-- =====================================================================
-- 0003 · Ventas, descuentos, Yapes y pagos de clientes
-- La deuda es por día: lo que no se paga en la venta queda como deuda.
-- Redondear solo lo decide Especial.
-- =====================================================================

create table public.ventas (
  id             bigint generated always as identity primary key,
  origen         text not null check (origen in ('camal', 'mercado')),
  tipo           text not null check (tipo in ('mayor', 'menor')),
  cliente_id     bigint references public.clientes (id),
  fecha          date not null default current_date,
  pasaje         numeric(10,2) not null default 0 check (pasaje >= 0),
  total          numeric(10,2) not null default 0 check (total >= 0),  -- líneas + pasaje − descuentos
  pagado         numeric(10,2) not null default 0 check (pagado >= 0), -- pagado en el momento
  metodo         text not null default 'no_pago' check (metodo in ('yape', 'efectivo', 'no_pago')),
  check_especial boolean not null default false, -- venta del camal que va directo al Yape de Especial
  redondeado     boolean not null default false, -- Especial perdonó el resto
  redondeado_por uuid references auth.users (id),
  redondeado_en  timestamptz,
  creado_por     uuid default auth.uid(),
  created_at     timestamptz not null default now(),
  check (tipo = 'menor' or cliente_id is not null)
);
create index on public.ventas (cliente_id);
create index on public.ventas (fecha desc);
create index on public.ventas (origen, fecha desc);

create trigger solo_especial_redondea
  before insert or update on public.ventas
  for each row execute function private.solo_especial('redondeado', 'false', 'redondeado_por', 'redondeado_en');

create table public.venta_lineas (
  id          bigint generated always as identity primary key,
  venta_id    bigint not null references public.ventas (id) on delete cascade,
  producto_id bigint references public.productos (id),
  descripcion text,
  kilos       numeric(8,3) check (kilos > 0),       -- opcional
  precio_kg   numeric(10,2) check (precio_kg >= 0), -- si se cobra kilo × precio
  monto       numeric(10,2) not null check (monto >= 0), -- monto libre en soles o kilo × precio
  check (producto_id is not null or descripcion is not null)
);
create index on public.venta_lineas (venta_id);
create index on public.venta_lineas (producto_id);

create table public.venta_descuentos (
  id       bigint generated always as identity primary key,
  venta_id bigint not null references public.ventas (id) on delete cascade,
  texto    text not null,
  monto    numeric(10,2) not null check (monto > 0)
);
create index on public.venta_descuentos (venta_id);

-- ---------------------------------------------------------------------
-- YAPES recibidos (los confirma Especial)
-- ---------------------------------------------------------------------
create table public.yapes (
  id             bigint generated always as identity primary key,
  fecha          date not null default current_date,
  hora           time,
  nombre_yape    text not null,
  monto          numeric(10,2) not null check (monto > 0),
  cliente_id     bigint references public.clientes (id),
  venta_id       bigint references public.ventas (id) on delete set null,
  confirmado     boolean not null default false,
  confirmado_por uuid references auth.users (id),
  confirmado_en  timestamptz,
  resultado      text check (resultado in ('queda_debiendo', 'redondeado')),
  creado_por     uuid default auth.uid(),
  created_at     timestamptz not null default now()
);
create index on public.yapes (cliente_id);
create index on public.yapes (venta_id);
create index on public.yapes (fecha desc);
create index on public.yapes (fecha) where not confirmado;

create trigger solo_especial_confirma
  before insert or update on public.yapes
  for each row execute function private.solo_especial('confirmado', 'false', 'confirmado_por', 'confirmado_en');

-- ---------------------------------------------------------------------
-- PAGOS DE CLIENTES (abonos posteriores a la venta)
-- ---------------------------------------------------------------------
create table public.pagos_clientes (
  id         bigint generated always as identity primary key,
  cliente_id bigint not null references public.clientes (id),
  venta_id   bigint references public.ventas (id) on delete set null,
  yape_id    bigint references public.yapes (id) on delete set null,
  fecha      date not null default current_date,
  monto      numeric(10,2) not null check (monto > 0),
  metodo     text not null check (metodo in ('yape', 'efectivo', 'transferencia')),
  creado_por uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index on public.pagos_clientes (cliente_id);
create index on public.pagos_clientes (venta_id);
create index on public.pagos_clientes (yape_id);
create index on public.pagos_clientes (fecha desc);

-- Saldo de cada venta: total − pagado − abonos (0 si Especial redondeó).
create view public.venta_saldos
with (security_invoker = true) as
select
  v.id as venta_id, v.origen, v.tipo, v.cliente_id, v.fecha, v.total,
  v.pagado + coalesce(sum(pc.monto), 0) as pagado_total,
  case when v.redondeado then 0
       else greatest(v.total - v.pagado - coalesce(sum(pc.monto), 0), 0)
  end as debe
from public.ventas v
left join public.pagos_clientes pc on pc.venta_id = v.id
group by v.id;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
-- Ventas: camal ve y registra las suyas, mercado las suyas, Especial todas.
alter table public.ventas enable row level security;
create policy leer on public.ventas for select to authenticated
  using ((select private.es('especial')) or (select private.es(origen)));
create policy crear on public.ventas for insert to authenticated
  with check ((select private.es(origen)));
create policy editar on public.ventas for update to authenticated
  using ((select private.es('especial')) or (select private.es(origen)))
  with check ((select private.es('especial')) or (select private.es(origen)));
create policy borrar on public.ventas for delete to authenticated
  using ((select private.es(origen)));

-- Líneas y descuentos: se puede lo mismo que con su venta.
alter table public.venta_lineas enable row level security;
create policy leer on public.venta_lineas for select to authenticated
  using (exists (select 1 from public.ventas v where v.id = venta_id));
create policy escribir on public.venta_lineas for all to authenticated
  using (exists (select 1 from public.ventas v where v.id = venta_id and (select private.es(v.origen))))
  with check (exists (select 1 from public.ventas v where v.id = venta_id and (select private.es(v.origen))));

alter table public.venta_descuentos enable row level security;
create policy leer on public.venta_descuentos for select to authenticated
  using (exists (select 1 from public.ventas v where v.id = venta_id));
create policy escribir on public.venta_descuentos for all to authenticated
  using (exists (select 1 from public.ventas v where v.id = venta_id and (select private.es(v.origen))))
  with check (exists (select 1 from public.ventas v where v.id = venta_id and (select private.es(v.origen))));

select private.politicas('public.yapes',          '{camal,mercado,especial}', '{especial}');
select private.politicas('public.pagos_clientes', '{camal,mercado,especial}', '{camal,mercado,especial}');
