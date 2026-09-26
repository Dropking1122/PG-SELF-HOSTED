import { db, pgTransactionsTable, eq, and, gte, lte, sql } from "../db/index.js";
import { ShopeePayProvider } from "../providers/shopeepay.js";
import { GoPayProvider } from "../providers/gopay.js";
import { dispatchPaymentSettled } from "../routes/webhooks.js";
import { logger } from "./logger.js";
import { liveEvents } from "./events.js";

let workerTimer: NodeJS.Timeout | null = null;
let isChecking = false;

const CHECK_INTERVAL_MS = 4000; // Cek setiap 4 detik untuk deteksi kilat

async function checkPendingTransactionsOnce(): Promise<void> {
  if (isChecking) return;
  isChecking = true;

  try {
    const now = new Date();
    const twentyFourHoursAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    // 1. Ambil transaksi yang masih 'pending' dalam 24 jam terakhir
    const pendingList = await db
      .select()
      .from(pgTransactionsTable)
      .where(
        and(
          eq(pgTransactionsTable.status, "pending"),
          gte(pgTransactionsTable.createdAt, twentyFourHoursAgo)
        )
      );

    if (pendingList.length === 0) {
      return;
    }

    for (const tx of pendingList) {
      const isPastExpiry = Boolean(tx.expiresAt && tx.expiresAt < now);

      try {
        if (tx.provider === "shopeepay" || tx.provider === "auto") {
          const startTime = tx.createdAt
            ? Math.floor(tx.createdAt.getTime() / 1000) - 120
            : Math.floor(Date.now() / 1000) - 1800;

          const shopeeRes = await ShopeePayProvider.checkPayment(Number(tx.amount), startTime);

          if (shopeeRes.paid) {
            const paidAt = shopeeRes.time ? new Date(shopeeRes.time) : new Date();
            const providerTxId = shopeeRes.transactionId || tx.providerTxId;
            const issuer = shopeeRes.issuer || "ShopeePay";

            const [updated] = await db
              .update(pgTransactionsTable)
              .set({
                status: "paid",
                paidAt,
                providerTxId,
                issuer,
              })
              .where(and(eq(pgTransactionsTable.id, tx.id), eq(pgTransactionsTable.status, "pending")))
              .returning();

            if (!updated) continue; // Another process already settled this

            logger.info(
              "settlement",
              `[Auto-Poller] Transaksi #${tx.id} (${tx.orderId}) Rp ${tx.amount} OTOMATIS TERDETEKSI LUNAS via ShopeePay!`
            );

            liveEvents.broadcast("transaction_paid", {
              id: updated.id,
              orderId: updated.orderId,
              amount: Number(updated.amount),
              provider: "shopeepay",
              paidAt,
            });

            // Langsung tembak webhook ke Toko/Bot
            await dispatchPaymentSettled({
              ...tx,
              status: "paid",
              paidAt,
              providerTxId,
              issuer,
            });
          }
        } else if (tx.provider === "gopay") {
          const gopayRes = await GoPayProvider.checkPayment(
            tx.providerTxId || String(tx.id),
            tx.orderId,
            Number(tx.amount)
          );

          if (gopayRes.paid) {
            const paidAt = gopayRes.paidAt ? new Date(gopayRes.paidAt) : new Date();
            const issuer = gopayRes.issuer || "GoPay";

            const [updated] = await db
              .update(pgTransactionsTable)
              .set({
                status: "paid",
                paidAt,
                issuer,
              })
              .where(and(eq(pgTransactionsTable.id, tx.id), eq(pgTransactionsTable.status, "pending")))
              .returning();

            if (!updated) continue; // Another process already settled this

            logger.info(
              "settlement",
              `[Auto-Poller] Transaksi #${tx.id} (${tx.orderId}) Rp ${tx.amount} OTOMATIS TERDETEKSI LUNAS via GoPay!`
            );

            liveEvents.broadcast("transaction_paid", {
              id: updated.id,
              orderId: updated.orderId,
              amount: Number(updated.amount),
              provider: "gopay",
              paidAt,
            });

            // Langsung tembak webhook ke Toko/Bot
            await dispatchPaymentSettled({
              ...tx,
              status: "paid",
              paidAt,
              issuer,
            });
          }
        }
      } catch (checkErr: any) {
        logger.error(
          "settlement",
          `Gagal cek status transaksi #${tx.id} (${tx.orderId}): ${checkErr?.message}`
        );
      }

      // Jika pembayaran belum terdeteksi dan transaksi telah melewati batas waktu, tandai expired
      if (isPastExpiry) {
        await db
          .update(pgTransactionsTable)
          .set({ status: "expired" })
          .where(and(eq(pgTransactionsTable.id, tx.id), eq(pgTransactionsTable.status, "pending")));
      }
    }
  } catch (err: any) {
    logger.error("settlement", `Error pada background settlement worker: ${err?.message}`);
  } finally {
    isChecking = false;
  }
}

export function startSettlementWorker(): void {
  if (workerTimer) return;
  logger.info("settlement", "Background auto-settlement worker dimulai (interval 4s).");
  workerTimer = setInterval(checkPendingTransactionsOnce, CHECK_INTERVAL_MS);
}

export function stopSettlementWorker(): void {
  if (workerTimer) {
    clearInterval(workerTimer);
    workerTimer = null;
    logger.info("settlement", "Background auto-settlement worker dihentikan.");
  }
}
