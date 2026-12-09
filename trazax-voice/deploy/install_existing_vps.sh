#!/usr/bin/env bash
# Agrega /voz al Caddy existente y conserva sus demas rutas.
# Uso: bash trazax-voice/deploy/install_existing_vps.sh /srv/trazapozo-app/repo trazapozo.tech
set -euo pipefail
REPO=${1:?Indicar la raiz del repositorio}
DOMAIN=${2:?Indicar el dominio existente}
APP=/opt/trazax-voice
SOURCE="$REPO/trazax-voice"
DATASET="$REPO/dataset/database/dispatch.sqlite"
export TRAZAX_DEPLOY_DOMAIN="$DOMAIN"

test "$(id -u)" = 0
test -f "$SOURCE/app/main.py"
test -f /etc/caddy/Caddyfile
if [ ! -f "$DATASET" ]; then
    python3 "$REPO/dataset/scripts/restore_database.py"
fi
trazax_venv_status=$(dpkg-query -W -f='${Status}' python3-venv 2>/dev/null || true)
if [[ "$trazax_venv_status" != 'install ok installed' ]]; then
    apt-get update -qq
    apt-get install -y python3-venv
fi
id trazax >/dev/null 2>&1 || useradd --system --home "$APP" --shell /usr/sbin/nologin trazax
install -d -m 755 "$APP"
install -d -m 700 -o trazax -g trazax /var/lib/trazax-voice
cp -r "$SOURCE/app" "$SOURCE/web" "$APP/"
cp "$SOURCE/requirements.lock" "$APP/requirements.lock"
python3 -m venv "$APP/.venv"
"$APP/.venv/bin/pip" install --disable-pip-version-check -q -r "$APP/requirements.lock"

# El checkout principal puede ser privado para su usuario de despliegue.
# Copiar una referencia de solo lectura conserva sus permisos originales.
if ! runuser -u trazax -- test -r "$DATASET"; then
    install -d -m 750 -o root -g trazax "$APP/data"
    if ! cmp -s "$DATASET" "$APP/data/dispatch.sqlite"; then
        install -m 640 -o root -g trazax "$DATASET" "$APP/data/dispatch.sqlite"
    fi
    DATASET="$APP/data/dispatch.sqlite"
fi

export TRAZAX_DEPLOY_DATASET="$DATASET"
python3 - <<'PY'
import os
from pathlib import Path
import secrets
p = Path('/etc/trazax-voice.env')
values = {}
if p.exists():
    for line in p.read_text().splitlines():
        if '=' in line and not line.startswith('#'):
            key, value = line.split('=', 1)
            values[key] = value
values.update(TRAZAX_DB_PATH=os.environ['TRAZAX_DEPLOY_DATASET'],
              TRAZAX_OPS_DB='/var/lib/trazax-voice/ops.sqlite', TRAZAX_DEPOT='D1',
              TRAZAX_ROOT_PATH='/voz', TRAZAX_REQUIRE_API_KEY='1', PYTHONUNBUFFERED='1')
if not values.get('TRAZAX_API_KEY') or values['TRAZAX_API_KEY'] == 'cambiar':
    values['TRAZAX_API_KEY'] = secrets.token_hex(32)
if not values.get('TRAZAX_SESSION_SECRET'):
    values['TRAZAX_SESSION_SECRET'] = secrets.token_hex(32)
p.write_text(''.join(f'{key}={value}\n' for key,value in values.items()))
p.chmod(0o600)
PY
runuser -u trazax -- test -r "$DATASET"
install -m 644 "$SOURCE/deploy/trazax-voice.service" /etc/systemd/system/trazax-voice.service
systemctl daemon-reload
systemctl enable --now trazax-voice
systemctl restart trazax-voice

python3 - <<'PY'
import json,time,urllib.request
for attempt in range(30):
    try:
        with urllib.request.urlopen('http://127.0.0.1:8000/health',timeout=2) as r:
            data=json.load(r)
        if data.get('ok') and data.get('productos') == 220:
            print('Backend local: 220 productos, listo')
            break
    except Exception:
        time.sleep(.5)
else:
    raise SystemExit('El backend no paso la comprobacion de salud; no se cambia Caddy')
PY

python3 - <<'PY'
from pathlib import Path
import os,re,subprocess,time
domain=os.environ['TRAZAX_DEPLOY_DOMAIN']
if not re.fullmatch(r'[a-z0-9.-]+',domain):
    raise SystemExit('Dominio invalido')
p=Path('/etc/caddy/Caddyfile')
original=p.read_text()
begin='# BEGIN TRAZAX VOICE'
end='# END TRAZAX VOICE'
new=re.sub(r'\s*# BEGIN TRAZAX VOICE.*?# END TRAZAX VOICE\s*','\n',original,flags=re.S)
site_pattern=r'(?m)^'+re.escape(domain)+r'\s*\{'
if len(re.findall(site_pattern,new))!=1:
    raise SystemExit('No se encontro un unico bloque del dominio; revisar configuracion')
block='''
    # BEGIN TRAZAX VOICE
    @trazax_voice_root path /voz
    redir @trazax_voice_root /voz/ 308
    handle_path /voz/* {
        reverse_proxy 127.0.0.1:8000
    }
    # END TRAZAX VOICE
'''
new=re.sub(site_pattern,lambda match:match.group(0)+block,new,count=1)
candidate=p.with_name('Caddyfile.trazax-candidate')
candidate.write_text(new)
subprocess.run(['caddy','validate','--config',str(candidate),'--adapter','caddyfile'],check=True)
backup=p.with_name('Caddyfile.before-voice-'+time.strftime('%Y%m%dT%H%M%S'))
backup.write_text(original)
p.write_text(new)
try:
    subprocess.run(['systemctl','reload','caddy'],check=True)
except BaseException:
    p.write_text(original)
    subprocess.run(['systemctl','reload','caddy'],check=False)
    raise
print('HTTPS: ruta /voz agregada; las rutas anteriores se conservan')
PY
printf 'Demo: https://%s/voz/\n' "$DOMAIN"
