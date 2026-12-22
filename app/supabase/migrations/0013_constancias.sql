-- =====================================================================
-- 0013 · Fotos de las constancias de pago
-- Especial puede subir la foto de la constancia al pagar una orden.
-- La carpeta "constancias" es privada: la ven solo Especial y Admin,
-- y solo Especial puede subir fotos. En la orden se guarda la ruta
-- de la foto (ordenes_pago.constancia_url), no un enlace público.
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('constancias', 'constancias', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Ver las fotos: Especial y Admin (private.es deja pasar siempre al admin).
drop policy if exists constancias_leer on storage.objects;
create policy constancias_leer on storage.objects for select to authenticated
  using (bucket_id = 'constancias' and (select private.es('especial')));

-- Subir fotos: solo Especial.
drop policy if exists constancias_subir on storage.objects;
create policy constancias_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'constancias' and (select private.mi_rol()) = 'especial');
