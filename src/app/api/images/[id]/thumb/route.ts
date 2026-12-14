import { notFound } from "@/lib/http";
import { findImage } from "@/lib/repo";
import { getObjectStream } from "@/lib/s3";

export async function GET(
  _req: Request,
  ctx: RouteContext<"/api/images/[id]/thumb">,
) {
  const img = await findImage((await ctx.params).id);
  if (!img) return notFound();
  const obj = await getObjectStream(img.thumbKey);
  return new Response(obj.stream, {
    headers: {
      "Content-Type": "image/webp",
      ...(obj.contentLength
        ? { "Content-Length": String(obj.contentLength) }
        : {}),
      // A thumbnail never changes for a given id. "private": personal data, no shared caches.
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
