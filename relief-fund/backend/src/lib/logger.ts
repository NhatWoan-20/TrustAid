import pino, { type LoggerOptions } from "pino";

/**
 * Cấu hình pino có redaction PII (docs/05). Dùng chung cho app và cho test,
 * nên tách riêng khỏi việc tạo logger.
 */
export const loggerOptions: LoggerOptions = {
  redact: {
    paths: [
      "req.body.pii",
      "req.body.piiEnc",
      "req.headers.authorization",
      "req.headers.cookie",
      "*.salt",
      "*.secret",
      "*.idSecret",
      "*.kek",
      "*.privateKey",
      "*.DEK",
      "*.dekWrapped",
    ],
    censor: "[REDACTED]",
  },
};

export function createLogger(level: "fatal" | "error" | "warn" | "info" | "debug" = "info") {
  return pino({ ...loggerOptions, level });
}
