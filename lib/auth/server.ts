import { createNeonAuth } from "@neon/auth/next/server";

const globalForAuth = globalThis as unknown as {
  trustvaultAuth?: ReturnType<typeof createNeonAuth>;
};

export function getAuth() {
  if (!globalForAuth.trustvaultAuth) {
    const baseUrl = process.env.NEON_AUTH_BASE_URL;
    const secret = process.env.NEON_AUTH_COOKIE_SECRET;
    if (!baseUrl || !secret) {
      throw new Error(
        "NEON_AUTH_BASE_URL and NEON_AUTH_COOKIE_SECRET must be set"
      );
    }
    globalForAuth.trustvaultAuth = createNeonAuth({
      baseUrl,
      cookies: {
        secret,
        sessionDataTtl: 3600,
      },
    });
  }
  return globalForAuth.trustvaultAuth;
}

export const auth = new Proxy({} as ReturnType<typeof createNeonAuth>, {
  get(_target, prop, receiver) {
    const instance = getAuth();
    return Reflect.get(instance, prop, receiver);
  },
});

