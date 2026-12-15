"use client";

import { cn } from "@/lib/utils";

/** Khung 12 cột bất đối xứng (docs/11 mục 4):
 * - Desktop: cột chính 8 cột, cột "bằng chứng" 4 cột bên phải.
 * - Mobile: xếp dọc, cột bằng chứng kéo xuống dưới.
 * Tránh lưới 3 thẻ đều nhau.
 */
export function Layout({
  children,
  evidence,
}: {
  children: React.ReactNode;
  evidence?: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-paper text-ink">
      <main className="mx-auto px-6 py-8 max-w-6xl">
        {/* Layout 12 cột bất đối xứng: main (8 col) + evidence sidebar (4 col) */}
        <div className={cn("grid grid-cols-12 gap-8", evidence ? "md:grid-cols-12" : "")}>
          <div className={cn("col-span-12 md:col-span-8", evidence ? "" : "mx-auto md:max-w-3xl")}>
            {children}
          </div>
          {evidence && <aside className="col-span-12 md:col-span-4 sticky top-8">{evidence}</aside>}
        </div>
      </main>
    </div>
  );
}
