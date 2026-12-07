import { auth } from "@/lib/auth/server";
import {
  isPlatformAdmin,
  listPlatformCompanies,
  listPlatformUsers,
} from "@/lib/admin";

export async function GET() {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!(await isPlatformAdmin(session.user.id))) {
    return Response.json({ error: "Sin permiso" }, { status: 403 });
  }

  const [users, companies] = await Promise.all([
    listPlatformUsers(),
    listPlatformCompanies(),
  ]);

  return Response.json({
    users,
    companies,
    currentUserId: session.user.id,
  });
}
