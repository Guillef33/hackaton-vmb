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

insert into shipments (tracking_code, origin, destination, status, cargo)
values
  ('VMB-DEMO001', 'Neuquén', 'Añelo', 'in_transit', 'Repuestos de bombeo'),
  ('VMB-DEMO002', 'Añelo', 'Rincón de los Sauces', 'pending', 'Herramientas de perforación'),
  ('VMB-DEMO003', 'Zapala', 'Neuquén', 'delivered', 'Insumos de catering')
on conflict (tracking_code) do nothing;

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
-- Datos de ejemplo
-- ---------------------------------------------------------------------------

insert into sites (name, kind, lat, lng)
values
  ('Neuquén', 'base', -38.951600, -68.059100),
  ('Añelo', 'base', -38.354100, -68.787600),
  ('Rincón de los Sauces', 'yacimiento', -37.389700, -68.920600),
  ('Zapala', 'planta', -38.899200, -70.054400),
  ('Cutral Có', 'deposito', -38.934200, -69.230600)
on conflict (name) do nothing;

-- Completar coordenadas en bases que ya existían.
update sites set lat = -38.951600, lng = -68.059100 where name = 'Neuquén' and (lat is null or lng is null);
update sites set lat = -38.354100, lng = -68.787600 where name = 'Añelo' and (lat is null or lng is null);
update sites set lat = -37.389700, lng = -68.920600 where name = 'Rincón de los Sauces' and (lat is null or lng is null);
update sites set lat = -38.899200, lng = -70.054400 where name = 'Zapala' and (lat is null or lng is null);
update sites set lat = -38.934200, lng = -69.230600 where name = 'Cutral Có' and (lat is null or lng is null);

insert into vehicles (plate, capacity_tons, current_site_id, status, last_lat, last_lng, last_seen_at)
values
  ('VMB-101', 30, (select id from sites where name = 'Neuquén'), 'available', -38.945900, -68.052400, now()),
  ('VMB-102', 25, (select id from sites where name = 'Añelo'), 'on_route', -38.349800, -68.781200, now()),
  ('VMB-103', 18, (select id from sites where name = 'Rincón de los Sauces'), 'available', -37.386100, -68.915400, now())
on conflict (plate) do nothing;

update vehicles set last_lat = -38.945900, last_lng = -68.052400, last_seen_at = now() where plate = 'VMB-101' and last_lat is null;
update vehicles set last_lat = -38.349800, last_lng = -68.781200, last_seen_at = now() where plate = 'VMB-102' and last_lat is null;
update vehicles set last_lat = -37.386100, last_lng = -68.915400, last_seen_at = now() where plate = 'VMB-103' and last_lat is null;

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
where o.code = 'PED-001' and v.plate = 'VMB-101'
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
where o.code = 'PED-002' and v.plate = 'VMB-102'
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
where o.code = 'PED-003' and v.plate = 'VMB-103'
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
