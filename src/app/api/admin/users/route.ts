import { auth, authAdmin } from "@/lib/auth/server";
import { isPlatformAdmin } from "@/lib/admin";

export async function POST(request: Request) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!(await isPlatformAdmin(session.user.id))) {
    return Response.json({ error: "Sin permiso" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null) {
    return Response.json({ error: "Body must be a JSON object" }, { status: 400 });
  }

  const value = body as Record<string, unknown>;
  const email = typeof value.email === "string" ? value.email.trim() : "";
  const name = typeof value.name === "string" ? value.name.trim() : "";
  const password = typeof value.password === "string" ? value.password : "";
  const role = value.role === "admin" ? "admin" : "user";

  if (!email || !name) {
    return Response.json(
      { error: "`name` y `email` son obligatorios" },
      { status: 400 },
    );
  }
  if (password.length < 8) {
    return Response.json(
      { error: "La contraseña debe tener al menos 8 caracteres" },
      { status: 400 },
    );
  }

  const result = await authAdmin.createUser({
    email,
    name,
    password,
    role,
  });

  if (result.error) {
    return Response.json(
      { error: result.error.message ?? "No se pudo crear el usuario" },
      { status: 400 },
    );
  }

  return Response.json({ user: result.data?.user ?? null }, { status: 201 });
}
