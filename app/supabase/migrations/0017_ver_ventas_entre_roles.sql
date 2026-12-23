-- =====================================================================
-- 0017 · Ver ventas entre Camal y Mercado
-- Permite que Camal y Mercado lean (solo SELECT) las ventas de ambos
-- orígenes para mostrar el "anterior" pendiente en el ticket y asociar
-- los tickets del Camal en Clientes / Cuentas y tickets de Mercado.
-- Crear, editar y borrar ventas sigue restringido al propio origen.
-- =====================================================================

drop policy if exists leer on public.ventas;
create policy leer on public.ventas for select to authenticated
  using ((select private.es('camal', 'mercado', 'especial')));
