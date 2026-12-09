import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";
import { getCompanyBySlug } from "@/lib/companies";
import { getMembership, type CompanyRole } from "@/lib/members";

/**
 * Exige sesión y membresía (o administrador de plataforma) para ver una
 * empresa. Sin sesión redirige al login; sin membresía responde 404 para no
 * revelar si la empresa existe.
 */
export async function requireCompanyMember(slug: string, nextPath: string) {
  const company = await getCompanyBySlug(slug);
  if (!company) notFound();

  const { data: session } = await auth.getSession();
  if (!session?.user) redirect(`/login?next=${encodeURIComponent(nextPath)}`);

  const role: CompanyRole | null = await getMembership(company.id, session.user.id);
  if (role === null) notFound();

  return { company, role, user: session.user };
}
