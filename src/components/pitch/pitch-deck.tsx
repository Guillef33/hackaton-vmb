"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

// Pitch comercial de TrazaX (TrazaX_Pitch_Comercialfinal.pptx) como
// presentación web. Las diapositivas son 16:9 y escalan con el ancho del
// escenario (unidades cqw), así se ven igual en pantalla completa.

export const NAVY = "#11243D";
export const CARD = "#1D3650";
export const GREEN = "#65DA91";
export const MIST = "#A7B9C9";
export const SLATE = "#53718B";

export type Slide = { id: string; kicker: string; render: (active: boolean) => ReactNode };

export function Logo({ size = 2.6 }: { size?: number }) {
  return (
    <span className="font-extrabold tracking-tight" style={{ fontSize: `${size}cqw` }}>
      Traza<span style={{ color: GREEN }}>X</span>
    </span>
  );
}

export function Frame({ kicker, n, total, children, note }: { kicker: string; n: number; total?: number; children: ReactNode; note?: string }) {
  return (
    <div className="flex h-full flex-col px-[5cqw] py-[3.6cqw]">
      <div className="flex items-center justify-between">
        <Logo size={2.1} />
        <span className="font-mono tracking-[0.2em]" style={{ fontSize: "1.05cqw", color: MIST }}>
          {kicker}
        </span>
        <span className="font-mono font-bold" style={{ fontSize: "1.6cqw", color: GREEN }}>
          {String(n).padStart(2, "0")}{total ? ` / ${String(total).padStart(2, "0")}` : ""}
        </span>
      </div>
      <div className="flex flex-1 flex-col justify-center">{children}</div>
      {note && (
        <p className="italic" style={{ fontSize: "0.95cqw", color: SLATE }}>
          {note}
        </p>
      )}
    </div>
  );
}

export function Card({ children, className = "", accent = false }: { children: ReactNode; className?: string; accent?: boolean }) {
  return (
    <div
      className={`rounded-[1.2cqw] px-[2cqw] py-[1.6cqw] ${className}`}
      style={{ background: CARD, border: `0.12cqw solid ${accent ? GREEN : "rgba(167,185,201,.18)"}` }}
    >
      {children}
    </div>
  );
}

export const h1 = { fontSize: "4.4cqw", lineHeight: 1.05 } as const;
export const h2 = { fontSize: "3.4cqw", lineHeight: 1.1 } as const;
export const body = { fontSize: "1.6cqw", color: MIST } as const;
export const label = { fontSize: "1.05cqw", color: MIST, letterSpacing: "0.16em" } as const;

const SLIDES: Slide[] = [
  {
    id: "problema",
    kicker: "EL PROBLEMA",
    render: () => (
      <Frame kicker="EL PROBLEMA | 20 SEGUNDOS" n={1} note="Estimación simulada, pendiente de validación en campo.">
        <div className="grid grid-cols-[1.3fr_1fr] items-center gap-[4cqw]">
          <div>
            <h2 className="font-extrabold" style={h1}>
              ¿Cuánto dinero está dejando tu empresa en el camino?
            </h2>
            <p className="mt-[1.8cqw]" style={body}>
              Viajes innecesarios. Tiempos muertos. Errores logísticos.
            </p>
            <p className="mt-[3cqw] font-bold" style={{ fontSize: "2cqw" }}>
              No necesitás vender más para ganar más.
              <br />
              <span style={{ color: GREEN }}>Necesitás operar mejor.</span>
            </p>
          </div>
          <Card accent className="text-center">
            <p className="font-extrabold" style={{ fontSize: "6.4cqw", color: GREEN, lineHeight: 1 }}>
              USD 100.000+
            </p>
            <p className="mt-[1.2cqw]" style={body}>
              Ahorro bruto anual potencial en una PyME modelo de Vaca Muerta.
            </p>
          </Card>
        </div>
      </Frame>
    ),
  },
  {
    id: "solucion",
    kicker: "LA SOLUCIÓN",
    render: () => (
      <Frame kicker="LA SOLUCIÓN" n={2} note="Arquitectura propuesta. Integración progresiva con sistemas existentes.">
        <h2 className="font-extrabold" style={h2}>
          Experimentamos en el mundo digital.
          <br />
          <span style={{ color: GREEN }}>Generamos valor en el mundo real.</span>
        </h2>
        <div className="mt-[3cqw] grid grid-cols-3 gap-[2cqw]">
          {[
            ["01", "CAPTURAMOS", "Video, escaneo 3D y planos"],
            ["02", "REPLICAMOS", "Gemelo digital de la operación"],
            ["03", "OPTIMIZAMOS", "IA local (Qwen), simulación y algoritmos"],
          ].map(([n, t, d]) => (
            <Card key={n}>
              <p className="font-mono font-bold" style={{ fontSize: "2.4cqw", color: GREEN }}>{n}</p>
              <p className="mt-[0.8cqw] font-bold tracking-[0.12em]" style={{ fontSize: "1.7cqw" }}>{t}</p>
              <p className="mt-[0.6cqw]" style={body}>{d}</p>
            </Card>
          ))}
        </div>
        <p className="mt-[3cqw] text-center font-semibold tracking-[0.1em]" style={{ fontSize: "1.7cqw", color: MIST }}>
          Pedidos · Inventarios · Distribución · Trazabilidad
        </p>
      </Frame>
    ),
  },
  {
    id: "demo",
    kicker: "DEMO",
    render: (active) => (
      <Frame kicker="DEMO" n={3}>
        <div className="grid grid-cols-[1fr_2.6fr] items-center gap-[3cqw]">
          <div>
            <h2 className="font-extrabold" style={h2}>
              TrazaX en acción
            </h2>
            <p className="mt-[1.4cqw]" style={body}>
              Un operario pide un repuesto por voz. TrazaX escanea las repisas con las
              cámaras del depósito, lo ubica en el gemelo digital y confirma el pedido.
            </p>
          </div>
          <DemoVideo active={active} />
        </div>
      </Frame>
    ),
  },
  {
    id: "confianza",
    kicker: "LA CONFIANZA",
    render: () => (
      <Frame kicker="LA CONFIANZA" n={4} note="Sin entrenamiento compartido no autorizado. Controles previstos, pendientes de implementación.">
        <h2 className="font-extrabold" style={h2}>
          Tus datos. Tu control.
          <br />
          <span style={{ color: GREEN }}>Nuestra inteligencia.</span>
        </h2>
        <p className="mt-[1.2cqw] font-mono" style={label}>
          DATA SHIELD / GOBERNANZA DESDE EL DISEÑO
        </p>
        <div className="mt-[2.4cqw] grid grid-cols-4 gap-[1.6cqw]">
          {[
            ["IA LOCAL", "Qwen en un entorno autorizado"],
            ["ACCESO PROGRESIVO", "De archivos a integración ERP"],
            ["DATOS MINIMIZADOS", "Solo información necesaria"],
            ["CONTROL Y AUDITORÍA", "Permisos, cifrado y segregación"],
          ].map(([t, d]) => (
            <Card key={t}>
              <p className="font-bold" style={{ fontSize: "1.4cqw", color: GREEN, letterSpacing: "0.08em" }}>{t}</p>
              <p className="mt-[0.8cqw]" style={{ ...body, fontSize: "1.45cqw" }}>{d}</p>
            </Card>
          ))}
        </div>
      </Frame>
    ),
  },
  {
    id: "negocio",
    kicker: "EL NEGOCIO",
    render: () => (
      <Frame kicker="EL NEGOCIO" n={5} note="Escenario simulado: reducción de kilómetros del 18%. Ahorro antes de tarifas de TrazaX.">
        <h2 className="font-extrabold" style={h2}>
          No vendemos IA. <span style={{ color: GREEN }}>Vendemos rentabilidad.</span>
        </h2>
        <div className="mt-[2.6cqw] grid grid-cols-[1.4fr_1fr] gap-[2cqw]">
          <Card accent>
            <p className="font-mono" style={label}>AHORRO ANUAL POTENCIAL POR CLIENTE</p>
            <p className="mt-[0.6cqw] font-extrabold" style={{ fontSize: "5cqw", color: GREEN, lineHeight: 1.05 }}>
              USD 104.736
            </p>
            <div className="mt-[1.4cqw] grid grid-cols-3 gap-[1.2cqw]">
              {[
                ["Transporte", "USD 85.536"],
                ["Errores operativos", "USD 12.000"],
                ["Horas extras", "USD 7.200"],
              ].map(([t, v]) => (
                <div key={t}>
                  <p className="font-bold" style={{ fontSize: "1.8cqw" }}>{v}</p>
                  <p style={{ ...body, fontSize: "1.3cqw" }}>{t}</p>
                </div>
              ))}
            </div>
          </Card>
          <Card>
            <p className="font-mono" style={label}>MODELO COMERCIAL</p>
            <p className="mt-[0.8cqw] font-extrabold" style={{ fontSize: "3cqw" }}>USD 6.000</p>
            <p style={body}>Implementación inicial</p>
            <p className="mt-[1cqw] font-extrabold" style={{ fontSize: "3cqw" }}>USD 1.500/mes</p>
            <p style={body}>Suscripción recurrente</p>
          </Card>
        </div>
        <p className="mt-[2.2cqw] font-semibold" style={{ fontSize: "1.8cqw" }}>
          La ineficiencia es recurrente. <span style={{ color: GREEN }}>Nuestro modelo de ingresos también.</span>
        </p>
      </Frame>
    ),
  },
  {
    id: "inversion",
    kicker: "LA INVERSIÓN",
    render: () => (
      <Frame kicker="LA INVERSIÓN" n={6} note="Proyecciones comerciales y presupuesto sujetos a validación. Facturación no equivale a utilidad.">
        <h2 className="font-extrabold" style={h2}>
          Una oportunidad local. <span style={{ color: GREEN }}>Un negocio escalable.</span>
        </h2>
        <div className="mt-[2.4cqw] grid grid-cols-[1fr_1.3fr_1fr] gap-[2cqw]">
          <Card accent>
            <p className="font-extrabold" style={{ fontSize: "4cqw", color: GREEN, lineHeight: 1 }}>USD 85.000</p>
            <p className="mt-[0.6cqw]" style={body}>Capital para 6 meses</p>
          </Card>
          <Card>
            {[
              ["Remuneraciones (4 personas)", "60.000"],
              ["Tecnología + seguridad", "9.000"],
              ["Coworking + pilotos", "7.800"],
              ["Ventas + administración", "4.200"],
              ["Contingencias", "4.000"],
            ].map(([t, v]) => (
              <div key={t} className="flex justify-between border-b py-[0.45cqw] last:border-0" style={{ borderColor: "rgba(167,185,201,.15)", fontSize: "1.4cqw" }}>
                <span style={{ color: MIST }}>{t}</span>
                <span className="font-bold">{v}</span>
              </div>
            ))}
          </Card>
          <Card>
            <p className="font-extrabold" style={{ fontSize: "4cqw", lineHeight: 1 }}>USD 208.500</p>
            <p className="mt-[0.6cqw]" style={body}>Facturación proyectada año 1</p>
            <p className="mt-[1.2cqw] font-bold" style={{ fontSize: "1.5cqw", color: GREEN }}>16 clientes al mes 12</p>
            <p style={{ ...body, fontSize: "1.3cqw" }}>USD 112.500 · Suscripciones</p>
            <p style={{ ...body, fontSize: "1.3cqw" }}>USD 96.000 · Implementaciones</p>
          </Card>
        </div>
        <p className="mt-[2.4cqw] text-center font-bold" style={{ fontSize: "2.2cqw" }}>
          Empezamos en Neuquén. <span style={{ color: GREEN }}>Diseñamos para escalar.</span>
        </p>
      </Frame>
    ),
  },
];

export function DemoVideo({ active }: { active: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (!active) ref.current?.pause();
  }, [active]);
  return (
    <video
      ref={ref}
      src="/pitch/trazax-demo.mp4"
      poster="/pitch/trazax-demo-poster.jpg"
      controls
      playsInline
      preload="metadata"
      className="w-full rounded-[1cqw]"
      style={{ border: `0.15cqw solid ${GREEN}` }}
    />
  );
}

export default function PitchDeck({ slides = SLIDES }: { slides?: Slide[] }) {
  const [index, setIndex] = useState(0);
  const stage = useRef<HTMLDivElement>(null);
  const last = slides.length - 1;

  const go = useCallback((i: number) => setIndex(Math.max(0, Math.min(last, i))), [last]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof HTMLVideoElement) return;
      if (["ArrowRight", "PageDown", " "].includes(e.key)) {
        e.preventDefault();
        go(index + 1);
      } else if (["ArrowLeft", "PageUp"].includes(e.key)) {
        e.preventDefault();
        go(index - 1);
      } else if (e.key === "Home") go(0);
      else if (e.key === "End") go(last);
      else if (e.key.toLowerCase() === "f") toggleFullscreen();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else stage.current?.requestFullscreen();
  }

  const button =
    "rounded-md border border-black/15 px-3 py-1.5 text-sm font-medium disabled:opacity-40 dark:border-white/20";

  return (
    <div className="flex flex-col gap-4">
      <div
        ref={stage}
        className="relative mx-auto w-full overflow-hidden rounded-xl text-white [container-type:inline-size] [&:fullscreen]:rounded-none"
        style={{ background: `radial-gradient(circle at 75% 20%, #1b3a5c, ${NAVY} 60%)`, aspectRatio: "16 / 9" }}
      >
        {slides.map((slide, i) => (
          <section
            key={slide.id}
            aria-hidden={i !== index}
            aria-label={`Diapositiva ${i + 1}: ${slide.kicker}`}
            className="absolute inset-0 transition-all duration-500"
            style={{
              opacity: i === index ? 1 : 0,
              transform: `translateX(${(i - index) * 4}%)`,
              pointerEvents: i === index ? "auto" : "none",
            }}
          >
            {slide.render(i === index)}
          </section>
        ))}
        <div className="absolute inset-x-0 bottom-0 h-[0.35cqw]" style={{ background: "rgba(255,255,255,.08)" }}>
          <div className="h-full transition-all duration-500" style={{ width: `${((index + 1) / slides.length) * 100}%`, background: GREEN }} />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button className={button} onClick={() => go(index - 1)} disabled={index === 0}>
            ← Anterior
          </button>
          <button className={button} onClick={() => go(index + 1)} disabled={index === last}>
            Siguiente →
          </button>
          <button className={button} onClick={toggleFullscreen}>
            Pantalla completa
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {slides.map((slide, i) => (
            <button
              key={slide.id}
              onClick={() => go(i)}
              aria-current={i === index}
              className={`rounded-full px-3 py-1 font-mono text-[11px] tracking-[0.1em] ${
                i === index ? "bg-foreground text-background" : "border border-black/15 dark:border-white/20"
              }`}
            >
              {String(i + 1).padStart(2, "0")} {slide.kicker}
            </button>
          ))}
        </div>
      </div>
      <p className="text-xs text-zinc-500">Flechas o barra espaciadora para avanzar · F para pantalla completa</p>
    </div>
  );
}
