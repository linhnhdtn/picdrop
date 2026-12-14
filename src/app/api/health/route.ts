import { connection } from "next/server";
import { db } from "@/lib/db";
import { pingBucket } from "@/lib/s3";

export async function GET() {
  await connection(); // runtime only, never prerendered at build
  const [dbOk, s3Ok] = await Promise.all([
    db.$queryRaw`SELECT 1`.then(
      () => true,
      () => false,
    ),
    pingBucket().then(
      () => true,
      () => false,
    ),
  ]);
  const ok = dbOk && s3Ok;
  return Response.json({ ok, db: dbOk, s3: s3Ok }, { status: ok ? 200 : 503 });
}
