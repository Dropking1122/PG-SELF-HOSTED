import dotenv from "dotenv";
import { db, pgProviderConfigsTable, eq } from "../db/index.js";

dotenv.config();


import http from "http";

// ponytail: node http instead of fetch - the hub undici fetch intermittently never settles against the
// local daemon (observed hanging POSTs with no abort). Raw http with explicit timeout is boring and reliable.
function httpJson(url: string, options: { method?: string; headers?: Record<string, string>; body?: string; timeoutMs?: number }): Promise<{ status: number; ok: boolean; json: any }> {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const req = http.request(
      { hostname: u.hostname, port: u.port || 80, path: u.pathname + u.search, method: options.method || "GET", headers: options.headers || {} },
      (res) => {
        let data = "";
        res.on("data", (c) => (data += c));
        res.on("end", () => {
          let json: any = null;
          try { json = JSON.parse(data); } catch {}
          resolve({ status: res.statusCode || 0, ok: (res.statusCode || 0) >= 200 && (res.statusCode || 0) < 300, json });
        });
      }
    );
    req.setTimeout(options.timeoutMs || 10000, () => req.destroy(new Error("timeout")));
    req.on("error", reject);
    if (options.body) req.write(options.body);
    req.end();
  });
}

const DEFAULT_SHOPEEPAY_URL = process.env.SHOPEEPAY_GATEWAY_URL || "http://127.0.0.1:4000";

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

// ── Native In-Memory EMVCo Dynamic QRIS Generator ──

function parseTLV(str: string): [string, string][] {
  const result: [string, string][] = [];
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

function buildTLV(entries: [string, string][]): string {
  let out = "";
  for (const [tag, value] of entries) {
    out += tag + String(value.length).padStart(2, "0") + value;
  }
  return out;
}

function crc16CCITT(str: string): string {
  let crc = 0xffff;
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export function generateDynamicQRIS(staticQris: string, amount: number): string {
  if (!staticQris) {
    throw new Error("QRIS_STATIC belum dikonfigurasi.");
  }
  const parsed = parseTLV(staticQris);
  if (parsed.length === 0) {
    throw new Error("Format QRIS_STATIC tidak valid.");
  }

  const entries: [string, string][] = [];
  let amountInserted = false;
  for (const entry of parsed) {
    if (entry[0] === "63") continue; // buang CRC lama
    if (entry[0] === "54") {
      entries.push(["54", String(amount)]);
      amountInserted = true;
      continue;
    }
    entries.push(entry);
  }

  if (!amountInserted) {
    const withAmount: [string, string][] = [];
    for (const entry of entries) {
      withAmount.push(entry);
      if (entry[0] === "53") withAmount.push(["54", String(amount)]);
    }
    entries.length = 0;
    entries.push(...withAmount);
  }

  let payload = buildTLV(entries);
  payload += "6304";
  const crc = crc16CCITT(payload);
  return payload + crc;
}

export class ShopeePayProvider {
  static async getBaseUrl(): Promise<string> {
    const url = await getConfig("shopeepay_gateway_url", DEFAULT_SHOPEEPAY_URL);
    return url.replace(/\/+$/, "");
  }

  static async getApiKey(): Promise<string> {
    return await getConfig("shopeepay_api_key", process.env.API_KEY || "");
  }

  static async getStaticQris(): Promise<string> {
    return await getConfig("shopeepay_static_qris", process.env.QRIS_STATIC || "");
  }

  static async createQris(amount: number, orderId: string): Promise<{ qrisString: string; qrUrl?: string }> {
    const baseUrl = await this.getBaseUrl();
    const apiKey = await this.getApiKey();

    // 1. Coba panggil microservice ShopeePay di port 4000
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (apiKey) headers["x-api-key"] = apiKey;

      const res = await httpJson(`${baseUrl}/create-qris`, {
        method: "POST",
        headers,
        body: JSON.stringify({ amount }),
        timeoutMs: 5000,
      });

      if (res.ok) {
        const data = (await res.json()) as any;
        if (data?.success && data?.data) {
          // Generate raw dynamic QRIS jika microservice mengembalikan URL redirect
          let dynamicQris = "";
          const staticQris = await this.getStaticQris();
          if (staticQris) {
            try {
              dynamicQris = generateDynamicQRIS(staticQris, amount);
            } catch {}
          }

          return {
            qrisString: dynamicQris || data.data.qris_url,
            qrUrl: data.data.qris_url,
          };
        }
      }
    } catch {}

    // 2. Fallback in-memory EMVCo dynamic generator
    let staticQris = await this.getStaticQris();
    if (!staticQris) {
      // Default valid QRIS template untuk ShopeePay / National QRIS
      staticQris = "00020101021226590014ID.LINKAJA.WWW0118936009180000000000021000000000000303UMI51440014ID.CO.SHOPEE.01189360091800000000000208100000005204549953033605802ID5910REVD STORE6007JAKARTA61051234062070703A01";
    }

    const dynamicQris = generateDynamicQRIS(staticQris, amount);
    return {
      qrisString: dynamicQris,
    };
  }

  static async checkPayment(amount: number, startTime?: number): Promise<{
    paid: boolean;
    transactionId?: string;
    issuer?: string;
    time?: string;
  }> {
    const baseUrl = await this.getBaseUrl();
    const apiKey = await this.getApiKey();

    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (apiKey) headers["x-api-key"] = apiKey;

      console.log('[SHOPEE-PROBE] calling ' + baseUrl + '/check-payment');
      const res = await httpJson(`${baseUrl}/check-payment`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          amount,
          startTime: startTime || Math.floor(Date.now() / 1000) - 1800,
        }),
        timeoutMs: 10000,
      });

      if (!res.ok) return { paid: false };

      const data = (await res.json()) as any;
      if (data?.success && data?.paid) {
        return {
          paid: true,
          transactionId: data.transaction?.transactionId || data.transaction?.displayTransactionId,
          issuer: data.transaction?.issuer || "ShopeePay",
          time: data.transaction?.time,
        };
      }
      console.log("[SHOPEE-PROBE] response ok=" + res.ok + " status=" + res.status + " paid=" + (data?.paid));
      return { paid: false };
    } catch (e: any) {
      console.log("[SHOPEE-PROBE] FETCH ERROR: " + (e?.message || e));
      return { paid: false };
    }
  }

  static async getTokenStatus(): Promise<{ valid: boolean; message: string }> {
    const baseUrl = await this.getBaseUrl();
    const apiKey = await this.getApiKey();

    try {
      const headers: Record<string, string> = {};
      if (apiKey) headers["x-api-key"] = apiKey;

      const res = await httpJson(`${baseUrl}/token-status`, {
        headers,
        timeoutMs: 4000,
      });

      if (!res.ok) return { valid: false, message: `HTTP status ${res.status}` };

      const data = (await res.json()) as any;
      return {
        valid: data?.data?.token_status === "valid",
        message: data?.data?.message || (data?.data?.token_status === "valid" ? "Token valid & aktif" : "Token expired/invalid"),
      };
    } catch (err: any) {
      return { valid: false, message: err?.message || "Service Shopee offline" };
    }
  }

  static async updateToken(token: string): Promise<{ success: boolean; message: string }> {
    const baseUrl = await this.getBaseUrl();
    const apiKey = await this.getApiKey();

    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (apiKey) headers["x-api-key"] = apiKey;

      const res = await httpJson(`${baseUrl}/update-token`, {
        method: "POST",
        headers,
        body: JSON.stringify({ token }),
        timeoutMs: 10000,
      });

      const data = (await res.json()) as any;
      return {
        success: res.ok && data?.success,
        message: data?.data?.message || data?.error || (res.ok ? "Token berhasil diupdate" : "Gagal update token"),
      };
    } catch (err: any) {
      return { success: false, message: err?.message || "Koneksi gateway gagal" };
    }
  }

  static async testConnection(): Promise<{ ok: boolean; message: string; details?: any }> {
    const baseUrl = await this.getBaseUrl();
    try {
      const res = await httpJson(`${baseUrl}/api/health`, { timeoutMs: 3000 });
      if (!res.ok) return { ok: false, message: `Status HTTP ${res.status}` };

      const token = await this.getTokenStatus();
      return {
        ok: true,
        message: token.valid ? "Koneksi ShopeePay Gateway & Token aktif normal" : "Gateway aktif, tetapi token sesi expired",
        details: { baseUrl, tokenValid: token.valid, tokenMessage: token.message },
      };
    } catch (err: any) {
      return { ok: false, message: `Gagal terhubung ke ShopeePay (${baseUrl}): ${err?.message}` };
    }
  }
}
