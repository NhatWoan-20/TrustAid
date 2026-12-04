import type { Config } from "tailwindcss";
import { twMerge } from "tailwind-merge";

/** Gộp clsx + tailwind-merge thành hàm tiện ích dùng chung (shadcn pattern). */
export function cn(...inputs: (string | undefined | null | false)[]): string {
  return twMerge(inputs.filter(Boolean).join(" "));
}

/** Tailwind config chuẩn cho dự án: tiếng Việt, font có subset vietnamese, màu xanh lá minh bạch. */
const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}", "./messages/**/*.json"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "Noto Sans JP", "Noto Sans", "system-ui", "sans-serif"],
      },
      colors: {
        /** Màu xanh lá đặc trưng cho minh bạch tài chính. */
        trust: {
          50: "#f0fdf4",
          100: "#dcfce7",
          200: "#bbf7d0",
          300: "#86efac",
          400: "#4ade80",
          500: "#22c55e",
          600: "#16a34a",
          700: "#15803d",
          800: "#166534",
          900: "#14532d",
        },
      },
    },
  },
  plugins: [],
};

export default config;
