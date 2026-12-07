import { auth } from "@/lib/auth/server";
import { canEditCompany, getMembership } from "@/lib/members";
import {
  createCountSession,
  listCountSessions,
  StockError,
} from "@/lib/stock-control";
import { isUuid } from "@/lib/validation";

export async function GET(request: Request) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const companyId = new URL(request.url).searchParams.get("companyId");
  if (!companyId) {
    return Response.json({ error: "`companyId` is required" }, { status: 400 });
  }

  const role = await getMembership(companyId, session.user.id);
  if (role === null) {
    return Response.json({ error: "Sin acceso" }, { status: 403 });
  }

  const sessions = await listCountSessions(companyId);
  return Response.json({ sessions });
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
  if (!isUuid(companyId)) {
    return Response.json({ error: "`company_id` inválido" }, { status: 400 });
  }

  if (!(await canEditCompany(companyId, session.user.id))) {
    return Response.json({ error: "Sin permiso" }, { status: 403 });
  }

  const locationId = value.location_id ?? null;
  if (locationId !== null && !isUuid(locationId)) {
    return Response.json({ error: "`location_id` inválido" }, { status: 400 });
  }

  try {
    const created = await createCountSession({
      companyId,
      locationId: typeof locationId === "string" ? locationId : null,
      createdBy: session.user.email,
      notes:
        typeof value.notes === "string" && value.notes.trim() !== ""
          ? value.notes.trim()
          : null,
    });

    return Response.json({ session: created }, { status: 201 });
  } catch (error) {
    if (error instanceof StockError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
