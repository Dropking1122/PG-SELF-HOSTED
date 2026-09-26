import rateLimit from 'express-rate-limit';
import { Router, type Request, type Response, type NextFunction } from "express";
import {
  db,
  pgTransactionsTable,
  pgWebhookEventsTable,
  pgProviderConfigsTable,
  pgSystemLogsTable,
  pgApiClientsTable,
  eq,
  and,
  or,
  desc,
  ilike,
  sql,
} from "../db/index.js";
import crypto from "crypto";
import { ShopeePayProvider } from "../providers/shopeepay.js";
import { GoPayProvider } from "../providers/gopay.js";
import { decodeQRFromBuffer } from "../lib/qr-decoder.js";
import { dispatchWebhook } from "../lib/webhook-dispatcher.js";
import { dispatchPaymentSettled } from "./webhooks.js";
import { logger } from "../lib/logger.js";
import { liveEvents } from "../lib/events.js";
import fs from "fs";
import path from "path";

const router = Router();

const DEFAULT_ADMIN_SECRET = process.env.ADMIN_SECRET || "revd-admin-secret-key-2026";
const SESSION_MAX_AGE_MS = 24 * 60 * 60 * 1000; // 24 hours
const activeSessions = new Map<string, { createdAt: number }>();

// Cleanup expired sessions every 30 minutes
setInterval(() => {
  const now = Date.now();
  for (const [token, session] of activeSessions) {
    if (now - session.createdAt > SESSION_MAX_AGE_MS) activeSessions.delete(token);
  }
}, 30 * 60 * 1000);

async function getAdminSecret(): Promise<string> {
  try {
    const [row] = await db
      .select({ value: pgProviderConfigsTable.value })
      .from(pgProviderConfigsTable)
      .where(eq(pgProviderConfigsTable.key, "admin_secret"));
    return row?.value || DEFAULT_ADMIN_SECRET;
  } catch {
    return DEFAULT_ADMIN_SECRET;
  }
}

// ── AUTH MIDDLEWARE ───────────────────────────────────────────────────────
async function requireAdminAuth(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  const token =
    (authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null) ||
    (req.headers["x-admin-token"] as string) ||
    (req.query.token as string);

  const currentSecret = await getAdminSecret();

  let isSecretValid = false;
  if (token && currentSecret && token.length === currentSecret.length) {
    try {
      isSecretValid = crypto.timingSafeEqual(Buffer.from(token), Buffer.from(currentSecret));
    } catch { isSecretValid = false; }
  }

  if (!token || (!activeSessions.has(token) && !isSecretValid)) {
    res.status(401).json({ success: false, error: "Unauthorized. Silakan login terlebih dahulu." });
    return;
  }
  // Check session expiry
  const session = activeSessions.get(token);
  if (session && Date.now() - session.createdAt > SESSION_MAX_AGE_MS) {
    activeSessions.delete(token);
    res.status(401).json({ success: false, error: "Session expired. Silakan login kembali." });
    return;
  }
  next();
}

// ── AUTH ROUTES (PUBLIC) ──────────────────────────────────────────────────
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: "Terlalu banyak percobaan login gagal. Akses dibatasi selama 15 menit.",
  },
});

router.post("/login", loginLimiter, async (req: Request, res: Response) => {
  const { username, password } = req.body;

  // 1. Validasi format & batas panjang input untuk cegah payload abuse
  if (
    typeof password !== "string" ||
    password.length === 0 ||
    password.length > 256 ||
    (username !== undefined && (typeof username !== "string" || username.length > 100))
  ) {
    await new Promise((r) => setTimeout(r, 400 + Math.random() * 200));
    res.status(400).json({ success: false, error: "Format kredensial tidak valid." });
    return;
  }

  const validPassword = await getAdminSecret();

  // 2. Constant-time timing-safe hash comparison (cegah serangan timing attack)
  const inputHash = crypto.createHash("sha256").update(password).digest();
  const validHash = crypto.createHash("sha256").update(validPassword).digest();
  const isMatch = crypto.timingSafeEqual(inputHash, validHash);

  if (isMatch) {
    const sessionToken = `session_${crypto.randomUUID()}`;
    activeSessions.set(sessionToken, { createdAt: Date.now() });
    logger.info("auth", `Admin berhasil login dari IP: ${req.ip}`);

    res.json({
      success: true,
      token: sessionToken,
      user: {
        username: username || "admin",
        name: "Admin REVD",
        role: "superadmin",
      },
    });
  } else {
    // Artificial jitter delay untuk cegah automated high-speed brute force
    await new Promise((r) => setTimeout(r, 600 + Math.random() * 300));
    logger.warn("auth", `Percobaan login gagal dengan password salah dari IP: ${req.ip}`);
    res.status(401).json({ success: false, error: "Username atau password salah." });
  }
});

router.post("/logout", (req: Request, res: Response) => {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : (req.headers["x-admin-token"] as string);
  if (token) activeSessions.delete(token);
  res.json({ success: true });
});

// ── PUBLIC BRANDING ENDPOINT ──────────────────────────────────────────────
router.get("/branding", async (_req: Request, res: Response) => {
  try {
    const configs = await db.select().from(pgProviderConfigsTable);
    const cfg: Record<string, string> = {};
    configs.forEach((c) => (cfg[c.key] = c.value));

    res.json({
      success: true,
      data: {
        appName: cfg["app_name"] || "REVD PAYMENT",
        appTagline: cfg["app_tagline"] || "Central Payment Gateway Hub",
        appLogoUrl: cfg["app_logo_url"] || "",
        appFaviconUrl: cfg["app_favicon_url"] || "",
        appFooterText: cfg["app_footer_text"] || "© 2026 REVD PAYMENT. All rights reserved.",
        themeColor: cfg["app_theme_color"] || "emerald",
        csTelegramEnabled: cfg["cs_telegram_enabled"] !== "false",
        csTelegramUsername: cfg["cs_telegram_username"] || "ValltzID",
        csTelegramLabel: cfg["cs_telegram_label"] || "Bantuan (@ValltzID)",
      },
    });
  } catch (err: any) {
    res.json({
      success: true,
      data: {
        appName: "REVD PAYMENT",
        appTagline: "Central Payment Gateway Hub",
        appLogoUrl: "",
        appFaviconUrl: "",
        appFooterText: "© 2026 REVD PAYMENT. All rights reserved.",
        themeColor: "emerald",
        csTelegramEnabled: true,
        csTelegramUsername: "ValltzID",
        csTelegramLabel: "Bantuan (@ValltzID)",
      },
    });
  }
});

// ── HELPER: SAVE OR UPDATE CONFIG IN DATABASE ──────────────────────────────
async function saveConfigKey(key: string, value: string) {
  await db
    .insert(pgProviderConfigsTable)
    .values({ key, value })
    .onConflictDoUpdate({
      target: pgProviderConfigsTable.key,
      set: { value, updatedAt: new Date() },
    });
}

// ── UPLOAD BRANDING ASSETS (LOGO / FAVICON) ────────────────────────────────
router.post("/branding/upload", requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { type, fileName, fileData } = req.body;
    if (!fileData || typeof fileData !== "string") {
      return res.status(400).json({ success: false, error: "fileData wajib disertakan dalam format base64 / data URL" });
    }
    if (type !== "logo" && type !== "favicon") {
      return res.status(400).json({ success: false, error: "Tipe file tidak valid. Gunakan 'logo' atau 'favicon'." });
    }

    const matches = fileData.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
    let buffer: Buffer;
    let ext = type === "favicon" ? "ico" : "png";

    if (matches && matches.length === 3) {
      const mimeType = matches[1].toLowerCase();
      if (mimeType.includes("svg")) ext = "svg";
      else if (mimeType.includes("ico") || mimeType.includes("icon")) ext = "ico";
      else if (mimeType.includes("webp")) ext = "webp";
      else if (mimeType.includes("jpeg") || mimeType.includes("jpg")) ext = "jpg";
      else if (mimeType.includes("png")) ext = "png";
      buffer = Buffer.from(matches[2], "base64");
    } else {
      buffer = Buffer.from(fileData, "base64");
      if (fileName && typeof fileName === "string") {
        const parts = fileName.split(".");
        if (parts.length > 1) {
          const safeExt = parts.pop()?.toLowerCase();
          if (safeExt && ["png", "jpg", "jpeg", "svg", "ico", "webp"].includes(safeExt)) {
            ext = safeExt;
          }
        }
      }
    }

    if (buffer.length > 4 * 1024 * 1024) {
      return res.status(400).json({ success: false, error: "Ukuran file terlalu besar. Maksimal 4MB." });
    }

    const uploadsDir = path.join(process.cwd(), "uploads");
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    const timestamp = Date.now();
    const outFileName = `${type}-${timestamp}.${ext}`;
    const filePath = path.join(uploadsDir, outFileName);

    await fs.promises.writeFile(filePath, buffer);

    const relativeUrl = `/uploads/${outFileName}`;

    if (type === "logo") {
      await saveConfigKey("app_logo_url", relativeUrl);
    } else if (type === "favicon") {
      await saveConfigKey("app_favicon_url", relativeUrl);
    }

    res.json({
      success: true,
      url: relativeUrl,
      fileName: outFileName,
    });
  } catch (err: any) {
    console.error("Upload branding error:", err);
    res.status(500).json({ success: false, error: err?.message || "Gagal mengunggah file branding" });
  }
});

router.get("/me", requireAdminAuth, (req: Request, res: Response) => {
  res.json({
    success: true,
    user: {
      username: "admin",
      name: "Admin REVD",
      role: "superadmin",
    },
  });
});

// ── SSE REALTIME STREAM FOR LIVE UPDATES ──────────────────────────────────
router.get("/events", requireAdminAuth, (req: Request, res: Response) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  // Send initial handshake
  res.write(`data: ${JSON.stringify({ type: "connected", timestamp: new Date().toISOString() })}\n\n`);

  const onEvent = (event: any) => {
    try {
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    } catch {}
  };

  liveEvents.on("live_event", onEvent);

  const heartbeat = setInterval(() => {
    try {
      res.write(`: heartbeat\n\n`);
    } catch {}
  }, 20000);

  req.on("close", () => {
    clearInterval(heartbeat);
    liveEvents.off("live_event", onEvent);
  });
});

// ── PROTECTED ADMIN ROUTES ───────────────────────────────────────────────
router.use(requireAdminAuth);

// ── GET STATS ─────────────────────────────────────────────────────────────
router.get("/stats", async (req: Request, res: Response) => {
  try {
    const daysParam = Math.min(30, Math.max(7, parseInt((req.query.days as string) || "7", 10)));
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysParam);

    // Aggregate counts and volumes in SQL
    const [summary] = await db.select({
      totalCount: sql<number>`cast(count(*) as integer)`,
      totalVolume: sql<number>`coalesce(sum(cast(${pgTransactionsTable.amount} as numeric)) filter (where ${pgTransactionsTable.status} = 'paid'), 0)`,
      paidCount: sql<number>`cast(count(*) filter (where ${pgTransactionsTable.status} = 'paid') as integer)`,
      pendingCount: sql<number>`cast(count(*) filter (where ${pgTransactionsTable.status} = 'pending') as integer)`,
      failedCount: sql<number>`cast(count(*) filter (where ${pgTransactionsTable.status} not in ('paid', 'pending')) as integer)`,
    }).from(pgTransactionsTable);

    const [shopeeStats] = await db.select({
      count: sql<number>`cast(count(*) as integer)`,
      volume: sql<number>`coalesce(sum(cast(${pgTransactionsTable.amount} as numeric)) filter (where ${pgTransactionsTable.status} = 'paid'), 0)`,
      paidCount: sql<number>`cast(count(*) filter (where ${pgTransactionsTable.status} = 'paid') as integer)`,
    }).from(pgTransactionsTable).where(eq(pgTransactionsTable.provider, 'shopeepay'));

    const [gopayStats] = await db.select({
      count: sql<number>`cast(count(*) as integer)`,
      volume: sql<number>`coalesce(sum(cast(${pgTransactionsTable.amount} as numeric)) filter (where ${pgTransactionsTable.status} = 'paid'), 0)`,
      paidCount: sql<number>`cast(count(*) filter (where ${pgTransactionsTable.status} = 'paid') as integer)`,
    }).from(pgTransactionsTable).where(eq(pgTransactionsTable.provider, 'gopay'));

    // Daily chart via SQL aggregation
    const dailyRows = await db.select({
      date: sql<string>`to_char(${pgTransactionsTable.createdAt}, 'YYYY-MM-DD')`,
      count: sql<number>`cast(count(*) as integer)`,
      volume: sql<number>`coalesce(sum(cast(${pgTransactionsTable.amount} as numeric)) filter (where ${pgTransactionsTable.status} = 'paid'), 0)`,
      paidCount: sql<number>`cast(count(*) filter (where ${pgTransactionsTable.status} = 'paid') as integer)`,
      shopeeCount: sql<number>`cast(count(*) filter (where ${pgTransactionsTable.provider} = 'shopeepay') as integer)`,
      gopayCount: sql<number>`cast(count(*) filter (where ${pgTransactionsTable.provider} = 'gopay') as integer)`,
      shopeeVolume: sql<number>`coalesce(sum(cast(${pgTransactionsTable.amount} as numeric)) filter (where ${pgTransactionsTable.status} = 'paid' and ${pgTransactionsTable.provider} = 'shopeepay'), 0)`,
      gopayVolume: sql<number>`coalesce(sum(cast(${pgTransactionsTable.amount} as numeric)) filter (where ${pgTransactionsTable.status} = 'paid' and ${pgTransactionsTable.provider} = 'gopay'), 0)`,
    })
    .from(pgTransactionsTable)
    .where(sql`${pgTransactionsTable.createdAt} >= ${cutoffDate}`)
    .groupBy(sql`to_char(${pgTransactionsTable.createdAt}, 'YYYY-MM-DD')`)
    .orderBy(sql`to_char(${pgTransactionsTable.createdAt}, 'YYYY-MM-DD')`);

    // Build dailyChart with same shape, filling in missing days
    const dailyDbMap: Record<string, typeof dailyRows[number]> = {};
    for (const row of dailyRows) dailyDbMap[row.date] = row;

    const dailyChart: any[] = [];
    for (let i = daysParam - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const dayName = new Intl.DateTimeFormat("id-ID", { weekday: "short" }).format(d);
      const dayDate = `${d.getDate()}/${d.getMonth() + 1}`;
      const row = dailyDbMap[key];
      dailyChart.push({
        date: key,
        shortLabel: daysParam <= 7 ? `${dayName}` : dayDate,
        label: `${dayName}, ${dayDate}`,
        volume: Number(row?.volume ?? 0),
        count: Number(row?.count ?? 0),
        paidCount: Number(row?.paidCount ?? 0),
        shopeeVolume: Number(row?.shopeeVolume ?? 0),
        gopayVolume: Number(row?.gopayVolume ?? 0),
        shopeeCount: Number(row?.shopeeCount ?? 0),
        gopayCount: Number(row?.gopayCount ?? 0),
      });
    }

    const totalCount = Number(summary.totalCount);
    const totalVolume = Number(summary.totalVolume);
    const paidCount = Number(summary.paidCount);
    const pendingCount = Number(summary.pendingCount);
    const failedCount = Number(summary.failedCount);
    const shopeeCount = Number(shopeeStats.count);
    const shopeeVolume = Number(shopeeStats.volume);
    const shopeePaid = Number(shopeeStats.paidCount);
    const gopayCount = Number(gopayStats.count);
    const gopayVolume = Number(gopayStats.volume);
    const gopayPaid = Number(gopayStats.paidCount);

    // Periksa status gateway & enable toggle
    const shopeeToken = await ShopeePayProvider.getTokenStatus();

    // Baca status aktif/nonaktif dari DB
    const configs = await db.select().from(pgProviderConfigsTable);
    const cfgMap: Record<string, string> = {};
    configs.forEach((c) => (cfgMap[c.key] = c.value));

    const shopeeEnabled = cfgMap["shopeepay_enabled"] !== "false";
    const gopayEnabled = cfgMap["gopay_enabled"] === "true";

    res.json({
      success: true,
      data: {
        summary: {
          totalCount,
          totalVolume,
          paidCount,
          pendingCount,
          failedCount,
          successRate: totalCount > 0 ? Math.round((paidCount / totalCount) * 100) : 100,
        },
        shopeepay: {
          count: shopeeCount,
          volume: shopeeVolume,
          paidCount: shopeePaid,
          successRate: shopeeCount > 0 ? Math.round((shopeePaid / shopeeCount) * 100) : 100,
          tokenValid: shopeeToken.valid,
          tokenMessage: shopeeToken.message,
          enabled: shopeeEnabled,
        },
        gopay: {
          count: gopayCount,
          volume: gopayVolume,
          paidCount: gopayPaid,
          successRate: gopayCount > 0 ? Math.round((gopayPaid / gopayCount) * 100) : 100,
          enabled: gopayEnabled,
        },
        dailyChart,
      },
    });
  } catch (err: any) {
    logger.error("admin", `Gagal load stats: ${err?.message}`, err);
    res.status(500).json({ success: false, error: err?.message || "Server error" });
  }
});

// ── GET TRANSACTIONS LIST ────────────────────────────────────────────────
router.get("/transactions", async (req: Request, res: Response) => {
  try {
    const page = Math.max(1, parseInt((req.query.page as string) || "1", 10));
    const limit = Math.min(100, Math.max(1, parseInt((req.query.limit as string) || "15", 10)));
    const offset = (page - 1) * limit;

    const providerFilter = req.query.provider as string;
    const statusFilter = req.query.status as string;
    const search = req.query.search as string;

    const conditions: any[] = [];

    if (providerFilter && providerFilter !== "all") {
      conditions.push(eq(pgTransactionsTable.provider, providerFilter));
    }

    if (statusFilter && statusFilter !== "all") {
      conditions.push(eq(pgTransactionsTable.status, statusFilter));
    }

    if (search && search.trim()) {
      const q = `%${search.trim()}%`;
      conditions.push(
        or(
          ilike(pgTransactionsTable.orderId, q),
          ilike(pgTransactionsTable.customerName, q),
          ilike(pgTransactionsTable.customerPhone, q),
          ilike(pgTransactionsTable.providerTxId, q)
        )
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [countRes] = await db
      .select({ count: sql<number>`cast(count(*) as integer)` })
      .from(pgTransactionsTable)
      .where(whereClause);

    const total = countRes?.count || 0;

    const rows = await db
      .select()
      .from(pgTransactionsTable)
      .where(whereClause)
      .orderBy(desc(pgTransactionsTable.createdAt))
      .limit(limit)
      .offset(offset);

    res.json({
      success: true,
      data: {
        transactions: rows.map((r) => ({
          ...r,
          amount: Number(r.amount),
          fee: Number(r.fee),
          totalAmount: Number(r.totalAmount),
        })),
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit) || 1,
        },
      },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || "Server error" });
  }
});

// ── GET TRANSACTION DETAIL ──────────────────────────────────────────────
router.get("/transactions/:id", async (req: Request, res: Response) => {
  try {
    const id = parseInt(String(req.params.id), 10);
    const [tx] = await db.select().from(pgTransactionsTable).where(eq(pgTransactionsTable.id, id));

    if (!tx) {
      res.status(404).json({ success: false, error: "Transaction not found" });
      return;
    }

    const webhooks = await db
      .select()
      .from(pgWebhookEventsTable)
      .where(
        or(
          eq(pgWebhookEventsTable.transactionId, tx.id),
          eq(pgWebhookEventsTable.orderId, tx.orderId)
        )
      )
      .orderBy(desc(pgWebhookEventsTable.createdAt));

    res.json({
      success: true,
      data: {
        transaction: {
          ...tx,
          amount: Number(tx.amount),
          fee: Number(tx.fee),
          totalAmount: Number(tx.totalAmount),
        },
        webhooks,
      },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || "Server error" });
  }
});

// ── MANUAL STATUS CHECK ──────────────────────────────────────────────────
router.post("/transactions/:id/check", async (req: Request, res: Response) => {
  try {
    const id = parseInt(String(req.params.id), 10);
    const [tx] = await db.select().from(pgTransactionsTable).where(eq(pgTransactionsTable.id, id));

    if (!tx) {
      res.status(404).json({ success: false, error: "Transaction not found" });
      return;
    }

    if (tx.status === "paid") {
      res.json({ success: true, paid: true, message: "Transaksi sudah lunas sebelumnya." });
      return;
    }

    if (tx.provider === "shopeepay") {
      const startTime = tx.createdAt ? Math.floor(tx.createdAt.getTime() / 1000) - 300 : undefined;
      const shopeeRes = await ShopeePayProvider.checkPayment(Number(tx.amount), startTime);

      if (shopeeRes.paid) {
        const paidAt = shopeeRes.time ? new Date(shopeeRes.time) : new Date();
        const [updated] = await db
          .update(pgTransactionsTable)
          .set({
            status: "paid",
            paidAt,
            providerTxId: shopeeRes.transactionId || tx.providerTxId,
            issuer: shopeeRes.issuer || "ShopeePay",
          })
          .where(and(eq(pgTransactionsTable.id, tx.id), eq(pgTransactionsTable.status, "pending")))
          .returning();

        if (updated) {
          logger.info("shopeepay", `Manual check: Transaksi #${tx.id} LUNAS (${tx.orderId})`);

          liveEvents.broadcast("transaction_paid", {
            id: updated.id,
            orderId: tx.orderId,
            amount: Number(tx.amount),
            provider: tx.provider,
            paidAt,
          });

          await dispatchPaymentSettled({
            ...tx,
            status: "paid",
            paidAt,
            providerTxId: shopeeRes.transactionId || tx.providerTxId,
            issuer: shopeeRes.issuer || "ShopeePay",
          });
        }

        res.json({ success: true, paid: true, message: "Pembayaran terdeteksi lunas!" });
        return;
      }
    } else if (tx.provider === "gopay" && tx.providerTxId) {
      const gopayRes = await GoPayProvider.checkPayment(tx.providerTxId);
      if (gopayRes.paid) {
        const paidAt = gopayRes.paidAt ? new Date(gopayRes.paidAt) : new Date();
        const [updated] = await db
          .update(pgTransactionsTable)
          .set({
            status: "paid",
            paidAt,
          })
          .where(and(eq(pgTransactionsTable.id, tx.id), eq(pgTransactionsTable.status, "pending")))
          .returning();

        if (updated) {
          logger.info("gopay", `Manual check: Transaksi #${tx.id} LUNAS (${tx.orderId})`);

          liveEvents.broadcast("transaction_paid", {
            id: updated.id,
            orderId: tx.orderId,
            amount: Number(tx.amount),
            provider: tx.provider,
            paidAt,
          });

          await dispatchPaymentSettled({
            ...tx,
            status: "paid",
            paidAt,
            issuer: gopayRes.issuer || "GoPay",
          });
        }
        res.json({ success: true, paid: true, message: "Pembayaran terdeteksi lunas!" });
        return;
      }
    }

    res.json({ success: true, paid: false, message: "Belum ada pembayaran masuk." });
  } catch (err: any) {
    logger.error("admin", `Gagal manual check: ${err?.message}`, err);
    res.status(500).json({ success: false, error: err?.message || "Server error" });
  }
});

// ── GET PROVIDERS INFO ───────────────────────────────────────────────────
router.get("/providers", async (_req: Request, res: Response) => {
  try {
    const shopeeToken = await ShopeePayProvider.getTokenStatus();
    const shopeeBaseUrl = await ShopeePayProvider.getBaseUrl();
    const staticQris = await ShopeePayProvider.getStaticQris();
    const gopayBaseUrl = await GoPayProvider.getBaseUrl();
    const gopayApiKey = await GoPayProvider.getApiKey();

    const configs = await db.select().from(pgProviderConfigsTable);
    const cfgMap: Record<string, string> = {};
    configs.forEach((c) => (cfgMap[c.key] = c.value));

    const shopeeEnabled = cfgMap["shopeepay_enabled"] !== "false";
    const gopayEnabled = cfgMap["gopay_enabled"] === "true";

    res.json({
      success: true,
      data: {
        shopeepay: {
          name: "ShopeePay Partner",
          type: "shopeepay",
          gatewayUrl: shopeeBaseUrl,
          tokenValid: shopeeToken.valid,
          tokenMessage: shopeeToken.message,
          staticQrisConfigured: Boolean(staticQris),
          staticQrisSnippet: staticQris ? `${staticQris.slice(0, 24)}...` : null,
          fullStaticQris: staticQris || null,
          enabled: shopeeEnabled,
        },
        gopay: {
          name: "GoPay Merchant / Gateway",
          type: "gopay",
          gatewayUrl: gopayBaseUrl,
          apiKeyConfigured: Boolean(gopayApiKey),
          enabled: gopayEnabled,
        },
      },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || "Server error" });
  }
});

// ── TEST PROVIDER CONNECTION ─────────────────────────────────────────────
router.post("/providers/:provider/test", async (req: Request, res: Response) => {
  try {
    const provider = req.params.provider;
    if (provider === "shopeepay") {
      const result = await ShopeePayProvider.testConnection();
      res.json(result);
    } else if (provider === "gopay") {
      const result = await GoPayProvider.testConnection();
      res.json(result);
    } else {
      res.status(400).json({ ok: false, message: "Provider tidak dikenali" });
    }
  } catch (err: any) {
    logger.error("admin", `Test connection failed for ${req.params.provider}: ${err?.message}`, err);
    res.status(500).json({ ok: false, message: err?.message || "Server error" });
  }
});

// ── TOGGLE GATEWAY ENABLED / DISABLED ─────────────────────────────────────
router.post("/providers/:provider/toggle", async (req: Request, res: Response) => {
  try {
    const provider = String(req.params.provider).toLowerCase();
    const { enabled } = req.body;
    const key = `${provider}_enabled`;
    const val = enabled ? "true" : "false";

    await db
      .insert(pgProviderConfigsTable)
      .values({ key, value: val })
      .onConflictDoUpdate({
        target: pgProviderConfigsTable.key,
        set: { value: val, updatedAt: new Date() },
      });

    logger.info("admin", `Gateway ${provider.toUpperCase()} diubah statusnya menjadi: ${enabled ? "AKTIF" : "NONAKTIF"}`);

    res.json({ success: true, enabled: Boolean(enabled), message: `Status gateway ${provider} berhasil diperbarui.` });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || "Server error" });
  }
});

// ── UPDATE SHOPEEPAY TOKEN ───────────────────────────────────────────────
router.post("/providers/shopeepay/token", async (req: Request, res: Response) => {
  try {
    const { token } = req.body;
    if (!token || typeof token !== "string" || token.trim().length < 10) {
      res.status(400).json({ success: false, error: "Token string tidak valid." });
      return;
    }

    const result = await ShopeePayProvider.updateToken(token.trim());
    if (result.success) {
      logger.info("shopeepay", "Sesi token ShopeePay berhasil diperbarui.");
    }
    res.json(result);
  } catch (err: any) {
    logger.error("shopeepay", `Update token failed: ${err?.message}`, err);
    res.status(500).json({ success: false, error: err?.message || "Server error" });
  }
});

// ── DECODE QR IMAGE FILE (SERVER-SIDE ROBUST FALLBACK) ────────────────────
router.post("/tools/decode-qr-file", async (req: Request, res: Response) => {
  try {
    const { image_base64 } = req.body;
    if (!image_base64 || typeof image_base64 !== "string") {
      res.status(400).json({ success: false, error: "image_base64 data URI wajib dikirimkan." });
      return;
    }

    // Ambil raw base64 string
    const base64Data = image_base64.replace(/^data:image\/[a-zA-Z0-9+]+;base64,/, "");
    const buffer = Buffer.from(base64Data, "base64");

    const decoded = decodeQRFromBuffer(buffer);
    logger.info("admin", `QR Code berhasil didekode di server: ${decoded.data.slice(0, 32)}...`);

    res.json({
      success: true,
      qris_string: decoded.data,
      width: decoded.width,
      height: decoded.height,
    });
  } catch (err: any) {
    logger.warn("admin", `Gagal decode QR di server: ${err?.message}`);
    res.status(400).json({ success: false, error: err?.message || "Gagal mendekode QR code." });
  }
});

// ── SAVE QRIS STATIC VIA SCANNER / DECODER ───────────────────────────────
router.post("/tools/save-qris-static", async (req: Request, res: Response) => {
  try {
    const { qris_string } = req.body;
    if (!qris_string || typeof qris_string !== "string" || !qris_string.startsWith("000201")) {
      res.status(400).json({ success: false, error: "Format string QRIS tidak valid. Harus diawali dengan '000201'." });
      return;
    }

    const cleanQris = qris_string.trim();

    // Simpan ke database pg_provider_configs
    await db
      .insert(pgProviderConfigsTable)
      .values({ key: "shopeepay_static_qris", value: cleanQris })
      .onConflictDoUpdate({
        target: pgProviderConfigsTable.key,
        set: { value: cleanQris, updatedAt: new Date() },
      });

    // Simpan juga ke file .env di Shopee & root agar permanen
    try {
      const shopeeEnvPath = "/root/Payment-Gateaway/Shopee/.env";
      if (fs.existsSync(shopeeEnvPath)) {
        let envContent = fs.readFileSync(shopeeEnvPath, "utf8");
        if (envContent.includes("QRIS_STATIC=")) {
          envContent = envContent.replace(/QRIS_STATIC=.*$/m, `QRIS_STATIC=${cleanQris}`);
        } else {
          envContent += `\nQRIS_STATIC=${cleanQris}\n`;
        }
        fs.writeFileSync(shopeeEnvPath, envContent);
      }
    } catch {}

    logger.info("shopeepay", `QRIS Statis baru disimpan: ${cleanQris.slice(0, 28)}...`);

    res.json({
      success: true,
      message: "QRIS Statis berhasil disimpan dan diaktifkan untuk generator dinamis!",
      data: { qris_string: cleanQris },
    });
  } catch (err: any) {
    logger.error("admin", `Gagal simpan QRIS: ${err?.message}`, err);
    res.status(500).json({ success: false, error: err?.message || "Server error" });
  }
});

// ── GET SETTINGS ─────────────────────────────────────────────────────────
router.get("/settings", async (_req: Request, res: Response) => {
  try {
    const configs = await db.select().from(pgProviderConfigsTable);
    const cfg: Record<string, string> = {};
    configs.forEach((c) => (cfg[c.key] = c.value));

    const shopeeBaseUrl = cfg["shopeepay_gateway_url"] || process.env.SHOPEEPAY_GATEWAY_URL || "http://127.0.0.1:4000";
    const shopeeApiKey = cfg["shopeepay_api_key"] || process.env.SHOPEE_API_KEY || process.env.API_KEY || "";
    const shopeeStaticQris = cfg["shopeepay_static_qris"] || process.env.QRIS_STATIC || "";
    const shopeeEnabled = cfg["shopeepay_enabled"] !== "false";

    const gopayRelayUrl = cfg["gopay_relay_url"] || "";
    const gopayApiKey = cfg["gopay_api_key"] || "";
    const gopayStaticQris = cfg["gopay_static_qris"] || "";
    const gopayMerchantId = cfg["gopay_merchant_id"] || "";
    const gopayAccessToken = cfg["gopay_gobiz_token"] || "";
    const gopayWebhookSecret = cfg["gopay_webhook_secret"] || "revd_gopay_secret";
    const gopayEnabled = cfg["gopay_enabled"] === "true";

    const adminSecret = cfg["admin_secret"] || DEFAULT_ADMIN_SECRET;
    const masterApiKey = cfg["api_key"] || process.env.API_KEY || "pg_live_revd_master";
    const callbackUrl = cfg["client_webhook_url"] || cfg["default_callback_url"] || "http://127.0.0.1:5000/api/webhook/shopeepay";
    const webhookSecret = cfg["client_webhook_secret"] || cfg["webhook_secret"] || "revd_secret_2026";
    const qrisExpiry = cfg["qris_expiry_minutes"] || "15";

    res.json({
      success: true,
      data: {
        shopeepay: {
          enabled: shopeeEnabled,
          gateway_url: shopeeBaseUrl,
          api_key: shopeeApiKey,
          static_qris: shopeeStaticQris,
        },
        gopay: {
          enabled: gopayEnabled,
          static_qris: gopayStaticQris,
          merchant_id: gopayMerchantId,
          gobiz_token: gopayAccessToken,
          relay_url: gopayRelayUrl,
          api_key: gopayApiKey,
          webhook_secret: gopayWebhookSecret,
        },
        webhook: {
          url: callbackUrl,
          secret: webhookSecret,
        },
        general: {
          admin_secret: adminSecret,
          api_key: masterApiKey,
          default_callback_url: callbackUrl,
          qris_expiry_minutes: parseInt(qrisExpiry, 10) || 15,
        },
        branding: {
          app_name: cfg["app_name"] || "REVD PAYMENT",
          app_tagline: cfg["app_tagline"] || "Central Payment Gateway Hub",
          app_logo_url: cfg["app_logo_url"] || "",
          app_favicon_url: cfg["app_favicon_url"] || "",
          app_footer_text: cfg["app_footer_text"] || "© 2026 REVD PAYMENT. All rights reserved.",
          theme_color: cfg["app_theme_color"] || "emerald",
          cs_telegram_enabled: cfg["cs_telegram_enabled"] !== "false",
          cs_telegram_username: cfg["cs_telegram_username"] || "ValltzID",
          cs_telegram_label: cfg["cs_telegram_label"] || "Bantuan (@ValltzID)",
        },
      },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || "Server error" });
  }
});

// ── SAVE SETTINGS (NO HARDCODE) ──────────────────────────────────────────
router.post("/settings", async (req: Request, res: Response) => {
  try {
    const { shopeepay, gopay, webhook, general, branding } = req.body;

    const upsertConfig = async (key: string, value: string) => {
      await db
        .insert(pgProviderConfigsTable)
        .values({ key, value })
        .onConflictDoUpdate({
          target: pgProviderConfigsTable.key,
          set: { value, updatedAt: new Date() },
        });
    };

    if (shopeepay) {
      if (typeof shopeepay.enabled === "boolean") {
        await upsertConfig("shopeepay_enabled", shopeepay.enabled ? "true" : "false");
      }
      if (shopeepay.gateway_url !== undefined) {
        await upsertConfig("shopeepay_gateway_url", String(shopeepay.gateway_url).trim());
      }
      if (shopeepay.api_key !== undefined) {
        await upsertConfig("shopeepay_api_key", String(shopeepay.api_key).trim());
      }
      if (shopeepay.static_qris !== undefined) {
        await upsertConfig("shopeepay_static_qris", String(shopeepay.static_qris).trim());
      }
    }

    if (gopay) {
      if (typeof gopay.enabled === "boolean") {
        await upsertConfig("gopay_enabled", gopay.enabled ? "true" : "false");
      }
      if (gopay.static_qris !== undefined) {
        await upsertConfig("gopay_static_qris", String(gopay.static_qris).trim());
      }
      if (gopay.merchant_id !== undefined) {
        await upsertConfig("gopay_merchant_id", String(gopay.merchant_id).trim());
      }
      if (gopay.gobiz_token !== undefined) {
        await upsertConfig("gopay_gobiz_token", String(gopay.gobiz_token).trim());
      }
      if (gopay.relay_url !== undefined) {
        await upsertConfig("gopay_relay_url", String(gopay.relay_url).trim());
      }
      if (gopay.api_key !== undefined) {
        await upsertConfig("gopay_api_key", String(gopay.api_key).trim());
      }
      if (gopay.webhook_secret !== undefined) {
        await upsertConfig("gopay_webhook_secret", String(gopay.webhook_secret).trim());
      }
    }

    if (webhook) {
      if (webhook.url !== undefined) {
        await upsertConfig("client_webhook_url", String(webhook.url).trim());
        await upsertConfig("default_callback_url", String(webhook.url).trim());
      }
      if (webhook.secret !== undefined) {
        await upsertConfig("client_webhook_secret", String(webhook.secret).trim());
      }
    }

    if (general) {
      if (general.admin_secret) {
        await upsertConfig("admin_secret", String(general.admin_secret).trim());
      }
      if (general.api_key) {
        await upsertConfig("api_key", String(general.api_key).trim());
      }
      if (general.default_callback_url) {
        await upsertConfig("default_callback_url", String(general.default_callback_url).trim());
        await upsertConfig("client_webhook_url", String(general.default_callback_url).trim());
      }
      if (general.qris_expiry_minutes) {
        await upsertConfig("qris_expiry_minutes", String(general.qris_expiry_minutes));
      }
    }

    if (branding) {
      if (branding.app_name !== undefined) {
        await upsertConfig("app_name", String(branding.app_name).trim());
      }
      if (branding.app_tagline !== undefined) {
        await upsertConfig("app_tagline", String(branding.app_tagline).trim());
      }
      if (branding.app_logo_url !== undefined) {
        await upsertConfig("app_logo_url", String(branding.app_logo_url).trim());
      }
      if (branding.app_favicon_url !== undefined) {
        await upsertConfig("app_favicon_url", String(branding.app_favicon_url).trim());
      }
      if (branding.app_footer_text !== undefined) {
        await upsertConfig("app_footer_text", String(branding.app_footer_text).trim());
      }
      if (branding.theme_color !== undefined) {
        await upsertConfig("app_theme_color", String(branding.theme_color).trim());
      }
      if (branding.cs_telegram_enabled !== undefined) {
        await upsertConfig("cs_telegram_enabled", branding.cs_telegram_enabled ? "true" : "false");
      }
      if (branding.cs_telegram_username !== undefined) {
        await upsertConfig("cs_telegram_username", String(branding.cs_telegram_username).trim().replace(/^@/, ""));
      }
      if (branding.cs_telegram_label !== undefined) {
        await upsertConfig("cs_telegram_label", String(branding.cs_telegram_label).trim());
      }
    }

    logger.info("admin", "Pengaturan sistem & Webhook berhasil diperbarui oleh Administrator.");

    res.json({ success: true, message: "Pengaturan berhasil disimpan dan langsung aktif!" });
  } catch (err: any) {
    logger.error("admin", `Gagal simpan pengaturan: ${err?.message}`, err);
    res.status(500).json({ success: false, error: err?.message || "Server error" });
  }
});

// ── TEST DISPATCH CLIENT WEBHOOK ──────────────────────────────────────────
router.post("/webhooks/test", async (req: Request, res: Response) => {
  try {
    const { url, secret, apiKey, provider = "shopeepay" } = req.body;
    if (!url || typeof url !== "string" || !url.startsWith("http")) {
      res.status(400).json({ success: false, error: "URL webhook tujuan tidak valid (harus diawali http:// atau https://)." });
      return;
    }

    const testPayload = {
      event: "payment.test",
      order_id: `TEST-ORD-${Date.now().toString().slice(-6)}`,
      transaction_id: 99999,
      provider: String(provider),
      amount: 10000,
      total_payment: 10000,
      status: "paid",
      paid_at: new Date().toISOString(),
      issuer: String(provider).toUpperCase(),
      test: true,
      timestamp: Date.now(),
    };

    let clientApiKey = apiKey || process.env.API_KEY || "pg_live_wabot_master_2026";
    let webhookSecret = secret;
    try {
      const configs = await db
        .select({ key: pgProviderConfigsTable.key, value: pgProviderConfigsTable.value })
        .from(pgProviderConfigsTable);
      const cfgMap = Object.fromEntries(configs.map(c => [c.key, c.value]));
      if (!apiKey && cfgMap["client_api_key"]) clientApiKey = cfgMap["client_api_key"];
      if (!webhookSecret) webhookSecret = cfgMap["client_webhook_secret"] || cfgMap["webhook_secret"] || "revd_secret_2026";
    } catch {}

    const result = await dispatchWebhook({
      url,
      secret: webhookSecret || "",
      apiKey: clientApiKey,
      payload: testPayload,
      provider: `test:${provider}`,
      orderId: testPayload.order_id,
      transactionId: 99999,
    });

    const statusCode = result.statusCode;
    const latencyMs = result.latencyMs ?? 0;
    const responseBody = result.responseBody;
    const errorMsg = result.error || (result.success ? undefined : (statusCode ? `HTTP ${statusCode}` : "Timeout / unreachable"));

    res.json({
      success: result.success,
      data: {
        statusCode,
        latencyMs,
        responseBody,
        error: errorMsg,
      },
      statusCode,
      status_code: statusCode,
      latencyMs,
      latency_ms: latencyMs,
      responseBody,
      response_body: responseBody,
      error: errorMsg,
      message: result.success
        ? `Berhasil mengirim webhook ke ${url} (HTTP ${statusCode} dalam ${latencyMs}ms)`
        : `Gagal mengirim webhook ke ${url}: ${errorMsg}`,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || "Server error" });
  }
});

// ── GET SYSTEM & ERROR LOGS ──────────────────────────────────────────────
router.get("/logs", async (req: Request, res: Response) => {
  try {
    const page = Math.max(1, parseInt((req.query.page as string) || "1", 10));
    const limit = Math.min(100, Math.max(1, parseInt((req.query.limit as string) || "30", 10)));
    const offset = (page - 1) * limit;

    const levelFilter = req.query.level as string;
    const sourceFilter = req.query.source as string;
    const search = req.query.search as string;

    const conditions: any[] = [];
    if (levelFilter && levelFilter !== "all") {
      conditions.push(eq(pgSystemLogsTable.level, levelFilter.toUpperCase()));
    }
    if (sourceFilter && sourceFilter !== "all") {
      conditions.push(eq(pgSystemLogsTable.source, sourceFilter.toLowerCase()));
    }
    if (search && search.trim()) {
      const q = `%${search.trim()}%`;
      conditions.push(
        or(
          ilike(pgSystemLogsTable.message, q),
          ilike(pgSystemLogsTable.details, q),
          ilike(pgSystemLogsTable.source, q)
        )
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [countRes] = await db
      .select({ count: sql<number>`cast(count(*) as integer)` })
      .from(pgSystemLogsTable)
      .where(whereClause);

    const total = countRes?.count || 0;

    const rows = await db
      .select()
      .from(pgSystemLogsTable)
      .where(whereClause)
      .orderBy(desc(pgSystemLogsTable.createdAt))
      .limit(limit)
      .offset(offset);

    res.json({
      success: true,
      data: {
        logs: rows,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit) || 1,
        },
      },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || "Server error" });
  }
});

// ── CLEAR SYSTEM LOGS ────────────────────────────────────────────────────
router.post("/logs/clear", async (_req: Request, res: Response) => {
  try {
    await db.delete(pgSystemLogsTable);
    logger.info("admin", "Log sistem berhasil dibersihkan oleh Administrator.");
    res.json({ success: true, message: "Semua log sistem berhasil dibersihkan." });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || "Server error" });
  }
});

// ── GET WEBHOOK LOGS ─────────────────────────────────────────────────────
router.get("/webhooks", async (req: Request, res: Response) => {
  try {
    const page = Math.max(1, parseInt((req.query.page as string) || "1", 10));
    const limit = Math.min(100, Math.max(1, parseInt((req.query.limit as string) || "20", 10)));
    const offset = (page - 1) * limit;

    const providerFilter = req.query.provider as string;
    const statusFilter = req.query.status as string;

    const conditions: any[] = [];
    if (providerFilter && providerFilter !== "all") {
      conditions.push(eq(pgWebhookEventsTable.provider, providerFilter));
    }
    if (statusFilter && statusFilter !== "all") {
      conditions.push(eq(pgWebhookEventsTable.status, statusFilter));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [countRes] = await db
      .select({ count: sql<number>`cast(count(*) as integer)` })
      .from(pgWebhookEventsTable)
      .where(whereClause);

    const total = countRes?.count || 0;

    const rows = await db
      .select()
      .from(pgWebhookEventsTable)
      .where(whereClause)
      .orderBy(desc(pgWebhookEventsTable.createdAt))
      .limit(limit)
      .offset(offset);

    res.json({
      success: true,
      data: {
        webhooks: rows,
        events: rows,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit) || 1,
        },
      },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || "Server error" });
  }
});

// ── RESEND / RETRY WEBHOOK EVENT ──────────────────────────────────────────
router.post("/webhooks/:id/resend", async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id as string, 10);
    if (isNaN(id)) {
      res.status(400).json({ success: false, error: "ID webhook tidak valid." });
      return;
    }

    const [wh] = await db
      .select()
      .from(pgWebhookEventsTable)
      .where(eq(pgWebhookEventsTable.id, id));

    if (!wh) {
      res.status(404).json({ success: false, error: "Event webhook tidak ditemukan." });
      return;
    }

    let targetUrl = "";
    let apiKey = "";

    // Cek dari transaksi terkait bila ada
    if (wh.transactionId) {
      const [tx] = await db
        .select()
        .from(pgTransactionsTable)
        .where(eq(pgTransactionsTable.id, wh.transactionId));
      if (tx?.callbackUrl) targetUrl = tx.callbackUrl;
      if (tx?.clientId) {
        const [c] = await db
          .select({ apiKey: pgApiClientsTable.apiKey })
          .from(pgApiClientsTable)
          .where(eq(pgApiClientsTable.id, tx.clientId));
        if (c?.apiKey) apiKey = c.apiKey;
      }
    }

    if (!targetUrl) {
      const [cfgUrl] = await db
        .select({ value: pgProviderConfigsTable.value })
        .from(pgProviderConfigsTable)
        .where(eq(pgProviderConfigsTable.key, "client_webhook_url"));
      targetUrl = cfgUrl?.value || "";
    }

    if (!targetUrl) {
      res.status(400).json({ success: false, error: "Tidak ada target webhook URL yang terdaftar." });
      return;
    }

    const [cfgSecret] = await db
      .select({ value: pgProviderConfigsTable.value })
      .from(pgProviderConfigsTable)
      .where(eq(pgProviderConfigsTable.key, "client_webhook_secret"));
    const secret = cfgSecret?.value || "revd_secret_2026";

    if (!apiKey) {
      const [clientCfg] = await db
        .select({ value: pgProviderConfigsTable.value })
        .from(pgProviderConfigsTable)
        .where(eq(pgProviderConfigsTable.key, "client_api_key"));
      apiKey = clientCfg?.value || process.env.API_KEY || "pg_live_wabot_master_2026";
    }

    let payload: any;
    try {
      payload = JSON.parse(wh.rawPayload);
    } catch {
      payload = wh.rawPayload;
    }

    const result = await dispatchWebhook({
      url: targetUrl,
      secret,
      apiKey,
      payload,
      provider: wh.provider.replace(/^outbound:/, ""),
      orderId: wh.orderId || undefined,
      transactionId: wh.transactionId || undefined,
    });

    if (result.success) {
      await db
        .update(pgWebhookEventsTable)
        .set({ status: "delivered", clientNotified: true, errorMessage: null })
        .where(eq(pgWebhookEventsTable.id, wh.id));
    } else {
      await db
        .update(pgWebhookEventsTable)
        .set({ status: "failed", clientNotified: false, errorMessage: `HTTP ${result.statusCode}: ${result.responseBody?.slice(0, 300) || result.error || "Gagal"}` })
        .where(eq(pgWebhookEventsTable.id, wh.id));
    }

    res.json({
      success: result.success,
      statusCode: result.statusCode,
      message: result.success ? "Webhook berhasil dikirim ulang!" : `Gagal: ${result.error || `HTTP ${result.statusCode}`}`,
      data: result,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || "Server error" });
  }
});

// ── GET REGISTERED CLIENT APPS (MULTI-SERVER / REMOTE HOSTS) ──────────────
router.get("/clients", async (req: Request, res: Response) => {
  try {
    const clients = await db
      .select()
      .from(pgApiClientsTable)
      .orderBy(desc(pgApiClientsTable.createdAt));

    // Also get master key info
    const masterKey = process.env.API_KEY || "pg_live_revd_master";

    const host = req.get("x-forwarded-host") || req.get("host") || "127.0.0.1:7150";
    const proto = req.get("x-forwarded-proto") || req.protocol || "http";
    const requestOrigin = `${proto}://${host}`;

    res.json({
      success: true,
      data: {
        masterKey,
        clients,
        serverUrl: process.env.PUBLIC_URL || requestOrigin,
      },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || "Server error" });
  }
});

// ── CREATE NEW CLIENT APP / SERVER ─────────────────────────────────────────
router.post("/clients", async (req: Request, res: Response) => {
  try {
    const { name, webhookUrl, customApiKey } = req.body as {
      name?: string;
      webhookUrl?: string;
      customApiKey?: string;
    };

    if (!name || name.trim().length === 0) {
      res.status(400).json({ success: false, error: "Nama aplikasi / server wajib diisi" });
      return;
    }

    const clientId = `client_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const apiKey = customApiKey && customApiKey.trim().length > 0
      ? customApiKey.trim()
      : `pg_live_${crypto.randomBytes(16).toString("hex")}`;

    const [inserted] = await db
      .insert(pgApiClientsTable)
      .values({
        id: clientId,
        name: name.trim(),
        apiKey,
        webhookUrl: webhookUrl?.trim() || null,
        isActive: true,
      })
      .returning();

    logger.info("admin", `Client aplikasi / remote server baru ditambahkan: ${name.trim()}`, { clientId, apiKeyPrefix: apiKey.slice(0, 10) });

    res.json({
      success: true,
      message: `Aplikasi ${name.trim()} berhasil didaftarkan.`,
      data: inserted,
    });
  } catch (err: any) {
    logger.error("admin", `Gagal mendaftarkan client aplikasi: ${err?.message}`, { error: String(err) });
    res.status(500).json({ success: false, error: err?.message || "Server error" });
  }
});

// ── TOGGLE CLIENT ACTIVE STATUS ────────────────────────────────────────────
router.post("/clients/:id/toggle", async (req: Request, res: Response) => {
  try {
    const clientId = String(req.params.id);
    const [existing] = await db
      .select()
      .from(pgApiClientsTable)
      .where(eq(pgApiClientsTable.id, clientId));

    if (!existing) {
      res.status(404).json({ success: false, error: "Aplikasi klien tidak ditemukan" });
      return;
    }

    const newStatus = !existing.isActive;
    await db
      .update(pgApiClientsTable)
      .set({ isActive: newStatus })
      .where(eq(pgApiClientsTable.id, clientId));

    logger.info("admin", `Status client ${existing.name} diubah menjadi: ${newStatus ? "Aktif" : "Nonaktif"}`);

    res.json({
      success: true,
      message: `Status aplikasi ${existing.name} diubah menjadi ${newStatus ? "Aktif" : "Nonaktif"}.`,
      isActive: newStatus,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || "Server error" });
  }
});

// ── DELETE CLIENT APP ──────────────────────────────────────────────────────
router.delete("/clients/:id", async (req: Request, res: Response) => {
  try {
    const clientId = String(req.params.id);
    const [existing] = await db
      .select()
      .from(pgApiClientsTable)
      .where(eq(pgApiClientsTable.id, clientId));

    if (!existing) {
      res.status(404).json({ success: false, error: "Aplikasi klien tidak ditemukan" });
      return;
    }

    await db.delete(pgApiClientsTable).where(eq(pgApiClientsTable.id, clientId));
    logger.info("admin", `Client aplikasi ${existing.name} dihapus.`);

    res.json({
      success: true,
      message: `Aplikasi ${existing.name} berhasil dihapus.`,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || "Server error" });
  }
});

// ── SERVER & MULTI-HOST INFO ───────────────────────────────────────────────
router.get("/server-info", async (req: Request, res: Response) => {
  try {
    const [clientCount] = await db
      .select({ count: sql<number>`cast(count(*) as integer)` })
      .from(pgApiClientsTable);

    const host = req.get("x-forwarded-host") || req.get("host") || "127.0.0.1:7150";
    const proto = req.get("x-forwarded-proto") || req.protocol || "http";
    const requestOrigin = `${proto}://${host}`;

    res.json({
      success: true,
      data: {
        status: "online",
        domain: process.env.PUBLIC_URL || requestOrigin,
        internalPort: 7150,
        sslActive: proto === "https",
        masterApiKey: process.env.API_KEY || "pg_live_revd_master",
        webhookSignatureHeader: "x-callback-signature",
        totalRegisteredClients: Number(clientCount?.count || 0),
        firewallNote: "Hanya port 443 (HTTPS Nginx) yang perlu terbuka ke internet. Port internal 7150 dan 4100 tetap terlindungi.",
      },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || "Server error" });
  }
});

export default router;
