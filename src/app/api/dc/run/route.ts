import {
  DC_COMPANY_SLUG,
  DcError,
  isSameOriginRequest,
  runDcBot,
} from "@/lib/distribution-center";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: "Origen no permitido" }, { status: 403 });
  }

  try {
    const state = await runDcBot(DC_COMPANY_SLUG);
    return Response.json({ state });
  } catch (error) {
    if (error instanceof DcError) {
      return Response.json({ error: error.message }, { status: error.status });
    }

    console.error("dc run failed", error);
    return Response.json(
      { error: "No se pudo procesar el lote" },
      { status: 500 },
    );
  }
}
