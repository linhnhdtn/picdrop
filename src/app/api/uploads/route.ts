import { ImageError } from "@/lib/image";
import { saveImage, type ImageDto } from "@/lib/images";
import {
  MAX_FILE_BYTES,
  MAX_FILE_MB,
  MAX_FILES_PER_REQUEST,
} from "@/lib/validators";

type Result =
  | { name: string; ok: true; image: ImageDto }
  | { name: string; ok: false; status: number; error: string };

export async function POST(req: Request) {
  // Reject oversized bodies before reading them (Nginx caps at 200 MB too).
  const maxBody = MAX_FILES_PER_REQUEST * MAX_FILE_BYTES + 1024 * 1024;
  if (Number(req.headers.get("content-length") ?? 0) > maxBody) {
    return Response.json({ error: "Dữ liệu gửi lên quá lớn" }, { status: 413 });
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    // Also what an aborted upload ends in: nothing gets stored.
    return Response.json(
      { error: "Dữ liệu upload không hợp lệ" },
      { status: 400 },
    );
  }

  const files = form
    .getAll("files")
    .filter((f): f is File => f instanceof File);
  if (files.length === 0) {
    return Response.json({ error: "Chưa chọn ảnh nào" }, { status: 400 });
  }
  if (files.length > MAX_FILES_PER_REQUEST) {
    return Response.json(
      { error: `Tối đa ${MAX_FILES_PER_REQUEST} ảnh mỗi lần` },
      { status: 413 },
    );
  }

  // One by one: sharp is CPU-heavy, and one bad file must not sink the others.
  const results: Result[] = [];
  for (const file of files) {
    if (file.size > MAX_FILE_BYTES) {
      results.push({
        name: file.name,
        ok: false,
        status: 413,
        error: `Ảnh vượt quá ${MAX_FILE_MB} MB`,
      });
      continue;
    }
    try {
      const image = await saveImage(
        file.name,
        Buffer.from(await file.arrayBuffer()),
      );
      results.push({ name: file.name, ok: true, image });
    } catch (e) {
      if (!(e instanceof ImageError))
        console.error("upload failed", file.name, e);
      results.push({
        name: file.name,
        ok: false,
        status: e instanceof ImageError ? e.status : 500,
        error: e instanceof ImageError ? e.message : "Lỗi máy chủ khi lưu ảnh",
      });
    }
  }

  // All failed → the first error's status (e.g. 415 for a fake .jpg); else 200 with per-file results.
  const firstErr = results.find((r) => !r.ok);
  const status = results.some((r) => r.ok) || !firstErr ? 200 : firstErr.status;
  return Response.json({ results }, { status });
}
