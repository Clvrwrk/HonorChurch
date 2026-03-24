/**
 * Axon Church — Astro Middleware
 * JWT-based RBAC route guard for all protected routes.
 *
 * Routing rules (from Phase 4.0 spec):
 *
 * PUBLIC (no auth required):
 *   /auth/callback, /admin/login, /claim-profile, /api/*, /
 *   and all public content pages (/, /about, /events, /sermons, etc.)
 *
 * MEMBER ROUTES (/dashboard, /ticket, /events/*):
 *   Requires valid Supabase session.
 *   If session exists but app_metadata.ghl_id is missing (identity_status = pending_claim)
 *   → redirect to /claim-profile
 *
 * STAFF/ADMIN ROUTES (/scanner, /admin/*):
 *   Requires app_metadata.role === 'staff'
 *   If authenticated but not staff → redirect to /dashboard with 403 flag
 */

import { defineMiddleware } from "astro:middleware";
import { createServerClient, parseCookieHeader, serializeCookieHeader } from "@supabase/ssr";

// ── Route classification ──────────────────────────────────────────────────────

/** Routes that require staff role */
const STAFF_ROUTES = ["/scanner", "/admin"];

/** Routes that require any authenticated session + resolved GHL identity */
const MEMBER_ROUTES = ["/dashboard", "/ticket", "/events/"];

/** Routes that require any authenticated session (but not GHL identity yet) */
const AUTH_REQUIRED_ROUTES = ["/claim-profile"];

/** Completely public routes — no auth check */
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

  // Public routes: pass through immediately
  if (isPublicRoute(pathname)) {
    return next();
  }

  // ── Build Supabase SSR client with cookie handling ────────────────────────
  const supabaseUrl = import.meta.env.PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = import.meta.env.PUBLIC_SUPABASE_ANON_KEY;

  const responseHeaders = new Headers();

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return parseCookieHeader(request.headers.get("Cookie") ?? "");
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

  // ── Decode JWT / get session ──────────────────────────────────────────────
  const {
    data: { session },
  } = await supabase.auth.getSession();

  const user = session?.user ?? null;
  const appMeta = user?.app_metadata ?? {};
  const role = appMeta.role as string | undefined;
  const ghlId = appMeta.ghl_id as string | undefined;
  const identityStatus = appMeta.identity_status as string | undefined;

  // Expose session to Astro pages via locals
  (locals as Record<string, unknown>).session = session;
  (locals as Record<string, unknown>).user = user;
  (locals as Record<string, unknown>).role = role;
  (locals as Record<string, unknown>).ghlId = ghlId;

  // ── Guard: Staff/Admin routes ─────────────────────────────────────────────
  if (isStaffRoute(pathname)) {
    if (!user) {
      // Not authenticated at all → staff login page
      return redirect("/admin/login");
    }
    if (role !== "staff") {
      // Authenticated but not staff → member dashboard with 403 flag
      return redirect("/dashboard?error=403");
    }
    // Staff confirmed — proceed
    const response = await next();
    // Forward any cookie mutations
    responseHeaders.forEach((value, key) => {
      response.headers.append(key, value);
    });
    return response;
  }

  // ── Guard: Member routes ──────────────────────────────────────────────────
  if (isMemberRoute(pathname)) {
    if (!user) {
      // Not authenticated → send to login
      return redirect(`/admin/login?redirect=${encodeURIComponent(pathname)}`);
    }
    if (!ghlId || identityStatus === "pending_claim") {
      // Authenticated but GHL identity not yet resolved → claim profile
      return redirect("/claim-profile");
    }
    // Member confirmed — proceed
    const response = await next();
    responseHeaders.forEach((value, key) => {
      response.headers.append(key, value);
    });
    return response;
  }

  // ── Guard: Auth-required routes (e.g., /claim-profile) ───────────────────
  if (isAuthRequiredRoute(pathname)) {
    if (!user) {
      return redirect("/admin/login");
    }
    // Already resolved? Redirect to appropriate home
    if (ghlId && identityStatus === "resolved") {
      return redirect(role === "staff" ? "/scanner" : "/dashboard");
    }
    const response = await next();
    responseHeaders.forEach((value, key) => {
      response.headers.append(key, value);
    });
    return response;
  }

  // ── All other routes: pass through ───────────────────────────────────────
  const response = await next();
  responseHeaders.forEach((value, key) => {
    response.headers.append(key, value);
  });
  return response;
});
