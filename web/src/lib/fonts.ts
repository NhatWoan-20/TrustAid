import localFont from "@next/font/local";

/* Tiêu đề: serif có chữ Việt đầy đủ → chất "sổ sách" (docs/11 mục 3).
   Font file self-host tại web/styles/fonts/Newsreader.ttf (không CDN, đúng CSP font-src 'self'). */
export const displayFont = localFont({
  src: "../../styles/fonts/Newsreader.ttf",
  variable: "--font-display",
  display: "swap",
});

/* Thân bài/UI: Be Vietnam Pro — thiết kế cho tiếng Việt. */
export const bodyFont = localFont({
  src: "../../styles/fonts/BeVietnamPro.ttf",
  variable: "--font-body",
  display: "swap",
});

/* Hash / địa chỉ / số liệu kỹ thuật: mono có chữ Việt. */
export const monoFont = localFont({
  src: "../../styles/fonts/JetBrainsMono.ttf",
  variable: "--font-mono",
  display: "swap",
});
