"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth/client";
import type { Company } from "@/lib/companies";

const inputClass =
  "rounded-md border border-black/[.12] bg-transparent px-3 py-2 text-sm outline-none transition-colors focus:border-orange-500 dark:border-white/[.18]";

export default function CompanySettingsForm({
  company,
}: {
  company: Company;
}) {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const [mode, setMode] = useState(company.distribution_mode);
  const [provider, setProvider] = useState(company.distribution_provider ?? "");
  const [planUrl, setPlanUrl] = useState(company.plan_image_url ?? "");
  const [description, setDescription] = useState(company.description ?? "");
  const [planError, setPlanError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (isPending) return null;

  if (!session?.user) {
    const modeLabel =
      company.distribution_mode === "own"
        ? "Propia"
        : company.distribution_mode === "external"
          ? "Externa"
          : "Mixta";

    return (
      <div className="flex flex-col gap-4 text-sm">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500 dark:text-zinc-400">
              Distribución
            </p>
            <p className="mt-1 font-medium">{modeLabel}</p>
          </div>
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500 dark:text-zinc-400">
              Operador
            </p>
            <p className="mt-1 font-medium">
              {company.distribution_provider ?? "—"}
            </p>
          </div>
        </div>

        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500 dark:text-zinc-400">
            Descripción
          </p>
          <p className="mt-1 text-zinc-600 dark:text-zinc-400">
            {company.description ?? "Sin descripción."}
          </p>
        </div>

        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500 dark:text-zinc-400">
          <Link
            href="/login"
            className="text-orange-600 underline-offset-4 hover:underline dark:text-orange-400"
          >
            Ingresá
          </Link>{" "}
          para editar la empresa
        </p>
      </div>
    );
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setOk(null);
    setPending(true);

    const response = await fetch(`/api/companies/${company.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        distribution_mode: mode,
        distribution_provider: provider,
        plan_image_url: planUrl,
        description,
      }),
    });

    const payload = (await response.json()) as { error?: string };

    if (!response.ok) {
      setError(payload.error ?? "No se pudo guardar.");
      setPending(false);
      return;
    }

    setOk("Configuración guardada.");
    setPending(false);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-xs">
          <span className="font-medium">Distribución</span>
          <select
            className={inputClass}
            value={mode}
            onChange={(event) => setMode(event.target.value as Company["distribution_mode"])}
          >
            <option value="own">Propia</option>
            <option value="external">Externa</option>
            <option value="hybrid">Mixta</option>
          </select>
        </label>

        <label className="flex flex-col gap-1 text-xs">
          <span className="font-medium">Operador</span>
          <input
            className={inputClass}
            value={provider}
            onChange={(event) => setProvider(event.target.value)}
            placeholder="Andreani, flota propia..."
          />
        </label>
      </div>

      <label className="flex flex-col gap-1 text-xs">
        <span className="font-medium">Descripción</span>
        <input
          className={inputClass}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
      </label>

      <label className="flex flex-col gap-1 text-xs">
        <span className="font-medium">Plano de planta (URL CAD/PNG/SVG)</span>
        <input
          className={inputClass}
          value={planUrl.startsWith("data:") ? "" : planUrl}
          onChange={(event) => setPlanUrl(event.target.value)}
          placeholder="https://.../plano.svg"
        />
      </label>

      <label className="flex flex-col gap-1 text-xs">
        <span className="font-medium">O subir un archivo (máx. 1.5 MB)</span>
        <input
          type="file"
          accept=".svg,.png,.jpg,.jpeg,.webp"
          className="text-xs"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            setPlanError(null);
            if (file.size > 1.5 * 1024 * 1024) {
              setPlanError("El archivo supera 1.5 MB.");
              return;
            }
            const reader = new FileReader();
            reader.onload = () => {
              if (typeof reader.result === "string") {
                setPlanUrl(reader.result);
              }
            };
            reader.readAsDataURL(file);
          }}
        />
        {planUrl.startsWith("data:") && (
          <span className="text-[11px] text-emerald-600 dark:text-emerald-400">
            Archivo cargado listo para guardar.
          </span>
        )}
        {planError && (
          <span className="text-[11px] text-red-600 dark:text-red-400">
            {planError}
          </span>
        )}
      </label>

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
        className="h-9 self-start rounded-md bg-foreground px-4 text-sm font-medium text-background transition-opacity hover:opacity-90 disabled:opacity-50"
      >
        {pending ? "Guardando..." : "Guardar cambios"}
      </button>
    </form>
  );
}
