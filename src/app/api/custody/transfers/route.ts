import { auth } from "@/lib/auth/server";
import { canEditCompany, getMembership } from "@/lib/members";
import {
  createCustodyTransfer,
  CustodyError,
  listCustodyTransfers,
} from "@/lib/custody";
import { isUuid } from "@/lib/validation";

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

  const transfers = await listCustodyTransfers(companyId);
  return Response.json({ transfers });
}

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
  const fromLocationId =
    typeof value.from_location_id === "string" ? value.from_location_id : "";
  const toLocationId =
    typeof value.to_location_id === "string" ? value.to_location_id : "";
  const driverName =
    typeof value.driver_name === "string" ? value.driver_name.trim() : "";

  if (!isUuid(companyId) || !isUuid(fromLocationId) || !isUuid(toLocationId)) {
    return Response.json({ error: "Identificador inválido" }, { status: 400 });
  }
  if (!driverName) {
    return Response.json(
      { error: "`driver_name` es obligatorio" },
      { status: 400 },
    );
  }

  const vehicleId = value.vehicle_id ?? null;
  if (vehicleId !== null && !isUuid(vehicleId)) {
    return Response.json({ error: "`vehicle_id` inválido" }, { status: 400 });
  }

  const rawLines = Array.isArray(value.lines) ? value.lines : [];
  const lines = rawLines
    .map((line) => {
      if (typeof line !== "object" || line === null) return null;
      const entry = line as Record<string, unknown>;
      const itemId = typeof entry.item_id === "string" ? entry.item_id : "";
      const qty = Number(entry.qty);
      if (!isUuid(itemId) || !Number.isFinite(qty) || qty <= 0) return null;
      return { itemId, qty };
    })
    .filter((line): line is { itemId: string; qty: number } => line !== null);

  if (lines.length !== rawLines.length) {
    return Response.json(
      { error: "Cada línea necesita `item_id` y `qty` válidos" },
      { status: 400 },
    );
  }

  if (!(await canEditCompany(companyId, session.user.id))) {
    return Response.json({ error: "Sin permiso" }, { status: 403 });
  }

  try {
    const created = await createCustodyTransfer({
      companyId,
      createdBy: session.user.email,
      fromLocationId,
      toLocationId,
      vehicleId: typeof vehicleId === "string" ? vehicleId : null,
      driverName,
      reference:
        typeof value.reference === "string" && value.reference.trim() !== ""
          ? value.reference.trim()
          : null,
      seal:
        typeof value.seal === "string" && value.seal.trim() !== ""
          ? value.seal.trim()
          : null,
      notes:
        typeof value.notes === "string" && value.notes.trim() !== ""
          ? value.notes.trim()
          : null,
      lines,
    });

    return Response.json(created, { status: 201 });
  } catch (error) {
    if (error instanceof CustodyError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
