import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { toDto } from "@/lib/images";
import { PAGE_SIZE, UUID_RE, toSearchKey } from "@/lib/validators";

// GET /api/images?q=&cursor=<last id>
export async function GET(req: NextRequest) {
  const q = toSearchKey(req.nextUrl.searchParams.get("q") ?? "").slice(0, 100);
  const cursor = req.nextUrl.searchParams.get("cursor");
  const where = {
    deletedAt: null,
    ...(q ? { searchName: { contains: q } } : {}),
  };

  const [rows, total] = await Promise.all([
    db.image.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: PAGE_SIZE + 1, // one extra tells us whether there is a next page
      ...(cursor && UUID_RE.test(cursor)
        ? { cursor: { id: cursor }, skip: 1 }
        : {}),
    }),
    db.image.count({ where }),
  ]);

  const items = rows.slice(0, PAGE_SIZE).map(toDto);
  const nextCursor =
    rows.length > PAGE_SIZE ? items[items.length - 1].id : null;
  return Response.json({ items, nextCursor, total });
}
