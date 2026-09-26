import { Router, type Request, type Response } from "express";
import crypto from "crypto";
import { db, pgTransactionsTable, pgProviderConfigsTable, pgApiClientsTable, eq, and, sql } from "../db/index.js";
import { ShopeePayProvider } from "../providers/shopeepay.js";
import { GoPayProvider } from "../providers/gopay.js";
import { logger } from "../lib/logger.js";
import { dispatchPaymentSettled } from "./webhooks.js";
import { liveEvents } from "../lib/events.js";

const router = Router();

async function isProviderEnabled(provider: string): Promise<boolean> {
  try {
    const key = `${provider.toLowerCase()}_enabled`;
    const [row] = await db
      .select({ value: pgProviderConfigsTable.value })
      .from(pgProviderConfigsTable)
      .where(eq(pgProviderConfigsTable.key, key));

    if (!row) {
      // Default: shopeepay aktif, gopay nonaktif sampai diaktifkan di pengaturan
      return provider === "shopeepay";
    }
    return row.value === "true";
  } catch {
    return true;
  }
}

async function getQrisExpiryMinutes(): Promise<number> {
  try {
    const [row] = await db
      .select({ value: pgProviderConfigsTable.value })
      .from(pgProviderConfigsTable)
      .where(eq(pgProviderConfigsTable.key, "qris_expiry_minutes"));
    return parseInt(row?.value || "5", 10) || 5;
  } catch {
    return 5;
  }
}

// Middleware: Otentikasi API Key untuk Client Apps (revdwabot dll)
async function authenticateClient(req: Request, res: Response, next: Function) {
  const apiKey = (req.headers["x-api-key"] as string) || (req.query.api_key as string);
  const masterKey = process.env.API_KEY || "pg_live_revd_master";

  // Constant-time comparison against master key
  let validKey = false;
  if (apiKey && apiKey.length === masterKey.length) {
    try {
      validKey = crypto.timingSafeEqual(Buffer.from(apiKey), Buffer.from(masterKey));
    } catch { validKey = false; }
  }

  // Cek dari tabel registered clients (multi-server / client apps)
  if (!validKey && apiKey) {
    const [clientRow] = await db
      .select()
      .from(pgApiClientsTable)
      .where(and(eq(pgApiClientsTable.apiKey, apiKey), eq(pgApiClientsTable.isActive, true)));
    if (clientRow) {
      validKey = true;
      (req as any).apiClient = clientRow;
    }
  }

  if (!apiKey || !validKey) {
    logger.warn("api", "Permintaan ditolak: API Key tidak valid", { ip: req.ip, keyPrefix: apiKey?.slice(0, 8) });
    res.status(401).json({ success: false, error: "Invalid or missing X-API-Key" });
    return;
  }
  next();
}

// ── CREATE DYNAMIC QRIS (UNIVERSAL CONTRACT) ──────────────────────────────
router.post("/payments/create-qris", authenticateClient, async (req: Request, res: Response) => {
  const ip = (req.headers["x-forwarded-for"] as string) || req.socket.remoteAddress || "";
  try {
    const {
      order_id,
      amount,
      provider = "auto",
      customer_name,
      customer_phone,
      callback_url,
      client_id = "revdwabot",
      expires_in_minutes,
    } = req.body;

    const numAmount = Number(amount);
    if (!order_id || isNaN(numAmount) || numAmount <= 0) {
      res.status(400).json({ success: false, error: "Valid order_id and amount are required." });
      return;
    }

    const defaultExpiry = await getQrisExpiryMinutes();
    const effectiveExpiresInMinutes = expires_in_minutes !== undefined && !isNaN(Number(expires_in_minutes)) && Number(expires_in_minutes) > 0
      ? Number(expires_in_minutes)
      : defaultExpiry;

    const shopeeActive = await isProviderEnabled("shopeepay");
    const gopayActive = await isProviderEnabled("gopay");

    // Tentukan provider
    let targetProvider = provider.toLowerCase();
    if (targetProvider === "auto") {
      if (shopeeActive) {
        targetProvider = "shopeepay";
      } else if (gopayActive) {
        targetProvider = "gopay";
      } else {
        res.status(503).json({
          success: false,
          error: "Semua gateway pembayaran (ShopeePay & GoPay) sedang dinonaktifkan oleh administrator.",
        });
        return;
      }
    } else {
      // Cek apakah provider yang diminta aktif
      const isTargetActive = targetProvider === "gopay" ? gopayActive : shopeeActive;
      if (!isTargetActive) {
        res.status(403).json({
          success: false,
          error: `Metode pembayaran ${targetProvider.toUpperCase()} sedang dinonaktifkan di sistem.`,
        });
        return;
      }
    }

    let qrisString = "";
    let qrUrl = "";
    let providerTxId = "";

    if (targetProvider === "shopeepay") {
      const qrisResult = await ShopeePayProvider.createQris(numAmount, String(order_id));
      qrisString = qrisResult.qrisString;
      qrUrl = qrisResult.qrUrl || "";
    } else {
      const qrisResult = await GoPayProvider.createQris(numAmount, String(order_id));
      qrisString = qrisResult.qrisString;
      qrUrl = qrisResult.qrUrl || "";
      providerTxId = qrisResult.transactionId;
    }

    const expiresAt = new Date(Date.now() + effectiveExpiresInMinutes * 60 * 1000);

    // Simpan ke database pg_transactions
    const [inserted] = await db
      .insert(pgTransactionsTable)
      .values({
        orderId: String(order_id),
        clientId: String(client_id),
        provider: targetProvider,
        amount: String(numAmount),
        fee: "0",
        totalAmount: String(numAmount),
        status: "pending",
        qrisString,
        qrUrl,
        customerName: customer_name || null,
        customerPhone: customer_phone || null,
        callbackUrl: callback_url || null,
        providerTxId: providerTxId || null,
        expiresAt,
      })
      .returning();

    logger.info("api", `QRIS Dibuat: #${inserted.id} [${targetProvider.toUpperCase()}] Rp ${numAmount} - Order: ${order_id} (Exp: ${effectiveExpiresInMinutes}m)`);

    liveEvents.broadcast("transaction_created", {
      id: inserted.id,
      orderId: inserted.orderId,
      amount: Number(inserted.amount),
      provider: inserted.provider,
      status: inserted.status,
      customerName: inserted.customerName,
      createdAt: inserted.createdAt,
    });

    res.json({
      success: true,
      data: {
        transaction_id: inserted.id,
        order_id: inserted.orderId,
        provider: inserted.provider,
        amount: Number(inserted.amount),
        total_payment: Number(inserted.totalAmount),
        qris_string: inserted.qrisString,
        qr_url: inserted.qrUrl,
        status: inserted.status,
        expires_at: inserted.expiresAt?.toISOString(),
        expires_in_minutes: effectiveExpiresInMinutes,
      },
    });
  } catch (err: any) {
    logger.error("api", `Gagal generate QRIS: ${err?.message}`, err, ip);
    res.status(500).json({ success: false, error: err?.message || "Gagal membuat transaksi QRIS" });
  }
});

// Helper untuk mencari transaksi dengan prioritas orderId guna menghindari tabrakan ID numerik
async function findTransactionByIdentifier(identifier: string) {
  const [byOrder] = await db
    .select()
    .from(pgTransactionsTable)
    .where(eq(pgTransactionsTable.orderId, String(identifier)));
  if (byOrder) return byOrder;

  const numId = parseInt(String(identifier), 10);
  if (!isNaN(numId) && String(numId) === String(identifier)) {
    const [byId] = await db
      .select()
      .from(pgTransactionsTable)
      .where(eq(pgTransactionsTable.id, numId));
    if (byId) return byId;
  }
  return null;
}

// ── BRANDING CONFIG (PUBLIC ALIAS) ───────────────────────────────────────
router.get("/branding", async (_req: Request, res: Response) => {
  try {
    const rows = await db.select().from(pgProviderConfigsTable);
    const cfg: Record<string, string> = {};
    rows.forEach((r) => (cfg[r.key] = r.value));
    res.json({
      success: true,
      data: {
        app_name: cfg["app_name"] || "REVD PAYMENT",
        app_tagline: cfg["app_tagline"] || "Central Payment Gateway Hub",
        app_logo_url: cfg["app_logo_url"] || "",
        app_favicon_url: cfg["app_favicon_url"] || "",
        app_footer_text: cfg["app_footer_text"] || "© 2026 REVD PAYMENT. All rights reserved.",
        theme_color: cfg["app_theme_color"] || "emerald",
      },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || "Server error" });
  }
});

// ── GET PAYMENT STATUS ───────────────────────────────────────────────────
router.get("/payments/:id/status", authenticateClient, async (req: Request, res: Response) => {
  try {
    const rawId = String(req.params.id);
    const tx = await findTransactionByIdentifier(rawId);

    if (!tx) {
      res.status(404).json({ success: false, error: "Transaction not found" });
      return;
    }

    res.json({
      success: true,
      data: {
        transaction_id: tx.id,
        order_id: tx.orderId,
        provider: tx.provider,
        amount: Number(tx.amount),
        status: tx.status,
        paid: tx.status === "paid",
        paid_at: tx.paidAt?.toISOString() ?? null,
        expires_at: tx.expiresAt?.toISOString() ?? null,
      },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || "Server error" });
  }
});

// ── GET PAYMENT CHECK ALIAS (FOR INTEGRATION COMPATIBILITY) ──────────────
router.get("/payments/check/:id", authenticateClient, async (req: Request, res: Response) => {
  try {
    const rawId = String(req.params.id);
    const tx = await findTransactionByIdentifier(rawId);

    if (!tx) {
      res.status(404).json({ success: false, error: "Transaction not found" });
      return;
    }

    res.json({
      success: true,
      data: {
        transaction_id: tx.id,
        order_id: tx.orderId,
        provider: tx.provider,
        amount: Number(tx.amount),
        status: tx.status,
        paid: tx.status === "paid",
        paid_at: tx.paidAt?.toISOString() ?? null,
        expires_at: tx.expiresAt?.toISOString() ?? null,
      },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || "Server error" });
  }
});

// ── CLIENT TRIGGERED STATUS CHECK (POLLED) ───────────────────────────────
router.post("/payments/check", authenticateClient, async (req: Request, res: Response) => {
  const ip = (req.headers["x-forwarded-for"] as string) || req.socket.remoteAddress || "";
  try {
    const { order_id, transaction_id } = req.body;
    const identifier = transaction_id || order_id;

    if (!identifier) {
      res.status(400).json({ success: false, error: "order_id or transaction_id required" });
      return;
    }

    const tx = await findTransactionByIdentifier(String(identifier));

    if (!tx) {
      res.status(404).json({ success: false, error: "Transaction not found" });
      return;
    }

    if (tx.status === "paid") {
      res.json({
        success: true,
        paid: true,
        status: "paid",
        paid_at: tx.paidAt?.toISOString(),
      });
      return;
    }

    // Query provider langsung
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
          logger.info("shopeepay", `Transaksi #${tx.id} LUNAS via checkPayment: Rp ${tx.amount} (${tx.orderId})`);

          liveEvents.broadcast("transaction_paid", {
            id: updated.id,
            orderId: updated.orderId,
            amount: Number(updated.amount),
            provider: updated.provider,
            paidAt: updated.paidAt,
          });

          await dispatchPaymentSettled({
            ...tx,
            status: "paid",
            paidAt,
            providerTxId: shopeeRes.transactionId || tx.providerTxId,
            issuer: shopeeRes.issuer || "ShopeePay",
          });
        }

        res.json({
          success: true,
          paid: true,
          status: "paid",
          paid_at: paidAt.toISOString(),
        });
        return;
      }
    } else if (tx.provider === "gopay") {
      const gopayRes = await GoPayProvider.checkPayment(tx.providerTxId || String(tx.id), tx.orderId, Number(tx.amount));
      if (gopayRes.paid) {
        const paidAt = gopayRes.paidAt ? new Date(gopayRes.paidAt) : new Date();
        const [updated] = await db
          .update(pgTransactionsTable)
          .set({
            status: "paid",
            paidAt,
            issuer: gopayRes.issuer || "GoPay",
          })
          .where(and(eq(pgTransactionsTable.id, tx.id), eq(pgTransactionsTable.status, "pending")))
          .returning();

        if (updated) {
          logger.info("gopay", `Transaksi #${tx.id} LUNAS via checkPayment: Rp ${tx.amount} (${tx.orderId})`);

          await dispatchPaymentSettled({
            ...tx,
            status: "paid",
            paidAt,
            issuer: gopayRes.issuer || "GoPay",
          });
        }

        res.json({
          success: true,
          paid: true,
          status: "paid",
          paid_at: paidAt.toISOString(),
        });
        return;
      }
    }

    res.json({
      success: true,
      paid: false,
      status: tx.status,
    });
  } catch (err: any) {
    logger.error("api", `Check payment error: ${err?.message}`, err, ip);
    res.status(500).json({ success: false, error: err?.message || "Server error" });
  }
});

export default router;
