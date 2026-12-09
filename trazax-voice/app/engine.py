"""Motor de decisión TrazaX Voice: Smart Orders + Smart Stock + Smart Warehouse.

Cada método público devuelve el sobre estándar que lee ElevenLabs:
    ok, estado, mensaje_voz, siguiente_paso, pedido, pendientes, datos
`mensaje_voz` ya viene redactado para leerse en voz alta (sin códigos ni JSON).
"""
from __future__ import annotations

from typing import Any

from .adapter import Product
from .resolver import ProductResolver, parse_int
from .store import Store

PRIORITIES = {"normal": "normal", "baja": "normal", "alta": "alta", "urgente": "urgente",
              "critica": "urgente", "critico": "urgente", "parada": "urgente"}


def envelope(ok: bool, estado: str, mensaje_voz: str, siguiente_paso: str,
             pedido: dict | None = None, pendientes: list | None = None, datos: dict | None = None) -> dict:
    return {"ok": ok, "estado": estado, "mensaje_voz": mensaje_voz.strip(),
            "siguiente_paso": siguiente_paso, "pedido": pedido,
            "pendientes": pendientes or [], "datos": datos or {}}


def _qty(n: int, name: str) -> str:
    return f"{n} de {name}"


def _join(parts: list[str]) -> str:
    return parts[0] if len(parts) == 1 else ", ".join(parts[:-1]) + " y " + parts[-1]


class Engine:
    def __init__(self, products: dict[str, Product], store: Store):
        self.products = products
        self.store = store
        self.resolver = ProductResolver(products)

    # ================= Smart Stock =================
    def available(self) -> dict[str, int]:
        committed = self.store.committed_by_sku()
        adj = self.store.adjustments_by_sku()
        return {sku: max(0, p.on_hand + adj.get(sku, 0) - committed.get(sku, 0))
                for sku, p in self.products.items()}

    def stock_query(self, producto: str) -> dict:
        with self.store.lock:
            avail = self.available()
            r = self.resolver.resolve(producto, available=avail)
            if r.status == "not_found":
                return envelope(False, "no_encontrado", self._not_found_msg(producto), "pedir_aclaracion")
            if r.status == "ambiguous":
                return envelope(True, "ambiguo", self._ambiguous_msg(r, avail), "pedir_aclaracion",
                                pendientes=[self._ambiguous_item(r, None, avail)])
            p = r.product
            n = avail[p.sku]
            msg = (f"De {p.spoken_name} hay {n} disponibles, en {p.spoken_location}." if n
                   else f"De {p.spoken_name} no hay stock disponible.")
            if not n:
                alt = self._substitute(p, 1, avail)
                if alt:
                    msg += f" Como alternativa, {alt.spoken_name} tiene {avail[alt.sku]}."
            if p.requires_crane:
                msg += " Se mueve con autoelevador."
            return envelope(True, "ok", msg, "responder", datos=self._product_view(p, avail))

    # ================= Smart Orders =================
    def create_order(self, items: list[dict], destino: str | None, prioridad: str | None,
                     operario_id: str | None, conversation_id: str | None) -> dict:
        with self.store.lock:
            # Idempotencia: un solo borrador abierto por conversación (reintentos / re-dictado).
            prev = self.store.find_open_order(conversation_id, None) if conversation_id else None
            if prev and prev["status"] == "borrador":
                self.store.update_order(prev["order_id"], status="cancelado")
            oid = self.store.create_order(conversation_id, operario_id, destino, self._priority(prioridad))
            pend = self._apply_changes(oid, items, within_order=False)
            return self._draft_response(oid, pend, creado=True)

    def modify_order(self, pedido_id, conversation_id, operario_id, cambios: list[dict],
                     destino: str | None, prioridad: str | None) -> dict:
        with self.store.lock:
            order, err = self._load(pedido_id, conversation_id, operario_id)
            if err:
                return err
            if order["status"] != "borrador":
                return envelope(False, "no_modificable",
                                f"El pedido {order['order_id']} ya está {order['status'].replace('_', ' ')} "
                                "y no se puede cambiar. Si hace falta, creá uno nuevo.", "informar")
            oid = order["order_id"]
            if destino:
                self.store.update_order(oid, destination=destino)
            if prioridad:
                self.store.update_order(oid, priority=self._priority(prioridad))
            # No perder un producto ambiguo/desconocido al corregir otra linea.
            unresolved = self.store.pending(oid)
            from .resolver import normalize
            keep = []
            for pending in unresolved:
                resolved = False
                old = self.resolver.resolve(pending.get("dicho", ""))
                old_families = {p.family_id for p in old.candidates}
                if old.product:
                    old_families.add(old.product.family_id)
                for change in cambios or []:
                    heard = str(change.get("producto", ""))
                    match = self.resolver.resolve(heard)
                    if normalize(heard) == normalize(pending.get("dicho", "")):
                        resolved = True
                    if match.product and (match.product.sku == pending.get("sku") or match.product.family_id in old_families):
                        resolved = True
                if not resolved:
                    keep.append(pending)
            pend = keep + self._apply_changes(oid, cambios or [], within_order=True)
            return self._draft_response(oid, pend, creado=False)

    def confirm_order(self, pedido_id, conversation_id, operario_id, accion: str,
                      aceptar_parcial: bool) -> dict:
        with self.store.lock:
            order, err = self._load(pedido_id, conversation_id, operario_id)
            if err:
                return err
            oid, status = order["order_id"], order["status"]
            if accion == "cancelar":
                if status in ("completado", "cancelado"):
                    return envelope(False, status, f"El pedido {oid} ya está {status}.", "informar")
                self.store.update_order(oid, status="cancelado")       # libera reservas
                return envelope(True, "cancelado", f"Pedido {oid} cancelado. Stock liberado.", "cerrar",
                                pedido=self._order_view(oid))
            if status == "en_picking":
                return self._stop_response(oid, prefix=f"El pedido {oid} ya está en preparación.")
            if status != "borrador":
                return envelope(False, status, f"El pedido {oid} está {status} y no se puede confirmar.", "informar")

            lines = self.store.lines(oid)
            unresolved = self.store.pending(oid)
            if unresolved:
                return envelope(False, "requiere_aclaracion", self._pending_msg(unresolved[0], self.available()),
                                "resolver_pendiente", pedido=self._order_view(oid), pendientes=unresolved)
            if not lines:
                return envelope(False, "vacio", f"El pedido {oid} no tiene productos. ¿Qué cargamos?",
                                "pedir_aclaracion", pedido=self._order_view(oid))
            avail = self.available()                       # revalidación: el stock pudo cambiar
            shortages = [self._shortage_item(self.products[l["sku"]], l["quantity"], avail)
                         for l in lines if l["quantity"] > avail[l["sku"]]]
            if shortages and not aceptar_parcial:
                return envelope(False, "stock_insuficiente", self._shortage_msg(shortages[0], avail)
                                + self._more(shortages), "resolver_pendiente",
                                pedido=self._order_view(oid), pendientes=shortages)
            backorders = []
            for l in lines:
                short = max(0, l["quantity"] - avail[l["sku"]])
                if short:
                    self.store.update_line(oid, l["sku"], quantity=l["quantity"] - short, backorder=short)
                    backorders.append(_qty(short, self.products[l["sku"]].spoken_name))
            self._plan_route(oid)
            if not self._pick_lines(oid):
                self.store.update_order(oid, status="cancelado")
                return envelope(False, "sin_stock", "No queda nada disponible para preparar. "
                                "Dejé todo como pendiente de reposición.", "informar", pedido=self._order_view(oid))
            self.store.update_order(oid, status="en_picking", pick_index=0)
            prefix = f"Pedido {oid} confirmado y reservado."
            if backorders:
                prefix += f" Quedan pendientes de reposición: {_join(backorders)}."
            return self._stop_response(oid, prefix=prefix, estado="confirmado")

    # ================= Smart Warehouse (picking guiado) =================
    def picking(self, pedido_id, conversation_id, operario_id, accion: str,
                cantidad_encontrada: int | None) -> dict:
        with self.store.lock:
            order, err = self._load(pedido_id, conversation_id, operario_id)
            if err:
                return err
            oid = order["order_id"]
            if order["status"] != "en_picking":
                return envelope(False, order["status"],
                                f"El pedido {oid} no está en preparación; está {order['status'].replace('_', ' ')}.",
                                "informar", pedido=self._order_view(oid))
            lines, idx = self._pick_lines(oid), order["pick_index"]
            if accion == "repetir":
                return self._stop_response(oid)
            cur = lines[idx]
            p = self.products[cur["sku"]]
            prefix = "Hecho."
            if accion == "faltante":
                found = max(0, min(cantidad_encontrada or 0, cur["quantity"]))
                missing = cur["quantity"] - found
                self.store.update_line(oid, cur["sku"], picked=found, backorder=cur["backorder"] + missing)
                if missing:   # el físico tenía menos de lo que decía el sistema → ajuste de inventario
                    self.store.add_adjustment(cur["sku"], -missing, "faltante_en_ubicacion", oid)
                prefix = (f"Anotado: {found} de {cur['quantity']} de {p.spoken_name}. "
                          f"Aviso a inventario por {missing} faltantes.")
            else:
                self.store.update_line(oid, cur["sku"], picked=cur["quantity"])
            idx += 1
            if idx >= len(lines):
                self.store.update_order(oid, status="completado", pick_index=idx)
                view = self._order_view(oid)
                dest = f" para {order['destination']}" if order["destination"] else ""
                return envelope(True, "completado",
                                f"{prefix} Pedido {oid} completo, {view['unidades_preparadas']} "
                                f"{'unidad' if view['unidades_preparadas'] == 1 else 'unidades'}. "
                                f"Llevalo al muelle de despacho{dest}.", "cerrar", pedido=view)
            self.store.update_order(oid, pick_index=idx)
            return self._stop_response(oid, prefix=prefix)

    # ================= internos =================
    def _apply_changes(self, oid: int, items: list[dict], within_order: bool) -> list[dict]:
        """Resuelve cada {producto, cantidad} y lo aplica al borrador. Devuelve pendientes no resueltos."""
        avail = self.available()
        pend: list[dict] = []
        current = [self.products[l["sku"]] for l in self.store.lines(oid)]
        for it in items:
            heard, qty = str(it.get("producto", "")).strip(), it.get("cantidad")
            r = None
            if within_order and current:              # "la brida" → la brida que ya está en el pedido
                r = self.resolver.resolve(heard, within=current, available=avail)
                if r.status != "ok":
                    r = None
            r = r or self.resolver.resolve(heard, available=avail)
            if r.status == "not_found":
                pend.append({"tipo": "no_encontrado", "dicho": heard, "cantidad": qty})
                continue
            if r.status == "ambiguous":
                pend.append(self._ambiguous_item(r, qty, avail))
                continue
            if qty is None:
                pend.append({"tipo": "falta_cantidad", "dicho": heard, "sku": r.product.sku,
                             "producto": r.product.spoken_name})
                continue
            self.store.set_line(oid, r.product.sku, int(qty))
        return pend

    def _draft_response(self, oid: int, pend: list[dict], creado: bool) -> dict:
        self.store.set_pending(oid, [p for p in pend if p["tipo"] != "stock_insuficiente"])
        avail = self.available()
        lines = self.store.lines(oid)
        for l in lines:
            if l["quantity"] > avail[l["sku"]]:
                pend.append(self._shortage_item(self.products[l["sku"]], l["quantity"], avail))
        view = self._order_view(oid, avail)
        order = self.store.get_order(oid)
        head = f"Pedido {oid}"
        if order["priority"] == "urgente":
            head += ", urgente"
        if order["destination"]:
            head += f", para {order['destination']}"

        if lines:
            ok_parts = [_qty(l["quantity"], self.products[l["sku"]].spoken_name) for l in lines]
            summary = (_join(ok_parts) if len(ok_parts) <= 3
                       else f"{len(lines)} productos, {sum(l['quantity'] for l in lines)} unidades")
            msg = f"{head}: {summary}."
        else:
            msg = f"{head} sin productos todavía."

        if pend:
            msg += " " + self._pending_msg(pend[0], avail) + self._more(pend)
            return envelope(True, "requiere_aclaracion", msg, "resolver_pendiente", pedido=view, pendientes=pend,
                            datos={"plan_preparacion": self.preparation_plan(oid)})
        crane = [self.products[l["sku"]].spoken_name for l in lines if self.products[l["sku"]].requires_crane]
        if crane:
            msg += f" Ojo: {_join(crane)} va con autoelevador."
        msg += " ¿Confirmo?"
        return envelope(True, "listo_para_confirmar", msg, "pedir_confirmacion", pedido=view,
                        datos={"plan_preparacion": self.preparation_plan(oid)})

    def preparation_plan(self, oid: int) -> list[dict]:
        """Plan de picking del borrador; no reserva ni asigna un transporte."""
        def key(line):
            p = self.products[line["sku"]]
            return (0, p.aisle, p.bay if p.aisle % 2 else -p.bay, p.level or 0) if p.aisle is not None else (1, parse_int(p.bin_id) or 0, 0, 0)
        lines = sorted([line for line in self.store.lines(oid) if line["quantity"] > 0], key=key)
        return [{"parada": i, "sku": line["sku"], "producto": self.products[line["sku"]].spoken_name,
                 "cantidad": line["quantity"], "ubicacion": self.products[line["sku"]].bin_id,
                 "ubicacion_voz": self.products[line["sku"]].spoken_location,
                 "requiere_izaje": self.products[line["sku"]].requires_crane,
                 "requiere_certificado": self.products[line["sku"]].requires_certificate}
                for i, line in enumerate(lines, 1) if line["quantity"] > 0]

    def _plan_route(self, oid: int):
        """Recorrido serpentina: racks por pasillo (ida y vuelta), después zona de piso (autoelevador)."""
        def key(p: Product):
            if p.aisle is not None:
                bay = p.bay if p.aisle % 2 else -p.bay
                return (0, p.aisle, bay, p.level)
            return (1, parse_int(p.bin_id) or 0, 0, 0)
        lines = sorted(self.store.lines(oid), key=lambda l: key(self.products[l["sku"]]))
        for seq, l in enumerate(lines, 1):
            self.store.update_line(oid, l["sku"], seq=seq)

    def _pick_lines(self, oid: int):
        return [l for l in self.store.lines(oid) if l["quantity"] > 0]

    def _stop_response(self, oid: int, prefix: str = "", estado: str = "en_picking") -> dict:
        order = self.store.get_order(oid)
        lines = self._pick_lines(oid)
        i = order["pick_index"]
        l = lines[i]
        p = self.products[l["sku"]]
        msg = (f"{prefix} Parada {i + 1} de {len(lines)}: {p.spoken_location}. "
               f"Tomá {_qty(l['quantity'], p.spoken_name)}.")
        if p.requires_crane:
            msg += " Con autoelevador."
        if p.fragile:
            msg += " Es frágil."
        msg += " Decime listo cuando lo tengas."
        view = self._order_view(oid)
        return envelope(True, estado, msg, "esperar_operario", pedido=view,
                        datos={"parada": i + 1, "paradas": len(lines), "sku": p.sku,
                               "ubicacion": p.bin_id, "ubicacion_voz": p.spoken_location,
                               "cantidad": l["quantity"]})

    def _load(self, pedido_id, conversation_id, operario_id):
        oid = parse_int(pedido_id)
        order = self.store.get_order(oid) if oid else self.store.find_open_order(conversation_id, operario_id)
        if not order:
            what = f"el pedido {oid}" if oid else "un pedido abierto"
            return None, envelope(False, "pedido_no_encontrado", f"No encuentro {what}. ¿Me decís el número?",
                                  "pedir_aclaracion")
        return order, None

    def _priority(self, value: str | None) -> str:
        from .resolver import normalize
        return PRIORITIES.get(normalize(value or "normal"), "normal")

    def _substitute(self, p: Product, qty: int, avail: dict[str, int]) -> Product | None:
        alts = [a for a in self.resolver.by_family[p.family_id]
                if a.sku != p.sku and avail[a.sku] >= qty and a.requires_crane == p.requires_crane]
        return max(alts, key=lambda a: avail[a.sku], default=None)

    # --- piezas de respuesta ---
    def _product_view(self, p: Product, avail: dict[str, int]) -> dict:
        return {"sku": p.sku, "producto": p.spoken_name, "disponible": avail[p.sku], "fisico": p.on_hand,
                "ubicacion": p.bin_id, "ubicacion_voz": p.spoken_location,
                "requiere_autoelevador": p.requires_crane, "requiere_certificado": p.requires_certificate}

    def _order_view(self, oid: int, avail: dict[str, int] | None = None) -> dict:
        avail = avail or self.available()
        o = self.store.get_order(oid)
        lines = []
        for l in self.store.lines(oid):
            p = self.products[l["sku"]]
            lines.append({"sku": p.sku, "producto": p.spoken_name, "cantidad": l["quantity"],
                          "disponible": avail[p.sku], "backorder": l["backorder"], "preparado": l["picked"],
                          "orden_recorrido": l["seq"], "ubicacion": p.bin_id, "ubicacion_voz": p.spoken_location,
                          "requiere_autoelevador": p.requires_crane,
                          "requiere_certificado": p.requires_certificate,
                          "peso_kg": round(p.weight_kg * l["quantity"], 1)})
        return {"pedido_id": oid, "estado": o["status"], "destino": o["destination"],
                "prioridad": o["priority"], "operario_id": o["operator_id"], "lineas": lines,
                "unidades": sum(x["cantidad"] for x in lines),
                "unidades_preparadas": sum(x["preparado"] or 0 for x in lines),
                "peso_total_kg": round(sum(x["peso_kg"] for x in lines), 1)}

    def _ambiguous_item(self, r, qty, avail) -> dict:
        return {"tipo": "ambiguo", "dicho": r.heard, "cantidad": qty, "familia": r.family_name,
                "opciones": [{"sku": c.sku, "producto": c.spoken_name, "disponible": avail[c.sku]}
                             for c in r.candidates[:3]]}

    def _shortage_item(self, p: Product, qty: int, avail: dict[str, int]) -> dict:
        alt = self._substitute(p, qty, avail)
        return {"tipo": "stock_insuficiente", "sku": p.sku, "producto": p.spoken_name, "pedido": qty,
                "disponible": avail[p.sku], "faltante": qty - avail[p.sku],
                "sustituto": ({"sku": alt.sku, "producto": alt.spoken_name, "disponible": avail[alt.sku],
                               "ubicacion_voz": alt.spoken_location} if alt else None)}

    def _pending_msg(self, item: dict, avail) -> str:
        t = item["tipo"]
        if t == "stock_insuficiente":
            return self._shortage_msg(item, avail)
        if t == "ambiguo":
            return self._ambiguous_msg_from_item(item)
        if t == "falta_cantidad":
            return f"¿Cuántas de {item['producto']}?"
        return self._not_found_msg(item["dicho"])

    def _shortage_msg(self, s: dict, avail) -> str:
        sub = s["sustituto"]
        if s["disponible"] == 0:
            msg = f"De {s['producto']} no hay stock."
            return msg + (f" ¿Lo cambio por {sub['producto']}, que tiene {sub['disponible']}, o lo saco?"
                          if sub else " ¿Lo saco o lo dejo pendiente de reposición?")
        msg = f"De {s['producto']} pediste {s['pedido']} y hay {s['disponible']}. ¿Llevo {s['disponible']}"
        return msg + (f", o cambio por {sub['producto']}, que tiene {sub['disponible']}?" if sub else "?")

    def _ambiguous_msg(self, r, avail) -> str:
        return self._ambiguous_msg_from_item(self._ambiguous_item(r, None, avail))

    @staticmethod
    def _ambiguous_msg_from_item(item: dict) -> str:
        opts = item["opciones"]
        if item.get("familia"):
            nums = [f"la {o['producto'].rsplit(' ', 1)[-1]} con {o['disponible']}" for o in opts]
            return f"¿Qué variante de {item['familia'].lower()}? Las de más stock son {_join(nums)}."
        return f"¿Te referís a {_join([o['producto'] for o in opts])}?"

    def _not_found_msg(self, heard: str) -> str:
        return (f"No encontré {heard} en el catálogo. Decime el producto y la variante, "
                f"por ejemplo brida 4 o válvula 12.")

    @staticmethod
    def _more(pend: list) -> str:
        n = len(pend) - 1
        return "" if n <= 0 else (" Después hay un punto más." if n == 1 else f" Después hay {n} puntos más.")
