import uuid

import pytest
from fastapi.testclient import TestClient


@pytest.fixture()
def client(tmp_path, monkeypatch):
    import app.main as main
    monkeypatch.setattr(main, "OPS_DB", str(tmp_path / "ops.sqlite"))
    monkeypatch.setattr(main, "API_KEY", "private-key")
    main.RATE.clear()
    with TestClient(main.app) as c:
        c.post("/api/session")
        yield c


def voice(client, text):
    response = client.post("/api/message", json={"texto": text, "request_id": uuid.uuid4().hex, "canal": "voz"})
    assert response.status_code == 200
    return response.json()


def test_one_spoken_request_appears_on_the_shared_screen_and_confirms(client):
    first = voice(client, "OK TrazaX, requiero cuatro kits de contención doce y dos eslingas tres para Loma Campana, urgente.")
    assert first["estado"] == "listo_para_confirmar"
    oid = first["pedido"]["pedido_id"]
    shared = client.get("/api/presentation").json()
    assert shared["pedidos"][0]["pedido_id"] == oid
    assert shared["stats"]["por_confirmar"] == 1
    assert shared["ultima_interaccion"]["canal"] == "voz"
    assert len(shared["pedidos"][0]["plan_preparacion"]) == 2
    assert "pasillo 5" in shared["pedidos"][0]["lineas"][0]["ubicacion_voz"]
    confirmed = voice(client, "Sí, confirmo el pedido.")
    assert confirmed["estado"] == "confirmado"
    shared = client.get("/api/presentation").json()
    assert shared["pedidos"][0]["confirmado_por_voz"] is True
    assert shared["stats"]["confirmados"] == 1
    assert shared["pedidos"][0]["estado_presentacion"] == "confirmado"
    # La PC no comparte la cookie del telefono: igualmente ve el mismo escenario.
    client.cookies.clear()
    projected = client.get("/api/presentation").json()
    assert projected["pedidos"][0]["pedido_id"] == oid
    assert "conversation_id" not in str(projected)
    assert "private-key" not in str(projected)


def test_shortage_is_visible_and_not_presented_as_confirmed(client):
    voice(client, "OK TrazaX, requiero veinte bridas tres")
    state = client.get("/api/presentation").json()
    assert state["pedidos"][0]["estado_presentacion"] == "requiere_aclaracion"
    assert state["stats"]["con_faltantes"] == 1
    assert state["stats"]["confirmados"] == 0


def test_new_rehearsal_preserves_history_and_releases_open_reservations(client):
    voice(client, "OK TrazaX, requiero tres herramientas veinte")
    voice(client, "Sí confirmo el pedido")
    import app.main as main
    assert main.engine.available()["DEMO-IND-HE-020"] == 0
    old_run = client.get("/api/presentation").json()["run_id"]
    result = client.post("/api/presentation/start").json()
    assert result["run_id"] != old_run
    assert result["pedidos"] == []
    assert len(main.engine.store.recent_orders()) == 1
    assert main.engine.available()["DEMO-IND-HE-020"] == 3
    assert main.engine.store.recent_orders()[0]["status"] == "cancelado"


@pytest.mark.parametrize("prefix", ["OK TrazaX", "okay traza equis", "ok traza x", "oktrazax", "Okay Sax", "OK trazaks", "Okay trae esas", "Okay traza equino", "okay transex", "Okay gracias okay trasas"])
def test_wake_word_variants_are_not_mistaken_for_a_product(client, prefix):
    assert voice(client, f"{prefix}, requiero dos kits de contención doce")["estado"] == "listo_para_confirmar"


def test_reset_rejects_cross_origin_or_missing_session(client):
    assert client.post("/api/presentation/start", headers={"Origin": "https://another.example"}).status_code == 403
    client.cookies.clear()
    assert client.post("/api/presentation/start").status_code == 401


@pytest.mark.parametrize("text", ["firma pedido confirma pedido", "sí confirmo el pedido", "OK Traza equis confirmalo", "que confirmo pedido"])
def test_spoken_confirmation_tolerates_repetition_and_filler(client, text):
    voice(client, "necesito cuatro kits de contención doce")
    assert voice(client, text)["estado"] == "confirmado"
    assert client.get("/api/presentation").json()["pedidos"][0]["confirmado_por_voz"] is True


@pytest.mark.parametrize("text", ["no confirmo el pedido", "todavía no confirma", "puedo confirmar el pedido", "antes de confirmar quiero cambiar la cantidad", "confirmo pero seis kits"])
def test_negation_or_question_does_not_reserve_stock(client, text):
    voice(client, "necesito cuatro kits de contención doce")
    assert voice(client, text)["estado"] != "confirmado"
    assert client.get("/api/presentation").json()["stats"]["confirmados"] == 0


def test_unrecognized_confirmation_keeps_the_pending_order_and_repeats_the_instruction(client):
    first = voice(client, "necesito cuatro kits de contención doce")
    unclear = voice(client, "ruido incomprensible")
    assert unclear["pedido"]["pedido_id"] == first["pedido"]["pedido_id"]
    assert unclear["siguiente_paso"] == "pedir_confirmacion"
    assert "sigue pendiente" in unclear["mensaje_voz"]
    assert voice(client, "sí confirmo")["estado"] == "confirmado"


def test_reloading_the_phone_resumes_only_its_open_order(client):
    first = voice(client, "necesito cuatro kits de contención doce")
    assert client.post("/api/session").json()["pedido_pendiente"] == first["pedido"]["pedido_id"]
    client.cookies.clear()
    assert client.post("/api/session").json()["pedido_pendiente"] is None
