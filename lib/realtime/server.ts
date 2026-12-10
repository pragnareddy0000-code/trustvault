import { createRealtime } from "@neon/realtime/server";
import { drizzleAdapter } from "@neon/realtime-drizzle";

const globalForRealtime = globalThis as unknown as {
  trustvaultRealtime?: ReturnType<typeof createRealtime>;
};

export function getRealtime() {
  if (!globalForRealtime.trustvaultRealtime) {
    const secret = process.env.NEON_REALTIME_SECRET;
    if (!secret) {
      throw new Error("NEON_REALTIME_SECRET environment variable is not set");
    }

    globalForRealtime.trustvaultRealtime = createRealtime({
      secret,
      db: process.env.NEON_REALTIME_DB || "neondb",
      adapter: drizzleAdapter(),
    });
  }
  return globalForRealtime.trustvaultRealtime;
}

