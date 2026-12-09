"""Vista compartida, de solo lectura, para proyectar el escenario sintetico."""
import json


def snapshot(engine):
    store = engine.store
    with store.lock:
        run = store.presentation_run()
        available = engine.available()
        rows = store.conn.execute("SELECT * FROM voice_orders WHERE order_id>? ORDER BY order_id DESC LIMIT 20", (run["order_floor"],)).fetchall()
        events = store.conn.execute("SELECT * FROM events WHERE id>? ORDER BY id DESC LIMIT 30", (run["event_floor"],)).fetchall()
        parsed = []
        latest_by_order = {}
        for event in events:
            response = json.loads(event["response"] or "{}")
            request = json.loads(event["request"] or "{}")
            if event["order_id"] and event["order_id"] not in latest_by_order:
                latest_by_order[event["order_id"]] = response
            parsed.append({"id": event["id"], "at": event["at"], "pedido_id": event["order_id"],
                           "estado": response.get("estado"), "texto": request.get("texto", ""),
                           "mensaje_voz": response.get("mensaje_voz", ""), "canal": request.get("canal", "demo"),
                           "consulta_stock": response.get("datos") if response.get("estado") == "ok" else None})
        orders = []
        for row in rows:
            view = engine._order_view(row["order_id"], available)
            latest = latest_by_order.get(row["order_id"], {})
            issues = store.pending(row["order_id"])
            if row["status"] == "borrador":
                shortage = any(line["cantidad"] > line["disponible"] for line in view["lineas"])
                display = "requiere_aclaracion" if issues or shortage else "esperando_confirmacion"
            else:
                display = {"en_picking": "confirmado", "completado": "completado", "cancelado": "cancelado"}[row["status"]]
            confirmation = store.conn.execute("SELECT request FROM events WHERE order_id=? AND json_extract(response,'$.estado')='confirmado' ORDER BY id DESC LIMIT 1", (row["order_id"],)).fetchone()
            orders.append({**view, "estado_presentacion": display, "actualizado": row["updated_at"],
                           "confirmado_por_voz": bool(confirmation and json.loads(confirmation[0]).get("canal") == "voz"),
                           "plan_preparacion": engine.preparation_plan(row["order_id"]),
                           "mensaje_voz": latest.get("mensaje_voz", ""), "pendientes": issues or latest.get("pendientes", [])})
        stats = {"pedidos": len(orders), "por_confirmar": 0, "confirmados": 0, "con_faltantes": 0, "unidades": 0}
        for order in orders:
            stats["unidades"] += order["unidades"]
            stats["por_confirmar"] += order["estado_presentacion"] == "esperando_confirmacion"
            stats["confirmados"] += order["estado_presentacion"] in ["confirmado", "completado"]
            stats["con_faltantes"] += order["estado_presentacion"] == "requiere_aclaracion"
        return {"ok": True, "run_id": run["run_id"], "revision": parsed[0]["id"] if parsed else run["event_floor"],
                "datos_simulados": True, "productos": len(engine.products), "pedidos": orders, "eventos": parsed,
                "ultima_interaccion": parsed[0] if parsed else None, "stats": stats,
                "guion": {"pedido": "OK TrazaX, requiero cuatro kits de contención doce y dos eslingas tres para Loma Campana, urgente.",
                          "confirmacion": "Sí, confirmo el pedido.", "plan": "OK TrazaX, decime el plan.",
                          "faltante": "OK TrazaX, requiero veinte bridas tres."}}
