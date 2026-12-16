"use client";

import { useTranslations } from "next-intl";
import { useState, useEffect, useCallback } from "react";
import { useAccount, useWalletClient } from "wagmi";
import { reliefVaultAbi } from "@/lib/reliefVaultAbi";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { Skeleton } from "@/components/ui/Skeleton";
import { AddressChip } from "@/components/ui/AddressChip";
import { formatAmountVND } from "@/lib/i18n";
import { cn } from "@/lib/utils";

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
  eta: number;
  flagged: boolean;
  validApprovals: string;
}

export default function GuardianPage() {
  const t = useTranslations("admin");
  const g = useTranslations("guardian");
  const ct = useTranslations("common");
  const st = useTranslations("signing");
  const et = useTranslations("errors");
  const { address: walletAddress } = useAccount();
  const { data: walletClient } = useWalletClient();

  const [items, setItems] = useState<ProposalItem[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [userRole, setUserRole] = useState<string | null>(null);

  const fetchItems = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/v1/proposals/inbox`, { credentials: "include" });
      if (!res.ok) throw new Error(et("network"));
      const data = await res.json();
      setItems(
        (data.proposals ?? ([] as Record<string, unknown>[])).map((x: Record<string, unknown>) => ({
          id: String(x.id),
          pType: Number(x.pType),
          status: Number(x.status),
          tier: Number(x.tier),
          amount: String(x.amount),
          payout: String(x.payout),
          createdAt: String(x.createdAt ?? ""),
          flagged: Boolean(x.flagged),
          validApprovals: String(x.validApprovals ?? 0),
        })),
      );
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [et]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  // Fetch role from session (F-05 fix — previously hardcoded "GUARDIAN")
  useEffect(() => {
    let mounted = true;
    fetch(`${API_BASE}/v1/auth/session`, { credentials: "include" })
      .then((res) => {
        if (!res.ok) return null;
        return res.json();
      })
      .then((data) => {
        if (mounted && data?.role) setUserRole(data.role);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const quorumMet = (item: ProposalItem) => Number(item.validApprovals) >= 3;

  const handleVeto = async (id: string) => {
    if (!walletClient) {
      setError(et("walletRequired"));
      return;
    }
    if (!window.confirm(g("confirmVeto"))) return;
    setSelectedId(id);
    setError(null);
    try {
      await walletClient.writeContract({
        address: CONTRACT_ADDRESS as `0x${string}`,
        abi: reliefVaultAbi,
        functionName: "veto",
        args: [BigInt(id)],
      });
      setError(null);
      await fetchItems();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : et("generic"));
    } finally {
      setSelectedId(null);
    }
  };

  return (
    <AdminLayout
      user={{ address: walletAddress ?? "", role: userRole ?? null }}
      onLogout={() => {}}
    >
      <nav className="mb-8">
        <ol className="flex items-center gap-2 text-xs text-ink-muted font-body">
          <li>
            <a href="/admin" className="hover:text-accent transition-colors">
              {t("nav.dashboard")}
            </a>
          </li>
          <li aria-hidden="true">›</li>
          <li className="text-ink font-body">{g("title")}</li>
        </ol>
      </nav>

      <h1 className="text-36 font-display font-semibold text-ink mb-2">{g("title")}</h1>
      <p className="text-ink-muted mb-10">{g("desc")}</p>

      {error && <ErrorState title={g("error")} description={error} onRetry={fetchItems} />}

      {loading && (
        <section className="flex flex-col items-center justify-center h-[300px]">
          <Skeleton width="48px" height="48px" className="mb-4" />
          <Skeleton width="240px" height="20px" />
        </section>
      )}

      {!loading && items && items.length === 0 && (
        <EmptyState
          title={g("noItems")}
          description="Khi có đề xuất chờ phê duyệt trong hàng đợi, nó sẽ hiển thị ở đây."
          action={
            <Button variant="outline" onClick={fetchItems}>
              {ct("retry")}
            </Button>
          }
        />
      )}

      {!loading && items && items.length > 0 && (
        <div className="border border-rule bg-surface rounded overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-rule bg-surface">
                <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                  {g("proposalId")}
                </th>
                <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                  {g("type")}
                </th>
                <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider text-right">
                  {g("amount")}
                </th>
                <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                  {g("eta")}
                </th>
                <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                  {g("status")}
                </th>
                <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider text-right">
                  {ct("common.actions")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {items.map((item) => {
                const isVetoable = item.status === 1 && !item.flagged && !quorumMet(item);
                return (
                  <tr
                    key={item.id}
                    className={cn(
                      "border-b border-rule last:border-none hover:bg-[#f5efe5] transition-colors",
                      item.flagged && "bg-[#fbeaea]/30",
                    )}
                  >
                    <td className="px-4 py-3">
                      <span className="font-mono text-sm tabular-nums text-ink">#{item.id}</span>
                      {item.flagged && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-body text-[#A32D2D] border border-[#E5736F]/30 bg-[#fbeaea] ml-2">
                          {g("flagged")}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-ink text-sm font-body">
                      {item.pType === 0 ? t("proposalWizard.typeDisburse") : st("typeSetRoot")}
                    </td>
                    <td className="px-4 py-3 text-ink text-sm font-mono tabular-nums text-right">
                      {formatAmountVND(BigInt(item.amount))}
                    </td>
                    <td className="px-4 py-3 text-ink text-sm font-mono">{item.eta}s</td>
                    <td className="px-4 py-3 text-ink text-sm font-body">
                      {item.status === 1
                        ? g("queued")
                        : item.status === 5
                          ? g("statusVetoed")
                          : g("statusOther")}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <AddressChip address={item.payout} />
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleVeto(item.id)}
                          disabled={selectedId !== null || !isVetoable || !walletClient}
                          className="w-auto"
                        >
                          {g("veto")}
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </AdminLayout>
  );
}
