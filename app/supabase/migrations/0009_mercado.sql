-- 0009 · Ajustes para las pantallas de Mercado.
-- Mercado también edita productos y precios especiales; clientes con forma de pago
-- y pasaje; método de pago en compras; atajos (montos rápidos y gastos de siempre);
-- costo del camal para calcular la ganancia sin abrir las tablas del camal.

-- Productos y precios especiales: los editan Camal y Mercado.
drop policy crear  on public.productos;
drop policy editar on public.productos;
drop policy borrar on public.productos;
create policy crear  on public.productos for insert to authenticated with check ((select private.es('camal', 'mercado')));
create policy editar on public.productos for update to authenticated
  using ((select private.es('camal', 'mercado'))) with check ((select private.es('camal', 'mercado')));
create policy borrar on public.productos for delete to authenticated using ((select private.es('camal', 'mercado')));

drop policy crear  on public.cliente_precios;
drop policy editar on public.cliente_precios;
drop policy borrar on public.cliente_precios;
create policy crear  on public.cliente_precios for insert to authenticated with check ((select private.es('camal', 'mercado')));
create policy editar on public.cliente_precios for update to authenticated
  using ((select private.es('camal', 'mercado'))) with check ((select private.es('camal', 'mercado')));
create policy borrar on public.cliente_precios for delete to authenticated using ((select private.es('camal', 'mercado')));

-- Clientes: cómo paga (ticket por venta o cuenta semanal) y su pasaje de siempre.
alter table public.clientes
  add column paga   text not null default 'dia' check (paga in ('dia', 'semana')),
  add column pasaje numeric(10,2) not null default 0 check (pasaje >= 0);

-- Compras: cómo se pagó en el momento.
alter table public.compras_mercado
  add column metodo text not null default 'no_pago' check (metodo in ('yape', 'efectivo', 'no_pago'));

-- Atajos: montos rápidos de venta por menor y gastos de siempre.
create table public.atajos (
  id         bigint generated always as identity primary key,
  tipo       text not null check (tipo in ('menor', 'negocio', 'casa')),
  nombre     text,
  monto      numeric(10,2) not null check (monto > 0),
  orden      integer not null default 0,
  created_at timestamptz not null default now()
);
create index on public.atajos (tipo, orden);
select private.politicas('public.atajos', '{mercado,especial}', '{mercado}');
grant select, insert, update, delete on public.atajos to authenticated;

insert into public.atajos (tipo, nombre, monto, orden) values
  ('menor', null, 5, 1), ('menor', null, 10, 2), ('menor', null, 15, 3), ('menor', null, 20, 4),
  ('menor', null, 30, 5), ('menor', null, 50, 6),
  ('negocio', 'Bolsas', 6, 1), ('negocio', 'Sitio', 10, 2), ('negocio', 'Hielo', 8, 3), ('negocio', 'Cargador', 5, 4),
  ('casa', 'Almuerzo', 12, 1), ('casa', 'Pasaje', 4, 2);

-- Lo que cuesta el camal en un rango de fechas (kilos × precio + agua + lavador).
create or replace function public.costo_camal(desde date, hasta date)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select case when (select private.es('mercado', 'especial', 'camal')) then
    coalesce((
      select sum(coalesce(m.peso_kg, 0) * d.precio_kg + d.agua_por_menudo
                 + case when d.tiene_lavador then d.tarifa_lavador else 0 end)
      from public.dias_camal d
      join public.menudos m on m.dia_id = d.id
      where d.fecha between desde and hasta
    ), 0)
  end;
$$;
revoke execute on function public.costo_camal(date, date) from public, anon;
grant execute on function public.costo_camal(date, date) to authenticated;

-- Compras con varias líneas (como el ticket) y un descuento; pagos a cuenta al proveedor.
alter table public.compras_mercado
  add column descuento       numeric(10,2) not null default 0 check (descuento >= 0),
  add column descuento_texto text;

create table public.compra_lineas (
  id          bigint generated always as identity primary key,
  compra_id   bigint not null references public.compras_mercado (id) on delete cascade,
  descripcion text not null,
  kilos       numeric(8,3) check (kilos > 0),
  precio_kg   numeric(10,2) check (precio_kg >= 0),
  monto       numeric(10,2) not null check (monto >= 0)
);
create index on public.compra_lineas (compra_id);
select private.politicas('public.compra_lineas', '{mercado,especial}', '{mercado}');

create table public.pagos_proveedores_mercado (
  id           bigint generated always as identity primary key,
  proveedor_id bigint not null references public.proveedores_mercado (id),
  fecha        date not null default current_date,
  monto        numeric(10,2) not null check (monto > 0),
  metodo       text not null check (metodo in ('yape', 'efectivo')),
  creado_por   uuid default auth.uid(),
  created_at   timestamptz not null default now()
);
create index on public.pagos_proveedores_mercado (proveedor_id);
create index on public.pagos_proveedores_mercado (fecha desc);
select private.politicas('public.pagos_proveedores_mercado', '{mercado,especial}', '{mercado}');

grant select, insert, update, delete on public.compra_lineas, public.pagos_proveedores_mercado to authenticated;

-- Auditoría (Admin → Movimientos) también en las tablas nuevas.
create trigger auditar after update or delete on public.atajos
  for each row execute function private.registrar_movimiento();
create trigger auditar after update or delete on public.compra_lineas
  for each row execute function private.registrar_movimiento();
create trigger auditar after update or delete on public.pagos_proveedores_mercado
  for each row execute function private.registrar_movimiento();
