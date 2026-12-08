"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import SignaturePad from "@/components/custody/signature-pad";

const inputClass =
  "rounded-md border border-black/[.12] bg-transparent px-3 py-2 text-sm outline-none transition-colors focus:border-orange-500 dark:border-white/[.18]";

type Line = { description: string; qty: string; unit: string; unitPrice: string };
type Standby = { startedAt: string; endedAt: string; rate: string; reason: string };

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

function standbyMinutes(interval: Standby): number {
  if (!interval.startedAt || !interval.endedAt) return 0;
  const start = new Date(interval.startedAt).getTime();
  const end = new Date(interval.endedAt).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0;
  return Math.round((end - start) / 60_000);
}

export default function FieldTicketForm({
  companyId,
  tripId,
  defaultService,
}: {
  companyId: string;
  tripId: string;
  defaultService: string | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [serviceType, setServiceType] = useState(defaultService ?? "");
  const [startedAt, setStartedAt] = useState("");
  const [endedAt, setEndedAt] = useState("");
  const [receiverName, setReceiverName] = useState("");
  const [receiverDoc, setReceiverDoc] = useState("");
  const [receiverRole, setReceiverRole] = useState("");
  const [notes, setNotes] = useState("");

  const [lines, setLines] = useState<Line[]>([
    { description: "", qty: "1", unit: "hora", unitPrice: "" },
  ]);
  const [standby, setStandby] = useState<Standby[]>([]);
  const [photo, setPhoto] = useState<string | null>(null);
  const [signature, setSignature] = useState<string | null>(null);
  const [position, setPosition] = useState<Position | null>(null);

  const linesTotal = lines.reduce(
    (acc, line) => acc + Number(line.qty || 0) * Number(line.unitPrice || 0),
    0,
  );
  const standbyTotal = standby.reduce(
    (acc, interval) =>
      acc + (standbyMinutes(interval) / 60) * Number(interval.rate || 0),
    0,
  );

  async function onPhoto(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      setPhoto(await compressPhoto(file));
    } catch {
      setError("No se pudo procesar la foto.");
    }
  }

  async function capturePosition() {
    try {
      setPosition(await getPosition());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Sin ubicación");
    }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (standby.some((interval) => !interval.startedAt || !interval.endedAt)) {
      setError("Completá el inicio y el fin de cada intervalo de espera.");
      return;
    }

    setBusy(true);

    const response = await fetch("/api/field-tickets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        company_id: companyId,
        trip_id: tripId,
        service_type: serviceType,
        started_at: startedAt ? new Date(startedAt).toISOString() : null,
        ended_at: endedAt ? new Date(endedAt).toISOString() : null,
        receiver_name: receiverName,
        receiver_doc: receiverDoc,
        receiver_role: receiverRole,
        notes,
        photo_data_url: photo,
        signature_data_url: signature,
        lat: position?.lat ?? null,
        lng: position?.lng ?? null,
        accuracy_m: position?.accuracy ?? null,
        lines: lines
          .filter((line) => line.description.trim() !== "")
          .map((line) => ({
            description: line.description,
            qty: Number(line.qty),
            unit: line.unit,
            unit_price: Number(line.unitPrice || 0),
          })),
        standby: standby.map((interval) => ({
          started_at: new Date(interval.startedAt).toISOString(),
          ended_at: new Date(interval.endedAt).toISOString(),
          reason: interval.reason,
          rate: Number(interval.rate || 0),
        })),
      }),
    });
    const payload = (await response.json().catch(() => null)) as
      | { error?: string }
      | null;
    setBusy(false);

    if (!response.ok) {
      setError(payload?.error ?? "No se pudo emitir el field ticket.");
      return;
    }

    setOpen(false);
    router.refresh();
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="self-start rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background"
      >
        Emitir field ticket
      </button>
    );
  }

  return (
    <form
      onSubmit={submit}
      className="flex flex-col gap-4 rounded-xl border border-orange-500/30 bg-orange-500/[.03] p-4"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-orange-600 dark:text-orange-400">
            Field ticket + espera
          </p>
          <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
            Es la prueba de que el servicio se concluyó. Sin esto, la factura
            nace observada.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500 hover:underline"
        >
          Cerrar
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-xs">
          <span className="font-medium">Servicio</span>
          <input
            className={inputClass}
            value={serviceType}
            onChange={(event) => setServiceType(event.target.value)}
            placeholder="Alquiler de hidrogrúa"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs">
          <span className="font-medium">Receptor</span>
          <input
            className={inputClass}
            value={receiverName}
            onChange={(event) => setReceiverName(event.target.value)}
            required
          />
        </label>
        <label className="flex flex-col gap-1 text-xs">
          <span className="font-medium">DNI / legajo</span>
          <input
            className={inputClass}
            value={receiverDoc}
            onChange={(event) => setReceiverDoc(event.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs">
          <span className="font-medium">Rol del receptor</span>
          <input
            className={inputClass}
            value={receiverRole}
            onChange={(event) => setReceiverRole(event.target.value)}
            placeholder="Site supervisor, guardia..."
          />
        </label>
        <label className="flex flex-col gap-1 text-xs">
          <span className="font-medium">Inicio del servicio</span>
          <input
            className={inputClass}
            type="datetime-local"
            value={startedAt}
            onChange={(event) => setStartedAt(event.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs">
          <span className="font-medium">Fin del servicio</span>
          <input
            className={inputClass}
            type="datetime-local"
            value={endedAt}
            onChange={(event) => setEndedAt(event.target.value)}
          />
        </label>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">
            Ítems
          </p>
          <button
            type="button"
            onClick={() =>
              setLines((current) => [
                ...current,
                { description: "", qty: "1", unit: "unidad", unitPrice: "" },
              ])
            }
            className="font-mono text-[10px] uppercase tracking-[0.12em] text-orange-600 hover:underline dark:text-orange-400"
          >
            + Ítem
          </button>
        </div>

        {lines.map((line, index) => (
          <div key={index} className="grid gap-2 sm:grid-cols-[1fr_80px_80px_110px]">
            <input
              className={inputClass}
              value={line.description}
              onChange={(event) =>
                setLines((current) =>
                  current.map((entry, position) =>
                    position === index
                      ? { ...entry, description: event.target.value }
                      : entry,
                  ),
                )
              }
              placeholder="Descripción"
            />
            <input
              className={inputClass}
              type="number"
              min="0.001"
              step="0.001"
              value={line.qty}
              onChange={(event) =>
                setLines((current) =>
                  current.map((entry, position) =>
                    position === index
                      ? { ...entry, qty: event.target.value }
                      : entry,
                  ),
                )
              }
            />
            <input
              className={inputClass}
              value={line.unit}
              onChange={(event) =>
                setLines((current) =>
                  current.map((entry, position) =>
                    position === index
                      ? { ...entry, unit: event.target.value }
                      : entry,
                  ),
                )
              }
              placeholder="hora"
            />
            <input
              className={inputClass}
              type="number"
              min="0"
              step="0.01"
              value={line.unitPrice}
              onChange={(event) =>
                setLines((current) =>
                  current.map((entry, position) =>
                    position === index
                      ? { ...entry, unitPrice: event.target.value }
                      : entry,
                  ),
                )
              }
              placeholder="USD/h"
            />
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500">
            Espera / standby
          </p>
          <button
            type="button"
            onClick={() =>
              setStandby((current) => [
                ...current,
                { startedAt: "", endedAt: "", rate: "", reason: "Espera en locación" },
              ])
            }
            className="font-mono text-[10px] uppercase tracking-[0.12em] text-orange-600 hover:underline dark:text-orange-400"
          >
            + Intervalo
          </button>
        </div>

        {standby.length === 0 && (
          <p className="text-xs text-zinc-500">
            Sin intervalos cargados. Si el equipo esperó, cargalo acá: es lo que
            después se factura.
          </p>
        )}

        {standby.map((interval, index) => (
          <div key={index} className="grid gap-2 sm:grid-cols-2">
            <input
              className={inputClass}
              type="datetime-local"
              value={interval.startedAt}
              onChange={(event) =>
                setStandby((current) =>
                  current.map((entry, position) =>
                    position === index
                      ? { ...entry, startedAt: event.target.value }
                      : entry,
                  ),
                )
              }
            />
            <input
              className={inputClass}
              type="datetime-local"
              value={interval.endedAt}
              onChange={(event) =>
                setStandby((current) =>
                  current.map((entry, position) =>
                    position === index
                      ? { ...entry, endedAt: event.target.value }
                      : entry,
                  ),
                )
              }
            />
            <input
              className={inputClass}
              value={interval.reason}
              onChange={(event) =>
                setStandby((current) =>
                  current.map((entry, position) =>
                    position === index
                      ? { ...entry, reason: event.target.value }
                      : entry,
                  ),
                )
              }
              placeholder="Motivo"
            />
            <input
              className={inputClass}
              type="number"
              min="0"
              step="0.01"
              value={interval.rate}
              onChange={(event) =>
                setStandby((current) =>
                  current.map((entry, position) =>
                    position === index
                      ? { ...entry, rate: event.target.value }
                      : entry,
                  ),
                )
              }
              placeholder="Tarifa por hora"
            />
            <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-zinc-500">
              {standbyMinutes(interval)} min
            </p>
          </div>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-xs">
          <span className="font-medium">Foto de la recepción</span>
          <input
            className={inputClass}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={onPhoto}
          />
          {photo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={photo}
              alt="Evidencia"
              className="mt-2 h-24 w-auto rounded-md border border-black/[.1] object-cover dark:border-white/[.15]"
            />
          )}
        </label>

        <div className="flex flex-col gap-1 text-xs">
          <span className="font-medium">Firma del receptor</span>
          <SignaturePad onChange={setSignature} />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={capturePosition}
          className="rounded-md border border-black/[.12] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-600 dark:border-white/[.18] dark:text-zinc-300"
        >
          {position
            ? `GPS ${position.lat.toFixed(4)}, ${position.lng.toFixed(4)}`
            : "Capturar ubicación"}
        </button>
        <label className="flex flex-1 flex-col gap-1 text-xs">
          <span className="font-medium">Notas</span>
          <input
            className={inputClass}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
        </label>
      </div>

      {error && (
        <p className="rounded-md border border-red-500/30 bg-red-500/[.06] px-3 py-2 text-sm text-red-700 dark:text-red-300">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-black/[.06] pt-3 dark:border-white/[.08]">
        <div className="font-mono text-[11px] uppercase tracking-[0.12em] text-zinc-500">
          Ítems {linesTotal.toFixed(2)} · Espera {standbyTotal.toFixed(2)} ·{" "}
          <span className="text-foreground">
            Total {(linesTotal + standbyTotal).toFixed(2)}
          </span>
        </div>
        <button
          type="submit"
          disabled={busy}
          className="rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background disabled:opacity-50"
        >
          {busy ? "Emitiendo..." : "Presentar field ticket"}
        </button>
      </div>
    </form>
  );
}
