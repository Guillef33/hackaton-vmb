-- Base schema for the logistics hackathon project.
-- Apply with: npm run db:migrate (uses DATABASE_URL_UNPOOLED).

create table if not exists shipments (
  id uuid primary key default gen_random_uuid(),
  tracking_code text not null unique,
  origin text not null,
  destination text not null,
  status text not null default 'pending'
    check (status in ('pending', 'in_transit', 'delivered', 'cancelled')),
  cargo text,
  created_at timestamptz not null default now()
);

create index if not exists shipments_created_at_idx
  on shipments (created_at desc);

-- Renombre de códigos históricos VMB -> 3D.
update shipments
   set tracking_code = '3D' || substring(tracking_code from 4)
 where tracking_code like 'VMB-%'
   and not exists (
     select 1 from shipments s2
      where s2.tracking_code = '3D' || substring(shipments.tracking_code from 4)
   );

insert into shipments (tracking_code, origin, destination, status, cargo)
values
  ('3D-DEMO001', 'Neuquén', 'Añelo', 'in_transit', 'Repuestos de bombeo'),
  ('3D-DEMO002', 'Añelo', 'Rincón de los Sauces', 'pending', 'Herramientas de perforación'),
  ('3D-DEMO003', 'Zapala', 'Neuquén', 'delivered', 'Insumos de catering')
on conflict (tracking_code) do nothing;

-- ---------------------------------------------------------------------------
-- Empresas (multi-tenant)
-- ---------------------------------------------------------------------------

create table if not exists companies (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  industry text not null default 'Oil & Gas',
  description text,
  distribution_mode text not null default 'own'
    check (distribution_mode in ('own', 'external', 'hybrid')),
  distribution_provider text,
  accent_color text not null default '#f97316',
  -- Plano CAD/PNG/SVG de referencia (URL). Opcional.
  plan_image_url text,
  created_by text,
  created_at timestamptz not null default now()
);

-- Renombre del tenant histórico VMB -> 3D. Corre antes del seed para no
-- duplicar la empresa en bases existentes.
do $$
begin
  if exists (select 1 from companies where slug = 'vmb')
     and not exists (select 1 from companies where slug = '3d') then
    update companies set slug = '3d', name = '3D' where slug = 'vmb';
  end if;
end $$;

insert into companies (slug, name, industry, description, distribution_mode, distribution_provider, accent_color)
values
  ('3d', '3D', 'Oil & Gas', 'Centro de control de operaciones Oil & Gas: planta 3D, stock y flota en un solo lugar.', 'own', '3D', '#f97316'),
  ('andes', 'Andes Energy Services', 'Oil & Gas', 'Servicios de perforación y terminación con distribución tercerizada.', 'external', 'Andreani', '#38bdf8'),
  ('patagonia', 'Patagonia Drilling', 'Oil & Gas', 'Perforación y workover con flota mixta en la cuenca neuquina.', 'hybrid', 'Andreani + flota propia', '#a3e635')
on conflict (slug) do nothing;

-- Empresa por defecto para filas históricas y seeds.
create or replace function default_company_id() returns uuid
language sql stable
as $$ select id from companies where slug = '3d' $$;

-- ---------------------------------------------------------------------------
-- Desafío: reprogramación de entregas ante demoras + cambios de turno
-- ---------------------------------------------------------------------------

create table if not exists sites (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  kind text not null check (kind in ('base', 'yacimiento', 'planta', 'deposito')),
  lat numeric(9, 6),
  lng numeric(9, 6)
);

-- Para bases creadas antes de agregar coordenadas.
alter table sites add column if not exists lat numeric(9, 6);
alter table sites add column if not exists lng numeric(9, 6);

create table if not exists vehicles (
  id uuid primary key default gen_random_uuid(),
  plate text not null unique,
  capacity_tons numeric(6, 2) not null check (capacity_tons > 0),
  current_site_id uuid references sites (id),
  status text not null default 'available'
    check (status in ('available', 'on_route', 'maintenance')),
  -- Última posición conocida del camión (GPS o estimada por sitio).
  last_lat numeric(9, 6),
  last_lng numeric(9, 6),
  last_seen_at timestamptz,
  created_at timestamptz not null default now()
);

alter table vehicles add column if not exists last_lat numeric(9, 6);
alter table vehicles add column if not exists last_lng numeric(9, 6);
alter table vehicles add column if not exists last_seen_at timestamptz;

create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  customer text not null,
  destination_site_id uuid not null references sites (id),
  cargo text not null,
  required_tons numeric(6, 2) not null check (required_tons > 0),
  priority smallint not null default 2 check (priority between 1 and 3),
  -- Actividad que depende de esta entrega (perforación, fractura, catering...).
  depends_on_activity text,
  window_start timestamptz not null,
  window_end timestamptz not null,
  status text not null default 'pending'
    check (status in ('pending', 'scheduled', 'in_transit', 'delivered', 'postponed', 'cancelled')),
  -- Email o user id del usuario de Neon Auth que publicó el pedido.
  created_by text,
  created_at timestamptz not null default now(),
  check (window_end > window_start)
);

create index if not exists orders_window_idx on orders (window_start, window_end);
create index if not exists orders_status_idx on orders (status);

create table if not exists deliveries (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  order_id uuid not null references orders (id),
  vehicle_id uuid references vehicles (id),
  planned_arrival timestamptz not null,
  eta timestamptz,
  actual_arrival timestamptz,
  delay_minutes integer not null default 0,
  status text not null default 'planned'
    check (status in ('planned', 'en_route', 'arrived', 'delayed', 'reprogrammed', 'cancelled')),
  -- Si esta entrega se reprogramó, apunta a la entrega original.
  replanned_from_id uuid references deliveries (id),
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists deliveries_order_idx on deliveries (order_id);
create index if not exists deliveries_status_idx on deliveries (status);

create table if not exists workers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  role text not null,
  home_site_id uuid references sites (id),
  created_at timestamptz not null default now()
);

create table if not exists shifts (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references workers (id),
  site_id uuid not null references sites (id),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'scheduled'
    check (status in ('scheduled', 'active', 'changed', 'cancelled')),
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create index if not exists shifts_worker_idx on shifts (worker_id);

create table if not exists transfers (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references workers (id),
  from_site_id uuid not null references sites (id),
  to_site_id uuid not null references sites (id),
  depart_at timestamptz not null,
  travel_minutes integer not null check (travel_minutes > 0),
  cost numeric(10, 2) not null default 0,
  status text not null default 'planned'
    check (status in ('planned', 'in_transit', 'done', 'cancelled')),
  created_at timestamptz not null default now(),
  check (from_site_id <> to_site_id)
);

create index if not exists transfers_worker_idx on transfers (worker_id);

-- ---------------------------------------------------------------------------
-- Multi-tenant: todas las tablas operativas pertenecen a una empresa.
-- ---------------------------------------------------------------------------

alter table sites add column if not exists company_id uuid references companies (id) default default_company_id();
alter table vehicles add column if not exists company_id uuid references companies (id) default default_company_id();
alter table orders add column if not exists company_id uuid references companies (id) default default_company_id();
alter table deliveries add column if not exists company_id uuid references companies (id) default default_company_id();
alter table workers add column if not exists company_id uuid references companies (id) default default_company_id();
alter table shifts add column if not exists company_id uuid references companies (id) default default_company_id();
alter table transfers add column if not exists company_id uuid references companies (id) default default_company_id();

update sites set company_id = default_company_id() where company_id is null;
update vehicles set company_id = default_company_id() where company_id is null;
update orders set company_id = default_company_id() where company_id is null;
update deliveries set company_id = default_company_id() where company_id is null;
update workers set company_id = default_company_id() where company_id is null;
update shifts set company_id = default_company_id() where company_id is null;
update transfers set company_id = default_company_id() where company_id is null;

alter table sites alter column company_id set default default_company_id();
alter table vehicles alter column company_id set default default_company_id();
alter table orders alter column company_id set default default_company_id();
alter table deliveries alter column company_id set default default_company_id();
alter table workers alter column company_id set default default_company_id();
alter table shifts alter column company_id set default default_company_id();
alter table transfers alter column company_id set default default_company_id();

alter table sites alter column company_id set not null;
alter table vehicles alter column company_id set not null;
alter table orders alter column company_id set not null;
alter table deliveries alter column company_id set not null;
alter table workers alter column company_id set not null;
alter table shifts alter column company_id set not null;
alter table transfers alter column company_id set not null;

-- Nombres y patentes únicos por empresa, no globales.
alter table sites drop constraint if exists sites_name_key;
create unique index if not exists sites_company_name_idx on sites (company_id, name);

alter table vehicles drop constraint if exists vehicles_plate_key;
create unique index if not exists vehicles_company_plate_idx on vehicles (company_id, plate);

-- ---------------------------------------------------------------------------
-- Datos de ejemplo
-- ---------------------------------------------------------------------------

insert into sites (name, kind, lat, lng)
values
  ('Neuquén', 'base', -38.951600, -68.059100),
  ('Añelo', 'base', -38.354100, -68.787600),
  ('Rincón de los Sauces', 'yacimiento', -37.389700, -68.920600),
  ('Zapala', 'planta', -38.899200, -70.054400),
  ('Cutral Có', 'deposito', -38.934200, -69.230600)
on conflict (company_id, name) do nothing;

-- Completar coordenadas en bases que ya existían.
update sites set lat = -38.951600, lng = -68.059100 where name = 'Neuquén' and (lat is null or lng is null);
update sites set lat = -38.354100, lng = -68.787600 where name = 'Añelo' and (lat is null or lng is null);
update sites set lat = -37.389700, lng = -68.920600 where name = 'Rincón de los Sauces' and (lat is null or lng is null);
update sites set lat = -38.899200, lng = -70.054400 where name = 'Zapala' and (lat is null or lng is null);
update sites set lat = -38.934200, lng = -69.230600 where name = 'Cutral Có' and (lat is null or lng is null);

-- Renombre de patentes históricas VMB -> 3D sin chocar con la unique.
update vehicles set plate = '3D-101'
 where plate = 'VMB-101' and not exists (select 1 from vehicles where plate = '3D-101');
update vehicles set plate = '3D-102'
 where plate = 'VMB-102' and not exists (select 1 from vehicles where plate = '3D-102');
update vehicles set plate = '3D-103'
 where plate = 'VMB-103' and not exists (select 1 from vehicles where plate = '3D-103');

insert into vehicles (plate, capacity_tons, current_site_id, status, last_lat, last_lng, last_seen_at)
values
  ('3D-101', 30, (select id from sites where name = 'Neuquén'), 'available', -38.945900, -68.052400, now()),
  ('3D-102', 25, (select id from sites where name = 'Añelo'), 'on_route', -38.349800, -68.781200, now()),
  ('3D-103', 18, (select id from sites where name = 'Rincón de los Sauces'), 'available', -37.386100, -68.915400, now())
on conflict (company_id, plate) do nothing;

update vehicles set last_lat = -38.945900, last_lng = -68.052400, last_seen_at = now() where plate = '3D-101' and last_lat is null;
update vehicles set last_lat = -38.349800, last_lng = -68.781200, last_seen_at = now() where plate = '3D-102' and last_lat is null;
update vehicles set last_lat = -37.386100, last_lng = -68.915400, last_seen_at = now() where plate = '3D-103' and last_lat is null;

insert into orders (
  code, customer, destination_site_id, cargo, required_tons, priority,
  depends_on_activity, window_start, window_end, status
)
values
  (
    'PED-001', 'YPF', (select id from sites where name = 'Añelo'),
    'Bombas de extracción', 12, 1, 'Perforación',
    date_trunc('hour', now()) + interval '2 hours',
    date_trunc('hour', now()) + interval '6 hours',
    'scheduled'
  ),
  (
    'PED-002', 'Vista', (select id from sites where name = 'Rincón de los Sauces'),
    'Tubería de casing', 20, 2, 'Fractura',
    date_trunc('hour', now()) + interval '4 hours',
    date_trunc('hour', now()) + interval '10 hours',
    'scheduled'
  ),
  (
    'PED-003', 'Pampa Energía', (select id from sites where name = 'Zapala'),
    'Insumos de catering', 8, 3, 'Catering',
    date_trunc('hour', now()) + interval '26 hours',
    date_trunc('hour', now()) + interval '32 hours',
    'pending'
  )
on conflict (code) do nothing;

insert into deliveries (
  code, order_id, vehicle_id, planned_arrival, eta, delay_minutes, status, notes
)
select
  'DEL-001', o.id, v.id,
  date_trunc('hour', now()) + interval '3 hours',
  date_trunc('hour', now()) + interval '5 hours',
  120, 'delayed', 'Camión demorado en ruta'
from orders o, vehicles v
where o.code = 'PED-001' and v.plate = '3D-101'
on conflict (code) do nothing;

insert into deliveries (
  code, order_id, vehicle_id, planned_arrival, eta, delay_minutes, status
)
select
  'DEL-002', o.id, v.id,
  date_trunc('hour', now()) + interval '6 hours',
  date_trunc('hour', now()) + interval '6 hours',
  0, 'planned'
from orders o, vehicles v
where o.code = 'PED-002' and v.plate = '3D-102'
on conflict (code) do nothing;

insert into deliveries (
  code, order_id, vehicle_id, planned_arrival, eta, delay_minutes, status
)
select
  'DEL-003', o.id, v.id,
  date_trunc('hour', now()) + interval '28 hours',
  date_trunc('hour', now()) + interval '28 hours',
  0, 'planned'
from orders o, vehicles v
where o.code = 'PED-003' and v.plate = '3D-103'
on conflict (code) do nothing;

insert into workers (name, role, home_site_id)
select 'Carlos Pérez', 'Chofer', (select id from sites where name = 'Neuquén')
where not exists (select 1 from workers where name = 'Carlos Pérez');

insert into workers (name, role, home_site_id)
select 'Lucía Fernández', 'Operadora de recepción', (select id from sites where name = 'Añelo')
where not exists (select 1 from workers where name = 'Lucía Fernández');

insert into workers (name, role, home_site_id)
select 'Diego Sosa', 'Supervisor de turno', (select id from sites where name = 'Rincón de los Sauces')
where not exists (select 1 from workers where name = 'Diego Sosa');

insert into shifts (worker_id, site_id, starts_at, ends_at, status)
select w.id, s.id,
  date_trunc('day', now()) + interval '6 hours',
  date_trunc('day', now()) + interval '14 hours',
  'scheduled'
from workers w, sites s
where w.name = 'Carlos Pérez' and s.name = 'Añelo'
  and not exists (
    select 1 from shifts x where x.worker_id = w.id and x.starts_at = date_trunc('day', now()) + interval '6 hours'
  );

insert into shifts (worker_id, site_id, starts_at, ends_at, status)
select w.id, s.id,
  date_trunc('day', now()) + interval '14 hours',
  date_trunc('day', now()) + interval '22 hours',
  'scheduled'
from workers w, sites s
where w.name = 'Lucía Fernández' and s.name = 'Añelo'
  and not exists (
    select 1 from shifts x where x.worker_id = w.id and x.starts_at = date_trunc('day', now()) + interval '14 hours'
  );

insert into transfers (worker_id, from_site_id, to_site_id, depart_at, travel_minutes, cost, status)
select w.id,
  (select id from sites where name = 'Neuquén'),
  (select id from sites where name = 'Añelo'),
  date_trunc('hour', now()) + interval '1 hour',
  90, 45000, 'planned'
from workers w
where w.name = 'Carlos Pérez'
  and not exists (
    select 1 from transfers t where t.worker_id = w.id and t.depart_at = date_trunc('hour', now()) + interval '1 hour'
  );

insert into transfers (worker_id, from_site_id, to_site_id, depart_at, travel_minutes, cost, status)
select w.id,
  (select id from sites where name = 'Añelo'),
  (select id from sites where name = 'Rincón de los Sauces'),
  date_trunc('hour', now()) + interval '3 hours',
  150, 78000, 'planned'
from workers w
where w.name = 'Diego Sosa'
  and not exists (
    select 1 from transfers t where t.worker_id = w.id and t.depart_at = date_trunc('hour', now()) + interval '3 hours'
  );

-- ---------------------------------------------------------------------------
-- Inventario de almacén (gemelo digital 3D)
-- ---------------------------------------------------------------------------

create table if not exists locations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null default default_company_id() references companies (id),
  code text not null,
  name text not null,
  kind text not null check (kind in ('depot', 'rack', 'shelf', 'machine', 'area', 'truck')),
  -- Clave del sector en la escena 3D: repuestos, insumos, herramientas,
  -- maquinaria, recepcion, despacho, equipos.
  sector text not null,
  site_id uuid references sites (id),
  created_at timestamptz not null default now(),
  unique (company_id, code)
);

alter table locations add column if not exists company_id uuid references companies (id) default default_company_id();
update locations set company_id = default_company_id() where company_id is null;
alter table locations alter column company_id set default default_company_id();
alter table locations alter column company_id set not null;
alter table locations drop constraint if exists locations_code_key;
create unique index if not exists locations_company_code_idx on locations (company_id, code);

create table if not exists items (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null default default_company_id() references companies (id),
  sku text not null unique,
  name text not null,
  category text not null,
  description text,
  unit text not null default 'unidad',
  stock numeric(12, 3) not null default 0 check (stock >= 0),
  min_stock numeric(12, 3) not null default 0 check (min_stock >= 0),
  location_id uuid references locations (id),
  created_at timestamptz not null default now()
);

alter table items add column if not exists company_id uuid references companies (id) default default_company_id();
update items set company_id = default_company_id() where company_id is null;
alter table items alter column company_id set default default_company_id();
alter table items alter column company_id set not null;

create index if not exists items_company_idx on items (company_id);
create index if not exists items_location_idx on items (location_id);
create index if not exists items_category_idx on items (category);

create table if not exists stock_movements (
  id bigserial primary key,
  company_id uuid not null default default_company_id() references companies (id),
  item_id uuid not null references items (id),
  qty numeric(12, 3) not null check (qty > 0),
  movement_type text not null check (movement_type in ('in', 'out')),
  reason text,
  order_id uuid references orders (id),
  delivery_id uuid references deliveries (id),
  created_by text,
  created_at timestamptz not null default now()
);

alter table stock_movements add column if not exists company_id uuid references companies (id) default default_company_id();
update stock_movements set company_id = default_company_id() where company_id is null;
alter table stock_movements alter column company_id set default default_company_id();
alter table stock_movements alter column company_id set not null;

create index if not exists stock_movements_company_idx
  on stock_movements (company_id, created_at desc);

create index if not exists stock_movements_item_idx
  on stock_movements (item_id, created_at desc);

create index if not exists stock_movements_created_idx
  on stock_movements (created_at desc);

insert into locations (code, name, kind, sector, site_id)
values
  ('REP-01', 'Depósito de repuestos', 'depot', 'repuestos', (select id from sites where name = 'Neuquén')),
  ('REP-R1', 'Estantería A · Repuestos', 'rack', 'repuestos', (select id from sites where name = 'Neuquén')),
  ('REP-R2', 'Estantería B · Repuestos', 'rack', 'repuestos', (select id from sites where name = 'Neuquén')),
  ('INS-01', 'Depósito de insumos', 'depot', 'insumos', (select id from sites where name = 'Neuquén')),
  ('INS-R1', 'Estantería de insumos', 'shelf', 'insumos', (select id from sites where name = 'Neuquén')),
  ('HER-01', 'Área de herramientas', 'area', 'herramientas', (select id from sites where name = 'Neuquén')),
  ('MAQ-01', 'Sector de maquinaria', 'machine', 'maquinaria', (select id from sites where name = 'Neuquén')),
  ('REC-01', 'Recepción de materiales', 'area', 'recepcion', (select id from sites where name = 'Neuquén')),
  ('DES-01', 'Área de despacho', 'area', 'despacho', (select id from sites where name = 'Neuquén')),
  ('EQU-01', 'Almacenamiento de equipos', 'area', 'equipos', (select id from sites where name = 'Neuquén'))
on conflict (company_id, code) do nothing;

insert into items (sku, name, category, description, unit, stock, min_stock, location_id)
values
  ('VAL-002', 'Válvula de bola 2"', 'Válvulas', 'Acero inoxidable, 1000 psi', 'unidad', 12, 5, (select id from locations where company_id = default_company_id() and code = 'REP-R1')),
  ('ROD-6205', 'Rodamiento 6205', 'Rodamientos', 'Rodamiento rígido de bolas', 'unidad', 40, 15, (select id from locations where company_id = default_company_id() and code = 'REP-R1')),
  ('SEL-001', 'Sello mecánico 1"', 'Sellos', 'Sello para bomba centrífuga', 'unidad', 8, 10, (select id from locations where company_id = default_company_id() and code = 'REP-R1')),
  ('FIL-010', 'Filtro industrial 10 micras', 'Filtros', 'Cartucho de filtración', 'unidad', 25, 8, (select id from locations where company_id = default_company_id() and code = 'REP-R1')),
  ('BRI-150', 'Brida 6" 150#', 'Bridas', 'Acero al carbono', 'unidad', 18, 6, (select id from locations where company_id = default_company_id() and code = 'REP-R2')),
  ('TOR-M12', 'Tornillería M12 x 60', 'Tornillería', 'Grado 8.8, bulón + tuerca', 'unidad', 500, 200, (select id from locations where company_id = default_company_id() and code = 'REP-R2')),
  ('MAN-200', 'Manguera alta presión 2 m', 'Mangueras', 'R2 1/2", 400 bar', 'unidad', 6, 8, (select id from locations where company_id = default_company_id() and code = 'REP-R2')),
  ('ACE-15W40', 'Aceite lubricante 15W40', 'Lubricantes', 'Balde 20 L', 'litro', 0, 20, (select id from locations where company_id = default_company_id() and code = 'REP-R2')),
  ('MOT-5HP', 'Motor eléctrico 5 HP', 'Motores', 'Trifásico 380 V', 'unidad', 3, 2, (select id from locations where company_id = default_company_id() and code = 'REP-R2')),
  ('EPP-CAS', 'Casco de seguridad', 'EPP', 'Clase A, con barbijo', 'unidad', 30, 10, (select id from locations where company_id = default_company_id() and code = 'REP-R2')),
  ('ACE-HYD', 'Aceite hidráulico ISO 68', 'Lubricantes', 'Tambor 200 L', 'litro', 120, 40, (select id from locations where company_id = default_company_id() and code = 'INS-R1')),
  ('GRA-001', 'Grasa industrial EP2', 'Lubricantes', 'Balde 5 kg', 'kg', 18, 10, (select id from locations where company_id = default_company_id() and code = 'INS-R1')),
  ('EPP-GUA', 'Guantes anticorte', 'EPP', 'Nivel 5, par', 'par', 60, 25, (select id from locations where company_id = default_company_id() and code = 'INS-R1')),
  ('EPP-ANT', 'Antiparras de seguridad', 'EPP', 'Policarbonato antiempañante', 'unidad', 15, 10, (select id from locations where company_id = default_company_id() and code = 'INS-R1')),
  ('SOL-001', 'Solvente limpiador', 'Químicos', 'Bidón 20 L', 'litro', 4, 10, (select id from locations where company_id = default_company_id() and code = 'INS-R1')),
  ('PIN-001', 'Pintura epoxi industrial', 'Pinturas', 'Balde 20 L, gris', 'litro', 22, 8, (select id from locations where company_id = default_company_id() and code = 'INS-R1')),
  ('HER-LLV', 'Juego de llaves combinadas', 'Herramientas', '1/4" a 1", 14 piezas', 'juego', 5, 2, (select id from locations where company_id = default_company_id() and code = 'HER-01')),
  ('HER-TOR', 'Torquímetro 1/2"', 'Herramientas', '20–200 Nm', 'unidad', 2, 2, (select id from locations where company_id = default_company_id() and code = 'HER-01')),
  ('HER-MOL', 'Amoladora angular', 'Herramientas', '115 mm, 900 W', 'unidad', 0, 1, (select id from locations where company_id = default_company_id() and code = 'HER-01')),
  ('HER-TAL', 'Taladro percutor', 'Herramientas', '13 mm, 750 W', 'unidad', 3, 1, (select id from locations where company_id = default_company_id() and code = 'HER-01')),
  ('MAQ-BOM', 'Bomba centrífuga 10 HP', 'Bombas', 'Impulsor 6", 300 m³/h', 'unidad', 1, 1, (select id from locations where company_id = default_company_id() and code = 'MAQ-01')),
  ('MAQ-COM', 'Compresor de aire 50 HP', 'Compresores', 'Tornillo rotativo', 'unidad', 0, 1, (select id from locations where company_id = default_company_id() and code = 'MAQ-01')),
  ('EQU-TAN', 'Tanque de almacenamiento 5000 L', 'Tanques', 'Acero al carbono, vertical', 'unidad', 2, 1, (select id from locations where company_id = default_company_id() and code = 'EQU-01')),
  ('EQU-VAL', 'Válvula de compuerta 4"', 'Válvulas', 'Acero al carbono, 300#', 'unidad', 7, 3, (select id from locations where company_id = default_company_id() and code = 'EQU-01'))
on conflict (sku) do nothing;

insert into stock_movements (item_id, qty, movement_type, reason, created_by, created_at)
select i.id, 20, 'in', 'Recepción de proveedor', 'demo@3d.local', now() - interval '2 days'
from items i where i.sku = 'FIL-010'
  and not exists (select 1 from stock_movements where item_id = i.id);

insert into stock_movements (item_id, qty, movement_type, reason, created_by, created_at)
select i.id, 5, 'out', 'Consumo de mantenimiento', 'demo@3d.local', now() - interval '1 day'
from items i where i.sku = 'ROD-6205'
  and not exists (select 1 from stock_movements where item_id = i.id);

insert into stock_movements (item_id, qty, movement_type, reason, created_by, created_at)
select i.id, 2, 'out', 'Despacho a Añelo', 'demo@3d.local', now() - interval '6 hours'
from items i where i.sku = 'VAL-002'
  and not exists (select 1 from stock_movements where item_id = i.id);

insert into stock_movements (item_id, qty, movement_type, reason, created_by, created_at)
select i.id, 10, 'in', 'Reposición de stock', 'demo@3d.local', now() - interval '2 hours'
from items i where i.sku = 'EPP-GUA'
  and not exists (select 1 from stock_movements where item_id = i.id);

-- ---------------------------------------------------------------------------
-- Empresas de ejemplo adicionales
-- ---------------------------------------------------------------------------

insert into sites (company_id, name, kind, lat, lng)
values
  ((select id from companies where slug = 'andes'), 'Base Añelo Andes', 'base', -38.354100, -68.787600),
  ((select id from companies where slug = 'andes'), 'Yacimiento Loma Campana', 'yacimiento', -38.450000, -68.650000),
  ((select id from companies where slug = 'andes'), 'Planta Neuquén Andes', 'planta', -38.951600, -68.059100),
  ((select id from companies where slug = 'patagonia'), 'Base Rincón Patagonia', 'base', -37.389700, -68.920600),
  ((select id from companies where slug = 'patagonia'), 'Yacimiento Aguada del Chañar', 'yacimiento', -37.600000, -69.100000),
  ((select id from companies where slug = 'patagonia'), 'Depósito Cutral Có Patagonia', 'deposito', -38.934200, -69.230600)
on conflict (company_id, name) do nothing;

insert into vehicles (company_id, plate, capacity_tons, current_site_id, status, last_lat, last_lng, last_seen_at)
values
  ((select id from companies where slug = 'andes'), 'AND-201', 28, (select id from sites where company_id = (select id from companies where slug = 'andes') and name = 'Base Añelo Andes'), 'available', -38.350200, -68.780100, now()),
  ((select id from companies where slug = 'andes'), 'AND-202', 22, (select id from sites where company_id = (select id from companies where slug = 'andes') and name = 'Yacimiento Loma Campana'), 'on_route', -38.445000, -68.655000, now()),
  ((select id from companies where slug = 'patagonia'), 'PAT-301', 32, (select id from sites where company_id = (select id from companies where slug = 'patagonia') and name = 'Base Rincón Patagonia'), 'available', -37.392000, -68.916000, now()),
  ((select id from companies where slug = 'patagonia'), 'PAT-302', 20, (select id from sites where company_id = (select id from companies where slug = 'patagonia') and name = 'Yacimiento Aguada del Chañar'), 'maintenance', -37.604000, -69.104000, now())
on conflict (company_id, plate) do nothing;

insert into locations (company_id, code, name, kind, sector, site_id)
select c.id, v.code, v.name, v.kind, v.sector,
       (select id from sites where company_id = c.id order by name limit 1)
from companies c
cross join (values
  ('REP-01', 'Depósito de repuestos', 'depot', 'repuestos'),
  ('REP-R1', 'Estantería A · Repuestos', 'rack', 'repuestos'),
  ('REP-R2', 'Estantería B · Repuestos', 'rack', 'repuestos'),
  ('INS-01', 'Depósito de insumos', 'depot', 'insumos'),
  ('INS-R1', 'Estantería de insumos', 'shelf', 'insumos'),
  ('HER-01', 'Área de herramientas', 'area', 'herramientas'),
  ('MAQ-01', 'Sector de maquinaria', 'machine', 'maquinaria'),
  ('REC-01', 'Recepción de materiales', 'area', 'recepcion'),
  ('DES-01', 'Área de despacho', 'area', 'despacho'),
  ('EQU-01', 'Almacenamiento de equipos', 'area', 'equipos')
) as v(code, name, kind, sector)
where c.slug in ('andes', 'patagonia')
on conflict (company_id, code) do nothing;

insert into items (company_id, sku, name, category, description, unit, stock, min_stock, location_id)
select c.id, v.sku, v.name, v.category, v.description, v.unit, v.stock, v.min_stock, l.id
from companies c
cross join (values
  ('AND-VAL-002', 'Válvula de bola 2"', 'Válvulas', 'Acero inoxidable', 'unidad', 10, 4, 'REP-R1'),
  ('AND-ROD-6205', 'Rodamiento 6205', 'Rodamientos', 'Rodamiento rígido de bolas', 'unidad', 30, 12, 'REP-R1'),
  ('AND-FIL-010', 'Filtro industrial 10 micras', 'Filtros', 'Cartucho de filtración', 'unidad', 12, 8, 'REP-R1'),
  ('AND-MAN-200', 'Manguera alta presión 2 m', 'Mangueras', 'R2 1/2", 400 bar', 'unidad', 4, 6, 'REP-R2'),
  ('AND-ACE-HYD', 'Aceite hidráulico ISO 68', 'Lubricantes', 'Tambor 200 L', 'litro', 80, 30, 'INS-R1'),
  ('AND-EPP-GUA', 'Guantes anticorte', 'EPP', 'Nivel 5, par', 'par', 10, 20, 'REP-R2'),
  ('AND-HER-TOR', 'Torquímetro 1/2"', 'Herramientas', '20–200 Nm', 'unidad', 2, 1, 'HER-01'),
  ('AND-MAQ-BOM', 'Bomba centrífuga 10 HP', 'Bombas', 'Impulsor 6"', 'unidad', 1, 1, 'MAQ-01'),
  ('AND-MAQ-COM', 'Compresor de aire 50 HP', 'Compresores', 'Tornillo rotativo', 'unidad', 0, 1, 'MAQ-01'),
  ('AND-EQU-TAN', 'Tanque de almacenamiento 5000 L', 'Tanques', 'Acero al carbono', 'unidad', 1, 1, 'EQU-01')
) as v(sku, name, category, description, unit, stock, min_stock, location_code)
join locations l on l.company_id = c.id and l.code = v.location_code
where c.slug = 'andes'
on conflict (sku) do nothing;

insert into items (company_id, sku, name, category, description, unit, stock, min_stock, location_id)
select c.id, v.sku, v.name, v.category, v.description, v.unit, v.stock, v.min_stock, l.id
from companies c
cross join (values
  ('PAT-VAL-004', 'Válvula de compuerta 4"', 'Válvulas', 'Acero al carbono, 300#', 'unidad', 6, 3, 'EQU-01'),
  ('PAT-ROD-6305', 'Rodamiento 6305', 'Rodamientos', 'Rodamiento rígido de bolas', 'unidad', 18, 10, 'REP-R1'),
  ('PAT-SEL-002', 'Sello mecánico 2"', 'Sellos', 'Sello para bomba centrífuga', 'unidad', 5, 6, 'REP-R1'),
  ('PAT-FIL-020', 'Filtro industrial 20 micras', 'Filtros', 'Cartucho de filtración', 'unidad', 9, 4, 'REP-R1'),
  ('PAT-ACE-15W40', 'Aceite lubricante 15W40', 'Lubricantes', 'Balde 20 L', 'litro', 0, 15, 'REP-R2'),
  ('PAT-EPP-CAS', 'Casco de seguridad', 'EPP', 'Clase A, con barbijo', 'unidad', 12, 10, 'REP-R2'),
  ('PAT-MOT-10HP', 'Motor eléctrico 10 HP', 'Motores', 'Trifásico 380 V', 'unidad', 2, 2, 'REP-R2'),
  ('PAT-EQU-COM', 'Compresor de aire 50 HP', 'Compresores', 'Tornillo rotativo', 'unidad', 0, 1, 'MAQ-01'),
  ('PAT-HER-MOL', 'Amoladora angular', 'Herramientas', '115 mm, 900 W', 'unidad', 1, 1, 'HER-01')
) as v(sku, name, category, description, unit, stock, min_stock, location_code)
join locations l on l.company_id = c.id and l.code = v.location_code
where c.slug = 'patagonia'
on conflict (sku) do nothing;

-- Plano de referencia de ejemplo para la empresa 3D.
update companies
   set plan_image_url = '/plano-3d.svg'
 where slug = '3d' and plan_image_url is null;

-- ---------------------------------------------------------------------------
-- Membresías por empresa y posiciones GPS
-- ---------------------------------------------------------------------------

create table if not exists company_members (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  user_id text not null,
  email text not null,
  role text not null check (role in ('owner', 'admin', 'operator', 'viewer')),
  created_at timestamptz not null default now(),
  unique (company_id, user_id)
);

create index if not exists company_members_user_idx on company_members (user_id);
create index if not exists company_members_company_idx on company_members (company_id);

-- Bootstrap: los usuarios existentes de Neon Auth quedan como owners de las
-- empresas seed para no perder acceso.
do $$
begin
  if to_regclass('neon_auth."user"') is not null then
    insert into company_members (company_id, user_id, email, role)
    select c.id, u.id, u.email, 'owner'
      from companies c
      cross join neon_auth."user" u
    on conflict (company_id, user_id) do nothing;
  end if;
end $$;

create table if not exists vehicle_positions (
  id bigserial primary key,
  company_id uuid not null references companies (id),
  vehicle_id uuid not null references vehicles (id) on delete cascade,
  lat numeric(9, 6) not null,
  lng numeric(9, 6) not null,
  speed_kmh numeric(6, 1),
  heading smallint,
  source text not null default 'gps'
    check (source in ('gps', 'driver_app', 'manual', 'simulation')),
  recorded_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists vehicle_positions_vehicle_time_idx
  on vehicle_positions (vehicle_id, recorded_at desc);

-- Historial demo para que el mapa pueda mostrar un recorrido.
insert into vehicle_positions (company_id, vehicle_id, lat, lng, source, recorded_at)
select v.company_id, v.id,
       -38.9459 + (g * 0.1),
       -68.0524 - (g * 0.14),
       'simulation',
       now() - ((5 - g) * interval '10 minutes')
from vehicles v
cross join generate_series(0, 5) as g
where v.plate = '3D-101'
  and not exists (select 1 from vehicle_positions p where p.vehicle_id = v.id);

insert into vehicle_positions (company_id, vehicle_id, lat, lng, source, recorded_at)
select v.company_id, v.id,
       -38.3502 + (g * 0.02),
       -68.7801 - (g * 0.02),
       'simulation',
       now() - ((5 - g) * interval '10 minutes')
from vehicles v
cross join generate_series(0, 5) as g
where v.plate = 'AND-201'
  and not exists (select 1 from vehicle_positions p where p.vehicle_id = v.id);

-- ---------------------------------------------------------------------------
-- Control de stock: saldos por ubicación, ledger, conteos y series
-- ---------------------------------------------------------------------------
-- Reemplaza el modelo "items.stock es la verdad" por un ledger de doble
-- entrada. items.stock queda como caché del total y se mantiene desde
-- moveStock(); la verdad son los saldos por ubicación y estado.

-- Ubicación de respaldo para ítems sin ubicación asignada.
insert into locations (company_id, code, name, kind, sector)
select c.id, 'SIN-UBIC', 'Sin ubicación asignada', 'area', 'recepcion'
from companies c
where not exists (
  select 1 from locations l
  where l.company_id = c.id and l.code = 'SIN-UBIC'
);

create table if not exists inventory_balances (
  company_id uuid not null references companies (id),
  item_id uuid not null references items (id) on delete cascade,
  location_id uuid not null references locations (id),
  -- available: disponible para usar
  -- reserved: comprometido con un pedido
  -- in_transit: en un camión, todavía no recibido
  -- in_custody: en poder de otra empresa
  -- blocked: cuarentena / dañado / no vendible
  status text not null default 'available'
    check (status in ('available', 'reserved', 'in_transit', 'in_custody', 'blocked')),
  qty numeric(12, 3) not null default 0 check (qty >= 0),
  updated_at timestamptz not null default now(),
  primary key (company_id, item_id, location_id, status)
);

create index if not exists inventory_balances_location_idx
  on inventory_balances (company_id, location_id);

create table if not exists inventory_ledger (
  id bigserial primary key,
  company_id uuid not null references companies (id),
  item_id uuid not null references items (id) on delete cascade,
  qty numeric(12, 3) not null check (qty > 0),
  from_location_id uuid references locations (id),
  from_status text,
  to_location_id uuid references locations (id),
  to_status text,
  reason text,
  -- manual | movement | transfer | count | unit
  ref_type text,
  ref_id text,
  created_by text,
  created_at timestamptz not null default now()
);

create index if not exists inventory_ledger_company_time_idx
  on inventory_ledger (company_id, created_at desc);
create index if not exists inventory_ledger_item_idx
  on inventory_ledger (item_id, created_at desc);

-- Backfill: el stock actual de cada ítem pasa a un saldo 'available' en su
-- ubicación (o en SIN-UBIC). Idempotente: no pisa saldos ya existentes.
insert into inventory_balances (company_id, item_id, location_id, status, qty)
select i.company_id,
       i.id,
       coalesce(i.location_id, l.id),
       'available',
       i.stock
from items i
join locations l
  on l.company_id = i.company_id and l.code = 'SIN-UBIC'
where i.stock > 0
on conflict (company_id, item_id, location_id, status) do nothing;

create table if not exists count_sessions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id),
  status text not null default 'open' check (status in ('open', 'closed')),
  location_id uuid references locations (id),
  started_by text,
  started_at timestamptz not null default now(),
  closed_at timestamptz,
  notes text
);

create index if not exists count_sessions_company_idx
  on count_sessions (company_id, started_at desc);

create table if not exists count_lines (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references count_sessions (id) on delete cascade,
  item_id uuid not null references items (id),
  location_id uuid not null references locations (id),
  expected_qty numeric(12, 3) not null default 0,
  counted_qty numeric(12, 3) check (counted_qty >= 0),
  variance numeric(12, 3),
  reason text check (reason in (
    'recepcion',
    'picking',
    'dano',
    'robo',
    'transferencia_no_registrada',
    'unidad_de_medida',
    'otro'
  )),
  created_at timestamptz not null default now(),
  unique (session_id, item_id, location_id)
);

create index if not exists count_lines_session_idx
  on count_lines (session_id);

create table if not exists stock_units (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id),
  item_id uuid not null references items (id) on delete cascade,
  serial text not null,
  location_id uuid references locations (id),
  -- in_stock | in_transit | consumed | lost | maintenance
  status text not null default 'in_stock'
    check (status in ('in_stock', 'in_transit', 'consumed', 'lost', 'maintenance')),
  notes text,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (company_id, item_id, serial)
);

create index if not exists stock_units_item_idx on stock_units (item_id);
create index if not exists stock_units_company_idx on stock_units (company_id);

-- ---------------------------------------------------------------------------
-- Cadena de custodia: transferencias con evidencia y responsables
-- ---------------------------------------------------------------------------
-- Una transferencia es el documento que une el movimiento físico con la
-- responsabilidad. Arranca en 'draft', pasa a 'in_transit' al cargar con
-- evidencia y termina en 'received' o 'disputed'. Los eventos son append-only
-- y se encadenan por hash para que el registro sirva en un reclamo.

create table if not exists custody_transfers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id),
  code text not null,
  reference text,
  order_id uuid references orders (id),
  vehicle_id uuid references vehicles (id),
  from_location_id uuid not null references locations (id),
  to_location_id uuid not null references locations (id),
  driver_name text not null,
  driver_user_id text,
  seal text,
  status text not null default 'draft'
    check (status in ('draft', 'in_transit', 'received', 'disputed')),
  custodian_user_id text,
  custodian_name text,
  notes text,
  created_by text,
  created_at timestamptz not null default now(),
  dispatched_at timestamptz,
  received_at timestamptz,
  dispute_reason text,
  unique (company_id, code)
);

create index if not exists custody_transfers_company_idx
  on custody_transfers (company_id, created_at desc);
create index if not exists custody_transfers_status_idx
  on custody_transfers (company_id, status);

create table if not exists custody_lines (
  id uuid primary key default gen_random_uuid(),
  transfer_id uuid not null references custody_transfers (id) on delete cascade,
  item_id uuid not null references items (id),
  scan_code text not null,
  qty numeric(12, 3) not null check (qty > 0),
  loaded_qty numeric(12, 3),
  received_qty numeric(12, 3),
  variance numeric(12, 3),
  created_at timestamptz not null default now(),
  unique (transfer_id, scan_code)
);

create index if not exists custody_lines_transfer_idx
  on custody_lines (transfer_id);

create table if not exists custody_events (
  id bigserial primary key,
  company_id uuid not null references companies (id),
  transfer_id uuid not null references custody_transfers (id) on delete cascade,
  action text not null check (action in ('load', 'receive', 'dispute')),
  actor_user_id text,
  actor_name text,
  actor_role text,
  counterpart_name text,
  lat numeric(9, 6),
  lng numeric(9, 6),
  accuracy_m numeric(8, 2),
  distance_m numeric(10, 2),
  geofence_ok boolean,
  geofence_override_reason text,
  photo_data_url text,
  signature_data_url text,
  scan_summary text,
  notes text,
  prev_hash text,
  hash text not null,
  created_at timestamptz not null default now()
);

create index if not exists custody_events_transfer_idx
  on custody_events (transfer_id, id);

-- ---------------------------------------------------------------------------
-- Renombre VMB -> 3D y bootstrap del administrador de plataforma
-- ---------------------------------------------------------------------------

update stock_movements
   set created_by = 'demo@3d.local'
 where created_by = 'demo@vmb.local';

update companies
   set plan_image_url = '/plano-3d.svg'
 where plan_image_url = '/plano-vmb.svg';

-- El rol de plataforma vive en Neon Auth. `admin` gestiona usuarios y
-- empresas; `user` es un usuario empresa. Promovemos la cuenta del equipo
-- una sola vez, si existe.
update neon_auth."user"
   set role = 'admin'
 where email in (
         'guillef33@gmail.com',
         'javierdicamillo@gmail.com',
         'matiasoseroff@gmail.com'
       )
   and role is distinct from 'admin';

-- ---------------------------------------------------------------------------
-- Compliance: documentos, requisitos, gate y remito digital
-- ---------------------------------------------------------------------------
-- Sprint 1: LEG-01 (motor de requisitos), LEG-02 (vault documental),
-- LEG-03 (gate de despacho), DAT-02 (storage abstraction) y FIS-01 (remito).
-- Las reglas viven en datos versionados; no se hardcodean en el código.

alter table companies add column if not exists cuit text;
alter table companies add column if not exists address text;

create table if not exists document_types (
  code text primary key,
  name text not null,
  scope text not null check (scope in ('company', 'vehicle', 'person', 'cargo')),
  default_severity text not null default 'B' check (default_severity in ('B', 'W', 'I')),
  requires_expiry boolean not null default true,
  is_sensitive boolean not null default false,
  legal_source text,
  created_at timestamptz not null default now()
);

insert into document_types
  (code, name, scope, default_severity, requires_expiry, is_sensitive, legal_source)
values
  ('arca_constancia', 'Constancia de inscripción ARCA', 'company', 'B', true, false, 'ARCA'),
  ('ride', 'RIdE — Registro Informático de Empleadores', 'company', 'B', true, false, 'Ley 3468 / Decreto 984/2025'),
  ('registro_hidrocarburos', 'Registro Provincial de Empresas Hidrocarburíferas', 'company', 'B', true, false, 'Decreto 1342/2015 / Res. 138/2025'),
  ('compre_neuquino', 'Compre Neuquino', 'company', 'W', true, false, 'Ley 3338'),
  ('art', 'ART con cláusula de no repetición', 'company', 'B', true, false, 'Ley 24.557 / contractual'),
  ('seguro_vida', 'Seguro de vida obligatorio', 'company', 'B', true, false, 'Decreto 1567/74'),
  ('rc_auto', 'Responsabilidad civil automotor', 'company', 'B', true, false, 'Ley 24.449'),
  ('seguro_ambiental', 'Seguro ambiental', 'company', 'B', true, false, 'Ley 25.675 art. 22'),
  ('f931', 'F931 y nómina', 'company', 'B', true, false, 'Laboral'),
  ('cct', 'Declaración de CCT', 'company', 'W', false, false, 'CCT 644/12 / 40/89 / 545/08'),
  ('rto_vtv', 'RTO / VTV', 'vehicle', 'B', true, false, 'Ley 24.449'),
  ('habilitacion_peligrosas', 'Habilitación para mercancías peligrosas', 'vehicle', 'B', true, false, 'Res. 64/2022'),
  ('licencia_profesional', 'Licencia profesional C/D/E', 'person', 'B', true, false, 'Ley 24.449'),
  ('psicofisico', 'Certificado psicofísico', 'person', 'B', true, false, 'Provincial'),
  ('ansv_peligrosas', 'Certificado ANSV para mercancías peligrosas', 'person', 'B', true, false, 'ANSV'),
  ('apto_medico', 'Apto médico', 'person', 'B', true, true, 'Provincial / operador'),
  ('induccion', 'Inducción de seguridad', 'person', 'B', true, false, 'Operador'),
  ('epp', 'Entrega de EPP', 'person', 'B', true, false, 'Res. 299/2011 / operador'),
  ('mtr', 'MTR / certificado de calidad', 'cargo', 'B', true, false, 'API / IRAM / operador'),
  ('msds', 'FDS / MSDS', 'cargo', 'B', true, false, 'SGA / Res. 64/2022'),
  ('ficha_emergencia', 'Ficha de Emergencia MERCOSUR', 'cargo', 'B', true, false, 'Res. 64/2022'),
  ('remito_cai', 'Remito digital con CAI', 'cargo', 'B', false, false, 'RG 5678/2025'),
  ('guia_mineral', 'Guía de Mineral', 'cargo', 'B', true, false, 'Provincial'),
  ('mere', 'MERE — Manifiesto Electrónico de Residuos Especiales', 'cargo', 'B', false, false, 'Ley 1875 / Decreto 2263/2015'),
  ('seguro_carga', 'Seguro de carga', 'cargo', 'W', true, false, 'Contractual')
on conflict (code) do nothing;

create table if not exists rule_sets (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  name text not null,
  version integer not null default 1,
  status text not null default 'active' check (status in ('draft', 'active', 'archived')),
  effective_from date not null default current_date,
  source text,
  legal_review text not null default 'pending' check (legal_review in ('pending', 'reviewed', 'rejected')),
  notes text,
  created_by text,
  created_at timestamptz not null default now(),
  unique (company_id, name, version)
);

create table if not exists requirements (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  rule_set_id uuid not null references rule_sets (id) on delete cascade,
  operator_name text,
  site_id uuid references sites (id),
  service_type text,
  cargo_type text,
  document_type_code text not null references document_types (code),
  severity text not null default 'B' check (severity in ('B', 'W', 'I')),
  valid_window_days integer not null default 30 check (valid_window_days >= 0),
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists requirements_company_idx
  on requirements (company_id, operator_name, cargo_type);
create index if not exists requirements_rule_set_idx
  on requirements (rule_set_id);

-- Archivos: abstracción de storage. El driver del piloto vive en Postgres
-- para funcionar en Vercel sin credenciales externas; la interfaz permite
-- cambiar a S3/R2 sin tocar el dominio.
create table if not exists app_files (
  key uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  file_name text not null,
  mime_type text not null,
  size_bytes integer not null check (size_bytes > 0),
  sha256 text not null,
  data bytea not null,
  created_by text,
  created_at timestamptz not null default now()
);

create index if not exists app_files_company_idx on app_files (company_id);

create table if not exists documents (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  document_type_code text not null references document_types (code),
  scope_type text not null check (scope_type in ('company', 'vehicle', 'person', 'cargo')),
  scope_id text not null,
  scope_label text,
  issuer text,
  document_number text,
  valid_from date,
  valid_to date,
  file_key uuid references app_files (key),
  file_name text,
  mime_type text,
  size_bytes integer,
  sha256 text,
  status text not null default 'active' check (status in ('pending', 'active', 'rejected', 'deleted')),
  verified_by text,
  verified_at timestamptz,
  notes text,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists documents_company_idx
  on documents (company_id, document_type_code);
create index if not exists documents_scope_idx
  on documents (company_id, scope_type, scope_id);
create index if not exists documents_valid_to_idx
  on documents (company_id, valid_to);

create table if not exists document_events (
  id bigserial primary key,
  company_id uuid not null references companies (id) on delete cascade,
  document_id uuid not null references documents (id) on delete cascade,
  action text not null check (action in ('created', 'verified', 'rejected', 'deleted', 'updated')),
  actor_user_id text,
  actor_email text,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists dispatch_checks (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  vehicle_id uuid references vehicles (id),
  driver_name text,
  driver_document text,
  cargo_type text,
  origin_site_id uuid references sites (id),
  destination_site_id uuid references sites (id),
  result text not null check (result in ('ready', 'warning', 'blocked')),
  reasons jsonb not null default '[]'::jsonb,
  snapshot jsonb not null default '{}'::jsonb,
  override_reason text,
  checked_by text,
  created_at timestamptz not null default now()
);

create index if not exists dispatch_checks_company_idx
  on dispatch_checks (company_id, created_at desc);

create table if not exists cai_ranges (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  point_of_sale integer not null check (point_of_sale > 0),
  cai text not null,
  valid_from date not null,
  valid_to date not null,
  next_number integer not null default 1 check (next_number > 0),
  end_number integer not null check (end_number >= next_number),
  status text not null default 'active' check (status in ('active', 'exhausted', 'expired', 'disabled')),
  created_at timestamptz not null default now(),
  unique (company_id, point_of_sale, cai)
);

create table if not exists remitos (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  cai_range_id uuid not null references cai_ranges (id),
  code text not null,
  point_of_sale integer not null,
  number integer not null,
  cai text not null,
  issued_at timestamptz not null default now(),
  receiver_name text not null,
  receiver_doc text,
  origin text not null,
  destination text not null,
  cargo text not null,
  qty numeric(12, 3) not null check (qty > 0),
  unit text not null default 'unidad',
  vehicle_plate text,
  driver_name text,
  status text not null default 'issued' check (status in ('issued', 'void')),
  qr_payload text not null,
  created_by text,
  created_at timestamptz not null default now(),
  unique (company_id, code),
  unique (company_id, point_of_sale, number)
);

create index if not exists remitos_company_idx
  on remitos (company_id, issued_at desc);

-- Seed: un rule set base por empresa y un rango de CAI de demo.
do $$
declare
  c record;
  rs_id uuid;
begin
  for c in select id from companies loop
    select id into rs_id
      from rule_sets
     where company_id = c.id and name = 'Base Neuquén 2026' and version = 1;

    if rs_id is null then
      insert into rule_sets
        (company_id, name, version, status, effective_from, source, legal_review, notes)
      values
        (c.id, 'Base Neuquén 2026', 1, 'active', current_date,
         'Memo compliance 2026', 'pending',
         'Matriz mínima para operar en Neuquén')
      returning id into rs_id;
    end if;

    insert into requirements
      (company_id, rule_set_id, operator_name, service_type, cargo_type,
       document_type_code, severity)
    select c.id, rs_id, null, null, null, dt.code, dt.default_severity
      from document_types dt
     where dt.code in (
       'ride', 'registro_hidrocarburos', 'art', 'seguro_vida', 'rc_auto',
       'licencia_profesional', 'rto_vtv', 'apto_medico', 'induccion', 'epp',
       'remito_cai', 'msds', 'ficha_emergencia'
     )
       and not exists (
         select 1 from requirements r
          where r.rule_set_id = rs_id and r.document_type_code = dt.code
       );
  end loop;
end $$;

insert into cai_ranges
  (company_id, point_of_sale, cai, valid_from, valid_to, next_number, end_number, status)
select c.id, 1, '12345678901234', '2026-01-01', '2027-12-31', 1, 1000, 'active'
  from companies c
 where not exists (
   select 1 from cai_ranges r
    where r.company_id = c.id and r.point_of_sale = 1 and r.cai = '12345678901234'
 );

-- RLS: las tablas nuevas se fuerzan a nivel de base. La app setea
-- `app.company_id` por transacción con withTenant(); si falta, no devuelve
-- filas en lugar de filtrar datos de otra empresa.
do $$
declare
  t text;
begin
  foreach t in array array[
    'rule_sets', 'requirements', 'app_files', 'documents',
    'document_events', 'dispatch_checks', 'cai_ranges', 'remitos'
  ] loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
    execute format('drop policy if exists %I on %I', t || '_tenant', t);
    execute format(
      'create policy %I on %I using (company_id = nullif(current_setting(''app.company_id'', true), '''')::uuid) with check (company_id = nullif(current_setting(''app.company_id'', true), '''')::uuid)',
      t || '_tenant', t
    );
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Viajes, field ticket y standby: el objeto que une el spine
-- ---------------------------------------------------------------------------
-- Un viaje es el documento operativo que conecta el gate, el remito, la
-- custodia y el field ticket. Sin viaje, cada módulo es una isla.

create table if not exists trips (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  code text not null,
  operator_name text,
  service_type text,
  status text not null default 'draft'
    check (status in ('draft', 'docs_pending', 'ready', 'dispatched', 'received', 'closed', 'disputed')),
  vehicle_id uuid references vehicles (id),
  driver_name text,
  driver_document text,
  cargo_type text,
  cargo_description text,
  qty numeric(12, 3) check (qty is null or qty > 0),
  unit text not null default 'unidad',
  origin_site_id uuid references sites (id),
  destination_site_id uuid references sites (id),
  dispatch_check_id uuid references dispatch_checks (id),
  scheduled_for timestamptz,
  dispatched_at timestamptz,
  received_at timestamptz,
  closed_at timestamptz,
  notes text,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, code)
);

alter table trips add column if not exists dispatched_at timestamptz;
alter table trips add column if not exists received_at timestamptz;
alter table trips add column if not exists closed_at timestamptz;

create index if not exists trips_company_idx
  on trips (company_id, created_at desc);
create index if not exists trips_status_idx
  on trips (company_id, status);

alter table remitos
  add column if not exists trip_id uuid references trips (id);
create index if not exists remitos_trip_idx on remitos (trip_id);

alter table custody_transfers
  add column if not exists trip_id uuid references trips (id);
create index if not exists custody_transfers_trip_idx on custody_transfers (trip_id);

-- Override auditado del gate: el resultado original no se reescribe.
alter table dispatch_checks
  add column if not exists override_reason text;
alter table dispatch_checks
  add column if not exists overridden_by text;
alter table dispatch_checks
  add column if not exists overridden_at timestamptz;

create table if not exists field_tickets (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  trip_id uuid not null references trips (id) on delete cascade,
  code text not null,
  status text not null default 'draft'
    check (status in ('draft', 'submitted', 'accepted', 'disputed', 'invoiced')),
  service_type text,
  started_at timestamptz,
  ended_at timestamptz,
  receiver_name text,
  receiver_doc text,
  receiver_role text,
  photo_data_url text,
  signature_data_url text,
  lat numeric(9, 6),
  lng numeric(9, 6),
  accuracy_m numeric(8, 2),
  hash text,
  notes text,
  approved_by text,
  approved_at timestamptz,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, code)
);

create index if not exists field_tickets_company_idx
  on field_tickets (company_id, created_at desc);
create index if not exists field_tickets_trip_idx
  on field_tickets (trip_id);

create table if not exists field_ticket_lines (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references field_tickets (id) on delete cascade,
  description text not null,
  qty numeric(12, 3) not null check (qty > 0),
  unit text not null default 'unidad',
  unit_price numeric(14, 2) not null default 0 check (unit_price >= 0),
  created_at timestamptz not null default now()
);

create index if not exists field_ticket_lines_ticket_idx
  on field_ticket_lines (ticket_id);

create table if not exists standby_intervals (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references field_tickets (id) on delete cascade,
  started_at timestamptz not null,
  ended_at timestamptz not null,
  minutes integer not null check (minutes > 0),
  reason text,
  rate numeric(14, 2) not null default 0 check (rate >= 0),
  created_at timestamptz not null default now(),
  check (ended_at > started_at)
);

create index if not exists standby_intervals_ticket_idx
  on standby_intervals (ticket_id);

-- Proyección pública del remito para el QR. Vive fuera de RLS a propósito:
-- solo expone los campos que ya están impresos en el documento de traslado.
create table if not exists remito_verifications (
  code text primary key,
  company_id uuid not null references companies (id) on delete cascade,
  company_name text not null,
  company_cuit text,
  issued_at timestamptz not null,
  receiver_name text not null,
  origin text not null,
  destination text not null,
  cargo text not null,
  qty numeric(12, 3) not null,
  unit text not null,
  vehicle_plate text,
  cai text not null,
  point_of_sale integer not null,
  number integer not null,
  status text not null default 'issued',
  hash text not null,
  created_at timestamptz not null default now()
);

-- RLS para las tablas nuevas con company_id.
do $$
declare
  t text;
begin
  foreach t in array array['trips', 'field_tickets'] loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
    execute format('drop policy if exists %I on %I', t || '_tenant', t);
    execute format(
      'create policy %I on %I using (company_id = nullif(current_setting(''app.company_id'', true), '''')::uuid) with check (company_id = nullif(current_setting(''app.company_id'', true), '''')::uuid)',
      t || '_tenant', t
    );
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Centro de distribución: recepción multicanal, consolidación y packing
-- ---------------------------------------------------------------------------
-- Flujo demo:
--   1. Llegan pedidos por mail, WhatsApp, portal, teléfono y planilla.
--   2. El bot normaliza líneas y consolida duplicados en una orden maestra.
--   3. Reserva stock real (available -> reserved) y arma pallets.
--   4. Entrega el manifiesto al transportista.
-- El reset revierte las reservas y vuelve los mensajes a 'pending'.

alter table items add column if not exists weight_kg numeric(10, 3) not null default 0
  check (weight_kg >= 0);

create table if not exists dc_intake_messages (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  channel text not null check (channel in ('email', 'whatsapp', 'portal', 'phone', 'csv')),
  sender text not null,
  external_ref text not null,
  raw_text text not null,
  customer text not null,
  destination text not null,
  -- Mismo request_key = el mismo pedido visto en otro canal (se deduplica).
  request_key text not null default '',
  -- Líneas ya normalizadas por el conector de cada canal.
  lines jsonb not null default '[]'::jsonb,
  priority_hint smallint not null default 3 check (priority_hint between 1 and 3),
  due_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending', 'processed')),
  dedupe_key text not null,
  received_at timestamptz not null default now(),
  unique (company_id, dedupe_key)
);

alter table dc_intake_messages add column if not exists request_key text not null default '';

create index if not exists dc_intake_status_idx
  on dc_intake_messages (company_id, status, received_at);

create table if not exists dc_orders (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  code text not null,
  customer text not null,
  destination text not null,
  priority smallint not null check (priority between 1 and 3),
  due_at timestamptz not null,
  status text not null default 'ready'
    check (status in ('draft', 'picking', 'ready', 'dispatched')),
  source_count integer not null default 0,
  line_count integer not null default 0,
  total_units numeric(12, 3) not null default 0,
  total_weight_kg numeric(12, 3) not null default 0,
  carrier text,
  created_at timestamptz not null default now(),
  unique (company_id, code)
);

create table if not exists dc_order_lines (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references dc_orders (id) on delete cascade,
  item_id uuid not null references items (id),
  sku text not null,
  name text not null,
  qty numeric(12, 3) not null check (qty > 0),
  unit_weight_kg numeric(12, 3) not null default 0,
  short_qty numeric(12, 3) not null default 0,
  -- [{ "locationId": "...", "qty": 10 }] para poder revertir la reserva.
  allocs jsonb not null default '[]'::jsonb
);

create index if not exists dc_order_lines_order_idx on dc_order_lines (order_id);

create table if not exists dc_pallets (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references dc_orders (id) on delete cascade,
  code text not null,
  units numeric(12, 3) not null default 0,
  weight_kg numeric(12, 3) not null default 0,
  carrier text,
  status text not null default 'packed'
    check (status in ('packed', 'loaded', 'dispatched')),
  created_at timestamptz not null default now(),
  unique (order_id, code)
);

create table if not exists dc_pallet_lines (
  id uuid primary key default gen_random_uuid(),
  pallet_id uuid not null references dc_pallets (id) on delete cascade,
  sku text not null,
  name text not null,
  qty numeric(12, 3) not null check (qty > 0)
);

create table if not exists dc_bot_runs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references companies (id) on delete cascade,
  order_id uuid references dc_orders (id) on delete set null,
  status text not null default 'ok' check (status in ('ok', 'error')),
  message_count integer not null default 0,
  line_count integer not null default 0,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  duration_ms integer
);

create table if not exists dc_bot_steps (
  id bigserial primary key,
  run_id uuid not null references dc_bot_runs (id) on delete cascade,
  step_no integer not null,
  name text not null,
  detail text not null,
  duration_ms integer not null default 0
);

create index if not exists dc_bot_steps_run_idx on dc_bot_steps (run_id, step_no);

-- Pesos unitarios para el packing del lote demo. 0 = sin dato.
update items set weight_kg = v.weight
from (values
  ('FIL-010', 1.2),
  ('VAL-002', 3.5),
  ('EPP-GUA', 0.15),
  ('BRI-150', 2.8),
  ('ROD-6205', 0.12),
  ('EPP-CAS', 0.4),
  ('ACE-HYD', 0.9),
  ('MOT-5HP', 45.0)
) as v(sku, weight)
where items.sku = v.sku and items.weight_kg = 0;

-- Lote demo: cinco mensajes de cinco canales, dos de ellos con el mismo
-- pedido (mail y portal). La consolidación debe dejar una sola orden.
insert into dc_intake_messages (
  company_id, channel, sender, external_ref, raw_text, customer, destination,
  request_key, lines, priority_hint, due_at, dedupe_key, received_at
)
select
  c.id,
  m.channel,
  m.sender,
  m.external_ref,
  m.raw_text,
  'Petróleo Andino S.A.',
  'Base Añelo',
  m.request_key,
  m.lines::jsonb,
  m.priority_hint,
  date_trunc('day', now()) + interval '6 days' + interval '11 hours',
  m.dedupe_key,
  now() - m.age
from companies c
cross join (values
  ('email', 'Compras · Petróleo Andino', 'MAIL-4471',
   'Hola, para la parada de la bomba 3 necesitamos el martes a las 8 en Base Añelo: 10 filtros de 10 micras y 4 válvulas de bola de 2". Confirmar disponibilidad.',
   'REQ-ANDINO-01',
   '[{"sku":"FIL-010","qty":10},{"sku":"VAL-002","qty":4}]',
   1, 'MAIL-4471', interval '3 hours'),
  ('whatsapp', 'Marcelo · Petróleo Andino', 'WA-9912',
   'Sumá al pedido de Añelo 2 cajas de guantes anticorte (24 pares) y 6 bridas de 6". Si no llegás, avisame.',
   'REQ-ANDINO-02',
   '[{"sku":"EPP-GUA","qty":24},{"sku":"BRI-150","qty":6}]',
   1, 'WA-9912', interval '2 hours 40 minutes'),
  ('portal', 'Portal de proveedores · OC-88231', 'POR-208',
   'Orden de compra OC-88231: filtros 10 micras x10, válvulas de bola 2" x4, rodamiento 6205 x6 y 2 motores de 5 HP.',
   'REQ-ANDINO-01',
   '[{"sku":"FIL-010","qty":10},{"sku":"VAL-002","qty":4},{"sku":"ROD-6205","qty":6},{"sku":"MOT-5HP","qty":2}]',
   1, 'POR-208', interval '1 hour 50 minutes'),
  ('phone', 'Guardia de operaciones', 'CALL-114',
   'Llamó Andino: agregan 4 cascos y confirman la entrega del martes a las 8 en Añelo. Que no falte nada.',
   'REQ-ANDINO-03',
   '[{"sku":"EPP-CAS","qty":4}]',
   2, 'CALL-114', interval '55 minutes'),
  ('csv', 'Administración · Petróleo Andino', 'CSV-77',
   'Planilla de reposición semanal: aceite hidráulico ISO 68 40 litros y 12 pares de guantes anticorte.',
   'REQ-ANDINO-04',
   '[{"sku":"ACE-HYD","qty":40},{"sku":"EPP-GUA","qty":12}]',
   2, 'CSV-77', interval '20 minutes')
) as m(channel, sender, external_ref, raw_text, request_key, lines, priority_hint, dedupe_key, age)
where c.slug = '3d'
  and not exists (
    select 1 from dc_intake_messages where company_id = c.id
  );

-- Backfill de request_key para bases que ya tenían el lote sembrado.
update dc_intake_messages m
   set request_key = v.request_key
  from (values
    ('MAIL-4471', 'REQ-ANDINO-01'),
    ('POR-208', 'REQ-ANDINO-01'),
    ('WA-9912', 'REQ-ANDINO-02'),
    ('CALL-114', 'REQ-ANDINO-03'),
    ('CSV-77', 'REQ-ANDINO-04')
  ) as v(dedupe_key, request_key)
 where m.dedupe_key = v.dedupe_key
   and m.request_key = '';

-- Centro de distribución en el Parque Industrial Capital: lote industrial 12
-- del sector 1 (CAD 2F05), donde se implanta la planta 3D de
-- /plantas/supply-petrolero. Las ubicaciones existentes no se mueven: la
-- geocerca de custodia sigue usando el sitio Neuquén.
insert into sites (company_id, name, kind, lat, lng)
select c.id, 'Centro de distribución PIC', 'deposito', -38.844134, -68.195691
  from companies c
 where c.slug = '3d'
on conflict (company_id, name) do nothing;
