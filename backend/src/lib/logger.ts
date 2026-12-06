import pino from "pino";

export const loggerOptions = {
  level: process.env.LOG_LEVEL || "info",
  redact: {
    paths: [
      "req.body.pii*",
      "req.body.piiData",
      "pii*",
      "piiData",
      "req.headers.authorization",
      "req.headers.cookie",
      "*.salt",
      "*.secret*",
      "*.cccd",
      "*.phone",
      "*.fullName",
      "*.dekWrapped",
      "*.privateKey",
      "*.kek",
      "*.DEK",
      "secret*",
      "password",
    ],
    censor: "[REDACTED]",
  },
};

export const logger = pino(loggerOptions);
