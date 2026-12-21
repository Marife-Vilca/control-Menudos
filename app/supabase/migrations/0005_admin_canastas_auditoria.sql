-- =====================================================================
-- 0005 · ADMIN: canastas navideñas y registro de movimientos (auditoría)
-- =====================================================================

create table public.canastas_config (
  anio         integer primary key check (anio between 2020 and 2100),
  tope_grande  numeric(10,2) not null default 0 check (tope_grande >= 0), -- desde cuánto toca canasta grande
  costo_grande numeric(10,2) not null default 0 check (costo_grande >= 0),
  costo_normal numeric(10,2) not null default 0 check (costo_normal >= 0)
);

create table public.canastas (
  id              bigint generated always as identity primary key,
  anio            integer not null references public.canastas_config (anio),
  cliente_id      bigint not null references public.clientes (id),
  tipo            text not null check (tipo in ('grande', 'normal')),
  cambiada_a_mano boolean not null default false,
  entregada       boolean not null default false,
  entregada_en    timestamptz,
  nota            text,
  created_at      timestamptz not null default now(),
  unique (anio, cliente_id)
);
create index on public.canastas (cliente_id);

select private.politicas('public.canastas_config', '{admin}', '{admin}');
select private.politicas('public.canastas',        '{admin}', '{admin}');

-- ---------------------------------------------------------------------
-- MOVIMIENTOS: quién editó o borró qué, con el antes y el después.
-- Lo llenan los triggers; nadie lo puede editar.
-- ---------------------------------------------------------------------
create table public.movimientos (
  id         bigint generated always as identity primary key,
  fecha      timestamptz not null default now(),
  user_id    uuid,
  rol        text,
  tabla      text not null,
  registro   text,
  accion     text not null check (accion in ('editado', 'borrado')),
  antes      jsonb,
  despues    jsonb
);
create index on public.movimientos (fecha desc);
create index on public.movimientos (tabla, registro);
create index on public.movimientos (user_id);

alter table public.movimientos enable row level security;
create policy leer on public.movimientos for select to authenticated
  using ((select private.es('admin')));
-- Sin políticas de insert/update/delete: solo escribe el trigger.

create or replace function private.registrar_movimiento()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  fila jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end);
begin
  if tg_op = 'UPDATE' and to_jsonb(old) = to_jsonb(new) then
    return new;
  end if;

  insert into public.movimientos (user_id, rol, tabla, registro, accion, antes, despues)
  values (
    (select auth.uid()),
    private.mi_rol(),
    tg_table_name,
    coalesce(fila ->> 'id', fila ->> 'user_id', fila ->> 'fecha', fila ->> 'clave', fila ->> 'anio'),
    case tg_op when 'DELETE' then 'borrado' else 'editado' end,
    to_jsonb(old),
    case when tg_op = 'DELETE' then null else to_jsonb(new) end
  );
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

-- Activa la auditoría en todas las tablas de public (menos movimientos).
do $$
declare
  t record;
begin
  for t in
    select tablename from pg_tables
    where schemaname = 'public' and tablename <> 'movimientos'
  loop
    execute format(
      'create trigger auditar after update or delete on public.%I for each row execute function private.registrar_movimiento()',
      t.tablename);
  end loop;
end;
$$;
