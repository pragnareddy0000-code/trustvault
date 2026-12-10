import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { profiles } from "@/db/schema";

export interface TestUser {
  id: string;
  email: string;
  name: string;
  role: "user" | "admin";
}

export async function createTestUser(
  prefix: string,
  role: "user" | "admin" = "user"
): Promise<TestUser> {
  const id = crypto.randomUUID();
  const email = `${prefix}-${id.slice(0, 8)}@test.trustvault.local`;
  const name = `${prefix} Test`;

  await db.insert(profiles).values({
    id,
    email,
    name,
    role,
  });

  return { id, email, name, role };
}

export async function deleteTestProfileIfUnused(userId: string) {
  await db.delete(profiles).where(eq(profiles.id, userId)).catch(() => {});
}

