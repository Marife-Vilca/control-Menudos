-- =====================================================================
-- SCRIPT MANUAL · Reiniciar SOLO las ventas del Camal
-- Ejecutar manualmente en el SQL Editor de Supabase (NO es migración).
--
-- QUÉ BORRA:
--   - public.pagos_clientes asociados a ventas con origen = 'camal'
--   - public.yapes asociados a ventas con origen = 'camal'
--   - public.ventas con origen = 'camal'
--     (en cascada se borran sus venta_lineas y venta_descuentos)
--
-- QUÉ NO TOCA:
--   - ventas, pagos ni deudas del Mercado
--   - clientes, productos, proveedores, trabajadores
--   - dias_camal, menudos, jornadas, gastos_camal, ordenes_pago
-- =====================================================================

begin;

delete from public.pagos_clientes
where venta_id in (select id from public.ventas where origen = 'camal');

delete from public.yapes
where venta_id in (select id from public.ventas where origen = 'camal');

delete from public.ventas
where origen = 'camal';

-- Verificación rápida (debe devolver 0).
select count(*) as ventas_camal_restantes
from public.ventas
where origen = 'camal';

commit;
