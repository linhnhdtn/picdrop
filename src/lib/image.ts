import { createHash } from "node:crypto";
import { fileTypeFromBuffer } from "file-type";
import sharp, { type Metadata } from "sharp";
import { ALLOWED_MIME, isAllowedMime, type AllowedMime } from "./validators";

// Decompression-bomb guard: a 10 MB file can still decode to gigapixels.
const MAX_PIXELS = 50_000_000;
const THUMB_PX = 480;

export class ImageError extends Error {
  constructor(
    message: string,
    readonly status: 413 | 415 | 422,
  ) {
    super(message);
  }
}

/** Real type from magic bytes; the file name and the browser's MIME are ignored. */
export async function detectMime(buf: Buffer): Promise<AllowedMime> {
  const ft = await fileTypeFromBuffer(buf);
  if (!isAllowedMime(ft?.mime)) {
    throw new ImageError(
      "Định dạng không hỗ trợ (chỉ nhận JPG, PNG, WEBP, GIF)",
      415,
    );
  }
  return ft.mime;
}

export type ProcessedImage = {
  mime: AllowedMime;
  ext: string;
  original: Buffer;
  thumb: Buffer;
  width: number;
  height: number;
  checksum: string;
};

export async function processImage(input: Buffer): Promise<ProcessedImage> {
  const mime = await detectMime(input);
  const animated = mime === "image/gif";

  let meta: Metadata;
  try {
    meta = await sharp(input, { limitInputPixels: MAX_PIXELS }).metadata();
  } catch {
    throw new ImageError(
      "File ảnh hỏng hoặc quá lớn (tối đa 50 megapixel)",
      422,
    );
  }

  // Strip EXIF (GPS!) by re-encoding, applying the orientation first.
  // Files with no metadata keep their original bytes, so quality stays untouched.
  // GIF has no EXIF: always kept as is (re-encoding would cost animation quality).
  const hasMeta =
    !!(meta.exif || meta.xmp || meta.iptc) || (meta.orientation ?? 1) > 1;
  let original = input;
  if (!animated && hasMeta) {
    const img = sharp(input, { limitInputPixels: MAX_PIXELS }).rotate();
    original = await (
      mime === "image/jpeg"
        ? img.jpeg({ quality: 95, mozjpeg: true })
        : mime === "image/png"
          ? img.png()
          : img.webp({ quality: 95 })
    ).toBuffer();
  }

  // Orientation 5–8 swaps width and height.
  const swap = (meta.orientation ?? 1) >= 5;
  const width = (swap ? meta.height : meta.width) ?? 0;
  const height = (swap ? meta.width : meta.height) ?? 0;

  const thumb = await sharp(input, { limitInputPixels: MAX_PIXELS })
    .rotate()
    .resize({
      width: THUMB_PX,
      height: THUMB_PX,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: 70 })
    .toBuffer();

  return {
    mime,
    ext: ALLOWED_MIME[mime],
    original,
    thumb,
    width,
    height,
    checksum: createHash("sha256").update(original).digest("hex"),
  };
}
