"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import SignaturePad from "@/components/custody/signature-pad";
import {
  CUSTODY_ACTION_LABELS,
  CUSTODY_STATUS_LABELS,
  type CustodyAction,
  type CustodyDetail,
} from "@/lib/custody-constants";

const inputClass =
  "rounded-md border border-black/[.12] bg-transparent px-3 py-2 text-sm outline-none transition-colors focus:border-orange-500 dark:border-white/[.18]";

type Position = { lat: number; lng: number; accuracy: number | null };

async function compressPhoto(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const max = 1000;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);

  const context = canvas.getContext("2d");
  if (!context) throw new Error("No se pudo procesar la foto");

  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.7);
}

function getPosition(): Promise<Position> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Este dispositivo no soporta geolocalización"));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (result) =>
        resolve({
          lat: result.coords.latitude,
          lng: result.coords.longitude,
          accuracy: result.coords.accuracy ?? null,
        }),
      (error) => reject(new Error(error.message || "No se pudo obtener la ubicación")),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 0 },
    );
  });
}

export default function CustodyDetail({
  detail,
  canOverride,
}: {
  detail: CustodyDetail;
  canOverride: boolean;
}) {
  const router = useRouter();
  const { transfer, lines, events } = detail;

  const [mode, setMode] = useState<CustodyAction | null>(null);
  const [counterpart, setCounterpart] = useState("");
  const [notes, setNotes] = useState("");
  const [overrideReason, setOverrideReason] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [signature, setSignature] = useState<string | null>(null);
  const [position, setPosition] = useState<Position | null>(null);
  const [drafts, setDrafts] = useState<
    Record<string, { scan: string; qty: string }>
  >({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function openAction(action: CustodyAction) {
    setMode(action);
    setError(null);
    setPhoto(null);
    setSignature(null);
    setNotes("");
    setOverrideReason("");
    setCounterpart(
      action === "load"
        ? transfer.driver_name
        : action === "receive"
          ? ""
          : "",
    );

    const next: Record<string, { scan: string; qty: string }> = {};
    for (const line of lines) {
      next[line.id] = {
        scan: "",
        qty:
          action === "load"
            ? String(line.qty)
            : action === "receive"
              ? String(line.loaded_qty ?? line.qty)
              : "0",
      };
    }
    setDrafts(next);
  }

  async function locate() {
    setError(null);
    try {
      setPosition(await getPosition());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Sin ubicación");
    }
  }

  async function pickPhoto(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      setPhoto(await compressPhoto(file));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Foto inválida");
    }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!mode) return;

    if (!position) {
      setError("Obtené la ubicación antes de continuar.");
      return;
    }
    if (!counterpart.trim()) {
      setError("Indicá quién entrega o recibe.");
      return;
    }
    if (mode !== "dispute" && (!photo || !signature)) {
      setError("La foto y la firma son obligatorias en cada traspaso.");
      return;
    }
    if (mode === "dispute" && !notes.trim()) {
      setError("La disputa necesita un motivo.");
      return;
    }

    const payloadLines =
      mode === "dispute"
        ? []
        : lines.map((line) => ({
            line_id: line.id,
            scan_code: drafts[line.id]?.scan.trim() ?? "",
            qty: Number(drafts[line.id]?.qty ?? 0),
          }));

    if (
      mode !== "dispute" &&
      payloadLines.some((line) => line.scan_code === "")
    ) {
      setError("Escaneá o ingresá el código de cada bulto.");
      return;
    }

    setBusy(true);
    setError(null);

    const response = await fetch(
      `/api/custody/transfers/${transfer.id}/events`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: mode,
          counterpart_name: counterpart,
          lat: position.lat,
          lng: position.lng,
          accuracy_m: position.accuracy,
          photo,
          signature,
          notes: notes || null,
          override_reason: overrideReason || null,
          lines: payloadLines,
        }),
      },
    );

    const result = (await response.json()) as { error?: string };
    setBusy(false);

    if (!response.ok) {
      setError(result.error ?? "No se pudo registrar el evento.");
      return;
    }

    setMode(null);
    router.refresh();
  }

  const canLoad = transfer.status === "draft";
  const canReceive = transfer.status === "in_transit";
  const canDispute =
    transfer.status === "in_transit" || transfer.status === "received";

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Info label="Estado" value={CUSTODY_STATUS_LABELS[transfer.status]} />
        <Info label="Responsable actual" value={transfer.custodian_name ?? transfer.driver_name} />
        <Info
          label="Recorrido"
          value={`${transfer.from_location_code} → ${transfer.to_location_code}`}
        />
        <Info
          label="Bultos / unidades"
          value={`${transfer.lines_total} / ${transfer.units_total}`}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Info label="Chofer declarado" value={transfer.driver_name} />
        <Info label="Vehículo" value={transfer.vehicle_plate ?? "—"} />
        <Info label="Precinto" value={transfer.seal ?? "—"} />
        <Info label="Remito" value={transfer.reference ?? "—"} />
      </div>

      {transfer.dispute_reason && (
        <p className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300">
          Disputa: {transfer.dispute_reason}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {canLoad && (
          <button
            type="button"
            onClick={() => openAction("load")}
            className="rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background"
          >
            Registrar carga
          </button>
        )}
        {canReceive && (
          <button
            type="button"
            onClick={() => openAction("receive")}
            className="rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background"
          >
            Registrar recepción
          </button>
        )}
        {canDispute && (
          <button
            type="button"
            onClick={() => openAction("dispute")}
            className="rounded-md border border-red-500/40 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-500/10 dark:text-red-300"
          >
            Disputar
          </button>
        )}
      </div>

      {error && (
        <p className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300">
          {error}
        </p>
      )}

      {mode && (
        <form
          onSubmit={submit}
          className="flex flex-col gap-4 rounded-xl border border-orange-500/30 bg-orange-500/[.03] p-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-mono text-[10px] uppercase tracking-[0.16em] text-orange-600 dark:text-orange-400">
              {CUSTODY_ACTION_LABELS[mode]}
            </h3>
            <button
              type="button"
              onClick={() => setMode(null)}
              className="text-xs text-zinc-500 hover:text-foreground"
            >
              Cancelar
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium">
                {mode === "load"
                  ? "Chofer que retira"
                  : mode === "receive"
                    ? "Receptor"
                    : "Quién reporta la disputa"}
              </span>
              <input
                className={inputClass}
                value={counterpart}
                onChange={(event) => setCounterpart(event.target.value)}
                required
              />
            </label>

            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium">Notas / motivo</span>
              <input
                className={inputClass}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                required={mode === "dispute"}
              />
            </label>
          </div>

          {mode !== "dispute" && (
            <div className="overflow-x-auto rounded-lg border border-black/[.08] dark:border-white/[.1]">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="bg-black/[.03] font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500 dark:bg-white/[.04] dark:text-zinc-400">
                  <tr>
                    <th className="px-3 py-2 font-medium">Producto</th>
                    <th className="px-3 py-2 font-medium">Código esperado</th>
                    <th className="px-3 py-2 font-medium">Escaneo</th>
                    <th className="px-3 py-2 text-right font-medium">Cantidad</th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((line) => (
                    <tr
                      key={line.id}
                      className="border-t border-black/[.06] dark:border-white/[.08]"
                    >
                      <td className="px-3 py-2">
                        <span className="font-mono text-[10px] text-zinc-500">
                          {line.sku}
                        </span>{" "}
                        {line.name}
                      </td>
                      <td className="px-3 py-2 font-mono text-[11px]">
                        {line.scan_code}
                      </td>
                      <td className="px-3 py-2">
                        <input
                          className={`${inputClass} w-48 font-mono text-xs`}
                          value={drafts[line.id]?.scan ?? ""}
                          onChange={(event) =>
                            setDrafts((current) => ({
                              ...current,
                              [line.id]: {
                                ...current[line.id],
                                scan: event.target.value,
                              },
                            }))
                          }
                          placeholder={line.scan_code}
                          required
                        />
                      </td>
                      <td className="px-3 py-2 text-right">
                        <input
                          className={`${inputClass} w-24 text-right`}
                          type="number"
                          min="0"
                          step="0.001"
                          value={drafts[line.id]?.qty ?? ""}
                          onChange={(event) =>
                            setDrafts((current) => ({
                              ...current,
                              [line.id]: {
                                ...current[line.id],
                                qty: event.target.value,
                              },
                            }))
                          }
                          required
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex flex-wrap items-end gap-3">
            <button
              type="button"
              onClick={locate}
              className="rounded-md border border-black/[.12] px-3 py-2 text-sm hover:bg-black/[.04] dark:border-white/[.18] dark:hover:bg-white/[.06]"
            >
              Obtener ubicación
            </button>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              {position
                ? `Ubicación capturada (${position.accuracy ? `±${Math.round(position.accuracy)} m` : "precisión desconocida"})`
                : "La geocerca valida que estés en el sitio antes de cerrar el traspaso."}
            </p>
          </div>

          {mode !== "dispute" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs">
                <span className="font-medium">Foto de la evidencia</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={pickPhoto}
                  className="text-xs"
                />
                {photo && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={photo}
                    alt="Evidencia"
                    className="mt-2 h-24 w-auto rounded-md border border-black/[.08] object-cover dark:border-white/[.1]"
                  />
                )}
              </label>

              <div className="flex flex-col gap-1 text-xs">
                <span className="font-medium">Firma de la contraparte</span>
                <SignaturePad onChange={setSignature} />
              </div>
            </div>
          )}

          {canOverride && (
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium">
                Excepción de geocerca (solo owner/admin)
              </span>
              <input
                className={inputClass}
                value={overrideReason}
                onChange={(event) => setOverrideReason(event.target.value)}
                placeholder="Motivo por el que se autoriza fuera de la zona"
              />
            </label>
          )}

          <button
            type="submit"
            disabled={busy}
            className="self-start rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background disabled:opacity-50"
          >
            {busy ? "Registrando..." : `Confirmar ${CUSTODY_ACTION_LABELS[mode].toLowerCase()}`}
          </button>
        </form>
      )}

      <div className="overflow-x-auto rounded-xl border border-black/[.08] dark:border-white/[.1]">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="bg-black/[.03] font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500 dark:bg-white/[.04] dark:text-zinc-400">
            <tr>
              <th className="px-4 py-3 font-medium">Producto</th>
              <th className="px-4 py-3 font-medium">Código</th>
              <th className="px-4 py-3 text-right font-medium">Declarado</th>
              <th className="px-4 py-3 text-right font-medium">Cargado</th>
              <th className="px-4 py-3 text-right font-medium">Recibido</th>
              <th className="px-4 py-3 text-right font-medium">Diferencia</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => (
              <tr
                key={line.id}
                className="border-t border-black/[.06] dark:border-white/[.08]"
              >
                <td className="px-4 py-2">
                  <span className="font-mono text-[10px] text-zinc-500">
                    {line.sku}
                  </span>{" "}
                  {line.name}
                </td>
                <td className="px-4 py-2 font-mono text-[11px]">
                  {line.scan_code}
                </td>
                <td className="px-4 py-2 text-right font-mono">{line.qty}</td>
                <td className="px-4 py-2 text-right font-mono">
                  {line.loaded_qty ?? "—"}
                </td>
                <td className="px-4 py-2 text-right font-mono">
                  {line.received_qty ?? "—"}
                </td>
                <td
                  className={`px-4 py-2 text-right font-mono ${
                    line.variance === null
                      ? "text-zinc-400"
                      : line.variance === 0
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-red-600 dark:text-red-400"
                  }`}
                >
                  {line.variance === null ? "—" : line.variance}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-col gap-3">
        <h3 className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500 dark:text-zinc-400">
          Cadena de custodia
        </h3>
        {events.length === 0 && (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Todavía no hay eventos. La primera carga abre la cadena.
          </p>
        )}
        <ol className="flex flex-col gap-3">
          {events.map((event) => (
            <li
              key={event.id}
              className="rounded-lg border border-black/[.08] p-3 text-sm dark:border-white/[.1]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">
                  {CUSTODY_ACTION_LABELS[event.action]}
                </span>
                <span className="font-mono text-[10px] text-zinc-500">
                  {new Date(event.created_at).toLocaleString("es-AR")}
                </span>
              </div>
              <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                {event.actor_name ?? "—"} ({event.actor_role ?? "—"}) →{" "}
                {event.counterpart_name ?? "—"}
              </p>
              <p className="mt-1 font-mono text-[10px] text-zinc-500">
                geocerca:{" "}
                {event.geofence_ok === null
                  ? "sin sitio geolocalizado"
                  : event.geofence_ok
                    ? `OK (${Math.round(event.distance_m ?? 0)} m)`
                    : `fuera de zona (${Math.round(event.distance_m ?? 0)} m)`}
                {event.geofence_override_reason
                  ? ` · excepción: ${event.geofence_override_reason}`
                  : ""}
              </p>
              {event.notes && (
                <p className="mt-1 text-xs">{event.notes}</p>
              )}
              <div className="mt-2 flex flex-wrap gap-2">
                {event.photo_data_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={event.photo_data_url}
                    alt="Evidencia"
                    className="h-20 w-auto rounded border border-black/[.08] dark:border-white/[.1]"
                  />
                )}
                {event.signature_data_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={event.signature_data_url}
                    alt="Firma"
                    className="h-20 w-auto rounded border border-black/[.08] bg-white dark:border-white/[.1]"
                  />
                )}
              </div>
              <p className="mt-2 truncate font-mono text-[9px] text-zinc-400">
                hash {event.hash.slice(0, 16)}…
              </p>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-black/[.08] bg-white p-4 dark:border-white/[.1] dark:bg-zinc-950">
      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500 dark:text-zinc-400">
        {label}
      </p>
      <p className="mt-1 text-sm font-medium">{value}</p>
    </div>
  );
}
