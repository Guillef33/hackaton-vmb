"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { FieldTicketStatus } from "@/lib/logistics-constants";

export default function TicketActions({
  companyId,
  ticketId,
  status,
}: {
  companyId: string;
  ticketId: string;
  status: FieldTicketStatus;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(action: string) {
    setBusy(action);
    setError(null);
    const response = await fetch(`/api/field-tickets/${ticketId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ company_id: companyId, action }),
    });
    const payload = (await response.json().catch(() => null)) as
      | { error?: string }
      | null;
    setBusy(null);
    if (!response.ok) {
      setError(payload?.error ?? "No se pudo actualizar el ticket.");
      return;
    }
    router.refresh();
  }

  const canAccept = status === "submitted" || status === "disputed";
  const canDispute = status === "submitted" || status === "accepted";
  const canInvoice = status === "accepted";

  if (!canAccept && !canDispute && !canInvoice) {
    return (
      <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-zinc-500">
        {status === "invoiced" ? "Facturado" : "Sin acciones"}
      </span>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      {canAccept && (
        <button
          type="button"
          onClick={() => run("accept")}
          disabled={busy !== null}
          className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
        >
          {busy === "accept" ? "Guardando..." : "Conformar"}
        </button>
      )}
      {canDispute && (
        <button
          type="button"
          onClick={() => run("dispute")}
          disabled={busy !== null}
          className="text-xs text-amber-700 hover:underline disabled:opacity-50 dark:text-amber-400"
        >
          Observar
        </button>
      )}
      {canInvoice && (
        <button
          type="button"
          onClick={() => run("invoice")}
          disabled={busy !== null}
          className="text-xs text-zinc-600 hover:underline disabled:opacity-50 dark:text-zinc-300"
        >
          Marcar facturado
        </button>
      )}
      {error && (
        <span className="text-xs text-red-600 dark:text-red-400">{error}</span>
      )}
    </div>
  );
}
