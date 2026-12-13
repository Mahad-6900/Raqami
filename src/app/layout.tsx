import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Sora } from "next/font/google";
import { Toaster } from "sonner";
import DeferredAssistant from "@/components/ai/deferred-assistant";
import { LanguageProvider } from "@/components/i18n/language-provider";
import IntroGate from "@/components/splash/intro-gate";
import { isRtl, languageFromCookie } from "@/lib/i18n";
import "./globals.css";

export const metadata: Metadata = {
  title: "RAQAMI — Banking Made Smarter",
  description:
    "RAQAMI is a Pakistani digital banking and payments platform: wallets, transfers, debit cards, bill payments and a double-entry ledger.",
  applicationName: "RAQAMI",
  keywords: ["RAQAMI", "digital bank Pakistan", "wallet", "fintech", "payments"],
  icons: {
    icon: [{ url: "/favicon.svg", type: "image/svg+xml" }],
    apple: "/logo-mark.svg",
  },
};

const sora = Sora({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-sora",
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#111A17",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const lang = languageFromCookie(cookieStore.get("raqami_lang")?.value);
const introSeen = false;
  return (
    <html lang={lang} dir="ltr" data-lang={lang} className={sora.variable}>
      <body>
        <LanguageProvider initialLang={lang}>
          <IntroGate serverSeen={introSeen} />
          {children}
          <DeferredAssistant />
        </LanguageProvider>
        <Toaster
          theme="dark"
          position="top-right"
          toastOptions={{
            style: {
              background: "#19231F",
              border: "1px solid #26332C",
              color: "#F4F8F5",
            },
          }}
        />
      </body>
    </html>
  );
}
