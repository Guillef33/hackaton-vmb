"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type {
  PlatformCompany,
  PlatformUser,
} from "@/lib/admin";

const inputClass =
  "rounded-md border border-black/[.12] bg-transparent px-3 py-2 text-sm outline-none transition-colors focus:border-orange-500 dark:border-white/[.18]";

const badge =
  "rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.08em]";

export default function AdminPanel({
  users,
  companies,
  currentUserId,
}: {
  users: PlatformUser[];
  companies: PlatformCompany[];
  currentUserId: string;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"users" | "companies">("users");
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [passwordFor, setPasswordFor] = useState<string | null>(null);
  const [passwordValue, setPasswordValue] = useState("");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("user");

  async function send(url: string, method: string, body?: unknown) {
    setBusy(true);
    setError(null);
    setOk(null);

    const response = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

    const payload = (await response.json().catch(() => ({}))) as {
      error?: string;
    };

    setBusy(false);

    if (!response.ok) {
      setError(payload.error ?? "No se pudo completar la operación.");
      return false;
    }

    router.refresh();
    return true;
  }

  async function updateUser(id: string, patch: Record<string, unknown>) {
    const success = await send(`/api/admin/users/${id}`, "PATCH", patch);
    if (success) setOk("Usuario actualizado.");
    return success;
  }

  async function deleteUser(id: string, email: string) {
    if (!window.confirm(`Eliminar el usuario ${email}? Esta acción no se puede deshacer.`)) {
      return;
    }
    const success = await send(`/api/admin/users/${id}`, "DELETE");
    if (success) setOk("Usuario eliminado.");
  }

  async function createUser(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const success = await send("/api/admin/users", "POST", {
      name,
      email,
      password,
      role,
    });
    if (success) {
      setName("");
      setEmail("");
      setPassword("");
      setRole("user");
      setOk("Usuario creado.");
    }
  }

  async function deleteCompany(company: PlatformCompany) {
    const answer = window.prompt(
      `Escribí "${company.slug}" para eliminar ${company.name}. Se borran sus datos operativos.`,
    );
    if (answer === null) return;

    const success = await send(`/api/admin/companies/${company.id}`, "DELETE", {
      confirm_slug: answer,
    });
    if (success) setOk(`Empresa ${company.name} eliminada.`);
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["users", `Usuarios (${users.length})`],
            ["companies", `Empresas (${companies.length})`],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setTab(value)}
            className={`rounded-md border px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] transition-colors ${
              tab === value
                ? "border-orange-500/50 bg-orange-500/10 text-orange-700 dark:text-orange-300"
                : "border-black/[.12] text-zinc-600 hover:bg-black/[.04] dark:border-white/[.18] dark:text-zinc-300 dark:hover:bg-white/[.06]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <p className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
      {ok && (
        <p className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300">
          {ok}
        </p>
      )}

      {tab === "users" && (
        <div className="flex flex-col gap-6">
          <form
            onSubmit={createUser}
            className="flex flex-col gap-3 rounded-xl border border-orange-500/30 bg-orange-500/[.03] p-4"
          >
            <h3 className="font-mono text-[10px] uppercase tracking-[0.16em] text-orange-600 dark:text-orange-400">
              Nuevo usuario
            </h3>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="flex flex-col gap-1 text-xs">
                <span className="font-medium">Nombre</span>
                <input
                  className={inputClass}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  required
                />
              </label>
              <label className="flex flex-col gap-1 text-xs">
                <span className="font-medium">Email</span>
                <input
                  className={inputClass}
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
              </label>
              <label className="flex flex-col gap-1 text-xs">
                <span className="font-medium">Contraseña</span>
                <input
                  className={inputClass}
                  type="password"
                  minLength={8}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                />
              </label>
              <label className="flex flex-col gap-1 text-xs">
                <span className="font-medium">Rol de plataforma</span>
                <select
                  className={inputClass}
                  value={role}
                  onChange={(event) => setRole(event.target.value)}
                >
                  <option value="user">Usuario empresa</option>
                  <option value="admin">Administrador</option>
                </select>
              </label>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="self-start rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background disabled:opacity-50"
            >
              Crear usuario
            </button>
          </form>

          <div className="overflow-x-auto rounded-xl border border-black/[.08] dark:border-white/[.1]">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-black/[.03] font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500 dark:bg-white/[.04] dark:text-zinc-400">
                <tr>
                  <th className="px-4 py-3 font-medium">Usuario</th>
                  <th className="px-4 py-3 font-medium">Rol</th>
                  <th className="px-4 py-3 font-medium">Empresas</th>
                  <th className="px-4 py-3 text-right font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr
                    key={user.id}
                    className="border-t border-black/[.06] dark:border-white/[.08]"
                  >
                    <td className="px-4 py-3">
                      <p className="font-medium">{user.name}</p>
                      <p className="text-xs text-zinc-500">{user.email}</p>
                      {user.banned && (
                        <span className={`${badge} bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300`}>
                          bloqueado
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <select
                        className={`${inputClass} w-36`}
                        value={user.role}
                        disabled={busy}
                        onChange={(event) =>
                          updateUser(user.id, { role: event.target.value })
                        }
                      >
                        <option value="user">Usuario</option>
                        <option value="admin">Administrador</option>
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      {user.companies.length === 0 ? (
                        <span className="text-xs text-zinc-500">—</span>
                      ) : (
                        <div className="flex flex-col gap-1 text-xs">
                          {user.companies.map((company) => (
                            <span key={company.id}>
                              {company.name}{" "}
                              <span className="font-mono text-[10px] uppercase text-zinc-500">
                                {company.role}
                              </span>
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setPasswordFor(
                              passwordFor === user.id ? null : user.id,
                            );
                            setPasswordValue("");
                          }}
                          className="rounded-md border border-black/[.12] px-2 py-1 text-xs hover:bg-black/[.04] dark:border-white/[.18] dark:hover:bg-white/[.06]"
                        >
                          Contraseña
                        </button>
                        <button
                          type="button"
                          disabled={busy || user.id === currentUserId}
                          onClick={() => deleteUser(user.id, user.email)}
                          className="rounded-md border border-red-500/40 px-2 py-1 text-xs text-red-700 hover:bg-red-500/10 disabled:opacity-40 dark:text-red-300"
                        >
                          Eliminar
                        </button>
                      </div>

                      {passwordFor === user.id && (
                        <div className="mt-2 flex items-center justify-end gap-2">
                          <input
                            className={`${inputClass} w-44`}
                            type="password"
                            minLength={8}
                            placeholder="Nueva contraseña"
                            value={passwordValue}
                            onChange={(event) =>
                              setPasswordValue(event.target.value)
                            }
                          />
                          <button
                            type="button"
                            disabled={busy || passwordValue.length < 8}
                            onClick={async () => {
                              const success = await updateUser(user.id, {
                                password: passwordValue,
                              });
                              if (success) {
                                setPasswordFor(null);
                                setPasswordValue("");
                                setOk("Contraseña actualizada.");
                              }
                            }}
                            className="rounded-md bg-foreground px-2 py-1 text-xs text-background disabled:opacity-40"
                          >
                            Guardar
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "companies" && (
        <div className="overflow-x-auto rounded-xl border border-black/[.08] dark:border-white/[.1]">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="bg-black/[.03] font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500 dark:bg-white/[.04] dark:text-zinc-400">
              <tr>
                <th className="px-4 py-3 font-medium">Empresa</th>
                <th className="px-4 py-3 font-medium">Slug</th>
                <th className="px-4 py-3 text-right font-medium">Productos</th>
                <th className="px-4 py-3 text-right font-medium">Camiones</th>
                <th className="px-4 py-3 text-right font-medium">Miembros</th>
                <th className="px-4 py-3 text-right font-medium">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {companies.map((company) => (
                <tr
                  key={company.id}
                  className="border-t border-black/[.06] dark:border-white/[.08]"
                >
                  <td className="px-4 py-3">
                    <p className="font-medium">{company.name}</p>
                    <p className="text-xs text-zinc-500">{company.industry}</p>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{company.slug}</td>
                  <td className="px-4 py-3 text-right font-mono">{company.items}</td>
                  <td className="px-4 py-3 text-right font-mono">
                    {company.vehicles}
                  </td>
                  <td className="px-4 py-3 text-right font-mono">
                    {company.members}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      <Link
                        href={`/empresas/${company.slug}`}
                        className="rounded-md border border-black/[.12] px-2 py-1 text-xs hover:bg-black/[.04] dark:border-white/[.18] dark:hover:bg-white/[.06]"
                      >
                        Abrir
                      </Link>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => deleteCompany(company)}
                        className="rounded-md border border-red-500/40 px-2 py-1 text-xs text-red-700 hover:bg-red-500/10 disabled:opacity-40 dark:text-red-300"
                      >
                        Eliminar
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
