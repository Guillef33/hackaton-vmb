import { sql } from "@/lib/db";

export async function GET() {
  try {
    const { rows } = await sql<{ ok: number; database: string }>(
      "select 1 as ok, current_database() as database",
    );

    return Response.json({
      status: "ok",
      service: "neon-postgres",
      database: rows[0].database,
      branch: process.env.NEON_BRANCH ?? null,
    });
  } catch (error) {
    return Response.json(
      {
        status: "error",
        service: "neon-postgres",
        message: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 503 },
    );
  }
}
