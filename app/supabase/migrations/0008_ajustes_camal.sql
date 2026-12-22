-- =====================================================================
-- 0008 · Ajustes del camal según las pantallas aprobadas
-- - La jornada (lavado) es por fecha, no por proveedor.
-- - Mototaxi y flete se marcan pagados el mismo día.
-- - Ajustes de stock por producto (sin separar toro/vaca).
-- - Ventas del camal: Especial pone el check de cobrado.
-- - Productos iniciales de los mockups.
-- =====================================================================

-- Jornadas por fecha
alter table public.jornadas alter column dia_id drop not null;
alter table public.jornadas add column fecha date not null default current_date;
alter table public.jornadas add column especial boolean not null default false;
create unique index jornadas_unica on public.jornadas (fecha, especial, trabajador_id);
create index on public.jornadas (fecha desc);

-- Gastos del día
alter table public.gastos_camal add column especial boolean not null default false;
alter table public.gastos_camal add column pagado boolean not null default false;
create index on public.gastos_camal (fecha, especial);

-- Ajustes de stock por producto
alter table public.stock_ajustes alter column tipo drop not null;

-- Check de cobrado (solo Especial)
alter table public.ventas add column cobrado boolean not null default false;
alter table public.ventas add column cobrado_por uuid references auth.users (id);
alter table public.ventas add column cobrado_en timestamptz;
create index on public.ventas (fecha) where not cobrado;

create trigger solo_especial_cobra
  before insert or update on public.ventas
  for each row execute function private.solo_especial('cobrado', 'false', 'cobrado_por', 'cobrado_en');

-- Productos de los mockups (piezas por menudo y en cuántas partes se corta)
insert into public.productos (nombre, piezas_por_menudo, se_parte_en, cobra_por, orden) values
  ('Lengua',    1, 1, 'unidad', 1),
  ('Corazón',   1, 1, 'unidad', 2),
  ('Riñón',     2, 1, 'unidad', 3),
  ('Mondongo',  1, 3, 'kilo',   4),
  ('Hígado',    1, 2, 'unidad', 5),
  ('Bofe',      1, 2, 'unidad', 6),
  ('Pata',      4, 1, 'unidad', 7),
  ('Chunchuli', 1, 1, 'unidad', 8),
  ('Cola',      1, 1, 'unidad', 9)
on conflict (nombre) do nothing;
