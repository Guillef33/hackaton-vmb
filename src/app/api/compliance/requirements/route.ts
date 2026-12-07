import { auth } from "@/lib/auth/server";
import { canEditCompany, getMembership } from "@/lib/members";
import {
  ComplianceError,
  createRequirement,
  listRequirements,
  type Severity,
} from "@/lib/compliance";
import { isUuid } from "@/lib/validation";

const SEVERITIES: Severity[] = ["B", "W", "I"];

export async function GET(request: Request) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const companyId = new URL(request.url).searchParams.get("companyId");
  if (!isUuid(companyId)) {
    return Response.json({ error: "`companyId` inválido" }, { status: 400 });
  }

  const role = await getMembership(companyId, session.user.id);
  if (role === null) {
    return Response.json({ error: "Sin acceso" }, { status: 403 });
  }

  const requirements = await listRequirements(companyId);
  return Response.json({ requirements });
}

export async function POST(request: Request) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null) {
    return Response.json({ error: "Body inválido" }, { status: 400 });
  }

  const value = body as Record<string, unknown>;
  const companyId = typeof value.company_id === "string" ? value.company_id : "";
  if (!isUuid(companyId)) {
    return Response.json({ error: "`company_id` inválido" }, { status: 400 });
  }

  if (!(await canEditCompany(companyId, session.user.id))) {
    return Response.json({ error: "Sin permiso" }, { status: 403 });
  }

  const documentTypeCode =
    typeof value.document_type_code === "string"
      ? value.document_type_code.trim()
      : "";
  if (!documentTypeCode) {
    return Response.json(
      { error: "`document_type_code` es obligatorio" },
      { status: 400 },
    );
  }

  const severity =
    typeof value.severity === "string" && SEVERITIES.includes(value.severity as Severity)
      ? (value.severity as Severity)
      : "B";

  const ruleSetId =
    typeof value.rule_set_id === "string" && isUuid(value.rule_set_id)
      ? value.rule_set_id
      : null;
  const siteId =
    typeof value.site_id === "string" && isUuid(value.site_id)
      ? value.site_id
      : null;

  try {
    const requirement = await createRequirement({
      companyId,
      ruleSetId,
      operatorName:
        typeof value.operator_name === "string" && value.operator_name.trim() !== ""
          ? value.operator_name.trim()
          : null,
      siteId,
      serviceType:
        typeof value.service_type === "string" && value.service_type.trim() !== ""
          ? value.service_type.trim()
          : null,
      cargoType:
        typeof value.cargo_type === "string" && value.cargo_type.trim() !== ""
          ? value.cargo_type.trim()
          : null,
      documentTypeCode,
      severity,
      validWindowDays:
        value.valid_window_days === undefined
          ? 30
          : Number(value.valid_window_days),
      notes:
        typeof value.notes === "string" && value.notes.trim() !== ""
          ? value.notes.trim()
          : null,
    });

    return Response.json({ requirement }, { status: 201 });
  } catch (error) {
    if (error instanceof ComplianceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
