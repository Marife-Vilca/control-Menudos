-- 0010 · Ajustes para las pantallas de Especial.
-- Pago parcial de órdenes, Yapes que se crean solos al anotar una venta o pago
-- con Yape, y revisión de los pagos a proveedores del mercado.

-- Cuánto pagó Especial de verdad (si paga menos, lo demás pasa como anterior).
alter table public.ordenes_pago
  add column pagado_monto numeric(10,2) check (pagado_monto >= 0);

-- Cada venta o pago con Yape deja un Yape por confirmar para Especial.
create or replace function private.crear_yape()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  monto   numeric;
  nombre  text;
  venta   bigint;
  cliente bigint;
begin
  if tg_table_name = 'ventas' then
    if new.metodo <> 'yape' or new.pagado <= 0 or new.check_especial then
      return new;
    end if;
    monto := new.pagado; venta := new.id; cliente := new.cliente_id;
  else
    if new.metodo <> 'yape' or new.yape_id is not null then
      return new;
    end if;
    monto := new.monto; venta := new.venta_id; cliente := new.cliente_id;
  end if;

  select coalesce(
           (select y.nombre_yape from public.cliente_yapes y where y.cliente_id = cliente order by y.id limit 1),
           (select c.nombre from public.clientes c where c.id = cliente),
           'Venta por menor')
    into nombre;

  insert into public.yapes (fecha, hora, nombre_yape, monto, cliente_id, venta_id)
  values (current_date, localtime(0), nombre, monto, cliente, venta);
  return new;
end;
$$;

create trigger crear_yape after insert on public.ventas
  for each row execute function private.crear_yape();
create trigger crear_yape after insert on public.pagos_clientes
  for each row execute function private.crear_yape();

-- Especial revisa también los pagos a cuenta a proveedores del mercado.
alter table public.pagos_proveedores_mercado
  add column revision      text check (revision in ('si_pago', 'no_cuadra')),
  add column nota_revision text,
  add column revisado_por  uuid references auth.users (id),
  add column revisado_en   timestamptz;

create trigger solo_especial_revisa
  before insert or update on public.pagos_proveedores_mercado
  for each row execute function private.solo_especial('revision', 'null', 'revisado_por', 'revisado_en');

create policy especial_revisa on public.pagos_proveedores_mercado for update to authenticated
  using ((select private.es('especial'))) with check ((select private.es('especial')));
