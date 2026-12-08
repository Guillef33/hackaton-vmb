import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { io } from "next/cache";
import { getPublicRemito } from "@/lib/logistics";

export const metadata = {
  title: "Verificación de remito",
  robots: { index: false, follow: false },
};

const dateTimeFormat = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "long",
  timeStyle: "short",
});

function VerifySkeleton() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-100 px-4 py-10 dark:bg-zinc-950">
      <div className="h-96 w-full max-w-xl animate-pulse rounded-2xl border border-zinc-300 bg-white dark:border-zinc-800 dark:bg-zinc-900" />
    </main>
  );
}

async function VerifyContent({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  await io();
  const { code } = await params;
  const remito = await getPublicRemito(decodeURIComponent(code));

  if (!remito) notFound();

  return (
    <main className="flex min-h-screen flex-col items-center bg-zinc-100 px-4 py-10 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <div className="w-full max-w-xl">
        <div className="flex items-center justify-between gap-3">
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-500">
            Verificación pública
          </p>
          <span
            className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium ${
              remito.status === "issued"
                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300"
                : "bg-zinc-200 text-zinc-700 dark:bg-white/10 dark:text-zinc-300"
            }`}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-current" />
            {remito.status === "issued" ? "Documento válido" : remito.status}
          </span>
        </div>

        <article className="mt-4 rounded-2xl border border-zinc-300 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <header className="border-b border-zinc-200 pb-4 dark:border-zinc-800">
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500">
              Remito digital · RG 5678/2025
            </p>
            <h1 className="mt-1 font-mono text-2xl font-semibold tracking-tight">
              {remito.code}
            </h1>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              {remito.company_name}
              {remito.company_cuit ? ` · CUIT ${remito.company_cuit}` : ""}
            </p>
          </header>

          <dl className="grid gap-4 py-4 sm:grid-cols-2">
            <Field
              label="Emitido"
              value={dateTimeFormat.format(new Date(remito.issued_at))}
            />
            <Field
              label="Punto de venta / número"
              value={`${String(remito.point_of_sale).padStart(4, "0")} · ${String(remito.number).padStart(8, "0")}`}
              mono
            />
            <Field label="Origen" value={remito.origin} />
            <Field label="Destino" value={remito.destination} />
            <Field label="Destinatario" value={remito.receiver_name} />
            <Field label="Vehículo" value={remito.vehicle_plate ?? "—"} mono />
            <Field label="Mercadería" value={remito.cargo} />
            <Field
              label="Cantidad"
              value={`${remito.qty.toLocaleString("es-AR")} ${remito.unit}`}
            />
          </dl>

          <div className="border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">
              CAI
            </p>
            <p className="mt-1 font-mono text-sm">{remito.cai}</p>
            <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">
              Huella del documento
            </p>
            <p className="mt-1 break-all font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
              {remito.hash}
            </p>
          </div>
        </article>

        <p className="mt-4 text-center text-xs text-zinc-500">
          Esta página solo muestra los datos impresos en el documento de
          traslado. La verificación no reemplaza el control de la autoridad
          competente.
        </p>

        <div className="mt-6 text-center">
          <Link
            href="/"
            className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500 underline-offset-4 hover:underline"
          >
            Ir al inicio
          </Link>
        </div>
      </div>
    </main>
  );
}

function Field({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div>
      <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500">
        {label}
      </dt>
      <dd className={`mt-1 text-sm ${mono ? "font-mono" : ""}`}>{value}</dd>
    </div>
  );
}

export default function VerifyRemitoPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  return (
    <Suspense fallback={<VerifySkeleton />}>
      <VerifyContent params={params} />
    </Suspense>
  );
}
