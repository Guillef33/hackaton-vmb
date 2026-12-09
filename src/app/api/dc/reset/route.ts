import {
  DC_COMPANY_SLUG,
  DcError,
  isSameOriginRequest,
  resetDcDemo,
} from "@/lib/distribution-center";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return Response.json({ error: "Origen no permitido" }, { status: 403 });
  }

  try {
    const state = await resetDcDemo(DC_COMPANY_SLUG);
    return Response.json({ state });
  } catch (error) {
    if (error instanceof DcError) {
      return Response.json({ error: error.message }, { status: error.status });
    }

    console.error("dc reset failed", error);
    return Response.json(
      { error: "No se pudo reiniciar la demo" },
      { status: 500 },
    );
  }
}
