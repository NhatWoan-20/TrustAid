import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import { bodyFont, displayFont, monoFont } from "@/lib/fonts";
import { Wagmi } from "@/lib/wagmi";
import { QueryClientProvider } from "@/lib/queryClient";
import "./globals.css";

export const metadata: Metadata = {
  title: "Quỹ Cứu Trợ Minh Bạch",
  description: "Sổ cái công khai cho quyên góp cứu trợ thiên tai",
};

export default async function RootLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const messages = await getMessages();

  return (
    <html lang={locale}>
      <body
        className={`
          antialiased
          ${bodyFont.variable}
          ${displayFont.variable}
          ${monoFont.variable}
          bg-paper text-ink
        `}
      >
        <NextIntlClientProvider messages={messages}>
          <QueryClientProvider>
            <Wagmi>{children}</Wagmi>
          </QueryClientProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
