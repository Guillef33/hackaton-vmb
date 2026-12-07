import { auth, authAdmin } from "@/lib/auth/server";
import { sql } from "@/lib/db";
import { countPlatformAdmins, isPlatformAdmin } from "@/lib/admin";
import { isUuid } from "@/lib/validation";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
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

  const body = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null) {
    return Response.json({ error: "Body must be a JSON object" }, { status: 400 });
  }

  const value = body as Record<string, unknown>;
  const target = await userRole(id);
  if (!target) {
    return Response.json({ error: "Usuario no encontrado" }, { status: 404 });
  }

  if (value.role !== undefined) {
    if (value.role !== "admin" && value.role !== "user") {
      return Response.json({ error: "Rol inválido" }, { status: 400 });
    }

    if (
      value.role === "user" &&
      target === "admin" &&
      (await countPlatformAdmins()) <= 1
    ) {
      return Response.json(
        { error: "Debe quedar al menos un administrador de plataforma" },
        { status: 400 },
      );
    }

    const result = await authAdmin.setRole({
      userId: id,
      role: value.role,
    });
    if (result.error) {
      return Response.json(
        { error: result.error.message ?? "No se pudo cambiar el rol" },
        { status: 400 },
      );
    }
  }

  if (value.password !== undefined) {
    const password = typeof value.password === "string" ? value.password : "";
    if (password.length < 8) {
      return Response.json(
        { error: "La contraseña debe tener al menos 8 caracteres" },
        { status: 400 },
      );
    }

    const result = await authAdmin.setUserPassword({
      userId: id,
      newPassword: password,
    });
    if (result.error) {
      return Response.json(
        { error: result.error.message ?? "No se pudo cambiar la contraseña" },
        { status: 400 },
      );
    }
  }

  if (value.banned !== undefined) {
    if (id === session.user.id && Boolean(value.banned)) {
      return Response.json(
        { error: "No podés bloquearte a vos mismo" },
        { status: 400 },
      );
    }

    const result = value.banned
      ? await authAdmin.banUser({ userId: id })
      : await authAdmin.unbanUser({ userId: id });

    if (result.error) {
      return Response.json(
        { error: result.error.message ?? "No se pudo cambiar el estado" },
        { status: 400 },
      );
    }
  }

  return Response.json({ ok: true });
}

export async function DELETE(_request: Request, { params }: Params) {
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

  if (id === session.user.id) {
    return Response.json(
      { error: "No podés eliminar tu propio usuario" },
      { status: 400 },
    );
  }

  const target = await userRole(id);
  if (!target) {
    return Response.json({ error: "Usuario no encontrado" }, { status: 404 });
  }

  if (target === "admin" && (await countPlatformAdmins()) <= 1) {
    return Response.json(
      { error: "Debe quedar al menos un administrador de plataforma" },
      { status: 400 },
    );
  }

  const result = await authAdmin.removeUser({ userId: id });
  if (result.error) {
    return Response.json(
      { error: result.error.message ?? "No se pudo eliminar el usuario" },
      { status: 400 },
    );
  }

  // Las membresías viven en nuestra base y no tienen FK al usuario de auth.
  await sql("delete from company_members where user_id = $1", [id]);

  return Response.json({ ok: true });
}

async function userRole(id: string): Promise<"admin" | "user" | null> {
  const { rows } = await sql<{ role: string | null }>(
    'select role from neon_auth."user" where id = $1',
    [id],
  );
  if (rows[0] === undefined) return null;
  return rows[0].role === "admin" ? "admin" : "user";
}
