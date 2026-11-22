'use strict';
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const axios = require('axios');
const crypto = require('crypto');
const QRCode = require('qrcode');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.SHOPEE_PORT || (process.env.PORT && process.env.PORT !== '5000' ? process.env.PORT : 4000);

// ====== Konfigurasi dari .env ======
// Coba muat dari folder Shopee/.env atau parent ../.env
const envPaths = [path.join(__dirname, '.env'), path.join(__dirname, '..', '.env')];
for (const p of envPaths) {
  if (fs.existsSync(p)) {
    require('dotenv').config({ path: p });
  }
}
let shopeeToken = process.env.SHOPEE_TOKEN || '';
const apiKey = process.env.API_KEY || '';
const telegramBotToken = process.env.TELEGRAM_BOT_TOKEN || '';
const telegramChatID = process.env.TELEGRAM_CHAT_ID || '';
const qrisStatic = process.env.QRIS_STATIC || '';

// ====== State di memory ======
const qrisStore = new Map();          // id -> { data, expiresAt }
const usedTransactionIds = new Map(); // transactionId -> createTime (anti duplikat, dipakai di /check-payment)
let tokenValid = true;
let tokenNotifSent = false;
let lastTokenError = '';

const logs = [];
const MAX_LOGS = 100;

function logEvent(level, message) {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] [${level}] ${message}`);
  logs.push({ timestamp, level, message });
  if (logs.length > MAX_LOGS) logs.shift();
}

// ====== User-Agent acak, dipakai supaya request ke Shopee terlihat seperti browser biasa ======
const userAgents = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:127.0) Gecko/20100101 Firefox/127.0',
  'Mozilla/5.0 (X11; Linux x86_64; rv:127.0) Gecko/20100101 Firefox/127.0',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:127.0) Gecko/20100101 Firefox/127.0',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 Edg/124.0.0.0',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
];
function randomUA() {
  return userAgents[Math.floor(Math.random() * userAgents.length)];
}

const statusMap = {
  1: 'pending',
  2: 'failed',
  3: 'success',
  4: 'refunded',
  5: 'expired',
};

app.use(cors({ origin: '*' }));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

// ====== Middleware: cek API key untuk endpoint yang diproteksi ======
function apiKeyMiddleware(req, res, next) {
  const key = req.headers['x-api-key'] || req.query.api_key;
  if (!key || key !== apiKey) {
    return res.status(401).json({ success: false, error: 'Invalid or missing API key' });
  }
  next();
}

// ====== Format satu transaksi Shopee jadi bentuk yang lebih enak dipakai ======
// createTime dari Shopee dalam UTC epoch seconds -> ditampilkan dalam WIB (UTC+7)
function formatTransaction(tx) {
  const createdUTC = new Date(tx.createTime * 1000);
  const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
  const createdWIB = new Date(createdUTC.getTime() + WIB_OFFSET_MS);
  const pad = (n) => String(n).padStart(2, '0');
  const time =
    createdWIB.getUTCFullYear() + '-' +
    pad(createdWIB.getUTCMonth() + 1) + '-' +
    pad(createdWIB.getUTCDate()) + ' ' +
    pad(createdWIB.getUTCHours()) + ':' +
    pad(createdWIB.getUTCMinutes()) + ':' +
    pad(createdWIB.getUTCSeconds());

  const rawAmount = Math.round(Number(String(tx.amount || '0').replace(/,/g, '')));
  const amount = isNaN(rawAmount) ? 0 : rawAmount;
  const status = statusMap[tx.status] || `unknown_${tx.status}`;

  return { amount, status, time };
}

// Ambil token dari header request (override) atau pakai token default dari .env
function getReqToken(req) {
  return req.headers['x-shopee-token'] || shopeeToken;
}

// ====== Panggilan resmi ke API ShopeePay ======
async function callShopeeAPI(startTime, endTime, pageSize, nextPosition, token = shopeeToken) {
  const payload = {
    data: {
      metadata: { token, language: 'id', timezone: 'Asia/Jakarta' },
      pageSize,
      filter: { startTime, endTime, serviceList: [1, 3] },
      sorter: { field: 'createTime', order: 'descend' },
      next_position: nextPosition || '',
    },
  };
  const headers = {
    'Content-Type': 'application/json',
    Origin: 'https://partner.shopee.co.id',
    Referer: 'https://partner.shopee.co.id/',
    'User-Agent': randomUA(),
    'X-Timestamp-Ms': String(Date.now()),
  };
  const res = await axios.post(
    'https://shopeepay.shopee.co.id/merchant/v1/partner-web/get-transaction-list',
    payload,
    { headers, timeout: 20000 }
  );
  return res.data;
}

async function callShopeeDetailAPI(orderSn, token = shopeeToken) {
  const payload = {
    data: {
      metadata: { token, language: 'id', timezone: 'Asia/Jakarta' },
      order_sn: orderSn,
    },
  };
  const headers = {
    'Content-Type': 'application/json',
    Origin: 'https://partner.shopee.co.id',
    Referer: 'https://partner.shopee.co.id/',
    'User-Agent': randomUA(),
    'X-Timestamp-Ms': String(Date.now()),
  };
  const res = await axios.post(
    'https://shopeepay.shopee.co.id/merchant/v1/partner-web/get-transaction-detail',
    payload,
    { headers, timeout: 20000 }
  );
  return res.data;
}

// ====== Notifikasi Telegram (pakai bot & chat ID milik sendiri dari .env) ======
async function sendTelegramNotif(message) {
  if (!telegramBotToken || !telegramChatID) {
    console.log('[TELEGRAM] Bot token atau chat ID belum diset');
    return;
  }
  const url = `https://api.telegram.org/bot${telegramBotToken}/sendMessage`;
  try {
    await axios.post(
      url,
      { chat_id: telegramChatID, text: message, parse_mode: 'HTML' },
      { timeout: 10000 }
    );
    console.log('[TELEGRAM] Notif sent');
  } catch (err) {
    console.log('[TELEGRAM] Gagal kirim notif:', err.message);
  }
}

// ====== Utilitas QRIS dinamis (format EMVCo TLV) ======
// Parse string QRIS statis jadi daftar [tag, value]
function parseTLV(str) {
  const result = [];
  let i = 0;
  while (i < str.length) {
    if (i + 4 > str.length) break;
    const tag = str.slice(i, i + 2);
    const len = parseInt(str.slice(i + 2, i + 4), 10);
    if (isNaN(len)) break;
    i += 4;
    if (i + len > str.length) break;
    const value = str.slice(i, i + len);
    i += len;
    result.push([tag, value]);
  }
  return result;
}

function buildTLV(entries) {
  let out = '';
  for (const [tag, value] of entries) {
    out += tag + String(value.length).padStart(2, '0') + value;
  }
  return out;
}

function crc16CCITT(str) {
  let crc = 0xffff;
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

// Sisipkan nominal (tag 54) ke QRIS statis, lalu hitung ulang CRC (tag 63)
function generateDynamicQRIS(staticQris, amount) {
  if (!staticQris) {
    throw new Error('QRIS_STATIC belum diset di .env');
  }
  const parsed = parseTLV(staticQris);
  if (parsed.length === 0) {
    throw new Error('QRIS_STATIC tidak valid / gagal di-parse');
  }

  const entries = [];
  let amountInserted = false;
  for (const entry of parsed) {
    if (entry[0] === '63') continue; // buang CRC lama, akan dihitung ulang
    if (entry[0] === '54') {
      entries.push(['54', String(amount)]);
      amountInserted = true;
      continue;
    }
    entries.push(entry);
  }

  if (!amountInserted) {
    // sisipkan tag 54 (amount) tepat setelah tag 53 (currency), sesuai spesifikasi EMVCo
    const withAmount = [];
    for (const entry of entries) {
      withAmount.push(entry);
      if (entry[0] === '53') withAmount.push(['54', String(amount)]);
    }
    entries.length = 0;
    entries.push(...withAmount);
  }

  let payload = buildTLV(entries);
  payload += '6304'; // tag+len untuk CRC yang akan ditambahkan
  const crc = crc16CCITT(payload);
  return payload + crc;
}

// ====== Pengecekan validitas token Shopee secara berkala ======
async function checkToken() {
  const now = Math.floor(Date.now() / 1000);
  const startTime = now - 3600; // 1 jam terakhir
  const endTime = now;
  try {
    const result = await callShopeeAPI(startTime, endTime, 1, '');
    if (!result || result.code !== 0) {
      const errMsg = result ? (`code ${result.code}: ${result.msg || 'tanpa pesan'}`) : 'Response kosong dari Shopee';
      lastTokenError = errMsg;
      logEvent('ERROR', 'Token check failed: ' + errMsg);
      tokenValid = false;
      if (!tokenNotifSent) {
        await sendTelegramNotif(
          '⚠️ Token ShopeePay tidak valid: ' + errMsg +
          '\n\nUpdate token via POST /update-token'
        );
        tokenNotifSent = true;
      }
      return;
    }
    logEvent('INFO', 'Token check OK');
    tokenValid = true;
    tokenNotifSent = false;
    lastTokenError = '';
  } catch (err) {
    lastTokenError = err.message;
    logEvent('ERROR', 'Token check failed: ' + err.message);
    tokenValid = false;
    if (!tokenNotifSent) {
      await sendTelegramNotif(
        '⚠️ Token check exception: ' + err.message +
        '\n\nUpdate token via POST /update-token'
      );
      tokenNotifSent = true;
    }
  }
}

function startTokenChecker() {
  checkToken();
  setInterval(checkToken, 5 * 60 * 1000); // tiap 5 menit
}

// ================= ROUTES =================

app.get('/', (req, res) => {
  res.send('Shoppe API Running');
});

app.get('/api/health', (req, res) => {
  res.json({ success: true, message: 'OK', timestamp: new Date().toISOString() });
});

// Update token ShopeePay secara manual & persist ke file .env
app.post('/update-token', apiKeyMiddleware, async (req, res) => {
  const { token } = req.body;
  if (!token || typeof token !== 'string' || token.trim().length < 10) {
    return res.status(400).json({ success: false, error: 'Token wajib diisi minimal 10 karakter' });
  }
  const cleanToken = token.trim();
  shopeeToken = cleanToken;
  logEvent('INFO', 'Token updated via API, persisting to .env');

  try {
    const envPath = path.join(__dirname, '.env');
    if (fs.existsSync(envPath)) {
      let content = fs.readFileSync(envPath, 'utf8');
      if (content.includes('SHOPEE_TOKEN=')) {
        content = content.replace(/SHOPEE_TOKEN=.*/g, `SHOPEE_TOKEN=${cleanToken}`);
      } else {
        content += `\nSHOPEE_TOKEN=${cleanToken}\n`;
      }
      fs.writeFileSync(envPath, content, 'utf8');
    }
  } catch (err) {
    logEvent('ERROR', 'Gagal menyimpan token ke .env: ' + err.message);
  }

  // Verifikasi langsung ke Shopee API
  await checkToken();

  res.json({
    success: true,
    data: {
      message: tokenValid
        ? 'Token berhasil disimpan dan aktif!'
        : 'Token tersimpan namun verifikasi Shopee gagal. Pastikan token masih valid.',
      token_valid: tokenValid,
    },
  });
});

app.get('/token-status', apiKeyMiddleware, async (req, res) => {
  const customToken = req.headers['x-shopee-token'];
  if (customToken) {
    const now = Math.floor(Date.now() / 1000);
    try {
      const result = await callShopeeAPI(now - 3600, now, 1, '', customToken);
      const isValid = result && result.code === 0;
      return res.json({
        success: isValid,
        data: {
          token_status: isValid ? 'valid' : 'invalid',
          message: isValid ? 'Token is working' : (result?.msg || 'Token invalid/expired'),
        },
      });
    } catch (err) {
      return res.json({ success: false, data: { token_status: 'invalid', message: err.message } });
    }
  }
  const status = tokenValid ? 'valid' : 'invalid';
  res.json({
    success: tokenValid,
    data: {
      token_status: status,
      message: tokenValid
        ? 'Token is working'
        : `Token expired/invalid (Shopee: ${lastTokenError || 'unknown'}). Update via POST /update-token atau modal Update Token di dashboard gateway.`,
    },
  });
});

app.post('/test-token', apiKeyMiddleware, async (req, res) => {
  const token = req.body?.token || req.headers['x-shopee-token'] || shopeeToken;
  if (!token) return res.status(400).json({ success: false, error: 'Token is required' });
  const now = Math.floor(Date.now() / 1000);
  try {
    const result = await callShopeeAPI(now - 3600, now, 1, '', token);
    const isValid = result && result.code === 0;
    return res.json({
      success: true,
      valid: isValid,
      message: isValid
        ? 'Token valid & sesi ShopeePay aktif'
        : (result ? `Shopee code ${result.code}: ${result.msg || 'tanpa pesan'}` : 'Token invalid / expired'),
    });
  } catch (err) {
    return res.status(500).json({ success: false, valid: false, error: err.message });
  }
});

// Generate QRIS dinamis dengan nominal tertentu dari QRIS statis
app.post('/create-qris', apiKeyMiddleware, (req, res) => {
  const { amount } = req.body;
  if (!amount || amount <= 0) {
    return res.status(400).json({ success: false, error: 'Provide valid amount (positive integer)' });
  }
  try {
    const qrisData = generateDynamicQRIS(qrisStatic, amount);
    const id = crypto.randomBytes(4).toString('hex');
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // berlaku 15 menit
    qrisStore.set(id, { data: qrisData, expiresAt });

    const host = req.get('host');
    const protocol = req.protocol;
    const qrisUrl = `${protocol}://${host}/qr/${id}`;

    // tampilkan expires_at dalam WIB
    const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
    const expiresAtWIB = new Date(expiresAt.getTime() + WIB_OFFSET_MS);
    const pad = (n) => String(n).padStart(2, '0');
    const expiresAtStr =
      expiresAtWIB.getUTCFullYear() + '-' +
      pad(expiresAtWIB.getUTCMonth() + 1) + '-' +
      pad(expiresAtWIB.getUTCDate()) + ' ' +
      pad(expiresAtWIB.getUTCHours()) + ':' +
      pad(expiresAtWIB.getUTCMinutes()) + ':' +
      pad(expiresAtWIB.getUTCSeconds());

    res.json({
      success: true,
      data: {
        qris_url: qrisUrl,
        amount,
        expires_at: expiresAtStr,
        expires_in: '15 menit',
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Generate QR code image locally
app.get('/qr/:id', async (req, res) => {
  const id = req.params.id;
  const entry = qrisStore.get(id);
  if (!entry) return res.status(404).send('QR not found');
  if (Date.now() > entry.expiresAt.getTime()) {
    qrisStore.delete(id);
    return res.status(410).send('QR expired');
  }
  try {
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'no-store');
    await QRCode.toFileStream(res, entry.data, { width: 300, margin: 2 });
  } catch (err) {
    res.status(500).send('QR generation failed');
  }
});

// Ambil daftar transaksi (satu halaman, sesuai parameter query)
app.get('/transactions', apiKeyMiddleware, async (req, res) => {
  const nowSec = Math.floor(Date.now() / 1000);
  let startTime = parseInt(req.query.startTime, 10);
  let endTime = parseInt(req.query.endTime, 10);
  let pageSize = parseInt(req.query.pageSize, 10);
  const nextPosition = req.query.next_position || '';

  if (isNaN(startTime) || startTime === 0) startTime = nowSec - 3 * 24 * 3600; // default 3 hari terakhir
  if (isNaN(endTime) || endTime <= 0) endTime = nowSec;
  if (isNaN(pageSize) || pageSize <= 0) pageSize = 10;

  const token = getReqToken(req);
  try {
    const result = await callShopeeAPI(startTime, endTime, pageSize, nextPosition, token);
    if (!result) {
      return res.status(500).json({ success: false, error: 'Empty response from ShopeePay API' });
    }
    if (result.code !== 0) {
      return res.status(400).json({
        success: false,
        error: result.msg || 'API error code ' + result.code,
      });
    }

    const rawList = (result.data && result.data.list) || [];
    const transactions = [];
    for (const tx of rawList) {
      const formatted = formatTransaction(tx);
      try {
        const detail = await callShopeeDetailAPI(tx.displayTransactionId || tx.transactionId, token);
        if (detail && detail.code === 0 && detail.data) {
          formatted.issuer = detail.data.issuer;
        }
      } catch (err) {
        logEvent('ERROR', 'Error checking detail for ' + tx.transactionId + ': ' + err.message);
      }
      transactions.push(formatted);
    }

    res.json({
      success: true,
      total_amount: (result.data && result.data.totalNetSales) || '0',
      data: { transactions },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Ambil semua transaksi bulan berjalan (auto paging sampai habis)
app.get('/transactions/all', apiKeyMiddleware, async (req, res) => {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

  // Awal bulan ini, dihitung dari WIB lalu dikonversi balik ke UTC
  const startOfMonthWIB = new Date(Date.UTC(year, month, 1, 0, 0, 0) - WIB_OFFSET_MS);
  const startTime = Math.floor(startOfMonthWIB.getTime() / 1000);
  const endTime = Math.floor(now.getTime() / 1000);

  const transactions = [];
  let nextPosition = '';
  const pageSize = 100;
  const token = getReqToken(req);

  try {
    while (true) {
      const result = await callShopeeAPI(startTime, endTime, pageSize, nextPosition, token);
      if (!result) {
        return res.status(500).json({ success: false, error: 'Empty response from ShopeePay API' });
      }
      if (result.code !== 0) {
        return res.status(400).json({
          success: false,
          error: result.msg || 'API error code ' + result.code,
        });
      }

      const rawList = (result.data && result.data.list) || [];
      for (const tx of rawList) {
        const formatted = formatTransaction(tx);
        try {
          const detail = await callShopeeDetailAPI(tx.displayTransactionId || tx.transactionId, token);
          if (detail && detail.code === 0 && detail.data) {
            formatted.issuer = detail.data.issuer;
          }
        } catch (err) {
          logEvent('ERROR', 'Error checking detail for ' + tx.transactionId + ': ' + err.message);
        }
        transactions.push(formatted);
      }

      if (!result.data || !result.data.next_position || rawList.length < pageSize) break;
      nextPosition = result.data.next_position;
      await new Promise((r) => setTimeout(r, 500)); // jeda antar-halaman biar tidak rate-limited
    }

    const pad = (n) => String(n).padStart(2, '0');
    const startWIB = new Date(startOfMonthWIB.getTime() + WIB_OFFSET_MS);
    const endWIB = new Date(now.getTime() + WIB_OFFSET_MS);
    const period =
      `${startWIB.getUTCFullYear()}-${pad(startWIB.getUTCMonth() + 1)}-${pad(startWIB.getUTCDate())}` +
      ' s/d ' +
      `${endWIB.getUTCFullYear()}-${pad(endWIB.getUTCMonth() + 1)}-${pad(endWIB.getUTCDate())}`;

    res.json({
      success: true,
      total_amount: String(transactions.length),
      data: { period, total_count: transactions.length, transactions },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Cek apakah ada pembayaran masuk dengan nominal tertentu (dipakai untuk auto-konfirmasi pembayaran QRIS)
app.post('/check-payment', apiKeyMiddleware, async (req, res) => {
  const { amount, startTime: startTimeParam } = req.body;
  if (!amount || amount <= 0) {
    return res.status(400).json({ success: false, error: 'Provide valid amount (positive integer)' });
  }

  const token = getReqToken(req);
  const nowSec = Math.floor(Date.now() / 1000);
  let startTime = parseInt(startTimeParam, 10);
  if (isNaN(startTime) || startTime <= 0) startTime = nowSec - 30 * 60; // default: 30 menit terakhir

  logEvent(
    'INFO',
    `Memulai pengecekan pembayaran stateless. Nominal: Rp ${amount}, sejak: ${new Date(startTime * 1000).toISOString()}`
  );

  try {
    const result = await callShopeeAPI(startTime, nowSec, 50, '', token);
    if (!result) {
      logEvent('ERROR', 'Empty response from ShopeePay API');
      return res.status(500).json({ success: false, error: 'Empty response from ShopeePay API' });
    }
    if (result.code !== 0) {
      const detail = `Shopee code ${result.code}: ${result.msg || 'tanpa pesan'}`;
      logEvent('ERROR', 'API ShopeePay mengembalikan ' + detail);
      return res.status(400).json({
        success: false,
        error: detail,
      });
    }

    const rawList = (result.data && result.data.list) || [];
    const targetAmount = Number(amount);

    const match = rawList.find((tx) => {
      const rawAmount = Math.round(Number(String(tx.amount || '0').replace(/,/g, '')));
      const txAmount = isNaN(rawAmount) ? 0 : rawAmount;
      const txId = tx.transactionId || tx.displayTransactionId;
      return (
        tx.status === 3 && // sukses
        txAmount === targetAmount &&
        tx.createTime >= startTime &&
        !usedTransactionIds.has(txId)
      );
    });

    if (!match) {
      logEvent('INFO', `Pengecekan selesai. Nominal Rp ${amount} BELUM ditemukan.`);
      return res.json({ success: true, paid: false });
    }

    const matchId = match.transactionId || match.displayTransactionId;
    usedTransactionIds.set(matchId, match.createTime);

    // bersihkan entri lama (>24 jam) supaya Map tidak terus membesar
    const cutoff = Math.floor(Date.now() / 1000) - 24 * 3600;
    for (const [id, createTime] of usedTransactionIds.entries()) {
      if (createTime < cutoff) usedTransactionIds.delete(id);
    }

    logEvent('INFO', `Pencocokan berhasil! Transaksi ditemukan: ${matchId}. Mengambil detail...`);
    const formatted = formatTransaction(match);

    try {
      const detail = await callShopeeDetailAPI(match.displayTransactionId || match.transactionId, token);
      if (detail && detail.code === 0 && detail.data) {
        formatted.issuer = detail.data.issuer;
      }
    } catch (err) {
      logEvent('ERROR', `Gagal mengambil detail transaksi ${match.transactionId}: ${err.message}`);
    }

    logEvent('INFO', `Pembayaran terverifikasi lunas via ${formatted.issuer || 'QRIS / ShopeePay'}.`);
    res.json({
      success: true,
      paid: true,
      transaction: {
        transactionId: matchId,
        amount: formatted.amount,
        status: formatted.status,
        time: formatted.time,
        issuer: formatted.issuer || 'QRIS / ShopeePay',
      },
    });
  } catch (err) {
    logEvent('ERROR', 'Pengecekan gagal karena exception: ' + err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Lihat log internal (dilindungi API key)
app.get('/api/logs', apiKeyMiddleware, (req, res) => {
  res.json({ success: true, data: { logs } });
});

app.listen(PORT, () => {
  console.log(`ShopeePay API (express) running at http://localhost:${PORT}`);
  console.log('Endpoints:');
  console.log('  POST /update-token        - Update ShopeeToken');
  console.log('  GET  /token-status        - Check ShopeeToken Validity status');
  console.log('  POST /create-qris         - Generate Dynamic QRIS from static template');
  console.log('  GET  /qr/:id              - Fetch Dynamic QRIS Image Redirect');
  console.log('  GET  /transactions        - Fetch transactions list');
  console.log('  GET  /transactions/all    - Fetch all transactions of the month');
  console.log('  POST /check-payment       - Check if a payment with given amount has arrived');
  console.log('  GET  /api/logs            - View internal logs');

  if (shopeeToken && apiKey) {
    startTokenChecker();
  } else {
    console.warn('WARNING: SHOPEE_TOKEN and API_KEY must be set in .env to run checks.');
  }
});
