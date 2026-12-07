import { auth } from "@/lib/auth/server";
import { canEditCompany } from "@/lib/members";
import {
  moveStock,
  STOCK_STATUSES,
  StockError,
  type StockStatus,
} from "@/lib/stock-control";
import { isUuid } from "@/lib/validation";

export async function POST(request: Request) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null) {
    return Response.json({ error: "Body must be a JSON object" }, { status: 400 });
  }

  const value = body as Record<string, unknown>;
  const companyId = typeof value.company_id === "string" ? value.company_id : "";
  const itemId = typeof value.item_id === "string" ? value.item_id : "";
  const qty = Number(value.qty);

  if (!isUuid(companyId) || !isUuid(itemId)) {
    return Response.json({ error: "Identificador inválido" }, { status: 400 });
  }
  if (!Number.isFinite(qty) || qty <= 0) {
    return Response.json({ error: "`qty` debe ser mayor a cero" }, { status: 400 });
  }

  if (!(await canEditCompany(companyId, session.user.id))) {
    return Response.json({ error: "Sin permiso" }, { status: 403 });
  }

  const rawFrom = value.from_location_id ?? null;
  const rawTo = value.to_location_id ?? null;

  if (rawFrom !== null && !isUuid(rawFrom)) {
    return Response.json({ error: "Ubicación de origen inválida" }, { status: 400 });
  }
  if (rawTo !== null && !isUuid(rawTo)) {
    return Response.json({ error: "Ubicación de destino inválida" }, { status: 400 });
  }
  if (rawFrom === null && rawTo === null) {
    return Response.json(
      { error: "Indicá una ubicación de origen o de destino" },
      { status: 400 },
    );
  }

  const fromLocation = typeof rawFrom === "string" ? rawFrom : null;
  const toLocation = typeof rawTo === "string" ? rawTo : null;
  const fromStatus = asStatus(value.from_status) ?? "available";
  const toStatus = asStatus(value.to_status) ?? "available";

  try {
    await moveStock({
      companyId,
      itemId,
      qty,
      from: fromLocation ? { locationId: fromLocation, status: fromStatus } : null,
      to: toLocation ? { locationId: toLocation, status: toStatus } : null,
      reason:
        typeof value.reason === "string" && value.reason.trim() !== ""
          ? value.reason.trim()
          : null,
      refType: "transfer",
      createdBy: session.user.email,
    });

    return Response.json({ ok: true }, { status: 201 });
  } catch (error) {
    if (error instanceof StockError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}

function asStatus(value: unknown): StockStatus | null {
  return STOCK_STATUSES.includes(value as StockStatus)
    ? (value as StockStatus)
    : null;
}
