"use client";

import { useTranslations } from "next-intl";
import { LedgerTable } from "@/components/ui/LedgerTable";
import { QuorumMeter } from "@/components/ui/QuorumMeter";
import { TimelockCountdown } from "@/components/ui/TimelockCountdown";
import { HashChip } from "@/components/ui/HashChip";
import { StampBadge } from "@/components/ui/StampBadge";
import { ProposalTimeline } from "@/components/ui/ProposalTimeline";

const SIGNER_ADDR = "0x742d35Cc6634C0532925a3b844Bc454e4438f44e";
const TX_HASH = "0x8a2c9a3d1e5b6f7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1";
const LEAF_HASH = "0x3f5a8b2c1d4e7f6a9b8c7d6e5f4a3b2c1d0e9f8a7b6c5d4e3f2a1b0c9d8e7f6";
const RECEIPT_HASH = "0x9c8b7a6f5e4d3c2b1a0f9e8d7c6b5a4e3d2c1b0a9f8e7d6c5b4a3e2f1d0c9b8a";

export default function ComponentsPage() {
  const t = useTranslations("dev");

  const ledgerRows = [
    {
      date: "12/12/2026",
      description: "Quyên góp từ ví community",
      category: "Quyên góp",
      amount: BigInt("100000000"),
      status: "executed" as const,
      txHash: TX_HASH,
    },
    {
      date: "13/12/2026",
      description: "Giải ngân medicina tỉnh Quảng Trị",
      category: "Giải ngân",
      amount: BigInt("45000000"),
      status: "verified" as const,
      txHash: TX_HASH,
    },
    {
      date: "14/12/2026",
      description: "Chi thiết bị y tế hộ redux",
      category: "Thiết bị",
      amount: BigInt("12000000"),
      status: "pending" as const,
    },
    {
      date: "10/12/2026",
      description: "Hoàn quỹ dư thừa",
      category: "Hoàn quỹ",
      amount: BigInt("5000000"),
      status: "rejected" as const,
    },
  ];

  const signers = [
    { org: "Hồng Đức", address: "0x1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b", approved: true },
    { org: "Phát Sáng", address: "0x2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c", approved: true },
    { org: "Minh Bạch", address: SIGNER_ADDR, approved: false },
  ];

  const now = Date.now();
  const etaSeconds = Math.floor((now + 172800000) / 1000); // +2 days

  const timelineSteps = [
    { label: "Lập đề xuất", status: "done" as const, time: new Date(now - 86400000) },
    { label: "Đủ quorum phê duyệt", status: "done" as const, time: new Date(now - 43200000) },
    { label: "Chờ timelock", status: "active" as const, time: new Date(now + 172800000) },
    { label: "Thực thi giải ngân", status: "pending" as const },
  ];

  return (
    <main className="max-w-4xl mx-auto px-6 py-12">
      <h1 className="text-36 font-display font-semibold text-ink mb-2">{t("components")}</h1>
      <p className="text-ink-muted mb-12">
        Trang này dùng để kiểm tra các thành phần UI mẫu với dữ liệu giả, trước khi đưa vào trang
        chính thức.
      </p>

      <section className="mb-16">
        <h2 className="text-22 font-display font-semibold text-ink mb-6">{t("ledgerTable")}</h2>
        <LedgerTable rows={ledgerRows} />
      </section>

      <section className="mb-16">
        <h2 className="text-22 font-display font-semibold text-ink mb-6">{t("quorumMeter")}</h2>
        <QuorumMeter signers={signers} threshold={3} />
      </section>

      <section className="mb-16">
        <h2 className="text-22 font-display font-semibold text-ink mb-6">
          {t("timelockCountdown")}
        </h2>
        <TimelockCountdown eta={etaSeconds} />
      </section>

      <section className="mb-16">
        <h2 className="text-22 font-display font-semibold text-ink mb-6">{t("hashChip")}</h2>
        <div className="flex flex-wrap gap-4">
          <HashChip value={LEAF_HASH} label="Mã băm lá" />
          <HashChip value={RECEIPT_HASH} label="Mã băm biên nhận" />
          <HashChip value={SIGNER_ADDR} label="Địa chỉ ký" />
        </div>
      </section>

      <section className="mb-16">
        <h2 className="text-22 font-display font-semibold text-ink mb-6">{t("stampBadge")}</h2>
        <div className="flex flex-wrap gap-4">
          <StampBadge verified={true} />
          <StampBadge verified={false} />
        </div>
      </section>

      <section className="mb-16">
        <h2 className="text-22 font-display font-semibold text-ink mb-6">
          {t("proposalTimeline")}
        </h2>
        <ProposalTimeline steps={timelineSteps} />
      </section>
    </main>
  );
}
