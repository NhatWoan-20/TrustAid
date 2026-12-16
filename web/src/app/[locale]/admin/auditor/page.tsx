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

export default function AuditorPage() {
  const t = useTranslations("admin");
  const a = useTranslations("auditor");
  const ct = useTranslations("common");
  const st = useTranslations("signing");
  const et = useTranslations("errors");
  const { address: walletAddress } = useAccount();
  const { data: walletClient } = useWalletClient();

  const [items, setItems] = useState<ProposalItem[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [flaggingId, setFlaggingId] = useState<string | null>(null);
  const [revealingId, setRevealingId] = useState<string | null>(null);
  const [reasonHash, setReasonHash] = useState("");
  const [newEta, setNewEta] = useState("");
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
          eta: Number(x.eta ?? 0),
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

  // Fetch role from session (F-05 fix — previously hardcoded "AUDITOR")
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

  const handleFlag = async (id: string) => {
    if (!walletClient) {
      setError(et("walletRequired"));
      return;
    }
    if (!window.confirm(a("confirmFlag"))) return;
    if (!/^0x[0-9a-fA-F]{64}$/.test(reasonHash)) {
      setError(a("reasonHash"));
      return;
    }
    setFlaggingId(id);
    setError(null);
    try {
      await walletClient.writeContract({
        address: CONTRACT_ADDRESS as `0x${string}`,
        abi: reliefVaultAbi,
        functionName: "flag",
        args: [BigInt(id), reasonHash as `0x${string}`],
      });
      setError(null);
      await fetchItems();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : et("generic"));
    } finally {
      setFlaggingId(null);
    }
  };

  const handleReveal = async (id: string) => {
    setRevealingId(id);
    setError(null);
    try {
      const body: { proposalId: number; reasonHash: string; newEta?: number } = {
        proposalId: Number(id),
        reasonHash,
      };
      if (newEta) {
        const etaNum = Number(newEta);
        if (!Number.isFinite(etaNum) || etaNum < 0 || etaNum > 365 * 24 * 60 * 60) {
          setError(a("error", { message: "ETA mới phải là số giây từ 0 đến 1 năm." }));
          return;
        }
        body.newEta = etaNum;
      }
      const res = await fetch(`${API_BASE}/v1/auditor/reveal`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(et("generic"));
      await res.json();
      setError(null);
      await fetchItems();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : et("generic"));
    } finally {
      setRevealingId(null);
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
          <li className="text-ink font-body">{a("title")}</li>
        </ol>
      </nav>

      <h1 className="text-36 font-display font-semibold text-ink mb-2">{a("title")}</h1>
      <p className="text-ink-muted mb-10">{a("desc")}</p>

      {error && <ErrorState title={a("error")} description={error} />}

      {loading && (
        <section className="flex flex-col items-center justify-center h-[300px]">
          <Skeleton width="48px" height="48px" className="mb-4" />
          <Skeleton width="240px" height="20px" />
        </section>
      )}

      {!loading && items && items.length === 0 && (
        <EmptyState
          title={a("noItems")}
          description="Khi có đề xuất cần kiểm toán, nó sẽ hiển thị ở đây."
          action={
            <Button variant="outline" onClick={fetchItems}>
              {ct("retry")}
            </Button>
          }
        />
      )}

      {!loading && items && items.length > 0 && (
        <>
          <section className="bg-surface border border-rule rounded p-6 mb-8">
            <h2 className="text-22 font-display font-semibold text-ink mb-3">{a("reasonHash")}</h2>
            <p className="text-ink-muted text-sm font-body mb-4">{a("reasonPlaceholder")}</p>
            <input
              type="text"
              value={reasonHash}
              onChange={(e) => setReasonHash(e.target.value)}
              placeholder={a("reasonPlaceholder")}
              className="w-full md:w-96 border border-rule rounded bg-paper px-3 py-2 text-sm font-mono text-ink focus:outline-none focus:ring-2 focus:ring-accent"
            />
            <input
              type="number"
              min="0"
              value={newEta}
              onChange={(e) => setNewEta(e.target.value)}
              placeholder={a("newEta")}
              className="w-full md:w-48 border border-rule rounded bg-paper px-3 py-2 text-sm font-mono text-ink focus:outline-none focus:ring-2 focus:ring-accent mt-3 md:mt-0 md:ml-4"
            />
            <p className="text-ink-muted text-xs mt-2 font-body">
              ETA mới (giây) sẽ được áp dụng khi yêu cầu selective disclosure.
            </p>
          </section>

          <div className="border border-rule bg-surface rounded overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-rule bg-surface">
                  <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                    {a("proposalId")}
                  </th>
                  <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                    {a("type")}
                  </th>
                  <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider text-right">
                    {a("amount")}
                  </th>
                  <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                    {a("eta")}
                  </th>
                  <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                    {a("status")}
                  </th>
                  <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider text-right">
                    {ct("actions")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {items.map((item) => (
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
                          {a("flagged")}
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
                        ? a("queued")
                        : item.status === 5
                          ? a("statusVetoed")
                          : a("statusOther")}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <AddressChip address={item.payout} />
                      <div className="flex flex-col sm:flex-row gap-2">
                        {!item.flagged && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleFlag(item.id)}
                            disabled={
                              flaggingId !== null ||
                              !walletClient ||
                              !/^0x[0-9a-fA-F]{64}$/.test(reasonHash)
                            }
                            className="w-auto"
                          >
                            {flaggingId === item.id ? a("flagging") : a("flag")}
                          </Button>
                        )}
                        {item.flagged && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleReveal(item.id)}
                            disabled={revealingId !== null}
                            className="w-auto"
                          >
                            {revealingId === item.id ? a("revealing") : a("reveal")}
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </AdminLayout>
  );
}
