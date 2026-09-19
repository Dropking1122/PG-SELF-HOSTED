// EMVCo QRIS Parser, Validator, and Dynamic Tag 54 Injector
// 100% Native, In-Memory, Zero External Network Calls

export function parseTLV(str: string): [string, string][] {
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

export function buildTLV(entries: [string, string][]): string {
  let out = "";
  for (const [tag, value] of entries) {
    out += tag + String(value.length).padStart(2, "0") + value;
  }
  return out;
}

export function crc16CCITT(str: string): string {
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
  if (!staticQris || typeof staticQris !== "string") {
    throw new Error("QRIS statis belum dikonfigurasi.");
  }
  const cleanQris = staticQris.trim();
  const parsed = parseTLV(cleanQris);
  if (parsed.length === 0) {
    throw new Error("Format QRIS statis tidak valid.");
  }

  const entries: [string, string][] = [];
  let amountInserted = false;

  for (const entry of parsed) {
    // Buang checksum CRC lama (Tag 63)
    if (entry[0] === "63") continue;

    // Ubah Point of Initiation Method dari Static (11) menjadi Dynamic (12)
    if (entry[0] === "01") {
      entries.push(["01", "12"]);
      continue;
    }

    // Jika sudah ada tag nominal (54), perbarui nilainya
    if (entry[0] === "54") {
      entries.push(["54", String(amount)]);
      amountInserted = true;
      continue;
    }

    entries.push(entry);
  }

  // Jika tag 54 belum ada di QR statis, sisipkan setelah tag currency (53) atau sebelum tag country (58)
  if (!amountInserted) {
    const withAmount: [string, string][] = [];
    let inserted = false;
    for (const entry of entries) {
      withAmount.push(entry);
      if (entry[0] === "53" && !inserted) {
        withAmount.push(["54", String(amount)]);
        inserted = true;
      }
    }
    if (!inserted) {
      withAmount.push(["54", String(amount)]);
    }
    entries.length = 0;
    entries.push(...withAmount);
  }

  // Bangun string tanpa CRC
  const payloadWithoutCrc = buildTLV(entries) + "6304";
  const checksum = crc16CCITT(payloadWithoutCrc);
  return payloadWithoutCrc + checksum;
}

export function extractMerchantInfo(qris: string): {
  merchantName?: string;
  merchantCity?: string;
  postalCode?: string;
  currency?: string;
  isDynamic?: boolean;
} {
  try {
    const entries = parseTLV(qris);
    let merchantName: string | undefined;
    let merchantCity: string | undefined;
    let postalCode: string | undefined;
    let currency: string | undefined;
    let isDynamic = false;

    for (const [tag, val] of entries) {
      if (tag === "01") isDynamic = val === "12";
      if (tag === "53") currency = val;
      if (tag === "59") merchantName = val;
      if (tag === "60") merchantCity = val;
      if (tag === "61") postalCode = val;
    }
    return { merchantName, merchantCity, postalCode, currency, isDynamic };
  } catch {
    return {};
  }
}
