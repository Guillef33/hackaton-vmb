"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth/client";
import type { InventoryLocation } from "@/lib/inventory";

const inputClass =
  "rounded-md border border-black/[.12] bg-transparent px-3 py-2 text-sm outline-none transition-colors focus:border-orange-500 dark:border-white/[.18]";

export default function ItemCreateForm({
  companyId,
  locations,
}: {
  companyId: string;
  locations: InventoryLocation[];
}) {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const [open, setOpen] = useState(false);
  const [sku, setSku] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [unit, setUnit] = useState("unidad");
  const [stock, setStock] = useState("0");
  const [minStock, setMinStock] = useState("0");
  const [locationId, setLocationId] = useState(locations[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (isPending) return null;

  if (!session?.user) {
    return (
      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500 dark:text-zinc-400">
        <Link
          href="/login"
          className="text-orange-600 underline-offset-4 hover:underline dark:text-orange-400"
        >
          Ingresá
        </Link>{" "}
        para cargar productos
      </p>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-md border border-black/[.12] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-600 transition-colors hover:bg-black/[.04] dark:border-white/[.18] dark:text-zinc-300 dark:hover:bg-white/[.06]"
      >
        + Producto
      </button>
    );
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setOk(null);
    setPending(true);

    const response = await fetch("/api/items", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        company_id: companyId,
        sku,
        name,
        category,
        unit,
        stock: Number(stock),
        min_stock: Number(minStock),
        location_id: locationId,
      }),
    });

    const payload = (await response.json()) as { error?: string };

    if (!response.ok) {
      setError(payload.error ?? "No se pudo crear el producto.");
      setPending(false);
      return;
    }

    setOk(`Producto ${sku} creado.`);
    setSku("");
    setName("");
    setCategory("");
    setStock("0");
    setMinStock("0");
    setPending(false);
    router.refresh();
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex w-full flex-col gap-3 rounded-xl border border-orange-500/30 bg-orange-500/[.03] p-4"
    >
      <div className="flex items-center justify-between">
        <h3 className="font-mono text-[10px] uppercase tracking-[0.16em] text-orange-600 dark:text-orange-400">
          Nuevo producto
        </h3>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="text-xs text-zinc-500 hover:text-foreground"
        >
          Cerrar
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="flex flex-col gap-1 text-xs">
          <span className="font-medium">SKU</span>
          <input
            className={inputClass}
            value={sku}
            onChange={(event) => setSku(event.target.value)}
            required
          />
        </label>

        <label className="flex flex-col gap-1 text-xs">
          <span className="font-medium">Producto</span>
          <input
            className={inputClass}
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
          />
        </label>

        <label className="flex flex-col gap-1 text-xs">
          <span className="font-medium">Categoría</span>
          <input
            className={inputClass}
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            placeholder="Válvulas, EPP..."
            required
          />
        </label>

        <label className="flex flex-col gap-1 text-xs">
          <span className="font-medium">Unidad</span>
          <input
            className={inputClass}
            value={unit}
            onChange={(event) => setUnit(event.target.value)}
          />
        </label>

        <label className="flex flex-col gap-1 text-xs">
          <span className="font-medium">Stock inicial</span>
          <input
            type="number"
            min="0"
            step="0.001"
            className={inputClass}
            value={stock}
            onChange={(event) => setStock(event.target.value)}
          />
        </label>

        <label className="flex flex-col gap-1 text-xs">
          <span className="font-medium">Mínimo</span>
          <input
            type="number"
            min="0"
            step="0.001"
            className={inputClass}
            value={minStock}
            onChange={(event) => setMinStock(event.target.value)}
          />
        </label>

        <label className="flex flex-col gap-1 text-xs lg:col-span-2">
          <span className="font-medium">Ubicación</span>
          <select
            className={inputClass}
            value={locationId}
            onChange={(event) => setLocationId(event.target.value)}
          >
            <option value="">Sin ubicación</option>
            {locations.map((location) => (
              <option key={location.id} value={location.id}>
                {location.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error && (
        <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-500/10 dark:text-red-300">
          {error}
        </p>
      )}
      {ok && (
        <p className="rounded-md bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
          {ok}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="h-9 self-start rounded-md bg-orange-600 px-4 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
      >
        {pending ? "Creando..." : "Crear producto"}
      </button>
    </form>
  );
}
