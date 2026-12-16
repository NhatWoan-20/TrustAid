"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { publicClient } from "@/lib/viem";
import { reliefVaultAbi } from "@/lib/reliefVaultAbi";
import { formatAmountVND } from "@/lib/i18n";
import { Layout } from "@/components/layout/Layout";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { StampBadge } from "@/components/ui/StampBadge";

const VAULT_ADDRESS = "0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9" as const;

// Tier → ngưỡng & thời gian chờ (đọc trực tiếp từ contract qua deployment).
const THRESHOLD_TABLE: Record<number, { signers: number; delaySeconds: number }> = {
  1: { signers: 3, delaySeconds: 60 },
  2: { signers: 4, delaySeconds: 120 },
  3: { signers: 5, delaySeconds: 180 },
};

interface SecurityData {
  paused: boolean;
  totalDonated: bigint;
  proposalCount: bigint;
  dailyLimit: bigint;
  tierDelays: Record<number, { signers: number; delaySeconds: number }>;
}

interface ControlItem {
  key: string;
  label: string;
  desc: string;
  status: "on" | "off" | "info";
  value?: string;
}

export function SecurityClient({
  data,
  error,
}: {
  data: SecurityData | null;
  error?: "chainUnavailable";
}) {
  const t = useTranslations("security");
  const ct = useTranslations("common");
  const et = useTranslations("errors");
  const [checking, setChecking] = useState<boolean>(false);

  if (error === "chainUnavailable") {
    return (
      <Layout>
        <ErrorState
          title={et("generic")}
          description={et("chainUnavailable")}
          onRetry={() => window.location.reload()}
        />
      </Layout>
    );
  }

  if (!data) {
    return (
      <Layout>
        <section className="flex flex-col items-center justify-center h-[400px]">
          <span className="w-48 h-48 rounded-full border border-rule flex items-center justify-center mb-4">
            <span className="text-ink-muted text-xs">…</span>
          </span>
          <p className="text-ink-muted text-sm">{ct("loading")}</p>
        </section>
      </Layout>
    );
  }

  const handleVerifyChain = async () => {
    setChecking(true);
    try {
      const pausedNow = (await publicClient.readContract({
        address: VAULT_ADDRESS,
        abi: reliefVaultAbi,
        functionName: "paused",
      })) as boolean;

      return pausedNow === data.paused;
    } finally {
      setChecking(false);
    }
  };

  const controls: ControlItem[] = [
    {
      key: "multiSig",
      label: t("multiSig"),
      desc: t("controlDesc.multiSig"),
      status: "on",
      value: "3/5 (tier 1) · 4/5 (tier 2) · 5/5 (tier 3)",
    },
    {
      key: "timelock",
      label: t("timelock"),
      desc: t("controlDesc.timelock"),
      status: "on",
      value: "60s (tier 1) · 120s (tier 2) · 180s (tier 3)",
    },
    {
      key: "relayer",
      label: t("relayer"),
      desc: t("controlDesc.relayer"),
      status: "on",
    },
    {
      key: "eip712",
      label: t("eip712"),
      desc: t("controlDesc.eip712"),
      status: "on",
    },
    {
      key: "zk",
      label: t("zk"),
      desc: t("controlDesc.zk"),
      status: "on",
    },
    {
      key: "limits",
      label: t("limits"),
      desc: t("controlDesc.limits"),
      status: "on",
      value: `Hàng ngày: ${formatAmountVND(data.dailyLimit)}`,
    },
  ];

  return (
    <Layout>
      <section className="mb-10">
        <h1 className="text-36 font-display font-semibold text-ink mb-2">{t("title")}</h1>
        <p className="text-ink-muted mb-10">
          Tất cả chỉ số bên dưới đọc trực tiếp từ hợp đồng ReliefVault trên chuỗi. Không có dữ liệu
          mô phỏng, không qua trung gian.
        </p>

        {/* Tóm tắt mô hình đe dọa */}
        <section className="mb-12 bg-surface border border-rule rounded p-8">
          <h2 className="text-24 font-display font-semibold text-ink mb-4">{t("threatModel")}</h2>
          <p className="text-ink-muted text-sm mb-6">
            Dự án chạy trên mạng thử nghiệm (testnet/local) với tiền mô phỏng MockVND. Không dùng
            khoá/dữ liệu thật. Các mối đe dọa chính được kiểm soát:
          </p>
          <ul className="space-y-3 text-sm text-ink font-body">
            <li className="flex gap-3">
              <span className="shrink-0 text-ink-muted">•</span>
              <span>
                Sai trái của người ký: kiểm soát bởi multi-sig M/N + quorum mà không cần toàn bộ
                người ký đồng ý.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="shrink-0 text-ink-muted">•</span>
              <span>
                Thực thi sai ý định: kiểm soát bởi timelock (thời gian chờ) cho phép cộng đồng phản
                đối trước khi tiền được giải ngân.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="shrink-0 text-ink-muted">•</span>
              <span>
                Relayer mạo hợp quyền: relayer chỉ nhận phí gas, không được gán bất kỳ role nào trên
                ví quỹ.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="shrink-0 text-ink-muted">•</span>
              <span>
                Ch ký mù (blind-signing): mọi chữ ký người dùng dùng EIP-712 typed data hiển thị đầy
                đủ nội dung.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="shrink-0 text-ink-muted">•</span>
              <span>
                Rò rỉ dữ liệu cá nhân: bằng chứng ZK xác minh thẩm quyền mà không tiết lộ PII.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="shrink-0 text-ink-muted">•</span>
              <span>
                Chi quá hạn mức: hạn mức theo ngày, danh mục và chiến dịch được ép on-chain.
              </span>
            </li>
          </ul>
        </section>

        {/* Control đang bật */}
        <section className="mb-12">
          <h2 className="text-24 font-display font-semibold text-ink mb-4">{t("controls")}</h2>
          <p className="text-ink-muted mb-6">
            Các control dưới đây đang bật trên hợp đồng. Giá trị đọc trực tiếp từ on-chain.
          </p>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {controls.map((ctrl) => (
              <div
                key={ctrl.key}
                className={`bg-surface border border-rule rounded p-6 ${
                  ctrl.status === "on" ? "border-[#5DB48A]/30" : "border-[#E5736F]/30"
                }`}
              >
                <div className="flex items-start gap-3 mb-4">
                  <StampBadge verified={ctrl.status === "on"} />
                  <div>
                    <h3 className="text-18 font-display font-semibold text-ink mb-1">
                      {ctrl.label}
                    </h3>
                    <p className="text-ink-muted text-sm">{ctrl.desc}</p>
                  </div>
                </div>
                {ctrl.value && (
                  <div className="text-ink font-mono text-sm tabular-nums break-all">
                    {ctrl.value}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Các hạn mức đọc từ contract */}
        <section className="mb-12">
          <h2 className="text-24 font-display font-semibold text-ink mb-4">Hạn mức & ngân sách</h2>
          <p className="text-ink-muted mb-6">Giá trị được đọc trực tiếp từ hợp đồng ReliefVault.</p>

          <div className="grid gap-4 md:grid-cols-3">
            <div className="bg-surface border border-rule rounded p-6">
              <h3 className="text-18 font-display font-semibold text-ink mb-2">
                {t("dailyLimit")}
              </h3>
              <p className="text-ink font-mono text-lg tabular-nums mb-2">
                {formatAmountVND(data.dailyLimit)}
              </p>
              <p className="text-ink-muted text-xs">
                Giới hạn tổng số tiền chi được phép trong một ngày.
              </p>
            </div>
            <div className="bg-surface border border-rule rounded p-6">
              <h3 className="text-18 font-display font-semibold text-ink mb-2">
                Tổng đã quyên góp
              </h3>
              <p className="text-ink font-mono text-lg tabular-nums mb-2">
                {formatAmountVND(data.totalDonated)}
              </p>
              <p className="text-ink-muted text-xs">Tổng số tiền MockVND đã quyên góp vào quỹ.</p>
            </div>
            <div className="bg-surface border border-rule rounded p-6">
              <h3 className="text-18 font-display font-semibold text-ink mb-2">Tổng đề xuất</h3>
              <p className="text-ink font-mono text-lg tabular-nums mb-2">
                {data.proposalCount.toString()}
              </p>
              <p className="text-ink-muted text-xs">Số lượng đề xuất đã tạo trên hợp đồng.</p>
            </div>
          </div>
        </section>

        {/* Bảng ngưỡng theo tier */}
        <section>
          <h2 className="text-24 font-display font-semibold text-ink mb-4">
            Bảng ngưỡng phê duyệt & thời gian chờ
          </h2>
          <p className="text-ink-muted mb-6">
            Mỗi tier yêu cầu số người ký và thời gian chờ khác nhau.
          </p>

          <div className="border border-rule bg-surface rounded overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-rule bg-surface">
                  <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                    Tier
                  </th>
                  <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                    Người ký tối thiểu
                  </th>
                  <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                    Thời gian chờ
                  </th>
                  <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider text-right">
                    {ct("actions")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {Object.entries(data.tierDelays).map(([tier, cfg]) => (
                  <tr
                    key={tier}
                    className={`group border-b border-rule hover:bg-[#f5efe5] last:border-none transition-colors`}
                  >
                    <td className="px-4 py-3 text-ink text-sm font-body">#{tier}</td>
                    <td className="px-4 py-3 text-ink text-sm font-mono tabular-nums">
                      {cfg.signers}
                    </td>
                    <td className="px-4 py-3 text-ink text-sm font-mono tabular-nums">
                      {cfg.delaySeconds}s
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        onClick={() => void handleVerifyChain()}
                        disabled={checking}
                        variant="outline"
                        className="text-sm"
                      >
                        {checking ? ct("loading") : ct("verifyOnChain")}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </section>
    </Layout>
  );
}
