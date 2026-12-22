-- =====================================================================
-- 0004 · MERCADO: compras a proveedores, gastos y caja diaria
-- Especial revisa las compras y recibe la caja.
-- =====================================================================

create table public.proveedores_mercado (
  id         bigint generated always as identity primary key,
  nombre     text not null unique,
  activo     boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.compras_mercado (
  id             bigint generated always as identity primary key,
  fecha          date not null default current_date,
  proveedor_id   bigint not null references public.proveedores_mercado (id),
  descripcion    text,
  kilos          numeric(8,3) check (kilos > 0),       -- si se compra kg × precio
  precio_kg      numeric(10,2) check (precio_kg >= 0),
  monto          numeric(10,2) not null check (monto >= 0),
  pagado         numeric(10,2) not null default 0 check (pagado >= 0),
  debe           numeric(10,2) generated always as (greatest(monto - pagado, 0)) stored,
  revision       text check (revision in ('si_pago', 'no_cuadra')),
  nota_revision  text,
  revisado_por   uuid references auth.users (id),
  revisado_en    timestamptz,
  creado_por     uuid default auth.uid(),
  created_at     timestamptz not null default now()
);
create index on public.compras_mercado (proveedor_id);
create index on public.compras_mercado (fecha desc);
create index on public.compras_mercado (fecha) where revision is null;

create trigger solo_especial_revisa
  before insert or update on public.compras_mercado
  for each row execute function private.solo_especial('revision', 'null', 'revisado_por', 'revisado_en');

create table public.gastos (
  id          bigint generated always as identity primary key,
  fecha       date not null default current_date,
  categoria   text not null check (categoria in ('negocio', 'casa')),
  descripcion text,
  monto       numeric(10,2) not null check (monto > 0),
  creado_por  uuid default auth.uid(),
  created_at  timestamptz not null default now()
);
create index on public.gastos (fecha desc);

create table public.caja_diaria (
  id                    bigint generated always as identity primary key,
  fecha                 date not null unique default current_date,
  sencillo_inicial      numeric(10,2) not null default 0 check (sencillo_inicial >= 0),
  contado               numeric(10,2) check (contado >= 0),
  sencillo_manana       numeric(10,2) check (sencillo_manana >= 0),
  se_llevo_a_casa       numeric(10,2) check (se_llevo_a_casa >= 0),
  nota                  text,
  recibido_por_especial boolean not null default false,
  recibido_por          uuid references auth.users (id),
  recibido_en           timestamptz,
  creado_por            uuid default auth.uid(),
  created_at            timestamptz not null default now()
);

create trigger solo_especial_recibe
  before insert or update on public.caja_diaria
  for each row execute function private.solo_especial('recibido_por_especial', 'false', 'recibido_por', 'recibido_en');

-- ---------------------------------------------------------------------
-- RLS: mercado registra; Especial ve todo y marca revisión / recibido.
-- ---------------------------------------------------------------------
select private.politicas('public.proveedores_mercado', '{mercado,especial}', '{mercado}');
select private.politicas('public.compras_mercado',     '{mercado,especial}', '{mercado}');
select private.politicas('public.gastos',              '{mercado,especial}', '{mercado}');
select private.politicas('public.caja_diaria',         '{mercado,especial}', '{mercado}');

create policy especial_revisa on public.compras_mercado for update to authenticated
  using ((select private.es('especial'))) with check ((select private.es('especial')));
create policy especial_recibe on public.caja_diaria for update to authenticated
  using ((select private.es('especial'))) with check ((select private.es('especial')));
