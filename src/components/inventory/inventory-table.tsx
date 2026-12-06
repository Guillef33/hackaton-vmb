"use client";

import { useMemo, useState } from "react";
import { authClient } from "@/lib/auth/client";
import ItemEditPanel from "./item-edit-panel";
import type {
  InventoryItem,
  InventoryLocation,
  InventoryStatus,
} from "@/lib/inventory";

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

export default function InventoryTable({
  items,
  locations,
}: {
  items: InventoryItem[];
  locations: InventoryLocation[];
}) {
  const { data: session } = authClient.useSession();
  const [editing, setEditing] = useState<InventoryItem | null>(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [sector, setSector] = useState("all");

  const categories = useMemo(
    () => Array.from(new Set(items.map((item) => item.category))).sort(),
    [items],
  );

  const sectors = useMemo(
    () =>
      Array.from(
        new Set(items.map((item) => item.sector).filter(Boolean)),
      ).sort() as string[],
    [items],
  );

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();

    return items.filter((item) => {
      const matchesSearch =
        term === "" ||
        item.name.toLowerCase().includes(term) ||
        item.sku.toLowerCase().includes(term);
      const matchesCategory = category === "all" || item.category === category;
      const matchesSector = sector === "all" || item.sector === sector;

      return matchesSearch && matchesCategory && matchesSector;
    });
  }, [items, search, category, sector]);

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">
            Inventario completo
          </h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {filtered.length} de {items.length} productos
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar SKU o producto..."
            className="rounded-lg border border-black/[.12] bg-transparent px-3 py-2 text-sm outline-none focus:border-zinc-900 dark:border-white/[.18] dark:focus:border-zinc-100"
          />
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            className="rounded-lg border border-black/[.12] bg-transparent px-2 py-2 text-sm dark:border-white/[.18]"
          >
            <option value="all">Todas las categorías</option>
            {categories.map((entry) => (
              <option key={entry} value={entry}>
                {entry}
              </option>
            ))}
          </select>
          <select
            value={sector}
            onChange={(event) => setSector(event.target.value)}
            className="rounded-lg border border-black/[.12] bg-transparent px-2 py-2 text-sm dark:border-white/[.18]"
          >
            <option value="all">Todos los sectores</option>
            {sectors.map((entry) => (
              <option key={entry} value={entry}>
                {entry}
              </option>
            ))}
          </select>
        </div>
      </div>

      {editing && (
        <ItemEditPanel
          key={editing.id}
          item={editing}
          locations={locations}
          onClose={() => setEditing(null)}
        />
      )}

      <div className="overflow-x-auto rounded-xl border border-black/[.08] dark:border-white/[.145]">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead className="bg-black/[.03] text-xs uppercase tracking-wide text-zinc-500 dark:bg-white/[.04] dark:text-zinc-400">
            <tr>
              <th className="px-4 py-3 font-medium">SKU</th>
              <th className="px-4 py-3 font-medium">Producto</th>
              <th className="px-4 py-3 font-medium">Categoría</th>
              <th className="px-4 py-3 font-medium">Ubicación</th>
              <th className="px-4 py-3 text-right font-medium">Stock</th>
              <th className="px-4 py-3 text-right font-medium">Mínimo</th>
              <th className="px-4 py-3 font-medium">Estado</th>
              <th className="px-4 py-3 font-medium">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-black/[.06] dark:divide-white/[.08]">
            {filtered.length === 0 ? (
              <tr>
                <td
                  colSpan={8}
                  className="px-4 py-6 text-zinc-600 dark:text-zinc-400"
                >
                  No hay productos que coincidan con el filtro.
                </td>
              </tr>
            ) : (
              filtered.map((item) => (
                <tr key={item.id}>
                  <td className="px-4 py-3 font-mono text-xs">{item.sku}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium">{item.name}</p>
                    {item.description && (
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        {item.description}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">
                    {item.category}
                  </td>
                  <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">
                    {item.location_name ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-right font-medium">
                    {item.stock} {item.unit}
                  </td>
                  <td className="px-4 py-3 text-right text-zinc-600 dark:text-zinc-400">
                    {item.min_stock}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${statusClass[item.status]}`}
                    >
                      {statusLabel[item.status]}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {session?.user ? (
                      <button
                        type="button"
                        onClick={() => setEditing(item)}
                        className="text-xs font-medium text-orange-600 underline-offset-4 hover:underline dark:text-orange-400"
                      >
                        Editar
                      </button>
                    ) : (
                      <span className="text-xs text-zinc-400">—</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
