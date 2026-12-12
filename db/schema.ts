import {
  pgTable,
  text,
  uuid,
  integer,
  bigint,
  bigserial,
  jsonb,
  timestamp,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const profiles = pgTable("profiles", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name"),
  avatarDataUrl: text("avatar_data_url"),
  role: text("role").notNull().default("user"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const folders = pgTable(
  "folders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id),
    parentId: uuid("parent_id"),
    name: text("name").notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    deletedBy: text("deleted_by"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("folders_owner_parent_active_idx").on(
      table.ownerId,
      table.parentId,
      table.deletedAt
    ),
  ]
);

export const documents = pgTable(
  "documents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => profiles.id),
    folderId: uuid("folder_id").references(() => folders.id),
    title: text("title").notNull(),
    originalFilename: text("original_filename").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    sha256: text("sha256").notNull(),
    objectKey: text("object_key").notNull().unique(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    deletedBy: text("deleted_by"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("documents_owner_active_idx").on(table.ownerId, table.deletedAt),
    index("documents_owner_folder_active_idx").on(
      table.ownerId,
      table.folderId,
      table.deletedAt
    ),
  ]
);

export const shares = pgTable(
  "shares",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    documentId: uuid("document_id")
      .notNull()
      .references(() => documents.id),
    granteeId: text("grantee_id")
      .notNull()
      .references(() => profiles.id),
    permission: text("permission").notNull(),
    grantedBy: text("granted_by")
      .notNull()
      .references(() => profiles.id),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    revokedBy: text("revoked_by"),
  },
  (table) => [
    uniqueIndex("shares_active_unique_idx")
      .on(table.documentId, table.granteeId)
      .where(sql`${table.revokedAt} IS NULL`),
    index("shares_grantee_active_idx").on(table.granteeId, table.revokedAt),
    index("shares_doc_grantee_active_expiry_idx").on(
      table.documentId,
      table.granteeId,
      table.revokedAt,
      table.expiresAt
    ),
  ]
);

// Deliberately has NO foreign keys to profiles/documents/shares so deletes or
// cascades can never attempt an UPDATE on this append-only table.
export const auditLog = pgTable(
  "audit_log",
  {
    seq: bigserial("seq", { mode: "number" }).primaryKey(),
    id: uuid("id").notNull().unique().defaultRandom(),
    actorId: text("actor_id"),
    actorEmail: text("actor_email"),
    action: text("action").notNull(),
    documentId: uuid("document_id"),
    shareId: uuid("share_id"),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    prevHash: text("prev_hash").notNull().default(""),
    entryHash: text("entry_hash").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("audit_log_document_seq_idx").on(table.documentId, table.seq),
    index("audit_log_action_seq_idx").on(table.action, table.seq),
  ]
);

export const sessionSeen = pgTable("session_seen", {
  sessionId: text("session_id").primaryKey(),
  userId: text("user_id").notNull(),
  firstSeenAt: timestamp("first_seen_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const passwordChangeAttempts = pgTable(
  "password_change_attempts",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => profiles.id),
    attemptedAt: timestamp("attempted_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("password_change_attempts_user_time_idx").on(
      table.userId,
      table.attemptedAt
    ),
  ]
);

export const pendingSignups = pgTable("pending_signups", {
  email: text("email").primaryKey(),
  encryptedPayload: text("encrypted_payload").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const auditCheckpoints = pgTable("audit_checkpoints", {
  id: uuid("id").primaryKey().defaultRandom(),
  anchoredSeq: bigint("anchored_seq", { mode: "number" }).notNull(),
  anchoredHash: text("anchored_hash").notNull(),
  previousBrokenSeq: bigint("previous_broken_seq", { mode: "number" }),
  previousReason: text("previous_reason"),
  repairedById: text("repaired_by_id").references(() => profiles.id),
  repairedByEmail: text("repaired_by_email"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type ProfileRow = typeof profiles.$inferSelect;
export type FolderRow = typeof folders.$inferSelect;
export type DocumentRow = typeof documents.$inferSelect;
export type ShareRow = typeof shares.$inferSelect;
export type AuditLogRow = typeof auditLog.$inferSelect;

