-- =====================================================================
-- 0015 · Admin también puede decir de quién es un Yape del celular
-- Para los Yapes que llegaron al celular y no se reconocieron, Admin
-- puede elegir el cliente (y la app aprende el nombre) o marcar que
-- no es de un cliente. Confirmar la plata sigue siendo solo de Especial.
-- =====================================================================

drop policy if exists editar on public.yape_notificaciones;
create policy editar on public.yape_notificaciones for update to authenticated
  using ((select private.es('especial'))) with check ((select private.es('especial')));

create or replace function public.asignar_notificacion(p_id bigint, p_cliente bigint)
returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  n record;
begin
  if (select private.mi_rol()) not in ('especial', 'admin') then
    raise exception 'Solo Especial o Admin pueden hacer esto.';
  end if;
  select * into n from public.yape_notificaciones where id = p_id;
  if n.id is null then
    raise exception 'No encontré esa notificación.';
  end if;

  insert into public.cliente_yapes (cliente_id, nombre_yape)
  values (p_cliente, btrim(regexp_replace(n.nombre_yape, '[*.…]+$', '')))
  on conflict (cliente_id, nombre_yape) do nothing;

  update public.yape_notificaciones set cliente_id = p_cliente where id = p_id;
  return (select yape_id from public.yape_notificaciones where id = p_id);
end;
$$;
