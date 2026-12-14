import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";

// Fixtures are generated, not committed. A unique run id keeps searches unambiguous.
const run = Date.now().toString(36);
const dir = mkdtempSync(path.join(tmpdir(), "picdrop-e2e-"));
const vnName = `ảnh tết ${run} (final).jpg`;
const files = {
  photo: path.join(dir, vnName),
  png: path.join(dir, `hoang-hon-${run}.png`),
  fake: path.join(dir, `virus-${run}.jpg`),
};

test.beforeAll(async () => {
  await sharp({
    create: { width: 1200, height: 800, channels: 3, background: "#2563eb" },
  })
    .jpeg()
    .withMetadata({ orientation: 6 }) // portrait once rotated
    .toFile(files.photo);
  await sharp({
    create: { width: 640, height: 480, channels: 3, background: "#16a34a" },
  })
    .png()
    .toFile(files.png);
  writeFileSync(
    files.fake,
    Buffer.concat([Buffer.from("MZ"), Buffer.alloc(256)]),
  );
});

async function upload(page: Page, paths: string[]) {
  const chooser = page.waitForEvent("filechooser");
  await page
    .getByRole("button", { name: /Chọn ảnh từ máy|Tải ảnh lên/ })
    .first()
    .click();
  await (await chooser).setFiles(paths);
}

const card = (page: Page, name: string) =>
  page
    .locator("#gallery li")
    .filter({ has: page.getByText(name, { exact: true }) });

test("upload → library → download keeps the Vietnamese name", async ({
  page,
}) => {
  await page.goto("/");
  await upload(page, [files.photo, files.png, files.fake]);

  // Fake image rejected by magic bytes; the others are stored.
  await expect(page.getByText("Định dạng không hỗ trợ")).toBeVisible();
  await expect(card(page, vnName)).toBeVisible();
  await expect(card(page, `hoang-hon-${run}.png`)).toBeVisible();
  await expect(card(page, vnName)).toContainText("800×1200"); // EXIF orientation applied

  const download = page.waitForEvent("download");
  await card(page, vnName)
    .getByRole("button", { name: /Tải về/ })
    .click();
  expect((await download).suggestedFilename()).toBe(vnName);
});

test("click a thumbnail to view the full image", async ({ page }) => {
  await page.goto("/");
  const viewer = page.getByRole("dialog", { name: /^Xem ảnh/ });

  await page.getByRole("button", { name: `Xem ${vnName}` }).click();
  await expect(viewer).toBeVisible();
  const full = viewer.getByRole("img", { name: vnName });
  await expect(full).toHaveAttribute("src", /\/download\?inline=1$/);
  await expect
    .poll(() => full.evaluate((i: HTMLImageElement) => i.naturalHeight))
    .toBe(1200);

  await page.keyboard.press("ArrowRight"); // next image
  await expect(viewer.getByRole("img", { name: vnName })).toHaveCount(0);
  await page.keyboard.press("ArrowLeft");
  await expect(viewer.getByRole("img", { name: vnName })).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(viewer).toBeHidden();
});

test("search ignores accents and case", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("searchbox", { name: "Tìm ảnh" }).fill(`ANH TET ${run}`);
  await expect(page.locator("#gallery li")).toHaveCount(1);
  await expect(card(page, vnName)).toBeVisible();
});

test("download selected images as separate files", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("searchbox", { name: "Tìm ảnh" }).fill(run);
  await expect(page.locator("#gallery li")).toHaveCount(2);
  await page.getByRole("button", { name: "Chọn nhiều" }).click();
  await page.getByLabel(`Chọn ${vnName}`).check();
  await page.getByLabel(`Chọn hoang-hon-${run}.png`).check();

  const names: string[] = [];
  page.on("download", (d) => names.push(d.suggestedFilename()));
  await page.getByRole("button", { name: /Tải 2 ảnh/ }).click();
  await expect.poll(() => names.length).toBe(2);
  expect(names.sort()).toEqual([`hoang-hon-${run}.png`, vnName].sort());
  await expect(page.getByText("Đã tải 2 ảnh")).toBeVisible();
});

test("select all also picks images not loaded yet", async ({ page }) => {
  await page.goto("/");
  const total = Number(
    (await page.locator("#gallery h2").textContent())?.match(/(\d+) ảnh/)?.[1],
  );
  await page.getByRole("button", { name: "Chọn nhiều" }).click();
  await page.getByRole("button", { name: "Chọn tất cả" }).click();
  const expected = Math.min(total, 200);
  await expect(
    page.getByRole("button", { name: `Tải ${expected} ảnh` }),
  ).toBeVisible();
  await expect(page.locator("#gallery li input:checked")).toHaveCount(expected);

  await page.getByRole("button", { name: "Bỏ chọn tất cả" }).click();
  await expect(page.locator("#gallery li input:checked")).toHaveCount(0);
});

test("download all as .zip", async ({ page }) => {
  await page.goto("/");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Tải tất cả (.zip)" }).click();
  expect((await download).suggestedFilename()).toMatch(/^picdrop-\d{8}\.zip$/);
});

test("delete asks for confirmation", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("searchbox", { name: "Tìm ảnh" }).fill(run);
  await card(page, `hoang-hon-${run}.png`)
    .getByRole("button", { name: /^Xoá/ })
    .click();
  const dialog = page.getByRole("dialog", { name: "Xoá ảnh này?" });
  await dialog.getByRole("button", { name: "Huỷ" }).click();
  await expect(card(page, `hoang-hon-${run}.png`)).toBeVisible();

  await card(page, `hoang-hon-${run}.png`)
    .getByRole("button", { name: /^Xoá/ })
    .click();
  await dialog.getByRole("button", { name: "Xoá ảnh" }).click();
  await expect(card(page, `hoang-hon-${run}.png`)).toHaveCount(0);
  await expect(page.getByText(`Đã xoá "hoang-hon-${run}.png"`)).toBeVisible();
});

test("PWA: installable manifest, service worker, offline library", async ({
  page,
  context,
}) => {
  const manifest = await (
    await page.request.get("/manifest.webmanifest")
  ).json();
  expect(manifest).toMatchObject({ display: "standalone", start_url: "/" });
  expect(manifest.icons.map((i: { sizes: string }) => i.sizes)).toEqual(
    expect.arrayContaining(["192x192", "512x512"]),
  );

  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // now controlled: thumbnails and the list go into the cache
  await expect(page.locator("#gallery li img").first()).toBeVisible();
  await page.waitForFunction(
    async () => (await caches.has("thumbs")) && (await caches.has("api")),
  );

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText("Bạn đang offline")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Chọn ảnh từ máy" }),
  ).toBeDisabled();
  const thumb = page.locator("#gallery li img").first();
  await expect(thumb).toBeVisible();
  expect(
    await thumb.evaluate((img: HTMLImageElement) => img.naturalWidth),
  ).toBeGreaterThan(0);
  await context.setOffline(false);
});

test("security headers", async ({ request }) => {
  const res = await request.get("/");
  const h = res.headers();
  expect(h["content-security-policy"]).toMatch(
    /script-src 'self' 'nonce-[^']+' 'strict-dynamic'/,
  );
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["x-frame-options"]).toBe("DENY");
});

test("mobile layout @mobile", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Tải ảnh lên" })).toBeVisible();
  // 2 columns on a phone
  const boxes = await page
    .locator("#gallery li")
    .evaluateAll((els) =>
      els.slice(0, 3).map((e) => Math.round(e.getBoundingClientRect().top)),
    );
  expect(boxes[0]).toBe(boxes[1]);
  expect(boxes[2]).toBeGreaterThan(boxes[0]);
});
