import express from "express";
import cors from "cors";
import path from "path";
import fs from "fs";
import dotenv from "dotenv";
import QRCode from "qrcode";
import apiV1Router from "./routes/api-v1.js";
import adminRouter from "./routes/admin.js";
import webhooksRouter from "./routes/webhooks.js";
import { startSettlementWorker, stopSettlementWorker } from "./lib/settlement-worker.js";
import { db, pgTransactionsTable, eq } from "./db/index.js";

dotenv.config();

const app = express();
app.set("trust proxy", 1);
const PORT = parseInt(process.env.PORT || "7000", 10);

// ── HTTP SECURITY HEADERS ─────────────────────────────────────────────────
app.use((_req, res, next) => {
  res.setHeader("X-Frame-Options", "DENY"); // Mencegah serangan Clickjacking iframe
  res.setHeader("X-Content-Type-Options", "nosniff"); // Mencegah MIME sniffing
  res.setHeader("X-XSS-Protection", "1; mode=block");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  next();
});

const allowedOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(",").map((s) => s.trim())
  : null;

app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    if (allowedOrigins) {
      if (allowedOrigins.includes(origin)) return callback(null, true);
      return callback(null, false);
    }
    return callback(null, true);
  },
  credentials: true,
}));
app.use(express.json({ limit: "5mb" }));
app.use(express.urlencoded({ extended: true, limit: "5mb" }));

// ── HEALTH CHECK ─────────────────────────────────────────────────────────
app.get("/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "revd-payment-gateway",
    version: "1.0.0",
    time: new Date().toISOString(),
  });
});

// ── QR CODE IMAGE GENERATOR ENDPOINT ──────────────────────────────────────
app.get("/qr/:id", async (req, res) => {
  try {
    const rawId = req.params.id;
    const numId = parseInt(rawId, 10);

    const [tx] = await db
      .select()
      .from(pgTransactionsTable)
      .where(
        !isNaN(numId) && String(numId) === rawId
          ? eq(pgTransactionsTable.id, numId)
          : eq(pgTransactionsTable.orderId, rawId)
      );

    const qrText = tx?.qrisString || rawId;
    if (!qrText) {
      res.status(404).send("QR data not found");
      return;
    }

    res.setHeader("Content-Type", "image/png");
    QRCode.toFileStream(res, qrText, {
      margin: 2,
      width: 400,
      color: {
        dark: "#000000",
        light: "#ffffff",
      },
    });
  } catch (err: any) {
    res.status(500).send("Error generating QR");
  }
});

// ── API ROUTES ────────────────────────────────────────────────────────────
app.use("/api/v1", apiV1Router);
app.use("/api/admin", adminRouter);
app.use(webhooksRouter);

// ── UPLOADS STATIC ASSETS ────────────────────────────────────────────────
const uploadsDir = path.join(process.cwd(), "uploads");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}
app.use("/uploads", express.static(uploadsDir));

// ── FRONTEND DASHBOARD STATIC ASSETS & SPA FALLBACK ───────────────────────
const distDir = path.join(process.cwd(), "dist");
app.use(express.static(distDir));

app.get("*", (req, res, next) => {
  // Hanya bypass rute API server asli dan webhook provider
  if (
    req.path.startsWith("/api/") ||
    req.path === "/api" ||
    req.path.startsWith("/qr/") ||
    req.path.startsWith("/uploads/") ||
    req.path === "/health" ||
    req.path === "/shopeepay" ||
    req.path === "/gopay" ||
    req.path.startsWith("/webhooks/")
  ) {
    return next();
  }
  res.sendFile(path.join(distDir, "index.html"), (err) => {
    if (err) {
      res.status(404).json({ error: "Dashboard UI not built yet. Run pnpm build." });
    }
  });
});

const server = app.listen(PORT, "127.0.0.1", () => {
  console.log(`[REVD-PAYMENT] Gateway hub running on http://127.0.0.1:${PORT}`);
  startSettlementWorker();
});

function gracefulShutdown() {
  console.log("Shutting down cleanly...");
  stopSettlementWorker();
  server.close(() => process.exit(0));
}
process.on("SIGINT", gracefulShutdown);
process.on("SIGTERM", gracefulShutdown);
