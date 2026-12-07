"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { InventoryItem, InventoryLocation } from "@/lib/inventory";
import {
  COUNT_REASON_LABELS,
  COUNT_REASONS,
  STOCK_STATUSES,
  STOCK_STATUS_LABELS,
  UNIT_STATUS_LABELS,
  UNIT_STATUSES,
  type CountLine,
  type CountSession,
  type LedgerEntry,
  type StockBalance,
  type StockUnit,
  type UnitStatus,
} from "@/lib/stock-constants";

const inputClass =
  "rounded-md border border-black/[.12] bg-transparent px-3 py-2 text-sm outline-none transition-colors focus:border-orange-500 dark:border-white/[.18]";

const cardClass =
  "rounded-xl border border-black/[.08] bg-white p-4 dark:border-white/[.1] dark:bg-zinc-950";

type Tab = "balances" | "counts" | "units";

export default function StockControl({
  companyId,
  locations,
  items,
  initialBalances,
  initialLedger,
  initialSessions,
  initialUnits,
}: {
  companyId: string;
  locations: InventoryLocation[];
  items: InventoryItem[];
  initialBalances: StockBalance[];
  initialLedger: LedgerEntry[];
  initialSessions: CountSession[];
  initialUnits: StockUnit[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("balances");
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const totals = useMemo(() => {
    let units = 0;
    let inTransit = 0;
    let blocked = 0;
    const places = new Set<string>();

    for (const balance of initialBalances) {
      units += balance.qty;
      places.add(balance.location_id);
      if (balance.status === "in_transit") inTransit += balance.qty;
      if (balance.status === "blocked") blocked += balance.qty;
    }

    return { units, inTransit, blocked, places: places.size };
  }, [initialBalances]);

  const accuracy = useMemo(() => {
    const counted = initialSessions.reduce((sum, s) => sum + s.lines_counted, 0);
    const variance = initialSessions.reduce(
      (sum, s) => sum + s.lines_with_variance,
      0,
    );
    if (counted === 0) return null;
    return ((counted - variance) / counted) * 100;
  }, [initialSessions]);

  async function send(url: string, method: string, body?: unknown) {
    setBusy(true);
    setError(null);
    setOk(null);

    const response = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

    const payload = (await response.json().catch(() => ({}))) as {
      error?: string;
    };

    setBusy(false);

    if (!response.ok) {
      setError(payload.error ?? "No se pudo completar la operación.");
      return false;
    }

    router.refresh();
    return true;
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            ["balances", "Saldos por ubicación"],
            ["counts", "Conteos cíclicos"],
            ["units", "Series"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setTab(value)}
            className={`rounded-md border px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] transition-colors ${
              tab === value
                ? "border-orange-500/50 bg-orange-500/10 text-orange-700 dark:text-orange-300"
                : "border-black/[.12] text-zinc-600 hover:bg-black/[.04] dark:border-white/[.18] dark:text-zinc-300 dark:hover:bg-white/[.06]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <p className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
      {ok && (
        <p className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300">
          {ok}
        </p>
      )}

      {tab === "balances" && (
        <BalancesTab
          companyId={companyId}
          locations={locations}
          items={items}
          balances={initialBalances}
          ledger={initialLedger}
          totals={totals}
          busy={busy}
          onDone={setOk}
          send={send}
        />
      )}

      {tab === "counts" && (
        <CountsTab
          companyId={companyId}
          locations={locations}
          sessions={initialSessions}
          accuracy={accuracy}
          busy={busy}
          send={send}
        />
      )}

      {tab === "units" && (
        <UnitsTab
          locations={locations}
          items={items}
          units={initialUnits}
          busy={busy}
          send={send}
        />
      )}
    </div>
  );
}

type Send = (url: string, method: string, body?: unknown) => Promise<boolean>;

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className={cardClass}>
      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500 dark:text-zinc-400">
        {label}
      </p>
      <p className="mt-1 text-2xl font-semibold tracking-tight">{value}</p>
    </div>
  );
}

function BalancesTab({
  companyId,
  locations,
  items,
  balances,
  ledger,
  totals,
  busy,
  onDone,
  send,
}: {
  companyId: string;
  locations: InventoryLocation[];
  items: InventoryItem[];
  balances: StockBalance[];
  ledger: LedgerEntry[];
  totals: { units: number; inTransit: number; blocked: number; places: number };
  busy: boolean;
  onDone: (message: string) => void;
  send: Send;
}) {
  const [itemId, setItemId] = useState(items[0]?.id ?? "");
  const [qty, setQty] = useState("1");
  const [fromLocation, setFromLocation] = useState(locations[0]?.id ?? "");
  const [fromStatus, setFromStatus] = useState("available");
  const [toLocation, setToLocation] = useState("");
  const [toStatus, setToStatus] = useState("available");
  const [reason, setReason] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const success = await send("/api/inventory/transfers", "POST", {
      company_id: companyId,
      item_id: itemId,
      qty: Number(qty),
      from_location_id: fromLocation || null,
      from_status: fromStatus,
      to_location_id: toLocation || null,
      to_status: toStatus,
      reason,
    });

    if (success) onDone("Movimiento registrado en el ledger.");
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Unidades totales" value={totals.units.toLocaleString("es-AR")} />
        <Stat label="Ubicaciones con stock" value={String(totals.places)} />
        <Stat label="En tránsito" value={totals.inTransit.toLocaleString("es-AR")} />
        <Stat label="Bloqueado" value={totals.blocked.toLocaleString("es-AR")} />
      </div>

      <form
        onSubmit={submit}
        className="flex flex-col gap-3 rounded-xl border border-orange-500/30 bg-orange-500/[.03] p-4"
      >
        <h3 className="font-mono text-[10px] uppercase tracking-[0.16em] text-orange-600 dark:text-orange-400">
          Mover stock
        </h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">Producto</span>
            <select
              className={inputClass}
              value={itemId}
              onChange={(event) => setItemId(event.target.value)}
            >
              {items.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.sku} · {item.name}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">Cantidad</span>
            <input
              className={inputClass}
              type="number"
              min="0"
              step="0.001"
              value={qty}
              onChange={(event) => setQty(event.target.value)}
            />
          </label>

          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">Motivo</span>
            <input
              className={inputClass}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="traslado, ajuste, recepción"
            />
          </label>

          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">Desde</span>
            <select
              className={inputClass}
              value={fromLocation}
              onChange={(event) => setFromLocation(event.target.value)}
            >
              <option value="">— (alta de stock)</option>
              {locations.map((location) => (
                <option key={location.id} value={location.id}>
                  {location.code} · {location.name}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">Estado origen</span>
            <select
              className={inputClass}
              value={fromStatus}
              onChange={(event) => setFromStatus(event.target.value)}
            >
              {STOCK_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {STOCK_STATUS_LABELS[status]}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">Hacia</span>
            <select
              className={inputClass}
              value={toLocation}
              onChange={(event) => setToLocation(event.target.value)}
            >
              <option value="">— (consumo / salida)</option>
              {locations.map((location) => (
                <option key={location.id} value={location.id}>
                  {location.code} · {location.name}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">Estado destino</span>
            <select
              className={inputClass}
              value={toStatus}
              onChange={(event) => setToStatus(event.target.value)}
            >
              {STOCK_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {STOCK_STATUS_LABELS[status]}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div>
          <button
            type="submit"
            disabled={busy || !itemId}
            className="rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background disabled:opacity-50"
          >
            Registrar movimiento
          </button>
        </div>
      </form>

      <div className="overflow-x-auto rounded-xl border border-black/[.08] dark:border-white/[.1]">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="bg-black/[.03] font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500 dark:bg-white/[.04] dark:text-zinc-400">
            <tr>
              <th className="px-4 py-3 font-medium">Producto</th>
              <th className="px-4 py-3 font-medium">Ubicación</th>
              <th className="px-4 py-3 font-medium">Estado</th>
              <th className="px-4 py-3 text-right font-medium">Cantidad</th>
            </tr>
          </thead>
          <tbody>
            {balances.map((balance) => (
              <tr
                key={`${balance.item_id}-${balance.location_id}-${balance.status}`}
                className="border-t border-black/[.06] dark:border-white/[.08]"
              >
                <td className="px-4 py-2">
                  <span className="font-mono text-[10px] text-zinc-500">
                    {balance.sku}
                  </span>{" "}
                  {balance.name}
                </td>
                <td className="px-4 py-2">
                  {balance.location_code} · {balance.location_name}
                </td>
                <td className="px-4 py-2">{STOCK_STATUS_LABELS[balance.status]}</td>
                <td className="px-4 py-2 text-right font-mono">
                  {balance.qty.toLocaleString("es-AR")} {balance.unit}
                </td>
              </tr>
            ))}
            {balances.length === 0 && (
              <tr>
                <td className="px-4 py-6 text-zinc-500" colSpan={4}>
                  Todavía no hay saldos. Cargá stock desde el inventario o
                  registrá un movimiento.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500 dark:text-zinc-400">
          Últimos movimientos del ledger
        </h3>
        <div className="overflow-x-auto rounded-xl border border-black/[.08] dark:border-white/[.1]">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="bg-black/[.03] font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500 dark:bg-white/[.04] dark:text-zinc-400">
              <tr>
                <th className="px-4 py-3 font-medium">Producto</th>
                <th className="px-4 py-3 font-medium">Desde</th>
                <th className="px-4 py-3 font-medium">Hacia</th>
                <th className="px-4 py-3 font-medium">Motivo</th>
                <th className="px-4 py-3 text-right font-medium">Cantidad</th>
              </tr>
            </thead>
            <tbody>
              {ledger.map((entry) => (
                <tr
                  key={entry.id}
                  className="border-t border-black/[.06] dark:border-white/[.08]"
                >
                  <td className="px-4 py-2">
                    <span className="font-mono text-[10px] text-zinc-500">
                      {entry.sku}
                    </span>{" "}
                    {entry.name}
                  </td>
                  <td className="px-4 py-2">
                    {entry.from_location_name ?? "—"}
                    {entry.from_status
                      ? ` · ${STOCK_STATUS_LABELS[entry.from_status as keyof typeof STOCK_STATUS_LABELS] ?? entry.from_status}`
                      : ""}
                  </td>
                  <td className="px-4 py-2">
                    {entry.to_location_name ?? "—"}
                    {entry.to_status
                      ? ` · ${STOCK_STATUS_LABELS[entry.to_status as keyof typeof STOCK_STATUS_LABELS] ?? entry.to_status}`
                      : ""}
                  </td>
                  <td className="px-4 py-2">{entry.reason ?? "—"}</td>
                  <td className="px-4 py-2 text-right font-mono">
                    {entry.qty.toLocaleString("es-AR")}
                  </td>
                </tr>
              ))}
              {ledger.length === 0 && (
                <tr>
                  <td className="px-4 py-6 text-zinc-500" colSpan={5}>
                    Sin movimientos todavía.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function CountsTab({
  companyId,
  locations,
  sessions,
  accuracy,
  busy,
  send,
}: {
  companyId: string;
  locations: InventoryLocation[];
  sessions: CountSession[];
  accuracy: number | null;
  busy: boolean;
  send: Send;
}) {
  const [scope, setScope] = useState("");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [lines, setLines] = useState<CountLine[]>([]);

  async function openSession(sessionId: string) {
    setActiveId(sessionId);
    const response = await fetch(`/api/inventory/counts/${sessionId}/lines`);
    const payload = (await response.json()) as { lines?: CountLine[] };
    setLines(payload.lines ?? []);
  }

  async function startCount() {
    const success = await send("/api/inventory/counts", "POST", {
      company_id: companyId,
      location_id: scope || null,
    });
    if (success) setActiveId(null);
  }

  async function saveLine(line: CountLine, counted: string, reason: string) {
    const success = await send(
      `/api/inventory/counts/${activeId}/lines`,
      "POST",
      {
        item_id: line.item_id,
        location_id: line.location_id,
        counted_qty: Number(counted),
        reason: reason || null,
      },
    );
    if (success && activeId) await openSession(activeId);
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Conteos registrados" value={String(sessions.length)} />
        <Stat
          label="Exactitud de registro"
          value={accuracy === null ? "—" : `${accuracy.toFixed(1)}%`}
        />
        <Stat
          label="Conteos abiertos"
          value={String(sessions.filter((s) => s.status === "open").length)}
        />
      </div>

      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-orange-500/30 bg-orange-500/[.03] p-4">
        <label className="flex flex-col gap-1 text-xs">
          <span className="font-medium">Alcance</span>
          <select
            className={inputClass}
            value={scope}
            onChange={(event) => setScope(event.target.value)}
          >
            <option value="">Toda la empresa</option>
            {locations.map((location) => (
              <option key={location.id} value={location.id}>
                {location.code} · {location.name}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={startCount}
          disabled={busy}
          className="rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background disabled:opacity-50"
        >
          Nuevo conteo
        </button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-black/[.08] dark:border-white/[.1]">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="bg-black/[.03] font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500 dark:bg-white/[.04] dark:text-zinc-400">
            <tr>
              <th className="px-4 py-3 font-medium">Inicio</th>
              <th className="px-4 py-3 font-medium">Alcance</th>
              <th className="px-4 py-3 font-medium">Estado</th>
              <th className="px-4 py-3 font-medium">Contadas</th>
              <th className="px-4 py-3 text-right font-medium">Con diferencia</th>
            </tr>
          </thead>
          <tbody>
            {sessions.map((session) => (
              <tr
                key={session.id}
                className={`cursor-pointer border-t border-black/[.06] hover:bg-black/[.02] dark:border-white/[.08] dark:hover:bg-white/[.04] ${
                  activeId === session.id ? "bg-orange-500/[.06]" : ""
                }`}
                onClick={() => openSession(session.id)}
              >
                <td className="px-4 py-2 font-mono text-[11px]">
                  {new Date(session.started_at).toLocaleString("es-AR")}
                </td>
                <td className="px-4 py-2">
                  {session.location_name ?? "Toda la empresa"}
                </td>
                <td className="px-4 py-2">
                  {session.status === "open" ? "Abierto" : "Cerrado"}
                </td>
                <td className="px-4 py-2">
                  {session.lines_counted}/{session.lines_total}
                </td>
                <td className="px-4 py-2 text-right">
                  {session.lines_with_variance}
                </td>
              </tr>
            ))}
            {sessions.length === 0 && (
              <tr>
                <td className="px-4 py-6 text-zinc-500" colSpan={5}>
                  Sin conteos. Empezá uno para comparar el stock físico con el
                  registrado.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {activeId && (
        <CountLines
          session={sessions.find((session) => session.id === activeId) ?? null}
          lines={lines}
          busy={busy}
          onSave={saveLine}
          onClose={async () => {
            const success = await send(
              `/api/inventory/counts/${activeId}/close`,
              "POST",
            );
            if (success) {
              setActiveId(null);
              setLines([]);
            }
          }}
        />
      )}
    </div>
  );
}

function CountLines({
  session,
  lines,
  busy,
  onSave,
  onClose,
}: {
  session: CountSession | null;
  lines: CountLine[];
  busy: boolean;
  onSave: (line: CountLine, counted: string, reason: string) => Promise<void>;
  onClose: () => Promise<void>;
}) {
  const [draft, setDraft] = useState<Record<string, { counted: string; reason: string }>>(
    {},
  );

  const isOpen = session?.status === "open";

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-black/[.08] p-4 dark:border-white/[.1]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-mono text-[10px] uppercase tracking-[0.16em] text-orange-600 dark:text-orange-400">
          Detalle del conteo
        </h3>
        {isOpen && (
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-md border border-red-500/40 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-500/10 disabled:opacity-50 dark:text-red-300"
          >
            Cerrar conteo y ajustar diferencias
          </button>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead className="bg-black/[.03] font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500 dark:bg-white/[.04] dark:text-zinc-400">
            <tr>
              <th className="px-3 py-2 font-medium">Producto</th>
              <th className="px-3 py-2 font-medium">Ubicación</th>
              <th className="px-3 py-2 text-right font-medium">Esperado</th>
              <th className="px-3 py-2 font-medium">Contado</th>
              <th className="px-3 py-2 font-medium">Causa</th>
              <th className="px-3 py-2 text-right font-medium">Diferencia</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => {
              const state =
                draft[line.id] ??
                {
                  counted:
                    line.counted_qty === null ? "" : String(line.counted_qty),
                  reason: line.reason ?? "",
                };

              const counted = state.counted === "" ? null : Number(state.counted);
              const variance = counted === null ? null : counted - line.expected_qty;

              return (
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
                  <td className="px-3 py-2 text-xs">{line.location_code}</td>
                  <td className="px-3 py-2 text-right font-mono">
                    {line.expected_qty.toLocaleString("es-AR")}
                  </td>
                  <td className="px-3 py-2">
                    <input
                      className={`${inputClass} w-24`}
                      type="number"
                      min="0"
                      step="0.001"
                      disabled={!isOpen}
                      value={state.counted}
                      onChange={(event) =>
                        setDraft((current) => ({
                          ...current,
                          [line.id]: { ...state, counted: event.target.value },
                        }))
                      }
                    />
                  </td>
                  <td className="px-3 py-2">
                    <select
                      className={`${inputClass} w-44`}
                      disabled={!isOpen}
                      value={state.reason}
                      onChange={(event) =>
                        setDraft((current) => ({
                          ...current,
                          [line.id]: { ...state, reason: event.target.value },
                        }))
                      }
                    >
                      <option value="">Sin causa</option>
                      {COUNT_REASONS.map((reason) => (
                        <option key={reason} value={reason}>
                          {COUNT_REASON_LABELS[reason]}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td
                    className={`px-3 py-2 text-right font-mono ${
                      variance === null
                        ? "text-zinc-400"
                        : variance === 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-red-600 dark:text-red-400"
                    }`}
                  >
                    {variance === null
                      ? "—"
                      : `${variance > 0 ? "+" : ""}${variance.toLocaleString("es-AR")}`}
                  </td>
                  <td className="px-3 py-2 text-right">
                    {isOpen && (
                      <button
                        type="button"
                        disabled={busy || state.counted === ""}
                        onClick={() => onSave(line, state.counted, state.reason)}
                        className="rounded-md border border-black/[.12] px-2 py-1 text-xs hover:bg-black/[.04] disabled:opacity-40 dark:border-white/[.18] dark:hover:bg-white/[.06]"
                      >
                        Guardar
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-zinc-500 dark:text-zinc-400">
        Guardá cada línea contada. Al cerrar el conteo, las diferencias se
        registran en el ledger como ajuste con la causa indicada.
      </p>
    </div>
  );
}

function UnitsTab({
  locations,
  items,
  units,
  busy,
  send,
}: {
  locations: InventoryLocation[];
  items: InventoryItem[];
  units: StockUnit[];
  busy: boolean;
  send: Send;
}) {
  const [itemId, setItemId] = useState(items[0]?.id ?? "");
  const [serial, setSerial] = useState("");
  const [locationId, setLocationId] = useState(locations[0]?.id ?? "");
  const [notes, setNotes] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const success = await send(`/api/items/${itemId}/units`, "POST", {
      serial,
      location_id: locationId || null,
      notes,
    });
    if (success) {
      setSerial("");
      setNotes("");
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <form
        onSubmit={submit}
        className="flex flex-col gap-3 rounded-xl border border-orange-500/30 bg-orange-500/[.03] p-4"
      >
        <h3 className="font-mono text-[10px] uppercase tracking-[0.16em] text-orange-600 dark:text-orange-400">
          Serializar una unidad
        </h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">Producto</span>
            <select
              className={inputClass}
              value={itemId}
              onChange={(event) => setItemId(event.target.value)}
            >
              {items.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.sku} · {item.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">Serie</span>
            <input
              className={inputClass}
              value={serial}
              onChange={(event) => setSerial(event.target.value)}
              placeholder="VLV-2026-0001"
              required
            />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">Ubicación</span>
            <select
              className={inputClass}
              value={locationId}
              onChange={(event) => setLocationId(event.target.value)}
            >
              <option value="">Sin ubicación</option>
              {locations.map((location) => (
                <option key={location.id} value={location.id}>
                  {location.code} · {location.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">Notas</span>
            <input
              className={inputClass}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
          </label>
        </div>
        <div>
          <button
            type="submit"
            disabled={busy || !itemId || !serial}
            className="rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background disabled:opacity-50"
          >
            Agregar serie
          </button>
        </div>
      </form>

      <div className="overflow-x-auto rounded-xl border border-black/[.08] dark:border-white/[.1]">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="bg-black/[.03] font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500 dark:bg-white/[.04] dark:text-zinc-400">
            <tr>
              <th className="px-4 py-3 font-medium">Producto</th>
              <th className="px-4 py-3 font-medium">Serie</th>
              <th className="px-4 py-3 font-medium">Ubicación</th>
              <th className="px-4 py-3 font-medium">Estado</th>
              <th className="px-4 py-3 font-medium">Última lectura</th>
            </tr>
          </thead>
          <tbody>
            {units.map((unit) => (
              <tr
                key={unit.id}
                className="border-t border-black/[.06] dark:border-white/[.08]"
              >
                <td className="px-4 py-2">
                  <span className="font-mono text-[10px] text-zinc-500">
                    {unit.sku}
                  </span>{" "}
                  {unit.name}
                </td>
                <td className="px-4 py-2 font-mono text-xs">{unit.serial}</td>
                <td className="px-4 py-2">{unit.location_code ?? "—"}</td>
                <td className="px-4 py-2">
                  <select
                    className={`${inputClass} w-40`}
                    value={unit.status}
                    disabled={busy}
                    onChange={(event) =>
                      send(`/api/units/${unit.id}`, "PATCH", {
                        status: event.target.value as UnitStatus,
                      })
                    }
                  >
                    {UNIT_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {UNIT_STATUS_LABELS[status]}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-4 py-2 font-mono text-[11px]">
                  {new Date(unit.last_seen_at).toLocaleString("es-AR")}
                </td>
              </tr>
            ))}
            {units.length === 0 && (
              <tr>
                <td className="px-4 py-6 text-zinc-500" colSpan={5}>
                  Sin series. Serializá los ítems de mayor valor para saber
                  exactamente cuál falta.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-zinc-500 dark:text-zinc-400">
        Las series son una capa de identidad sobre el saldo: crear o mover una
        serie no cambia la cantidad del ledger. Sirve para auditar cuál unidad
        física está en cada lugar.
      </p>
    </div>
  );
}
