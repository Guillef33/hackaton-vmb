-- Demo seed for the compliance + trips spine.
-- Run with: npm run db:seed-demo
--
-- Objetivo: que la demo arranque con un tenant creíble y los cuatro estados
-- que hay que mostrar (listo, bloqueado, advertencia, excepción auditada).
--
-- Es idempotente: se puede correr las veces que haga falta.
-- No usar en producción con datos reales de clientes.

do $$
declare
  v_company uuid;
begin
  select id into v_company from companies where slug = '3d';
  if v_company is null then
    raise exception 'Falta la empresa demo con slug 3d. Corré npm run db:migrate primero.';
  end if;
  raise notice 'Sembrando demo en company %', v_company;
end $$;

-- Datos fiscales del tenant demo (el remito los imprime).
update companies
   set cuit = coalesce(cuit, '30-71234567-9'),
       address = coalesce(address, 'Parque Industrial Neuquén, Neuquén')
 where slug = '3d';

-- ---------------------------------------------------------------------------
-- Rule sets por operadora
-- ---------------------------------------------------------------------------

insert into rule_sets
  (company_id, name, version, status, effective_from, source, legal_review, notes)
select c.id, v.name, 1, 'active', current_date,
       'Memo compliance 2026', 'reviewed', v.notes
  from companies c
 cross join (values
   ('YPF 2026', 'Requisitos declarados por YPF para contratistas en la cuenca'),
   ('PAE 2026', 'Requisitos declarados por Pan American Energy'),
   ('Vista 2026', 'Requisitos declarados por Vista Energy'),
   ('Tecpetrol 2026', 'Requisitos declarados por Tecpetrol')
 ) as v(name, notes)
 where c.slug = '3d'
   and not exists (
     select 1 from rule_sets rs
      where rs.company_id = c.id and rs.name = v.name and rs.version = 1
   );

-- Diferencias por operadora sobre la base común.
insert into requirements
  (company_id, rule_set_id, operator_name, cargo_type, document_type_code,
   severity, valid_window_days, notes)
select c.id, rs.id, v.operator_name, v.cargo_type, v.code, v.severity, 30, v.notes
  from companies c
  join rule_sets rs on rs.company_id = c.id and rs.version = 1
 cross join (values
   ('YPF', null, 'compre_neuquino', 'W', 'Solo PyMEs certificadas'),
   ('PAE', null, 'seguro_ambiental', 'B', 'Exigencia ambiental de PAE'),
   ('PAE', null, 'f931', 'B', 'Nómina mensual vigente'),
   ('Vista', 'OCTG', 'mtr', 'B', 'Trazabilidad de colada para OCTG'),
   ('Tecpetrol', 'Cargas peligrosas', 'ansv_peligrosas', 'B', 'Certificado ANSV del chofer')
 ) as v(operator_name, cargo_type, code, severity, notes)
 where c.slug = '3d'
   and rs.name = v.operator_name || ' 2026'
   and not exists (
     select 1 from requirements r
      where r.rule_set_id = rs.id
        and r.document_type_code = v.code
        and r.operator_name = v.operator_name
   );

-- El remito lo emite la plataforma al despachar; no puede ser requisito previo
-- del gate. Se retira de la matriz base para que el flujo sea coherente.
delete from requirements r
 using rule_sets rs
 where r.rule_set_id = rs.id
   and rs.name = 'Base Neuquén 2026'
   and r.document_type_code = 'remito_cai';

-- ---------------------------------------------------------------------------
-- Legajo documental
-- ---------------------------------------------------------------------------

insert into documents
  (company_id, document_type_code, scope_type, scope_id, scope_label, issuer,
   document_number, valid_from, valid_to, status, verified_by, verified_at, sha256)
select s.company_id, s.code, s.scope_type, s.scope_id, s.label, s.issuer,
       s.document_number, current_date - 30, current_date + s.days, s.status,
       'demo@3d.local', now(), repeat(md5(s.code || s.scope_id), 2)
from (
  select c.id as company_id, v.code, v.scope_type,
         case v.scope_type
           when 'company' then c.id::text
           when 'vehicle' then (
             select ve.id::text from vehicles ve
              where ve.company_id = c.id and ve.plate = v.scope_ref
           )
           else v.scope_ref
         end as scope_id,
         coalesce(v.label, v.scope_ref) as label, v.issuer, v.document_number,
         v.days, v.status
    from companies c
   cross join (values
     ('arca_constancia', 'company', '3d', 'Constancia ARCA', 'ARCA', '30-71234567-9', 300, 'active'),
     ('ride', 'company', '3d', 'RIdE', 'Ministerio de Trabajo NQN', 'RIDE-2026-4471', 60, 'active'),
     ('registro_hidrocarburos', 'company', '3d', 'Registro Hidrocarburífero', 'Secretaría de Energía NQN', 'RH-2026-0912', 210, 'active'),
     ('art', 'company', '3d', 'ART con no repetición', 'Provincia ART', 'POL-771245', 120, 'active'),
     ('seguro_vida', 'company', '3d', 'Seguro de vida', 'San Cristóbal', 'SV-55231', 180, 'active'),
     ('rc_auto', 'company', '3d', 'RC automotor', 'Sancor', 'RC-99120', 90, 'active'),
     ('f931', 'company', '3d', 'F931 y nómina', 'ARCA', 'F931-11/2026', 24, 'active'),
     ('compre_neuquino', 'company', '3d', 'Compre Neuquino', 'Centro PyME-ADENEU', 'ENC-2026-1187', 60, 'active'),
     ('seguro_ambiental', 'company', '3d', 'Seguro ambiental', 'Río Uruguay', 'SA-2026-33', 150, 'active'),
     ('rto_vtv', 'vehicle', '3D-101', null, 'Vialidad NQN', 'RTO-101-2026', 240, 'active'),
     ('rto_vtv', 'vehicle', '3D-102', null, 'Vialidad NQN', 'RTO-102-2025', -8, 'active'),
     ('rto_vtv', 'vehicle', '3D-103', null, 'Vialidad NQN', 'RTO-103-2026', 65, 'active'),
     ('licencia_profesional', 'person', '30111222', 'Carlos Pérez', 'Dirección de Transporte', 'LIC-30111222', 300, 'active'),
     ('psicofisico', 'person', '30111222', 'Carlos Pérez', 'Centro Médico Añelo', 'PSI-30111222', 200, 'active'),
     ('apto_medico', 'person', '30111222', 'Carlos Pérez', 'Centro Médico Añelo', 'APT-30111222', 45, 'active'),
     ('induccion', 'person', '30111222', 'Carlos Pérez', 'YPF', 'IND-2026-55', 100, 'active'),
     ('epp', 'person', '30111222', 'Carlos Pérez', '3D', 'EPP-2026-77', 365, 'active'),
     ('licencia_profesional', 'person', '27888999', 'Lucía Fernández', 'Dirección de Transporte', 'LIC-27888999', -4, 'active'),
     ('psicofisico', 'person', '27888999', 'Lucía Fernández', 'Centro Médico Añelo', 'PSI-27888999', 190, 'active'),
     ('apto_medico', 'person', '27888999', 'Lucía Fernández', 'Centro Médico Añelo', 'APT-27888999', 60, 'active'),
     ('induccion', 'person', '27888999', 'Lucía Fernández', 'YPF', 'IND-2026-56', 100, 'active'),
     ('epp', 'person', '27888999', 'Lucía Fernández', '3D', 'EPP-2026-78', 365, 'active'),
     ('licencia_profesional', 'person', '33444555', 'Diego Sosa', 'Dirección de Transporte', 'LIC-33444555', 280, 'active'),
     ('psicofisico', 'person', '33444555', 'Diego Sosa', 'Centro Médico Añelo', 'PSI-33444555', 190, 'active'),
     ('apto_medico', 'person', '33444555', 'Diego Sosa', 'Centro Médico Añelo', 'APT-33444555', 90, 'active'),
     ('induccion', 'person', '33444555', 'Diego Sosa', 'PAE', 'IND-2026-57', 100, 'active'),
     ('epp', 'person', '33444555', 'Diego Sosa', '3D', 'EPP-2026-79', 365, 'active'),
     ('ansv_peligrosas', 'person', '33444555', 'Diego Sosa', 'ANSV', 'ANSV-33444555', 150, 'active'),
     ('msds', 'cargo', 'OCTG', 'OCTG', 'Fabricante', 'MSDS-OCTG', 200, 'active'),
     ('ficha_emergencia', 'cargo', 'OCTG', 'OCTG', 'Fabricante', 'FE-OCTG', 200, 'active'),
     ('mtr', 'cargo', 'OCTG', 'OCTG', 'Tenaris', 'MTR-COLADA-4471', 200, 'active'),
     ('msds', 'cargo', 'Cargas peligrosas', 'Cargas peligrosas', 'Fabricante', 'MSDS-PEL', 200, 'active'),
     ('ficha_emergencia', 'cargo', 'Cargas peligrosas', 'Cargas peligrosas', 'Fabricante', 'FE-PEL', 200, 'active'),
     ('seguro_carga', 'cargo', 'Cargas peligrosas', 'Cargas peligrosas', 'Sancor', 'SC-2026-14', 120, 'active')
   ) as v(code, scope_type, scope_ref, label, issuer, document_number, days, status)
   where c.slug = '3d'
) s
where s.scope_id is not null
  and not exists (
    select 1 from documents d
     where d.company_id = s.company_id
       and d.document_type_code = s.code
       and d.scope_type = s.scope_type
       and d.scope_id = s.scope_id
  );

-- Un documento pendiente, para mostrar el estado intermedio.
insert into documents
  (company_id, document_type_code, scope_type, scope_id, scope_label, issuer,
   document_number, valid_from, valid_to, status, sha256)
select c.id, 'psicofisico', 'person', '30111222', 'Carlos Pérez',
       'Centro Médico Añelo', 'PSI-2026-NUEVO', current_date - 2,
       current_date + 180, 'pending', repeat(md5('psicofisico30111222nuevo'), 2)
  from companies c
 where c.slug = '3d'
   and not exists (
     select 1 from documents d
      where d.company_id = c.id and d.document_number = 'PSI-2026-NUEVO'
   );

-- Reajuste idempotente de vigencias: el escenario "listo" no debe quedar en
-- advertencia por documentos del propio tenant demo.
update documents
   set valid_to = current_date + 60
 where document_number = 'RIDE-2026-4471'
   and valid_to < current_date + 45;

update documents
   set valid_to = current_date + 45
 where document_number = 'APT-30111222'
   and valid_to < current_date + 40;

-- ---------------------------------------------------------------------------
-- Controles de despacho
-- ---------------------------------------------------------------------------

insert into dispatch_checks
  (company_id, vehicle_id, driver_name, driver_document, cargo_type,
   origin_site_id, destination_site_id, result, reasons, snapshot, checked_by)
select c.id, v.id, 'Carlos Pérez', '30111222', 'OCTG',
       (select id from sites where company_id = c.id and name = 'Neuquén'),
       (select id from sites where company_id = c.id and name = 'Añelo'),
       'ready', '[]'::jsonb,
       jsonb_build_object('operator_name', 'YPF', 'demo', 'check-a'),
       'demo@3d.local'
  from companies c
  join vehicles v on v.company_id = c.id and v.plate = '3D-101'
 where c.slug = '3d'
   and not exists (
     select 1 from dispatch_checks dc
      where dc.company_id = c.id and dc.snapshot->>'demo' = 'check-a'
   );

insert into dispatch_checks
  (company_id, vehicle_id, driver_name, driver_document, cargo_type,
   origin_site_id, destination_site_id, result, reasons, snapshot, checked_by)
select c.id, v.id, 'Lucía Fernández', '27888999', 'OCTG',
       (select id from sites where company_id = c.id and name = 'Neuquén'),
       (select id from sites where company_id = c.id and name = 'Añelo'),
       'blocked',
       jsonb_build_array(
         jsonb_build_object(
           'requirement_id', 'demo-rto', 'document_type_code', 'rto_vtv',
           'name', 'RTO / VTV', 'severity', 'B', 'status', 'expired',
           'message', 'RTO / VTV vencido el ' || (current_date - 8)::text,
           'document_id', null, 'valid_to', (current_date - 8)::text
         ),
         jsonb_build_object(
           'requirement_id', 'demo-lic', 'document_type_code', 'licencia_profesional',
           'name', 'Licencia profesional C/D/E', 'severity', 'B',
           'status', 'expired',
           'message', 'Licencia profesional vencida el ' || (current_date - 4)::text,
           'document_id', null, 'valid_to', (current_date - 4)::text
         )
       ),
       jsonb_build_object('operator_name', 'YPF', 'demo', 'check-b'),
       'demo@3d.local'
  from companies c
  join vehicles v on v.company_id = c.id and v.plate = '3D-102'
 where c.slug = '3d'
   and not exists (
     select 1 from dispatch_checks dc
      where dc.company_id = c.id and dc.snapshot->>'demo' = 'check-b'
   );

insert into dispatch_checks
  (company_id, vehicle_id, driver_name, driver_document, cargo_type,
   origin_site_id, destination_site_id, result, reasons, snapshot, checked_by)
select c.id, v.id, 'Diego Sosa', '33444555', 'Cargas peligrosas',
       (select id from sites where company_id = c.id and name = 'Neuquén'),
       (select id from sites where company_id = c.id and name = 'Rincón de los Sauces'),
       'warning',
       jsonb_build_array(
         jsonb_build_object(
           'requirement_id', 'demo-f931', 'document_type_code', 'f931',
           'name', 'F931 y nómina', 'severity', 'B', 'status', 'expiring',
           'message', 'F931 y nómina vence el ' || (current_date + 24)::text,
           'document_id', null, 'valid_to', (current_date + 24)::text
         )
       ),
       jsonb_build_object('operator_name', 'PAE', 'demo', 'check-c'),
       'demo@3d.local'
  from companies c
  join vehicles v on v.company_id = c.id and v.plate = '3D-103'
 where c.slug = '3d'
   and not exists (
     select 1 from dispatch_checks dc
      where dc.company_id = c.id and dc.snapshot->>'demo' = 'check-c'
   );

insert into dispatch_checks
  (company_id, vehicle_id, driver_name, driver_document, cargo_type,
   origin_site_id, destination_site_id, result, reasons, snapshot,
   override_reason, overridden_by, overridden_at, checked_by)
select c.id, v.id, 'Lucía Fernández', '27888999', 'OCTG',
       (select id from sites where company_id = c.id and name = 'Neuquén'),
       (select id from sites where company_id = c.id and name = 'Añelo'),
       'blocked',
       jsonb_build_array(
         jsonb_build_object(
           'requirement_id', 'demo-lic', 'document_type_code', 'licencia_profesional',
           'name', 'Licencia profesional C/D/E', 'severity', 'B',
           'status', 'expired',
           'message', 'Licencia profesional vencida el ' || (current_date - 4)::text,
           'document_id', null, 'valid_to', (current_date - 4)::text
         )
       ),
       jsonb_build_object('operator_name', 'YPF', 'demo', 'check-d'),
       'Turno de fractura no se puede mover. Gerencia autoriza salida con chofer de reemplazo en destino.',
       'javierdicamillo@gmail.com', now() - interval '2 hours',
       'demo@3d.local'
  from companies c
  join vehicles v on v.company_id = c.id and v.plate = '3D-102'
 where c.slug = '3d'
   and not exists (
     select 1 from dispatch_checks dc
      where dc.company_id = c.id and dc.snapshot->>'demo' = 'check-d'
   );

-- ---------------------------------------------------------------------------
-- Viajes
-- ---------------------------------------------------------------------------

insert into trips
  (company_id, code, operator_name, service_type, status, vehicle_id,
   driver_name, driver_document, cargo_type, cargo_description, qty, unit,
   origin_site_id, destination_site_id, dispatch_check_id, scheduled_for,
   dispatched_at, received_at, closed_at, notes, created_by)
select c.id, 'V-0001', 'YPF', 'Transporte de casing', 'closed', v.id,
       'Carlos Pérez', '30111222', 'OCTG', 'Tubería de casing 9 5/8"', 20, 'unidad',
       (select id from sites where company_id = c.id and name = 'Neuquén'),
       (select id from sites where company_id = c.id and name = 'Añelo'),
       (select id from dispatch_checks where company_id = c.id and snapshot->>'demo' = 'check-a'),
       now() - interval '2 days', now() - interval '2 days',
       now() - interval '2 days' + interval '5 hours',
       now() - interval '1 day', 'Servicio concluido y conforme.', 'demo@3d.local'
  from companies c
  join vehicles v on v.company_id = c.id and v.plate = '3D-101'
 where c.slug = '3d'
   and not exists (select 1 from trips t where t.company_id = c.id and t.code = 'V-0001');

insert into trips
  (company_id, code, operator_name, service_type, status, vehicle_id,
   driver_name, driver_document, cargo_type, cargo_description, qty, unit,
   origin_site_id, destination_site_id, dispatch_check_id, scheduled_for,
   notes, created_by)
select c.id, 'V-0002', 'YPF', 'Transporte de casing', 'docs_pending', v.id,
       'Lucía Fernández', '27888999', 'OCTG', 'Tubería de casing 9 5/8"', 20, 'unidad',
       (select id from sites where company_id = c.id and name = 'Neuquén'),
       (select id from sites where company_id = c.id and name = 'Añelo'),
       (select id from dispatch_checks where company_id = c.id and snapshot->>'demo' = 'check-b'),
       now() + interval '3 hours',
       'Bloqueado: RTO y licencia vencidas.', 'demo@3d.local'
  from companies c
  join vehicles v on v.company_id = c.id and v.plate = '3D-102'
 where c.slug = '3d'
   and not exists (select 1 from trips t where t.company_id = c.id and t.code = 'V-0002');

insert into trips
  (company_id, code, operator_name, service_type, status, vehicle_id,
   driver_name, driver_document, cargo_type, cargo_description, qty, unit,
   origin_site_id, destination_site_id, dispatch_check_id, scheduled_for,
   notes, created_by)
select c.id, 'V-0003', 'PAE', 'Carga peligrosa', 'ready', v.id,
       'Diego Sosa', '33444555', 'Cargas peligrosas', 'Químico de fractura', 18, 'tonelada',
       (select id from sites where company_id = c.id and name = 'Neuquén'),
       (select id from sites where company_id = c.id and name = 'Rincón de los Sauces'),
       (select id from dispatch_checks where company_id = c.id and snapshot->>'demo' = 'check-c'),
       now() + interval '6 hours',
       'Despacha con advertencia: F931 por vencer.', 'demo@3d.local'
  from companies c
  join vehicles v on v.company_id = c.id and v.plate = '3D-103'
 where c.slug = '3d'
   and not exists (select 1 from trips t where t.company_id = c.id and t.code = 'V-0003');

insert into trips
  (company_id, code, operator_name, service_type, status, vehicle_id,
   driver_name, driver_document, cargo_type, cargo_description, qty, unit,
   origin_site_id, destination_site_id, dispatch_check_id, scheduled_for,
   dispatched_at, notes, created_by)
select c.id, 'V-0004', 'YPF', 'Transporte de casing', 'dispatched', v.id,
       'Lucía Fernández', '27888999', 'OCTG', 'Tubería de casing 9 5/8"', 20, 'unidad',
       (select id from sites where company_id = c.id and name = 'Neuquén'),
       (select id from sites where company_id = c.id and name = 'Añelo'),
       (select id from dispatch_checks where company_id = c.id and snapshot->>'demo' = 'check-d'),
       now() - interval '4 hours', now() - interval '3 hours',
       'Salió con excepción autorizada.', 'demo@3d.local'
  from companies c
  join vehicles v on v.company_id = c.id and v.plate = '3D-102'
 where c.slug = '3d'
   and not exists (select 1 from trips t where t.company_id = c.id and t.code = 'V-0004');

-- ---------------------------------------------------------------------------
-- Remitos + proyección pública del QR
-- ---------------------------------------------------------------------------

insert into remitos
  (company_id, cai_range_id, code, point_of_sale, number, cai, issued_at,
   receiver_name, receiver_doc, origin, destination, cargo, qty, unit,
   vehicle_plate, driver_name, status, qr_payload, created_by, trip_id)
select c.id, r.id, 'R-1-00000001', 1, 1, r.cai, now() - interval '2 days',
       'Lucía Fernández', '27888999', 'Base Neuquén', 'Añelo',
       'Tubería de casing 9 5/8"', 20, 'unidad', '3D-101', 'Carlos Pérez',
       'issued',
       jsonb_build_object('type', 'remito', 'code', 'R-1-00000001')::text,
       'demo@3d.local',
       (select id from trips where company_id = c.id and code = 'V-0001')
  from companies c
  join cai_ranges r on r.company_id = c.id and r.point_of_sale = 1
 where c.slug = '3d'
   and not exists (select 1 from remitos rm where rm.company_id = c.id and rm.code = 'R-1-00000001');

insert into remitos
  (company_id, cai_range_id, code, point_of_sale, number, cai, issued_at,
   receiver_name, receiver_doc, origin, destination, cargo, qty, unit,
   vehicle_plate, driver_name, status, qr_payload, created_by, trip_id)
select c.id, r.id, 'R-1-00000002', 1, 2, r.cai, now() - interval '3 hours',
       'Site supervisor Añelo', null, 'Base Neuquén', 'Añelo',
       'Tubería de casing 9 5/8"', 20, 'unidad', '3D-102', 'Lucía Fernández',
       'issued',
       jsonb_build_object('type', 'remito', 'code', 'R-1-00000002')::text,
       'demo@3d.local',
       (select id from trips where company_id = c.id and code = 'V-0004')
  from companies c
  join cai_ranges r on r.company_id = c.id and r.point_of_sale = 1
 where c.slug = '3d'
   and not exists (select 1 from remitos rm where rm.company_id = c.id and rm.code = 'R-1-00000002');

update cai_ranges
   set next_number = greatest(next_number, 3)
 where company_id = (select id from companies where slug = '3d')
   and point_of_sale = 1;

insert into remito_verifications
  (code, company_id, company_name, company_cuit, issued_at, receiver_name,
   origin, destination, cargo, qty, unit, vehicle_plate, cai, point_of_sale,
   number, status, hash)
select rm.code, rm.company_id, c.name, c.cuit, rm.issued_at, rm.receiver_name,
       rm.origin, rm.destination, rm.cargo, rm.qty, rm.unit, rm.vehicle_plate,
       rm.cai, rm.point_of_sale, rm.number, rm.status,
       repeat(md5(rm.code || rm.cai || rm.number::text), 2)
  from remitos rm
  join companies c on c.id = rm.company_id
 where c.slug = '3d'
   and not exists (
     select 1 from remito_verifications rv where rv.code = rm.code
   );

-- ---------------------------------------------------------------------------
-- Custodia vinculada al viaje en tránsito
-- ---------------------------------------------------------------------------

insert into custody_transfers
  (company_id, code, reference, trip_id, vehicle_id, from_location_id,
   to_location_id, driver_name, status, seal, created_by, created_at, dispatched_at)
select c.id, 'CUS-0001', 'V-0004',
       (select id from trips where company_id = c.id and code = 'V-0004'),
       v.id,
       (select id from locations where company_id = c.id and code = 'DES-01'),
       (select id from locations where company_id = c.id and code = 'REC-01'),
       'Lucía Fernández', 'in_transit', 'PREC-88421', 'demo@3d.local',
       now() - interval '3 hours', now() - interval '3 hours'
  from companies c
  join vehicles v on v.company_id = c.id and v.plate = '3D-102'
 where c.slug = '3d'
   and not exists (
     select 1 from custody_transfers ct where ct.company_id = c.id and ct.code = 'CUS-0001'
   );

insert into custody_lines (transfer_id, item_id, scan_code, qty, loaded_qty)
select ct.id, i.id, v.scan_code, v.qty, v.qty
  from custody_transfers ct
  join companies c on c.id = ct.company_id and c.slug = '3d'
  join (values
    ('3D-OCTG-9-5-8-001', 10),
    ('3D-OCTG-9-5-8-002', 10)
  ) as v(scan_code, qty) on true
  join items i on i.company_id = ct.company_id and i.sku = 'VAL-002'
 where ct.code = 'CUS-0001'
   and not exists (
     select 1 from custody_lines cl
      where cl.transfer_id = ct.id and cl.scan_code = v.scan_code
   );

-- ---------------------------------------------------------------------------
-- Field tickets
-- ---------------------------------------------------------------------------

insert into field_tickets
  (company_id, trip_id, code, status, service_type, started_at, ended_at,
   receiver_name, receiver_doc, receiver_role, notes, approved_by, approved_at,
   hash, created_by, created_at)
select c.id,
       (select id from trips where company_id = c.id and code = 'V-0001'),
       'FT-0001', 'accepted', 'Alquiler de hidrogrúa',
       now() - interval '2 days', now() - interval '2 days' + interval '6 hours',
       'Lucía Fernández', '27888999', 'Operadora de recepción',
       'Servicio concluido con 2 horas de espera en locación.',
       'demo@3d.local', now() - interval '1 day',
       repeat(md5('FT-0001' || 'V-0001'), 2), 'demo@3d.local',
       now() - interval '2 days' + interval '6 hours'
  from companies c
 where c.slug = '3d'
   and not exists (
     select 1 from field_tickets ft where ft.company_id = c.id and ft.code = 'FT-0001'
   );

insert into field_ticket_lines (ticket_id, description, qty, unit, unit_price)
select ft.id, v.description, v.qty, v.unit, v.unit_price
  from field_tickets ft
  join companies c on c.id = ft.company_id and c.slug = '3d'
  join (values
    ('Alquiler de hidrogrúa 30 tn', 8::numeric, 'hora', 120000::numeric),
    ('Traslado a locación', 1::numeric, 'viaje', 250000::numeric)
  ) as v(description, qty, unit, unit_price) on true
 where ft.code = 'FT-0001'
   and not exists (
     select 1 from field_ticket_lines l
      where l.ticket_id = ft.id and l.description = v.description
   );

insert into standby_intervals (ticket_id, started_at, ended_at, minutes, reason, rate)
select ft.id, now() - interval '2 days' + interval '3 hours',
       now() - interval '2 days' + interval '5 hours', 120,
       'Espera en locación por liberación de pozo', 90000
  from field_tickets ft
  join companies c on c.id = ft.company_id and c.slug = '3d'
 where ft.code = 'FT-0001'
   and not exists (
     select 1 from standby_intervals s where s.ticket_id = ft.id
   );

insert into field_tickets
  (company_id, trip_id, code, status, service_type, started_at, ended_at,
   receiver_name, receiver_role, notes, hash, created_by, created_at)
select c.id,
       (select id from trips where company_id = c.id and code = 'V-0004'),
       'FT-0002', 'submitted', 'Transporte de casing',
       now() - interval '3 hours', now() - interval '1 hour',
       'Site supervisor Añelo', 'Site supervisor',
       'Pendiente de conformidad del cliente.',
       repeat(md5('FT-0002' || 'V-0004'), 2), 'demo@3d.local',
       now() - interval '1 hour'
  from companies c
 where c.slug = '3d'
   and not exists (
     select 1 from field_tickets ft where ft.company_id = c.id and ft.code = 'FT-0002'
   );

insert into field_ticket_lines (ticket_id, description, qty, unit, unit_price)
select ft.id, 'Transporte de casing a Añelo', 1, 'viaje', 480000
  from field_tickets ft
  join companies c on c.id = ft.company_id and c.slug = '3d'
 where ft.code = 'FT-0002'
   and not exists (
     select 1 from field_ticket_lines l
      where l.ticket_id = ft.id and l.description = 'Transporte de casing a Añelo'
   );

insert into standby_intervals (ticket_id, started_at, ended_at, minutes, reason, rate)
select ft.id, now() - interval '2 hours', now() - interval '30 minutes', 90,
       'Demora en barrera por control documental', 90000
  from field_tickets ft
  join companies c on c.id = ft.company_id and c.slug = '3d'
 where ft.code = 'FT-0002'
   and not exists (
     select 1 from standby_intervals s where s.ticket_id = ft.id
   );
