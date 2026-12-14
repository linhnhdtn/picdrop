import assert from "node:assert/strict";
import { test } from "node:test";
import { contentDisposition } from "./http";

test("content-disposition keeps Vietnamese names and escapes specials", () => {
  assert.equal(
    contentDisposition("ảnh tết #1 (final).jpg"),
    `attachment; filename="anh tet #1 (final).jpg"; filename*=UTF-8''%E1%BA%A3nh%20t%E1%BA%BFt%20%231%20%28final%29.jpg`,
  );
  assert.match(contentDisposition('a"b\\c.jpg'), /filename="a_b_c\.jpg"/);
});
