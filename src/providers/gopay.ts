import dotenv from "dotenv";
import { db, pgProviderConfigsTable, eq } from "../db/index.js";
import { generateDynamicQRIS } from "../lib/emvco.js";
import { logError, logInfo, logWarn } from "../lib/logger.js";
import { createHmac, timingSafeEqual } from "crypto";

dotenv.config();

async function getConfig(key: string, envFallback?: string): Promise<string> {
  try {
    const [row] = await db
      .select({ value: pgProviderConfigsTable.value })
      .from(pgProviderConfigsTable)
      .where(eq(pgProviderConfigsTable.key, key));
    return row?.value ?? envFallback ?? "";
  } catch {
    return envFallback ?? "";
  }
}

export class GoPayProvider {
  /**
   * Mengambil QRIS Statis GoPay dari database konfigurasi
   */
  static async getStaticQris(): Promise<string> {
    const qris = await getConfig("gopay_static_qris", process.env.GOPAY_QRIS_STATIC || "");
    if (!qris) {
      // Fallback ke QRIS umum/Shopee jika gopay_static_qris belum diatur terpisah
      return await getConfig("shopeepay_static_qris", process.env.QRIS_STATIC || "");
    }
    return qris;
  }

  /**
   * Mengambil URL relay internal (jika ada relay bot lokal, misal port 4001)
   */
  static async getRelayUrl(): Promise<string> {
    return await getConfig("gopay_relay_url", process.env.GOPAY_RELAY_URL || "");
  }

  static async getBaseUrl(): Promise<string> {
    return await this.getRelayUrl();
  }

  static async getApiKey(): Promise<string> {
    return await getConfig("gopay_api_key", "");
  }

  static async testConnection(): Promise<{ ok: boolean; message: string }> {
    const staticQris = await this.getStaticQris();
    const gobizToken = await this.getGoBizToken();
    const merchantId = await this.getMerchantId();
    const relayUrl = await this.getRelayUrl();

    if (gobizToken && merchantId) {
      try {
        const res = await fetch(`https://api.gobiz.co.id/plutus/api/v1/wallets/balance?currency=IDR&id=${merchantId}`, {
          headers: { Authorization: `Bearer ${gobizToken}` },
          signal: AbortSignal.timeout(6000),
        });
        if (res.ok) {
          return { ok: true, message: "Koneksi ke API Resmi GoBiz berhasil (Token valid)" };
        }
      } catch (err: any) {
        return { ok: false, message: `GoBiz Direct API error: ${err?.message}` };
      }
    }

    if (relayUrl) {
      try {
        const res = await fetch(`${relayUrl.replace(/\/+$/, "")}/health`, { signal: AbortSignal.timeout(5000) });
        if (res.ok) {
          return { ok: true, message: `Koneksi ke relay internal ${relayUrl} berhasil` };
        }
      } catch (err: any) {
        return { ok: false, message: `Koneksi ke relay internal gagal: ${err?.message}` };
      }
    }

    if (staticQris && staticQris.startsWith("000201")) {
      return { ok: true, message: "Mesin Native Internal Dynamic QRIS siap (Template QRIS terkonfigurasi)" };
    }

    return { ok: false, message: "QRIS Statis GoPay belum dikonfigurasi di Pengaturan" };
  }

  /**
   * Mengambil GoBiz Access Token untuk direct API resmi GoBiz
   */
  static async getGoBizToken(): Promise<string> {
    return await getConfig("gopay_gobiz_token", process.env.GOBIZ_TOKEN || "");
  }

  /**
   * Mengambil GoBiz Merchant ID
   */
  static async getMerchantId(): Promise<string> {
    return await getConfig("gopay_merchant_id", process.env.GOBIZ_MERCHANT_ID || "");
  }

  /**
   * Mengambil Webhook Secret untuk verifikasi signature
   */
  static async getWebhookSecret(): Promise<string> {
    return await getConfig("gopay_webhook_secret", process.env.GOPAY_WEBHOOK_SECRET || "revd_gopay_secret");
  }

  /**
   * Generate Dynamic QRIS GoPay secara 100% Internal Native (In-Memory)
   * Tanpa gateway pihak ketiga (Zero Third-Party), direct-to-provider engine
   */
  static async createQris(
    amount: number,
    orderId: string
  ): Promise<{
    qrisString: string;
    transactionId: string;
    qrUrl?: string;
    checkoutUrl?: string;
  }> {
    const relayUrl = await this.getRelayUrl();

    // JIKA ADA RELAY LOKAL INTERNAL (misal daemon pribadi di server yang sama)
    if (relayUrl && relayUrl.startsWith("http")) {
      try {
        const apiKey = await getConfig("gopay_api_key", "");
        const res = await fetch(`${relayUrl.replace(/\/+$/, "")}/qris/generate`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: apiKey ? `Bearer ${apiKey}` : "",
          },
          body: JSON.stringify({ amount, order_id: orderId }),
          signal: AbortSignal.timeout(10000),
        });
        const json = (await res.json()) as any;
        if (json?.success && json?.data?.qr_string) {
          return {
            qrisString: json.data.qr_string,
            transactionId: json.data.transaction_id || orderId,
            qrUrl: json.data.qr_url,
          };
        }
      } catch (err: any) {
        logWarn("gopay", `Relay internal ${relayUrl} gagal, beralih ke Native Dynamic QRIS engine: ${err?.message}`);
      }
    }

    // NATIVE DYNAMIC QRIS ENGINE (100% INTERNAL - Zero Third Party)
    const staticQris = await this.getStaticQris();
    if (!staticQris) {
      throw new Error("QRIS Statis GoPay / Merchant belum dikonfigurasi di Pengaturan.");
    }

    try {
      const dynamicQris = generateDynamicQRIS(staticQris, amount);
      logInfo("gopay", `Dynamic QRIS internal dibuat untuk order ${orderId} (Rp ${amount})`);
      return {
        qrisString: dynamicQris,
        transactionId: orderId,
      };
    } catch (err: any) {
      logError("gopay", `Gagal generate QRIS internal GoPay: ${err?.message}`);
      throw new Error(`Gagal membuat Dynamic QRIS GoPay: ${err?.message}`);
    }
  }

  /**
   * Cek status pembayaran ke GoBiz API resmi secara direct (tanpa middleman)
   */
  static async checkPayment(
    transactionId: string,
    orderId?: string,
    amount?: number
  ): Promise<{
    paid: boolean;
    amount?: number;
    paidAt?: string;
    issuer?: string;
  }> {
    const gobizToken = await this.getGoBizToken();
    const merchantId = await this.getMerchantId();

    // 1. DIRECT GOBIZ API (Panggilan resmi ke api.gobiz.co.id langsung)
    if (gobizToken && merchantId) {
      try {
        const now = new Date();
        const past = new Date(now.getTime() - 24 * 60 * 60 * 1000); // 24 jam terakhir
        const fromDate = past.toISOString();
        const toDate = now.toISOString();

        const res = await fetch(
          `https://api.gobiz.co.id/v1/merchants/${merchantId}/transactions?from_date=${fromDate}&to_date=${toDate}&size=20`,
          {
            headers: {
              Authorization: `Bearer ${gobizToken}`,
              "Content-Type": "application/json",
            },
            signal: AbortSignal.timeout(10000),
          }
        );

        if (res.ok) {
          const json = (await res.json()) as any;
          const transactions: any[] = json?.data?.transactions || json?.transactions || [];

          for (const tx of transactions) {
            const txAmount = Number(tx.amount || tx.gross_amount || 0);
            const txStatus = (tx.status || tx.transaction_status || "").toLowerCase();
            const txOrderSn = tx.order_id || tx.reference_id || "";

            const isMatchingAmount = amount ? Math.abs(txAmount - amount) < 1 : true;
            const isMatchingOrder = orderId ? txOrderSn === orderId : true;

            if (
              (txStatus === "settlement" || txStatus === "success" || txStatus === "paid") &&
              (isMatchingOrder || (isMatchingAmount && !orderId))
            ) {
              return {
                paid: true,
                amount: txAmount,
                paidAt: tx.settlement_time || tx.transaction_time || new Date().toISOString(),
                issuer: tx.payment_type || "GOPAY",
              };
            }
          }
        }
      } catch (err: any) {
        logWarn("gopay", `Pengecekan GoBiz API direct gagal: ${err?.message}`);
      }
    }

    // 2. RELAY LOKAL (jika ada daemon lokal di server)
    const relayUrl = await this.getRelayUrl();
    if (relayUrl && relayUrl.startsWith("http")) {
      try {
        const apiKey = await getConfig("gopay_api_key", "");
        const res = await fetch(`${relayUrl.replace(/\/+$/, "")}/qris/status`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: apiKey ? `Bearer ${apiKey}` : "",
          },
          body: JSON.stringify({ transaction_id: transactionId, order_id: orderId }),
          signal: AbortSignal.timeout(10000),
        });
        const data = (await res.json()) as any;
        const status = data?.data?.transaction_status || data?.data?.status;
        if (status === "settlement" || status === "success" || status === "PAID") {
          return {
            paid: true,
            amount: data?.data?.amount,
            paidAt: data?.data?.transaction_time,
          };
        }
      } catch {}
    }

    return { paid: false };
  }

  /**
   * Verifikasi signature webhook masuk
   */
  static verifyWebhookSignature(payload: any, signature: string, secret: string): boolean {
    try {
      if (!signature || !secret) return false;
      const expected = createHmac("sha256", secret)
        .update(typeof payload === "string" ? payload : JSON.stringify(payload))
        .digest("hex");
      return timingSafeEqual(Buffer.from(signature, "hex"), Buffer.from(expected, "hex"));
    } catch {
      return false;
    }
  }
}
