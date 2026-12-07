import { auth } from "@/lib/auth/server";
import { sql } from "@/lib/db";
import type { QueryParam } from "@/lib/db";
import { canAdminCompany } from "@/lib/members";
import { isSafeImageSource, isUuid } from "@/lib/validation";

const DISTRIBUTION_MODES = ["own", "external", "hybrid"] as const;

const COLUMNS: Record<string, string> = {
  name: "name",
  industry: "industry",
  description: "description",
  distribution_mode: "distribution_mode",
  distribution_provider: "distribution_provider",
  accent_color: "accent_color",
  plan_image_url: "plan_image_url",
};

export async function PATCH(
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

  if (!(await canAdminCompany(id, session.user.id))) {
    return Response.json(
      { error: "No tenés permiso para administrar esta empresa" },
      { status: 403 },
    );
  }

  const body = await request.json().catch(() => null);

  if (typeof body !== "object" || body === null) {
    return Response.json({ error: "Body must be a JSON object" }, { status: 400 });
  }

  const value = body as Record<string, unknown>;
  const updates: string[] = [];
  const values: QueryParam[] = [];
  let index = 1;

  for (const [key, column] of Object.entries(COLUMNS)) {
    if (value[key] === undefined) continue;

    if (key === "distribution_mode") {
      if (!DISTRIBUTION_MODES.includes(value[key] as (typeof DISTRIBUTION_MODES)[number])) {
        return Response.json(
          { error: "`distribution_mode` must be own, external or hybrid" },
          { status: 400 },
        );
      }
    }

    if (
      ["name", "industry", "description", "distribution_provider", "plan_image_url"].includes(
        key,
      ) &&
      value[key] !== null &&
      typeof value[key] !== "string"
    ) {
      return Response.json({ error: `\`${key}\` must be a string or null` }, { status: 400 });
    }

    if (key === "plan_image_url" && value[key] !== null) {
      const candidate =
        typeof value[key] === "string" ? value[key].trim() : "";
      if (candidate !== "" && !isSafeImageSource(candidate)) {
        return Response.json(
          { error: "`plan_image_url` must be an http(s) URL or a raster image data URL" },
          { status: 400 },
        );
      }
    }

    const raw = value[key];
    const normalized =
      typeof raw === "string" && key !== "accent_color" ? raw.trim() : raw;

    updates.push(`${column} = $${index}`);
    values.push((normalized === "" ? null : normalized) as QueryParam);
    index += 1;
  }

  if (updates.length === 0) {
    return Response.json({ error: "No fields to update" }, { status: 400 });
  }

  values.push(id);
  const { rows } = await sql(
    `update companies set ${updates.join(", ")} where id = $${index}
     returning id, slug, name, industry, description, distribution_mode,
               distribution_provider, accent_color, plan_image_url`,
    values,
  );

  if (rows[0] === undefined) {
    return Response.json({ error: "Company not found" }, { status: 404 });
  }

  return Response.json({ company: rows[0] });
}
