import { useId, useState } from "react";
import { catalog, counts, layerIds, snapshotDate, views, type LayerId, type LoadState, type ViewId } from "./territorial-layers";

export default function TerritoryToolbar({ enabled, states, current, company, onView, onToggle }: {
  enabled: LayerId[];
  states: Partial<Record<LayerId, LoadState>>;
  current: ViewId;
  company: boolean;
  onView: (view: ViewId) => void;
  onToggle: (id: LayerId) => void;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const choices: ViewId[] = company ? ["operacion", "region", "pic", "planta", "anelo"] : ["region", "pic", "planta", "anelo"];
  const errors = enabled.filter((id) => states[id] === "error");
  const loading = enabled.some((id) => states[id] === "loading");
  return (
    <div className="territory-tools">
      <div className="territory-bar" role="group" aria-label="Vistas del mapa">
        {choices.map((id) => (
          <button key={id} type="button" aria-pressed={current === id} onClick={() => onView(id)}>
            {views[id].label}
          </button>
        ))}
        <button type="button" className="territory-toggle" aria-expanded={open} aria-controls={listId}
          onClick={() => setOpen(!open)}>Capas · {enabled.length}</button>
      </div>
      {open && (
        <section className="territory-panel" id={listId} aria-label="Capas territoriales">
          {layerIds.map((id) => (
            <label key={id}>
              <input type="checkbox" checked={enabled.includes(id)} onChange={() => onToggle(id)} />
              <span className="territory-swatch" style={{ background: catalog[id].color }} />
              <span>{catalog[id].label}<small>{catalog[id].source}</small></span>
              <span className="territory-count">{counts[id].toLocaleString("es-AR")}</span>
            </label>
          ))}
          <p>Consulta del {snapshotDate}. Los pozos activos corresponden al estado GIS publicado por la Provincia. Los círculos agrupan pozos hasta el nivel de zoom 12.</p>
          <a href="https://hidrocarburos.energianeuquen.gob.ar/gis" target="_blank" rel="noreferrer">Geoservicios de Neuquén ↗</a>
        </section>
      )}
      <div role="status" aria-live="polite" className="territory-status">
        {errors.length ? "Error al cargar " + errors.map((id) => catalog[id].label).join(", ") + ". Desactivá y volvé a activar la capa para reintentar." : loading ? "Cargando capas…" : ""}
      </div>
    </div>
  );
}
