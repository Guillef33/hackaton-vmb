import { Suspense } from "react";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";
import { listRecentOrders, listSites } from "@/lib/orders";
import OrderForm from "./order-form";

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
    <div className="h-72 animate-pulse rounded-2xl border border-black/[.08] bg-black/[.03] dark:border-white/[.145] dark:bg-white/[.04]" />
  );
}

async function PublicarContent() {
  await io();
  const { data: session } = await auth.getSession();

  if (!session?.user) {
    redirect("/login");
  }

  const [sites, orders] = await Promise.all([listSites(), listRecentOrders()]);

  return (
    <div className="flex flex-col gap-10">
      <OrderForm sites={sites} />

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold tracking-tight">
          Pedidos publicados
        </h2>
        <div className="overflow-x-auto rounded-xl border border-black/[.08] dark:border-white/[.145]">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead className="bg-black/[.03] text-xs uppercase tracking-wide text-zinc-500 dark:bg-white/[.04] dark:text-zinc-400">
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
                  <td
                    colSpan={8}
                    className="px-4 py-6 text-zinc-600 dark:text-zinc-400"
                  >
                    Todavía no hay pedidos.
                  </td>
                </tr>
              ) : (
                orders.map((order) => (
                  <tr key={order.id}>
                    <td className="px-4 py-3 font-mono text-xs">
                      {order.code}
                    </td>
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
  );
}

export default function PublicarPage() {
  return (
    <main className="flex flex-1 justify-center bg-zinc-50 px-6 py-16 dark:bg-black">
      <div className="flex w-full max-w-5xl flex-col gap-6">
        <header className="flex flex-col gap-2">
          <span className="text-xs font-medium uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
            Despacho de flota
          </span>
          <h1 className="text-3xl font-semibold tracking-tight">
            Publicar entregas
          </h1>
          <p className="max-w-xl text-zinc-600 dark:text-zinc-400">
            Cargá un pedido con su ventana de recepción y la actividad que
            depende de él. Esa información es la base para decidir qué entrega
            reprogramar cuando un camión se demora.
          </p>
        </header>

        <Suspense fallback={<PageSkeleton />}>
          <PublicarContent />
        </Suspense>
      </div>
    </main>
  );
}
