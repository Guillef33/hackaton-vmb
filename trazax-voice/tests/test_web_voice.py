import os
import uuid

import pytest
from fastapi.testclient import TestClient


@pytest.fixture()
def client(tmp_path, monkeypatch):
    import app.main as main
    monkeypatch.setattr(main, "OPS_DB", str(tmp_path / "ops.sqlite"))
    monkeypatch.setattr(main, "API_KEY", "private-webhook-key")
    main.RATE.clear()
    with TestClient(main.app) as c:
        yield c


def session(client):
    response = client.post("/api/session")
    assert response.status_code == 200
    assert response.json()["productos"] == 220


def say(client, text, request_id=None):
    response = client.post("/api/message", json={"texto": text, "request_id": request_id or uuid.uuid4().hex})
    assert response.status_code == 200, response.text
    return response.json()


def test_public_page_never_contains_webhook_key(client):
    page = client.get("/")
    assert page.status_code == 200
    assert "private-webhook-key" not in page.text
    assert client.post("/tools/consultar_stock", json={"producto": "brida 3"}).status_code == 401
    assert client.post("/api/message", json={"texto": "hay brida 3", "request_id": "no-session-123"}).status_code == 401


def test_cross_origin_messages_are_rejected(client):
    session(client)
    assert client.post("/api/message", headers={"Origin": "https://another.example"},
        json={"texto": "hay brida 3", "request_id": "cross-origin-123"}).status_code == 403


def test_spoken_stock_order_confirmation_and_plan(client):
    session(client)
    result = say(client, "¿Cuántas bridas tres hay?")
    assert result["datos"]["disponible"] == 16
    result = say(client, "Necesito cuatro kits de contención doce y dos eslingas tres para Loma Campana urgente")
    assert result["estado"] == "listo_para_confirmar"
    assert result["pedido"]["unidades"] == 6
    assert result["pedido"]["prioridad"] == "urgente"
    assert len(result["datos"]["plan_preparacion"]) == 2
    assert result["datos"]["plan_preparacion"][0]["ubicacion"].startswith("A05")
    confirmed = say(client, "sí confirmo")
    assert confirmed["estado"] == "confirmado"
    assert say(client, "listo")["estado"] == "en_picking"
    assert say(client, "listo")["estado"] == "completado"


def test_ambiguous_product_blocks_confirmation(client):
    session(client)
    result = say(client, "Necesito cinco bridas")
    assert result["estado"] == "requiere_aclaracion"
    assert say(client, "confirmo")["ok"] is False
    result = say(client, "la trece")
    assert result["estado"] == "listo_para_confirmar"
    assert result["pedido"]["lineas"][0]["sku"] == "DEMO-IND-BR-013"


def test_shortage_requires_partial_confirmation(client):
    session(client)
    assert say(client, "necesito veinte bridas tres")["estado"] == "requiere_aclaracion"
    result = say(client, "lo disponible y el resto pendiente")
    assert result["siguiente_paso"] == "pedir_confirmacion"
    result = say(client, "confirmo")
    assert result["estado"] == "confirmado"
    assert result["pedido"]["lineas"][0]["cantidad"] == 16
    assert result["pedido"]["lineas"][0]["backorder"] == 4


def test_stock_variant_clarification_without_creating_an_order(client):
    session(client)
    assert say(client, "¿Hay bridas?")["estado"] == "ambiguo"
    result = say(client, "la tres")
    assert result["datos"]["sku"] == "DEMO-IND-BR-003"
    assert result["pedido"] is None


def test_can_confirm_after_asking_to_hear_the_plan(client):
    session(client)
    say(client, "necesito cuatro kits de contención doce")
    assert say(client, "decime el plan")["estado"] == "plan"
    assert say(client, "confirmo")["estado"] == "confirmado"


def test_retry_does_not_duplicate_order(client):
    session(client)
    first = say(client, "necesito cuatro kits de contención doce", "same-request-123")
    retry = say(client, "necesito cuatro kits de contención doce", "same-request-123")
    assert retry == first
    import app.main as main
    assert len(main.engine.store.recent_orders()) == 1
    assert say(client, "necesito tres bridas ocho", "same-request-123")["estado"] == "request_id_conflict"


def test_correction_and_session_isolation(client):
    session(client)
    say(client, "necesito diez bridas ocho")
    assert say(client, "no de la brida eran quince")["pedido"]["lineas"][0]["cantidad"] == 15
    cookie = client.cookies.get("trazax_voice_session")
    client.cookies.clear()
    session(client)
    assert say(client, "confirmo")["ok"] is False
    client.cookies.set("trazax_voice_session", cookie)
    assert say(client, "confirmo")["estado"] == "confirmado"


def test_unresolved_line_survives_an_unrelated_correction(client):
    body = {"conversation_id": "unsafe", "items": [{"producto": "brida 8", "cantidad": 2}, {"producto": "tornillo mariposa", "cantidad": 1}]}
    headers = {"X-TrazaX-Key": "private-webhook-key"}
    assert client.post("/tools/crear_pedido", json=body, headers=headers).json()["estado"] == "requiere_aclaracion"
    client.post("/tools/modificar_pedido", json={"conversation_id": "unsafe", "cambios": [{"producto": "brida 8", "cantidad": 3}]}, headers=headers)
    result = client.post("/tools/confirmar_pedido", json={"conversation_id": "unsafe"}, headers=headers).json()
    assert result["estado"] == "requiere_aclaracion"
    assert result["pendientes"][0]["tipo"] == "no_encontrado"


def test_spoken_invalid_quantity_returns_speakable_error(client):
    result = client.post("/tools/crear_pedido", json={"items": [{"producto": "brida 3", "cantidad": "muchas"}]}, headers={"X-TrazaX-Key": "private-webhook-key"})
    assert result.status_code == 200
    assert result.json()["estado"] == "datos_invalidos"
