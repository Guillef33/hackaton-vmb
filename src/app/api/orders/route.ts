import { auth } from "@/lib/auth/server";
import { createOrder, ORDER_PRIORITIES, type NewOrder } from "@/lib/orders";
import { canEditCompany } from "@/lib/members";
import { sql } from "@/lib/db";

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

  const parsed = parseOrder(body);
  if (typeof parsed === "string") {
    return Response.json({ error: parsed }, { status: 400 });
  }

  const companyId =
    typeof (body as Record<string, unknown>).company_id === "string"
      ? ((body as Record<string, unknown>).company_id as string)
      : "";

  if (!companyId) {
    return Response.json({ error: "`company_id` is required" }, { status: 400 });
  }

  if (!(await canEditCompany(companyId, session.user.id))) {
    return Response.json(
      { error: "No tenés permiso sobre esta empresa" },
      { status: 403 },
    );
  }

  const site = await sql<{ id: string }>(
    "select id from sites where id = $1 and company_id = $2",
    [parsed.destination_site_id, companyId],
  );
  if (site.rows[0] === undefined) {
    return Response.json(
      { error: "El destino no pertenece a la empresa" },
      { status: 400 },
    );
  }

  const order = await createOrder(parsed, companyId, session.user.email);
  return Response.json({ order }, { status: 201 });
}

function parseOrder(body: unknown): NewOrder | string {
  if (typeof body !== "object" || body === null) {
    return "Body must be a JSON object";
  }

  const value = body as Record<string, unknown>;

  const customer = asTrimmedString(value.customer);
  if (!customer) return "`customer` is required";

  const cargo = asTrimmedString(value.cargo);
  if (!cargo) return "`cargo` is required";

  const destination = asTrimmedString(value.destination_site_id);
  if (!destination) return "`destination_site_id` is required";

  const requiredTons = Number(value.required_tons);
  if (!Number.isFinite(requiredTons) || requiredTons <= 0) {
    return "`required_tons` must be a positive number";
  }

  const priority = Number(value.priority);
  if (!(ORDER_PRIORITIES as readonly number[]).includes(priority)) {
    return "`priority` must be 1, 2 or 3";
  }

  const windowStart = new Date(String(value.window_start));
  const windowEnd = new Date(String(value.window_end));
  if (Number.isNaN(windowStart.getTime()) || Number.isNaN(windowEnd.getTime())) {
    return "`window_start` and `window_end` must be valid dates";
  }
  if (windowEnd <= windowStart) {
    return "`window_end` must be after `window_start`";
  }

  const dependsOn = asTrimmedString(value.depends_on_activity);

  return {
    customer,
    cargo,
    destination_site_id: destination,
    required_tons: requiredTons,
    priority: priority as NewOrder["priority"],
    depends_on_activity: dependsOn ?? null,
    window_start: windowStart.toISOString(),
    window_end: windowEnd.toISOString(),
  };
}

function asTrimmedString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}
