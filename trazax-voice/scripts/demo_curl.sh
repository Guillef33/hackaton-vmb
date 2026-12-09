#!/usr/bin/env bash
# Demo completa con curl, igual a lo que manda ElevenLabs.
# Uso: BASE=https://voz.tudominio.com KEY=tu_clave bash scripts/demo_curl.sh
set -euo pipefail
BASE=${BASE:-http://127.0.0.1:8000}
KEY=${KEY:-cambiar}
CONV="demo-$(date +%s)"

call() {  # call <tool> <json>
  echo -e "\n\033[1;33m▶ $1\033[0m $2"
  curl -sS -X POST "$BASE/tools/$1" -H "Content-Type: application/json" -H "X-TrazaX-Key: $KEY" -d "$2" \
    | python3 -c 'import json,sys; d=json.load(sys.stdin); print("  [%s] %s" % (d["estado"], d["mensaje_voz"]))'
}

echo "== 1. Pedido válido + picking"
call crear_pedido "{\"conversation_id\":\"$CONV-1\",\"operario_id\":\"OP-07\",\"destino\":\"Pozo Loma Campana\",\"prioridad\":\"urgente\",\"items\":[{\"producto\":\"kit de contención 12\",\"cantidad\":4},{\"producto\":\"eslinga 3\",\"cantidad\":2}]}"
call confirmar_pedido "{\"conversation_id\":\"$CONV-1\",\"accion\":\"confirmar\"}"
call picking "{\"conversation_id\":\"$CONV-1\",\"accion\":\"listo\"}"
call picking "{\"conversation_id\":\"$CONV-1\",\"accion\":\"listo\"}"

echo -e "\n== 2. Falta de stock (brida 3 tiene 16)"
call crear_pedido "{\"conversation_id\":\"$CONV-2\",\"items\":[{\"producto\":\"brida 3\",\"cantidad\":20}]}"
call confirmar_pedido "{\"conversation_id\":\"$CONV-2\",\"accion\":\"confirmar\",\"aceptar_parcial\":true}"

echo -e "\n== 3. Nombre aproximado / ambiguo / desconocido"
call consultar_stock '{"producto":"balbula de tapon doce"}'
call crear_pedido "{\"conversation_id\":\"$CONV-3\",\"items\":[{\"producto\":\"bridas\",\"cantidad\":5}]}"
call modificar_pedido "{\"conversation_id\":\"$CONV-3\",\"cambios\":[{\"producto\":\"brida 13\",\"cantidad\":5}]}"
call consultar_stock '{"producto":"tornillo mariposa"}'

echo -e "\n== 4. Corrección de cantidad + sustitución (lubricante 11 sin stock)"
call crear_pedido "{\"conversation_id\":\"$CONV-4\",\"items\":[{\"producto\":\"brida 8\",\"cantidad\":10},{\"producto\":\"aceite 11\",\"cantidad\":3}]}"
call modificar_pedido "{\"conversation_id\":\"$CONV-4\",\"cambios\":[{\"producto\":\"la brida\",\"cantidad\":15}]}"
call modificar_pedido "{\"conversation_id\":\"$CONV-4\",\"cambios\":[{\"producto\":\"lubricante 11\",\"cantidad\":0},{\"producto\":\"lubricante 8\",\"cantidad\":3}]}"

echo -e "\n== 5. Faltante físico durante el picking (herramienta 20: sistema dice 3, hay 1)"
call crear_pedido "{\"conversation_id\":\"$CONV-5\",\"items\":[{\"producto\":\"herramienta 20\",\"cantidad\":3}]}"
call confirmar_pedido "{\"conversation_id\":\"$CONV-5\",\"accion\":\"confirmar\"}"
call picking "{\"conversation_id\":\"$CONV-5\",\"accion\":\"faltante\",\"cantidad_encontrada\":1}"

echo -e "\nPanel en vivo: $BASE/panel?key=$KEY"
