-- =====================================================================
-- 0006 · Permisos para usuarias conectadas
-- Los proyectos nuevos de Supabase no dan permisos automáticos sobre las
-- tablas. Aquí se dan solo a "authenticated" (usuarias con sesión);
-- las reglas RLS de cada tabla deciden qué filas ve y cambia cada rol.
-- "anon" (sin sesión) no recibe nada.
-- =====================================================================

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- La auditoría solo se lee; la escribe el trigger.
revoke insert, update, delete on public.movimientos from authenticated;
-- El historial de precios lo llena el trigger de proveedores.
revoke insert, update, delete on public.proveedor_precios from authenticated;

-- Por si quedó algún permiso abierto para visitantes sin sesión.
revoke all on all tables in schema public from anon;
