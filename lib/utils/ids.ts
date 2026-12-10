import { z } from "zod";

const uuidSchema = z.string().uuid();

export function isValidUuid(value: unknown): value is string {
  return uuidSchema.safeParse(value).success;
}

export function parseUuid(value: unknown): string | null {
  const parsed = uuidSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

