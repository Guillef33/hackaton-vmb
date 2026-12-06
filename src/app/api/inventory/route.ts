import { getInventoryDashboard, listInventoryItems } from "@/lib/inventory";

export async function GET(request: Request) {
  const companyId = new URL(request.url).searchParams.get("companyId");

  if (!companyId) {
    return Response.json(
      { error: "`companyId` query param is required" },
      { status: 400 },
    );
  }

  const [items, dashboard] = await Promise.all([
    listInventoryItems(companyId),
    getInventoryDashboard(companyId),
  ]);

  return Response.json({ items, dashboard });
}
