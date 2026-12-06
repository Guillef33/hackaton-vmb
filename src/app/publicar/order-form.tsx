"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Site } from "@/lib/orders";

function toLocalInput(date: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function OrderForm({
  sites,
  companyId,
}: {
  sites: Site[];
  companyId: string;
}) {
  const router = useRouter();
  const [customer, setCustomer] = useState("");
  const [destination, setDestination] = useState(sites[0]?.id ?? "");
  const [cargo, setCargo] = useState("");
  const [tons, setTons] = useState("10");
  const [priority, setPriority] = useState("2");
  const [activity, setActivity] = useState("");
  const [windowStart, setWindowStart] = useState("");
  const [windowEnd, setWindowEnd] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => {
      const start = new Date(Date.now() + 2 * 60 * 60 * 1000);
      const end = new Date(Date.now() + 6 * 60 * 60 * 1000);
      setWindowStart(toLocalInput(start));
      setWindowEnd(toLocalInput(end));
    }, 0);

    return () => clearTimeout(id);
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setOk(null);
    setPending(true);

    const response = await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        company_id: companyId,
        customer,
        destination_site_id: destination,
        cargo,
        required_tons: Number(tons),
        priority: Number(priority),
        depends_on_activity: activity,
        window_start: new Date(windowStart).toISOString(),
        window_end: new Date(windowEnd).toISOString(),
      }),
    });

    const payload = (await response.json()) as {
      error?: string;
      order?: { code: string };
    };

    if (!response.ok) {
      setError(payload.error ?? "No se pudo publicar el pedido.");
      setPending(false);
      return;
    }

    setOk(`Pedido ${payload.order?.code} publicado.`);
    setCustomer("");
    setCargo("");
    setActivity("");
    setPending(false);
    router.refresh();
  }

  const inputClass =
    "rounded-lg border border-black/[.12] bg-transparent px-3 py-2 text-sm outline-none focus:border-zinc-900 dark:border-white/[.18] dark:focus:border-zinc-100";

  return (
    <form
      className="flex flex-col gap-4 rounded-2xl border border-black/[.08] bg-white p-6 dark:border-white/[.145] dark:bg-zinc-950"
      onSubmit={handleSubmit}
    >
      <h2 className="text-lg font-semibold tracking-tight">Publicar pedido</h2>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">Cliente</span>
          <input
            className={inputClass}
            value={customer}
            onChange={(e) => setCustomer(e.target.value)}
            required
            placeholder="YPF, Vista, Pampa..."
          />
        </label>

        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">Destino</span>
          <select
            className={inputClass}
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
            required
          >
            {sites.map((site) => (
              <option key={site.id} value={site.id}>
                {site.name} ({site.kind})
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">Carga</span>
          <input
            className={inputClass}
            value={cargo}
            onChange={(e) => setCargo(e.target.value)}
            required
            placeholder="Bombas, tubería, insumos..."
          />
        </label>

        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">Toneladas</span>
          <input
            type="number"
            min="0.1"
            step="0.1"
            className={inputClass}
            value={tons}
            onChange={(e) => setTons(e.target.value)}
            required
          />
        </label>

        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">Prioridad</span>
          <select
            className={inputClass}
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
          >
            <option value="1">1 · Alta</option>
            <option value="2">2 · Media</option>
            <option value="3">3 · Baja</option>
          </select>
        </label>

        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">Actividad que depende</span>
          <input
            className={inputClass}
            value={activity}
            onChange={(e) => setActivity(e.target.value)}
            placeholder="Perforación, fractura..."
          />
        </label>

        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">Ventana desde</span>
          <input
            type="datetime-local"
            className={inputClass}
            value={windowStart}
            onChange={(e) => setWindowStart(e.target.value)}
            required
          />
        </label>

        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">Ventana hasta</span>
          <input
            type="datetime-local"
            className={inputClass}
            value={windowEnd}
            onChange={(e) => setWindowEnd(e.target.value)}
            required
          />
        </label>
      </div>

      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">
          {error}
        </p>
      )}
      {ok && (
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
          {ok}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="h-10 self-start rounded-lg bg-foreground px-5 text-sm font-medium text-background transition-opacity hover:opacity-90 disabled:opacity-50"
      >
        {pending ? "Publicando..." : "Publicar pedido"}
      </button>
    </form>
  );
}
