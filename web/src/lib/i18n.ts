import { useTranslations as useNextIntlTranslations } from "next-intl";
import { usePathname, useRouter } from "next/navigation";

/** Wrapper typed cho useTranslations (next-intl). */
export function useTranslations(namespace: string) {
  const t = useNextIntlTranslations(namespace);
  return t;
}

/** Định dạng số tiền VND: bigint/string, dấu chấm ngăn nghìn, 0 số thập phân (MockVND decimals = 0). */
export function formatAmountVND(amount: bigint | string | number): string {
  const value = typeof amount === "bigint" ? amount : BigInt(amount);
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
}

/** Định dạng ngày giờ theo múi giờ Asia/Ho_Chi_Minh, dd/MM/yyyy HH:mm. */
export function formatDateVN(date: Date | string | number): string {
  const d = typeof date === "string" || typeof date === "number" ? new Date(date) : date;
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

/** Rút gọn địa chỉ EVM: 0x12ab…9fE0. */
export function truncateAddress(address: string, start = 6, end = 4): string {
  if (!address) return "";
  if (address.length <= start + end + 2) return address;
  return `${address.slice(0, start + 2)}…${address.slice(-end)}`;
}

/** Chuẩn hoá chuỗi tìm kiếm (bỏ dấu, đ→d, NFC) cho ô tìm kiếm không dấu. */
export function normalizeSearch(value: string): string {
  return value
    .normalize("NFC")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}
