import { createHash, createHmac, timingSafeEqual } from "node:crypto";

// One shared account from env (APP_USER / APP_PASSWORD). The session is a signed expiry,
// keyed by SESSION_SECRET + the password: changing the password logs everyone out.
export const SESSION_COOKIE = "picdrop_session";
export const SESSION_DAYS = 30;

const sha = (s: string) => createHash("sha256").update(s).digest();
const same = (a: string, b: string) => timingSafeEqual(sha(a), sha(b));

function key(): string | null {
  const { SESSION_SECRET, APP_PASSWORD } = process.env;
  return SESSION_SECRET && APP_PASSWORD ? SESSION_SECRET + APP_PASSWORD : null; // unset → nobody gets in
}

const sign = (k: string, exp: string) =>
  createHmac("sha256", k).update(exp).digest("base64url");

export function checkCredentials(user: string, password: string): boolean {
  const { APP_USER, APP_PASSWORD } = process.env;
  if (!APP_USER || !APP_PASSWORD) return false;
  return same(user, APP_USER) && same(password, APP_PASSWORD); // both compared, no early exit
}

export function createSession(now = Date.now()): string {
  const k = key();
  if (!k) throw new Error("APP_PASSWORD / SESSION_SECRET not set");
  const exp = String(now + SESSION_DAYS * 86_400_000);
  return `${exp}.${sign(k, exp)}`;
}

export function verifySession(
  token: string | undefined,
  now = Date.now(),
): boolean {
  const k = key();
  if (!k || !token) return false;
  const [exp, sig] = token.split(".");
  if (!exp || !sig || !(Number(exp) > now)) return false;
  return same(sig, sign(k, exp));
}
