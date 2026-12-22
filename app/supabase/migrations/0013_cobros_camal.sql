-- =====================================================================
-- 0013 · Cobros por partes en las ventas del camal
-- Los clientes del camal no siempre pagan todo: pagan por partes
-- (por ejemplo 300 de 500). Especial anota cada parte que llega;
-- lo que falta sigue como deuda del cliente (sale en Deudas).
-- Cuando ya no debe nada, la venta queda "cobrada".
-- =====================================================================

create or replace function public.cobrar_venta_camal(p_venta bigint, p_monto numeric)
returns numeric            -- lo que queda debiendo después de este pago
language plpgsql
security invoker           -- respeta los permisos (RLS) de quien la usa
set search_path = ''
as $$
declare
  v       record;
  debe    numeric;
  nombre  text;
  yape    bigint;
begin
  if (select private.mi_rol()) is distinct from 'especial' then
    raise exception 'Solo Especial puede anotar lo que llegó.';
  end if;
  if p_monto is null or p_monto <= 0 then
    raise exception 'Escribe cuánto llegó.';
  end if;

  select vt.id, vt.cliente_id, vt.origen into v from public.ventas vt where vt.id = p_venta for update;
  if v.id is null or v.origen <> 'camal' then
    raise exception 'No encontré esa venta del camal.';
  end if;
  if v.cliente_id is null then
    raise exception 'Esa venta no tiene cliente.';
  end if;

  select s.debe into debe from public.venta_saldos s where s.venta_id = p_venta;
  if p_monto > debe + 0.004 then
    raise exception 'Llegó más de lo que debe (debe S/ %).', to_char(debe, 'FM999990.00');
  end if;

  select coalesce(
           (select y.nombre_yape from public.cliente_yapes y where y.cliente_id = v.cliente_id order by y.id limit 1),
           (select c.nombre from public.clientes c where c.id = v.cliente_id))
    into nombre;

  -- Ya está confirmado: Especial lo vio llegar. Así no sale otra vez en "Yapes por confirmar".
  insert into public.yapes (fecha, hora, nombre_yape, monto, cliente_id, venta_id, confirmado, confirmado_por, confirmado_en)
  values (current_date, localtime(0), coalesce(nombre, 'Cliente del camal'), p_monto, v.cliente_id, p_venta, true, (select auth.uid()), now())
  returning id into yape;

  insert into public.pagos_clientes (cliente_id, venta_id, yape_id, monto, metodo)
  values (v.cliente_id, p_venta, yape, p_monto, 'yape');

  debe := greatest(debe - p_monto, 0);
  if debe < 0.005 then
    update public.ventas set cobrado = true where id = p_venta;
  end if;
  return debe;
end;
$$;

revoke execute on function public.cobrar_venta_camal(bigint, numeric) from public, anon;
grant execute on function public.cobrar_venta_camal(bigint, numeric) to authenticated;
