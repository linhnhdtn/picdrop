import { once } from "node:events";
import { Readable } from "node:stream";
import archiver from "archiver";
import { db } from "@/lib/db";
import { contentDisposition } from "@/lib/http";
import { getObjectNodeStream } from "@/lib/s3";
import { MAX_ZIP_BYTES, MAX_ZIP_FILES, UUID_RE } from "@/lib/validators";

// POST /api/images/zip — body: JSON { ids: [] } or a form with `ids` fields (or all=1).
// A plain <form> POST lets the browser stream the download straight to disk.
export async function POST(req: Request) {
  let ids: string[] = [];
  let all = false;
  if (req.headers.get("content-type")?.includes("application/json")) {
    const body = (await req.json().catch(() => ({}))) as {
      ids?: unknown;
      all?: unknown;
    };
    ids = Array.isArray(body.ids) ? body.ids.map(String) : [];
    all = body.all === true;
  } else {
    const form = await req.formData().catch(() => null);
    ids = form?.getAll("ids").map(String) ?? [];
    all = form?.get("all") === "1";
  }
  ids = [...new Set(ids.filter((id) => UUID_RE.test(id)))];

  if (!all && ids.length === 0) {
    return Response.json({ error: "Chưa chọn ảnh nào" }, { status: 400 });
  }
  if (ids.length > MAX_ZIP_FILES) {
    return Response.json(
      { error: `Tối đa ${MAX_ZIP_FILES} ảnh mỗi lần` },
      { status: 413 },
    );
  }

  const images = await db.image.findMany({
    where: { deletedAt: null, ...(all ? {} : { id: { in: ids } }) },
    orderBy: { createdAt: "desc" },
    take: MAX_ZIP_FILES,
  });
  if (images.length === 0) {
    return Response.json({ error: "Không tìm thấy ảnh" }, { status: 404 });
  }
  const total = images.reduce((s, i) => s + Number(i.sizeBytes), 0);
  if (total > MAX_ZIP_BYTES) {
    return Response.json(
      { error: "Tổng dung lượng vượt quá 1 GB" },
      { status: 413 },
    );
  }

  // Images are already compressed: store only, which keeps CPU and RAM flat.
  const archive = archiver("zip", { store: true });
  const used = new Set<string>();
  const uniqueName = (name: string) => {
    let candidate = name;
    const dot = name.lastIndexOf(".");
    const [stem, ext] =
      dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""];
    for (let n = 2; used.has(candidate.toLowerCase()); n++)
      candidate = `${stem} (${n})${ext}`;
    used.add(candidate.toLowerCase());
    return candidate;
  };

  // One S3 stream at a time: never 200 open connections, memory stays constant.
  (async () => {
    for (const img of images) {
      const src = await getObjectNodeStream(img.storageKey);
      archive.append(src, {
        name: uniqueName(img.originalName),
        date: img.createdAt,
      });
      await once(archive, "entry");
    }
    await archive.finalize();
  })().catch((e) => {
    console.error("zip failed", e);
    archive.abort();
  });

  const stamp = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  return new Response(Readable.toWeb(archive) as ReadableStream<Uint8Array>, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": contentDisposition(`picdrop-${stamp}.zip`),
      "Cache-Control": "private, no-store",
    },
  });
}
