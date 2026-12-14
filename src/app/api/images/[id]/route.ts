import { db } from "@/lib/db";
import { notFound } from "@/lib/http";
import { findImage } from "@/lib/repo";

// Soft delete; `npm run purge` removes the objects later.
export async function DELETE(
  _req: Request,
  ctx: RouteContext<"/api/images/[id]">,
) {
  const img = await findImage((await ctx.params).id);
  if (!img) return notFound();
  await db.image.update({
    where: { id: img.id },
    data: { deletedAt: new Date() },
  });
  return new Response(null, { status: 204 });
}
