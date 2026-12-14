// Shared limits and small pure helpers (no Node-only imports: used client-side too).

// No per-image size limit: Nginx caps one request (= one image from the uploader) at 200 MB,
// sharp caps decoding at 50 MP.
export const MAX_FILES_PER_REQUEST = Number(
  process.env.MAX_FILES_PER_REQUEST ?? 20,
);
export const PAGE_SIZE = 24;
export const MAX_ZIP_FILES = 200;
export const MAX_ZIP_BYTES = 1024 ** 3; // 1 GB

/** Whitelist by real content type (magic bytes). No SVG: it can carry scripts. */
export const ALLOWED_MIME = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
} as const;
export type AllowedMime = keyof typeof ALLOWED_MIME;

export function isAllowedMime(mime: string | undefined): mime is AllowedMime {
  return !!mime && mime in ALLOWED_MIME;
}

/** Lower-case and strip Vietnamese diacritics (đ → d) so "anh tet" finds "Ảnh Tết". */
export function toSearchKey(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .trim();
}

/** Display name only (storage uses UUIDs): drop paths and control chars, keep ≤255 chars. */
export function cleanFileName(name: string): string {
  const base = name.normalize("NFC").split(/[\\/]/).pop() ?? "";
  const cleaned = base.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return (cleaned || "image").slice(0, 255);
}

export const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
