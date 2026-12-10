import type { Metadata } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { TrustVaultRealtimeProvider } from "@/components/RealtimeProvider";
import { MotionShell } from "@/components/ui/MotionShell";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
});

const jetBrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "TrustVault — Audit Log Overview & Confidential Vault",
  description:
    "Private document sharing with server-enforced permissions, immediate revocation, and a tamper-evident audit log.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${plusJakartaSans.variable} ${jetBrainsMono.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen antialiased" suppressHydrationWarning>
        <MotionShell>
          <TrustVaultRealtimeProvider>{children}</TrustVaultRealtimeProvider>
        </MotionShell>
      </body>
    </html>
  );
}
