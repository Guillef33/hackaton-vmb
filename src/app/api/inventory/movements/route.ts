import { auth } from "@/lib/auth/server";
import { getMembership } from "@/lib/members";
import {
  applyStockMovement,
  InventoryError,
  listRecentMovements,
} from "@/lib/inventory";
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

  const movements = await listRecentMovements(companyId, 30);
  return Response.json({ movements });
}

export async function POST(request: Request) {
  const { data: session } = await auth.getSession();

  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = parseMovement(body);
  if (typeof parsed === "string") {
    return Response.json({ error: parsed }, { status: 400 });
  }

  try {
    const item = await applyStockMovement({
      ...parsed,
      createdBy: session.user.email,
    });

    return Response.json({ item }, { status: 201 });
  } catch (error) {
    if (error instanceof InventoryError) {
      return Response.json({ error: error.message }, { status: error.status });
    }

    throw error;
  }
}

function parseMovement(body: unknown):
  | { itemId: string; qty: number; type: "in" | "out"; reason: string | null }
  | string {
  if (typeof body !== "object" || body === null) {
    return "Body must be a JSON object";
  }

  const value = body as Record<string, unknown>;

  const itemId = typeof value.itemId === "string" ? value.itemId.trim() : "";
  if (!itemId) return "`itemId` is required";

  const qty = Number(value.qty);
  if (!Number.isFinite(qty) || qty <= 0) {
    return "`qty` must be a positive number";
  }

  if (value.type !== "in" && value.type !== "out") {
    return "`type` must be `in` or `out`";
  }

  const reason =
    typeof value.reason === "string" && value.reason.trim() !== ""
      ? value.reason.trim()
      : null;

  return { itemId, qty, type: value.type, reason };
}
