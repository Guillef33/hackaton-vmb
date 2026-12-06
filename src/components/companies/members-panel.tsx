"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth/client";

type Member = {
  id: string;
  user_id: string;
  email: string;
  role: "owner" | "admin" | "operator" | "viewer";
};

const ROLE_LABEL: Record<Member["role"], string> = {
  owner: "Owner",
  admin: "Admin",
  operator: "Operador",
  viewer: "Viewer",
};

export default function MembersPanel({ companyId }: { companyId: string }) {
  const { data: session } = authClient.useSession();
  const [members, setMembers] = useState<Member[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Member["role"]>("operator");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    const response = await fetch(`/api/companies/${companyId}/members`);
    if (!response.ok) {
      setLoaded(true);
      return;
    }

    const data = (await response.json()) as {
      members: Member[];
      canManage: boolean;
    };
    setMembers(data.members);
    setCanManage(data.canManage);
    setLoaded(true);
  }, [companyId]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  if (!session?.user) {
    return (
      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-500 dark:text-zinc-400">
        <Link
          href="/login"
          className="text-orange-600 underline-offset-4 hover:underline dark:text-orange-400"
        >
          Ingresá
        </Link>{" "}
        para ver el equipo
      </p>
    );
  }

  if (!loaded) {
    return <p className="text-sm text-zinc-500">Cargando equipo...</p>;
  }

  async function addMember(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);

    const response = await fetch(`/api/companies/${companyId}/members`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, role }),
    });

    const payload = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(payload.error ?? "No se pudo agregar.");
      setPending(false);
      return;
    }

    setEmail("");
    setPending(false);
    await load();
  }

  async function updateRole(id: string, nextRole: Member["role"]) {
    await fetch(`/api/members/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: nextRole }),
    });
    await load();
  }

  async function removeMember(id: string) {
    await fetch(`/api/members/${id}`, { method: "DELETE" });
    await load();
  }

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col divide-y divide-black/[.06] dark:divide-white/[.08]">
        {members.map((member) => (
          <li
            key={member.id}
            className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
          >
            <span>
              {member.email}
              {member.user_id === session.user.id && (
                <span className="ml-2 font-mono text-[9px] uppercase text-zinc-400">
                  vos
                </span>
              )}
            </span>

            {canManage ? (
              <div className="flex items-center gap-2">
                <select
                  value={member.role}
                  onChange={(event) =>
                    void updateRole(member.id, event.target.value as Member["role"])
                  }
                  className="rounded-md border border-black/[.12] bg-transparent px-2 py-1 text-xs dark:border-white/[.18]"
                >
                  {Object.entries(ROLE_LABEL).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => void removeMember(member.id)}
                  className="text-xs text-zinc-500 hover:text-red-600"
                >
                  Quitar
                </button>
              </div>
            ) : (
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500">
                {ROLE_LABEL[member.role]}
              </span>
            )}
          </li>
        ))}
      </ul>

      {canManage && (
        <form onSubmit={addMember} className="flex flex-wrap items-end gap-2">
          <label className="flex flex-1 flex-col gap-1 text-xs">
            <span className="font-medium">Agregar por email</span>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="rounded-md border border-black/[.12] bg-transparent px-3 py-2 text-sm dark:border-white/[.18]"
              placeholder="persona@empresa.com"
              required
            />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium">Rol</span>
            <select
              value={role}
              onChange={(event) => setRole(event.target.value as Member["role"])}
              className="rounded-md border border-black/[.12] bg-transparent px-2 py-2 text-sm dark:border-white/[.18]"
            >
              <option value="admin">Admin</option>
              <option value="operator">Operador</option>
              <option value="viewer">Viewer</option>
            </select>
          </label>
          <button
            type="submit"
            disabled={pending}
            className="h-9 rounded-md bg-foreground px-4 text-sm font-medium text-background disabled:opacity-50"
          >
            {pending ? "Agregando..." : "Agregar"}
          </button>
        </form>
      )}

      {error && (
        <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-500/10 dark:text-red-300">
          {error}
        </p>
      )}

      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
        Owner/admin pueden administrar el equipo. Operador edita stock, sitios y
        camiones. Viewer solo lectura.
      </p>
    </div>
  );
}
