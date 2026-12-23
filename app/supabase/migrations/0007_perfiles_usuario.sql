-- =====================================================================
-- 0007 · Nombre de usuario en perfiles
-- Las usuarias entran con un usuario (rosa, camal1...) en vez de correo.
-- La admin que se creó con su correo real queda con usuario vacío.
-- Las cuentas nuevas las crea la función admin-usuarios.
-- =====================================================================

alter table public.perfiles
  add column usuario text unique check (usuario ~ '^[a-z0-9._]{3,30}$');

