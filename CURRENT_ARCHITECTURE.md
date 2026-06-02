# Honor Church — Current Architecture

> Generated: 2026-04-04

---

## 1. Tech Stack at a Glance

| Layer | Technology | Version |
|-------|-----------|---------|
| Framework | Astro (SSR, Node adapter) | 6.x |
| Client Islands | React | 19 |
| Styling | Tailwind CSS | 4.2 |
| UI Primitives | Radix UI | latest |
| Animation | GSAP + Framer Motion | 3.x / 12.x |
| Database | Supabase (PostgreSQL + Realtime) | 2.x client |
| Auth | Supabase Auth (JWT / Magic Link / Email+Password) | — |
| CRM | GoHighLevel (REST + MCP) | — |
| People Mgmt | Planning Center Online | — |
| QR Code | qrcode.react (gen) / html5-qrcode (scan) | — |
| PWA | @vite-pwa/astro (Workbox) | 1.x |
| Deployment | Docker + Node.js standalone (Heroku/Railway/Render) | — |

---

## 2. Repository Structure

```
src/
├── pages/
│   ├── index.astro               # Home (multi-tenant, parallel data fetch)
│   ├── about.astro
│   ├── contact.astro
│   ├── give.astro
│   ├── watch.astro               # Sermons + livestream
│   ├── events.astro / events/[slug].astro / events/[slug]/impact.astro
│   ├── ministries.astro / ministries/[slug].astro
│   ├── plan-your-visit.astro
│   ├── easter-vip-2026.astro
│   ├── press.astro / press-kit.astro
│   ├── ticket.astro              # Member PWA digital ticket (auth-required)
│   ├── scanner.astro             # Staff QR scanner (staff-only)
│   ├── check-in.astro            # Door check-in kiosk (public)
│   ├── claim-profile.astro       # GHL identity claim (auth-required)
│   ├── serve/index.astro / [slug].astro / thank-you.astro
│   ├── admin/login.astro         # Staff email+password login
│   ├── auth/callback.astro       # Magic-link OTP handler
│   └── api/
│       ├── contact.ts            # Contact form → GHL
│       ├── door-checkin.ts       # Easter door check-in
│       ├── event-register.ts     # Event registration → GHL
│       ├── easter-vip-register.ts
│       ├── ghl-webhook.ts        # Inbound GHL webhooks
│       ├── ghl-sync.ts           # Supabase → GHL bulk sync
│       ├── sync-pco.ts           # Planning Center → Supabase
│       ├── newsletter.ts
│       ├── vip-guest.ts          # VIP guest 7-step flow
│       └── volunteer-signup.ts   # Volunteer onboarding
├── components/
│   ├── TicketQR.tsx              # React island — member QR ticket
│   ├── QRScanner.tsx             # React island — staff scanner
│   ├── ContactForm.tsx
│   ├── PlanYourVisitPage.tsx
│   ├── VIPGuestModal.tsx
│   └── sections/                 # Astro section components
├── lib/
│   ├── supabase.ts               # Supabase client + DB queries
│   ├── supabase-auth.ts          # Auth utilities
│   ├── ghl.ts                    # GHL REST/MCP helpers
│   ├── ghl-fields.ts             # GHL custom field IDs
│   ├── pco.ts                    # Planning Center helpers
│   └── utils.ts
├── layouts/Layout.astro
└── middleware.ts                  # JWT RBAC route guard

supabase/
  (edge functions deployed externally — not tracked in repo)

public/images/, public/icons/, public/site.webmanifest
astro.config.mjs, package.json, Dockerfile, Procfile
```

---

## 3. Frontend Framework

**Astro 6 in `output: 'server'` mode** (full SSR). The Node adapter runs the app as a standalone Node.js server.

**React islands** (`client:only="react"`) are used sparingly for interactive components that need browser APIs:
- `TicketQR.tsx` — Supabase Realtime subscription, QR generation
- `QRScanner.tsx` — Camera access via `html5-qrcode`
- `ContactForm.tsx`, `PlanYourVisitPage.tsx`, `VIPGuestModal.tsx`

**PWA config** (`@vite-pwa/astro`):
- Auto-updating service worker
- Caches static assets (CSS, JS, PNG, SVG, fonts)
- `start_url: /ticket`, `display: standalone`, `theme_color: #0F172A`
- Icons: `/public/icon-192.png`, `/public/icon-512.png`

**Sitemap** excludes `/api/*` and `/admin`.

---

## 4. Authentication Flow

### 4a. Staff Login (`/admin/login`)
1. Email + password → `supabase.auth.signInWithPassword()`
2. After sign-in, verify `app_metadata.role === 'staff'`
3. Redirect to `/scanner`

### 4b. Member Magic Link (`/auth/callback`)
1. GHL SMS sends: `https://honorchurch.org/auth/callback?cid=<ghl_contact_id>&token=<otp>&type=magiclink`
2. Page calls `supabase.auth.verifyOtp({ type: 'magiclink', token })`
3. Stores `ghl_contact_id` in `user_metadata`
4. Redirects to `/ticket`

### 4c. Identity Claim (`/claim-profile`)
For users whose email was not found in GHL during the `sync-ghl-auth` webhook:
1. User enters phone number → `POST claim-ghl-profile?action=initiate` (Supabase Edge Function)
2. User enters 6-digit OTP → `POST claim-ghl-profile?action=verify`
3. On success: `identity_status` set to `resolved`, redirect to `/dashboard` or `/scanner`

### 4d. JWT Claims (`app_metadata`)
```json
{
  "role": "staff" | "member" | "unverified",
  "ghl_id": "<GHL_CONTACT_ID>",
  "ghl_household_id": "<GHL_COMPANY_ID> | null",
  "is_staff": true | false,
  "is_volunteer": true | false,
  "identity_status": "resolved" | "pending_claim"
}
```

### 4e. Middleware Route Guards (`src/middleware.ts`)
| Route Pattern | Requirement | Redirect on Failure |
|---|---|---|
| `/scanner`, `/admin/*` | `role === 'staff'` | `/admin/login` (unauthed) or `/dashboard?error=403` (wrong role) |
| `/dashboard`, `/ticket`, `/events/*` | Session + `ghl_id` resolved | `/admin/login` or `/claim-profile` |
| `/claim-profile` | Session exists | `/admin/login` |
| All else | Public | — |

---

## 5. Backend Services

### 5a. Supabase Edge Functions (deployed, not in repo)
| Function | Auth | Trigger |
|---|---|---|
| `process-qr-scan` | `verify_jwt: true` | Called by `QRScanner.tsx` on each scan |
| `sync-ghl-auth` | `verify_jwt: false` | Supabase DB webhook on `auth.users` INSERT |
| `claim-ghl-profile` | `verify_jwt: true` | Called by `/claim-profile` page |

### 5b. Astro API Routes (`src/pages/api/`)
All are server-side TypeScript handlers. **All routes are treated as public by middleware** — there is no server-side auth enforcement on API endpoints.

| Route | Method | Purpose |
|---|---|---|
| `/api/contact` | POST | Contact form → GHL upsert |
| `/api/door-checkin` | POST | Easter door check-in → `event_checkins` + `attendance_logs` + GHL webhook |
| `/api/event-register` | POST | Event RSVP → GHL contact/opportunity |
| `/api/easter-vip-register` | POST | Easter registration → GHL + `event_checkins` |
| `/api/ghl-webhook` | GET/POST | Inbound GHL sync (events, ministries, volunteers) |
| `/api/ghl-sync` | POST | Outbound Supabase → GHL bulk sync (requires `X-Sync-Secret` header) |
| `/api/sync-pco` | POST | Planning Center → Supabase event sync |
| `/api/newsletter` | POST | Newsletter signup → GHL |
| `/api/vip-guest` | POST | 7-step VIP guest registration (GHL + PCO + Supabase) |
| `/api/volunteer-signup` | POST | Volunteer onboarding → GHL + Supabase + squad assignment |

### 5c. GoHighLevel Integration
- **Transport**: GHL REST API v1 + MCP (JSON-RPC over SSE at `https://services.leadconnectorhq.com/mcp/`)
- **Operations**: Contact upsert, opportunity creation, custom object sync, tag management, webhooks (outbound)
- **Custom Objects**: Events (`AXCE-xxxx`), Ministries (`AXCM-xxxx`), Volunteer Positions (`AXCV-xxxx`)
- **Bidirectional sync**: GHL → Supabase via `/api/ghl-webhook`; Supabase → GHL via `/api/ghl-sync`

### 5d. Planning Center Integration
- **Transport**: PCO REST API (Basic Auth: `PCO_CLIENT_ID:PCO_SECRET`)
- **Operations**: People sync, household creation, event registration

---

## 6. Database Schema (Supabase / PostgreSQL)

No SQL migration files are tracked in the repository. Schema is managed via the Supabase Dashboard.

### Inferred Tables (from code references)

**Core Content**
| Table | Purpose |
|---|---|
| `churches` | Multi-tenant church records |
| `site_settings` | Church branding, announcements, service times |
| `leaders` | Leadership team bios |
| `beliefs` | Church doctrine / beliefs |
| `sermons` | Teaching content |
| `events` | Events (GHL-synced, `ghl_record_id` column) |
| `ministries` | Ministry descriptions (GHL-synced) |
| `connect_pathways` | Discipleship pathways |
| `impact_stats` | Ministry metrics |
| `giving_methods` | Giving options |

**Attendance & Registration**
| Table | Purpose |
|---|---|
| `attendance_logs` | Immutable QR scan ledger (`log_id`, `contact_id`, `status`, `scanned_by_staff_id`) |
| `event_checkins` | Event registration & check-in state (`checked_in`, `check_in_time`) |

**CRM / People**
| Table | Purpose |
|---|---|
| `user_identities` | Maps `auth.users` UUID → GHL `contact_id` (RBAC Phase 2) |
| `households` | VIP guest household records |
| `vip_guests` | VIP visitor detail |
| `contact_submissions` | Contact form submissions |
| `opportunities` | CRM pipeline stage records (source of truth for GHL sync) |
| `prayer_requests` | Prayer request submissions |

**Volunteers**
| Table | Purpose |
|---|---|
| `volunteer_positions` | ACXV position records (34 positions across 9 teams) |
| `volunteer_teams` | Team groupings |
| `volunteer_roles` | Roles per team |
| `volunteers` | Individual volunteer records (squad A/B/C/D, status, motivation) |

### RLS Policies (from CLAUDE.md)
- `attendance_logs`: Staff (JWT `role=staff`) can INSERT/SELECT all; Members SELECT own rows via `ghl_contact_id`
- `user_identities`: Users SELECT own row; service role has full access

---

## 7. Environment Variables

### Required in `.env` (server runtime)

| Variable | Used In | Status |
|---|---|---|
| `PUBLIC_SUPABASE_URL` | middleware, lib/supabase, lib/supabase-auth, API routes | In `.env.example` |
| `PUBLIC_SUPABASE_ANON_KEY` | middleware, lib/supabase, lib/supabase-auth, API routes | In `.env.example` |
| `PUBLIC_SUPABASE_PROJECT_REF` | scanner.astro (Edge Function URL construction) | In `.env.example` |
| `GHL_API_KEY` | ghl.ts, newsletter, event-register, easter-vip, ghl-sync, volunteer-signup, vip-guest | In `.env.example` |
| `GHL_LOCATION_ID` | ghl-sync, volunteer-signup (fallback to hardcoded) | In `.env.example` |
| `PCO_CLIENT_ID` | vip-guest, sync-pco | In `.env.example` |
| `PCO_SECRET` | vip-guest, sync-pco | In `.env.example` |
| `PUBLIC_CHURCH_SLUG` | index.astro | In `.env.example` |

### Missing from `.env.example` — Must Be Added

| Variable | Used In | Notes |
|---|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | `door-checkin.ts`, `easter-vip-register.ts` | Commented out in `.env.example`; falls back to anon key if missing (security risk — see §8) |
| `SUPABASE_URL` | `volunteer-signup.ts` | Inconsistent naming — other files use `PUBLIC_SUPABASE_URL` |
| `SUPABASE_SERVICE_KEY` | `volunteer-signup.ts` | Inconsistent naming — other files use `SUPABASE_SERVICE_ROLE_KEY` |
| `SYNC_SECRET` | `ghl-sync.ts`, `ghl-webhook.ts` | Falls back to hardcoded `'axon-sync-2026'` if missing |
| `GHL_EASTER_WEBHOOK_URL` | `door-checkin.ts` | Falls back to hardcoded URL in source |
| `GHL_EASTER_REG_WEBHOOK_URL` | `easter-vip-register.ts` | No fallback — undefined if not set |
| `PUBLIC_SITE_URL` | `ghl-webhook.ts` (internal sync call) | Falls back to hardcoded `https://honorchurch.org` |

### Supabase Project Secrets (set in Supabase Dashboard, not `.env`)

| Secret | Purpose |
|---|---|
| `GHL_API_KEY` | GHL API access for Edge Functions |
| `GHL_SUNDAY_WEBHOOK_URL` | QR scan fire-and-forget webhook |
| `SUPABASE_WEBHOOK_SECRET` | Validates DB webhook calls to `sync-ghl-auth` |

---

## 8. Security Flags

### HIGH — Service Role Key Fallback to Anon Key
**Files**: `door-checkin.ts:27`, `easter-vip-register.ts:28`
```ts
import.meta.env.SUPABASE_SERVICE_ROLE_KEY || import.meta.env.PUBLIC_SUPABASE_ANON_KEY
```
If `SUPABASE_SERVICE_ROLE_KEY` is not set in the deployment environment, these routes silently fall back to the anon key for operations that require elevated privileges. RLS policies will then silently block writes, causing silent failures rather than explicit deployment errors. **`SUPABASE_SERVICE_ROLE_KEY` must be required, not optional.**

### HIGH — Hardcoded Sync Secret with Weak Default
**Files**: `ghl-sync.ts:29`, `ghl-webhook.ts:517`
```ts
const SYNC_SECRET = import.meta.env.SYNC_SECRET || 'axon-sync-2026';
```
`/api/ghl-sync` bulk-syncs all CRM data and accepts writes. The fallback `'axon-sync-2026'` is committed to the repository, making it trivially guessable. **`SYNC_SECRET` must be required with no fallback.**

### MEDIUM — Hardcoded GHL Location ID in Source
**Files**: `ghl-fields.ts:7`, `ghl.ts:42`, `contact.ts:16`, `vip-guest.ts:6`, `easter-vip-register.ts:21`, `ghl-sync.ts:27`, `volunteer-signup.ts:10`, `door-checkin.ts:19`

`CyALeAwHJ8XOZYa39Hbf` is the live GHL location ID, committed to source and appearing in a hardcoded webhook URL in `door-checkin.ts`. This exposes the location ID publicly in the repository. Use `import.meta.env.GHL_LOCATION_ID` everywhere, with no fallback.

### MEDIUM — API Routes Have No Server-Side Auth
**Files**: all `src/pages/api/*.ts`

The middleware explicitly classifies `/api/` as public and skips auth checks. Mutation endpoints like `/api/door-checkin`, `/api/easter-vip-register`, and `/api/volunteer-signup` accept unauthenticated POST requests. Consider rate-limiting or a shared secret header for these endpoints.

### MEDIUM — Env Var Naming Inconsistency (Silent Undefined)
**File**: `volunteer-signup.ts:5-6`
```ts
import.meta.env.SUPABASE_URL,      // should be PUBLIC_SUPABASE_URL
import.meta.env.SUPABASE_SERVICE_KEY  // should be SUPABASE_SERVICE_ROLE_KEY
```
These will be `undefined` in a standard deployment, causing the Supabase admin client in `volunteer-signup.ts` to initialize without credentials. Volunteer signups will silently fail to write to Supabase.

### LOW — Hardcoded Webhook URL with Location ID
**File**: `door-checkin.ts:19`
```ts
const GHL_EASTER_WEBHOOK_URL = 'https://services.leadconnectorhq.com/hooks/CyALeAwHJ8XOZYa39Hbf/webhook-trigger/...'
```
The full webhook trigger URL (including location ID and trigger UUID) is committed. Should be `import.meta.env.GHL_EASTER_WEBHOOK_URL`.

### LOW — No CSRF Protection on API Routes
Astro API routes do not include CSRF token validation. For state-mutating POST endpoints, consider checking `Origin` / `Referer` headers or adding a CSRF token, especially for unauthenticated routes.

### LOW — No SQL Migration Tracking
Database schema is managed only through the Supabase Dashboard with no migration files in the repository. This makes schema drift undetectable and deployments non-reproducible. Consider using `supabase db` CLI to generate and commit migration files.

---

## 9. Data Flow Diagrams

### QR Check-in Flow
```
Member opens /ticket (PWA)
  → TicketQR.tsx reads session → extracts ghl_contact_id from user_metadata
  → Renders QR: https://honorchurch.org/scan?cid=<ghl_contact_id>
  → Realtime subscription on attendance_logs (today, contact_id, status=success)

Staff scans QR with /scanner
  → QRScanner.tsx (html5-qrcode) extracts cid param
  → POST to Supabase Edge Function: process-qr-scan
      ├── Check attendance_logs for duplicate (same contact + event + day)
      ├── INSERT into attendance_logs (immutable)
      └── Fire GHL webhook (fire-and-forget): GHL_SUNDAY_WEBHOOK_URL

Member ticket UI receives Realtime event → transitions to "Scanned" state
```

### New User Identity Resolution (Phase 2)
```
User signs up (OAuth or Magic Link)
  → Supabase auth.users INSERT
  → DB Webhook fires → sync-ghl-auth Edge Function
      ├── GHL contact search by email
      ├── Role evaluation (tags + custom fields)
      ├── INSERT into user_identities
      └── SET app_metadata: { role, ghl_id, is_staff, identity_status }
          ├── Match found → resolved → /dashboard or /scanner
          └── No match → pending_claim → /claim-profile

/claim-profile (two-step OTP via phone)
  → claim-ghl-profile?action=initiate → GHL phone lookup + Supabase OTP
  → claim-ghl-profile?action=verify   → validate OTP + bind identity
  → Update app_metadata.identity_status = "resolved"
```

### VIP Guest Registration
```
/plan-your-visit → PlanYourVisitPage.tsx → POST /api/vip-guest
  1. Create GHL Household (Company object)
  2. Create Adult Contact in GHL
  3. Create Adult in PCO People
  4. Create Child Contacts in GHL (one per child)
  5. Create PCO Household (links all members)
  6. Create GHL Opportunity (Connection Pathway pipeline)
  7. Save to Supabase: vip_guests, opportunities, prayer_requests
```

---

## 10. Deployment

| Artifact | Detail |
|---|---|
| `Dockerfile` | Multi-stage Node.js build |
| `Procfile` | `web: node ./dist/server/entry.mjs` |
| Port | `PORT` env var, default `4321` |
| Host | `0.0.0.0` (all interfaces) |
| Static assets | Served from `dist/client/` by Node adapter |
| Health check | `/` (home page) |

The built output is a standalone Node.js server. Compatible with Heroku, Railway, Render, Fly.io, or any Docker host.

---

## 11. Outstanding TODOs (from CLAUDE.md / Code)

- [ ] Create and enable Supabase DB Webhook for `sync-ghl-auth` (auth.users INSERT → Edge Function)
- [ ] Enable Supabase Realtime on `public.attendance_logs`
- [ ] Run staff role assignment SQL for each staff user
- [ ] Configure GHL workflow to map `contact_id` from QR scan webhook payload
- [ ] Test magic-link flow end-to-end with a real GHL contact
- [ ] Add SQL migration files to repo (currently schema lives only in Supabase Dashboard)
- [ ] Fix `volunteer-signup.ts` env var names (`SUPABASE_URL` → `PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_KEY` → `SUPABASE_SERVICE_ROLE_KEY`)
- [ ] Remove hardcoded `SYNC_SECRET` fallback and require env var
- [ ] Remove hardcoded `GHL_LOCATION_ID` fallbacks and commit to env-only
- [ ] Add `SUPABASE_SERVICE_ROLE_KEY`, `SYNC_SECRET`, `GHL_EASTER_WEBHOOK_URL`, `GHL_EASTER_REG_WEBHOOK_URL`, `PUBLIC_SITE_URL` to `.env.example`
