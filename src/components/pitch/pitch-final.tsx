"use client";

// Pitch final con demo (TrazaX_Pitch_Final_con_Demo final.pptx): 7 diapositivas.
// La 03 es la captura del prototipo y la 04 el video («INSERTAR VIDEO» en el pptx).

import PitchDeck, { Card, DemoVideo, Frame, GREEN, Logo, MIST, body, h1, h2, type Slide } from "@/components/pitch/pitch-deck";

const TOTAL = 7;

const SLIDES: Slide[] = [
  {
    id: "problema",
    kicker: "EL PROBLEMA",
    render: () => (
      <Frame kicker="EL PROBLEMA" n={1} total={TOTAL}>
        <div className="grid grid-cols-[1.3fr_1fr] items-center gap-[4cqw]">
          <div>
            <h2 className="font-extrabold" style={h1}>
              ¿Cuánto dinero está dejando tu empresa en el camino?
            </h2>
            <p className="mt-[1.8cqw]" style={body}>
              Viajes innecesarios. Tiempos muertos. Errores logísticos.
            </p>
            <p className="mt-[3cqw] font-bold" style={{ fontSize: "2cqw" }}>
              Tu empresa no necesita vender más para ganar más.
              <br />
              <span style={{ color: GREEN }}>Necesita operar mejor.</span>
            </p>
          </div>
          <Card accent className="text-center">
            <p className="font-extrabold" style={{ fontSize: "6.4cqw", color: GREEN, lineHeight: 1 }}>
              USD 100.000+
            </p>
            <p className="mt-[1.2cqw]" style={body}>
              de ahorro potencial anual en una PyME modelo de Vaca Muerta.
            </p>
          </Card>
        </div>
      </Frame>
    ),
  },
  {
    id: "plataforma",
    kicker: "LA PLATAFORMA",
    render: () => (
      <Frame kicker="LA PLATAFORMA" n={2} total={TOTAL}>
        <h2 className="font-extrabold" style={h2}>
          Una plataforma. <span style={{ color: GREEN }}>Toda la operación.</span>
        </h2>
        <div className="mt-[2.2cqw] grid grid-cols-3 gap-[1.4cqw]">
          {[
            ["01", "Pedidos", "Centralización y clasificación"],
            ["02", "Inventario", "Disponibilidad y control"],
            ["03", "Distribución", "Consolidación y rutas"],
            ["04", "Trazabilidad", "Del depósito al pozo"],
            ["05", "Inteligencia artificial", "Predicción y automatización"],
            ["06", "Indicadores", "Decisiones basadas en datos"],
          ].map(([n, t, d]) => (
            <Card key={n}>
              <p className="font-mono font-bold" style={{ fontSize: "1.7cqw", color: GREEN }}>{n}</p>
              <p className="mt-[0.3cqw] font-bold" style={{ fontSize: "1.9cqw" }}>{t}</p>
              <p className="mt-[0.2cqw]" style={{ ...body, fontSize: "1.35cqw" }}>{d}</p>
            </Card>
          ))}
        </div>
        <p className="mt-[2cqw] text-center font-semibold" style={{ fontSize: "1.6cqw", color: MIST }}>
          TrazaX integra los sistemas existentes, sin exigir reemplazar el ERP.
        </p>
        <p className="mt-[0.6cqw] text-center font-bold" style={{ fontSize: "1.9cqw", color: GREEN }}>
          Tus datos controlados. Nuestra responsabilidad.
        </p>
      </Frame>
    ),
  },
  {
    id: "prototipo",
    kicker: "PROTOTIPO",
    render: () => (
      <Frame kicker="PROTOTIPO" n={3} total={TOTAL}>
        <div className="grid grid-cols-[1fr_1.9fr] items-center gap-[3cqw]">
          <div>
            <h2 className="font-extrabold" style={h2}>
              Del pedido por voz a la <span style={{ color: GREEN }}>operación en tiempo real.</span>
            </h2>
            <p className="mt-[1.4cqw]" style={body}>
              Captura del prototipo · Gestión de pedidos, stock y preparación por voz.
            </p>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/pitch/trazax-prototipo.jpg"
            alt="Captura del prototipo de TrazaX: pedido por voz, stock y ubicación en el depósito"
            className="w-full rounded-[1cqw]"
            style={{ border: "0.12cqw solid rgba(167,185,201,.25)", boxShadow: "0 1.5cqw 4cqw rgba(0,0,0,.45)" }}
          />
        </div>
      </Frame>
    ),
  },
  {
    id: "demo",
    kicker: "DEMO",
    render: (active) => (
      <Frame kicker="DEMO" n={4} total={TOTAL}>
        <div className="grid grid-cols-[1fr_2.6fr] items-center gap-[3cqw]">
          <div>
            <h2 className="font-extrabold" style={h2}>
              TrazaX en acción.
            </h2>
            <p className="mt-[1.4cqw]" style={body}>
              Un operario pide un repuesto por voz. TrazaX escanea las repisas, lo ubica en el
              gemelo digital y confirma el pedido.
            </p>
          </div>
          <DemoVideo active={active} />
        </div>
      </Frame>
    ),
  },
  {
    id: "inversion",
    kicker: "INVERSIÓN Y PROYECCIÓN",
    render: () => (
      <Frame kicker="INVERSIÓN Y PROYECCIÓN" n={5} total={TOTAL}>
        <div className="grid grid-cols-[1fr_1.35fr_1fr] gap-[2cqw]">
          <Card accent>
            <p className="font-extrabold" style={{ fontSize: "4cqw", color: GREEN, lineHeight: 1 }}>USD 85.000</p>
            <p className="mt-[0.6cqw]" style={body}>Capital para 6 meses</p>
          </Card>
          <Card>
            {[
              ["Equipo fundador", "60.000"],
              ["Tecnología", "5.000"],
              ["Coworking", "3.600"],
              ["Pilotos", "4.200"],
              ["Marketing y ventas", "2.000"],
              ["Gobernanza y seguridad", "4.000"],
              ["Administración y legales", "2.200"],
              ["Contingencias", "4.000"],
            ].map(([t, v]) => (
              <div
                key={t}
                className="flex justify-between border-b py-[0.3cqw] last:border-0"
                style={{ borderColor: "rgba(167,185,201,.15)", fontSize: "1.3cqw" }}
              >
                <span style={{ color: MIST }}>{t}</span>
                <span className="font-bold">{v}</span>
              </div>
            ))}
          </Card>
          <Card>
            <p className="font-extrabold" style={{ fontSize: "4cqw", lineHeight: 1 }}>USD 208.500</p>
            <p className="mt-[0.6cqw]" style={body}>Facturación proyectada año 1</p>
            <p className="mt-[1.2cqw] font-bold" style={{ fontSize: "1.5cqw", color: GREEN }}>16 clientes activos al mes 12</p>
            <p style={{ ...body, fontSize: "1.3cqw" }}>USD 112.500 · Suscripciones</p>
            <p style={{ ...body, fontSize: "1.3cqw" }}>USD 96.000 · Implementaciones</p>
          </Card>
        </div>
        <p className="mt-[2.6cqw] text-center font-bold" style={{ fontSize: "2.2cqw" }}>
          USD 6.000 implementación <span style={{ color: GREEN }}>+ USD 1.500/mes</span>
        </p>
      </Frame>
    ),
  },
  {
    id: "equipo",
    kicker: "EQUIPO FUNDADOR",
    render: () => (
      <Frame kicker="EQUIPO FUNDADOR" n={6} total={TOTAL}>
        <h2 className="font-extrabold" style={h2}>
          Cuatro especialistas. <span style={{ color: GREEN }}>Una visión.</span>
        </h2>
        <div className="mt-[3cqw] grid grid-cols-4 gap-[1.6cqw]">
          {[
            ["Guillermo Flores", "Full Stack Developer"],
            ["Katherine Contreras", "Data Analyst"],
            ["Javier Di Camillo", "Especialista en IA y modelos digitales"],
            ["Matías Oseroff", "Marketing, Ventas y Administración"],
          ].map(([name, role]) => (
            <Card key={name} className="text-center">
              <div
                className="mx-auto grid size-[7cqw] place-items-center rounded-full font-extrabold"
                style={{ background: "rgba(101,218,145,.15)", color: GREEN, fontSize: "2.4cqw", border: `0.15cqw solid ${GREEN}` }}
              >
                {name.split(" ").map((w) => w[0]).join("")}
              </div>
              <p className="mt-[1.2cqw] font-bold" style={{ fontSize: "1.8cqw" }}>{name}</p>
              <p className="mt-[0.4cqw]" style={{ ...body, fontSize: "1.4cqw" }}>{role}</p>
            </Card>
          ))}
        </div>
        <p className="mt-[3cqw] text-center font-bold" style={{ fontSize: "2cqw" }}>
          Desarrollado en Neuquén. <span style={{ color: GREEN }}>Diseñado para escalar.</span>
        </p>
      </Frame>
    ),
  },
  {
    id: "cierre",
    kicker: "CIERRE",
    render: () => (
      <div className="flex h-full flex-col items-center justify-center px-[5cqw] text-center">
        <h2 className="font-extrabold" style={{ fontSize: "5.4cqw", lineHeight: 1.08 }}>
          Vaca Muerta crece.
          <br />
          <span style={{ color: GREEN }}>Su rentabilidad también.</span>
        </h2>
        <div className="mt-[4cqw]">
          <Logo size={4.4} />
        </div>
        <p className="mt-[1cqw]" style={{ ...body, fontSize: "2cqw" }}>
          Inteligencia en cada movimiento.
        </p>
        <p className="absolute bottom-[3.6cqw] right-[5cqw] font-mono font-bold" style={{ fontSize: "1.6cqw", color: GREEN }}>
          07 / 07
        </p>
      </div>
    ),
  },
];

export default function PitchFinal() {
  return <PitchDeck slides={SLIDES} />;
}
