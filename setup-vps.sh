#!/bin/bash
# Ejecutar en el VPS como root: bash setup-vps.sh
set -e

REPO_URL="https://github.com/alebarrena/apiaceite.git"   # <-- ajustar si el repo tiene otro nombre
APP_DIR="/var/www/apiaceite"
NODE_VERSION="20"

echo "=== [1/6] Verificando Node.js ==="
if ! command -v node &>/dev/null; then
  curl -fsSL https://deb.nodesource.com/setup_${NODE_VERSION}.x | bash -
  apt-get install -y nodejs
fi
echo "Node: $(node -v)  |  npm: $(npm -v)"

echo "=== [2/6] Instalando PM2 ==="
npm install -g pm2 2>/dev/null || true
pm2 --version

echo "=== [3/6] Clonando / actualizando repo ==="
if [ -d "$APP_DIR/.git" ]; then
  cd "$APP_DIR" && git pull origin main
else
  git clone "$REPO_URL" "$APP_DIR"
  cd "$APP_DIR"
fi

echo "=== [4/6] Instalando dependencias ==="
cd "$APP_DIR"
npm ci --omit=dev

echo "=== [5/6] Instalando Chromium para Playwright ==="
npx playwright install chromium --with-deps

echo "=== [6/6] Configurando .env ==="
if [ ! -f "$APP_DIR/.env" ]; then
  cat > "$APP_DIR/.env" << 'ENVEOF'
PORT=3001
AUTODATA_URL=https://workshop.autodata-group.com/login
AUTODATA_USER=Taller_Irarrazaval
AUTODATA_PASS=ZrPxcr#esx7nJ3T
HEADLESS=true
ENVEOF
  echo ".env creado"
else
  echo ".env ya existe, no se sobreescribe"
fi

echo "=== Iniciando app con PM2 ==="
cd "$APP_DIR"
pm2 describe apiaceite &>/dev/null && pm2 reload apiaceite --update-env || pm2 start index.js --name apiaceite
pm2 save
pm2 startup | tail -1 | bash || true

echo ""
echo "=== Generando clave SSH para GitHub Actions ==="
if [ ! -f ~/.ssh/github_actions ]; then
  ssh-keygen -t ed25519 -f ~/.ssh/github_actions -N "" -C "github-actions-apiaceite"
  cat ~/.ssh/github_actions.pub >> ~/.ssh/authorized_keys
  chmod 600 ~/.ssh/authorized_keys
fi

echo ""
echo "========================================"
echo "  SETUP COMPLETADO"
echo "========================================"
echo ""
echo "API corriendo en: http://$(curl -s ifconfig.me 2>/dev/null):3001"
echo ""
echo "Copia esta CLAVE PRIVADA como secreto VPS_SSH_KEY en GitHub:"
echo "---------------------------------------------------------------"
cat ~/.ssh/github_actions
echo "---------------------------------------------------------------"
echo ""
echo "Secretos que debes configurar en GitHub:"
echo "  VPS_HOST   = $(curl -s ifconfig.me 2>/dev/null)"
echo "  VPS_PORT   = 30783"
echo "  VPS_USER   = root"
echo "  VPS_SSH_KEY = (la clave de arriba)"
echo ""
echo "Luego puedes exponer la API con nginx o un tunel si lo necesitas."
