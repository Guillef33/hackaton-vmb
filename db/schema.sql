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
