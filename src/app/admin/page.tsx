import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { io } from "next/cache";
import { auth } from "@/lib/auth/server";
import {
  isPlatformAdmin,
  listPlatformCompanies,
  listPlatformUsers,
} from "@/lib/admin";
import AdminPanel from "@/components/admin/admin-panel";

function AdminSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-6 py-10">
      <div className="h-20 animate-pulse rounded-xl border border-black/[.08] bg-black/[.03] dark:border-white/[.1] dark:bg-white/[.04]" />
      <div className="h-72 animate-pulse rounded-2xl border border-black/[.08] bg-black/[.03] dark:border-white/[.1] dark:bg-white/[.04]" />
    </div>
  );
}

async function AdminContent() {
  await io();
  const { data: session } = await auth.getSession();

  if (!session?.user) {
    redirect("/login?next=/admin");
  }

  if (!(await isPlatformAdmin(session.user.id))) {
    return (
      <div className="mx-auto w-full max-w-7xl px-6 py-16">
        <h1 className="text-2xl font-semibold tracking-tight">Administración</h1>
        <p className="mt-2 text-zinc-600 dark:text-zinc-400">
          Esta sección es solo para administradores de plataforma.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex rounded-md border border-black/[.12] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-600 hover:bg-black/[.04] dark:border-white/[.18] dark:text-zinc-300 dark:hover:bg-white/[.06]"
        >
          ← Volver
        </Link>
      </div>
    );
  }

  const [users, companies] = await Promise.all([
    listPlatformUsers(),
    listPlatformCompanies(),
  ]);

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-6 py-10">
      <div className="flex flex-col gap-2">
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-orange-600 dark:text-orange-400">
          TrazaX · Administración
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">
          Usuarios y empresas
        </h1>
        <p className="max-w-2xl text-zinc-600 dark:text-zinc-400">
          El administrador de plataforma gestiona todas las cuentas y todas las
          empresas. Los usuarios empresa operan solo dentro de sus membresías.
        </p>
      </div>

      <AdminPanel
        users={users}
        companies={companies}
        currentUserId={session.user.id}
      />
    </div>
  );
}

export default async function AdminPage() {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <AdminContent />
    </Suspense>
  );
}
