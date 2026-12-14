import { db } from "./db";
import { UUID_RE } from "./validators";

/** A live (not soft-deleted) image, or null; bad ids never reach Postgres. */
export async function findImage(id: string) {
  if (!UUID_RE.test(id)) return null;
  return db.image.findFirst({ where: { id, deletedAt: null } });
}
