// Seeds sample images through the real upload path (validation, EXIF strip, thumbnails).
// Idempotent: does nothing when images already exist.
import sharp from "sharp";
import { db } from "../src/lib/db";
import { saveImage } from "../src/lib/images";

const COUNT = 30; // > one page (24) so pagination is visible
const colors = [
  "#2563eb",
  "#0f766e",
  "#7c3aed",
  "#ea580c",
  "#db2777",
  "#16a34a",
];
const names = [
  "Ảnh Tết",
  "Hoàng hôn Đà Nẵng",
  "Biển Nha Trang",
  "Ruộng bậc thang",
  "Sản phẩm",
  "Sự kiện",
];

async function main() {
  if ((await db.image.count()) > 0) {
    console.log("Images exist, skip seeding.");
    return;
  }
  for (let i = 0; i < COUNT; i++) {
    const [w, h] = i % 3 === 0 ? [800, 1200] : [1200, 800];
    const buf = await sharp({
      create: {
        width: w,
        height: h,
        channels: 3,
        background: colors[i % colors.length],
      },
    })
      .jpeg()
      .toBuffer();
    const img = await saveImage(`${names[i % names.length]} ${i + 1}.jpg`, buf);
    console.log(`Seeded ${img.name}`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
