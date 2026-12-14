/** RFC 6266 attachment header: ASCII fallback + UTF-8 name for modern browsers. */
export function contentDisposition(
  fileName: string,
  type = "attachment",
): string {
  const ascii =
    fileName
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .replace(/[^\x20-\x7e]/g, "_")
      .replace(/["\\]/g, "_") || "download";
  const utf8 = encodeURIComponent(fileName).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `${type}; filename="${ascii}"; filename*=UTF-8''${utf8}`;
}

export const notFound = () =>
  Response.json({ error: "Không tìm thấy ảnh" }, { status: 404 });
