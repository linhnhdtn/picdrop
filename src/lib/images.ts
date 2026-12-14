import { randomUUID } from "node:crypto";
import type { Image } from "@/generated/prisma/client";
import { db } from "./db";
import { processImage } from "./image";
import { deleteObjects, putObject } from "./s3";
import { cleanFileName, toSearchKey } from "./validators";

/** What the browser sees (BigInt → number, URLs instead of storage keys). */
export type ImageDto = {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  width: number | null;
  height: number | null;
  createdAt: string;
  thumbUrl: string;
  downloadUrl: string;
};

export function toDto(img: Image): ImageDto {
  return {
    id: img.id,
    name: img.originalName,
    mimeType: img.mimeType,
    size: Number(img.sizeBytes),
    width: img.width,
    height: img.height,
    createdAt: img.createdAt.toISOString(),
    thumbUrl: `/api/images/${img.id}/thumb`,
    downloadUrl: `/api/images/${img.id}/download`,
  };
}

/**
 * Validate, process and store one image. All or nothing: if any step fails,
 * objects already written are deleted again, so no orphans are left behind.
 */
export async function saveImage(
  fileName: string,
  input: Buffer,
): Promise<ImageDto> {
  const p = await processImage(input);
  const id = randomUUID();
  const name = cleanFileName(fileName);
  const storageKey = `original/${id}.${p.ext}`;
  const thumbKey = `thumbs/${id}.webp`;
  const written: string[] = [];
  try {
    await putObject(storageKey, p.original, p.mime);
    written.push(storageKey);
    await putObject(thumbKey, p.thumb, "image/webp");
    written.push(thumbKey);
    const row = await db.image.create({
      data: {
        id,
        originalName: name,
        searchName: toSearchKey(name),
        storageKey,
        thumbKey,
        mimeType: p.mime,
        sizeBytes: BigInt(p.original.length),
        width: p.width,
        height: p.height,
        checksum: p.checksum,
      },
    });
    return toDto(row);
  } catch (e) {
    await deleteObjects(written).catch(() => {});
    throw e;
  }
}
