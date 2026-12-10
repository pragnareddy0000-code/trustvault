export function hasDbEnv(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

export async function callJson(
  url: string,
  init?: RequestInit
): Promise<{ status: number; body: unknown }> {
  const res = await fetch(url, init);
  const body = await res.json().catch(() => null);
  return { status: res.status, body };
}

