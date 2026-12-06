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
      <Link
        href="/publicar"
        className="font-medium transition-opacity hover:opacity-70"
      >
        Publicar
      </Link>

      {isPending ? (
        <span className="text-zinc-400">...</span>
      ) : user ? (
        <>
          <span className="hidden text-zinc-600 sm:inline dark:text-zinc-400">
            {user.email}
          </span>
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
