import { auth } from "@/lib/auth/server";
import { sql } from "@/lib/db";
import { canEditCompany, getMembership } from "@/lib/members";
import {
  COUNT_REASONS,
  listCountLines,
  recordCountLine,
  StockError,
  type CountReason,
} from "@/lib/stock-control";
import { isUuid } from "@/lib/validation";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  if (!isUuid(id)) {
    return Response.json({ error: "Identificador inválido" }, { status: 400 });
  }

  const companyId = await sessionCompany(id);
  if (!companyId) {
    return Response.json({ error: "Conteo no encontrado" }, { status: 404 });
  }

  const role = await getMembership(companyId, session.user.id);
  if (role === null) {
    return Response.json({ error: "Sin acceso" }, { status: 403 });
  }

  const lines = await listCountLines(id);
  return Response.json({ lines });
}

export async function POST(request: Request, { params }: Params) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  if (!isUuid(id)) {
    return Response.json({ error: "Identificador inválido" }, { status: 400 });
  }

  const companyId = await sessionCompany(id);
  if (!companyId) {
    return Response.json({ error: "Conteo no encontrado" }, { status: 404 });
  }

  if (!(await canEditCompany(companyId, session.user.id))) {
    return Response.json({ error: "Sin permiso" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null) {
    return Response.json({ error: "Body must be a JSON object" }, { status: 400 });
  }

  const value = body as Record<string, unknown>;
  const itemId = typeof value.item_id === "string" ? value.item_id : "";
  const locationId = typeof value.location_id === "string" ? value.location_id : "";
  const countedQty = Number(value.counted_qty);

  if (!isUuid(itemId) || !isUuid(locationId)) {
    return Response.json({ error: "Identificador inválido" }, { status: 400 });
  }
  if (!Number.isFinite(countedQty) || countedQty < 0) {
    return Response.json(
      { error: "`counted_qty` debe ser mayor o igual a cero" },
      { status: 400 },
    );
  }

  const reason = COUNT_REASONS.includes(value.reason as CountReason)
    ? (value.reason as CountReason)
    : null;

  try {
    await recordCountLine({
      sessionId: id,
      companyId,
      itemId,
      locationId,
      countedQty,
      reason,
    });

    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof StockError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}

async function sessionCompany(sessionId: string): Promise<string | null> {
  const { rows } = await sql<{ company_id: string }>(
    "select company_id from count_sessions where id = $1",
    [sessionId],
  );
  return rows[0]?.company_id ?? null;
}
