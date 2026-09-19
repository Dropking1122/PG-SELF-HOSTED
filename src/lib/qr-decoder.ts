import { PNG } from "pngjs";
import jpeg from "jpeg-js";
import jsQR from "jsqr";

export interface DecodeQRResult {
  data: string;
  width: number;
  height: number;
}

export function decodeQRFromBuffer(buffer: Buffer): DecodeQRResult {
  let width = 0;
  let height = 0;
  let rgbaData: Uint8Array | Uint8ClampedArray | null = null;

  // 1. Coba decode sebagai PNG
  try {
    const png = PNG.sync.read(buffer);
    width = png.width;
    height = png.height;
    rgbaData = png.data;
  } catch (errPng) {
    // 2. Coba decode sebagai JPEG
    try {
      const jpg = jpeg.decode(buffer, { useTArray: true });
      width = jpg.width;
      height = jpg.height;
      rgbaData = jpg.data;
    } catch (errJpg) {
      throw new Error("Format gambar tidak dikenali. Harap gunakan format PNG atau JPEG/JPG.");
    }
  }

  if (!rgbaData || width === 0 || height === 0) {
    throw new Error("Gagal membaca pixel data gambar.");
  }

  // Downscale jika gambar terlalu besar (> 1200px) agar jsQR bisa mendeteksi modul QR dengan akurat
  let targetWidth = width;
  let targetHeight = height;
  let targetData: Uint8Array | Uint8ClampedArray = rgbaData;

  const maxDim = 1200;
  if (width > maxDim || height > maxDim) {
    const ratio = Math.min(maxDim / width, maxDim / height);
    targetWidth = Math.round(width * ratio);
    targetHeight = Math.round(height * ratio);
    const scaled = new Uint8ClampedArray(targetWidth * targetHeight * 4);

    for (let y = 0; y < targetHeight; y++) {
      const srcY = Math.floor(y / ratio);
      for (let x = 0; x < targetWidth; x++) {
        const srcX = Math.floor(x / ratio);
        const srcIdx = (srcY * width + srcX) * 4;
        const dstIdx = (y * targetWidth + x) * 4;
        scaled[dstIdx] = rgbaData[srcIdx];
        scaled[dstIdx + 1] = rgbaData[srcIdx + 1];
        scaled[dstIdx + 2] = rgbaData[srcIdx + 2];
        scaled[dstIdx + 3] = rgbaData[srcIdx + 3];
      }
    }
    targetData = scaled;
  }

  // Pass 1: Normal
  const code = jsQR(targetData as any, targetWidth, targetHeight, {
    inversionAttempts: "dontInvert",
  });

  if (code && code.data) {
    return { data: code.data, width: targetWidth, height: targetHeight };
  }

  // Pass 2: Inverted (white QR on dark background)
  const codeInverted = jsQR(targetData as any, targetWidth, targetHeight, {
    inversionAttempts: "onlyInvert",
  });

  if (codeInverted && codeInverted.data) {
    return { data: codeInverted.data, width: targetWidth, height: targetHeight };
  }

  // Pass 3: Grayscale / High-Contrast Binarization Pass
  const binarized = new Uint8ClampedArray(targetData.length);
  for (let i = 0; i < targetData.length; i += 4) {
    const gray = Math.round(
      0.299 * targetData[i] + 0.587 * targetData[i + 1] + 0.114 * targetData[i + 2]
    );
    const val = gray > 128 ? 255 : 0;
    binarized[i] = val;
    binarized[i + 1] = val;
    binarized[i + 2] = val;
    binarized[i + 3] = 255;
  }

  const codeBinarized = jsQR(binarized as any, targetWidth, targetHeight, {
    inversionAttempts: "dontInvert",
  });

  if (codeBinarized && codeBinarized.data) {
    return { data: codeBinarized.data, width: targetWidth, height: targetHeight };
  }

  throw new Error("QR Code tidak terdeteksi pada gambar. Pastikan gambar jelas, fokus, dan tidak terpotong.");
}
