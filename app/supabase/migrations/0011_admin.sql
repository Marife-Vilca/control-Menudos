-- 0011 · Admin → Movimientos también muestra lo que se crea, no solo lo que se cambia o borra.

alter table public.movimientos drop constraint movimientos_accion_check;
alter table public.movimientos add constraint movimientos_accion_check check (accion in ('creado', 'editado', 'borrado'));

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
    case tg_op when 'DELETE' then 'borrado' when 'INSERT' then 'creado' else 'editado' end,
    case when tg_op = 'INSERT' then null else to_jsonb(old) end,
    case when tg_op = 'DELETE' then null else to_jsonb(new) end
  );
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

-- Vuelve a poner el disparador en todas las tablas, ahora también al crear.
do $$
declare
  t text;
begin
  for t in
    select tablename from pg_tables
    where schemaname = 'public' and tablename <> 'movimientos'
  loop
    execute format('drop trigger if exists auditar on public.%I', t);
    execute format(
      'create trigger auditar after insert or update or delete on public.%I for each row execute function private.registrar_movimiento()',
      t);
  end loop;
end;
$$;

create index on public.movimientos (accion);
