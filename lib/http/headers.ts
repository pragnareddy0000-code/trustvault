export function encodeContentDisposition(
  disposition: "inline" | "attachment",
  filename: string
): string {
  const safeAscii = filename.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  const encoded = encodeURIComponent(filename);
  return `${disposition}; filename="${safeAscii}"; filename*=UTF-8''${encoded}`;
}

export function buildFileStreamHeaders(params: {
  disposition: "inline" | "attachment";
  filename: string;
  mimeType: string;
  sizeBytes?: number;
}): Headers {
  const headers = new Headers();
  headers.set("Content-Type", params.mimeType);
  headers.set(
    "Content-Disposition",
    encodeContentDisposition(params.disposition, params.filename)
  );
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Cache-Control", "private, no-store, no-cache, must-revalidate");
  headers.set("Pragma", "no-cache");
  if (params.sizeBytes !== undefined) {
    headers.set("Content-Length", String(params.sizeBytes));
  }
  if (params.disposition === "inline") {
    headers.set(
      "Content-Security-Policy",
      "default-src 'none'; img-src 'self' blob:; media-src 'self' blob:; style-src 'none'; script-src 'none'; object-src 'self'; frame-ancestors 'self';"
    );
  }
  return headers;
}

