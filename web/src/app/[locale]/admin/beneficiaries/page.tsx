"use client";

import { useTranslations } from "next-intl";
import { useState, useCallback, useEffect } from "react";
import { useAccount } from "wagmi";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:3001";

// Giới hạn file CSV (L-02): tối đa 5MB, MIME whitelist
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ACCEPTED_MIME = ["text/csv", "application/vnd.ms-excel", "text/plain"];

interface BeneficiaryRow {
  fullName: string;
  cccd: string;
  phone: string;
  address: string;
  salt: string;
  entitlementCap: string;
  regionCode: string;
}

interface MaskedRow {
  name: string;
  phone: string;
  leafIndex: number;
  leafHash: string;
}

export default function BeneficiariesPage() {
  const t = useTranslations("admin");
  const b = useTranslations("beneficiaries");
  const ct = useTranslations("common");
  const et = useTranslations("errors");
  const { address: walletAddress } = useAccount();

  const [, setCsvText] = useState("");
  const [preview, setPreview] = useState<MaskedRow[] | null>(null);
  const [rows, setRows] = useState<BeneficiaryRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [registryRoot, setRegistryRoot] = useState<string | null>(null);
  const [leafCount, setLeafCount] = useState<number | null>(null);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [kek, setKek] = useState<string | null>(null);

  // Mask PII: CCCD 079****123, SĐT 079****123
  function maskId(value: string): string {
    if (value.length <= 4) return value;
    return value.slice(0, 3) + "*".repeat(value.length - 7) + value.slice(-3);
  }
  function maskName(value: string): string {
    if (value.length <= 2) return value;
    return value.slice(0, 1) + "*".repeat(value.length - 2) + value.slice(-1);
  }

  /** Sinh KEK 32 byte ngẫu nhiên (Web Crypto API, chạy trong trình duyệt). */
  function generateKek(): string {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    return btoa(String.fromCharCode(...bytes));
  }

  /** Mã hoá giá trị bằng AES-256-GCM với KEK (base64). Trả về iv:ciphertext base64. */
  async function encryptWithKek(value: string, kekBase64: string): Promise<string> {
    const keyMaterial = await crypto.subtle.importKey(
      "raw",
      Uint8Array.from(atob(kekBase64), (c) => c.charCodeAt(0)),
      { name: "AES-GCM" },
      false,
      ["encrypt"],
    );
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(value);
    const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, keyMaterial, encoded);
    const ivB64 = btoa(String.fromCharCode(...Array.from(iv)));
    const ctB64 = btoa(String.fromCharCode(...Array.from(new Uint8Array(ciphertext))));
    return `${ivB64}:${ctB64}`;
  }

  const parseCsv = useCallback((text: string): BeneficiaryRow[] => {
    const lines = text.trim().split("\n");
    if (lines.length < 2) return [];
    const header = lines[0]!.split(",");
    const idx: Record<string, number> = {};
    header.forEach((h, i) => {
      idx[h.trim()] = i;
    });
    return lines
      .slice(1)
      .filter((l) => l.trim())
      .map((l) => {
        const cols = l.split(",");
        return {
          fullName: cols[idx["fullName"] ?? -1] ?? "",
          cccd: cols[idx["cccd"] ?? -1] ?? "",
          phone: cols[idx["phone"] ?? -1] ?? "",
          address: cols[idx["address"] ?? -1] ?? "",
          salt: cols[idx["salt"] ?? -1] ?? "",
          entitlementCap: cols[idx["entitlementCap"] ?? -1] ?? "",
          regionCode: cols[idx["regionCode"] ?? -1] ?? "",
        };
      });
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // L-02: kiểm tra kích thước và MIME trước khi đọc
    if (file.size > MAX_FILE_SIZE) {
      setError(b("error", { message: "File quá lớn (tối đa 5MB)." }));
      return;
    }
    if (!ACCEPTED_MIME.includes(file.type) && !file.name.toLowerCase().endsWith(".csv")) {
      setError(b("error", { message: "Chỉ chấp nhận file .csv." }));
      return;
    }

    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      setCsvText(text);
      try {
        const parsed = parseCsv(text);
        setRows(parsed);
        setPreview(
          parsed.map((r) => ({
            name: maskName(r.fullName),
            phone: maskId(r.phone),
            leafIndex: 0,
            leafHash: "0x" + "00".repeat(32),
          })),
        );
        setError(null);
      } catch {
        setError(et("generic"));
      }
    };
    reader.readAsText(file);
  };

  // Fetch role from session (F-05 fix — previously hardcoded "OPERATOR")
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

  const handleImport = async () => {
    if (!rows.length) {
      setError(b("error", { message: "Không có dữ liệu CSV" }));
      return;
    }
    // H-01: sinh KEK mỗi lần import, KHÔNG được gửi kek lên backend.
    const kekBase64 = generateKek();
    setKek(kekBase64);
    setLoading(true);
    setError(null);
    try {
      const encRows = await Promise.all(
        rows.map(async (r) => ({
          nameEnc: await encryptWithKek(r.fullName, kekBase64),
          cccdEnc: await encryptWithKek(r.cccd, kekBase64),
          phoneEnc: await encryptWithKek(r.phone, kekBase64),
          addressEnc: await encryptWithKek(r.address, kekBase64),
          saltEnc: await encryptWithKek(r.salt, kekBase64),
          entitlementCap: r.entitlementCap,
          regionCode: r.regionCode,
        })),
      );
      const res = await fetch(`${API_BASE}/v1/beneficiaries/import`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          rows: encRows,
          registryVersion: Date.now(),
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || et("generic"));
      }
      const data = await res.json();
      setRegistryRoot(data.root);
      setLeafCount(data.leafCount);
      setPreview(
        rows.map((r, i) => ({
          name: maskName(r.fullName),
          phone: maskId(r.phone),
          leafIndex: i,
          leafHash: data.root, // placeholder
        })),
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : b("error", { message: et("generic") }));
    } finally {
      setLoading(false);
    }
  };

  const handleBuildRegistry = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/v1/registry/build`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          version: Date.now(),
          leaves: rows.map(() => "0x" + "00".repeat(32)),
        }),
      });
      if (!res.ok) throw new Error(et("generic"));
      const data = await res.json();
      setRegistryRoot(data.root);
      setLeafCount(data.leafCount);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : et("generic"));
    } finally {
      setLoading(false);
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
          <li className="text-ink font-body">{b("title")}</li>
        </ol>
      </nav>

      <h1 className="text-36 font-display font-semibold text-ink mb-2">{b("title")}</h1>
      <p className="text-ink-muted mb-10">{b("desc")}</p>

      {error && (
        <ErrorState
          title={b("error", { message: "" })}
          description={error}
          onRetry={() => setError(null)}
        />
      )}

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Import */}
        <section className="bg-surface border border-rule rounded p-6 space-y-4">
          <h2 className="text-22 font-display font-semibold text-ink">{b("import")}</h2>
          <p className="text-ink-muted text-sm font-body">{b("importDesc")}</p>
          <div className="flex flex-col gap-3">
            <label className="flex items-center gap-3 rounded border border-rule bg-surface px-4 py-3 cursor-pointer">
              <input type="file" accept=".csv" onChange={handleFileChange} className="sr-only" />
              <span className="text-ink text-sm font-body">{b("file")}</span>
            </label>
            <Button onClick={handleImport} disabled={loading || !rows.length} className="w-auto">
              {loading ? b("processing") : b("upload")}
            </Button>
          </div>
          <p className="text-ink-muted text-xs font-body">{b("privacy")}</p>
        </section>

        {/* Preview */}
        <section className="bg-surface border border-rule rounded p-6 space-y-4">
          <h2 className="text-22 font-display font-semibold text-ink">{b("preview")}</h2>
          {!preview || preview.length === 0 ? (
            <EmptyState title={b("noRows")} description={b("noRowsDesc")} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-rule bg-surface">
                    <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                      {b("maskedName")}
                    </th>
                    <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                      {b("maskedPhone")}
                    </th>
                    <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                      {b("leafIndex")}
                    </th>
                    <th className="px-4 py-3 text-ink-muted text-xs font-body uppercase tracking-wider">
                      {b("leafHash")}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule">
                  {preview.slice(0, 10).map((row, i) => (
                    <tr key={i} className="border-b border-rule last:border-none">
                      <td className="px-4 py-3 text-ink text-sm font-body">{row.name}</td>
                      <td className="px-4 py-3 text-ink text-sm font-mono tabular-nums">
                        {row.phone}
                      </td>
                      <td className="px-4 py-3 text-ink text-sm font-mono tabular-nums">
                        {row.leafIndex}
                      </td>
                      <td className="px-4 py-3 text-ink text-sm font-mono tabular-nums truncate max-w-xs">
                        {row.leafHash}
                      </td>
                    </tr>
                  ))}
                  {preview.length > 10 && (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-4 py-3 text-ink-muted text-sm font-body text-center"
                      >
                        {b("moreRows", { count: preview.length - 10 })}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </section>

      {/* Build registry */}
      <section className="mt-8 bg-surface border border-rule rounded p-6 space-y-4">
        <h2 className="text-22 font-display font-semibold text-ink">{b("buildRegistry")}</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <span className="text-ink-muted text-xs block">{b("registryRoot")}</span>
            <span className="text-ink font-mono tabular-nums truncate block">
              {registryRoot ?? ct("empty")}
            </span>
          </div>
          <div>
            <span className="text-ink-muted text-xs block">{b("leafCount")}</span>
            <span className="text-ink font-mono tabular-nums">{leafCount ?? ct("empty")}</span>
          </div>
          <div>
            <Button onClick={handleBuildRegistry} disabled={loading} className="w-auto">
              {loading ? b("building") : b("buildRegistry")}
            </Button>
          </div>
        </div>
        {registryRoot && (
          <div className="mt-4">
            <Button
              onClick={() => (window.location.href = "/admin/proposals/new")}
              className="w-auto"
            >
              {b("createProposal")}
            </Button>
          </div>
        )}
      </section>
    </AdminLayout>
  );
}
