import { db, pgSystemLogsTable } from "../db/index.js";

export async function logSystem(
  level: "ERROR" | "WARN" | "INFO",
  source: string,
  message: string,
  details?: any,
  ipAddress?: string
) {
  const detailsStr =
    typeof details === "string"
      ? details
      : details instanceof Error
      ? `${details.message}\n${details.stack || ""}`
      : details
      ? JSON.stringify(details, null, 2)
      : null;

  // Print to stdout
  const prefix = `[${new Date().toISOString()}] [${level}] [${source.toUpperCase()}]`;
  if (level === "ERROR") {
    console.error(`${prefix} ${message}`, detailsStr || "");
  } else if (level === "WARN") {
    console.warn(`${prefix} ${message}`, detailsStr || "");
  } else {
    console.log(`${prefix} ${message}`);
  }

  // Persist to database asynchronously
  try {
    await db.insert(pgSystemLogsTable).values({
      level,
      source,
      message,
      details: detailsStr,
      ipAddress: ipAddress || null,
    });
  } catch (err) {
    console.error("Failed to write system log to DB:", err);
  }
}

export const logger = {
  error: (source: string, message: string, details?: any, ip?: string) =>
    logSystem("ERROR", source, message, details, ip),
  warn: (source: string, message: string, details?: any, ip?: string) =>
    logSystem("WARN", source, message, details, ip),
  info: (source: string, message: string, details?: any, ip?: string) =>
    logSystem("INFO", source, message, details, ip),
};

export const logError = (source: string, message: string, details?: any, ip?: string) =>
  logSystem("ERROR", source, message, details, ip);
export const logWarn = (source: string, message: string, details?: any, ip?: string) =>
  logSystem("WARN", source, message, details, ip);
export const logInfo = (source: string, message: string, details?: any, ip?: string) =>
  logSystem("INFO", source, message, details, ip);
