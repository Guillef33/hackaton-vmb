import { auth } from "@/lib/auth/server";
import { isPlatformAdmin } from "@/lib/admin";
import { createCompany, type DistributionMode } from "@/lib/companies";

const DISTRIBUTION_MODES: DistributionMode[] = ["own", "external", "hybrid"];

export async function POST(request: Request) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Crear empresas es una operación de plataforma: solo el administrador.
  if (!(await isPlatformAdmin(session.user.id))) {
    return Response.json(
      { error: "Solo un administrador puede crear empresas" },
      { status: 403 },
    );
  }

  const body = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null) {
    return Response.json({ error: "Body must be a JSON object" }, { status: 400 });
  }

  const value = body as Record<string, unknown>;

  const name = typeof value.name === "string" ? value.name.trim() : "";
  if (!name) {
    return Response.json({ error: "`name` is required" }, { status: 400 });
  }

  const slug = typeof value.slug === "string" ? value.slug.trim().toLowerCase() : "";
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    return Response.json(
      { error: "`slug` must use lowercase letters, numbers and hyphens" },
      { status: 400 },
    );
  }

  const mode = DISTRIBUTION_MODES.includes(value.distribution_mode as DistributionMode)
    ? (value.distribution_mode as DistributionMode)
    : "own";

  try {
    const company = await createCompany(
      {
        slug,
        name,
        industry:
          typeof value.industry === "string" && value.industry.trim() !== ""
            ? value.industry.trim()
            : "Oil & Gas",
        description:
          typeof value.description === "string" && value.description.trim() !== ""
            ? value.description.trim()
            : null,
        distribution_mode: mode,
        distribution_provider:
          typeof value.distribution_provider === "string" &&
          value.distribution_provider.trim() !== ""
            ? value.distribution_provider.trim()
            : null,
      },
      { id: session.user.id, email: session.user.email },
    );

    return Response.json({ company }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    if (message.includes("duplicate key")) {
      return Response.json(
        { error: "Ya existe una empresa con ese slug" },
        { status: 409 },
      );
    }
    throw error;
  }
}
