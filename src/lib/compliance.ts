import type { PoolClient } from "pg";
import { createHash } from "node:crypto";
import { io } from "next/cache";
import { sql } from "@/lib/db";
import { deleteObject, putObject } from "@/lib/storage";
import { withTenant } from "@/lib/tenant";

export type DocumentScope = "company" | "vehicle" | "person" | "cargo";
export type Severity = "B" | "W" | "I";
export type EffectiveStatus =
  | "valid"
  | "expiring"
  | "expired"
  | "rejected"
  | "pending"
  | "deleted";

export type DocumentType = {
  code: string;
  name: string;
  scope: DocumentScope;
  default_severity: Severity;
  requires_expiry: boolean;
  is_sensitive: boolean;
  legal_source: string | null;
};

export type DocumentRow = {
  id: string;
  company_id: string;
  document_type_code: string;
  document_type_name: string;
  scope_type: DocumentScope;
  scope_id: string;
  scope_label: string | null;
  issuer: string | null;
  document_number: string | null;
  valid_from: string | null;
  valid_to: string | null;
  file_key: string | null;
  file_name: string | null;
  mime_type: string | null;
  size_bytes: number | null;
  sha256: string | null;
  status: string;
  effective_status: EffectiveStatus;
  verified_by: string | null;
  verified_at: string | null;
  notes: string | null;
  created_at: string;
};

export type RequirementRow = {
  id: string;
  company_id: string;
  rule_set_id: string;
  rule_set_name: string;
  rule_set_version: number;
  operator_name: string | null;
  site_id: string | null;
  service_type: string | null;
  cargo_type: string | null;
  document_type_code: string;
  document_type_name: string;
  document_scope: DocumentScope;
  severity: Severity;
  valid_window_days: number;
  notes: string | null;
};

export type CaiRangeRow = {
  id: string;
  company_id: string;
  point_of_sale: number;
  cai: string;
  valid_from: string;
  valid_to: string;
  next_number: number;
  end_number: number;
  status: string;
};

export type RemitoRow = {
  id: string;
  company_id: string;
  code: string;
  point_of_sale: number;
  number: number;
  cai: string;
  issued_at: string;
  receiver_name: string;
  receiver_doc: string | null;
  origin: string;
  destination: string;
  cargo: string;
  qty: number;
  unit: string;
  vehicle_plate: string | null;
  driver_name: string | null;
  status: string;
  qr_payload: string;
  created_by: string | null;
};

export type RemitoDetail = RemitoRow & {
  company_name: string;
  company_cuit: string | null;
  company_address: string | null;
};

export type GateReasonStatus =
  | "valid"
  | "expiring"
  | "expired"
  | "missing"
  | "rejected"
  | "pending";

export type GateReason = {
  requirement_id: string;
  document_type_code: string;
  name: string;
  severity: Severity;
  status: GateReasonStatus;
  message: string;
  document_id: string | null;
  valid_to: string | null;
};

export type GateResult = {
  id: string;
  result: "ready" | "warning" | "blocked";
  reasons: GateReason[];
  checked_at: string;
};

export type DispatchCheckRow = {
  id: string;
  result: "ready" | "warning" | "blocked";
  reasons: GateReason[];
  vehicle_plate: string | null;
  driver_name: string | null;
  cargo_type: string | null;
  checked_by: string | null;
  override_reason: string | null;
  overridden_by: string | null;
  overridden_at: string | null;
  created_at: string;
};

export type ComplianceOverview = {
  documents: DocumentRow[];
  requirements: RequirementRow[];
  caiRanges: CaiRangeRow[];
  remitos: RemitoRow[];
  checks: DispatchCheckRow[];
  counts: {
    total: number;
    valid: number;
    expiring: number;
    expired: number;
  };
};

export class ComplianceError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

const EFFECTIVE_STATUS_SQL = `case
  when d.status = 'deleted' then 'deleted'
  when d.status = 'rejected' then 'rejected'
  when d.status = 'pending' then 'pending'
  when d.valid_to is null then 'valid'
  when d.valid_to < current_date then 'expired'
  when d.valid_to <= current_date + 30 then 'expiring'
  else 'valid'
end`;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function assertDate(value: string | null | undefined, field: string): void {
  if (value && !ISO_DATE.test(value)) {
    throw new ComplianceError(`\`${field}\` debe tener formato YYYY-MM-DD`);
  }
}

function toIso(value: Date | string | null): string | null {
  if (value === null) return null;
  return value instanceof Date ? value.toISOString() : value;
}

function requireText(value: string | null | undefined, field: string): string {
  const trimmed = typeof value === "string" ? value.trim() : "";
  if (!trimmed) {
    throw new ComplianceError(`\`${field}\` es obligatorio`);
  }
  return trimmed;
}

type DocumentQueryRow = Omit<
  DocumentRow,
  "created_at" | "verified_at" | "effective_status"
> & {
  created_at: Date;
  verified_at: Date | null;
  effective_status: EffectiveStatus;
};

function mapDocument(row: DocumentQueryRow): DocumentRow {
  return {
    ...row,
    created_at: row.created_at.toISOString(),
    verified_at: row.verified_at ? row.verified_at.toISOString() : null,
  };
}

async function fetchDocuments(
  client: PoolClient,
  companyId: string,
): Promise<DocumentRow[]> {
  const { rows } = await client.query<DocumentQueryRow>(
    `select d.id, d.company_id, d.document_type_code,
            dt.name as document_type_name, d.scope_type, d.scope_id,
            d.scope_label, d.issuer, d.document_number,
            d.valid_from::text as valid_from, d.valid_to::text as valid_to,
            d.file_key, d.file_name, d.mime_type, d.size_bytes, d.sha256,
            d.status, ${EFFECTIVE_STATUS_SQL} as effective_status,
            d.verified_by, d.verified_at, d.notes, d.created_at
       from documents d
       join document_types dt on dt.code = d.document_type_code
      where d.company_id = $1 and d.status <> 'deleted'
      order by d.created_at desc`,
    [companyId],
  );

  return rows.map(mapDocument);
}

async function fetchRequirements(
  client: PoolClient,
  companyId: string,
): Promise<RequirementRow[]> {
  const { rows } = await client.query<RequirementRow>(
    `select r.id, r.company_id, r.rule_set_id, rs.name as rule_set_name,
            rs.version as rule_set_version, r.operator_name, r.site_id,
            r.service_type, r.cargo_type, r.document_type_code,
            dt.name as document_type_name, dt.scope as document_scope,
            r.severity, r.valid_window_days, r.notes
       from requirements r
       join rule_sets rs on rs.id = r.rule_set_id
       join document_types dt on dt.code = r.document_type_code
      where r.company_id = $1
      order by r.severity, dt.name`,
    [companyId],
  );

  return rows;
}

async function fetchCaiRanges(
  client: PoolClient,
  companyId: string,
): Promise<CaiRangeRow[]> {
  const { rows } = await client.query<CaiRangeRow>(
    `select id, company_id, point_of_sale, cai,
            valid_from::text as valid_from, valid_to::text as valid_to,
            next_number, end_number, status
       from cai_ranges
      where company_id = $1
      order by point_of_sale, valid_to desc`,
    [companyId],
  );

  return rows;
}

type RemitoQueryRow = Omit<RemitoRow, "issued_at"> & { issued_at: Date };

function mapRemito(row: RemitoQueryRow): RemitoRow {
  return { ...row, issued_at: row.issued_at.toISOString() };
}

async function fetchRemitos(
  client: PoolClient,
  companyId: string,
): Promise<RemitoRow[]> {
  const { rows } = await client.query<RemitoQueryRow>(
    `select id, company_id, code, point_of_sale, number, cai, issued_at,
            receiver_name, receiver_doc, origin, destination, cargo,
            qty::float8 as qty, unit, vehicle_plate, driver_name, status,
            qr_payload, created_by
       from remitos
      where company_id = $1
      order by issued_at desc
      limit 50`,
    [companyId],
  );

  return rows.map(mapRemito);
}

type CheckQueryRow = Omit<DispatchCheckRow, "created_at"> & {
  created_at: Date;
};

async function fetchChecks(
  client: PoolClient,
  companyId: string,
): Promise<DispatchCheckRow[]> {
  const { rows } = await client.query<CheckQueryRow>(
    `select c.id, c.result, c.reasons, v.plate as vehicle_plate,
            c.driver_name, c.cargo_type, c.checked_by,
            c.override_reason, c.overridden_by,
            c.overridden_at::text as overridden_at,
            c.created_at
       from dispatch_checks c
       left join vehicles v on v.id = c.vehicle_id
      where c.company_id = $1
      order by c.created_at desc
      limit 10`,
    [companyId],
  );

  return rows.map((row) => ({
    ...row,
    created_at: row.created_at.toISOString(),
  }));
}

export async function listDocumentTypes(): Promise<DocumentType[]> {
  await io();
  const { rows } = await sql<DocumentType>(
    `select code, name, scope, default_severity, requires_expiry,
            is_sensitive, legal_source
       from document_types
      order by scope, name`,
  );
  return rows;
}

export async function getComplianceOverview(
  companyId: string,
): Promise<ComplianceOverview> {
  await io();

  return withTenant(companyId, async (client) => {
    const documents = await fetchDocuments(client, companyId);
    const requirements = await fetchRequirements(client, companyId);
    const caiRanges = await fetchCaiRanges(client, companyId);
    const remitos = await fetchRemitos(client, companyId);
    const checks = await fetchChecks(client, companyId);

    const counts = documents.reduce(
      (acc, document) => {
        acc.total += 1;
        if (document.effective_status === "valid") acc.valid += 1;
        if (document.effective_status === "expiring") acc.expiring += 1;
        if (document.effective_status === "expired") acc.expired += 1;
        return acc;
      },
      { total: 0, valid: 0, expiring: 0, expired: 0 },
    );

    return { documents, requirements, caiRanges, remitos, checks, counts };
  });
}

export async function listDocuments(companyId: string): Promise<DocumentRow[]> {
  await io();
  return withTenant(companyId, (client) => fetchDocuments(client, companyId));
}

export async function listRequirements(
  companyId: string,
): Promise<RequirementRow[]> {
  await io();
  return withTenant(companyId, (client) =>
    fetchRequirements(client, companyId),
  );
}

export async function listCaiRanges(
  companyId: string,
): Promise<CaiRangeRow[]> {
  await io();
  return withTenant(companyId, (client) => fetchCaiRanges(client, companyId));
}

export async function listRemitos(companyId: string): Promise<RemitoRow[]> {
  await io();
  return withTenant(companyId, (client) => fetchRemitos(client, companyId));
}

export async function listRecentChecks(
  companyId: string,
): Promise<DispatchCheckRow[]> {
  await io();
  return withTenant(companyId, (client) => fetchChecks(client, companyId));
}

export async function getDocument(
  companyId: string,
  documentId: string,
): Promise<DocumentRow | null> {
  return withTenant(companyId, async (client) => {
    const { rows } = await client.query<DocumentQueryRow>(
      `select d.id, d.company_id, d.document_type_code,
              dt.name as document_type_name, d.scope_type, d.scope_id,
              d.scope_label, d.issuer, d.document_number,
              d.valid_from::text as valid_from, d.valid_to::text as valid_to,
              d.file_key, d.file_name, d.mime_type, d.size_bytes, d.sha256,
              d.status, ${EFFECTIVE_STATUS_SQL} as effective_status,
              d.verified_by, d.verified_at, d.notes, d.created_at
         from documents d
         join document_types dt on dt.code = d.document_type_code
        where d.id = $1 and d.company_id = $2`,
      [documentId, companyId],
    );

    return rows[0] ? mapDocument(rows[0]) : null;
  });
}

export type CreateDocumentInput = {
  companyId: string;
  documentTypeCode: string;
  scopeType: DocumentScope;
  scopeId: string;
  scopeLabel?: string | null;
  issuer?: string | null;
  documentNumber?: string | null;
  validFrom?: string | null;
  validTo?: string | null;
  notes?: string | null;
  file: { fileName: string; mimeType: string; data: Buffer };
  createdBy: string;
};

export async function createDocument(
  input: CreateDocumentInput,
): Promise<DocumentRow> {
  const types = await listDocumentTypes();
  const type = types.find((entry) => entry.code === input.documentTypeCode);

  if (!type) {
    throw new ComplianceError("Tipo de documento inválido");
  }
  if (type.scope !== input.scopeType) {
    throw new ComplianceError(
      `El documento "${type.name}" se carga con alcance ${type.scope}`,
    );
  }

  assertDate(input.validFrom, "valid_from");
  assertDate(input.validTo, "valid_to");

  if (type.requires_expiry && !input.validTo) {
    throw new ComplianceError(`\`valid_to\` es obligatorio para ${type.name}`);
  }
  if (input.validFrom && input.validTo && input.validFrom > input.validTo) {
    throw new ComplianceError("`valid_to` no puede ser anterior a `valid_from`");
  }

  const scopeId =
    input.scopeType === "company"
      ? input.companyId
      : requireText(input.scopeId, "scope_id");

  if (input.scopeType === "vehicle") {
    const exists = await withTenant(input.companyId, async (client) => {
      const { rowCount } = await client.query(
        "select 1 from vehicles where id = $1 and company_id = $2",
        [scopeId, input.companyId],
      );
      return (rowCount ?? 0) > 0;
    });

    if (!exists) {
      throw new ComplianceError("El vehículo no pertenece a la empresa");
    }
  }

  const stored = await putObject({
    companyId: input.companyId,
    fileName: input.file.fileName,
    mimeType: input.file.mimeType,
    data: input.file.data,
    createdBy: input.createdBy,
  });

  try {
    const documentId = await withTenant(input.companyId, async (client) => {
      const { rows } = await client.query<{ id: string }>(
        `insert into documents
           (company_id, document_type_code, scope_type, scope_id, scope_label,
            issuer, document_number, valid_from, valid_to, file_key, file_name,
            mime_type, size_bytes, sha256, status, created_by)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14,
                 'active', $15)
         returning id`,
        [
          input.companyId,
          input.documentTypeCode,
          input.scopeType,
          scopeId,
          input.scopeLabel ?? null,
          input.issuer ?? null,
          input.documentNumber ?? null,
          input.validFrom ?? null,
          input.validTo ?? null,
          stored.key,
          stored.fileName,
          stored.mimeType,
          stored.sizeBytes,
          stored.sha256,
          input.createdBy,
        ],
      );

      const id = rows[0].id;

      await client.query(
        `insert into document_events
           (company_id, document_id, action, actor_email, notes)
         values ($1, $2, 'created', $3, $4)`,
        [input.companyId, id, input.createdBy, input.notes ?? null],
      );

      return id;
    });

    const document = await getDocument(input.companyId, documentId);
    if (!document) {
      throw new ComplianceError("No se pudo leer el documento creado", 500);
    }
    return document;
  } catch (error) {
    await deleteObject(input.companyId, stored.key);
    throw error;
  }
}

export async function verifyDocument(
  companyId: string,
  documentId: string,
  actor: string,
): Promise<void> {
  await withTenant(companyId, async (client) => {
    const { rowCount } = await client.query(
      `update documents
          set status = 'active', verified_by = $3, verified_at = now(),
              updated_at = now()
        where id = $1 and company_id = $2 and status <> 'deleted'`,
      [documentId, companyId, actor],
    );

    if ((rowCount ?? 0) === 0) {
      throw new ComplianceError("Documento no encontrado", 404);
    }

    await client.query(
      `insert into document_events
         (company_id, document_id, action, actor_email)
       values ($1, $2, 'verified', $3)`,
      [companyId, documentId, actor],
    );
  });
}

export async function softDeleteDocument(
  companyId: string,
  documentId: string,
  actor: string,
): Promise<void> {
  await withTenant(companyId, async (client) => {
    const { rowCount } = await client.query(
      `update documents
          set status = 'deleted', updated_at = now()
        where id = $1 and company_id = $2 and status <> 'deleted'`,
      [documentId, companyId],
    );

    if ((rowCount ?? 0) === 0) {
      throw new ComplianceError("Documento no encontrado", 404);
    }

    await client.query(
      `insert into document_events
         (company_id, document_id, action, actor_email)
       values ($1, $2, 'deleted', $3)`,
      [companyId, documentId, actor],
    );
  });
}

export type CreateRequirementInput = {
  companyId: string;
  ruleSetId?: string | null;
  operatorName?: string | null;
  siteId?: string | null;
  serviceType?: string | null;
  cargoType?: string | null;
  documentTypeCode: string;
  severity: Severity;
  validWindowDays?: number;
  notes?: string | null;
};

export async function createRequirement(
  input: CreateRequirementInput,
): Promise<RequirementRow> {
  const types = await listDocumentTypes();
  if (!types.some((entry) => entry.code === input.documentTypeCode)) {
    throw new ComplianceError("Tipo de documento inválido");
  }

  if (!["B", "W", "I"].includes(input.severity)) {
    throw new ComplianceError("Severidad inválida");
  }

  const row = await withTenant(input.companyId, async (client) => {
    let ruleSetId = input.ruleSetId ?? null;

    if (ruleSetId) {
      const { rowCount } = await client.query(
        "select 1 from rule_sets where id = $1 and company_id = $2",
        [ruleSetId, input.companyId],
      );
      if ((rowCount ?? 0) === 0) {
        throw new ComplianceError("El rule set no pertenece a la empresa");
      }
    } else {
      const { rows } = await client.query<{ id: string }>(
        `select id from rule_sets
          where company_id = $1 and status = 'active'
          order by version desc
          limit 1`,
        [input.companyId],
      );
      ruleSetId = rows[0]?.id ?? null;
    }

    if (!ruleSetId) {
      throw new ComplianceError("No hay un rule set activo para la empresa");
    }

    if (input.siteId) {
      const { rowCount } = await client.query(
        "select 1 from sites where id = $1 and company_id = $2",
        [input.siteId, input.companyId],
      );
      if ((rowCount ?? 0) === 0) {
        throw new ComplianceError("El sitio no pertenece a la empresa");
      }
    }

    const { rows } = await client.query<{ id: string }>(
      `insert into requirements
         (company_id, rule_set_id, operator_name, site_id, service_type,
          cargo_type, document_type_code, severity, valid_window_days, notes)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       returning id`,
      [
        input.companyId,
        ruleSetId,
        input.operatorName ?? null,
        input.siteId ?? null,
        input.serviceType ?? null,
        input.cargoType ?? null,
        input.documentTypeCode,
        input.severity,
        input.validWindowDays ?? 30,
        input.notes ?? null,
      ],
    );

    const { rows: joined } = await client.query<RequirementRow>(
      `select r.id, r.company_id, r.rule_set_id, rs.name as rule_set_name,
              rs.version as rule_set_version, r.operator_name, r.site_id,
              r.service_type, r.cargo_type, r.document_type_code,
              dt.name as document_type_name, dt.scope as document_scope,
              r.severity, r.valid_window_days, r.notes
         from requirements r
         join rule_sets rs on rs.id = r.rule_set_id
         join document_types dt on dt.code = r.document_type_code
        where r.id = $1`,
      [rows[0].id],
    );

    return joined[0];
  });

  return row;
}

export type GateInput = {
  companyId: string;
  vehicleId?: string | null;
  driverName?: string | null;
  driverDocument?: string | null;
  cargoType?: string | null;
  operatorName?: string | null;
  originSiteId?: string | null;
  destinationSiteId?: string | null;
  checkedBy: string;
};

type RequirementForGate = RequirementRow;

export async function evaluateGate(input: GateInput): Promise<GateResult> {
  const checkedAt = new Date().toISOString();

  const result = await withTenant(input.companyId, async (client) => {
    if (input.vehicleId) {
      const { rowCount } = await client.query(
        "select 1 from vehicles where id = $1 and company_id = $2",
        [input.vehicleId, input.companyId],
      );
      if ((rowCount ?? 0) === 0) {
        throw new ComplianceError("El vehículo no pertenece a la empresa");
      }
    }

    for (const [field, siteId] of [
      ["origin_site_id", input.originSiteId],
      ["destination_site_id", input.destinationSiteId],
    ] as const) {
      if (siteId) {
        const { rowCount } = await client.query(
          "select 1 from sites where id = $1 and company_id = $2",
          [siteId, input.companyId],
        );
        if ((rowCount ?? 0) === 0) {
          throw new ComplianceError(`\`${field}\` no pertenece a la empresa`);
        }
      }
    }

    const { rows: requirements } = await client.query<RequirementForGate>(
      `select r.id, r.company_id, r.rule_set_id, rs.name as rule_set_name,
              rs.version as rule_set_version, r.operator_name, r.site_id,
              r.service_type, r.cargo_type, r.document_type_code,
              dt.name as document_type_name, dt.scope as document_scope,
              r.severity, r.valid_window_days, r.notes
         from requirements r
         join rule_sets rs on rs.id = r.rule_set_id and rs.status = 'active'
         join document_types dt on dt.code = r.document_type_code
        where r.company_id = $1
          and (r.operator_name is null or r.operator_name = $2)
          and (r.cargo_type is null or r.cargo_type = $3)
        order by r.severity, dt.name`,
      [input.companyId, input.operatorName ?? null, input.cargoType ?? null],
    );

    const reasons: GateReason[] = [];

    for (const requirement of requirements) {
      const scopeId =
        requirement.document_scope === "company"
          ? input.companyId
          : requirement.document_scope === "vehicle"
            ? input.vehicleId ?? null
            : requirement.document_scope === "person"
              ? input.driverDocument ?? null
              : input.cargoType ?? null;

      if (!scopeId) {
        reasons.push({
          requirement_id: requirement.id,
          document_type_code: requirement.document_type_code,
          name: requirement.document_type_name,
          severity: requirement.severity,
          status: "missing",
          message: `Falta ${requirement.document_type_name}: no se identificó el alcance`,
          document_id: null,
          valid_to: null,
        });
        continue;
      }

      const { rows } = await client.query<{
        id: string;
        valid_to: string | null;
        effective_status: EffectiveStatus;
      }>(
        `select d.id, d.valid_to::text as valid_to,
                ${EFFECTIVE_STATUS_SQL} as effective_status
           from documents d
          where d.company_id = $1
            and d.document_type_code = $2
            and d.scope_type = $3
            and d.scope_id = $4
            and d.status <> 'deleted'
          order by (d.status = 'active') desc, d.valid_to desc nulls last,
                   d.created_at desc
          limit 1`,
        [
          input.companyId,
          requirement.document_type_code,
          requirement.document_scope,
          scopeId,
        ],
      );

      const document = rows[0];

      if (!document) {
        reasons.push({
          requirement_id: requirement.id,
          document_type_code: requirement.document_type_code,
          name: requirement.document_type_name,
          severity: requirement.severity,
          status: "missing",
          message: `Falta ${requirement.document_type_name}`,
          document_id: null,
          valid_to: null,
        });
        continue;
      }

      const status: GateReasonStatus =
        document.effective_status === "expired"
          ? "expired"
          : document.effective_status === "rejected"
            ? "rejected"
            : document.effective_status === "pending"
              ? "pending"
              : document.effective_status === "expiring"
                ? "expiring"
                : "valid";

      const message =
        status === "expired"
          ? `${requirement.document_type_name} vencido el ${document.valid_to}`
          : status === "rejected"
            ? `${requirement.document_type_name} rechazado`
            : status === "pending"
              ? `${requirement.document_type_name} pendiente de verificación`
              : status === "expiring"
                ? `${requirement.document_type_name} vence el ${document.valid_to}`
                : `${requirement.document_type_name} vigente`;

      reasons.push({
        requirement_id: requirement.id,
        document_type_code: requirement.document_type_code,
        name: requirement.document_type_name,
        severity: requirement.severity,
        status,
        message,
        document_id: document.id,
        valid_to: document.valid_to,
      });
    }

    const blocked = reasons.some(
      (reason) =>
        reason.severity === "B" &&
        (reason.status === "missing" ||
          reason.status === "expired" ||
          reason.status === "rejected" ||
          reason.status === "pending"),
    );

    const warning =
      !blocked &&
      reasons.some(
        (reason) =>
          reason.status === "expiring" ||
          (reason.severity === "W" &&
            (reason.status === "missing" ||
              reason.status === "expired" ||
              reason.status === "rejected" ||
              reason.status === "pending")),
      );

    const gateResult = blocked ? "blocked" : warning ? "warning" : "ready";

    const { rows: inserted } = await client.query<{
      id: string;
      created_at: Date;
    }>(
      `insert into dispatch_checks
         (company_id, vehicle_id, driver_name, driver_document, cargo_type,
          origin_site_id, destination_site_id, result, reasons, snapshot,
          checked_by)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb, $11)
       returning id, created_at`,
      [
        input.companyId,
        input.vehicleId ?? null,
        input.driverName ?? null,
        input.driverDocument ?? null,
        input.cargoType ?? null,
        input.originSiteId ?? null,
        input.destinationSiteId ?? null,
        gateResult,
        JSON.stringify(reasons),
        JSON.stringify({
          input: {
            vehicle_id: input.vehicleId ?? null,
            driver_name: input.driverName ?? null,
            driver_document: input.driverDocument ?? null,
            cargo_type: input.cargoType ?? null,
            operator_name: input.operatorName ?? null,
            origin_site_id: input.originSiteId ?? null,
            destination_site_id: input.destinationSiteId ?? null,
          },
          requirements: reasons,
        }),
        input.checkedBy,
      ],
    );

    return {
      id: inserted[0].id,
      result: gateResult,
      reasons,
      checked_at: inserted[0].created_at.toISOString(),
    } satisfies GateResult;
  });

  return result;
}

export type IssueRemitoInput = {
  companyId: string;
  caiRangeId: string;
  receiverName: string;
  receiverDoc?: string | null;
  origin: string;
  destination: string;
  cargo: string;
  qty: number;
  unit?: string;
  vehiclePlate?: string | null;
  driverName?: string | null;
  tripId?: string | null;
  createdBy: string;
};

export async function issueRemito(
  input: IssueRemitoInput,
): Promise<RemitoRow> {
  if (!Number.isFinite(input.qty) || input.qty <= 0) {
    throw new ComplianceError("La cantidad debe ser mayor a cero");
  }

  const remito = await withTenant(input.companyId, async (client) => {
    if (input.tripId) {
      const { rowCount } = await client.query(
        "select 1 from trips where id = $1 and company_id = $2",
        [input.tripId, input.companyId],
      );
      if ((rowCount ?? 0) === 0) {
        throw new ComplianceError("El viaje no pertenece a la empresa", 404);
      }
    }

    const { rows: ranges } = await client.query<{
      id: string;
      point_of_sale: number;
      cai: string;
      valid_from: string;
      valid_to: string;
      next_number: number;
      end_number: number;
      status: string;
    }>(
      `select id, point_of_sale, cai, valid_from::text as valid_from,
              valid_to::text as valid_to, next_number, end_number, status
         from cai_ranges
        where id = $1 and company_id = $2
        for update`,
      [input.caiRangeId, input.companyId],
    );

    const range = ranges[0];
    if (!range) {
      throw new ComplianceError("Rango de CAI no encontrado", 404);
    }
    if (range.status !== "active") {
      throw new ComplianceError("El rango de CAI no está activo", 409);
    }
    if (range.next_number > range.end_number) {
      throw new ComplianceError("El rango de CAI está agotado", 409);
    }

    const { rows: issued } = await client.query<{
      number: number;
      point_of_sale: number;
      cai: string;
    }>(
      `update cai_ranges
          set next_number = next_number + 1,
              status = case
                when next_number + 1 > end_number then 'exhausted'
                else status
              end
        where id = $1
        returning next_number - 1 as number, point_of_sale, cai`,
      [range.id],
    );

    const number = issued[0].number;
    const pointOfSale = issued[0].point_of_sale;
    const cai = issued[0].cai;
    const code = `R-${pointOfSale}-${String(number).padStart(8, "0")}`;
    const qrPayload = JSON.stringify({
      type: "remito",
      code,
      cai,
      number,
      point_of_sale: pointOfSale,
    });

    const { rows } = await client.query<RemitoQueryRow>(
      `insert into remitos
         (company_id, cai_range_id, code, point_of_sale, number, cai,
          receiver_name, receiver_doc, origin, destination, cargo, qty, unit,
          vehicle_plate, driver_name, status, qr_payload, created_by, trip_id)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14,
               $15, 'issued', $16, $17, $18)
       returning id, company_id, code, point_of_sale, number, cai, issued_at,
                 receiver_name, receiver_doc, origin, destination, cargo,
                 qty::float8 as qty, unit, vehicle_plate, driver_name, status,
                 qr_payload, created_by`,
      [
        input.companyId,
        range.id,
        code,
        pointOfSale,
        number,
        cai,
        input.receiverName,
        input.receiverDoc ?? null,
        input.origin,
        input.destination,
        input.cargo,
        input.qty,
        input.unit ?? "unidad",
        input.vehiclePlate ?? null,
        input.driverName ?? null,
        qrPayload,
        input.createdBy,
        input.tripId ?? null,
      ],
    );

    const issuedAt = rows[0].issued_at as unknown as Date;
    const company = await client.query<{ name: string; cuit: string | null }>(
      "select name, cuit from companies where id = $1",
      [input.companyId],
    );
    const companyName = company.rows[0]?.name ?? "Empresa";
    const companyCuit = company.rows[0]?.cuit ?? null;

    const publicHash = createHash("sha256")
      .update(
        [
          code,
          cai,
          String(pointOfSale),
          String(number),
          input.receiverName,
          input.origin,
          input.destination,
          input.cargo,
          String(input.qty),
          new Date(issuedAt).toISOString(),
        ].join("|"),
      )
      .digest("hex");

    await client.query(
      `insert into remito_verifications
         (code, company_id, company_name, company_cuit, issued_at,
          receiver_name, origin, destination, cargo, qty, unit, vehicle_plate,
          cai, point_of_sale, number, status, hash)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14,
               $15, 'issued', $16)
       on conflict (code) do nothing`,
      [
        code,
        input.companyId,
        companyName,
        companyCuit,
        issuedAt,
        input.receiverName,
        input.origin,
        input.destination,
        input.cargo,
        input.qty,
        input.unit ?? "unidad",
        input.vehiclePlate ?? null,
        cai,
        pointOfSale,
        number,
        publicHash,
      ],
    );

    return mapRemito(rows[0]);
  });

  return remito;
}

export async function getRemito(
  companyId: string,
  remitoId: string,
): Promise<RemitoDetail | null> {
  return withTenant(companyId, async (client) => {
    const { rows } = await client.query<
      RemitoQueryRow & {
        company_name: string;
        company_cuit: string | null;
        company_address: string | null;
      }
    >(
      `select r.id, r.company_id, r.code, r.point_of_sale, r.number, r.cai,
              r.issued_at, r.receiver_name, r.receiver_doc, r.origin,
              r.destination, r.cargo, r.qty::float8 as qty, r.unit,
              r.vehicle_plate, r.driver_name, r.status, r.qr_payload,
              r.created_by, c.name as company_name, c.cuit as company_cuit,
              c.address as company_address
         from remitos r
         join companies c on c.id = r.company_id
        where r.id = $1 and r.company_id = $2`,
      [remitoId, companyId],
    );

    const row = rows[0];
    if (!row) return null;

    return {
      ...mapRemito(row),
      company_name: row.company_name,
      company_cuit: row.company_cuit,
      company_address: row.company_address,
    };
  });
}
