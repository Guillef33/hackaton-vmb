import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { headers } from "next/headers";
import { io } from "next/cache";
import QRCode from "qrcode";
import { auth } from "@/lib/auth/server";
import { getCompanyBySlug } from "@/lib/companies";
import { getMembership } from "@/lib/members";
import { getRemito } from "@/lib/compliance";
import PrintButton from "@/components/compliance/print-button";

const dateTimeFormat = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "long",
  timeStyle: "short",
});

function RemitoSkeleton() {
  return (
    <div className="mx-auto w-full max-w-3xl px-6 py-10">
      <div className="h-[720px] animate-pulse rounded-xl border border-black/[.08] bg-black/[.03] dark:border-white/[.1] dark:bg-white/[.04]" />
    </div>
  );
}

async function RemitoContent({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}) {
  await io();
  const { slug, id } = await params;
  const company = await getCompanyBySlug(slug);

  if (!company) notFound();

  const { data: session } = await auth.getSession();
  if (!session?.user) {
    redirect(`/login?next=/empresas/${slug}/remitos/${id}`);
  }

  const role = await getMembership(company.id, session.user.id);
  if (role === null) {
    return (
      <div className="mx-auto w-full max-w-3xl px-6 py-10">
        <p className="text-zinc-600 dark:text-zinc-400">
          No tenés acceso a este remito.
        </p>
      </div>
    );
  }

  const remito = await getRemito(company.id, id);
  if (!remito) notFound();

  const requestHeaders = await headers();
  const host =
    requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "";
  const proto = requestHeaders.get("x-forwarded-proto") ?? "http";
  const verifyUrl = host
    ? `${proto}://${host}/v/${encodeURIComponent(remito.code)}`
    : remito.qr_payload;

  const qr = await QRCode.toDataURL(verifyUrl, {
    margin: 1,
    width: 220,
    errorCorrectionLevel: "M",
  });

  return (
    <div className="min-h-screen bg-white text-zinc-900 print:bg-white">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-6 py-10 print:max-w-none print:px-0 print:py-0">
        <div className="flex items-center justify-between gap-4 print:hidden">
          <Link
            href={`/empresas/${slug}/cumplimiento`}
            className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500 underline-offset-4 hover:underline"
          >
            ← Volver a cumplimiento
          </Link>
          <PrintButton />
        </div>

        <article className="rounded-xl border-2 border-zinc-900 p-8 print:rounded-none print:border-0 print:p-0">
          <header className="flex flex-wrap items-start justify-between gap-6 border-b border-zinc-300 pb-6">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-500">
                Documento de traslado
              </p>
              <h1 className="mt-1 text-3xl font-semibold tracking-tight">
                Remito digital
              </h1>
              <p className="mt-1 font-mono text-sm">{remito.code}</p>
            </div>
            <div className="text-right text-sm">
              <p className="font-semibold">{remito.company_name}</p>
              <p>CUIT: {remito.company_cuit ?? "Pendiente"}</p>
              <p>{remito.company_address ?? "Domicilio pendiente"}</p>
              <p className="mt-2 text-xs text-zinc-500">
                {dateTimeFormat.format(new Date(remito.issued_at))}
              </p>
            </div>
          </header>

          <section className="grid gap-6 border-b border-zinc-300 py-6 sm:grid-cols-3">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                Punto de venta
              </p>
              <p className="mt-1 text-lg font-semibold">
                {String(remito.point_of_sale).padStart(4, "0")}
              </p>
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                Número
              </p>
              <p className="mt-1 text-lg font-semibold">
                {String(remito.number).padStart(8, "0")}
              </p>
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                CAI
              </p>
              <p className="mt-1 font-mono text-sm">{remito.cai}</p>
            </div>
          </section>

          <section className="grid gap-6 border-b border-zinc-300 py-6 sm:grid-cols-2">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                Origen
              </p>
              <p className="mt-1 text-sm font-medium">{remito.origin}</p>
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                Destino
              </p>
              <p className="mt-1 text-sm font-medium">{remito.destination}</p>
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                Destinatario
              </p>
              <p className="mt-1 text-sm font-medium">{remito.receiver_name}</p>
              <p className="text-xs text-zinc-500">
                {remito.receiver_doc ?? "Sin documento"}
              </p>
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                Transporte
              </p>
              <p className="mt-1 text-sm font-medium">
                {remito.vehicle_plate ?? "Sin patente"}
              </p>
              <p className="text-xs text-zinc-500">
                {remito.driver_name ?? "Sin chofer"}
              </p>
            </div>
          </section>

          <section className="border-b border-zinc-300 py-6">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">
              Mercadería
            </p>
            <div className="mt-3 flex items-end justify-between gap-4">
              <p className="text-lg font-medium">{remito.cargo}</p>
              <p className="text-lg font-semibold">
                {remito.qty.toLocaleString("es-AR")} {remito.unit}
              </p>
            </div>
          </section>

          <footer className="flex flex-wrap items-end justify-between gap-6 pt-6">
            <div className="max-w-md text-[11px] leading-relaxed text-zinc-500">
              <p>
                Documento generado en formato digital conforme RG 5678/2025.
                Debe estar disponible durante todo el traslado y conservarse
                por al menos dos años.
              </p>
              <p className="mt-2">
                Escaneá el código QR para verificar el documento en línea.
                Contiene el número de remito, el CAI y el punto de venta.
              </p>
            </div>
            <div className="text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qr} alt="QR del remito" className="h-36 w-36" />
              <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.12em] text-zinc-500">
                Verificación digital
              </p>
            </div>
          </footer>
        </article>
      </div>
    </div>
  );
}

export default async function RemitoPage({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}) {
  return (
    <Suspense fallback={<RemitoSkeleton />}>
      <RemitoContent params={params} />
    </Suspense>
  );
}
