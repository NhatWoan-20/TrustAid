import pino from "pino";

export const logger = pino({
  level: process.env.LOG_LEVEL || "info",
  redact: {
    paths: [
      "req.body.pii*",
      "req.body.piiData",
      "pii*",
      "piiData",
      "req.headers.authorization",
      "*.salt",
      "*.secret*",
      "*.cccd",
      "*.phone",
      "*.fullName",
      "secret*",
      "password",
    ],
    censor: "[REDACTED]",
  },
});
