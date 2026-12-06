"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth/client";

export default function CuentaPage() {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (isPending) {
    return <main className="flex flex-1 items-center justify-center">...</main>;
  }

  if (!session?.user) {
    return (
      <main className="flex flex-1 items-center justify-center px-6 py-16">
        <div className="flex flex-col items-center gap-4 text-center">
          <p className="text-zinc-600 dark:text-zinc-400">
            Necesitás iniciar sesión para cambiar tu contraseña.
          </p>
          <Link
            href="/login?next=/cuenta"
            className="rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background"
          >
            Ingresar
          </Link>
        </div>
      </main>
    );
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setOk(null);

    if (newPassword !== confirm) {
      setError("Las contraseñas nuevas no coinciden.");
      return;
    }

    setPending(true);
    const result = await authClient.changePassword({
      currentPassword,
      newPassword,
      revokeOtherSessions: true,
    });

    if (result.error) {
      setError(result.error.message ?? "No se pudo cambiar la contraseña.");
      setPending(false);
      return;
    }

    setOk("Contraseña actualizada.");
    setCurrentPassword("");
    setNewPassword("");
    setConfirm("");
    setPending(false);
    router.refresh();
  }

  const inputClass =
    "rounded-md border border-black/[.12] bg-transparent px-3 py-2 text-sm outline-none transition-colors focus:border-orange-500 dark:border-white/[.18]";

  return (
    <main className="flex flex-1 justify-center px-6 py-16">
      <div className="flex w-full max-w-md flex-col gap-6">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-orange-600 dark:text-orange-400">
            Cuenta
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">
            Cambiar contraseña
          </h1>
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
            {session.user.email}
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex flex-col gap-4 rounded-xl border border-black/[.08] bg-white p-6 dark:border-white/[.1] dark:bg-zinc-950"
        >
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium">Contraseña actual</span>
            <input
              type="password"
              className={inputClass}
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              required
              autoComplete="current-password"
            />
          </label>

          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium">Nueva contraseña</span>
            <input
              type="password"
              className={inputClass}
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              required
              minLength={8}
              autoComplete="new-password"
            />
          </label>

          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium">Repetir nueva contraseña</span>
            <input
              type="password"
              className={inputClass}
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              required
              minLength={8}
              autoComplete="new-password"
            />
          </label>

          {error && (
            <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">
              {error}
            </p>
          )}
          {ok && (
            <p className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
              {ok}
            </p>
          )}

          <button
            type="submit"
            disabled={pending}
            className="h-10 rounded-md bg-foreground text-sm font-medium text-background transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {pending ? "Guardando..." : "Cambiar contraseña"}
          </button>
        </form>

        <Link
          href="/"
          className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500 hover:text-foreground"
        >
          ← Volver
        </Link>
      </div>
    </main>
  );
}
