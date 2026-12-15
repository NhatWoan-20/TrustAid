"use client";

import { truncateAddress } from "@/lib/i18n";

/** Địa chỉ EVM rút gọn: 0x12ab…9fE0, có nút sao chép và link explorer. */
export function AddressChip({ address, label }: { address: string; label?: string }) {
  const short = truncateAddress(address);
  return (
    <span
      title={address}
      className="inline-flex items-center gap-1.5 rounded border border-rule bg-surface px-2.5 py-1 text-xs font-mono text-ink hover:bg-[#f5efe5] transition-colors cursor-default"
    >
      {label && <span className="text-ink-muted">{label}</span>}
      {short}
    </span>
  );
}
