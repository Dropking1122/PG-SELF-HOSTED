import { createHmac } from "crypto";
import { db, pgWebhookEventsTable } from "../db/index.js";
import { logError, logInfo } from "./logger.js";

export interface WebhookDispatchOptions {
  url: string;
  secret?: string;
  apiKey?: string;
  payload: any;
  provider?: string;
  orderId?: string;
  transactionId?: number;
}

export interface WebhookDispatchResult {
  success: boolean;
  statusCode?: number;
  responseBody?: string;
  latencyMs: number;
  error?: string;
}

export async function dispatchWebhook(options: WebhookDispatchOptions): Promise<WebhookDispatchResult> {
  const { url, secret, apiKey, payload, provider = "system", orderId, transactionId } = options;
  const startTime = Date.now();

  const payloadString = typeof payload === "string" ? payload : JSON.stringify(payload);
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "User-Agent": "REVD-Payment-Gateway/1.0",
    "X-Timestamp": String(Date.now()),
  };

  // Sertakan identitas otentikasi lengkap (x-api-key, Authorization, X-Webhook-Secret, X-Signature)
  if (apiKey) {
    headers["x-api-key"] = apiKey;
    headers["Authorization"] = `Bearer ${apiKey}`;
  }

  if (secret) {
    const signature = createHmac("sha256", secret).update(payloadString).digest("hex");
    headers["X-Signature"] = signature;
    headers["X-Webhook-Secret"] = secret;
    if (!headers["x-api-key"]) {
      headers["x-api-key"] = secret;
    }
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);

    const res = await fetch(url, {
      method: "POST",
      headers,
      body: payloadString,
      signal: controller.signal,
    });

    clearTimeout(timeout);
    const latencyMs = Date.now() - startTime;
    const responseText = await res.text();

    const isSuccess = res.status >= 200 && res.status < 300;

    // Log to pgWebhookEventsTable
    try {
      await db.insert(pgWebhookEventsTable).values({
        provider: `outbound:${provider}`,
        orderId: orderId || null,
        transactionId: transactionId || null,
        rawPayload: payloadString,
        headers: JSON.stringify(headers),
        status: isSuccess ? "delivered" : "failed",
        errorMessage: isSuccess ? null : `HTTP ${res.status}: ${responseText.slice(0, 300)}`,
        clientNotified: isSuccess,
      });
    } catch {}

    if (!isSuccess) {
      logError("webhook", `Pengiriman webhook ke ${url} gagal (HTTP ${res.status})`, {
        status: res.status,
        response: responseText.slice(0, 500),
      });
    }

    return {
      success: isSuccess,
      statusCode: res.status,
      responseBody: responseText.slice(0, 500),
      latencyMs,
    };
  } catch (err: any) {
    const latencyMs = Date.now() - startTime;
    logError("webhook", `Koneksi webhook ke ${url} gagal: ${err?.message}`, { error: err?.message });

    try {
      await db.insert(pgWebhookEventsTable).values({
        provider: `outbound:${provider}`,
        orderId: orderId || null,
        transactionId: transactionId || null,
        rawPayload: payloadString,
        headers: JSON.stringify(headers),
        status: "failed",
        errorMessage: err?.message || "Connection failed",
        clientNotified: false,
      });
    } catch {}

    return {
      success: false,
      latencyMs,
      error: err?.message || "Connection refused / timeout",
    };
  }
}
