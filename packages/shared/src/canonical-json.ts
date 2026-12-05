/**
 * Chuỗi JSON chuẩn hoá: khoá sắp theo thứ tự mã điểm, không khoảng trắng,
 * bigint thành chuỗi. Dùng làm đầu vào cho hash để hai phía (backend, contract,
 * trình duyệt) luôn băm cùng một byte sequence.
 *
 * Cố ý từ chối `number`: số tiền trong dự án này vượt quá Number.MAX_SAFE_INTEGER.
 */
export class CanonicalJsonError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CanonicalJsonError";
  }
}

export type CanonicalInput = string | bigint | boolean | null | CanonicalObject | CanonicalInput[];

export interface CanonicalObject {
  readonly [key: string]: CanonicalInput;
}

export function canonicalJson(value: CanonicalInput | string): string {
  return serialize(parseIfString(value));
}

function parseIfString(value: CanonicalInput | string): CanonicalInput {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value, (key, parsed: unknown) => {
      if (key === "" || parsed === null || typeof parsed !== "object") return parsed;
      const record = parsed as Record<string, unknown>;
      const keys = Object.keys(record);
      if (new Set(keys).size !== keys.length) {
        throw new CanonicalJsonError("Khoá JSON trùng lặp");
      }
      return record;
    }) as CanonicalInput;
  } catch (error) {
    if (error instanceof CanonicalJsonError) throw error;
    throw new CanonicalJsonError("Chuỗi JSON không hợp lệ");
  }
}

function serialize(value: CanonicalInput): string {
  if (value === null) return "null";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "bigint") return JSON.stringify(value.toString());
  if (typeof value === "string") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((item) => serialize(item)).join(",")}]`;
  if (typeof value === "object") {
    const entries = Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries
      .map(([key, item]) => {
        if (item === undefined) throw new CanonicalJsonError(`Giá trị undefined tại khoá "${key}"`);
        return `${JSON.stringify(key)}:${serialize(item)}`;
      })
      .join(",")}}`;
  }
  throw new CanonicalJsonError(`Kiểu không được phép: ${typeof value}`);
}
