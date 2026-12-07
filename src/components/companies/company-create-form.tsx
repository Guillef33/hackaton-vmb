"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

const inputClass =
  "rounded-md border border-black/[.12] bg-transparent px-3 py-2 text-sm outline-none transition-colors focus:border-orange-500 dark:border-white/[.18]";

export default function CompanyCreateForm({
  authenticated,
  canCreate,
}: {
  authenticated: boolean;
  canCreate: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [mode, setMode] = useState("own");
  const [provider, setProvider] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  // El estado llega resuelto desde el servidor: nunca mostramos el formulario
  // a alguien sin sesión, ni siquiera durante la hidratación.
  if (!authenticated) {
    return (
      <div className="w-full max-w-xs rounded-xl border border-black/[.1] bg-white/70 p-4 backdrop-blur dark:border-white/[.12] dark:bg-zinc-950/70">
        <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-500 dark:text-zinc-400">
          Nueva empresa
        </p>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          Ingresá con una cuenta habilitada para crear una operación.
        </p>
        <Link
          href="/login?next=/"
          className="mt-3 inline-flex h-8 items-center rounded-md bg-foreground px-3 font-mono text-[10px] uppercase tracking-[0.14em] text-background transition-opacity hover:opacity-85"
        >
          Ingresar
        </Link>
      </div>
    );
  }

  if (!canCreate) {
    return (
      <div className="w-full max-w-xs rounded-xl border border-black/[.1] bg-white/70 p-4 backdrop-blur dark:border-white/[.12] dark:bg-zinc-950/70">
        <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-500 dark:text-zinc-400">
          Nueva empresa
        </p>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          Solo un administrador de plataforma puede crear empresas.
        </p>
      </div>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-md bg-foreground px-4 py-2 font-mono text-[11px] uppercase tracking-[0.14em] text-background transition-opacity hover:opacity-85"
      >
        + Nueva empresa
      </button>
    );
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);

    const response = await fetch("/api/companies", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        slug,
        distribution_mode: mode,
        distribution_provider: provider,
        description,
      }),
    });

    const payload = (await response.json()) as { error?: string };

    if (!response.ok) {
      setError(payload.error ?? "No se pudo crear la empresa.");
      setPending(false);
      return;
    }

    setOpen(false);
    setName("");
    setSlug("");
    setProvider("");
    setDescription("");
    setPending(false);
    router.refresh();
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex w-full max-w-xl flex-col gap-3 rounded-xl border border-black/[.08] bg-white p-5 dark:border-white/[.12] dark:bg-zinc-950"
    >
      <div className="flex items-center justify-between">
        <h2 className="font-mono text-[11px] uppercase tracking-[0.18em] text-zinc-500 dark:text-zinc-400">
          Nueva empresa
        </h2>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="text-xs text-zinc-500 hover:text-foreground"
        >
          Cancelar
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-xs">
          <span className="font-medium">Nombre</span>
          <input
            className={inputClass}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setSlug(
                event.target.value
                  .toLowerCase()
                  .normalize("NFD")
                  .replace(/[\u0300-\u036f]/g, "")
                  .replace(/[^a-z0-9]+/g, "-")
                  .replace(/(^-|-$)/g, ""),
              );
            }}
            required
          />
        </label>

        <label className="flex flex-col gap-1 text-xs">
          <span className="font-medium">Slug</span>
          <input
            className={inputClass}
            value={slug}
            onChange={(event) => setSlug(event.target.value)}
            required
            placeholder="mi-empresa"
          />
        </label>

        <label className="flex flex-col gap-1 text-xs">
          <span className="font-medium">Distribución</span>
          <select
            className={inputClass}
            value={mode}
            onChange={(event) => setMode(event.target.value)}
          >
            <option value="own">Propia</option>
            <option value="external">Externa</option>
            <option value="hybrid">Mixta</option>
          </select>
        </label>

        <label className="flex flex-col gap-1 text-xs">
          <span className="font-medium">Operador (opcional)</span>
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

      {error && (
        <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-500/10 dark:text-red-300">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="h-9 self-start rounded-md bg-orange-600 px-4 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
      >
        {pending ? "Creando..." : "Crear empresa"}
      </button>
    </form>
  );
}
