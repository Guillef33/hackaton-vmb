"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const inputClass =
  "rounded-md border border-black/[.12] bg-transparent px-3 py-2 text-xs outline-none transition-colors focus:border-orange-500 dark:border-white/[.18]";

export default function TripCustodyLink({
  companyId,
  tripId,
  transfers,
}: {
  companyId: string;
  tripId: string;
  transfers: { id: string; code: string; status: string }[];
}) {
  const router = useRouter();
  const [custodyId, setCustodyId] = useState(transfers[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (transfers.length === 0) return null;

  async function link() {
    setError(null);
    setBusy(true);
    const response = await fetch(`/api/trips/${tripId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        company_id: companyId,
        action: "link_custody",
        custody_id: custodyId,
      }),
    });
    const payload = (await response.json().catch(() => null)) as
      | { error?: string }
      | null;
    setBusy(false);
    if (!response.ok) {
      setError(payload?.error ?? "No se pudo vincular la custodia.");
      return;
    }
    router.refresh();
  }

  return (
    <div className="mt-3 flex flex-col gap-2 border-t border-black/[.06] pt-3 dark:border-white/[.08]">
      <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500">
        Vincular transferencia
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <select
          className={inputClass}
          value={custodyId}
          onChange={(event) => setCustodyId(event.target.value)}
        >
          {transfers.map((transfer) => (
            <option key={transfer.id} value={transfer.id}>
              {transfer.code} · {transfer.status}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={link}
          disabled={busy || !custodyId}
          className="rounded-md border border-black/[.12] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-600 disabled:opacity-50 dark:border-white/[.18] dark:text-zinc-300"
        >
          {busy ? "Vinculando..." : "Vincular"}
        </button>
      </div>
      {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
    </div>
  );
}
