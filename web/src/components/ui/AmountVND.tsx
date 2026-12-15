"use client";

import { formatAmountVND } from "@/lib/i18n";

/** Hiển thị số tiền VND: dấu chấm ngăn nghìn, 0 số thập phân (MockVND decimals = 0),
 * dùng chữ mono + tabular-nums để căn phải số. */
export function AmountVND({ amount }: { amount: bigint | string }) {
  return <span className="font-mono text-sm tabular-nums text-ink">{formatAmountVND(amount)}</span>;
}
