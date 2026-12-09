"""Interprete acotado de frases del demo, sin credenciales ni LLM externo.

La voz del navegador entrega texto; toda decision de stock/picking ocurre aqui.
ElevenLabs puede usar las mismas operaciones a traves de /tools.
"""
from __future__ import annotations

import json
import re

from .engine import Engine, envelope
from .resolver import normalize, parse_int, words_to_numbers


class Conversation:
    def __init__(self, engine: Engine):
        self.engine = engine

    def message(self, session_id: str, request_id: str, text: str, canal: str = "texto") -> dict:
        e, store = self.engine, self.engine.store
        with store.lock:
            previous = store.cached_request(session_id, request_id)
            if previous:
                if previous["text"] != text:
                    return envelope(False, "request_id_conflict", "Repetí el pedido con una nueva solicitud.", "reintentar")
                return json.loads(previous["response"])
            last = store.conversation(session_id)
            result = self._dispatch("web:" + session_id, text, last)
            if result.get("estado") == "confirmado":
                result["mensaje_voz"] = "Operación registrada en la pantalla principal. " + result["mensaje_voz"]
            if result.get("pedido"):
                oid = result["pedido"]["pedido_id"]
                result["datos"]["plan_preparacion"] = e.preparation_plan(oid)
            result["datos"].update(origen="vps_dataset", modo_voz="navegador", datos_simulados=True, canal=canal)
            store.save_conversation(session_id, result)
            store.cache_request(session_id, request_id, text, result)
            store.log("voz_web", (result.get("pedido") or {}).get("pedido_id"), {"texto": text, "conversation_id": session_id, "canal": canal}, result)
            return result

    def _dispatch(self, conv, text, last):
        e = self.engine
        n = words_to_numbers(normalize(text))
        n = re.sub(r"^(?:okay|okey|okei|ok|o k)\b(?:\s+[a-z]+){0,4}?\s+(?=(?:requiero|necesito|solicito|preparame|armame)\b)", "", n).strip()
        wake = re.search(r"(?:^|\s)(?:okay|okey|okei|ok|o k)\s*(?:trazax|trazacs|trazaks|trazas|trasax|trasas|transex|traseks|sax|traza(?: equis| ex| x)?)\b\s*", n)
        if wake:
            n = n[wake.end():].strip()
        if not n:
            return envelope(True, "escuchando", "Te escucho. ¿Qué productos necesitás?", "escuchar")
        order = e.store.find_open_order(conv, None)
        context = (None, conv, None)
        if re.fullmatch(r"(?:ayuda|hola|que puedo pedir|iniciar|empezar)", n):
            return envelope(True, "ayuda", "Podés decir: ¿hay brida tres? O: necesito cuatro kits de contención doce para Loma Campana.", "escuchar")
        if n in {"para", "espera", "silencio"}:
            return envelope(True, "pausa", "Dale, te espero.", "escuchar", pedido=last.get("pedido"))
        if re.search(r"\b(cancelar|cancela|cancelalo)\b", n):
            # La frase explicita cancela solo el pedido de esta sesion.
            return e.confirm_order(*context, "cancelar", False)
        if re.search(r"\b(plan|recorrido|resumen)\b", n) and order:
            plan = e.preparation_plan(order["order_id"])
            stops = "; ".join(f"{p['ubicacion_voz']}: {p['cantidad']} de {p['producto']}" for p in plan)
            return envelope(True, "plan", f"Plan de preparación: {stops or 'faltan productos por definir'}.", "escuchar", pedido=e._order_view(order["order_id"]), datos={"plan_preparacion": plan})
        if re.search(r"\b(repeti|repetir|que dijiste|donde era)\b", n):
            if order and order["status"] == "en_picking":
                return e.picking(*context, "repetir", None)
            return last or envelope(True, "ayuda", "Decime qué producto necesitás.", "escuchar")
        if order and order["status"] == "en_picking":
            if n in {"listo", "ya esta", "siguiente", "tengo", "lo tengo", "hecho"}:
                return e.picking(*context, "listo", None)
            if re.search(r"\b(solo|sola|faltan|vacio|no hay|una sola)\b", n):
                found = 0 if re.search(r"no hay|vacio", n) else (parse_int(n) if parse_int(n) is not None else 1 if "una" in n else None)
                if found is None:
                    return envelope(False, "falta_cantidad", "¿Cuántas unidades encontraste?", "pedir_aclaracion")
                return e.picking(*context, "faltante", found)
        negative_or_question = re.search(r"\b(?:no|todavia|aun|sin|antes|puedo|podria|como|cuando|espera|cambiar|cambia|\d+)\b", n)
        confirmation = n in {"si", "afirmativo", "dale", "mandale", "de acuerdo"} or bool(
            not negative_or_question and re.search(r"\b(?:confirmo|confirma|confirmar|confirmame|confirmalo)\b", n))
        if confirmation:
            if not order:
                return envelope(False, "confirmacion_pendiente", "Primero definamos los productos y cantidades del pedido.", "pedir_aclaracion", pedido=last.get("pedido"), pendientes=last.get("pendientes", []))
            return e.confirm_order(*context, "confirmar", bool(last.get("datos", {}).get("aceptar_parcial")))
        pending = (last.get("pendientes") or [None])[0]
        if pending and pending["tipo"] == "stock_insuficiente" and re.search(r"lo que hay|lo disponible|parcial|resto pendiente|resto.*reposicion", n):
            response = envelope(True, "listo_para_confirmar", "Preparo lo disponible y dejo el faltante pendiente de reposición. ¿Confirmo el pedido parcial?", "pedir_confirmacion", pedido=last.get("pedido"), datos={"aceptar_parcial": True})
            return response
        if pending and re.search(r"\b(la|variante|por|cambia|cambiala)\b", n):
            variant = parse_int(n)
            if variant is not None:
                if pending["tipo"] == "ambiguo":
                    name = pending.get("familia") or pending["opciones"][0]["producto"].rsplit(" ", 1)[0]
                    if not order:
                        return e.stock_query(f"{name} {variant}")
                    return e.modify_order(*context, [{"producto": f"{name} {variant}", "cantidad": pending.get("cantidad")}], None, None)
                if pending["tipo"] == "stock_insuficiente":
                    original = e.products[pending["sku"]]
                    changes = [{"producto": original.sku, "cantidad": 0}, {"producto": f"{original.base_name} {variant}", "cantidad": pending["pedido"]}]
                    return e.modify_order(*context, changes, None, None)
        if order and re.search(r"\b(no|eran|cambia|cambiar|corregi|corregir|saca|quita)\b", n):
            numbers = re.findall(r"\b\d+\b", n)
            qty = 0 if re.search(r"\b(saca|quita)\b", n) else int(numbers[-1]) if numbers else None
            products = [e.products[line["sku"]] for line in e.store.lines(order["order_id"])]
            match = e.resolver.resolve(n, within=products)
            if match.product is None and len(products) == 1:
                product = products[0]
            else:
                product = match.product
            if product and qty is not None:
                return e.modify_order(*context, [{"producto": product.sku, "cantidad": qty}], None, None)
            return envelope(False, "correccion_ambigua", "Decime qué producto y qué cantidad querés cambiar.", "pedir_aclaracion", pedido=e._order_view(order["order_id"]))
        if re.search(r"^(hay|tenemos|cuanto|cuanta|cuantos|cuantas|donde|stock|consulta|consultar|decime si)", n):
            return e.stock_query(n)
        cleaned = re.sub(r"^(?:necesito|requiero|quiero|armame|preparame|prepara|solicito|pedi|pedido de|crear pedido|crea un pedido de)\s+", "", n)
        priority = "urgente" if re.search(r"\b(urgente|critico|critica|parada)\b", cleaned) else "alta" if "prioridad alta" in cleaned else "normal"
        cleaned = re.sub(r"\b(?:prioridad (?:alta|normal)|urgente|critico|critica)\b", "", cleaned).strip()
        destination = None
        split = re.split(r"\bpara\s+(?:el\s+|la\s+)?", cleaned, maxsplit=1)
        if len(split) == 2:
            cleaned, destination = split[0].strip(), split[1].strip()[:80]
        chunks = [part.strip() for part in re.split(r"[,;]|\by\s+(?=(?:\d+|un|una)\b)", cleaned) if part.strip()]
        items = []
        for chunk in chunks:
            match = re.match(r"^(\d+|un|una)\s+(?:de\s+)?(.+)$", chunk)
            if match:
                items.append({"producto": match[2], "cantidad": int(match[1]) if match[1].isdigit() else 1})
            else:
                items.append({"producto": chunk, "cantidad": None})
        if len(items) <= 10 and any(i["cantidad"] is not None for i in items):
            return e.create_order(items, destination, priority, "DEMO-WEB", conv)
        if pending and pending["tipo"] == "falta_cantidad" and re.fullmatch(r"\d+", n):
            return e.modify_order(*context, [{"producto": pending["sku"], "cantidad": int(n)}], None, None)
        if order:
            view = e._order_view(order["order_id"])
            issues = e.store.pending(order["order_id"])
            ready = order["status"] == "borrador" and not issues and all(line["cantidad"] <= line["disponible"] for line in view["lineas"])
            message = (f"El pedido {order['order_id']} sigue pendiente. Para reservarlo decí: sí, confirmo el pedido."
                       if ready else "No entendí. Conservé tu pedido. Podés repetir, corregir o cancelar.")
            return envelope(False, "no_entendido", message, "pedir_confirmacion" if ready else "pedir_aclaracion", pedido=view, pendientes=issues)
        return envelope(False, "no_entendido", "Decime el producto, su variante y la cantidad. Por ejemplo: cuatro kits de contención doce.", "pedir_aclaracion")
