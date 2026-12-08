import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { io } from "next/cache";
import { auth } from "@/lib/auth/server";
import { getCompanyBySlug } from "@/lib/companies";
import { getMembership } from "@/lib/members";
import { listCaiRanges } from "@/lib/compliance";
import { getTrip } from "@/lib/logistics";
import { listCustodyTransfers } from "@/lib/custody";
import {
  FIELD_TICKET_STATUS_LABELS,
  TRIP_STATUS_LABELS,
  TRIP_STATUS_STYLE,
  type TripStatus,
} from "@/lib/logistics-constants";
import CompanyHeader from "@/components/companies/company-header";
import TripActions from "@/components/trips/trip-actions";
import FieldTicketForm from "@/components/trips/field-ticket-form";
import TicketActions from "@/components/trips/ticket-actions";
import TripCustodyLink from "@/components/trips/trip-custody-link";

const STEP_ORDER: TripStatus[] = [
  "docs_pending",
  "ready",
  "dispatched",
  "received",
  "closed",
];

const GATE_STYLE: Record<string, string> = {
  ready:
    "border-emerald-500/30 bg-emerald-500/[.06] text-emerald-900 dark:text-emerald-200",
  warning:
    "border-amber-500/30 bg-amber-500/[.06] text-amber-900 dark:text-amber-200",
  blocked:
    "border-red-500/30 bg-red-500/[.06] text-red-900 dark:text-red-200",
};

const SEVERITY_STYLE: Record<string, string> = {
  B: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300",
  W: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
  I: "bg-zinc-100 text-zinc-700 dark:bg-white/10 dark:text-zinc-300",
};

function formatDateTime(value: string | null): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat("es-AR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
}

function money(value: number): string {
  return value.toLocaleString("es-AR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function TripSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-6 py-10">
      <div className="h-24 animate-pulse rounded-xl border border-black/[.08] bg-black/[.03] dark:border-white/[.1] dark:bg-white/[.04]" />
      <div className="h-96 animate-pulse rounded-2xl border border-black/[.08] bg-black/[.03] dark:border-white/[.1] dark:bg-white/[.04]" />
    </div>
  );
}

async function TripContent({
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
    redirect(`/login?next=/empresas/${slug}/viajes/${id}`);
  }

  const role = await getMembership(company.id, session.user.id);
  if (role === null) {
    return (
      <>
        <CompanyHeader company={company} />
        <div className="mx-auto w-full max-w-7xl px-6 py-10">
          <p className="text-zinc-600 dark:text-zinc-400">
            No tenés acceso a este viaje.
          </p>
        </div>
      </>
    );
  }

  const [trip, caiRanges, transfers] = await Promise.all([
    getTrip(company.id, id),
    listCaiRanges(company.id),
    listCustodyTransfers(company.id),
  ]);

  if (!trip) notFound();

  const editable = role !== "viewer";
  const activeStep = STEP_ORDER.indexOf(trip.status);
  const availableTransfers = transfers
    .filter(
      (transfer) =>
        !trip.custody.some((linked) => linked.id === transfer.id) &&
        transfer.status !== "received",
    )
    .map((transfer) => ({
      id: transfer.id,
      code: transfer.code,
      status: transfer.status,
    }));

  return (
    <>
      <CompanyHeader company={company} />

      <div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-6 py-10">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-2">
            <Link
              href={`/empresas/${company.slug}/viajes`}
              className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500 underline-offset-4 hover:underline"
            >
              ← Viajes
            </Link>
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="font-mono text-3xl font-semibold tracking-tight">
                {trip.code}
              </h2>
              <span
                className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${TRIP_STATUS_STYLE[trip.status]}`}
              >
                {TRIP_STATUS_LABELS[trip.status]}
              </span>
            </div>
            <p className="text-zinc-600 dark:text-zinc-400">
              {trip.operator_name ?? "Sin operadora"} ·{" "}
              {trip.service_type ?? "Sin servicio"} ·{" "}
              {trip.destination_name ?? "Sin destino"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1 rounded-lg border border-black/[.08] bg-black/[.02] p-1 dark:border-white/[.1] dark:bg-white/[.03]">
          {STEP_ORDER.map((step, index) => {
            const done = activeStep >= index && activeStep !== -1;
            return (
              <div
                key={step}
                className={`flex flex-1 items-center gap-2 rounded-md px-3 py-2 font-mono text-[10px] uppercase tracking-[0.1em] ${
                  done
                    ? "bg-foreground text-background"
                    : "text-zinc-500 dark:text-zinc-400"
                }`}
              >
                <span
                  className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[10px] ${
                    done
                      ? "bg-background/20"
                      : "border border-black/[.15] dark:border-white/[.2]"
                  }`}
                >
                  {index + 1}
                </span>
                {TRIP_STATUS_LABELS[step]}
              </div>
            );
          })}
        </div>

        <TripActions
          slug={company.slug}
          companyId={company.id}
          tripId={trip.id}
          status={trip.status}
          remitoId={trip.remito_id}
          remitoCode={trip.remito_code}
          caiRanges={caiRanges}
          defaults={{
            receiverName: `Recepción ${trip.destination_name ?? ""}`.trim(),
            origin: trip.origin_name ?? "",
            destination: trip.destination_name ?? "",
            cargo: trip.cargo_description ?? trip.cargo_type ?? "",
            qty: trip.qty ? String(trip.qty) : "1",
            unit: trip.unit,
            vehiclePlate: trip.vehicle_plate ?? "",
            driverName: trip.driver_name ?? "",
          }}
          editable={editable}
        />

        <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
          <section className="rounded-xl border border-black/[.08] bg-white p-5 dark:border-white/[.1] dark:bg-zinc-950">
            <h3 className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500 dark:text-zinc-400">
              Datos del viaje
            </h3>
            <dl className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Vehículo" value={trip.vehicle_plate} mono />
              <Field label="Chofer" value={trip.driver_name} />
              <Field label="DNI / legajo" value={trip.driver_document} mono />
              <Field label="Tipo de carga" value={trip.cargo_type} />
              <Field label="Descripción" value={trip.cargo_description} />
              <Field
                label="Cantidad"
                value={trip.qty ? `${trip.qty} ${trip.unit}` : null}
              />
              <Field label="Origen" value={trip.origin_name} />
              <Field label="Destino" value={trip.destination_name} />
              <Field
                label="Programado"
                value={trip.scheduled_for ? formatDateTime(trip.scheduled_for) : null}
              />
              <Field label="Notas" value={trip.notes} />
            </dl>
          </section>

          <section className="flex flex-col gap-4">
            <div
              className={`rounded-xl border p-5 ${
                trip.check
                  ? GATE_STYLE[trip.check.override_reason ? "warning" : trip.check.result]
                  : "border-black/[.08] bg-white dark:border-white/[.1] dark:bg-zinc-950"
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-mono text-[10px] uppercase tracking-[0.16em]">
                  Gate de despacho
                </h3>
                {trip.check ? (
                  <span className="font-mono text-[10px] uppercase tracking-[0.12em]">
                    {trip.check.override_reason ? "override" : trip.check.result}
                  </span>
                ) : (
                  <span className="font-mono text-[10px] uppercase tracking-[0.12em]">
                    sin control
                  </span>
                )}
              </div>

              {!trip.check && (
                <p className="mt-3 text-sm opacity-80">
                  Este viaje no tiene un control de despacho vinculado. Se creó
                  manualmente.
                </p>
              )}

              {trip.check?.override_reason && (
                <p className="mt-3 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs">
                  Excepción autorizada por {trip.check.overridden_by ?? "—"}:{" "}
                  {trip.check.override_reason}
                </p>
              )}

              {trip.check && (
                <ul className="mt-3 flex flex-col gap-2">
                  {trip.check.reasons.map((reason) => (
                    <li
                      key={`${reason.requirement_id}-${reason.document_type_code}`}
                      className="flex items-start gap-2 rounded-md border border-black/[.08] bg-white/60 px-3 py-2 text-xs dark:border-white/[.1] dark:bg-black/20"
                    >
                      <span
                        className={`mt-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 font-mono text-[10px] font-semibold ${SEVERITY_STYLE[reason.severity] ?? SEVERITY_STYLE.I}`}
                      >
                        {reason.severity}
                      </span>
                      <div>
                        <p className="font-medium">{reason.message}</p>
                        <p className="opacity-70">
                          {reason.status}
                          {reason.valid_to ? ` · ${reason.valid_to}` : ""}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              <Link
                href={`/empresas/${company.slug}/cumplimiento`}
                className="mt-3 inline-block font-mono text-[10px] uppercase tracking-[0.12em] underline-offset-4 hover:underline"
              >
                Abrir legajo
              </Link>
            </div>

            <div className="rounded-xl border border-black/[.08] bg-white p-5 dark:border-white/[.1] dark:bg-zinc-950">
              <h3 className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500 dark:text-zinc-400">
                Cadena de custodia
              </h3>
              {trip.custody.length === 0 ? (
                <p className="mt-3 text-sm text-zinc-500">
                  Sin transferencia vinculada.{" "}
                  <Link
                    href={`/empresas/${company.slug}/custodia`}
                    className="underline-offset-4 hover:underline"
                  >
                    Abrir custodia
                  </Link>
                </p>
              ) : (
                <ul className="mt-3 flex flex-col gap-2">
                  {trip.custody.map((transfer) => (
                    <li
                      key={transfer.id}
                      className="flex items-center justify-between gap-3 rounded-md border border-black/[.06] px-3 py-2 text-xs dark:border-white/[.08]"
                    >
                      <div>
                        <p className="font-mono font-medium">{transfer.code}</p>
                        <p className="text-zinc-500">
                          {transfer.driver_name} · {transfer.events} eventos
                        </p>
                      </div>
                      <Link
                        href={`/empresas/${company.slug}/custodia/${transfer.id}`}
                        className="text-orange-600 underline-offset-4 hover:underline dark:text-orange-400"
                      >
                        Abrir
                      </Link>
                    </li>
                  ))}
                </ul>
              )}

              {editable && availableTransfers.length > 0 && (
                <TripCustodyLink
                  companyId={company.id}
                  tripId={trip.id}
                  transfers={availableTransfers}
                />
              )}
            </div>
          </section>
        </div>

        <section className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h3 className="text-xl font-semibold tracking-tight">
                Field tickets
              </h3>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                Servicio concluido, espera medida y evidencia de recepción.
              </p>
            </div>
            {editable && (
              <FieldTicketForm
                companyId={company.id}
                tripId={trip.id}
                defaultService={trip.service_type}
              />
            )}
          </div>

          {trip.tickets.length === 0 ? (
            <p className="rounded-xl border border-dashed border-black/[.12] px-4 py-8 text-center text-sm text-zinc-500 dark:border-white/[.15]">
              Todavía no hay field ticket. Sin él, la factura no tiene prueba de
              conclusión del servicio.
            </p>
          ) : (
            trip.tickets.map((ticket) => (
              <article
                key={ticket.id}
                className="rounded-xl border border-black/[.08] bg-white p-5 dark:border-white/[.1] dark:bg-zinc-950"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-sm font-semibold">{ticket.code}</p>
                    <p className="text-xs text-zinc-500">
                      {FIELD_TICKET_STATUS_LABELS[ticket.status]} ·{" "}
                      {ticket.receiver_name ?? "sin receptor"}
                      {ticket.receiver_role ? ` (${ticket.receiver_role})` : ""}
                    </p>
                  </div>
                  {editable && (
                    <TicketActions
                      companyId={company.id}
                      ticketId={ticket.id}
                      status={ticket.status}
                    />
                  )}
                </div>

                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500">
                      Ítems
                    </p>
                    <ul className="mt-2 flex flex-col gap-1 text-xs">
                      {ticket.lines.map((line) => (
                        <li key={line.id} className="flex justify-between gap-3">
                          <span>{line.description}</span>
                          <span className="font-mono text-zinc-500">
                            {line.qty} {line.unit} · {money(line.amount)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500">
                      Espera
                    </p>
                    <ul className="mt-2 flex flex-col gap-1 text-xs">
                      {ticket.standby.length === 0 && (
                        <li className="text-zinc-500">Sin espera declarada</li>
                      )}
                      {ticket.standby.map((interval) => (
                        <li key={interval.id} className="flex justify-between gap-3">
                          <span>
                            {interval.minutes} min · {interval.reason ?? "—"}
                          </span>
                          <span className="font-mono text-zinc-500">
                            {money(interval.amount)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-end justify-between gap-4 border-t border-black/[.06] pt-3 dark:border-white/[.08]">
                  <div className="flex flex-wrap items-center gap-3">
                    {ticket.photo_data_url && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={ticket.photo_data_url}
                        alt="Evidencia de recepción"
                        className="h-20 w-auto rounded-md border border-black/[.1] object-cover dark:border-white/[.15]"
                      />
                    )}
                    {ticket.signature_data_url && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={ticket.signature_data_url}
                        alt="Firma del receptor"
                        className="h-20 w-auto rounded-md border border-black/[.1] bg-white object-contain dark:border-white/[.15]"
                      />
                    )}
                    {ticket.lat !== null && ticket.lng !== null && (
                      <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-zinc-500">
                        GPS {ticket.lat.toFixed(4)}, {ticket.lng.toFixed(4)}
                        {ticket.accuracy_m ? ` ±${ticket.accuracy_m}m` : ""}
                      </span>
                    )}
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500">
                      Total
                    </p>
                    <p className="text-lg font-semibold">{money(ticket.total)}</p>
                    {ticket.hash && (
                      <p className="font-mono text-[9px] text-zinc-400">
                        SHA-256 {ticket.hash.slice(0, 16)}…
                      </p>
                    )}
                  </div>
                </div>
              </article>
            ))
          )}
        </section>

        <section className="rounded-xl border border-black/[.08] bg-white p-5 dark:border-white/[.1] dark:bg-zinc-950">
          <h3 className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500 dark:text-zinc-400">
            Línea de tiempo
          </h3>
          <ol className="mt-4 flex flex-col gap-3">
            {trip.timeline.map((entry, index) => (
              <li key={`${entry.at}-${index}`} className="flex gap-3">
                <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-orange-500" />
                <div>
                  <p className="text-sm font-medium">{entry.title}</p>
                  <p className="text-xs text-zinc-500">
                    {formatDateTime(entry.at)} · {entry.detail}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </>
  );
}

function Field({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string | null;
  mono?: boolean;
}) {
  return (
    <div>
      <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500">
        {label}
      </dt>
      <dd className={`mt-1 text-sm ${mono ? "font-mono" : ""}`}>
        {value ?? "—"}
      </dd>
    </div>
  );
}

export default async function TripPage({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}) {
  return (
    <Suspense fallback={<TripSkeleton />}>
      <TripContent params={params} />
    </Suspense>
  );
}
