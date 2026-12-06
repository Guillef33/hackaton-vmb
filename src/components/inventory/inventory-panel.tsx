"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth/client";
import type { InventoryItem, InventoryLocation, InventoryStatus } from "@/lib/inventory";

const statusLabel: Record<InventoryStatus, string> = {
  ok: "Normal",
  low: "Bajo mínimo",
  out: "Sin stock",
};

const statusClass: Record<InventoryStatus, string> = {
  ok: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
  low: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
  out: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300",
};

const kindLabel: Record<string, string> = {
  depot: "Depósito",
  rack: "Estantería",
  shelf: "Estantería",
  machine: "Máquina",
  area: "Área",
  truck: "Camión",
};

export default function InventoryPanel({
  location,
  items,
  onClose,
  onFocus,
}: {
  location: InventoryLocation | null;
  items: InventoryItem[];
  onClose: () => void;
  onFocus: (code: string) => void;
}) {
  if (!location) {
    return (
      <aside className="flex h-fit flex-col gap-4 rounded-2xl border border-black/[.08] bg-white p-5 dark:border-white/[.145] dark:bg-zinc-950">
        <h2 className="text-lg font-semibold tracking-tight">Explorar planta</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Arrastrá para rotar, usá la rueda para acercarte y hacé clic en un
          depósito, estantería o máquina para ver su inventario.
        </p>
        <ul className="flex flex-col gap-2 text-sm text-zinc-600 dark:text-zinc-400">
          <li>· Clic en un objeto: abre su panel.</li>
          <li>· Botones de sector: enfocan la cámara.</li>
          <li>· Verde / amarillo / rojo: estado del stock.</li>
        </ul>
      </aside>
    );
  }

  const units = items.reduce((total, item) => total + item.stock, 0);

  return (
    <aside className="flex h-fit flex-col gap-5 rounded-2xl border border-black/[.08] bg-white p-5 dark:border-white/[.145] dark:bg-zinc-950">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
            {kindLabel[location.kind] ?? location.kind} · {location.sector}
          </p>
          <h2 className="mt-1 text-lg font-semibold tracking-tight">
            {location.name}
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {location.code} · {units.toLocaleString("es-AR")}{" "}
            {units === 1 ? "unidad" : "unidades"}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-black/[.08] px-2 py-1 text-xs text-zinc-500 transition-colors hover:bg-black/[.04] dark:border-white/[.145] dark:text-zinc-400 dark:hover:bg-white/[.06]"
        >
          Cerrar
        </button>
      </div>

      <button
        type="button"
        onClick={() => onFocus(location.code)}
        className="self-start text-xs font-medium text-orange-600 underline-offset-4 hover:underline dark:text-orange-400"
      >
        Enfocar en 3D
      </button>

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold">Inventario</h3>

        {items.length === 0 ? (
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Sin ítems asignados a esta ubicación. Probá con una estantería o
            máquina del sector.
          </p>
        ) : (
          <ul className="flex max-h-72 flex-col gap-2 overflow-y-auto pr-1">
            {items.map((item) => (
              <li
                key={item.id}
                className="rounded-lg border border-black/[.06] p-3 dark:border-white/[.08]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium leading-tight">
                      {item.name}
                    </p>
                    <p className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                      {item.sku}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${statusClass[item.status]}`}
                  >
                    {statusLabel[item.status]}
                  </span>
                </div>
                <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">
                  Stock: <strong>{item.stock}</strong> {item.unit} · Mínimo:{" "}
                  {item.min_stock}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>

      <MovementForm key={location.code} items={items} />
    </aside>
  );
}

function MovementForm({ items }: { items: InventoryItem[] }) {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const [itemId, setItemId] = useState(items[0]?.id ?? "");
  const [type, setType] = useState<"in" | "out">("in");
  const [qty, setQty] = useState("1");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (items.length === 0) return null;

  if (isPending) {
    return <p className="text-xs text-zinc-500">Verificando sesión...</p>;
  }

  if (!session?.user) {
    return (
      <div className="rounded-lg bg-black/[.03] p-3 text-xs text-zinc-600 dark:bg-white/[.05] dark:text-zinc-400">
        <Link
          href="/login"
          className="font-medium text-orange-600 underline-offset-4 hover:underline dark:text-orange-400"
        >
          Ingresá
        </Link>{" "}
        para registrar entradas y salidas.
      </div>
    );
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setOk(null);
    setPending(true);

    const response = await fetch("/api/inventory/movements", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        itemId,
        type,
        qty: Number(qty),
        reason,
      }),
    });

    const payload = (await response.json()) as {
      error?: string;
      item?: { name: string; stock: number };
    };

    if (!response.ok) {
      setError(payload.error ?? "No se pudo registrar el movimiento.");
      setPending(false);
      return;
    }

    setOk(
      `${payload.item?.name ?? "Ítem"}: stock actualizado a ${payload.item?.stock ?? "?"}.`,
    );
    setQty("1");
    setReason("");
    setPending(false);
    router.refresh();
  }

  return (
    <form
      className="flex flex-col gap-3 border-t border-black/[.08] pt-4 dark:border-white/[.1]"
      onSubmit={handleSubmit}
    >
      <h3 className="text-sm font-semibold">Registrar movimiento</h3>

      <label className="flex flex-col gap-1 text-xs">
        <span className="font-medium">Ítem</span>
        <select
          className="rounded-lg border border-black/[.12] bg-transparent px-2 py-1.5 text-sm dark:border-white/[.18]"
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

      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1 text-xs">
          <span className="font-medium">Tipo</span>
          <select
            className="rounded-lg border border-black/[.12] bg-transparent px-2 py-1.5 text-sm dark:border-white/[.18]"
            value={type}
            onChange={(event) => setType(event.target.value as "in" | "out")}
          >
            <option value="in">Entrada</option>
            <option value="out">Salida</option>
          </select>
        </label>

        <label className="flex flex-col gap-1 text-xs">
          <span className="font-medium">Cantidad</span>
          <input
            type="number"
            min="0.001"
            step="0.001"
            className="rounded-lg border border-black/[.12] bg-transparent px-2 py-1.5 text-sm dark:border-white/[.18]"
            value={qty}
            onChange={(event) => setQty(event.target.value)}
            required
          />
        </label>
      </div>

      <label className="flex flex-col gap-1 text-xs">
        <span className="font-medium">Motivo (opcional)</span>
        <input
          className="rounded-lg border border-black/[.12] bg-transparent px-2 py-1.5 text-sm dark:border-white/[.18]"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="Consumo, reposición, despacho..."
        />
      </label>

      {error && (
        <p className="rounded-lg bg-red-50 px-2 py-1.5 text-xs text-red-700 dark:bg-red-500/10 dark:text-red-300">
          {error}
        </p>
      )}
      {ok && (
        <p className="rounded-lg bg-emerald-50 px-2 py-1.5 text-xs text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
          {ok}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="h-9 rounded-lg bg-foreground text-sm font-medium text-background transition-opacity hover:opacity-90 disabled:opacity-50"
      >
        {pending ? "Guardando..." : "Registrar"}
      </button>
    </form>
  );
}
