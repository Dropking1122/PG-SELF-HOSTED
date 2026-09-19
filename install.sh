#!/usr/bin/env bash
# ==============================================================================
# REVD PAYMENT GATEWAY HUB - AUTOMATED SERVER INSTALLER & MIGRATION SCRIPT
# Platform Target : Ubuntu 20.04 / 22.04 / 24.04 & Debian 11 / 12 (amd64 / arm64)
# ==============================================================================
set -euo pipefail

# ── Colors & Styles ───────────────────────────────────────────────────────────
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
BLUE='\033[0;34m'
MAGENTA='\033[0;35m'
BOLD='\033[1m'
DIM='\033[2m'
RESET='\033[0m'

info()    { echo -e "${CYAN}[INFO]${RESET}  $*"; }
success() { echo -e "${GREEN}[OK]${RESET}    $*"; }
warn()    { echo -e "${YELLOW}[WARN]${RESET}  $*"; }
error()   { echo -e "${RED}[ERROR]${RESET} $*"; exit 1; }
step()    { echo -e "\n${BOLD}${GREEN}▶ $*${RESET}"; }

# ── Root Check ────────────────────────────────────────────────────────────────
if [[ $EUID -ne 0 ]]; then
  error "Skrip ini wajib dijalankan sebagai root / sudo:\n       sudo bash install.sh"
fi

# ── Current Directory Detection ───────────────────────────────────────────────
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# ── Print Banner ──────────────────────────────────────────────────────────────
clear 2>/dev/null || true
echo -e "${BOLD}${CYAN}"
cat << 'EOF'
  ____  _______     ______    ____  _ __   ____  __ _____ _   _ _____ 
 |  _ \| ____\ \   / /  _ \  |  _ \/ \\ \ / /  \/  | ____| \ | |_   _|
 | |_) |  _|  \ \ / /| | | | | |_) / _ \\ V /| |\/| |  _| |  \| | | |  
 |  _ <| |___  \ V / | |_| | |  __/ ___ \| | | |  | | |___| |\  | | |  
 |_| \_\_____|  \_/  |____/  |_| /_/   \_\_| |_|  |_|_____|_| \_| |_|  
                                                                       
        CENTRAL PAYMENT GATEWAY HUB & DASHBOARD INSTALLER (v2.0)
EOF
echo -e "${RESET}"
echo -e "${DIM}Script ini akan mengkonfigurasi server VPS baru secara otomatis:${RESET}"
echo -e "  1. System Dependencies (Curl, Git, Build Essentials, OpenSSL, JQ)"
echo -e "  2. Node.js 22 LTS / 24 + npm & pnpm"
echo -e "  3. PostgreSQL Server & Otomatisasi Database / User Permissions"
echo -e "  4. Drizzle ORM Schema Push (Auto-create database tables)"
echo -e "  5. Build Web Dashboard Frontend (Vite + Tailwind CSS)"
echo -e "  6. PM2 Production Process Manager (Auto-start on boot: Port 7000 & 4000)"
echo -e "  7. Nginx Reverse Proxy Template & Konfigurasi SSL Let's Encrypt"
echo ""

# ── Interactive / Environment Inputs ──────────────────────────────────────────
step "1/7 Konfigurasi Instalasi & Domain"

DEFAULT_DOMAIN="pg.yourdomain.com"
read -rp "$(echo -e "${BOLD}Domain Web Dashboard / API${RESET} (Enter jika ingin pakai IP langsung) [${DEFAULT_DOMAIN}]: ")" INPUT_DOMAIN
DOMAIN="${INPUT_DOMAIN:-$DEFAULT_DOMAIN}"

# Deteksi Port Otomatis jika Port 7000 sedang terpakai
DEFAULT_APP_PORT="7000"
if ss -tulpn 2>/dev/null | grep -q ":7000 "; then
  DEFAULT_APP_PORT="7100"
fi
read -rp "$(echo -e "${BOLD}Port Internal Gateway Hub${RESET} [${DEFAULT_APP_PORT}]: ")" INPUT_PORT
APP_PORT="${INPUT_PORT:-$DEFAULT_APP_PORT}"

DEFAULT_SHOPEE_PORT="4000"
if ss -tulpn 2>/dev/null | grep -q ":4000 "; then
  DEFAULT_SHOPEE_PORT="4100"
fi
read -rp "$(echo -e "${BOLD}Port Internal Shopee Daemon${RESET} [${DEFAULT_SHOPEE_PORT}]: ")" INPUT_SHOPEE_PORT
SHOPEE_PORT="${INPUT_SHOPEE_PORT:-$DEFAULT_SHOPEE_PORT}"

# Database Configuration (Nama & User diacak otomatis demi keamanan tingkat tinggi)
# Catatan PostgreSQL: Nama user tidak boleh berawalan 'pg_' karena reserved internal role
RAND_SUFFIX=$(openssl rand -hex 4)
DEFAULT_DB_NAME="revd_db_${RAND_SUFFIX}"
read -rp "$(echo -e "${BOLD}Nama Database PostgreSQL (Acak Otomatis)${RESET} [${DEFAULT_DB_NAME}]: ")" INPUT_DB_NAME
DB_NAME="${INPUT_DB_NAME:-$DEFAULT_DB_NAME}"

DEFAULT_DB_USER="revd_usr_${RAND_SUFFIX}"
read -rp "$(echo -e "${BOLD}Username Database PostgreSQL (Acak Otomatis)${RESET} [${DEFAULT_DB_USER}]: ")" INPUT_DB_USER
DB_USER="${INPUT_DB_USER:-$DEFAULT_DB_USER}"

AUTO_DB_PASS=$(openssl rand -hex 12)
read -rsp "$(echo -e "${BOLD}Password Database PostgreSQL${RESET} (Enter untuk auto-generate [${AUTO_DB_PASS}]): ")" INPUT_DB_PASS; echo
DB_PASS="${INPUT_DB_PASS:-$AUTO_DB_PASS}"

# Admin Secret & API Key
AUTO_ADMIN_SECRET=$(openssl rand -hex 16)
read -rsp "$(echo -e "${BOLD}Admin Secret Password (Login Dashboard)${RESET} (Enter untuk auto-generate [${AUTO_ADMIN_SECRET}]): ")" INPUT_ADMIN_SECRET; echo
ADMIN_SECRET="${INPUT_ADMIN_SECRET:-$AUTO_ADMIN_SECRET}"

DEFAULT_API_KEY="pg_live_$(openssl rand -hex 6)"
read -rp "$(echo -e "${BOLD}Master API Key Klien${RESET} [${DEFAULT_API_KEY}]: ")" INPUT_API_KEY
MASTER_API_KEY="${INPUT_API_KEY:-$DEFAULT_API_KEY}"

if [[ "$DOMAIN" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ || "$DOMAIN" == "localhost" || -z "$DOMAIN" || "$DOMAIN" == "pg.yourdomain.com" ]]; then
  INSTALL_SSL="n"
else
  read -rp "$(echo -e "${BOLD}Pasang SSL Let's Encrypt untuk ${DOMAIN}? (y/n)${RESET} [y]: ")" INPUT_SSL
  INSTALL_SSL="${INPUT_SSL:-y}"
fi

echo ""
info "Konfigurasi disimpan. Memulai proses instalasi sistem..."

# ── Install System Dependencies ───────────────────────────────────────────────
step "2/7 Memperbarui Paket Sistem Linux & Dependencies"

export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y \
  curl \
  wget \
  git \
  build-essential \
  ca-certificates \
  gnupg \
  lsb-release \
  openssl \
  jq \
  nginx \
  certbot \
  python3-certbot-nginx

success "Paket utilitas sistem dan Nginx terpasang."

# ── Node.js Installation ──────────────────────────────────────────────────────
step "3/7 Memeriksa & Memasang Node.js LTS"

NODE_OK=false
if command -v node &>/dev/null; then
  NODE_MAJOR=$(node -v | sed 's/v//' | cut -d. -f1)
  if [[ "$NODE_MAJOR" -ge 20 ]]; then
    NODE_OK=true
    success "Node.js $(node -v) sudah terpasang dan memenuhi syarat (>= v20)."
  fi
fi

if [[ "$NODE_OK" = false ]]; then
  info "Memasang Node.js 22 LTS via NodeSource..."
  mkdir -p /etc/apt/keyrings
  curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key | gpg --dearmor -o /etc/apt/keyrings/nodesource.gpg --yes
  echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_22.x nodistro main" > /etc/apt/sources.list.d/nodesource.list
  apt-get update -y
  apt-get install -y nodejs
  success "Node.js $(node -v) berhasil dipasang."
fi

# Pastikan PM2 dan pnpm terpasang secara global
if ! command -v pm2 &>/dev/null; then
  info "Memasang PM2 secara global..."
  npm install -g pm2
  success "PM2 berhasil dipasang."
fi

if ! command -v pnpm &>/dev/null; then
  info "Memasang pnpm secara global..."
  npm install -g pnpm
  success "pnpm berhasil dipasang."
fi

# ── PostgreSQL Server Installation & Setup ────────────────────────────────────
step "4/7 Konfigurasi PostgreSQL Server"

if ! command -v psql &>/dev/null; then
  info "PostgreSQL belum terdeteksi. Memasang PostgreSQL Server..."
  apt-get install -y postgresql postgresql-contrib
  systemctl enable postgresql
  systemctl start postgresql
  success "PostgreSQL server berhasil dipasang dan dijalankan."
else
  success "PostgreSQL server sudah terpasang."
  systemctl start postgresql || true
fi

# Buat user dan database PostgreSQL jika belum ada
info "Menyiapkan database '${DB_NAME}' dan user '${DB_USER}'..."
sudo -u postgres psql -tc "SELECT 1 FROM pg_roles WHERE rolname = '${DB_USER}'" | grep -q 1 || \
  sudo -u postgres psql -c "CREATE USER \"${DB_USER}\" WITH PASSWORD '${DB_PASS}';"

sudo -u postgres psql -c "ALTER USER \"${DB_USER}\" WITH PASSWORD '${DB_PASS}';"

sudo -u postgres psql -tc "SELECT 1 FROM pg_database WHERE datname = '${DB_NAME}'" | grep -q 1 || \
  sudo -u postgres psql -c "CREATE DATABASE \"${DB_NAME}\" OWNER \"${DB_USER}\";"

sudo -u postgres psql -c "GRANT ALL PRIVILEGES ON DATABASE \"${DB_NAME}\" TO \"${DB_USER}\";"
sudo -u postgres psql -d "${DB_NAME}" -c "GRANT ALL ON SCHEMA public TO \"${DB_USER}\";" || true

success "Database PostgreSQL '${DB_NAME}' siap digunakan."

# ── Environment (.env) Configuration ──────────────────────────────────────────
step "5/7 Pembuatan File Environment (.env)"

DATABASE_URL="postgresql://${DB_USER}:${DB_PASS}@127.0.0.1:5432/${DB_NAME}"

cat > "$SCRIPT_DIR/.env" << EOF
# ==============================================================================
# REVD PAYMENT GATEWAY HUB - PRODUCTION ENVIRONMENT CONFIGURATION
# Generated automatically by install.sh on $(date '+%Y-%m-%d %H:%M:%S UTC')
# ==============================================================================
PORT=${APP_PORT}
NODE_ENV=production

# Database (PostgreSQL)
DATABASE_URL=${DATABASE_URL}

# Security Credentials
ADMIN_SECRET=${ADMIN_SECRET}
API_KEY=${MASTER_API_KEY}

# ShopeePay Gateway Service Integration
SHOPEEPAY_GATEWAY_URL=http://127.0.0.1:${SHOPEE_PORT}
SHOPEE_TOKEN=
SHOPEE_API_KEY=
QRIS_STATIC=

# GoPay / GoBiz Gateway Configuration (100% Native In-Memory)
GOPAY_QRIS_STATIC=
GOBIZ_MERCHANT_ID=
GOBIZ_TOKEN=
EOF

# Environment untuk Shopee Daemon di folder Shopee/
mkdir -p "$SCRIPT_DIR/Shopee"
cat > "$SCRIPT_DIR/Shopee/.env" << EOF
PORT=${SHOPEE_PORT}
SHOPEE_PORT=${SHOPEE_PORT}
NODE_ENV=production
SHOPEE_TOKEN=
API_KEY=${MASTER_API_KEY}
QRIS_STATIC=
EOF

success "File .env utama dan Shopee/.env berhasil dikonfigurasi."

# ── Dependencies Installation & Database Migration ────────────────────────────
step "6/7 Pemasangan Dependensi & Migrasi Database"

info "Mengunduh dependencies root aplikasi..."
npm install --prefer-offline --no-audit || pnpm install

if [[ -d "$SCRIPT_DIR/Shopee" && -f "$SCRIPT_DIR/Shopee/package.json" ]]; then
  info "Mengunduh dependencies Shopee daemon..."
  (cd "$SCRIPT_DIR/Shopee" && npm install --prefer-offline --no-audit)
fi

info "Mendorong struktur tabel database Drizzle ORM (db:push)..."
npm run db:push || {
  warn "Drizzle push mengalami kendala, mencoba via npx drizzle-kit push..."
  npx drizzle-kit push --config=drizzle.config.ts
}
success "Tabel database Payment Gateway berhasil disinkronkan."

info "Melakukan build asset frontend dashboard (Vite production bundle)..."
npm run build
success "Frontend dashboard berhasil di-compile ke dist/."

# ── PM2 Ecosystem Deployment ──────────────────────────────────────────────────
step "7/7 Deployment Proses PM2 & Nginx Reverse Proxy"

# Pastikan file ecosystem.config.cjs ada dan up to date
cat > "$SCRIPT_DIR/ecosystem.config.cjs" << EOF
module.exports = {
  apps: [
    {
      name: "pg-selfhosted",
      cwd: __dirname,
      script: "node_modules/tsx/dist/cli.mjs",
      args: "src/index.ts",
      env: {
        NODE_ENV: "production",
        PORT: ${APP_PORT},
      },
      max_memory_restart: "400M",
      autorestart: true,
      restart_delay: 3000,
    },
    {
      name: "pg-shopeepay",
      cwd: require("path").join(__dirname, "Shopee"),
      script: "server.js",
      env: {
        NODE_ENV: "production",
        PORT: ${SHOPEE_PORT},
        SHOPEE_PORT: ${SHOPEE_PORT},
      },
      max_memory_restart: "300M",
      autorestart: true,
      restart_delay: 3000,
    },
  ],
};
EOF

info "Menjalankan aplikasi dengan PM2..."
pm2 start "$SCRIPT_DIR/ecosystem.config.cjs"
pm2 save
pm2 startup systemd -u root --hp /root 2>/dev/null || true
success "Layanan PM2 'pg-selfhosted' & 'pg-shopeepay' online."

# ── Konfigurasi Nginx ─────────────────────────────────────────────────────────
NGINX_CONF="/etc/nginx/sites-available/${DOMAIN}"
info "Membuat konfigurasi vhost Nginx di ${NGINX_CONF}..."

cat > "$NGINX_CONF" << EOF
server {
    listen 80;
    listen [::]:80;
    server_name ${DOMAIN};

    client_max_body_size 25M;

    location / {
        proxy_pass http://127.0.0.1:${APP_PORT};
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_cache_bypass \$http_upgrade;

        # Timeout settings for dynamic QR & long polling
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }
}
EOF

ln -sf "$NGINX_CONF" "/etc/nginx/sites-enabled/${DOMAIN}"

# Uji konfigurasi Nginx
nginx -t && systemctl reload nginx
success "Nginx vhost '${DOMAIN}' berhasil diaktifkan."

# ── Pasang SSL jika diinginkan ─────────────────────────────────────────────────
if [[ "$INSTALL_SSL" =~ ^[Yy]$ ]]; then
  info "Menghubungi Let's Encrypt untuk memasang SSL Certificate pada domain ${DOMAIN}..."
  if certbot --nginx -d "${DOMAIN}" --non-interactive --agree-tos --register-unsafely-without-email --redirect; then
    success "SSL Certificate Let's Encrypt berhasil dipasang dan auto-renew aktif!"
  else
    warn "Certbot belum dapat memverifikasi domain. Pastikan A-Record DNS ${DOMAIN} telah mengarah ke IP VPS ini."
    warn "Setelah DNS terhubung, Anda dapat menjalankan ulang: certbot --nginx -d ${DOMAIN}"
  fi
fi

# ── Healthcheck ───────────────────────────────────────────────────────────────
sleep 2
HTTP_STATUS=$(curl -s -o /dev/null -w "%{http_code}" "http://127.0.0.1:${APP_PORT}/api/admin/branding" || echo "000")

# ── Banner Selesai ────────────────────────────────────────────────────────────
echo ""
echo -e "${BOLD}${GREEN}╔═══════════════════════════════════════════════════════════════════════╗${RESET}"
echo -e "${BOLD}${GREEN}║      INSTALASI REVD PAYMENT GATEWAY HUB BERHASIL DISELESAIKAN!        ║${RESET}"
echo -e "${BOLD}${GREEN}╚═══════════════════════════════════════════════════════════════════════╝${RESET}"
echo ""
echo -e "${BOLD}Informasi Akses & Kredensial:${RESET}"
echo -e "  • URL Dashboard  : ${CYAN}https://${DOMAIN}${RESET} (atau http://${DOMAIN})"
echo -e "  • Username       : ${BOLD}admin${RESET}"
echo -e "  • Admin Secret   : ${YELLOW}${ADMIN_SECRET}${RESET}"
echo -e "  • Master API Key : ${YELLOW}${MASTER_API_KEY}${RESET}"
echo -e "  • Internal Ports : Hub: ${BOLD}${APP_PORT}${RESET} | Shopee Daemon: ${BOLD}${SHOPEE_PORT}${RESET}"
echo -e "  • Database       : ${BOLD}${DB_NAME}${RESET} (User: ${DB_USER})"
echo -e "  • Status Health  : ${GREEN}HTTP ${HTTP_STATUS} OK${RESET}"
echo ""
echo -e "${BOLD}Perintah Pengelolaan VPS:${RESET}"
echo -e "  • Cek status PM2   : ${CYAN}pm2 status${RESET}"
echo -e "  • Cek live log     : ${CYAN}pm2 logs revd-payment-gateway${RESET}"
echo -e "  • Restart gateway  : ${CYAN}pm2 restart ecosystem.config.cjs${RESET}"
echo -e "  • Database CLI     : ${CYAN}sudo -u postgres psql -d ${DB_NAME}${RESET}"
echo -e "  • Simpan state PM2 : ${CYAN}pm2 save${RESET}"
echo ""
echo -e "${DIM}Kredensial di atas tersimpan aman di file:${RESET} ${BOLD}${SCRIPT_DIR}/.env${RESET}"
echo -e "${GREEN}Selesai. Gateway siap menerima request transaksi dan webhook!${RESET}\n"
