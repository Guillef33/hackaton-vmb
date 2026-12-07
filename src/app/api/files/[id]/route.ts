import { auth } from "@/lib/auth/server";
import { getMembership } from "@/lib/members";
import { getObject } from "@/lib/storage";
import { isUuid } from "@/lib/validation";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  if (!isUuid(id)) {
    return Response.json({ error: "Identificador inválido" }, { status: 400 });
  }

  const companyId = new URL(request.url).searchParams.get("companyId");
  if (!isUuid(companyId)) {
    return Response.json({ error: "`companyId` inválido" }, { status: 400 });
  }

  const role = await getMembership(companyId, session.user.id);
  if (role === null) {
    return Response.json({ error: "Sin acceso" }, { status: 403 });
  }

  const object = await getObject(companyId, id);
  if (!object) {
    return Response.json({ error: "Archivo no encontrado" }, { status: 404 });
  }

  const safeName = object.fileName.replace(/["\r\n]/g, "_");
  const body = new Blob([new Uint8Array(object.data)], {
    type: object.mimeType,
  });

  return new Response(body, {
    headers: {
      "Content-Type": object.mimeType,
      "Content-Length": String(object.sizeBytes),
      "Content-Disposition": `inline; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(
        object.fileName,
      )}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
