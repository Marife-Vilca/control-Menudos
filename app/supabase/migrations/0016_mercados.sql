-- =====================================================================
-- 0016 · MERCADOS: la lista de mercados donde se entrega
-- Antes el mercado de cada cliente era un texto fijo (3 opciones).
-- Ahora Mercado (y Admin) pueden agregar, renombrar y desactivar mercados.
-- clientes.mercado (texto) se sigue llenando solo, para no romper nada.
-- =====================================================================

create table public.mercados (
  id         bigint generated always as identity primary key,
  nombre     text not null,
  nota       text,                                   -- dirección o referencia
  activo     boolean not null default true,
  created_at timestamptz not null default now(),
  check (btrim(nombre) <> '')
);
create unique index mercados_nombre_unico on public.mercados (lower(btrim(nombre)));

-- Los de siempre + los que ya estén escritos en los clientes.
insert into public.mercados (nombre)
select distinct on (lower(btrim(n))) btrim(n)
from (
  select unnest(array['Mercado Central', 'Mercado Modelo', 'La Parada']) as n
  union all
  select mercado from public.clientes where mercado is not null and btrim(mercado) <> ''
) t
order by lower(btrim(n)), btrim(n);

alter table public.clientes add column mercado_id bigint references public.mercados (id);
create index on public.clientes (mercado_id);
update public.clientes c set mercado_id = m.id
from public.mercados m where lower(btrim(c.mercado)) = lower(btrim(m.nombre));

-- Al elegir el mercado de un cliente, se copia el nombre (para lo que ya lee clientes.mercado).
create or replace function private.nombre_mercado_cliente()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_id bigint;
  v_nombre text;
begin
  if new.mercado_id is not null then
    select nombre into new.mercado from public.mercados where id = new.mercado_id;
  elsif new.mercado is not null then
    select m.id, m.nombre into v_id, v_nombre from public.mercados m where lower(btrim(m.nombre)) = lower(btrim(new.mercado));
    if v_id is not null then
      new.mercado_id := v_id;
      new.mercado := v_nombre;
    end if;
  end if;
  return new;
end;
$$;
create trigger nombre_mercado
  before insert or update of mercado_id, mercado on public.clientes
  for each row execute function private.nombre_mercado_cliente();

-- Si se cambia el nombre de un mercado, se cambia en sus clientes.
create or replace function private.renombrar_mercado()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.clientes set mercado = new.nombre where mercado_id = new.id and mercado is distinct from new.nombre;
  return null;
end;
$$;
create trigger renombrar
  after update of nombre on public.mercados
  for each row execute function private.renombrar_mercado();

select private.politicas('public.mercados', '{camal,mercado,especial}', '{mercado}');
-- No se borran: se desactivan. (Admin igual puede todo por private.es.)
drop policy borrar on public.mercados;
grant select, insert, update on public.mercados to authenticated;
grant usage, select on all sequences in schema public to authenticated;

create trigger auditar after insert or update or delete on public.mercados
  for each row execute function private.registrar_movimiento();
