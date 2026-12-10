import crypto from "node:crypto";
import {
  BadRequestError,
  PayloadTooLargeError,
} from "@/lib/authz/errors";

export const DEFAULT_MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB

export function getMaxUploadBytes(): number {
  const parsed = Number(process.env.MAX_UPLOAD_BYTES);
  if (Number.isFinite(parsed) && parsed > 0) {
    return parsed;
  }
  return DEFAULT_MAX_UPLOAD_BYTES;
}

/**
 * Reads a File/Blob stream chunk by chunk, enforcing the hard byte cap
 * server-side (never trusting Content-Length) while computing SHA-256.
 */
export async function readStreamWithLimit(
  file: Blob,
  maxBytes = getMaxUploadBytes()
): Promise<{ buffer: Buffer; sizeBytes: number; sha256: string }> {
  const reader = file.stream().getReader();
  const chunks: Buffer[] = [];
  const hash = crypto.createHash("sha256");
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;

      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel("Upload exceeds size limit");
        throw new PayloadTooLargeError(
          `Upload exceeds maximum size of ${maxBytes} bytes`
        );
      }

      const buf = Buffer.from(value);
      hash.update(buf);
      chunks.push(buf);
    }
  } finally {
    reader.releaseLock();
  }

  if (total === 0) {
    throw new BadRequestError("Uploaded file must not be empty");
  }

  return {
    buffer: Buffer.concat(chunks, total),
    sizeBytes: total,
    sha256: hash.digest("hex"),
  };
}

