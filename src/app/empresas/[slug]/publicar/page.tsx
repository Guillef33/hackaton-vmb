import { Suspense } from "react";
import { io } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";
import { getCompanyBySlug } from "@/lib/companies";
import { canEditCompany } from "@/lib/members";
import { listRecentOrders, listSites } from "@/lib/orders";
import CompanyHeader from "@/components/companies/company-header";
import OrderForm from "@/app/publicar/order-form";

const dateFormat = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "short",
  timeStyle: "short",
});

const priorityLabel: Record<number, string> = {
  1: "Alta",
  2: "Media",
  3: "Baja",
};

const statusLabel: Record<string, string> = {
  pending: "Pendiente",
  scheduled: "Programado",
  in_transit: "En tránsito",
  delivered: "Entregado",
  postponed: "Postergado",
  cancelled: "Cancelado",
};

function PageSkeleton() {
  return (
    <div className="mx-auto h-72 w-full max-w-7xl animate-pulse rounded-xl border border-black/[.08] bg-black/[.03] dark:border-white/[.1] dark:bg-white/[.04]" />
  );
}

async function PublishContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  await io();
  const { slug } = await params;
  const company = await getCompanyBySlug(slug);

  if (!company) notFound();

  const { data: session } = await auth.getSession();

  if (!session?.user) {
    redirect(`/login?next=/empresas/${slug}/publicar`);
  }

  const allowed = await canEditCompany(company.id, session.user.id);

  if (!allowed) {
    return (
      <>
        <CompanyHeader company={company} />
        <div className="mx-auto w-full max-w-7xl px-6 py-10">
          <p className="rounded-lg border border-amber-500/30 bg-amber-500/[.06] p-4 text-sm text-amber-800 dark:text-amber-300">
            Tu usuario no tiene permiso de operador en {company.name}. Pedile a un
            owner/admin que te agregue desde el resumen de la empresa.
          </p>
        </div>
      </>
    );
  }

  const [sites, orders] = await Promise.all([
    listSites(company.id),
    listRecentOrders(company.id),
  ]);

  return (
    <>
      <CompanyHeader company={company} />
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-6 py-10">
      <div className="flex flex-col gap-2">
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-orange-600 dark:text-orange-400">
          Despacho de flota
        </p>
        <h2 className="text-3xl font-semibold tracking-tight">
          Publicar entregas
        </h2>
        <p className="max-w-2xl text-zinc-600 dark:text-zinc-400">
          Cargá un pedido de {company.name} con su ventana de recepción y la
          actividad que depende de él.
        </p>
      </div>

      <OrderForm sites={sites} companyId={company.id} />

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold tracking-tight">
          Pedidos publicados
        </h2>
        <div className="overflow-x-auto rounded-xl border border-black/[.08] dark:border-white/[.1]">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead className="bg-black/[.03] font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500 dark:bg-white/[.04] dark:text-zinc-400">
              <tr>
                <th className="px-4 py-3 font-medium">Código</th>
                <th className="px-4 py-3 font-medium">Cliente</th>
                <th className="px-4 py-3 font-medium">Destino</th>
                <th className="px-4 py-3 font-medium">Carga</th>
                <th className="px-4 py-3 font-medium">Prioridad</th>
                <th className="px-4 py-3 font-medium">Ventana</th>
                <th className="px-4 py-3 font-medium">Estado</th>
                <th className="px-4 py-3 font-medium">Publicado por</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[.06] dark:divide-white/[.08]">
              {orders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-6 text-zinc-500">
                    Todavía no hay pedidos.
                  </td>
                </tr>
              ) : (
                orders.map((order) => (
                  <tr key={order.id}>
                    <td className="px-4 py-3 font-mono text-xs">{order.code}</td>
                    <td className="px-4 py-3">{order.customer}</td>
                    <td className="px-4 py-3">{order.destination_name}</td>
                    <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">
                      {order.cargo} · {order.required_tons} t
                    </td>
                    <td className="px-4 py-3">
                      {priorityLabel[order.priority] ?? order.priority}
                    </td>
                    <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">
                      {dateFormat.format(order.window_start)} →{" "}
                      {dateFormat.format(order.window_end)}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                        {statusLabel[order.status] ?? order.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">
                      {order.created_by ?? "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
      </div>
    </>
  );
}

export default function CompanyPublishPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <main className="flex flex-1 flex-col">
      <Suspense fallback={<PageSkeleton />}>
        <PublishContent params={params} />
      </Suspense>
    </main>
  );
}
