import { contentDisposition, notFound } from "@/lib/http";
import { findImage } from "@/lib/repo";
import { getObjectStream } from "@/lib/s3";

// Streams the original; never buffered in memory.
export async function GET(
  req: Request,
  ctx: RouteContext<"/api/images/[id]/download">,
) {
  const img = await findImage((await ctx.params).id);
  if (!img) return notFound();
  const obj = await getObjectStream(img.storageKey);
  // ?inline=1: the full-screen viewer and the mobile share sheet (fetch → File).
  const inline = new URL(req.url).searchParams.has("inline");
  return new Response(obj.stream, {
    headers: {
      "Content-Type": img.mimeType,
      "Content-Length": String(img.sizeBytes),
      "Content-Disposition": contentDisposition(
        img.originalName,
        inline ? "inline" : "attachment",
      ),
      // Inline = viewer/share: an original never changes for its id, so the browser may keep it.
      "Cache-Control": inline ? "private, max-age=86400" : "private, no-store",
    },
  });
}
