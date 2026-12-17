import { z } from "zod";

/** Lỗi cấu hình môi trường. Message chỉ chứa tên biến, không bao giờ chứa giá trị. */
export class EnvError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EnvError";
  }
}

const nonEmpty = z.string().min(1);

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: nonEmpty,
  BACKEND_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  /** Tối thiểu 32 ký tự để không dùng được giá trị mặc định kiểu "change-me". */
  JWT_SECRET: z.string().min(32),
  SIWE_DOMAIN: nonEmpty,
  /** Danh sách origin frontend được phép gọi API, cách nhau bằng dấu phẩy. Dev mặc định http://localhost:3000. */
  ALLOWED_ORIGINS: z.string().default("http://localhost:3000"),
  /** 32 byte, base64. Dev dùng KEK local; prod dùng KMS/HSM (docs/03). */
  KEK_BASE64: z.string().refine((value) => Buffer.from(value, "base64").length === 32, {
    error: "KEK_BASE64 phải là 32 byte mã hoá base64",
  }),
  S3_ENDPOINT: nonEmpty,
  S3_ACCESS_KEY: nonEmpty,
  S3_SECRET_KEY: nonEmpty,
  S3_BUCKET: nonEmpty,
  CHAIN_ID: z.coerce.number().int().positive(),
  RPC_URL: nonEmpty,
  DEPLOY_PROFILE: z.enum(["demo", "prod"]).default("demo"),
  RELAYER_PRIVATE_KEY: z.string().optional(),
  TELEGRAM_BOT_TOKEN: z.string().optional(),
  TELEGRAM_CHAT_ID: z.string().optional(),
});

export type Env = z.infer<typeof envSchema>;

/** Chuyển ALLOWED_ORIGINS (chuỗi cách bằng dấu phẩy) thành mảng origin, bỏ phần tử trống & khoảng trắng. */
export function getAllowedOrigins(env: Pick<Env, "ALLOWED_ORIGINS">): string[] {
  return env.ALLOWED_ORIGINS.split(",")
    .map((o) => o.trim())
    .filter((o) => o.length > 0);
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const names = [...new Set(result.error.issues.map((issue) => issue.path.join(".") || "(gốc)"))];
    throw new EnvError(`Biến môi trường không hợp lệ: ${names.join(", ")}`);
  }
  return result.data;
}
