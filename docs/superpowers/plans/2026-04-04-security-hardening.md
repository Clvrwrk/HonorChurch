# Security Hardening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix all 19 security vulnerabilities identified in the vibe-security audit — covering auth bypass, hardcoded secrets, overly permissive RLS policies, missing rate limiting, and absent HTTP security headers.

**Architecture:** Fixes are grouped by file. Each task is self-contained. No new dependencies are added — rate limiting uses an in-memory Map (appropriate for single-node Node.js deployment), security headers go in middleware, and RLS fixes ship as a new Supabase migration. All server-side API routes that perform privileged operations get explicit staff-auth checks using `@supabase/ssr`.

**Tech Stack:** Astro SSR (Node adapter), Supabase (`@supabase/supabase-js`, `@supabase/ssr`), TypeScript, PostgreSQL RLS

---

## File Map

| File | Change |
|------|--------|
| `src/pages/api/door-checkin.ts` | Add staff auth check; remove hardcoded webhook URL; remove anon-key fallback |
| `src/pages/api/ghl-webhook.ts` | Add webhook secret verification; remove hardcoded sync-secret fallback; remove GET documentation endpoint |
| `src/pages/api/easter-vip-register.ts` | Remove hardcoded GHL_LOCATION_ID; fix service-key fallback; remove ghl_contact_id from response |
| `src/pages/api/volunteer-signup.ts` | Remove duplicate client initialization; remove hardcoded GHL_LOC fallback; trim response data |
| `src/pages/api/ghl-sync.ts` | Remove hardcoded GHL_LOC_ID and SYNC_SECRET fallbacks |
| `src/middleware.ts` | Replace `getSession()` with `getUser()`; add rate limiting; add HTTP security headers |
| `src/pages/api/newsletter.ts` | Strengthen email validation |
| `supabase/migrations/20260405000000_security_rls_hardening.sql` | Create — tighten RLS on event_checkins, prayer_requests, households, opportunities, form_submissions; scope service policies to service_role |

---

## Task 1: Fix `door-checkin.ts` — Auth, hardcoded URL, key fallback

**Fixes:** Critical #1 (no auth), Critical #3 (hardcoded webhook URL), High #5 (anon key fallback)

**Files:**
- Modify: `src/pages/api/door-checkin.ts`

- [ ] **Step 1: Replace the entire file**

```typescript
/**
 * /api/door-checkin
 *
 * Staff-only door check-in endpoint.
 * Requires: app_metadata.role === 'staff' (verified via Supabase JWT).
 *
 * Environment Variables (all required — no fallbacks):
 *   PUBLIC_SUPABASE_URL        — Supabase project URL
 *   PUBLIC_SUPABASE_ANON_KEY   — Supabase anon key (for auth check only)
 *   SUPABASE_SERVICE_ROLE_KEY  — Supabase service role (for DB writes)
 *   GHL_EASTER_WEBHOOK_URL     — GHL webhook target for attendance event
 */

import type { APIRoute } from 'astro';
import { createClient } from '@supabase/supabase-js';
import { createServerClient, parseCookieHeader } from '@supabase/ssr';

const EASTER_EVENT_SUPABASE_ID = 'ff0857ff-7e16-4926-9935-d74b7f1a911f';
const EASTER_EVENT_AXC_ID = 'AXCE-1006';

export const POST: APIRoute = async ({ request }) => {
  // ── Auth: verify staff role from JWT ────────────────────────────────────────
  const supabaseAuth = createServerClient(
    import.meta.env.PUBLIC_SUPABASE_URL,
    import.meta.env.PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return parseCookieHeader(request.headers.get('Cookie') ?? '');
        },
        setAll() {},
      },
    }
  );

  const { data: { user } } = await supabaseAuth.auth.getUser();
  if (!user || user.app_metadata?.role !== 'staff') {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // ── Service client for DB writes (service role bypasses RLS) ────────────────
  const serviceRoleKey = import.meta.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceRoleKey) {
    return new Response(JSON.stringify({ error: 'Server misconfiguration' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  const supabase = createClient(import.meta.env.PUBLIC_SUPABASE_URL, serviceRoleKey);

  let body: { contact_id?: string; event_context?: string };
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON body' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const { contact_id, event_context = 'easter_2026_main' } = body;

  if (!contact_id) {
    return new Response(JSON.stringify({ error: 'contact_id is required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // ── Check if already checked in ─────────────────────────────────────────────
  const { data: existing } = await supabase
    .from('event_checkins')
    .select('id, checked_in, first_name, last_name, service_time, staff_ref')
    .eq('ghl_contact_id', contact_id)
    .eq('event_id', EASTER_EVENT_SUPABASE_ID)
    .single();

  if (existing?.checked_in) {
    return new Response(
      JSON.stringify({
        status: 'already_checked_in',
        message: `${existing.first_name || 'This guest'} is already checked in.`,
        first_name: existing.first_name,
        last_name: existing.last_name,
      }),
      { status: 409, headers: { 'Content-Type': 'application/json' } }
    );
  }

  // ── Mark as checked in ───────────────────────────────────────────────────────
  if (existing) {
    await supabase
      .from('event_checkins')
      .update({
        checked_in: true,
        check_in_time: new Date().toISOString(),
        ghl_tag: '[ATTENDED: EASTER 2026]',
      })
      .eq('id', existing.id);
  } else {
    await supabase.from('event_checkins').insert({
      event_id: EASTER_EVENT_SUPABASE_ID,
      ghl_contact_id: contact_id,
      checked_in: true,
      check_in_time: new Date().toISOString(),
      ghl_tag: '[ATTENDED: EASTER 2026]',
      rsvp_status: 'walk-in',
      created_at: new Date().toISOString(),
    });
  }

  // ── Also insert into attendance_logs (immutable ledger) ─────────────────────
  await supabase.from('attendance_logs').insert({
    contact_id,
    event_context,
    status: 'success',
    created_at: new Date().toISOString(),
  });

  // ── Fire GHL Easter webhook (fire-and-forget) ────────────────────────────────
  const webhookUrl = import.meta.env.GHL_EASTER_WEBHOOK_URL;
  if (webhookUrl) {
    fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'easter_attended',
        contact_id,
        staff_ref: existing?.staff_ref || null,
        event_context,
        event_id: EASTER_EVENT_AXC_ID,
        scanned_at: new Date().toISOString(),
        source: 'axon-door-checkin',
        tag: '[ATTENDED: EASTER 2026]',
      }),
    }).catch((err) => console.error('[door-checkin] GHL webhook error:', err));
  }

  return new Response(
    JSON.stringify({
      status: 'success',
      message: `${existing?.first_name ? `Welcome, ${existing.first_name}!` : 'Welcome!'} Check-in complete.`,
      first_name: existing?.first_name || null,
      last_name: existing?.last_name || null,
      service_time: existing?.service_time || null,
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
};
```

- [ ] **Step 2: Verify no hardcoded secrets remain**

```bash
grep -n "leadconnectorhq\|CyALeAwHJ8" src/pages/api/door-checkin.ts
```
Expected: no output.

- [ ] **Step 3: Commit**

```bash
git add src/pages/api/door-checkin.ts
git commit -m "fix(security): add staff auth, remove hardcoded webhook URL from door-checkin"
```

---

## Task 2: Fix `ghl-webhook.ts` — Signature verification, sync secret, GET endpoint

**Fixes:** Critical #2 (no webhook auth), Medium #11 (hardcoded sync secret fallback), Low #19 (GET docs)

**Files:**
- Modify: `src/pages/api/ghl-webhook.ts` (lines 445-577)

- [ ] **Step 1: Add webhook secret check and remove GET endpoint**

Replace the `POST` handler preamble (lines 445–460) and remove the entire `GET` export at the bottom of the file.

Replace the start of the POST handler:

```typescript
export const POST: APIRoute = async ({ request }) => {
  // ── Webhook secret verification ─────────────────────────────────────────────
  const expectedSecret = import.meta.env.GHL_WEBHOOK_SECRET;
  if (!expectedSecret) {
    console.error('[GHL Webhook] GHL_WEBHOOK_SECRET not set — rejecting all requests');
    return new Response(JSON.stringify({ error: 'Webhook not configured' }), { status: 503 });
  }
  const incomingSecret = request.headers.get('X-Webhook-Secret');
  if (incomingSecret !== expectedSecret) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  let payload: Record<string, unknown>;
  try {
    payload = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON body' }), { status: 400 });
  }

  console.log('[GHL Webhook] Received:', JSON.stringify(payload).slice(0, 600));

  const supabase = createClient(
    import.meta.env.PUBLIC_SUPABASE_URL,
    import.meta.env.SUPABASE_SERVICE_ROLE_KEY!
  );
```

Then remove the `sync_all` internal call hardcoded fallback (line ~518). Replace:
```typescript
headers: { 'X-Sync-Secret': import.meta.env.SYNC_SECRET || 'axon-sync-2026' },
```
with:
```typescript
headers: { 'X-Sync-Secret': import.meta.env.SYNC_SECRET ?? '' },
```

Then delete the entire `GET` export (lines 551–577 in the original file — the block starting with `// GET — health check and documentation`).

- [ ] **Step 2: Verify the GET export is gone**

```bash
grep -n "^export const GET" src/pages/api/ghl-webhook.ts
```
Expected: no output.

- [ ] **Step 3: Verify no hardcoded secrets**

```bash
grep -n "axon-sync-2026\|axon-sync" src/pages/api/ghl-webhook.ts
```
Expected: no output.

- [ ] **Step 4: Add GHL_WEBHOOK_SECRET to env documentation**

Add to `.env.example` (or equivalent) if it exists, otherwise note in CLAUDE.md that `GHL_WEBHOOK_SECRET` must be set in Supabase project secrets and the GHL workflow custom webhook must send `X-Webhook-Secret: <value>` in its headers.

- [ ] **Step 5: Commit**

```bash
git add src/pages/api/ghl-webhook.ts
git commit -m "fix(security): add webhook secret verification to ghl-webhook, remove GET docs endpoint"
```

---

## Task 3: Fix `easter-vip-register.ts` — Hardcoded location ID, key fallback, response leakage

**Fixes:** Critical #4 (hardcoded GHL_LOCATION_ID), High #5 (anon key fallback), Low #17 (ghl_contact_id in response)

**Files:**
- Modify: `src/pages/api/easter-vip-register.ts`

- [ ] **Step 1: Replace the Supabase client initialization and constants block (lines 16–29)**

Replace:
```typescript
const GHL_BASE = 'https://services.leadconnectorhq.com';
const GHL_LOCATION_ID = 'CyALeAwHJ8XOZYa39Hbf';
const EASTER_EVENT_AXC_ID = 'AXCE-1006';
const EASTER_EVENT_SUPABASE_ID = 'ff0857ff-7e16-4926-9935-d74b7f1a911f';

export const POST: APIRoute = async ({ request }) => {
  const supabase = createClient(
    import.meta.env.PUBLIC_SUPABASE_URL,
    import.meta.env.SUPABASE_SERVICE_ROLE_KEY || import.meta.env.PUBLIC_SUPABASE_ANON_KEY
  );
  const ghlApiKey = import.meta.env.GHL_API_KEY;
```

With:
```typescript
const GHL_BASE = 'https://services.leadconnectorhq.com';
const EASTER_EVENT_AXC_ID = 'AXCE-1006';
const EASTER_EVENT_SUPABASE_ID = 'ff0857ff-7e16-4926-9935-d74b7f1a911f';

export const POST: APIRoute = async ({ request }) => {
  const serviceRoleKey = import.meta.env.SUPABASE_SERVICE_ROLE_KEY;
  const ghlLocationId = import.meta.env.GHL_LOCATION_ID;
  const ghlApiKey = import.meta.env.GHL_API_KEY;

  if (!serviceRoleKey || !ghlLocationId) {
    return new Response(JSON.stringify({ error: 'Server misconfiguration' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const supabase = createClient(import.meta.env.PUBLIC_SUPABASE_URL, serviceRoleKey);
```

- [ ] **Step 2: Replace `GHL_LOCATION_ID` usages in the GHL API calls**

There are two places in this file where `GHL_LOCATION_ID` (the constant) is used. Replace both with `ghlLocationId` (the variable):

First occurrence — contact search (line ~72):
```typescript
`${GHL_BASE}/contacts/search?email=${encodeURIComponent(email)}&locationId=${ghlLocationId}`,
```

Second occurrence — contact create (line ~130):
```typescript
locationId: ghlLocationId,
```

- [ ] **Step 3: Remove ghl_contact_id from the success response (line ~185)**

Replace:
```typescript
  return new Response(
    JSON.stringify({
      success: true,
      message: `You're registered for Easter 2026! We can't wait to see you${service_time ? ` at the ${service_time} service` : ''}.`,
      ghl_contact_id: ghlContactId,
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
```

With:
```typescript
  return new Response(
    JSON.stringify({
      success: true,
      message: `You're registered for Easter 2026! We can't wait to see you${service_time ? ` at the ${service_time} service` : ''}.`,
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
```

- [ ] **Step 4: Verify no hardcoded location ID remains**

```bash
grep -n "CyALeAwHJ8XOZYa39Hbf" src/pages/api/easter-vip-register.ts
```
Expected: no output.

- [ ] **Step 5: Commit**

```bash
git add src/pages/api/easter-vip-register.ts
git commit -m "fix(security): remove hardcoded GHL location ID and anon-key fallback from easter-vip-register"
```

---

## Task 4: Fix `volunteer-signup.ts` — Duplicate initialization, hardcoded fallbacks, response leakage

**Fixes:** High #9 (duplicate/conflicting client init), Medium #12 (response leaks IDs)

**Files:**
- Modify: `src/pages/api/volunteer-signup.ts`

- [ ] **Step 1: Remove the duplicate initialization block (lines 22–29)**

The file currently declares `const supabase`, `const GHL_PIT`, and `const GHL_LOC` twice. The second block (lines 22–29) uses wrong key names and a hardcoded GHL location fallback. Delete these lines entirely:

```typescript
// DELETE these lines:
const supabase = createClient(
  import.meta.env.SUPABASE_URL,
  import.meta.env.SUPABASE_SERVICE_KEY
);

const GHL_PIT = import.meta.env.GHL_API_KEY;
const GHL_LOC = import.meta.env.GHL_LOCATION_ID || 'CyALeAwHJ8XOZYa39Hbf';
```

The first block (lines 5–19) is correct and stays:
```typescript
const SUPABASE_URL = import.meta.env.PUBLIC_SUPABASE_URL || import.meta.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = import.meta.env.SUPABASE_SERVICE_ROLE_KEY;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  throw new Error("500: Required environment variables for Supabase are missing.");
}
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

const GHL_PIT = import.meta.env.GHL_API_KEY;
const GHL_LOC = import.meta.env.GHL_LOCATION_ID;
if (!GHL_LOC) {
  throw new Error("500: GHL_LOCATION_ID env variable is required.");
}
```

- [ ] **Step 2: Trim the success response — remove internal IDs and full position record**

Find the return statement near the end of the `POST` handler and replace:
```typescript
    return new Response(JSON.stringify({
      success: true,
      squad,
      acxvPositionId: acxvId,
      ghlContactId,
      ghlOpportunityId,
      volunteerId: volunteer?.id || null,
      positionDetails: acxvPositionRecord,
      redirectUrl: `/serve/thank-you?name=${encodeURIComponent(firstName)}&team=${encodeURIComponent(teamName)}&squad=${squad}${acxvId ? `&position=${encodeURIComponent(acxvId)}` : ''}`,
    }), {
```

With:
```typescript
    return new Response(JSON.stringify({
      success: true,
      squad,
      redirectUrl: `/serve/thank-you?name=${encodeURIComponent(firstName)}&team=${encodeURIComponent(teamName)}&squad=${squad}${acxvId ? `&position=${encodeURIComponent(acxvId)}` : ''}`,
    }), {
```

- [ ] **Step 3: Verify no duplicate declarations and no hardcoded GHL location**

```bash
grep -n "CyALeAwHJ8XOZYa39Hbf\|SUPABASE_SERVICE_KEY\b" src/pages/api/volunteer-signup.ts
```
Expected: no output.

- [ ] **Step 4: Commit**

```bash
git add src/pages/api/volunteer-signup.ts
git commit -m "fix(security): remove duplicate supabase init, hardcoded GHL ID fallback, and leaked IDs from volunteer-signup"
```

---

## Task 5: Fix `ghl-sync.ts` — Hardcoded fallbacks

**Fixes:** Medium #11 (same SYNC_SECRET and GHL_LOC_ID hardcoded fallbacks as ghl-webhook)

**Files:**
- Modify: `src/pages/api/ghl-sync.ts` (lines 27–29)

- [ ] **Step 1: Remove hardcoded fallbacks**

Replace:
```typescript
const GHL_LOC_ID  = import.meta.env.GHL_LOCATION_ID || 'CyALeAwHJ8XOZYa39Hbf';
const GHL_BASE    = 'https://services.leadconnectorhq.com';
const SYNC_SECRET = import.meta.env.SYNC_SECRET || 'axon-sync-2026';
```

With:
```typescript
const GHL_LOC_ID  = import.meta.env.GHL_LOCATION_ID;
const GHL_BASE    = 'https://services.leadconnectorhq.com';
const SYNC_SECRET = import.meta.env.SYNC_SECRET;
```

Then find where `GHL_LOC_ID` and `SYNC_SECRET` are used and add guards. At the start of the request handler (find the `export const POST` and add after the secret check):

```typescript
if (!GHL_LOC_ID) {
  return new Response(JSON.stringify({ error: 'GHL_LOCATION_ID not configured' }), { status: 503 });
}
```

The existing SYNC_SECRET check in ghl-sync.ts should already reject requests if the header doesn't match — verify it does. If the file currently does `if (header !== SYNC_SECRET)` and SYNC_SECRET is undefined, that check would pass empty requests. Read the file's auth check to confirm and ensure `!SYNC_SECRET` returns 503 early.

- [ ] **Step 2: Verify**

```bash
grep -n "CyALeAwHJ8XOZYa39Hbf\|axon-sync-2026" src/pages/api/ghl-sync.ts
```
Expected: no output.

- [ ] **Step 3: Commit**

```bash
git add src/pages/api/ghl-sync.ts
git commit -m "fix(security): remove hardcoded GHL location ID and sync secret fallbacks from ghl-sync"
```

---

## Task 6: RLS Policy Hardening

**Fixes:** High #6 (event_checkins public read), High #7 (prayer_requests public read), High #8 (households public read), Medium #13 (service insert/update open to anon), Low #16 (opportunities public read)

**Files:**
- Create: `supabase/migrations/20260405000000_security_rls_hardening.sql`

- [ ] **Step 1: Create the migration file**

```sql
-- Security hardening: tighten RLS policies
-- Audit date: 2026-04-04
-- Fixes: event_checkins/prayer_requests/households/opportunities/form_submissions
--        public-read exposure; service insert/update open to all roles.

-- ── event_checkins ────────────────────────────────────────────────────────────
-- Was: Public read (USING true) — exposed member PII to anon key
DROP POLICY IF EXISTS "Public read" ON "public"."event_checkins";

CREATE POLICY "Staff can read all checkins"
  ON "public"."event_checkins" FOR SELECT TO authenticated
  USING (
    (auth.jwt() -> 'app_metadata' ->> 'role') = ANY(ARRAY['staff', 'admin'])
  );

CREATE POLICY "Members can read own checkins"
  ON "public"."event_checkins" FOR SELECT TO authenticated
  USING (
    ghl_contact_id = COALESCE(
      (auth.jwt() -> 'app_metadata' ->> 'ghl_id'),
      (auth.jwt() -> 'user_metadata' ->> 'ghl_contact_id')
    )
  );

-- ── prayer_requests ───────────────────────────────────────────────────────────
-- Was: Public read (USING true) — is_private flag enforced only in app layer
DROP POLICY IF EXISTS "Public read" ON "public"."prayer_requests";

CREATE POLICY "Public can read non-private prayer requests"
  ON "public"."prayer_requests" FOR SELECT
  USING (is_private = false);

-- ── households ────────────────────────────────────────────────────────────────
-- Was: Public read — exposed residential address data
DROP POLICY IF EXISTS "Public read" ON "public"."households";

CREATE POLICY "Staff can read all households"
  ON "public"."households" FOR SELECT TO authenticated
  USING (
    (auth.jwt() -> 'app_metadata' ->> 'role') = ANY(ARRAY['staff', 'admin'])
  );

-- ── opportunities ─────────────────────────────────────────────────────────────
-- Was: Public read — exposed CRM pipeline stages and GHL contact IDs
DROP POLICY IF EXISTS "Public read" ON "public"."opportunities";

CREATE POLICY "Staff can read all opportunities"
  ON "public"."opportunities" FOR SELECT TO authenticated
  USING (
    (auth.jwt() -> 'app_metadata' ->> 'role') = ANY(ARRAY['staff', 'admin'])
  );

CREATE POLICY "Members can read own opportunities"
  ON "public"."opportunities" FOR SELECT TO authenticated
  USING (
    ghl_contact_id = COALESCE(
      (auth.jwt() -> 'app_metadata' ->> 'ghl_id'),
      (auth.jwt() -> 'user_metadata' ->> 'ghl_contact_id')
    )
  );

-- ── form_submissions ──────────────────────────────────────────────────────────
-- Was: Public read — exposed submitted form data
DROP POLICY IF EXISTS "Public read" ON "public"."form_submissions";

CREATE POLICY "Staff can read all form_submissions"
  ON "public"."form_submissions" FOR SELECT TO authenticated
  USING (
    (auth.jwt() -> 'app_metadata' ->> 'role') = ANY(ARRAY['staff', 'admin'])
  );

-- ── Service insert/update policies: restrict to service_role ─────────────────
-- These were applying to all roles including anon, enabling unauthenticated writes.
-- The service role bypasses RLS entirely, so scoping to service_role is defensive
-- and prevents anon-key clients from inserting directly.

ALTER POLICY "Service insert" ON "public"."event_checkins"   TO service_role;
ALTER POLICY "Service insert" ON "public"."form_submissions"  TO service_role;
ALTER POLICY "Service insert" ON "public"."households"        TO service_role;
ALTER POLICY "Service insert" ON "public"."ministries"        TO service_role;
ALTER POLICY "Service insert" ON "public"."opportunities"     TO service_role;
ALTER POLICY "Service insert" ON "public"."prayer_requests"   TO service_role;
ALTER POLICY "Service insert" ON "public"."background_checks" TO service_role;

ALTER POLICY "Service update" ON "public"."event_checkins"   TO service_role;
ALTER POLICY "Service update" ON "public"."form_submissions"  TO service_role;
ALTER POLICY "Service update" ON "public"."households"        TO service_role;
ALTER POLICY "Service update" ON "public"."ministries"        TO service_role;
ALTER POLICY "Service update" ON "public"."opportunities"     TO service_role;
ALTER POLICY "Service update" ON "public"."prayer_requests"   TO service_role;
ALTER POLICY "Service update" ON "public"."background_checks" TO service_role;
```

- [ ] **Step 2: Apply the migration**

```bash
npx supabase db push
```

Or apply manually via Supabase Dashboard → SQL Editor if CLI is not authenticated.

- [ ] **Step 3: Verify policies in Supabase Dashboard**

Navigate to Authentication → Policies. Confirm:
- `event_checkins` has no `Public read` policy
- `prayer_requests` `Public can read non-private prayer requests` uses `USING (is_private = false)`
- All "Service insert" and "Service update" policies show `TO: service_role`

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations/20260405000000_security_rls_hardening.sql
git commit -m "fix(security): tighten RLS — remove public-read on PII tables, scope service policies to service_role"
```

---

## Task 7: Fix `middleware.ts` — getUser(), rate limiting, HTTP security headers

**Fixes:** Medium #14 (getSession → getUser), Medium #15 (no security headers), High #10 (no rate limiting)

**Files:**
- Modify: `src/middleware.ts`

- [ ] **Step 1: Replace the full middleware file**

```typescript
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

// Prune stale rate limit entries every 5 minutes to prevent memory growth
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
    return new Response(JSON.stringify({ error: 'Too many requests' }), {
      status: 429,
      headers: {
        'Content-Type': 'application/json',
        'Retry-After': '60',
      },
    });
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
```

- [ ] **Step 2: Verify getSession is gone**

```bash
grep -n "getSession" src/middleware.ts
```
Expected: no output.

- [ ] **Step 3: Commit**

```bash
git add src/middleware.ts
git commit -m "fix(security): replace getSession with getUser, add rate limiting and HTTP security headers to middleware"
```

---

## Task 8: Fix `newsletter.ts` — Email validation

**Fixes:** Low #18 (trivially bypassed email check)

**Files:**
- Modify: `src/pages/api/newsletter.ts` (lines 7–9)

- [ ] **Step 1: Replace the validation check**

Replace:
```typescript
    if (!email || typeof email !== 'string' || !email.includes('@')) {
```

With:
```typescript
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    if (!email || typeof email !== 'string' || !emailRegex.test(email) || email.length > 254) {
```

- [ ] **Step 2: Verify**

```bash
grep -n "includes('@')" src/pages/api/newsletter.ts
```
Expected: no output.

- [ ] **Step 3: Commit**

```bash
git add src/pages/api/newsletter.ts
git commit -m "fix(security): strengthen email validation in newsletter endpoint"
```

---

## Self-Review Checklist

- [x] **Critical #1** — door-checkin.ts: staff auth check added (Task 1)
- [x] **Critical #2** — ghl-webhook.ts: GHL_WEBHOOK_SECRET verification added (Task 2)
- [x] **Critical #3** — door-checkin.ts: hardcoded webhook URL removed (Task 1)
- [x] **Critical #4** — easter-vip-register.ts: hardcoded GHL_LOCATION_ID removed (Task 3)
- [x] **High #5** — door-checkin.ts + easter-vip-register.ts: anon key fallback removed (Tasks 1, 3)
- [x] **High #6** — event_checkins public read removed (Task 6)
- [x] **High #7** — prayer_requests public read replaced with is_private filter (Task 6)
- [x] **High #8** — households public read removed (Task 6)
- [x] **High #9** — volunteer-signup.ts duplicate init removed (Task 4)
- [x] **High #10** — rate limiting added to all sensitive API paths (Task 7)
- [x] **Medium #11** — ghl-webhook.ts + ghl-sync.ts: hardcoded sync secret fallback removed (Tasks 2, 5)
- [x] **Medium #12** — volunteer-signup.ts: internal IDs and full position record removed from response (Task 4)
- [x] **Medium #13** — service insert/update policies scoped to service_role (Task 6)
- [x] **Medium #14** — middleware.ts: getSession() → getUser() (Task 7)
- [x] **Medium #15** — security headers added via middleware (Task 7)
- [x] **Low #16** — opportunities public read removed (Task 6)
- [x] **Low #17** — easter-vip-register.ts: ghl_contact_id removed from response (Task 3)
- [x] **Low #18** — newsletter.ts: proper email regex (Task 8)
- [x] **Low #19** — ghl-webhook.ts: GET documentation endpoint removed (Task 2)

### Environment Variables Required After These Fixes

These must be set in your deployment environment (Supabase project secrets + `.env`):

| Variable | Required By | Notes |
|----------|-------------|-------|
| `GHL_WEBHOOK_SECRET` | ghl-webhook.ts | Set same value in GHL workflow custom webhook header `X-Webhook-Secret` |
| `GHL_EASTER_WEBHOOK_URL` | door-checkin.ts | No longer has a hardcoded fallback |
| `GHL_LOCATION_ID` | easter-vip-register.ts, volunteer-signup.ts, ghl-sync.ts | No longer has a hardcoded fallback |
| `SYNC_SECRET` | ghl-sync.ts, ghl-webhook.ts | No longer has a hardcoded fallback |
| `SUPABASE_SERVICE_ROLE_KEY` | door-checkin.ts, easter-vip-register.ts | No longer falls back to anon key |
