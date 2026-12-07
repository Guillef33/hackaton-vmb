import { sql } from "@/lib/db";

// Public liveness probe. It must never leak infrastructure details: no
// database name, branch, connection host or driver message reaches the
// response. The full error is logged server-side only.
export async function GET() {
  try {
    await sql("select 1");

    return Response.json(
      { status: "ok" },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (error) {
    console.error("[health] database check failed", error);

    return Response.json(
      { status: "error" },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }
}
