export type AccessLevel =
  | "none"
  | "view_once"
  | "view"
  | "download"
  | "owner"
  | "admin";

export type DocumentOperation =
  | "read_metadata"
  | "view"
  | "download"
  | "share"
  | "revoke"
  | "change_permission"
  | "update"
  | "delete"
  | "read_audit";

const LEVEL_RANK: Record<AccessLevel, number> = {
  none: 0,
  view_once: 1,
  view: 2,
  download: 3,
  owner: 4,
  admin: 5,
};

const REQUIRED_LEVEL: Record<DocumentOperation, AccessLevel> = {
  read_metadata: "view_once",
  view: "view_once",
  download: "download",
  share: "owner",
  revoke: "owner",
  change_permission: "owner",
  update: "owner",
  delete: "owner",
  read_audit: "owner",
};

export function hasRequiredLevel(
  actual: AccessLevel,
  operation: DocumentOperation
): boolean {
  const needed = REQUIRED_LEVEL[operation];
  return LEVEL_RANK[actual] >= LEVEL_RANK[needed];
}
