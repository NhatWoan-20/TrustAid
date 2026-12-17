/** Rate-limit trong bộ nhớ (MVP), dùng cho các route nhạy cảm. */
interface Window {
  count: number;
  resetAt: number;
}

const windows = new Map<string, Window>();

/**
 * Trả về true nếu request được phép, false nếu vượt ngưỡng.
 * @param key khóa phân biệt (ví dụ `alerts:evaluate:0x...`)
 * @param max số lần tối đa trong cửa sổ
 * @param windowMs độ dài cửa sổ (miligiây)
 */
export function checkRateLimit(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = windows.get(key);
  if (!entry || now > entry.resetAt) {
    windows.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= max) return false;
  entry.count += 1;
  return true;
}

export function clearRateLimit(key: string): void {
  windows.delete(key);
}
