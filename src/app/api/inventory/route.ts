import { getInventoryDashboard, listInventoryItems } from "@/lib/inventory";

export async function GET() {
  const [items, dashboard] = await Promise.all([
    listInventoryItems(),
    getInventoryDashboard(),
  ]);

  return Response.json({ items, dashboard });
}
