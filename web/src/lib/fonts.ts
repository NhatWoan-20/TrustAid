import { Newsreader, Be_Vietnam_Pro, JetBrains_Mono } from "next/font/google";

/* Tiêu đề: serif có chữ Việt đầy đủ → chất "sổ sách" (docs/11 mục 3). */
export const displayFont = Newsreader({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "600"],
  variable: "--font-display",
  display: "swap",
});

/* Thân bài/UI: Be Vietnam Pro — thiết kế cho tiếng Việt. */
export const bodyFont = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600"],
  variable: "--font-body",
  display: "swap",
});

/* Hash / địa chỉ / số liệu kỹ thuật: mono có chữ Việt. */
export const monoFont = JetBrains_Mono({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500"],
  variable: "--font-mono",
  display: "swap",
});
