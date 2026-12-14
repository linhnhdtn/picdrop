import assert from "node:assert/strict";
import { test } from "node:test";
import sharp from "sharp";
import { ImageError, processImage } from "./image";

// Noisy pixels compress badly: a worst case for thumbnail size.
async function noise(width: number, height: number) {
  const raw = Buffer.alloc(width * height * 3);
  for (let i = 0; i < raw.length; i++) raw[i] = (i * 2654435761) >>> 24;
  return sharp(raw, { raw: { width, height, channels: 3 } });
}

test("strips EXIF (GPS) and applies orientation", async () => {
  const withExif = await (
    await noise(400, 200)
  )
    .jpeg()
    .withMetadata({
      orientation: 6, // rotated 90°: displayed as 200×400
      exif: { IFD3: { GPSLatitudeRef: "N", GPSLatitude: "16/1 3/1 0/1" } },
    })
    .toBuffer();
  assert.ok((await sharp(withExif).metadata()).exif, "fixture has EXIF");

  const out = await processImage(withExif);
  const meta = await sharp(out.original).metadata();
  assert.equal(meta.exif, undefined, "EXIF removed");
  assert.equal(meta.width, 200);
  assert.equal(meta.height, 400);
  assert.equal(out.width, 200);
  assert.equal(out.height, 400);
  assert.equal(out.mime, "image/jpeg");
});

test("keeps original bytes when there is no metadata", async () => {
  const png = await (await noise(64, 64)).png().toBuffer();
  const out = await processImage(png);
  assert.ok(out.original.equals(png));
  assert.equal(out.ext, "png");
  assert.equal(out.checksum.length, 64);
});

test("thumbnail is WEBP, ≤480px and ≤60 KB", async () => {
  const big = await (await noise(4000, 3000)).jpeg({ quality: 90 }).toBuffer();
  const out = await processImage(big);
  const meta = await sharp(out.thumb).metadata();
  assert.equal(meta.format, "webp");
  assert.ok(meta.width! <= 480 && meta.height! <= 480);
  assert.ok(out.thumb.length <= 60 * 1024, `thumb ${out.thumb.length} bytes`);
});

test("rejects fake images by magic bytes (415)", async () => {
  const exe = Buffer.concat([Buffer.from("MZ\x90\x00"), Buffer.alloc(512)]);
  const svg = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
  );
  const php = Buffer.from("<?php system($_GET['c']); ?>");
  for (const buf of [exe, svg, php]) {
    await assert.rejects(
      processImage(buf),
      (e) => e instanceof ImageError && e.status === 415,
    );
  }
});
