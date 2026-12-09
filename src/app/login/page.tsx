"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth/client";

type Mode = "sign-in" | "sign-up";

export default function LoginPage() {
  const [mode, setMode] = useState<Mode>("sign-in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [originRejected, setOriginRejected] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setOriginRejected(false);
    setPending(true);

    function showError(error: unknown) {
      const info = error && typeof error === "object" ? error : {};
      const message = "message" in info && typeof info.message === "string" ? info.message : "";
      if (("code" in info && info.code === "INVALID_ORIGIN") || /^invalid origin$/i.test(message)) {
        setOriginRejected(true);
        setError("El servicio de acceso todavía no habilitó este dominio.");
      } else if ("name" in info && (info.name === "TimeoutError" || info.name === "AbortError")) {
        setError("El servicio de acceso tardó demasiado en responder. Volvé a intentarlo.");
      } else {
        setError(message || "No se pudo conectar con el servicio de acceso. Volvé a intentarlo.");
      }
    }

    try {
      const fetchOptions = { signal: AbortSignal.timeout(20000) };
      const result = mode === "sign-up"
        ? await authClient.signUp.email({ email, password, name, fetchOptions })
        : await authClient.signIn.email({ email, password, fetchOptions });
      if (result.error) {
        showError(result.error);
        return;
      }
      const next = new URLSearchParams(window.location.search).get("next");
      const destination = new URL(next?.startsWith("/") ? next : "/publicar", window.location.origin);
      window.location.replace(destination.origin === window.location.origin ? destination.href : "/publicar");
    } catch (error) {
      showError(error);
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="flex flex-1 items-center justify-center bg-[var(--background)] px-6 py-16">
      <div className="w-full max-w-sm">
        <div className="rounded-xl border border-black/[.08] bg-white p-6 shadow-sm dark:border-white/[.145] dark:bg-zinc-950">
          <h1 className="text-2xl font-semibold tracking-tight">
            {mode === "sign-in" ? "Ingresar" : "Crear cuenta"}
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            {mode === "sign-in"
              ? "Entrá para publicar y reprogramar pedidos."
              : "Cualquier integrante del equipo puede crear su cuenta."}
          </p>

          <form className="mt-6 flex flex-col gap-4" onSubmit={handleSubmit}>
            {mode === "sign-up" && (
              <label className="flex flex-col gap-1.5 text-sm">
                <span className="font-medium">Nombre</span>
                <input
                  className="rounded-lg border border-black/[.12] bg-transparent px-3 py-2 outline-none focus:border-zinc-900 dark:border-white/[.18] dark:focus:border-zinc-100"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  autoComplete="name"
                />
              </label>
            )}

            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium">Email</span>
              <input
                type="email"
                className="rounded-lg border border-black/[.12] bg-transparent px-3 py-2 outline-none focus:border-zinc-900 dark:border-white/[.18] dark:focus:border-zinc-100"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />
            </label>

            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium">Contraseña</span>
              <input
                type="password"
                className="rounded-lg border border-black/[.12] bg-transparent px-3 py-2 outline-none focus:border-zinc-900 dark:border-white/[.18] dark:focus:border-zinc-100"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
                autoComplete={
                  mode === "sign-in" ? "current-password" : "new-password"
                }
              />
            </label>

            {error && (
              <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">
                {error}
                {originRejected && window.location.hostname === "trazapozo.tech" && (
                  <a href="https://hackaton-vmb.vercel.app/login?next=/" className="mt-2 block underline">
                    Ingresar por el dominio original de TrazaPozo
                  </a>
                )}
              </p>
            )}

            <button
              type="submit"
              disabled={pending}
              className="mt-1 h-10 rounded-lg bg-foreground text-sm font-medium text-background transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {pending
                ? "Procesando..."
                : mode === "sign-in"
                  ? "Ingresar"
                  : "Crear cuenta"}
            </button>
          </form>

          <button
            type="button"
            className="mt-4 text-sm text-zinc-600 underline-offset-4 hover:underline dark:text-zinc-400"
            onClick={() => {
              setMode(mode === "sign-in" ? "sign-up" : "sign-in");
              setError(null);
            }}
          >
            {mode === "sign-in"
              ? "No tengo cuenta: crear una"
              : "Ya tengo cuenta: ingresar"}
          </button>
        </div>
      </div>
    </main>
  );
}
