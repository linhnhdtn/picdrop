import assert from "node:assert/strict";
import { test } from "node:test";
import {
  cleanFileName,
  formatBytes,
  isAllowedMime,
  toSearchKey,
} from "./validators";

test("toSearchKey strips Vietnamese diacritics and case", () => {
  assert.equal(toSearchKey("Ảnh Tết #1 (final).JPG"), "anh tet #1 (final).jpg");
  assert.equal(toSearchKey("Đà Nẵng đẹp"), "da nang dep");
  // macOS sends decomposed (NFD) names
  assert.equal(toSearchKey("ảnh".normalize("NFD")), "anh");
});

test("cleanFileName drops paths and control chars, keeps unicode", () => {
  assert.equal(cleanFileName("../../etc/passwd"), "passwd");
  assert.equal(cleanFileName("C:\\Users\\a\\ảnh tết.jpg"), "ảnh tết.jpg");
  assert.equal(cleanFileName("a\u0000b\n.jpg"), "ab.jpg");
  assert.equal(cleanFileName(""), "image");
  assert.equal(cleanFileName("x".repeat(300)).length, 255);
  assert.equal(cleanFileName("ảnh".normalize("NFD")), "ảnh".normalize("NFC"));
});

test("mime whitelist", () => {
  for (const m of ["image/jpeg", "image/png", "image/webp", "image/gif"]) {
    assert.equal(isAllowedMime(m), true);
  }
  for (const m of [
    "image/svg+xml",
    "application/x-msdownload",
    "image/heic",
    undefined,
  ]) {
    assert.equal(isAllowedMime(m), false);
  }
});

test("formatBytes", () => {
  assert.equal(formatBytes(500), "500 B");
  assert.equal(formatBytes(2048), "2 KB");
  assert.equal(formatBytes(2.5 * 1024 * 1024), "2.5 MB");
});
