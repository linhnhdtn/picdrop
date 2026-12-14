import assert from "node:assert/strict";
import { test } from "node:test";

process.env.APP_USER = "admin";
process.env.APP_PASSWORD = "pw-1";
process.env.SESSION_SECRET = "s3cret";
const { checkCredentials, createSession, verifySession } =
  await import("./session");

test("credentials", () => {
  assert.equal(checkCredentials("admin", "pw-1"), true);
  assert.equal(checkCredentials("admin", "pw-2"), false);
  assert.equal(checkCredentials("Admin", "pw-1"), false);
  assert.equal(checkCredentials("", ""), false);
});

test("session: valid, tampered, expired, password changed", () => {
  const t = createSession();
  assert.equal(verifySession(t), true);
  assert.equal(verifySession(undefined), false);
  assert.equal(verifySession("garbage"), false);
  const [exp, sig] = t.split(".");
  assert.equal(verifySession(`${Number(exp) + 1}.${sig}`), false); // extended expiry
  assert.equal(verifySession(t, Number(exp) + 1), false); // expired
  process.env.APP_PASSWORD = "pw-2";
  assert.equal(verifySession(t), false);
  process.env.APP_PASSWORD = "pw-1";
});

test("no secret configured → nobody gets in", () => {
  const t = createSession();
  delete process.env.SESSION_SECRET;
  assert.equal(verifySession(t), false);
  assert.throws(() => createSession());
  process.env.SESSION_SECRET = "s3cret";
});
