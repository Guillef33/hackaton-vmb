"use client";

import type { InventoryStatus } from "@/lib/inventory";
import { isSafeImageSource } from "@/lib/validation";

type PlanSector = {
  code: string;
  name: string;
  status: InventoryStatus;
};

const STATUS_COLOR: Record<InventoryStatus, string> = {
  ok: "#22c55e",
  low: "#eab308",
  out: "#ef4444",
};

const SECTORS = [
  { code: "REP-01", name: "Repuestos", x: 60, y: 90, w: 260, h: 220 },
  { code: "INS-01", name: "Insumos", x: 370, y: 90, w: 260, h: 220 },
  { code: "HER-01", name: "Herramientas", x: 680, y: 90, w: 260, h: 220 },
  { code: "MAQ-01", name: "Maquinaria", x: 60, y: 350, w: 260, h: 220 },
  { code: "REC-01", name: "Recepción", x: 370, y: 350, w: 260, h: 220 },
  { code: "DES-01", name: "Despacho", x: 680, y: 350, w: 260, h: 220 },
  { code: "EQU-01", name: "Equipos", x: 370, y: 610, w: 260, h: 130 },
];

function icon(code: string) {
  switch (code) {
    case "REP-01":
      return (
        <g stroke="#3b82f6" strokeWidth="1.5" fill="none">
          {[0, 1, 2].map((index) => (
            <g key={index}>
              <rect
                x={115 + index * 70}
                y={160}
                width="46"
                height="80"
                rx="2"
              />
              <line x1={115 + index * 70} y1={185} x2={161 + index * 70} y2={185} />
              <line x1={115 + index * 70} y1={210} x2={161 + index * 70} y2={210} />
            </g>
          ))}
        </g>
      );
    case "INS-01":
      return (
        <g>
          {[0, 1, 2, 3].map((index) => (
            <circle
              key={index}
              cx={430 + index * 55}
              cy={200}
              r="17"
              stroke="#22c55e"
              strokeWidth="1.5"
              fill="none"
            />
          ))}
          <rect
            x={425}
            y={235}
            width="200"
            height="8"
            stroke="#22c55e"
            strokeWidth="1.5"
            fill="none"
          />
        </g>
      );
    case "HER-01":
      return (
        <g stroke="#f59e0b" strokeWidth="1.5" fill="none">
          <rect x={735} y={175} width="120" height="26" rx="3" />
          <rect x={745} y={215} width="55" height="45" rx="3" />
          <rect x={815} y={215} width="45" height="30" rx="3" />
          <line x1={735} y1={201} x2={735} y2={230} />
          <line x1={855} y1={201} x2={855} y2={230} />
        </g>
      );
    case "MAQ-01":
      return (
        <g stroke="#f97316" strokeWidth="1.5" fill="none">
          <rect x={120} y={410} width="70" height="55" rx="6" />
          <circle cx="260" cy="440" r="28" />
          <line x1="190" y1="440" x2="232" y2="440" />
          <rect x={230} y={475} width="50" height="18" rx="3" />
        </g>
      );
    case "REC-01":
      return (
        <g stroke="#06b6d4" strokeWidth="1.5" fill="none">
          <rect x={420} y={415} width="70" height="45" rx="3" />
          <rect x={510} y={415} width="70" height="45" rx="3" />
          <line x1="420" y1="430" x2="490" y2="430" />
          <line x1="510" y1="430" x2="580" y2="430" />
        </g>
      );
    case "DES-01":
      return (
        <g stroke="#a855f7" strokeWidth="1.5" fill="none">
          <rect x={725} y={425} width="120" height="45" rx="4" />
          <rect x={845} y={432} width="45" height="32" rx="4" />
          <circle cx="755" cy="478" r="9" />
          <circle cx="815" cy="478" r="9" />
        </g>
      );
    case "EQU-01":
      return (
        <g stroke="#ef4444" strokeWidth="1.5" fill="none">
          <ellipse cx="430" cy="665" rx="38" ry="20" />
          <rect x={500} y={640} width="70" height="50" rx="4" />
          <line x1="468" y1="665" x2="500" y2="665" />
        </g>
      );
    default:
      return null;
  }
}

export default function FloorPlan({
  sectors,
  selectedCode,
  onSelect,
  backgroundUrl,
}: {
  sectors: PlanSector[];
  selectedCode: string | null;
  onSelect: (code: string) => void;
  backgroundUrl?: string | null;
}) {
  const statusByCode = new Map(
    sectors.map((sector) => [sector.code, sector.status]),
  );

  function handleKey(event: React.KeyboardEvent, code: string) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelect(code);
    }
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-black/[.08] bg-[#080d14] dark:border-white/[.145]">
      <svg
        viewBox="0 0 1000 780"
        className="h-auto w-full"
        role="img"
        aria-label="Plano 2D de la planta industrial"
      >
        <defs>
          <pattern
            id="grid"
            width="40"
            height="40"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 40 0 L 0 0 0 40"
              fill="none"
              stroke="#15202b"
              strokeWidth="1"
            />
          </pattern>
        </defs>

        <rect width="1000" height="780" fill="#080d14" />
        <rect width="1000" height="780" fill="url(#grid)" />

        {isSafeImageSource(backgroundUrl) && (
          <image
            href={backgroundUrl}
            x="40"
            y="80"
            width="920"
            height="660"
            preserveAspectRatio="xMidYMid meet"
            opacity="0.35"
          />
        )}

        <text x="40" y="45" fill="#94a3b8" fontSize="13" letterSpacing="3">
          PLANO DE PLANTA · CENTRO DE ALMACENAMIENTO
        </text>
        <text x="40" y="68" fill="#475569" fontSize="11">
          ESCALA REFERENCIAL · N
        </text>

        <g stroke="#334155" strokeWidth="1" fill="none">
          <line x1="40" y1="770" x2="960" y2="770" />
          <line x1="960" y1="760" x2="960" y2="780" />
          <line x1="40" y1="760" x2="40" y2="780" />
        </g>

        {SECTORS.map((sector) => {
          const selected = selectedCode === sector.code;
          const status = statusByCode.get(sector.code) ?? "ok";

          return (
            <g
              key={sector.code}
              onClick={() => onSelect(sector.code)}
              onKeyDown={(event) => handleKey(event, sector.code)}
              role="button"
              tabIndex={0}
              aria-label={`Seleccionar ${sector.name}`}
              className="cursor-pointer focus:outline-none"
            >
              <rect
                x={sector.x}
                y={sector.y}
                width={sector.w}
                height={sector.h}
                rx="6"
                fill={selected ? "rgba(249, 115, 22, 0.12)" : "rgba(15, 23, 42, 0.9)"}
                stroke={selected ? "#f97316" : "#334155"}
                strokeWidth={selected ? 2.5 : 1.5}
              />

              <text
                x={sector.x + 16}
                y={sector.y + 28}
                fill="#e2e8f0"
                fontSize="16"
                fontWeight="600"
              >
                {sector.name}
              </text>
              <text
                x={sector.x + 16}
                y={sector.y + 46}
                fill="#64748b"
                fontSize="11"
                fontFamily="monospace"
              >
                {sector.code}
              </text>

              <circle
                cx={sector.x + sector.w - 20}
                cy={sector.y + 22}
                r="6"
                fill={STATUS_COLOR[status]}
              />

              {icon(sector.code)}
            </g>
          );
        })}

        <g fontSize="11" fill="#94a3b8">
          <circle cx="60" cy="748" r="5" fill="#22c55e" />
          <text x="72" y="752">Normal</text>
          <circle cx="170" cy="748" r="5" fill="#eab308" />
          <text x="182" y="752">Bajo mínimo</text>
          <circle cx="310" cy="748" r="5" fill="#ef4444" />
          <text x="322" y="752">Sin stock</text>
          <text x="780" y="752" fill="#475569">
            Clic en un sector para ver inventario
          </text>
        </g>
      </svg>
    </div>
  );
}
