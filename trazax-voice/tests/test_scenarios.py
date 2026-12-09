"""Escenarios de almacén end-to-end (mismo JSON que manda ElevenLabs).

    TRAZAX_DB_PATH=data/dispatch.sqlite .venv/bin/pytest -q
"""
import os
import tempfile

import pytest
from fastapi.testclient import TestClient


@pytest.fixture()
def client(monkeypatch):
    import app.main as main
    monkeypatch.setattr(main, "OPS_DB", os.path.join(tempfile.mkdtemp(), "ops.sqlite"))
    monkeypatch.setattr(main, "API_KEY", "test")
    with TestClient(main.app, headers={"X-TrazaX-Key": "test"}) as c:
        yield c


def post(c, tool, body):
    r = c.post(f"/tools/{tool}", json=body)
    assert r.status_code == 200, r.text
    data = r.json()
    print(f"\n[{tool}] {data['estado']}: {data['mensaje_voz']}")
    return data


def test_auth(client):
    assert client.post("/tools/consultar_stock", json={"producto": "brida 3"},
                       headers={"X-TrazaX-Key": "mala"}).status_code == 401


def test_1_pedido_valido_y_picking(client):
    ctx = {"conversation_id": "conv-1", "operario_id": "OP-07"}
    r = post(client, "crear_pedido", {**ctx, "destino": "Pozo Loma Campana", "prioridad": "urgente",
                                      "items": [{"producto": "kit de contención 12", "cantidad": 4},
                                                {"producto": "eslinga 3", "cantidad": 2}]})
    assert r["estado"] == "listo_para_confirmar" and r["pedido"]["pedido_id"] == 101
    r = post(client, "confirmar_pedido", {**ctx})            # sin pedido_id: usa el de la conversación
    assert r["estado"] == "confirmado" and r["datos"]["paradas"] == 2
    assert "pasillo 5" in r["mensaje_voz"]                    # serpentina: pasillo 5 antes que el 7
    r = post(client, "picking", {**ctx, "accion": "repetir"})
    assert r["datos"]["parada"] == 1
    post(client, "picking", {**ctx, "accion": "listo"})
    r = post(client, "picking", {**ctx, "accion": "siguiente"})
    assert r["estado"] == "completado" and r["pedido"]["unidades_preparadas"] == 6


def test_2_falta_de_stock(client):
    ctx = {"conversation_id": "conv-2"}
    r = post(client, "crear_pedido", {**ctx, "items": [{"producto": "brida 3", "cantidad": 20}]})
    p = r["pendientes"][0]
    assert r["estado"] == "requiere_aclaracion" and p["tipo"] == "stock_insuficiente"
    assert p["disponible"] == 16 and p["sustituto"] is not None
    # confirmar sin decidir → el servidor lo frena
    assert post(client, "confirmar_pedido", ctx)["estado"] == "stock_insuficiente"
    # el operario acepta parcial: 16 ahora, 4 a reposición
    r = post(client, "confirmar_pedido", {**ctx, "aceptar_parcial": True})
    assert r["estado"] == "confirmado" and r["pedido"]["lineas"][0]["backorder"] == 4
    # ese stock quedó reservado: otro pedido ya no lo ve
    r = post(client, "consultar_stock", {"producto": "brida variante 3"})
    assert r["datos"]["disponible"] == 0 and "alternativa" in r["mensaje_voz"]


def test_3_nombre_aproximado_y_ambiguo(client):
    ctx = {"conversation_id": "conv-3"}
    # transcripción con error + número en palabras
    r = post(client, "consultar_stock", {"producto": "balbula de tapon doce"})
    assert r["datos"]["sku"] == "DEMO-IND-AP-012"
    assert post(client, "consultar_stock", {"producto": "a p 7"})["datos"]["sku"] == "DEMO-IND-AP-007"
    assert post(client, "consultar_stock", {"producto": "aceite 4"})["datos"]["sku"] == "DEMO-IND-LU-004"
    # sin variante → pregunta con las 3 de más stock
    r = post(client, "crear_pedido", {**ctx, "items": [{"producto": "bridas", "cantidad": 5}]})
    assert r["pendientes"][0]["tipo"] == "ambiguo" and len(r["pendientes"][0]["opciones"]) == 3
    r = post(client, "modificar_pedido", {**ctx, "cambios": [{"producto": "brida 13", "cantidad": 5}]})
    assert r["estado"] == "listo_para_confirmar"
    r = post(client, "crear_pedido", {**ctx, "items": [{"producto": "tornillo mariposa", "cantidad": 1}]})
    assert r["pendientes"][0]["tipo"] == "no_encontrado"


def test_4_correccion_de_cantidad_y_sustitucion(client):
    ctx = {"conversation_id": "conv-4"}
    post(client, "crear_pedido", {**ctx, "items": [{"producto": "brida 8", "cantidad": 10},
                                                   {"producto": "lubricante 11", "cantidad": 3}]})
    # "no, de la brida eran quince" → resuelve "la brida" contra el pedido abierto
    r = post(client, "modificar_pedido", {**ctx, "cambios": [{"producto": "la brida", "cantidad": "quince"}]})
    assert {l["sku"]: l["cantidad"] for l in r["pedido"]["lineas"]}["DEMO-IND-BR-008"] == 15
    assert r["pendientes"][0]["sku"] == "DEMO-IND-LU-011"     # lubricante 11 sin stock
    sub = r["pendientes"][0]["sustituto"]["producto"]
    r = post(client, "modificar_pedido", {**ctx, "cambios": [{"producto": "lubricante 11", "cantidad": 0},
                                                            {"producto": sub, "cantidad": 3}]})
    assert r["estado"] == "listo_para_confirmar" and len(r["pedido"]["lineas"]) == 2


def test_5_faltante_fisico_en_picking(client):
    ctx = {"conversation_id": "conv-5"}
    post(client, "crear_pedido", {**ctx, "items": [{"producto": "herramienta 20", "cantidad": 3}]})
    post(client, "confirmar_pedido", ctx)
    r = post(client, "picking", {**ctx, "accion": "faltante", "cantidad_encontrada": 1})
    assert r["estado"] == "completado" and r["pedido"]["lineas"][0]["backorder"] == 2
    r = post(client, "consultar_stock", {"producto": "herramienta industrial 20"})
    assert r["datos"]["disponible"] == 0                     # 3 físicos - 2 ajuste - 1 retirado


def test_cancelar_libera_stock_y_validacion(client):
    ctx = {"conversation_id": "conv-6"}
    post(client, "crear_pedido", {**ctx, "items": [{"producto": "herramienta 20", "cantidad": 3}]})
    post(client, "confirmar_pedido", ctx)
    assert post(client, "consultar_stock", {"producto": "herramienta 20"})["datos"]["disponible"] == 0
    post(client, "confirmar_pedido", {**ctx, "accion": "cancelar"})
    assert post(client, "consultar_stock", {"producto": "herramienta 20"})["datos"]["disponible"] == 3
    r = post(client, "crear_pedido", {"items": []})
    assert r["ok"] is False and r["estado"] == "datos_invalidos"


def test_items_como_texto(client):
    r = post(client, "crear_pedido", {"conversation_id": "c7", "items": "4 kit de contención 12, cinco eslinga 3"})
    assert {l["sku"]: l["cantidad"] for l in r["pedido"]["lineas"]} == {"DEMO-IND-MA-012": 4, "DEMO-IND-IZ-003": 5}
