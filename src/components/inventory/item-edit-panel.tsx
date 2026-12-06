"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { InventoryItem, InventoryLocation } from "@/lib/inventory";

const inputClass =
  "rounded-md border border-black/[.12] bg-transparent px-3 py-2 text-sm outline-none transition-colors focus:border-orange-500 dark:border-white/[.18]";

export default function ItemEditPanel({
  item,
  locations,
  onClose,
}: {
  item: InventoryItem;
  locations: InventoryLocation[];
  onClose: () => void;
}) {
  const router = useRouter();
  const [name, setName] = useState(item.name);
  const [category, setCategory] = useState(item.category);
  const [description, setDescription] = useState(item.description ?? "");
  const [unit, setUnit] = useState(item.unit);
  const [minStock, setMinStock] = useState(String(item.min_stock));
  const [locationId, setLocationId] = useState(item.location_id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);

    const response = await fetch(`/api/items/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        category,
        description,
        unit,
        min_stock: Number(minStock),
        location_id: locationId,
      }),
    });

    const payload = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(payload.error ?? "No se pudo guardar.");
      setPending(false);
      return;
    }

    setPending(false);
    onClose();
    router.refresh();
  }

  async function remove() {
    if (!window.confirm(`¿Eliminar ${item.sku}?`)) return;

    setError(null);
    const response = await fetch(`/api/items/${item.id}`, { method: "DELETE" });
    const payload = (await response.json().catch(() => ({}))) as {
      error?: string;
    };

    if (!response.ok) {
      setError(payload.error ?? "No se pudo eliminar.");
      return;
    }

    onClose();
    router.refresh();
  }

  return (
    <form
      onSubmit={save}
      className="flex flex-col gap-3 rounded-xl border border-orange-500/30 bg-orange-500/[.03] p-4"
    >
      <div className="flex items-center justify-between">
        <h3 className="font-mono text-[10px] uppercase tracking-[0.16em] text-orange-600 dark:text-orange-400">
          Editar {item.sku}
        </h3>
        <button
          type="button"
          onClick={onClose}
          className="text-xs text-zinc-500 hover:text-foreground"
        >
          Cerrar
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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

        <label className="flex flex-col gap-1 text-xs lg:col-span-2">
          <span className="font-medium">Descripción</span>
          <input
            className={inputClass}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </label>
      </div>

      {error && (
        <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-500/10 dark:text-red-300">
          {error}
        </p>
      )}

      <div className="flex items-center gap-2">
        <button
          type="submit"
          disabled={pending}
          className="h-9 rounded-md bg-orange-600 px-4 text-sm font-medium text-white disabled:opacity-50"
        >
          {pending ? "Guardando..." : "Guardar cambios"}
        </button>
        <button
          type="button"
          onClick={() => void remove()}
          className="h-9 rounded-md border border-red-500/30 px-3 text-sm font-medium text-red-600 hover:bg-red-500/10 dark:text-red-400"
        >
          Eliminar
        </button>
      </div>
    </form>
  );
}
