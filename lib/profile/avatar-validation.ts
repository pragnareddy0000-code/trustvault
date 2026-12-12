import { BadRequestError } from "@/lib/authz/errors";

export const MAX_AVATAR_DECODED_BYTES = 512 * 1024; // 512 KB cap for 256x256 cropped avatar

const DATA_URL_RE =
  /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/;

function hasMagicBytes(buf: Buffer, sig: number[], offset = 0): boolean {
  if (buf.length < offset + sig.length) return false;
  return sig.every((b, idx) => buf[offset + idx] === b);
}

function matchesImageMagicBytes(
  subtype: "jpeg" | "png" | "webp",
  buf: Buffer
): boolean {
  if (subtype === "jpeg") {
    return hasMagicBytes(buf, [0xff, 0xd8, 0xff]);
  }
  if (subtype === "png") {
    return hasMagicBytes(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  }
  if (subtype === "webp") {
    return (
      hasMagicBytes(buf, [0x52, 0x49, 0x46, 0x46], 0) &&
      hasMagicBytes(buf, [0x57, 0x45, 0x42, 0x50], 8)
    );
  }
  return false;
}

/**
 * Validates that an uploaded avatar is a genuine JPEG, PNG, or WebP base64
 * data URL within the 512 KB decoded cap and returns a canonicalized data URL.
 */
export function validateAndNormalizeAvatarDataUrl(raw: unknown): string {
  if (typeof raw !== "string") {
    throw new BadRequestError("Profile photo must be an image data URL.");
  }

  const trimmed = raw.trim();
  const match = DATA_URL_RE.exec(trimmed);
  if (!match) {
    throw new BadRequestError(
      "Profile photo must be a valid JPG, PNG, or WebP image."
    );
  }

  const subtype = match[1] as "jpeg" | "png" | "webp";
  const base64Body = match[2];
  if (base64Body.length % 4 !== 0) {
    throw new BadRequestError("Malformed base64 image payload.");
  }

  const decoded = Buffer.from(base64Body, "base64");
  if (decoded.length === 0) {
    throw new BadRequestError("Selected image file is empty.");
  }
  if (decoded.length > MAX_AVATAR_DECODED_BYTES) {
    throw new BadRequestError(
      "Processed profile photo must be 512 KB or smaller."
    );
  }

  if (!matchesImageMagicBytes(subtype, decoded)) {
    throw new BadRequestError(
      "Image bytes do not match the declared JPG, PNG, or WebP format."
    );
  }

  return `data:image/${subtype};base64,${decoded.toString("base64")}`;
}
