/**
 * Honor Church — Astro Middleware
 * JWT-based RBAC route guard + rate limiting + HTTP security headers.
 */

import { defineMiddleware } from "astro:middleware";
import { createServerClient, parseCookieHeader, serializeCookieHeader } from "@supabase/ssr";

// ── Route classification ──────────────────────────────────────────────────────

const STAFF_ROUTES = ["/scanner", "/admin"];
const MEMBER_ROUTES = ["/dashboard", "/ticket", "/events/"];
const AUTH_REQUIRED_ROUTES = ["/claim-profile"];
const PUBLIC_ROUTES = [
  "/",
  "/about",
  "/sermons",
  "/give",
  "/connect",
  "/plan-your-visit",
  "/auth/callback",
  "/admin/login",
  "/api/",
];

function isPublicRoute(pathname: string): boolean {
  return PUBLIC_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(route)
  );
}
function isStaffRoute(pathname: string): boolean {
  return STAFF_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(route + "/")
  );
}
function isMemberRoute(pathname: string): boolean {
  return MEMBER_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(route)
  );
}
function isAuthRequiredRoute(pathname: string): boolean {
  return AUTH_REQUIRED_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(route + "/")
  );
}

// ── Security headers ──────────────────────────────────────────────────────────

const SECURITY_HEADERS: Record<string, string> = {
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https:",
    "font-src 'self' data:",
    "connect-src 'self' https://*.supabase.co https://services.leadconnectorhq.com https://rest.gohighlevel.com",
    "frame-ancestors 'none'",
  ].join('; '),
};

function applySecurityHeaders(response: Response): void {
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    if (!response.headers.has(key)) {
      response.headers.set(key, value);
    }
  }
}

// ── Rate limiting (in-memory, per IP per endpoint) ────────────────────────────
// Limits: 20 requests / 60 seconds for auth-sensitive API routes.

const rateLimitStore = new Map<string, { count: number; windowStart: number }>();
const RATE_LIMIT_MAX = 20;
const RATE_LIMIT_WINDOW_MS = 60_000;

const RATE_LIMITED_PATHS = [
  '/api/newsletter',
  '/api/volunteer-signup',
  '/api/easter-vip-register',
  '/api/door-checkin',
  '/api/ghl-webhook',
  '/api/event-register',
  '/api/vip-guest',
];

function checkRateLimit(ip: string, pathname: string): boolean {
  if (!RATE_LIMITED_PATHS.some(p => pathname.startsWith(p))) return true;

  const key = `${ip}:${pathname}`;
  const now = Date.now();
  const entry = rateLimitStore.get(key);

  if (!entry || now - entry.windowStart > RATE_LIMIT_WINDOW_MS) {
    rateLimitStore.set(key, { count: 1, windowStart: now });
    return true;
  }
  if (entry.count >= RATE_LIMIT_MAX) return false;
  entry.count++;
  return true;
}

// Prune stale rate limit entries every 5 minutes to prevent memory growth.
// NOTE: This rate limiter is in-memory and per-process. It is appropriate for
// single-instance Node.js (standalone adapter). For multi-instance or serverless
// deployments, replace with a shared store (e.g., Upstash Redis).
setInterval(() => {
  const cutoff = Date.now() - RATE_LIMIT_WINDOW_MS;
  for (const [key, entry] of rateLimitStore.entries()) {
    if (entry.windowStart < cutoff) rateLimitStore.delete(key);
  }
}, 300_000);

// ── Middleware ────────────────────────────────────────────────────────────────

export const onRequest = defineMiddleware(async (context, next) => {
  const { request, redirect, locals } = context;
  const url = new URL(request.url);
  const pathname = url.pathname;

  // Skip middleware for static assets
  if (
    pathname.startsWith("/_astro/") ||
    pathname.startsWith("/images/") ||
    pathname.startsWith("/icons/") ||
    pathname.match(/\.(ico|png|svg|jpg|jpeg|webp|woff|woff2|css|js|map)$/)
  ) {
    return next();
  }

  // ── Rate limiting ─────────────────────────────────────────────────────────
  const ip =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    'unknown';

  if (!checkRateLimit(ip, pathname)) {
    const tooManyResponse = new Response(JSON.stringify({ error: 'Too many requests' }), {
      status: 429,
      headers: {
        'Content-Type': 'application/json',
        'Retry-After': '60',
      },
    });
    applySecurityHeaders(tooManyResponse);
    return tooManyResponse;
  }

  // Public routes: apply security headers and pass through
  if (isPublicRoute(pathname)) {
    const response = await next();
    applySecurityHeaders(response);
    return response;
  }

  // ── Build Supabase SSR client ─────────────────────────────────────────────
  const supabaseUrl = import.meta.env.PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = import.meta.env.PUBLIC_SUPABASE_ANON_KEY;
  const responseHeaders = new Headers();

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return parseCookieHeader(request.headers.get("Cookie") ?? "").map(c => ({
          name: c.name,
          value: c.value ?? '',
        }));
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          responseHeaders.append(
            "Set-Cookie",
            serializeCookieHeader(name, value, options)
          );
        });
      },
    },
  });

  // ── Verify JWT server-side (getUser calls auth server, not just cookie parse)
  const { data: { user }, error: userError } = await supabase.auth.getUser();

  if (userError) {
    console.warn('[middleware] getUser error:', userError.message);
  }

  const appMeta = user?.app_metadata ?? {};
  const role = appMeta.role as string | undefined;
  const ghlId = appMeta.ghl_id as string | undefined;
  const identityStatus = appMeta.identity_status as string | undefined;

  (locals as Record<string, unknown>).user = user ?? null;
  (locals as Record<string, unknown>).role = role;
  (locals as Record<string, unknown>).ghlId = ghlId;

  // ── Guard: Staff/Admin routes ─────────────────────────────────────────────
  if (isStaffRoute(pathname)) {
    if (!user) return redirect("/admin/login");
    if (role !== "staff") return redirect("/dashboard?error=403");

    const response = await next();
    responseHeaders.forEach((value, key) => response.headers.append(key, value));
    applySecurityHeaders(response);
    return response;
  }

  // ── Guard: Member routes ──────────────────────────────────────────────────
  if (isMemberRoute(pathname)) {
    if (!user) return redirect(`/admin/login?redirect=${encodeURIComponent(pathname)}`);
    if (!ghlId || identityStatus === "pending_claim") return redirect("/claim-profile");

    const response = await next();
    responseHeaders.forEach((value, key) => response.headers.append(key, value));
    applySecurityHeaders(response);
    return response;
  }

  // ── Guard: Auth-required routes ───────────────────────────────────────────
  if (isAuthRequiredRoute(pathname)) {
    if (!user) return redirect("/admin/login");
    if (ghlId && identityStatus === "resolved") {
      return redirect(role === "staff" ? "/scanner" : "/dashboard");
    }

    const response = await next();
    responseHeaders.forEach((value, key) => response.headers.append(key, value));
    applySecurityHeaders(response);
    return response;
  }

  // ── All other routes ──────────────────────────────────────────────────────
  const response = await next();
  responseHeaders.forEach((value, key) => response.headers.append(key, value));
  applySecurityHeaders(response);
  return response;
});
