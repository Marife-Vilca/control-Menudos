-- =====================================================================
-- 0012 · Permiso para la función admin-usuarios
-- La función entra con el rol "service_role" (la clave secreta la pone
-- Supabase dentro de la función). Como los proyectos nuevos no dan
-- permisos automáticos, la función no podía leer los perfiles y
-- respondía "Solo la administradora puede hacer esto".
-- Se le da acceso solo a la tabla de perfiles, que es la única que usa.
-- =====================================================================

grant usage on schema public to service_role;
grant select, insert, update, delete on public.perfiles to service_role;
