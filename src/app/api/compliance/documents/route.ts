import { auth } from "@/lib/auth/server";
import { canEditCompany, getMembership } from "@/lib/members";
import {
  ComplianceError,
  createDocument,
  listDocuments,
  type DocumentScope,
} from "@/lib/compliance";
import { ALLOWED_MIME_TYPES, MAX_FILE_BYTES } from "@/lib/storage";
import { isUuid } from "@/lib/validation";

const SCOPES: DocumentScope[] = ["company", "vehicle", "person", "cargo"];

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

  const documents = await listDocuments(companyId);
  return Response.json({ documents });
}

export async function POST(request: Request) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const form = await request.formData().catch(() => null);
  if (!form) {
    return Response.json({ error: "Se esperaba multipart/form-data" }, { status: 400 });
  }

  const companyId = String(form.get("company_id") ?? "");
  if (!isUuid(companyId)) {
    return Response.json({ error: "`company_id` inválido" }, { status: 400 });
  }

  if (!(await canEditCompany(companyId, session.user.id))) {
    return Response.json({ error: "Sin permiso" }, { status: 403 });
  }

  const documentTypeCode = String(form.get("document_type_code") ?? "").trim();
  if (!documentTypeCode) {
    return Response.json(
      { error: "`document_type_code` es obligatorio" },
      { status: 400 },
    );
  }

  const scopeType = String(form.get("scope_type") ?? "") as DocumentScope;
  if (!SCOPES.includes(scopeType)) {
    return Response.json({ error: "`scope_type` inválido" }, { status: 400 });
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return Response.json({ error: "Adjuntá un archivo" }, { status: 400 });
  }
  if (file.size <= 0) {
    return Response.json({ error: "El archivo está vacío" }, { status: 400 });
  }
  if (file.size > MAX_FILE_BYTES) {
    return Response.json(
      { error: "El archivo supera el máximo de 8 MB" },
      { status: 413 },
    );
  }
  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    return Response.json(
      { error: "Formato no permitido. Usá PDF, PNG, JPEG o WebP." },
      { status: 415 },
    );
  }

  try {
    const document = await createDocument({
      companyId,
      documentTypeCode,
      scopeType,
      scopeId: String(form.get("scope_id") ?? "").trim(),
      scopeLabel: String(form.get("scope_label") ?? "").trim() || null,
      issuer: String(form.get("issuer") ?? "").trim() || null,
      documentNumber: String(form.get("document_number") ?? "").trim() || null,
      validFrom: String(form.get("valid_from") ?? "").trim() || null,
      validTo: String(form.get("valid_to") ?? "").trim() || null,
      notes: String(form.get("notes") ?? "").trim() || null,
      file: {
        fileName: file.name,
        mimeType: file.type,
        data: Buffer.from(await file.arrayBuffer()),
      },
      createdBy: session.user.email,
    });

    return Response.json({ document }, { status: 201 });
  } catch (error) {
    if (error instanceof ComplianceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
