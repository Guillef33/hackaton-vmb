import { auth } from "@/lib/auth/server";
import { sql } from "@/lib/db";
import { canEditCompany, getMembership } from "@/lib/members";
import {
  CUSTODY_ACTIONS,
  type CustodyAction,
} from "@/lib/custody-constants";
import { CustodyError, recordCustodyEvent } from "@/lib/custody";
import { isUuid } from "@/lib/validation";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  if (!isUuid(id)) {
    return Response.json({ error: "Identificador inválido" }, { status: 400 });
  }

  const { rows } = await sql<{ company_id: string }>(
    "select company_id from custody_transfers where id = $1",
    [id],
  );

  if (rows[0] === undefined) {
    return Response.json({ error: "Transferencia no encontrada" }, { status: 404 });
  }

  const companyId = rows[0].company_id;
  const role = await getMembership(companyId, session.user.id);

  if (role === null) {
    return Response.json({ error: "Sin acceso" }, { status: 403 });
  }
  if (!(await canEditCompany(companyId, session.user.id))) {
    return Response.json({ error: "Sin permiso" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null) {
    return Response.json({ error: "Body must be a JSON object" }, { status: 400 });
  }

  const value = body as Record<string, unknown>;
  const action = CUSTODY_ACTIONS.includes(value.action as CustodyAction)
    ? (value.action as CustodyAction)
    : null;

  if (!action) {
    return Response.json({ error: "Acción inválida" }, { status: 400 });
  }

  const lat = Number(value.lat);
  const lng = Number(value.lng);
  const counterpartName =
    typeof value.counterpart_name === "string"
      ? value.counterpart_name.trim()
      : "";

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return Response.json(
      { error: "Necesitamos tu ubicación para validar la geocerca" },
      { status: 400 },
    );
  }
  if (!counterpartName) {
    return Response.json(
      { error: "Indicá quién recibe o entrega" },
      { status: 400 },
    );
  }

  const rawLines = Array.isArray(value.lines) ? value.lines : [];
  const lines = rawLines
    .map((line) => {
      if (typeof line !== "object" || line === null) return null;
      const entry = line as Record<string, unknown>;
      const lineId = typeof entry.line_id === "string" ? entry.line_id : "";
      const scanCode =
        typeof entry.scan_code === "string" ? entry.scan_code.trim() : "";
      const qty = Number(entry.qty);
      if (!isUuid(lineId) || !scanCode || !Number.isFinite(qty)) return null;
      return { lineId, scanCode, qty };
    })
    .filter(
      (line): line is { lineId: string; scanCode: string; qty: number } =>
        line !== null,
    );

  if (rawLines.length > 0 && lines.length !== rawLines.length) {
    return Response.json(
      { error: "Cada línea necesita `line_id`, `scan_code` y `qty`" },
      { status: 400 },
    );
  }

  try {
    const result = await recordCustodyEvent({
      companyId,
      transferId: id,
      action,
      actorUserId: session.user.id,
      actorName: session.user.name ?? session.user.email,
      actorRole: role,
      counterpartName,
      lat,
      lng,
      accuracyM: Number.isFinite(Number(value.accuracy_m))
        ? Number(value.accuracy_m)
        : null,
      photo: typeof value.photo === "string" ? value.photo : null,
      signature: typeof value.signature === "string" ? value.signature : null,
      notes: typeof value.notes === "string" ? value.notes : null,
      overrideReason:
        typeof value.override_reason === "string"
          ? value.override_reason
          : null,
      lines,
    });

    return Response.json(result);
  } catch (error) {
    if (error instanceof CustodyError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
