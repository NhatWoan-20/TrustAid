"use client";

import { useTranslations } from "next-intl";
import { useState, useEffect, useCallback } from "react";
import { useAccount, useWalletClient } from "wagmi";
import { publicClient } from "@/lib/viem";
import { reliefVaultAbi } from "@/lib/reliefVaultAbi";
import { Layout } from "@/components/layout/Layout";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { Skeleton } from "@/components/ui/Skeleton";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { formatAmountVND, formatDateVN, truncateAddress } from "@/lib/i18n";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:3001";

const CONTRACT_ADDRESS = "0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9" as const;

interface ProposalItem {
  id: string;
  pType: number;
  status: number;
  tier: number;
  amount: string;
  payout: string;
  createdAt: string;
}

interface UserSession {
  address: string;
  role: string;
}

const ROLE_LABELS: Record<string, string> = {
  OPERATOR: "Điều phối viên",
  SIGNER: "Người ký",
  GUARDIAN: "Người giám hộ",
  AUDITOR: "Kiểm toán viên",
};

export default function AdminPage() {
  const t = useTranslations("admin");
  const ct = useTranslations("common");
  const st = useTranslations("signing");
  const et = useTranslations("errors");
  const { address: walletAddress } = useAccount();
  const { data: walletClient } = useWalletClient();

  const [session, setSession] = useState<UserSession | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inbox, setInbox] = useState<ProposalItem[] | null>(null);
  const [inboxLoading, setInboxLoading] = useState(false);

  // Load role from contract (hasRole for each admin role)
  const loadRole = useCallback(async () => {
    if (!walletAddress) return;
    try {
      const roles = ["OPERATOR", "SIGNER", "GUARDIAN", "AUDITOR"] as const;
      // Map role names to bytes32 role hashes would need contract; for MVP use session role
      // Display role from session if available
    } catch {
      // ignore
    }
  }, [walletAddress]);

  // Fetch inbox from backend (requires session)
  const fetchInbox = useCallback(async () => {
    if (!session) return;
    setInboxLoading(true);
    try {
      const res = await fetch(`${API_BASE}/v1/proposals/inbox`, {
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      if (res.ok) {
        const data = await res.json();
        setInbox(data.proposals ?? []);
      } else if (res.status === 401) {
        setSession(null);
      }
    } catch {
      setInbox([]);
    } finally {
      setInboxLoading(false);
    }
  }, [session]);

  // Check existing session on mount
  useEffect(() => {
    const token = getToken();
    if (token) {
      fetch(`${API_BASE}/v1/auth/session`, {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then(async (res) => {
          if (res.ok) {
            const data = await res.json();
            setSession({ address: data.address, role: data.role });
            fetchInbox();
          }
        })
        .catch(() => {});
    }
  }, [fetchInbox]);

  function getToken(): string | undefined {
    if (typeof document === "undefined") return undefined;
    const match = document.cookie.match(/(?:^|; )\s*session_token=([^;]+)/);
    return match ? match[1] : undefined;
  }

  const handleConnect = async () => {
    if (!walletAddress) {
      setError(et("walletRequired"));
      return;
    }
    setLoading(true);
    setError(null);
    try {
      // 1. Lấy nonce từ backend
      const nonceRes = await fetch(`${API_BASE}/v1/auth/nonce`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address: walletAddress }),
      });
      if (!nonceRes.ok) throw new Error(et("generic"));
      const { nonce, domain, chainId } = await nonceRes.json();

      // 2. Xây dựng thông điệp SIWE
      const siweMessage = {
        domain,
        address: walletAddress,
        statement: "Đăng nhập vào bảng điều khiển quản trị Relief Fund Transparency.",
        uri: window.location.origin,
        version: "1",
        chainId: chainId.toString(),
        nonce,
        issuedAt: new Date().toISOString(),
      };

      const message = Object.entries(siweMessage)
        .map(([k, v]) => `${k}: ${v}`)
        .join("\n");

      // 3. Ký trong ví
      if (!walletClient) throw new Error(et("walletRequired"));
      const signature = await walletClient.signMessage({ message });

      // 4. Gửi chữ ký đến backend để lấy session
      const verifyRes = await fetch(`${API_BASE}/v1/auth/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, signature }),
      });
      if (!verifyRes.ok) throw new Error(et("signatureRejected"));
      const data = await verifyRes.json();
      setSession({ address: data.address, role: data.role });
      fetchInbox();
    } catch (err) {
      setError(err instanceof Error ? err.message : et("generic"));
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    const token = getToken();
    if (token) {
      await fetch(`${API_BASE}/v1/auth/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    setSession(null);
    setInbox(null);
  };

  if (!session) {
    return (
      <Layout>
        <section className="flex flex-col items-center justify-center min-h-[60vh]">
          <div className="bg-surface border border-rule rounded p-8 md:p-12 w-full max-w-md space-y-6">
            <h1 className="text-36 font-display font-semibold text-ink">{t("login.title")}</h1>
            <p className="text-ink-muted text-sm font-body">{t("login.desc")}</p>
            {error && (
              <div className="p-3 rounded bg-[#fbeaea] border border-[#E5736F]/30 text-xs text-[#A32D2D]">
                {error}
              </div>
            )}
            <Button
              onClick={handleConnect}
              disabled={loading || !walletAddress || !walletClient}
              className="w-full"
            >
              {loading ? "Đang xử lý…" : walletAddress ? "Kết nối ví & đăng nhập" : "Kết nối ví"}
            </Button>
            {walletAddress && !walletClient && (
              <p className="text-xs text-ink-muted">
                Vui lòng kết nối ví trong trình duyệt để tiếp tục.
              </p>
            )}
            {walletAddress && walletClient && (
              <p className="text-xs text-ink-muted">
                {t("login.connected", { address: truncateAddress(walletAddress) })}
              </p>
            )}
          </div>
        </section>
      </Layout>
    );
  }

  return (
    <AdminLayout user={session} onLogout={handleLogout}>
      <nav className="mb-8">
        <ol className="flex items-center gap-2 text-xs text-ink-muted font-body">
          <li>
            <a href="/" className="hover:text-accent transition-colors">
              {t("nav.dashboard")}
            </a>
          </li>
          <li aria-hidden="true">›</li>
          <li className="text-ink font-body">{t("dashboard.title")}</li>
        </ol>
      </nav>

      <h1 className="text-36 font-display font-semibold text-ink mb-2">{t("dashboard.title")}</h1>
      <p className="text-ink-muted mb-10">
        {t("dashboard.inbox")} — {t("dashboard.roleLabel")}:{" "}
        {ROLE_LABELS[session.role] ?? session.role}
      </p>

      {inboxLoading && (
        <section className="flex flex-col items-center justify-center h-[300px]">
          <Skeleton width="48px" height="48px" className="mb-4" />
          <Skeleton width="240px" height="20px" />
        </section>
      )}

      {!inboxLoading && inbox && inbox.length === 0 && (
        <EmptyState
          title={t("dashboard.noItems")}
          description={t("dashboard.emptyDesc")}
          action={
            <Button onClick={() => (window.location.href = "/admin/proposals/new")}>
              {t("proposalWizard.createProposal")}
            </Button>
          }
        />
      )}

      {!inboxLoading && inbox && inbox.length > 0 && (
        <div className="border border-rule bg-surface rounded overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-rule bg-surface">
                <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                  {t("common.id")}
                </th>
                <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                  {t("common.type")}
                </th>
                <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider text-right">
                  {t("common.amount")}
                </th>
                <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                  {t("common.date")}
                </th>
                <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider text-right">
                  {t("common.actions")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {inbox.map((item) => (
                <tr
                  key={item.id}
                  className="border-b border-rule last:border-none hover:bg-[#f5efe5] transition-colors"
                >
                  <td className="px-4 py-3">
                    <a
                      href={`/proposals/${item.id}`}
                      className="font-mono text-sm tabular-nums text-accent underline hover:text-accent/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded"
                    >
                      #{item.id}
                    </a>
                  </td>
                  <td className="px-4 py-3 text-ink text-sm font-body">
                    {item.pType === 0 ? t("proposalWizard.typeDisburse") : st("typeProposal")}
                  </td>
                  <td className="px-4 py-3 text-ink text-sm font-mono tabular-nums text-right">
                    {formatAmountVND(BigInt(item.amount))}
                  </td>
                  <td className="px-4 py-3 text-ink text-sm font-mono">
                    {formatDateVN(item.createdAt)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => (window.location.href = `/admin/signing`)}
                      className="w-auto"
                    >
                      {t("signing.view")}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AdminLayout>
  );
}
