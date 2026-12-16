"use client";

import { useTranslations } from "next-intl";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { useAccount } from "wagmi";
import { Button } from "@/components/ui/Button";

/** Hộp-admin layout: thanh bên vai trò-nhận biết, không hard-code vai trò. */
interface AdminLayoutProps {
  children: React.ReactNode;
  user: { address: string; role: string | null } | null;
  onLogout: () => void;
}

const NAV_ITEMS = [
  { key: "dashboard", labelKey: "nav.dashboard", href: "/admin", roles: null },
  { key: "proposals", labelKey: "nav.proposals", href: "/admin/proposals", roles: null },
  {
    key: "newProposal",
    labelKey: "nav.newProposal",
    href: "/admin/proposals/new",
    roles: ["OPERATOR"],
  },
  { key: "signing", labelKey: "nav.signing", href: "/admin/signing", roles: ["SIGNER"] },
  {
    key: "beneficiaries",
    labelKey: "nav.beneficiaries",
    href: "/admin/beneficiaries",
    roles: ["OPERATOR"],
  },
  { key: "audit", labelKey: "nav.audit", href: "/admin/audit", roles: ["AUDITOR", "GUARDIAN"] },
] as const;

type Role = (typeof NAV_ITEMS)[number]["roles"];

export function AdminLayout({ children, user, onLogout }: AdminLayoutProps) {
  const t = useTranslations("admin");
  const ct = useTranslations("common");
  const pathname = usePathname();
  useAccount();

  const role = user?.role ?? null;
  const visibleNav = NAV_ITEMS.filter(
    (item) => !item.roles || (role && (item.roles as readonly string[]).includes(role)),
  );

  return (
    <div className="min-h-screen bg-paper text-ink">
      <header className="border-b border-rule bg-surface sticky top-0 z-20">
        <div className="mx-auto px-6 py-4 max-w-6xl flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="font-display font-semibold text-22 text-ink tracking-tight">
              {ct("appName")}
            </span>
            <span className="text-ink-muted text-xs font-body uppercase tracking-wider">
              {t("title")} · {t("modeLabel")}
            </span>
          </div>
          <nav className="hidden md:flex items-center gap-6 text-sm font-body">
            {visibleNav.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  className={`px-3 py-2 rounded font-medium transition-colors ${
                    isActive
                      ? "bg-accent text-white"
                      : "text-ink-muted hover:text-accent border border-transparent hover:border-rule"
                  }`}
                >
                  {t(item.labelKey)}
                </Link>
              );
            })}
          </nav>
          <div className="flex items-center gap-3">
            {user ? (
              <>
                <span className="hidden sm:inline text-xs text-ink-muted font-body">
                  {t("login.role", { role: user.role })}
                </span>
                <Button variant="outline" size="sm" onClick={onLogout} className="w-auto">
                  {t("nav.logout")}
                </Button>
              </>
            ) : (
              <Button onClick={() => {}} className="w-auto hidden sm:inline">
                {t("login.connect")}
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto px-6 py-8 max-w-6xl">{children}</main>

      <footer className="border-t border-rule bg-surface mt-auto py-6">
        <div className="mx-auto px-6 max-w-6xl text-xs text-ink-muted">
          Hệ thống chạy chế độ <strong>{t("modeLabel")}</strong> — {t("footerDesc")}
        </div>
      </footer>
    </div>
  );
}
