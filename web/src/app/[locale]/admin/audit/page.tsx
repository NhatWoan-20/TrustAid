"use client";

import { useTranslations } from "next-intl";
import { useState, useEffect, useCallback } from "react";
import { useAccount } from "wagmi";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { Skeleton } from "@/components/ui/Skeleton";
import { formatDateVN } from "@/lib/i18n";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:3001";

interface AuditLog {
  id: string;
  actor: string;
  action: string;
  subjectRef: string;
  createdAt: string;
  metaJson: Record<string, unknown>;
}

export default function AuditPage() {
  const t = useTranslations("admin");
  const a = useTranslations("audit");
  const ct = useTranslations("common");
  const et = useTranslations("errors");
  const { address: walletAddress } = useAccount();

  const [logs, setLogs] = useState<AuditLog[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [userRole, setUserRole] = useState<string | null>(null);

  // `et` (useTranslations) is stable per render; adding it to deps changes nothing behaviorally.
  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/v1/audit-log`, { credentials: "include" });
      if (!res.ok) throw new Error(et("network"));
      const data = await res.json();
      setLogs(data.logs ?? []);
    } catch {
      setLogs([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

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
          <li className="text-ink font-body">{t("nav.audit")}</li>
        </ol>
      </nav>

      <h1 className="text-36 font-display font-semibold text-ink mb-2">{a("title")}</h1>
      <p className="text-ink-muted mb-10">{a("desc")}</p>

      {error && <ErrorState title={et("generic")} description={error} onRetry={fetchLogs} />}

      {loading && (
        <section className="flex flex-col items-center justify-center h-[300px]">
          <Skeleton width="48px" height="48px" className="mb-4" />
          <Skeleton width="240px" height="20px" />
        </section>
      )}

      {!loading && logs && logs.length === 0 && (
        <EmptyState
          title={a("emptyTitle")}
          description={a("emptyDesc")}
          action={
            <Button variant="outline" onClick={fetchLogs}>
              {ct("retry")}
            </Button>
          }
        />
      )}

      {!loading && logs && logs.length > 0 && (
        <div className="border border-rule bg-surface rounded overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-rule bg-surface">
                <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                  {a("time")}
                </th>
                <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                  {a("actor")}
                </th>
                <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                  {a("action")}
                </th>
                <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                  {a("subject")}
                </th>
                <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider text-right">
                  {a("details")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {logs.map((log) => (
                <tr
                  key={log.id}
                  className="border-b border-rule last:border-none hover:bg-[#f5efe5] transition-colors"
                >
                  <td className="px-4 py-3 text-ink text-sm font-mono tabular-nums">
                    {formatDateVN(log.createdAt)}
                  </td>
                  <td className="px-4 py-3 text-ink text-sm font-mono tabular-nums truncate max-w-xs">
                    {log.actor}
                  </td>
                  <td className="px-4 py-3 text-ink text-sm font-body">{log.action}</td>
                  <td className="px-4 py-3 text-ink text-sm font-mono tabular-nums truncate max-w-xs">
                    {log.subjectRef}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button variant="outline" size="sm" className="w-auto">
                      {a("viewDetails")}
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
