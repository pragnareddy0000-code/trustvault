import { headers } from "next/headers";

export async function resolveAppOrigin(): Promise<string> {
  const headerStore = await headers();
  const origin = headerStore.get("origin");
  if (origin) return origin.replace(/\/$/, "");

  const host = headerStore.get("x-forwarded-host") || headerStore.get("host");
  if (host) {
    const proto =
      headerStore.get("x-forwarded-proto") ||
      (host.startsWith("localhost") || host.startsWith("127.0.0.1")
        ? "http"
        : "https");
    return `${proto}://${host}`;
  }

  return (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
}
