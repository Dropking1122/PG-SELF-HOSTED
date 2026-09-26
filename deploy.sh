#!/usr/bin/env bash
# ==============================================================================
# REVD PAYMENT GATEWAY - AUTO DEPLOY & UPDATE SCRIPT
# Otomatis mendeteksi direktori project, git pull, build, dan reload PM2
# ==============================================================================
set -euo pipefail

# ── Color Definitions ────────────────────────────────────────────────────────
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
BOLD='\033[1m'
RESET='\033[0m'

info()    { echo -e "${CYAN}[INFO]${RESET}  $*"; }
success() { echo -e "${GREEN}[OK]${RESET}    $*"; }
warn()    { echo -e "${YELLOW}[WARN]${RESET}  $*"; }
error()   { echo -e "${RED}[ERROR]${RESET} $*"; exit 1; }

# ── Otomatis Deteksi Direktori Project ─────────────────────────────────────────
APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$APP_DIR"

info "Direktori project terdeteksi: ${BOLD}${APP_DIR}${RESET}"

# ── 1. Git Pull Update Terbaru ────────────────────────────────────────────────
info "Mengambil update terbaru dari repository..."

# Cek token dari argument pertama atau dari .env
GIT_TOKEN="${1:-$(grep -E '^GIT_TOKEN=' .env 2>/dev/null | head -n1 | cut -d '=' -f2- | tr -d '"'\'' ')}"

ORIGIN_URL="$(git config --get remote.origin.url || true)"
REPO_PATH="$(echo "$ORIGIN_URL" | sed -E 's|.*github\.com[/:]||; s|\.git$||')"

if [ -n "$GIT_TOKEN" ] && [ -n "$REPO_PATH" ]; then
  info "Menggunakan token otentikasi untuk git pull..."
  git pull "https://${GIT_TOKEN}@github.com/${REPO_PATH}.git" main
else
  git pull origin main
fi
success "Source code berhasil diperbarui."

# ── 2. Sinkronisasi File .env ──────────────────────────────────────────────────
if [ -f .env ]; then
  info "Menyinkronkan .env ke subservice Shopee..."
  cp -f .env Shopee/.env 2>/dev/null || true
  success "Konfigurasi .env tersinkronkan."
else
  warn "File .env tidak ditemukan di root project. Pastikan konfigurasi sudah dibuat."
fi

# ── 3. Update Dependencies ───────────────────────────────────────────────────
info "Memeriksa dan memperbarui dependencies (pnpm install)..."
if command -v pnpm >/dev/null 2>&1; then
  pnpm install
else
  npm install -g pnpm
  pnpm install
fi
success "Dependencies siap."

# ── 4. Migrasi Skema Database ────────────────────────────────────────────────
if grep -q "DATABASE_URL" .env 2>/dev/null; then
  info "Mengecek dan menerapkan migrasi database (pnpm db:push)..."
  pnpm db:push || warn "db:push dilewati atau tidak ada perubahan skema."
fi

# ── 5. Build Frontend & Backend ──────────────────────────────────────────────
info "Mengompilasi aset produksi (pnpm build)..."
pnpm build
success "Kompilasi build berhasil."

# ── 6. Reload / Restart PM2 Services ─────────────────────────────────────────
info "Merestart layanan PM2..."
if command -v pm2 >/dev/null 2>&1; then
  if [ -f ecosystem.config.cjs ]; then
    pm2 reload ecosystem.config.cjs --update-env 2>/dev/null || pm2 restart ecosystem.config.cjs --update-env 2>/dev/null || pm2 start ecosystem.config.cjs
  else
    pm2 restart all --update-env || true
  fi
  pm2 save
  success "Layanan PM2 berhasil dimuat ulang."
else
  warn "PM2 tidak terdeteksi. Silakan jalankan layanan secara manual."
fi

# ── 7. Health Check ──────────────────────────────────────────────────────────
PORT="$(grep -E '^PORT=' .env 2>/dev/null | head -n1 | cut -d '=' -f2- | tr -d '"'\'' ' || true)"
PORT="${PORT:-7150}"

info "Memverifikasi status layanan di port ${PORT}..."
sleep 2

if curl -s -f "http://127.0.0.1:${PORT}/health" >/dev/null 2>&1; then
  success "Deploy selesai! Gateway berjalan normal di port ${PORT}."
else
  warn "Service sedang proses booting atau port berbeda. Silakan cek 'pm2 status'."
fi
