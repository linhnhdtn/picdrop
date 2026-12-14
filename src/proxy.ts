import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

// Reachable without a session: the login form, the offline fallback, the uptime probe.
const PUBLIC = new Set(["/login", "/offline", "/api/health"]);

// Strict CSP: scripts only from this origin or carrying this request's nonce.
// Next.js reads the nonce from the request's CSP header and puts it on its own scripts.
export function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  const authed = verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  if (!authed && !PUBLIC.has(path)) {
    if (path.startsWith("/api/")) {
      return Response.json({ error: "Chưa đăng nhập" }, { status: 401 });
    }
    return NextResponse.redirect(new URL("/login", req.url));
  }
  if (authed && path === "/login")
    return NextResponse.redirect(new URL("/", req.url));
  if (path.startsWith("/api/")) return NextResponse.next(); // JSON/images: no CSP nonce needed

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const isDev = process.env.NODE_ENV === "development";
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'", // React style={{}} (progress bars) needs inline styles
    "img-src 'self' blob: data:",
    "font-src 'self'",
    "connect-src 'self'",
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    // `upgrade-insecure-requests` + HSTS come with TLS in Nginx (PD-19); local runs on http.
  ].join("; ");

  const headers = new Headers(req.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", csp);
  const res = NextResponse.next({ request: { headers } });
  res.headers.set("Content-Security-Policy", csp);
  return res;
}

export const config = {
  // Everything but build assets and the PWA files (install must work before login).
  matcher: [
    // api/uploads checks the session itself (large bodies must not pass through here).
    "/((?!api/uploads|_next/static|_next/image|icons/|sw.js|manifest.webmanifest|icon.svg|favicon.ico).*)",
  ],
};
