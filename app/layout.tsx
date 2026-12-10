import type { Metadata } from "next";
import "./globals.css";
import { TrustVaultRealtimeProvider } from "@/components/RealtimeProvider";

export const metadata: Metadata = {
  title: "TrustVault — Secure Document Sharing & Tamper-Evident Audit",
  description:
    "Private document sharing with server-enforced permissions, immediate revocation, and a hash-chained append-only audit log.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen antialiased" suppressHydrationWarning>
        <TrustVaultRealtimeProvider>{children}</TrustVaultRealtimeProvider>
      </body>
    </html>
  );
}

