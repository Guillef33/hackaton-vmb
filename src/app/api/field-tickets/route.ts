import { auth } from "@/lib/auth/server";
import { canEditCompany } from "@/lib/members";
import {
  LogisticsError,
  createFieldTicket,
  type NewFieldTicket,
} from "@/lib/logistics";
import { isUuid } from "@/lib/validation";

function optionalText(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

function optionalNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export async function POST(request: Request) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null) {
    return Response.json({ error: "Body inválido" }, { status: 400 });
  }

  const value = body as Record<string, unknown>;
  const companyId = typeof value.company_id === "string" ? value.company_id : "";
  const tripId = typeof value.trip_id === "string" ? value.trip_id : "";

  if (!isUuid(companyId)) {
    return Response.json({ error: "`company_id` inválido" }, { status: 400 });
  }
  if (!isUuid(tripId)) {
    return Response.json({ error: "`trip_id` inválido" }, { status: 400 });
  }
  if (!(await canEditCompany(companyId, session.user.id))) {
    return Response.json({ error: "Sin permiso" }, { status: 403 });
  }

  const receiverName =
    typeof value.receiver_name === "string" ? value.receiver_name.trim() : "";
  if (!receiverName) {
    return Response.json(
      { error: "`receiver_name` es obligatorio" },
      { status: 400 },
    );
  }

  const rawLines = Array.isArray(value.lines) ? value.lines : [];
  if (rawLines.length > 50) {
    return Response.json({ error: "Demasiados ítems" }, { status: 400 });
  }

  const lines = rawLines.map((entry) => {
    const line = (entry ?? {}) as Record<string, unknown>;
    return {
      description:
        typeof line.description === "string" ? line.description.trim() : "",
      qty: Number(line.qty),
      unit: typeof line.unit === "string" ? line.unit.trim() : "unidad",
      unitPrice: Number(line.unit_price),
    };
  });

  const rawStandby = Array.isArray(value.standby) ? value.standby : [];
  if (rawStandby.length > 20) {
    return Response.json({ error: "Demasiados intervalos de espera" }, { status: 400 });
  }

  const standby = rawStandby.map((entry) => {
    const interval = (entry ?? {}) as Record<string, unknown>;
    return {
      startedAt: typeof interval.started_at === "string" ? interval.started_at : "",
      endedAt: typeof interval.ended_at === "string" ? interval.ended_at : "",
      reason: optionalText(interval.reason),
      rate: Number(interval.rate ?? 0),
    };
  });

  const payload: NewFieldTicket = {
    companyId,
    tripId,
    serviceType: optionalText(value.service_type),
    startedAt: optionalText(value.started_at),
    endedAt: optionalText(value.ended_at),
    receiverName,
    receiverDoc: optionalText(value.receiver_doc),
    receiverRole: optionalText(value.receiver_role),
    photoDataUrl:
      typeof value.photo_data_url === "string" ? value.photo_data_url : null,
    signatureDataUrl:
      typeof value.signature_data_url === "string"
        ? value.signature_data_url
        : null,
    lat: optionalNumber(value.lat),
    lng: optionalNumber(value.lng),
    accuracyM: optionalNumber(value.accuracy_m),
    notes: optionalText(value.notes),
    lines,
    standby,
    createdBy: session.user.email,
  };

  try {
    const ticket = await createFieldTicket(payload);
    return Response.json({ ticket }, { status: 201 });
  } catch (error) {
    if (error instanceof LogisticsError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
