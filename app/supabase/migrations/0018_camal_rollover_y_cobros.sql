-- =====================================================================
-- 0018 · Rollover de deuda anterior en el Camal y cobro Yape/Efectivo
--
-- Flujo real del camal:
--   1. Una venta del camal puede traer un saldo "anterior" (sumado al
--      mismo ticket único). ventas.total sigue siendo SOLO lo vendido
--      ese día (para no duplicar las ventas en Inicio / Finanzas).
--   2. Cuando una nueva venta del camal absorbe ventas impagas
--      anteriores del mismo cliente, las viejas se marcan con
--      reemplazada_por = nueva.id → dejan de cobrarse por separado
--      (debe = 0 en venta_saldos) y todo queda en el ticket nuevo.
--   3. Especial tiene hasta el día siguiente (fecha + 1 día, hora Perú)
--      para anotar pagos en Yape o Efectivo de una venta del camal.
--      Pasado ese día, solo se muestra como vencida hasta que el Camal
--      la sume como anterior en el próximo ticket.
-- =====================================================================

alter table public.ventas
  add column if not exists anterior numeric(10,2) not null default 0 check (anterior >= 0),
  add column if not exists reemplazada_por bigint references public.ventas (id) on delete set null;

create index if not exists ventas_reemplazada_por_idx
  on public.ventas (reemplazada_por)
  where reemplazada_por is not null;

-- Actualizar venta_saldos: mantiene las 8 columnas originales en orden
-- y agrega anterior y reemplazada_por al final.
create or replace view public.venta_saldos
with (security_invoker = true) as
select
  v.id as venta_id,
  v.origen,
  v.tipo,
  v.cliente_id,
  v.fecha,
  v.total,
  v.pagado + coalesce(sum(pc.monto), 0) as pagado_total,
  case
    when v.redondeado or v.reemplazada_por is not null then 0
    else greatest((v.total + v.anterior) - v.pagado - coalesce(sum(pc.monto), 0), 0)
  end as debe,
  v.anterior,
  v.reemplazada_por
from public.ventas v
left join public.pagos_clientes pc on pc.venta_id = v.id
group by v.id;

-- Reemplazar cobrar_venta_camal para aceptar 'yape' o 'efectivo'
-- y respetar el plazo (hasta el día siguiente de la venta).
drop function if exists public.cobrar_venta_camal(bigint, numeric);

create or replace function public.cobrar_venta_camal(
  p_venta  bigint,
  p_monto  numeric,
  p_metodo text default 'yape'
)
returns numeric            -- lo que queda debiendo después de este pago
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v      record;
  debe   numeric;
  nombre text;
  yape   bigint := null;
  hoy_pe date := (now() at time zone 'America/Lima')::date;
begin
  if (select private.mi_rol()) is distinct from 'especial' then
    raise exception 'Solo Especial puede anotar lo que llegó.';
  end if;
  if p_monto is null or p_monto <= 0 then
    raise exception 'Escribe cuánto pagó.';
  end if;
  if p_metodo is null or p_metodo not in ('yape', 'efectivo') then
    raise exception 'Elige Yape o Efectivo.';
  end if;

  select vt.id, vt.cliente_id, vt.origen, vt.fecha, vt.reemplazada_por
    into v
  from public.ventas vt
  where vt.id = p_venta
  for update;

  if v.id is null or v.origen <> 'camal' then
    raise exception 'No encontré esa venta del camal.';
  end if;
  if v.cliente_id is null then
    raise exception 'Esa venta no tiene cliente.';
  end if;
  if v.reemplazada_por is not null then
    raise exception 'Esta cuenta ya pasó como deuda anterior a otro ticket.';
  end if;
  if hoy_pe > v.fecha + 1 then
    raise exception 'El plazo para pagar esta cuenta ya venció (se suma como anterior en el próximo día de camal).';
  end if;

  select s.debe into debe from public.venta_saldos s where s.venta_id = p_venta;
  if p_monto > debe + 0.004 then
    raise exception 'Pagó más de lo que debe (debe S/ %).', to_char(debe, 'FM999990.00');
  end if;

  if p_metodo = 'yape' then
    select coalesce(
             (select y.nombre_yape from public.cliente_yapes y where y.cliente_id = v.cliente_id order by y.id limit 1),
             (select c.nombre from public.clientes c where c.id = v.cliente_id))
      into nombre;

    -- Ya está confirmado: Especial lo vio llegar.
    insert into public.yapes (fecha, hora, nombre_yape, monto, cliente_id, venta_id, confirmado, confirmado_por, confirmado_en)
    values (hoy_pe, (now() at time zone 'America/Lima')::time(0), coalesce(nombre, 'Cliente del camal'), p_monto, v.cliente_id, p_venta, true, (select auth.uid()), now())
    returning id into yape;
  end if;

  insert into public.pagos_clientes (cliente_id, venta_id, yape_id, fecha, monto, metodo)
  values (v.cliente_id, p_venta, yape, hoy_pe, p_monto, p_metodo);

  debe := greatest(debe - p_monto, 0);
  if debe < 0.005 then
    update public.ventas set cobrado = true where id = p_venta;
  end if;
  return debe;
end;
$$;

revoke execute on function public.cobrar_venta_camal(bigint, numeric, text) from public, anon;
grant execute on function public.cobrar_venta_camal(bigint, numeric, text) to authenticated;
