import { auth } from "@/lib/auth/server";
import { sql } from "@/lib/db";
import { canEditCompany } from "@/lib/members";
import { closeCountSession, StockError } from "@/lib/stock-control";
import { isUuid } from "@/lib/validation";

export async function POST(
  _request: Request,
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
    "select company_id from count_sessions where id = $1",
    [id],
  );

  if (rows[0] === undefined) {
    return Response.json({ error: "Conteo no encontrado" }, { status: 404 });
  }

  if (!(await canEditCompany(rows[0].company_id, session.user.id))) {
    return Response.json({ error: "Sin permiso" }, { status: 403 });
  }

  try {
    const result = await closeCountSession({
      sessionId: id,
      companyId: rows[0].company_id,
      closedBy: session.user.email,
    });

    return Response.json(result);
  } catch (error) {
    if (error instanceof StockError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
