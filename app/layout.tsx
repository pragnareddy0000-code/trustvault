import type { Metadata } from "next";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import "./globals.css";
import { TrustVaultRealtimeProvider } from "@/components/RealtimeProvider";
import { MotionShell } from "@/components/ui/MotionShell";

export const metadata: Metadata = {
  title: "TrustVault — Secure Document Management & Controlled Sharing",
  description:
    "Store, manage, and share confidential documents with server-enforced permissions, immediate revocation, and a tamper-evident audit log.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning>
      <body
        className="min-h-screen bg-[#F5F5F5] text-[#111111] antialiased"
        suppressHydrationWarning
      >
        <MotionShell>
          <TrustVaultRealtimeProvider>{children}</TrustVaultRealtimeProvider>
        </MotionShell>
      </body>
    </html>
  );
}
