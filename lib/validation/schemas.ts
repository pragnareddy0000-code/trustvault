import { z } from "zod";

export const uuidSchema = z.string().uuid("Invalid UUID");

export const documentScopeSchema = z.enum(["owned", "shared"]).default("owned");

export const sharePermissionSchema = z.enum(["view", "view_once", "download"]);

export const createShareSchema = z.object({
  email: z.string().trim().email("Valid email is required").max(320),
  permission: sharePermissionSchema,
  expiresAt: z.unknown().optional(),
});

export const patchShareSchema = z
  .object({
    permission: sharePermissionSchema.optional(),
    expiresAt: z.unknown().optional(),
  })
  .refine(
    (data) => data.permission !== undefined || data.expiresAt !== undefined,
    { message: "Provide permission or expiresAt to update" }
  );

export const paginationQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export const auditFilterQuerySchema = paginationQuerySchema.extend({
  action: z
    .enum([
      "login",
      "logout",
      "login_failed",
      "upload",
      "view",
      "download",
      "share",
      "revoke",
      "delete",
      "access_denied",
      "password_changed",
      "sessions_revoked",
      "audit_repaired",
    ])
    .optional(),
  documentId: z.string().uuid().optional(),
});

export const auditSummaryRangeSchema = z.enum(["7d", "30d", "90d"]).default("30d");
export const auditSummaryTabSchema = z
  .enum(["authorized", "protected", "alerts"])
  .default("authorized");

export const auditSummaryQuerySchema = z.object({
  range: auditSummaryRangeSchema,
  tab: auditSummaryTabSchema.optional(),
  documentId: z.string().uuid().optional(),
});

export const updateProfileNameSchema = z
  .string()
  .trim()
  .min(1, "Name is required")
  .max(80, "Name must be 80 characters or fewer")
  .refine((val) => !/[\u0000-\u001F\u007F]/.test(val), {
    message: "Name cannot contain control characters",
  })
  .refine((val) => !/[<>]/.test(val), {
    message: "Name cannot contain < or > characters",
  });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: z
      .string()
      .min(10, "New password must be at least 10 characters")
      .max(128, "New password must be 128 characters or fewer"),
    confirmPassword: z.string().min(1, "Please confirm your new password"),
  })
  .refine((d) => d.newPassword !== d.currentPassword, {
    message: "New password must be different from your current password",
    path: ["newPassword"],
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: "New password and confirmation do not match",
    path: ["confirmPassword"],
  });

export const meActivityQuerySchema = z.object({
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .default(10)
    .transform((n) => Math.min(n, 50)),
});

export const realtimeRequestSchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .optional()
  .default({ limit: 50 });

export const folderNameSchema = z
  .string()
  .trim()
  .min(1, "Folder name is required")
  .max(100, "Folder name must be 100 characters or fewer")
  .refine((val) => !/[\u0000-\u001F\u007F]/.test(val), {
    message: "Folder name cannot contain control characters",
  })
  .refine((val) => !/[<>\/\\]/.test(val), {
    message: "Folder name cannot contain /, \\, <, or > characters",
  });

export const createFolderSchema = z.object({
  name: folderNameSchema,
  parentId: uuidSchema.nullable().optional(),
});

export const renameFolderSchema = z.object({
  name: folderNameSchema,
});

export const moveDocumentSchema = z.object({
  folderId: uuidSchema.nullable(),
});

export function sanitizeFilename(rawName: string): string {
  const base = rawName.split(/[/\\]/).pop() || "document";
  const cleaned = base.replace(/[^\w.\- ()]/g, "_").trim();
  return cleaned.slice(0, 180) || "document";
}

