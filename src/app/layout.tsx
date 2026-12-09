import type { Metadata } from "next";
import Link from "next/link";
import { Space_Grotesk, IBM_Plex_Mono } from "next/font/google";
import AuthNav from "@/components/auth-nav";
import ThemeToggle from "@/components/theme-toggle";
import "./globals.css";

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
});

const ibmPlexMono = IBM_Plex_Mono({
  variable: "--font-ibm-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "TrazaX · Gemelo digital y trazabilidad",
  description:
    "Gemelo digital para centros de distribución Oil & Gas: trazabilidad, visualización y monitoreo de producto de punta a punta.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      className={`${spaceGrotesk.variable} ${ibmPlexMono.variable} h-full antialiased`}
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem("theme");if(t==="dark"||(!t&&window.matchMedia("(prefers-color-scheme: dark)").matches)){document.documentElement.classList.add("dark")}}catch(e){}})()`,
          }}
        />
      </head>
      <body className="flex min-h-full flex-col">
        <header className="border-b border-black/[.08] dark:border-white/[.1]">
          <div className="mx-auto flex w-full max-w-7xl items-center justify-between px-6 py-3">
            <Link
              href="/"
              className="flex items-baseline gap-2 text-sm font-semibold tracking-tight"
            >
              <span>TrazaX</span>
            </Link>
            <div className="flex items-center gap-4">
              <ThemeToggle />
              <AuthNav />
            </div>
          </div>
        </header>
        {children}
      </body>
    </html>
  );
}
