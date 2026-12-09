"""TrazaX Voice — API de herramientas (Server Tools) para el agente de ElevenLabs.

Correr:  uvicorn app.main:app --host 0.0.0.0 --port 8000   (UN solo worker: estado en SQLite + lock)
"""
from __future__ import annotations

import html
import hashlib
import hmac
import json
import logging
import os
import re
import secrets
import time
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse
from pydantic import BaseModel, Field, field_validator

from .adapter import load_products
from .engine import Engine, envelope
from .resolver import normalize, parse_int, words_to_numbers
from .store import Store
from .conversation import Conversation
from .presentation import snapshot as presentation_snapshot

log = logging.getLogger("trazax")
ROOT = Path(__file__).resolve().parents[1]
DB_PATH = os.getenv("TRAZAX_DB_PATH", str(ROOT / "data" / "dispatch.sqlite"))
OPS_DB = os.getenv("TRAZAX_OPS_DB", str(ROOT / "data" / "ops.sqlite"))
DEPOT = os.getenv("TRAZAX_DEPOT", "D1")
API_KEY = os.getenv("TRAZAX_API_KEY", "")
ROOT_PATH = os.getenv("TRAZAX_ROOT_PATH", "")
SESSION_SECRET = os.getenv("TRAZAX_SESSION_SECRET") or secrets.token_hex(32)
COOKIE_NAME = "trazax_voice_session"
RATE = defaultdict(deque)

engine: Engine | None = None


@asynccontextmanager
async def lifespan(_: FastAPI):
    global engine
    if os.getenv("TRAZAX_REQUIRE_API_KEY") == "1" and not API_KEY:
        raise RuntimeError("TRAZAX_API_KEY requerida para las herramientas del servidor")
    Path(OPS_DB).parent.mkdir(parents=True, exist_ok=True)
    products = load_products(DB_PATH, DEPOT)
    engine = Engine(products, Store(OPS_DB))
    log.warning("TrazaX Voice listo: %d productos, depósito %s%s", len(products), DEPOT,
                "" if API_KEY else "  ⚠ SIN TRAZAX_API_KEY (modo abierto)")
    yield


app = FastAPI(title="TrazaX Voice", version="1.1", root_path=ROOT_PATH, lifespan=lifespan)


def auth(x_trazax_key: str | None = Header(default=None)):
    if API_KEY and not (x_trazax_key and secrets.compare_digest(x_trazax_key, API_KEY)):
        raise HTTPException(401, "clave inválida")


@app.exception_handler(RequestValidationError)
async def validation_handler(request: Request, exc: RequestValidationError):
    # 200 a propósito: así el agente recibe un mensaje hablable en vez de un error opaco.
    fields = ", ".join(str(e["loc"][-1]) for e in exc.errors())
    return JSONResponse(envelope(False, "datos_invalidos",
                                 f"Me faltó o no entendí un dato: {fields}. ¿Me lo repetís?",
                                 "pedir_aclaracion", datos={"campos": fields}), status_code=200)


# ---------------------------- modelos ----------------------------
class Ctx(BaseModel):
    operario_id: str | None = Field(None, description="ID del operario (variable dinámica)")
    conversation_id: str | None = Field(None, description="system__conversation_id de ElevenLabs")


def _int_or_words(v):
    if v is None or isinstance(v, int):
        return v
    n = parse_int(v)
    if n is None:
        raise ValueError("cantidad no numérica")
    return n


class Item(BaseModel):
    producto: str = Field(..., min_length=1, max_length=120)
    cantidad: int | None = Field(None, ge=0, le=10000)

    @field_validator("cantidad", mode="before")
    @classmethod
    def parse_cantidad(cls, v):
        return _int_or_words(v)


def _items_from_text(v):
    """Acepta también ["4 brida 3", "2 de eslinga 7"] o "4 brida 3, 2 eslinga 7"."""
    if isinstance(v, str):
        v = [x for x in re.split(r"[;,]| y (?=\d)", v) if x.strip()]
    out = []
    for it in v or []:
        if isinstance(it, str):
            m = re.match(r"^\s*(\d+)\s+(?:de\s+)?(.+)$", words_to_numbers(normalize(it)))
            it = {"producto": m.group(2), "cantidad": int(m.group(1))} if m else {"producto": it}
        out.append(it)
    return out


class StockReq(BaseModel):
    producto: str = Field(..., min_length=1, max_length=120)


class CreateReq(Ctx):
    items: list[Item] = Field(..., min_length=1, max_length=25)
    destino: str | None = Field(None, max_length=80)
    prioridad: str | None = None

    @field_validator("items", mode="before")
    @classmethod
    def parse_items(cls, v):
        return _items_from_text(v)


class ModifyReq(Ctx):
    pedido_id: str | int | None = None
    cambios: list[Item] = Field(default_factory=list, max_length=25)
    destino: str | None = Field(None, max_length=80)
    prioridad: str | None = None

    @field_validator("cambios", mode="before")
    @classmethod
    def parse_cambios(cls, v):
        return _items_from_text(v)


class ConfirmReq(Ctx):
    pedido_id: str | int | None = None
    accion: Literal["confirmar", "cancelar"] = "confirmar"
    aceptar_parcial: bool = False


class PickReq(Ctx):
    pedido_id: str | int | None = None
    accion: Literal["listo", "siguiente", "repetir", "faltante"] = "listo"
    cantidad_encontrada: int | None = Field(None, ge=0)

    @field_validator("cantidad_encontrada", mode="before")
    @classmethod
    def parse_cantidad(cls, v):
        return _int_or_words(v)


# ---------------------------- tools ----------------------------
def _run(tool: str, req: BaseModel, fn):
    try:
        res = fn()
    except Exception:                                    # nunca dejar al operario sin respuesta
        log.exception("fallo en %s", tool)
        res = envelope(False, "error_interno", "Tuve un problema en el sistema. Probá de nuevo en un momento.",
                       "reintentar")
    pid = (res.get("pedido") or {}).get("pedido_id")
    engine.store.log(tool, pid, req.model_dump(), res)
    return res


@app.post("/tools/consultar_stock", dependencies=[Depends(auth)])
def consultar_stock(req: StockReq):
    return _run("consultar_stock", req, lambda: engine.stock_query(req.producto))


@app.post("/tools/crear_pedido", dependencies=[Depends(auth)])
def crear_pedido(req: CreateReq):
    return _run("crear_pedido", req, lambda: engine.create_order(
        [i.model_dump() for i in req.items], req.destino, req.prioridad, req.operario_id, req.conversation_id))


@app.post("/tools/modificar_pedido", dependencies=[Depends(auth)])
def modificar_pedido(req: ModifyReq):
    return _run("modificar_pedido", req, lambda: engine.modify_order(
        req.pedido_id, req.conversation_id, req.operario_id, [i.model_dump() for i in req.cambios],
        req.destino, req.prioridad))


@app.post("/tools/confirmar_pedido", dependencies=[Depends(auth)])
def confirmar_pedido(req: ConfirmReq):
    return _run("confirmar_pedido", req, lambda: engine.confirm_order(
        req.pedido_id, req.conversation_id, req.operario_id, req.accion, req.aceptar_parcial))


@app.post("/tools/picking", dependencies=[Depends(auth)])
def picking(req: PickReq):
    accion = "listo" if req.accion == "siguiente" else req.accion
    return _run("picking", req, lambda: engine.picking(
        req.pedido_id, req.conversation_id, req.operario_id, accion, req.cantidad_encontrada))


# ---------------------------- observabilidad ----------------------------
@app.get("/health")
def health():
    return {"ok": True, "productos": len(engine.products), "deposito": DEPOT,
            "datos_simulados": True, "backend": "trazax-voice", "modo_voz": "navegador"}


def _same_origin(request: Request):
    origin = request.headers.get("origin")
    if origin and urlsplit(origin).netloc != request.headers.get("host"):
        raise HTTPException(403, "origen no permitido")


def _rate_limit(key: str, limit: int):
    now = time.monotonic()
    # Memoria acotada para el demo, sin un registro ilimitado de direcciones.
    if key not in RATE and len(RATE) >= 10000:
        RATE.clear()
    queue = RATE[key]
    while queue and queue[0] < now - 60:
        queue.popleft()
    if len(queue) >= limit:
        raise HTTPException(429, "Demasiadas solicitudes. Esperá un momento.")
    queue.append(now)


def _sign(session_id: str) -> str:
    return hmac.new(SESSION_SECRET.encode(), session_id.encode(), hashlib.sha256).hexdigest()


def _session(request: Request) -> str:
    _same_origin(request)
    cookie = request.cookies.get(COOKIE_NAME, "")
    session_id, _, signature = cookie.partition(".")
    if not re.fullmatch(r"[a-f0-9]{32}", session_id) or not secrets.compare_digest(signature, _sign(session_id)):
        raise HTTPException(401, "Iniciá la conversación de nuevo.")
    return session_id


@app.get("/", response_class=HTMLResponse)
def voice_page():
    return FileResponse(ROOT / "web/index.html", headers={"Cache-Control": "no-store"})


@app.get("/app.js")
def voice_script():
    return FileResponse(ROOT / "web/app.js", media_type="text/javascript", headers={"Cache-Control": "no-store"})


@app.get("/wake-word.mjs")
def wake_word_script():
    return FileResponse(ROOT / "web/wake-word.mjs", media_type="text/javascript", headers={"Cache-Control": "no-store"})


@app.get("/api/presentation")
def presentation_state():
    # Vista deliberadamente compartida para el unico operario del demo sintetico.
    return JSONResponse(presentation_snapshot(engine), headers={"Cache-Control": "no-store"})


@app.post("/api/presentation/start")
def presentation_start(request: Request):
    _session(request)
    with engine.store.lock:
        engine.store.start_presentation()
        return JSONResponse(presentation_snapshot(engine), headers={"Cache-Control": "no-store"})


@app.post("/api/session")
def voice_session(request: Request):
    _same_origin(request)
    _rate_limit("session:" + (request.client.host if request.client else "local"), 30)
    try:
        session_id = _session(request)
    except HTTPException:
        session_id = secrets.token_hex(16)
    with engine.store.lock:
        last = engine.store.conversation(session_id)
        current_order = engine.store.find_open_order("web:" + session_id, None)
    response = JSONResponse({"ok": True, "mensaje_voz": "Traza en línea. ¿Qué necesitás?",
                             "productos": len(engine.products), "datos_simulados": True,
                             "last_response": last or None,
                             "pedido_pendiente": current_order["order_id"] if current_order else None})
    response.set_cookie(COOKIE_NAME, session_id + "." + _sign(session_id),
                        httponly=True, secure=request.url.scheme == "https",
                        samesite="strict", path=ROOT_PATH or "/", max_age=8 * 3600)
    response.headers["Cache-Control"] = "no-store"
    return response


class VoiceMessage(BaseModel):
    texto: str = Field(min_length=1, max_length=500)
    request_id: str = Field(min_length=8, max_length=80, pattern=r"^[a-zA-Z0-9_-]+$")
    canal: Literal["voz", "texto", "ejemplo", "boton"] = "texto"


@app.post("/api/message")
def voice_message(req: VoiceMessage, request: Request):
    session_id = _session(request)
    _rate_limit("message:" + session_id, 40)
    try:
        result = Conversation(engine).message(session_id, req.request_id, req.texto.strip(), req.canal)
    except Exception:
        log.exception("fallo de conversacion web")
        result = envelope(False, "error_interno", "Se cortó la consulta. Probá de nuevo en un momento.", "reintentar")
    return JSONResponse(result, headers={"Cache-Control": "no-store"})


@app.get("/api/conversation")
def voice_state(request: Request):
    session_id = _session(request)
    return JSONResponse(engine.store.conversation(session_id), headers={"Cache-Control": "no-store"})


@app.get("/api/pedidos", dependencies=[Depends(auth)])
def pedidos():
    return [engine._order_view(o["order_id"]) for o in engine.store.recent_orders()]


@app.get("/panel", response_class=HTMLResponse)
def panel(key: str | None = None):
    """Tablero en vivo para proyectar en la demo: /panel?key=TU_CLAVE"""
    if API_KEY and not (key and secrets.compare_digest(key, API_KEY)):
        raise HTTPException(401, "clave inválida")
    e = html.escape
    cards = []
    for o in engine.store.recent_orders(12):
        v = engine._order_view(o["order_id"])
        rows = "".join(
            f"<tr><td>{l['orden_recorrido'] or ''}</td><td>{e(l['producto'])}</td><td>{l['cantidad']}</td>"
            f"<td>{'' if l['preparado'] is None else l['preparado']}</td><td>{l['backorder'] or ''}</td>"
            f"<td>{e(l['ubicacion_voz'])}</td></tr>" for l in v["lineas"])
        cards.append(
            f"<section class='card {e(v['estado'])}'><h2>Pedido {v['pedido_id']} "
            f"<span class='tag'>{e(v['estado'].replace('_', ' '))}</span>"
            f"<span class='tag'>{e(v['prioridad'])}</span></h2>"
            f"<p>{e(v['destino'] or 'sin destino')} · operario {e(v['operario_id'] or '—')} · "
            f"{v['unidades_preparadas']}/{v['unidades']} u · {v['peso_total_kg']} kg</p>"
            f"<table><tr><th>#</th><th>Producto</th><th>Pedido</th><th>Prep.</th><th>Falta</th>"
            f"<th>Ubicación</th></tr>{rows}</table></section>")
    events = "".join(
        f"<li><b>{e(ev['at'][11:19])}</b> {e(ev['tool'])} → "
        f"{e(json.loads(ev['response']).get('mensaje_voz', ''))}</li>"
        for ev in engine.store.recent_events(15))
    return f"""<!doctype html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="3">
<title>TrazaX Voice · Panel</title><style>
:root{{--bg:#0f1418;--card:#182129;--fg:#e8eef2;--mut:#8da2b0;--acc:#f5a524;--ok:#3ccf91;--bad:#ef5b5b}}
body{{margin:0;font:15px/1.4 system-ui,sans-serif;background:var(--bg);color:var(--fg)}}
header{{padding:16px;border-bottom:1px solid #26323c}} h1{{margin:0;font-size:20px}} h1 b{{color:var(--acc)}}
main{{display:grid;grid-template-columns:2fr 1fr;gap:16px;padding:16px}}
@media(max-width:900px){{main{{grid-template-columns:1fr}}}}
.card{{background:var(--card);border-radius:10px;padding:12px 14px;margin-bottom:12px;border-left:4px solid var(--mut)}}
.card.en_picking{{border-color:var(--acc)}} .card.completado{{border-color:var(--ok)}} .card.cancelado{{opacity:.5}}
h2{{margin:0 0 4px;font-size:16px}} .tag{{font-size:12px;background:#26323c;border-radius:99px;padding:2px 8px;margin-left:6px}}
p{{margin:0 0 8px;color:var(--mut)}} table{{width:100%;border-collapse:collapse;font-size:14px}}
td,th{{text-align:left;padding:3px 6px;border-top:1px solid #26323c}} th{{color:var(--mut);font-weight:500}}
ul{{list-style:none;padding:0;margin:0}} li{{background:var(--card);border-radius:8px;padding:8px 10px;margin-bottom:8px;font-size:14px}}
li b{{color:var(--acc)}}</style></head><body>
<header><h1><b>TrazaX</b> Voice · Smart Orders · Smart Stock · Smart Warehouse</h1></header>
<main><div>{''.join(cards) or '<p>Sin pedidos todavía. Hablale al agente.</p>'}</div>
<div><h2>Lo que dijo el sistema</h2><ul>{events}</ul></div></main></body></html>"""
