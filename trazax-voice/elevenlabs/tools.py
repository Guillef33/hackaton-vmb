"""Genera (y opcionalmente crea) las 5 Server Tools del agente en ElevenLabs.

    python elevenlabs/tools.py --base-url https://voz.midominio.com            # escribe elevenlabs/tools/*.json
    ELEVENLABS_API_KEY=... TRAZAX_API_KEY=... \
    python elevenlabs/tools.py --base-url https://voz.midominio.com --create   # además las crea vía API

Después, en el agente: Tools → Add tool → elegir las 5 (o PATCH conversation_config.agent.prompt.tool_ids).
"""
import argparse
import json
import os
import urllib.request
from pathlib import Path

CTX = {  # inyectados por ElevenLabs, el LLM no los inventa
    "conversation_id": {"type": "string", "dynamic_variable": "system__conversation_id"},
    "operario_id": {"type": "string", "dynamic_variable": "operario_id"},
}
PEDIDO_ID = {"type": "string", "description":
             "Número de pedido si el operario lo dice (ej. '101'). Si no, dejar vacío: se usa el pedido abierto."}
ITEMS = lambda desc: {  # noqa: E731
    "type": "array", "description": desc,
    "items": {"type": "object", "description": "Línea del pedido", "required": ["producto"], "properties": {
        "producto": {"type": "string", "description":
                     "Producto tal como lo dijo el operario, con su variante o código, SIN la cantidad. "
                     "Ej: 'brida 3', 'válvula de tapón 12', 'AP 7', 'aceite 4'."},
        "cantidad": {"type": "integer", "description": "Unidades. En modificar_pedido, 0 = quitar la línea."},
    }},
}

TOOLS = [
    ("consultar_stock", "Consulta disponibilidad y ubicación de UN producto. Usar cuando el operario pregunta "
     "'¿cuánto hay de...?', '¿dónde está...?' o '¿hay...?'. No crea pedidos.",
     {"producto": {"type": "string", "description": "Producto con variante o código, ej. 'brida 3'."}},
     ["producto"], {}),
    ("crear_pedido", "Crea un pedido NUEVO con uno o más productos y cantidades. Llamar recién cuando el "
     "operario terminó de dictar. Devuelve el pedido validado contra stock y, si hace falta, preguntas "
     "pendientes (variante ambigua, producto no encontrado, stock insuficiente). NO confirma ni reserva.",
     {"items": ITEMS("Productos y cantidades dictados."),
      "destino": {"type": "string", "description": "Destino o cliente si lo dijo (ej. 'Pozo Loma Campana', 'muelle 2')."},
      "prioridad": {"type": "string", "enum": ["normal", "alta", "urgente"],
                    "description": "urgente si dice urgente, crítico o parada de planta."},
      **CTX}, ["items"], {}),
    ("modificar_pedido", "Corrige el pedido en borrador: cambiar cantidad, quitar (cantidad 0), agregar, "
     "sustituir (quitar uno y agregar otro), elegir la variante que se pidió aclarar, o cambiar destino/prioridad. "
     "Enviar SOLO las líneas que cambian.",
     {"pedido_id": PEDIDO_ID, "cambios": ITEMS("Solo las líneas que cambian."),
      "destino": {"type": "string", "description": "Nuevo destino, si cambia."},
      "prioridad": {"type": "string", "enum": ["normal", "alta", "urgente"], "description": "Nueva prioridad, si cambia."},
      **CTX}, [], {}),
    ("confirmar_pedido", "Confirma (reserva stock y arma el recorrido de picking) o cancela el pedido. "
     "Llamar SOLO después de un 'sí', 'confirmá' o 'cancelá' explícito del operario.",
     {"pedido_id": PEDIDO_ID,
      "accion": {"type": "string", "enum": ["confirmar", "cancelar"], "description": "Qué hacer con el pedido."},
      "aceptar_parcial": {"type": "boolean", "description":
                          "true solo si el operario aceptó llevar lo disponible y dejar el resto pendiente."},
      **CTX}, ["accion"], {"interruption_mode": "disable_during_tool"}),
    ("picking", "Guía la preparación parada por parada. 'listo' cuando tomó lo indicado; 'repetir' si pide "
     "que repitas; 'faltante' si en la ubicación hay menos de lo indicado (mandar cantidad_encontrada).",
     {"pedido_id": PEDIDO_ID,
      "accion": {"type": "string", "enum": ["listo", "repetir", "faltante"], "description": "Evento del operario."},
      "cantidad_encontrada": {"type": "integer", "description": "Solo con 'faltante': unidades que encontró."},
      **CTX}, ["accion"], {}),
]


def build(base_url: str, key: str) -> dict[str, dict]:
    out = {}
    for name, desc, props, required, extra in TOOLS:
        out[name] = {"tool_config": {
            "type": "webhook", "name": name, "description": desc,
            "response_timeout_secs": 10,
            "pre_tool_speech": "auto",
            "tool_call_sound": "typing",
            **extra,
            "api_schema": {
                "url": f"{base_url.rstrip('/')}/tools/{name}", "method": "POST",
                # Para la demo va como texto; en el panel podés cambiarlo a tipo "Secret".
                "request_headers": {"X-TrazaX-Key": key},
                "request_body_schema": {"type": "object", "description": f"Parámetros de {name}",
                                        "properties": props, "required": required},
            },
        }}
    return out


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--base-url", required=True)
    ap.add_argument("--create", action="store_true")
    a = ap.parse_args()
    tools = build(a.base_url, os.getenv("TRAZAX_API_KEY", "CAMBIAR_CLAVE"))
    outdir = Path(__file__).parent / "tools"
    outdir.mkdir(exist_ok=True)
    for name, body in tools.items():
        (outdir / f"{name}.json").write_text(json.dumps(body, ensure_ascii=False, indent=2))
        if a.create:
            req = urllib.request.Request("https://api.elevenlabs.io/v1/convai/tools", method="POST",
                                         data=json.dumps(body).encode(),
                                         headers={"xi-api-key": os.environ["ELEVENLABS_API_KEY"],
                                                  "Content-Type": "application/json"})
            with urllib.request.urlopen(req) as r:
                print(name, "→ tool_id", json.load(r)["id"])
    print(f"OK: {len(tools)} tools en {outdir}")
