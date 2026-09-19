import { Router, type Request, type Response } from "express";
import { db, pgTransactionsTable, pgWebhookEventsTable, pgProviderConfigsTable, pgApiClientsTable, eq, and } from "../db/index.js";
import { GoPayProvider } from "../providers/gopay.js";
import { dispatchWebhook } from "../lib/webhook-dispatcher.js";
import { logError, logInfo } from "../lib/logger.js";
import { liveEvents } from "../lib/events.js";

const router = Router();

async function getSetting(key: string, fallback = ""): Promise<string> {
  try {
    const [row] = await db
      .select({ value: pgProviderConfigsTable.value })
      .from(pgProviderConfigsTable)
      .where(eq(pgProviderConfigsTable.key, key));
    return row?.value ?? fallback;
  } catch {
    return fallback;
  }
}

export async function dispatchPaymentSettled(tx: any): Promise<void> {
  // Ambil URL callback tujuan
  let targetUrl = tx.callbackUrl;
  if (!targetUrl) {
    targetUrl = await getSetting("client_webhook_url");
  }
  if (!targetUrl) {
    targetUrl = await getSetting("default_callback_url");
  }

  if (!targetUrl || !targetUrl.startsWith("http")) {
    logInfo("webhook", `Transaksi #${tx.id} (${tx.orderId}) lunas, tetapi tidak ada client webhook URL yang diset.`);
    return;
  }

  const secret = (await getSetting("client_webhook_secret")) || (await getSetting("webhook_secret")) || "revd_secret_2026";

  // Dapatkan API Key yang sesuai untuk client / bot tujuan
  let apiKey = "";
  if (tx.clientId) {
    try {
      const [client] = await db
        .select({ apiKey: pgApiClientsTable.apiKey })
        .from(pgApiClientsTable)
        .where(eq(pgApiClientsTable.id, tx.clientId));
      if (client?.apiKey) apiKey = client.apiKey;
    } catch {}
  }
  if (!apiKey) {
    apiKey = (await getSetting("client_api_key")) || process.env.API_KEY || "pg_live_wabot_master_2026";
  }

  const payload = {
    event: "payment.success",
    order_id: tx.orderId,
    transaction_id: tx.id,
    provider: tx.provider,
    amount: Number(tx.amount),
    total_payment: Number(tx.totalPayment || tx.amount),
    status: "paid",
    paid_at: tx.paidAt ? new Date(tx.paidAt).toISOString() : new Date().toISOString(),
    issuer: tx.issuer || tx.provider,
  };

  logInfo("webhook", `Meneruskan notifikasi pembayaran #${tx.id} (${tx.orderId}) ke ${targetUrl}`);

  await dispatchWebhook({
    url: targetUrl,
    secret,
    apiKey,
    payload,
    provider: tx.provider,
    orderId: tx.orderId,
    transactionId: tx.id,
  });
}

async function logAndDispatch(
  provider: string,
  rawPayload: any,
  headers: any,
  ipAddress: string,
  extractOrder: (body: any) => { orderId?: string; txId?: string; amount?: number; isPaid: boolean }
) {
  let eventRecordId: number | null = null;
  try {
    const extracted = extractOrder(rawPayload);

    // 1. Simpan audit log inbound webhook
    const [eventRec] = await db
      .insert(pgWebhookEventsTable)
      .values({
        provider: `inbound:${provider}`,
        orderId: extracted.orderId || null,
        rawPayload: typeof rawPayload === "string" ? rawPayload : JSON.stringify(rawPayload),
        headers: JSON.stringify(headers || {}),
        status: extracted.isPaid ? "success" : "ignored",
        ipAddress,
      })
      .returning();

    eventRecordId = eventRec.id;

    liveEvents.broadcast("webhook_received", {
      id: eventRec.id,
      provider,
      status: eventRec.status,
      orderId: extracted.orderId,
    });

    if (!extracted.isPaid) {
      return { success: true, message: "Ignored (not paid)" };
    }

    // 2. Cari transaksi terkait di database
    let tx: any = null;
    if (extracted.orderId) {
      const [found] = await db
        .select()
        .from(pgTransactionsTable)
        .where(eq(pgTransactionsTable.orderId, extracted.orderId));
      tx = found;
    } else if (extracted.txId) {
      const [found] = await db
        .select()
        .from(pgTransactionsTable)
        .where(eq(pgTransactionsTable.providerTxId, extracted.txId));
      tx = found;
    }

    if (tx) {
      const paidAt = new Date();
      const [updated] = await db
        .update(pgTransactionsTable)
        .set({
          status: "paid",
          paidAt,
        })
        .where(and(eq(pgTransactionsTable.id, tx.id), eq(pgTransactionsTable.status, "pending")))
        .returning();

      if (eventRecordId) {
        await db
          .update(pgWebhookEventsTable)
          .set({ transactionId: tx.id })
          .where(eq(pgWebhookEventsTable.id, eventRecordId));
      }

      // 3. Hanya teruskan ke klien jika status berhasil diubah dari pending -> paid
      if (updated) {
        liveEvents.broadcast("transaction_paid", {
          id: tx.id,
          orderId: tx.orderId,
          amount: Number(tx.amount),
          provider,
          paidAt,
        });
        await dispatchPaymentSettled({ ...tx, paidAt, status: "paid" });
      } else {
        logInfo("webhook", `Transaksi #${tx.id} (${tx.orderId}) sudah lunas sebelumnya, webhook diabaikan untuk mencegah duplikasi.`);
      }
    }

    return { success: true, message: "Webhook processed & forwarded" };
  } catch (err: any) {
    if (eventRecordId) {
      await db
        .update(pgWebhookEventsTable)
        .set({ status: "failed", errorMessage: err?.message })
        .where(eq(pgWebhookEventsTable.id, eventRecordId));
    }
    logError("webhook", `Inbound webhook error (${provider}): ${err?.message}`);
    throw err;
  }
}

// ── Inbound Webhook ShopeePay ─────────────────────────────────────────────
router.post("/shopeepay", async (req: Request, res: Response) => {
  // IP restriction: only allow local Shopee daemon (never from external reverse proxy)
  const isLoopback = (ip: string) =>
    ip === "127.0.0.1" || ip === "::1" || ip === "::ffff:127.0.0.1";

  const clientIp = req.ip || req.socket.remoteAddress || "";
  const forwardedFor = req.headers["x-forwarded-for"];

  const hasExternalForward =
    forwardedFor &&
    (typeof forwardedFor === "string"
      ? !forwardedFor.split(",").map((s) => s.trim()).every(isLoopback)
      : true);

  if (!isLoopback(clientIp) || hasExternalForward) {
    logError("shopeepay", `Inbound webhook rejected from non-local IP: ${clientIp} (Forwarded: ${forwardedFor})`);
    res.status(403).json({ success: false, error: "Forbidden: only local requests allowed" });
    return;
  }
  try {
    const result = await logAndDispatch(
      "shopeepay",
      req.body,
      req.headers,
      req.ip || "127.0.0.1",
      (body) => {
        const orderId = body.order_id || body.order_sn || body.reference_id;
        const txId = body.transaction_id || body.displayTransactionId;
        const amount = Number(body.amount);
        const status = (body.status || body.transaction_status || "paid").toLowerCase();
        const isPaid = status === "paid" || status === "success" || status === "completed";
        return { orderId, txId, amount, isPaid };
      }
    );
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message });
  }
});

// ── Inbound Webhook GoPay (Direct Internal) ───────────────────────────────
router.post("/gopay", async (req: Request, res: Response) => {
  try {
    const signature = (req.headers["x-signature"] || req.headers["x-hub-signature"]) as string;
    const webhookSecret = await GoPayProvider.getWebhookSecret();

    if (webhookSecret) {
      if (!signature) {
        logError("gopay", "Inbound GoPay webhook rejected: missing signature header");
        res.status(401).json({ success: false, error: "Missing signature" });
        return;
      }
      const isValid = GoPayProvider.verifyWebhookSignature(req.body, signature, webhookSecret);
      if (!isValid) {
        logError("gopay", "Inbound GoPay webhook signature invalid!");
        res.status(401).json({ success: false, error: "Invalid signature" });
        return;
      }
    }

    const result = await logAndDispatch(
      "gopay",
      req.body,
      req.headers,
      req.ip || "127.0.0.1",
      (body) => {
        const orderId = body.order_id || body.orderId || body.reference_id;
        const txId = body.transaction_id || body.transactionId;
        const amount = Number(body.gross_amount || body.amount);
        const status = (body.transaction_status || body.status || "settlement").toLowerCase();
        const isPaid =
          status === "settlement" ||
          status === "capture" ||
          status === "paid" ||
          status === "success";
        return { orderId, txId, amount, isPaid };
      }
    );
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message });
  }
});

export default router;
