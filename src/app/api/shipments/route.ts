import { auth } from "@/lib/auth/server";
import {
  createShipment,
  isShipmentStatus,
  listShipments,
  type NewShipment,
} from "@/lib/shipments";

export async function GET() {
  // Los envíos son de todas las empresas: sin sesión no se listan.
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const shipments = await listShipments();
  return Response.json({ shipments });
}

export async function POST(request: Request) {
  // Writes require a session: without it any anonymous caller could inject
  // rows into the demo shipments table.
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const input = parseShipment(body);

  if (typeof input === "string") {
    return Response.json({ error: input }, { status: 400 });
  }

  const shipment = await createShipment(input);
  return Response.json({ shipment }, { status: 201 });
}

function parseShipment(body: unknown): NewShipment | string {
  if (typeof body !== "object" || body === null) {
    return "Body must be a JSON object";
  }

  const { origin, destination, cargo, status } = body as Record<string, unknown>;

  if (typeof origin !== "string" || origin.trim() === "") {
    return "`origin` is required";
  }

  if (typeof destination !== "string" || destination.trim() === "") {
    return "`destination` is required";
  }

  if (cargo !== undefined && cargo !== null && typeof cargo !== "string") {
    return "`cargo` must be a string";
  }

  if (status !== undefined && !isShipmentStatus(status)) {
    return "`status` must be one of: pending, in_transit, delivered, cancelled";
  }

  return {
    origin: origin.trim(),
    destination: destination.trim(),
    cargo: typeof cargo === "string" && cargo.trim() !== "" ? cargo.trim() : null,
    status,
  };
}
