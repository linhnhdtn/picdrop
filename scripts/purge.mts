// Hard-deletes soft-deleted images (objects + rows) older than PURGE_AFTER_DAYS (default 7).
// Run daily from cron: `npm run purge` (host) or `docker compose run --rm tools npm run purge`.
import { db } from "../src/lib/db";
import { deleteObjects } from "../src/lib/s3";

const days = Number(process.env.PURGE_AFTER_DAYS ?? 7);
const before = new Date(Date.now() - days * 86_400_000);

let purged = 0;
for (;;) {
  const batch = await db.image.findMany({
    where: { deletedAt: { lt: before } },
    select: { id: true, storageKey: true, thumbKey: true },
    take: 500, // S3 DeleteObjects takes up to 1000 keys
  });
  if (batch.length === 0) break;
  await deleteObjects(batch.flatMap((i) => [i.storageKey, i.thumbKey]));
  await db.image.deleteMany({ where: { id: { in: batch.map((i) => i.id) } } });
  purged += batch.length;
}
console.log(`Purged ${purged} image(s) deleted before ${before.toISOString()}`);
await db.$disconnect();
