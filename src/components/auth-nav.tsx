"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth/client";

export default function AuthNav() {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const user = session?.user;

  return (
    <nav className="flex items-center gap-4 font-mono text-[11px] uppercase tracking-[0.12em]">
      <Link
        href="/"
        className="font-medium transition-opacity hover:opacity-70"
      >
        Empresas
      </Link>

      <Link href="/mapa/territorio" className="font-medium hover:opacity-70">Mapa</Link>

      <Link href="/pitch" className="font-medium hover:opacity-70">Pitch</Link>

      {isPending ? (
        <span className="text-zinc-400">...</span>
      ) : user ? (
        <>
          {(user as { role?: string }).role === "admin" && (
            <Link
              href="/admin"
              className="text-zinc-600 underline-offset-4 hover:underline dark:text-zinc-400"
            >
              Admin
            </Link>
          )}
          <Link
            href="/cuenta"
            className="hidden text-zinc-600 underline-offset-4 hover:underline sm:inline dark:text-zinc-400"
          >
            {user.email}
          </Link>
          <button
            type="button"
            className="text-zinc-600 underline-offset-4 hover:underline dark:text-zinc-400"
            onClick={async () => {
              await authClient.signOut();
              router.refresh();
            }}
          >
            Salir
          </button>
        </>
      ) : (
        <Link
          href="/login"
          className="text-zinc-600 underline-offset-4 hover:underline dark:text-zinc-400"
        >
          Ingresar
        </Link>
      )}
    </nav>
  );
}
