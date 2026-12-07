import { auth } from "@/lib/auth/server";
import { getInventoryDashboard, listInventoryItems } from "@/lib/inventory";
import { getMembership } from "@/lib/members";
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

  const [items, dashboard] = await Promise.all([
    listInventoryItems(companyId),
    getInventoryDashboard(companyId),
  ]);

  return Response.json({ items, dashboard });
}
