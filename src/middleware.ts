import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";
import { resolveJwtSecret } from "@/lib/jwt-secret";

/**
 * F5: secret resolution lives in src/lib/jwt-secret.ts (shared with auth.ts).
 *
 * Critical behaviour change: when JWT_SECRET is missing/short in production,
 * the old code verified tokens against a hardcoded literal that is in the
 * PUBLIC REPO — anyone could mint role:"ADMIN" tokens against it. Now, in
 * that state, we NEVER verify: every protected route redirects to
 * /maintenance until the secret is fixed.
 */
const SECRET = resolveJwtSecret();

function blockedEnvironment(): boolean {
  return SECRET.status === "production_blocked";
}

// ── Site gate (verified-email wall) ──────────────────────────────────────
// EVERY page and API requires a session whose JWT carries
// `isVerified === true` (issued only after email-OTP proof — see
// SessionPayload.isVerified). Unauthenticated page requests redirect to
// /gate (2-second splash + register/login popup); API requests get a 401
// JSON, never content. This runs in middleware, so it cannot be bypassed
// by disabling JS, curl-ing page/API URLs, or hitting a deployment alias —
// the gated HTML/API responses are never generated without a valid cookie.
// Privileged APIs additionally re-check the DB via assertSessionFresh().
//
// Allowlist (the minimum needed to GET a session in the first place):
//  - pages: /gate, /auth/* (login/register/OTP/2FA), /maintenance,
//          /questions/* (public legal Q&A — guests and search engines read
//          questions/answers; every ACTION behind them — ask, vote, report,
//          answer — still requires a verified session because those APIs
//          stay gated). Content is editorial Q&A with disclaimers; the
//          client-side LegalEntryGate consent modal shows once per browser.
//  - APIs: /api/auth/* (OTP request/verify, register, signout, me),
//          /api/health (no-content status probe),
//          /api/csp-report (browser CSP reports carry no session),
//          /api/admin/cleanup (its own CRON_SECRET bearer check runs
//          fail-closed in the route; Vercel Cron has no session cookie),
//          /api/test/login (hard-disabled in production by its own route
//          check; needed so e2e can mint sessions)
//  - Legal-agreement signing: /sign/<token> page + /api/esign/* — the
//    counterparty has no WakeelyPro account by design. This is the ONLY
//    public content surface and it is safe because: the token is 256-bit
//    random, stored only as a peppered SHA-256 hash, single-signer,
//    expiring, revocable; invalid tokens get a 404 with no contract data;
//    signing additionally requires an email-OTP proof + rate limits
//    (fail-closed). No template editing/production exists here — Super
//    Admins produce contracts inside /admin only.
//  - static assets: /_next/* built files + favicon/robots/images/fonts
//    the gate page itself needs to render. These contain no user data.
const GATE_PUBLIC_PAGE_PREFIXES = [
  "/gate",
  "/auth",
  "/maintenance",
  "/sign",
  "/questions",
  "/legal", // terms, privacy and disclaimer must be readable before signing up
  "/library", // Legal Guides and their pages: free to read, like the Q&A
  "/guides",
  "/learn",
  "/easy-law",
  "/sitemap.xml", // search engines must read the sitemap (exact match via ===)
];
const GATE_PUBLIC_PAGE_EXACT = new Set([
  "/", // home page: visitors see what the platform does before signing up
  "/llms.txt", // agentic discovery manifest
  "/llms-full.txt", // full public Q&A index for agents
]);
const GATE_PUBLIC_API_PREFIXES = [
  "/api/auth",
  "/api/health",
  "/api/csp-report",
  "/api/esign",
  "/api/public/questions", // read-only public Q&A feed (published content only)
];
const GATE_PUBLIC_API_EXACT = new Set(["/api/admin/cleanup", "/api/test/login"]);
const STATIC_ASSET_RE = /\.(?:avif|gif|jpeg|jpg|png|svg|webp|ico|woff|woff2|ttf|otf)$/i;

function isGatePublic(pathname: string): boolean {
  if (
    pathname.startsWith("/_next/static/") ||
    pathname.startsWith("/_next/image") ||
    pathname === "/favicon.ico" ||
    pathname === "/robots.txt" ||
    STATIC_ASSET_RE.test(pathname)
  ) {
    return true;
  }
  if (GATE_PUBLIC_API_EXACT.has(pathname) || GATE_PUBLIC_PAGE_EXACT.has(pathname)) return true;
  for (const p of GATE_PUBLIC_PAGE_PREFIXES) {
    if (pathname === p || pathname.startsWith(p + "/")) return true;
  }
  for (const p of GATE_PUBLIC_API_PREFIXES) {
    if (pathname === p || pathname.startsWith(p + "/")) return true;
  }
  return false;
}

// ── F11: per-request nonce CSP for authenticated app routes ────────────
//
// The static header CSP in next.config.mjs still needs 'unsafe-inline' for
// scripts (public pages are prerendered — a nonce would be baked into the
// cached HTML and break on every subsequent request). Authenticated app
// routes render dynamically, so they CAN have a real per-request nonce:
// now that the site gate makes every page authenticated-only, this applies
// to all page responses:
//
//  - We set the CSP on the REQUEST headers too — Next.js reads it there and
//    automatically stamps its own bootstrap <script> tags with the nonce.
//  - 'strict-dynamic' lets nonce-approved scripts load their dependencies
//    (Next chunks) while blocking every injected inline script.
//  - No 'unsafe-inline' for scripts: a single injected string can no longer
//    execute — it needs a valid nonce, which the attacker can't know.
//
// Callers that must stay public (the /gate and /auth pages themselves)
// keep the static CSP from next.config.mjs.
const CSP_CONNECT_SRC = [
  "'self'",
  "https://generativelanguage.googleapis.com",
  "wss://generativelanguage.googleapis.com",
  "https://*.sentry.io",
  "https://us.i.posthog.com",
  "https://eu.i.posthog.com",
  "https://*.public.blob.vercel-storage.com",
].join(" ");

function buildNonceCsp(nonce: string, isProd: boolean): string {
  return [
    "default-src 'self'",
    `script-src 'nonce-${nonce}' 'strict-dynamic'${isProd ? "" : " 'unsafe-eval'"}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    `connect-src ${CSP_CONNECT_SRC}`,
    // blob: — cloud-voice replies are played back via URL.createObjectURL.
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    // F11: plugins are dead — forbid <object>/<embed>/<applet> outright.
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    ...(isProd ? ["report-uri /api/csp-report"] : []),
  ].join("; ");
}

function newNonce(): string {
  // 16 random bytes, base64 — CSP nonce values are base64-value strings.
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isApi = pathname.startsWith("/api/");

  // Gate allowlist: auth pages/endpoints, health, cron (own secret check),
  // CSP reports, and static assets the gate page itself needs.
  if (isGatePublic(pathname)) {
    return NextResponse.next();
  }

  // PREVIEW-ONLY escape hatch (never active in production or on Vercel):
  // when PREVIEW_HOME_PUBLIC=true in a local development server, the
  // homepage renders without a session so the hero slider can be reviewed
  // in the sandbox preview panel. Set in .env.local only.
  if (
    process.env.PREVIEW_HOME_PUBLIC === "true" &&
    process.env.NODE_ENV === "development" &&
    process.env.VERCEL_ENV === undefined &&
    pathname === "/"
  ) {
    return NextResponse.next();
  }

  // Everything else is behind the verified-email site gate.
  const needsAdmin = !isApi && pathname.startsWith("/admin");

  // F5: production without a usable JWT secret → NEVER verify any token.
  // Tokens minted against the old public literal (or anything else) cannot
  // pass here because verification simply does not happen. Send every
  // gated route — including /admin — to the public maintenance page.
  if (blockedEnvironment() || !SECRET.secret) {
    if (isApi) {
      return NextResponse.json({ error: "maintenance" }, { status: 503 });
    }
    return NextResponse.redirect(new URL("/maintenance", req.url));
  }

  const deny = (): NextResponse => {
    if (isApi) {
      return NextResponse.json({ error: "registration_required" }, { status: 401 });
    }
    const gateUrl = new URL("/gate", req.url);
    gateUrl.searchParams.set("callbackUrl", pathname + req.nextUrl.search);
    return NextResponse.redirect(gateUrl);
  };

  const token = req.cookies.get("lnp.session")?.value;
  if (!token) {
    return deny();
  }

  try {
    const { payload } = await jwtVerify(token, SECRET.secret);

    // The wall: only sessions issued after email-OTP verification pass.
    // Missing claim (pre-gate tokens) is treated as unverified — the user
    // simply logs in again via OTP and gets a fresh claim.
    if (payload.isVerified !== true) {
      return deny();
    }

    const role = payload.role as string;

    if (needsAdmin && role !== "ADMIN") {
      return NextResponse.redirect(new URL("/", req.url));
    }

    // 2FA gate: an admin whose TOTP challenge hasn't been completed for this
    // login is bounced to the verification page. The post-challenge token
    // carries twoFaDone=true and passes through. (Admin APIs are covered by
    // requireFreshRole() in session-server.ts.)
    if (needsAdmin && payload.twoFaPending === true && payload.twoFaDone !== true) {
      const verifyUrl = new URL("/auth/verify-2fa", req.url);
      verifyUrl.searchParams.set("callbackUrl", pathname);
      return NextResponse.redirect(verifyUrl);
    }

    // APIs: the gate is the middleware's whole job here. Route handlers keep
    // their own auth (strict session / permissions / lawyer checks) exactly
    // as before — no header injection, no CSP rewriting.
    if (isApi) {
      return NextResponse.next();
    }

    // Inject user info into request headers for downstream use
    const requestHeaders = new Headers(req.headers);
    requestHeaders.set("x-user-id", payload.id as string);
    requestHeaders.set("x-user-role", role);
    requestHeaders.set("x-user-phone", payload.phone as string);

    // F11: per-request nonce CSP on dynamically-rendered authenticated
    // routes. Setting the CSP on the REQUEST headers is what makes Next.js
    // stamp its own scripts with the nonce; the response header enforces it.
    const nonce = newNonce();
    const csp = buildNonceCsp(nonce, process.env.NODE_ENV === "production");
    requestHeaders.set("x-nonce", nonce);
    requestHeaders.set("Content-Security-Policy", csp);

    const res = NextResponse.next({
      request: { headers: requestHeaders },
    });
    res.headers.set("Content-Security-Policy", csp);
    return res;
  } catch {
    // Invalid or expired token
    return deny();
  }
}

export const config = {
  // Site gate: run on everything except the built static assets the gate
  // page itself needs. (F15's /attorney defence-in-depth is subsumed: every
  // page is gated now; layouts still run their own fresh-role checks.)
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt).*)"],
};
