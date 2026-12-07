import { auth } from "@/lib/auth/server";
import { sql } from "@/lib/db";
import { getMembership } from "@/lib/members";
import { getCustodyTransfer } from "@/lib/custody";
import { isUuid } from "@/lib/validation";

export async function GET(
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
    "select company_id from custody_transfers where id = $1",
    [id],
  );

  if (rows[0] === undefined) {
    return Response.json({ error: "Transferencia no encontrada" }, { status: 404 });
  }

  const role = await getMembership(rows[0].company_id, session.user.id);
  if (role === null) {
    return Response.json({ error: "Sin acceso" }, { status: 403 });
  }

  const detail = await getCustodyTransfer(rows[0].company_id, id);
  if (!detail) {
    return Response.json({ error: "Transferencia no encontrada" }, { status: 404 });
  }

  return Response.json(detail);
}
