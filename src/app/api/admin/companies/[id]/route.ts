import { auth } from "@/lib/auth/server";
import { sql } from "@/lib/db";
import { deleteCompanyCascade, isPlatformAdmin } from "@/lib/admin";
import { isUuid } from "@/lib/validation";

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!(await isPlatformAdmin(session.user.id))) {
    return Response.json({ error: "Sin permiso" }, { status: 403 });
  }

  const { id } = await params;
  if (!isUuid(id)) {
    return Response.json({ error: "Identificador inválido" }, { status: 400 });
  }

  const { rows } = await sql<{ slug: string }>(
    "select slug from companies where id = $1",
    [id],
  );

  if (rows[0] === undefined) {
    return Response.json({ error: "Empresa no encontrada" }, { status: 404 });
  }

  const body = await request.json().catch(() => null);
  const confirmSlug =
    typeof body === "object" && body !== null
      ? (body as Record<string, unknown>).confirm_slug
      : null;

  if (confirmSlug !== rows[0].slug) {
    return Response.json(
      { error: "Confirmá escribiendo el slug exacto de la empresa" },
      { status: 400 },
    );
  }

  await deleteCompanyCascade(id);
  return Response.json({ ok: true });
}
