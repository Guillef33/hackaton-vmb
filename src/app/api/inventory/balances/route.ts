import { auth } from "@/lib/auth/server";
import { getMembership } from "@/lib/members";
import { listBalances, listLedger } from "@/lib/stock-control";

export async function GET(request: Request) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const companyId = new URL(request.url).searchParams.get("companyId");
  if (!companyId) {
    return Response.json({ error: "`companyId` is required" }, { status: 400 });
  }

  const role = await getMembership(companyId, session.user.id);
  if (role === null) {
    return Response.json({ error: "Sin acceso" }, { status: 403 });
  }

  const [balances, ledger] = await Promise.all([
    listBalances(companyId),
    listLedger(companyId),
  ]);

  return Response.json({ balances, ledger });
}
