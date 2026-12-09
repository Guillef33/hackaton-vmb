"""Persistencia operativa (pedidos de voz, reservas, picking, ajustes).

Vive en una SQLite propia (`ops.sqlite`) separada del dataset, que se abre en solo lectura.
Para producción: mismo esquema en Postgres.
"""
from __future__ import annotations

import json
import sqlite3
import threading
from datetime import datetime, timezone
from pathlib import Path

SCHEMA = """
CREATE TABLE IF NOT EXISTS voice_orders (
    order_id        INTEGER PRIMARY KEY AUTOINCREMENT,
    conversation_id TEXT,
    operator_id     TEXT,
    destination     TEXT,
    priority        TEXT NOT NULL DEFAULT 'normal',
    status          TEXT NOT NULL,      -- borrador|en_picking|completado|cancelado
    pick_index      INTEGER NOT NULL DEFAULT 0,
    created_at      TEXT NOT NULL,
    updated_at      TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS voice_order_lines (
    order_id  INTEGER NOT NULL REFERENCES voice_orders,
    sku       TEXT NOT NULL,
    quantity  INTEGER NOT NULL,          -- cantidad a preparar (reservada al confirmar)
    backorder INTEGER NOT NULL DEFAULT 0,-- pedido y no disponible (queda pendiente)
    picked    INTEGER,                   -- NULL = no preparado aún
    seq       INTEGER,                   -- orden en el recorrido de picking
    PRIMARY KEY (order_id, sku)
);
CREATE TABLE IF NOT EXISTS stock_adjustments (
    id INTEGER PRIMARY KEY AUTOINCREMENT, sku TEXT NOT NULL, delta INTEGER NOT NULL,
    reason TEXT NOT NULL, order_id INTEGER, at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, order_id INTEGER,
    tool TEXT NOT NULL, request TEXT, response TEXT
);
CREATE TABLE IF NOT EXISTS pending_order_items (
    order_id INTEGER PRIMARY KEY REFERENCES voice_orders,
    payload TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS web_conversations (
    session_id TEXT PRIMARY KEY,
    last_response TEXT,
    updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS web_requests (
    session_id TEXT NOT NULL, request_id TEXT NOT NULL, text TEXT NOT NULL,
    response TEXT NOT NULL, created_at TEXT NOT NULL,
    PRIMARY KEY(session_id, request_id)
);
CREATE TABLE IF NOT EXISTS presentation_run (
    singleton INTEGER PRIMARY KEY CHECK(singleton=1),
    run_id TEXT NOT NULL, order_floor INTEGER NOT NULL,
    event_floor INTEGER NOT NULL, started_at TEXT NOT NULL
);
"""
SQLITE_INIT_SEQ = ("INSERT INTO sqlite_sequence(name, seq) SELECT 'voice_orders', 100"
                   " WHERE NOT EXISTS (SELECT 1 FROM sqlite_sequence WHERE name='voice_orders')")

ACTIVE = ("en_picking", "completado")    # estados que comprometen stock


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


class Store:
    def __init__(self, path: str | Path):
        self.conn = sqlite3.connect(str(path), check_same_thread=False, isolation_level=None)
        self.conn.row_factory = sqlite3.Row
        self.conn.execute("PRAGMA foreign_keys=ON")
        self.conn.execute("PRAGMA journal_mode=WAL")
        self.lock = threading.RLock()        # una transacción a la vez (suficiente para demo)
        self.conn.executescript(SCHEMA)
        self.conn.execute(SQLITE_INIT_SEQ)   # pedidos empiezan en 101: fáciles de decir
        import uuid
        self.conn.execute("INSERT OR IGNORE INTO presentation_run VALUES (1,?,?,?,?)",
                          (uuid.uuid4().hex, self.conn.execute("SELECT COALESCE(MAX(order_id),0) FROM voice_orders").fetchone()[0],
                           self.conn.execute("SELECT COALESCE(MAX(id),0) FROM events").fetchone()[0], now()))

    # --- stock -----------------------------------------------------------
    def committed_by_sku(self) -> dict[str, int]:
        """Unidades comprometidas: reservadas (no preparadas) o ya retiradas."""
        rows = self.conn.execute(f"""
            SELECT l.sku, SUM(COALESCE(l.picked, l.quantity)) FROM voice_order_lines l
            JOIN voice_orders o USING(order_id)
            WHERE o.status IN ({','.join('?' * len(ACTIVE))}) GROUP BY l.sku""", ACTIVE)
        return {sku: int(q) for sku, q in rows}

    def adjustments_by_sku(self) -> dict[str, int]:
        rows = self.conn.execute("SELECT sku, SUM(delta) FROM stock_adjustments GROUP BY sku")
        return {sku: int(q) for sku, q in rows}

    def add_adjustment(self, sku: str, delta: int, reason: str, order_id: int | None):
        self.conn.execute("INSERT INTO stock_adjustments(sku,delta,reason,order_id,at) VALUES (?,?,?,?,?)",
                          (sku, delta, reason, order_id, now()))

    # --- pedidos ---------------------------------------------------------
    def create_order(self, conversation_id, operator_id, destination, priority) -> int:
        ts = now()
        cur = self.conn.execute(
            "INSERT INTO voice_orders(conversation_id,operator_id,destination,priority,status,created_at,updated_at)"
            " VALUES (?,?,?,?, 'borrador', ?, ?)", (conversation_id, operator_id, destination, priority, ts, ts))
        return int(cur.lastrowid)

    def get_order(self, order_id: int) -> sqlite3.Row | None:
        return self.conn.execute("SELECT * FROM voice_orders WHERE order_id=?", (order_id,)).fetchone()

    def find_open_order(self, conversation_id: str | None, operator_id: str | None) -> sqlite3.Row | None:
        for col, val in (("conversation_id", conversation_id), ("operator_id", operator_id)):
            if val:
                row = self.conn.execute(
                    f"SELECT * FROM voice_orders WHERE {col}=? AND status IN ('borrador','en_picking')"
                    " ORDER BY order_id DESC LIMIT 1", (val,)).fetchone()
                if row:
                    return row
        return None

    def update_order(self, order_id: int, **fields):
        fields["updated_at"] = now()
        cols = ", ".join(f"{k}=?" for k in fields)
        self.conn.execute(f"UPDATE voice_orders SET {cols} WHERE order_id=?", (*fields.values(), order_id))

    def lines(self, order_id: int) -> list[sqlite3.Row]:
        return self.conn.execute(
            "SELECT * FROM voice_order_lines WHERE order_id=? ORDER BY COALESCE(seq, 999), rowid",
            (order_id,)).fetchall()

    def set_line(self, order_id: int, sku: str, quantity: int):
        if quantity <= 0:
            self.conn.execute("DELETE FROM voice_order_lines WHERE order_id=? AND sku=?", (order_id, sku))
        else:
            self.conn.execute(
                "INSERT INTO voice_order_lines(order_id,sku,quantity) VALUES (?,?,?)"
                " ON CONFLICT(order_id,sku) DO UPDATE SET quantity=excluded.quantity, backorder=0",
                (order_id, sku, quantity))

    def update_line(self, order_id: int, sku: str, **fields):
        cols = ", ".join(f"{k}=?" for k in fields)
        self.conn.execute(f"UPDATE voice_order_lines SET {cols} WHERE order_id=? AND sku=?",
                          (*fields.values(), order_id, sku))

    def recent_orders(self, limit: int = 30) -> list[sqlite3.Row]:
        return self.conn.execute("SELECT * FROM voice_orders ORDER BY order_id DESC LIMIT ?", (limit,)).fetchall()

    # --- auditoría -------------------------------------------------------
    def log(self, tool: str, order_id: int | None, request: dict, response: dict):
        self.conn.execute("INSERT INTO events(at,order_id,tool,request,response) VALUES (?,?,?,?,?)",
                          (now(), order_id, tool, json.dumps(request, ensure_ascii=False),
                           json.dumps(response, ensure_ascii=False)))

    def recent_events(self, limit: int = 40) -> list[sqlite3.Row]:
        return self.conn.execute("SELECT * FROM events ORDER BY id DESC LIMIT ?", (limit,)).fetchall()

    def pending(self, order_id: int) -> list[dict]:
        row = self.conn.execute("SELECT payload FROM pending_order_items WHERE order_id=?", (order_id,)).fetchone()
        return json.loads(row[0]) if row else []

    def set_pending(self, order_id: int, items: list[dict]):
        self.conn.execute("INSERT INTO pending_order_items VALUES (?,?) ON CONFLICT(order_id) DO UPDATE SET payload=excluded.payload",
                          (order_id, json.dumps(items, ensure_ascii=False)))

    def conversation(self, session_id: str) -> dict:
        row = self.conn.execute("SELECT last_response FROM web_conversations WHERE session_id=?", (session_id,)).fetchone()
        return json.loads(row[0]) if row and row[0] else {}

    def save_conversation(self, session_id: str, response: dict):
        self.conn.execute("INSERT INTO web_conversations VALUES (?,?,?) ON CONFLICT(session_id) DO UPDATE SET last_response=excluded.last_response,updated_at=excluded.updated_at",
                          (session_id, json.dumps(response, ensure_ascii=False), now()))

    def cached_request(self, session_id: str, request_id: str):
        return self.conn.execute("SELECT text,response FROM web_requests WHERE session_id=? AND request_id=?", (session_id, request_id)).fetchone()

    def cache_request(self, session_id: str, request_id: str, text: str, response: dict):
        self.conn.execute("INSERT INTO web_requests VALUES (?,?,?,?,?)",
                          (session_id, request_id, text, json.dumps(response, ensure_ascii=False), now()))

    def presentation_run(self):
        return self.conn.execute("SELECT * FROM presentation_run WHERE singleton=1").fetchone()

    def start_presentation(self):
        """Nueva pantalla de ensayo: conserva historial y cancela borradores abiertos."""
        import uuid
        self.conn.execute("UPDATE voice_orders SET status='cancelado',updated_at=? WHERE status IN ('borrador','en_picking') AND conversation_id LIKE 'web:%'", (now(),))
        self.conn.execute("UPDATE presentation_run SET run_id=?,order_floor=?,event_floor=?,started_at=? WHERE singleton=1",
                          (uuid.uuid4().hex, self.conn.execute("SELECT COALESCE(MAX(order_id),0) FROM voice_orders").fetchone()[0],
                           self.conn.execute("SELECT COALESCE(MAX(id),0) FROM events").fetchone()[0], now()))
