"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "", label: "Resumen" },
  { href: "/viajes", label: "Viajes" },
  { href: "/cumplimiento", label: "Cumplimiento" },
  { href: "/custodia", label: "Custodia" },
  { href: "/inventario", label: "Planta 3D" },
  { href: "/publicar", label: "Pedidos" },
  { href: "/mapa", label: "Mapa" },
];

export default function CompanyTabs({ slug }: { slug: string }) {
  const pathname = usePathname();
  const base = `/empresas/${slug}`;

  return (
    <nav className="flex flex-wrap gap-1 rounded-lg border border-black/[.08] bg-black/[.02] p-1 dark:border-white/[.1] dark:bg-white/[.03]">
      {TABS.map((tab) => {
        const href = `${base}${tab.href}`;
        const active =
          tab.href === ""
            ? pathname === base
            : pathname === href || pathname.startsWith(`${href}/`);

        return (
          <Link
            key={tab.href}
            href={href}
            className={`rounded-md px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.12em] transition-colors ${
              active
                ? "bg-foreground text-background"
                : "text-zinc-500 hover:text-foreground dark:text-zinc-400"
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
