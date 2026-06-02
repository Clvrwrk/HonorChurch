# Honor Church - Astro Project Context

## Project Overview
This is a rebuild of the Honor Church website from a Figma design into a production-ready Astro application. The site uses Astro for hybrid rendering (SSG/SSR), Tailwind CSS for styling, and React for interactive islands.

## Design System

### Typography
- **Font Family:** Inter (sans-serif)
- **Weights:** 400 (Regular), 500 (Medium), 600 (SemiBold), 700 (Bold)

### Color Palette (Tailwind Config)
- `bg-axon-dark`: #0F172A (Primary dark background)
- `bg-axon-darker`: #0A0E17 (Secondary dark background)
- `bg-axon-surface`: #1A2332 (Dark surface/card)
- `bg-axon-light`: #FFFFFF (Primary light background)
- `bg-axon-gray`: #F8FAFC (Secondary light background)
- `text-axon-primary`: #0F172B (Dark text on light bg)
- `text-axon-inverse`: #FFFFFF (Light text on dark bg)
- `text-axon-muted`: #45556C (Muted text on light bg)
- `text-axon-muted-inverse`: #D1DAE6 (Muted text on dark bg)
- `text-axon-accent-green`: #A5F3C7 (Mint green accent)
- `text-axon-accent-orange`: #FFD4A8 (Peach/orange accent)
- `text-axon-accent-blue`: #155DFC (Blue accent)

## Component Architecture
- Use semantic HTML5 tags (`<section>`, `<article>`, `<header>`, `<footer>`)
- All sections should be responsive (mobile-first)
- Use Tailwind container classes: `max-w-7xl mx-auto px-4 sm:px-6 lg:px-8`
- Images should use Astro's `<Image>` component from `astro:assets` where possible, or standard `<img>` tags pointing to `/images/`

## Section Guidelines
When generating a section component:
1. Create it in `src/components/sections/`
2. Name it descriptively (e.g., `HeroSection.astro`, `AboutSection.astro`)
3. Accept props if the content should be dynamic, but default to the hardcoded Figma content for now
4. Ensure pixel-perfect spacing using Tailwind padding/margin classes that match the Figma layout (e.g., `py-24` for ~96px padding)

## Image Assets
All images are available in `public/images/`:
- `church-building-exterior.png`
- `pastor-elias-thorne.png`
- `sarah-voss-thorne.png`
- `serve-buckeye-day.png`
- `logo-light.png`
- `logo-dark.png`

---

## QR Ticketing & Scanning System (Phase 1 — March 2026)

### Architecture
- **Supabase Project:** `bxwzywekbbxdbhikicor` (aia4-church-platform, us-west-1)
- **Edge Function:** `process-qr-scan` (deployed, verify_jwt: true)
- **Edge Function URL:** `https://bxwzywekbbxdbhikicor.supabase.co/functions/v1/process-qr-scan`
- **GHL Webhook Secret:** `GHL_SUNDAY_WEBHOOK_URL` set in Supabase project secrets

### Routes
| Route | Purpose | Auth |
|-------|---------|------|
| `/ticket` | Member QR ticket (dark theme PWA) | Any authenticated user with `ghl_contact_id` in `user_metadata` |
| `/scanner` | Staff camera scanner | `app_metadata.role = 'staff'` |
| `/auth/callback` | Magic-link OTP handler | Public |
| `/admin/login` | Staff email/password login | Public |

### Database: `public.attendance_logs`
Immutable QR scan ledger — separate from `event_checkins`.
- `log_id` UUID PK, `contact_id` TEXT (GHL Contact ID), `event_context` TEXT
- `scanned_by_staff_id` UUID → `auth.users`, `status` TEXT CHECK (`success`, `duplicate_rejected`, `unregistered_rejected`)
- RLS: Staff (role=staff in JWT) can INSERT/SELECT all; Members can SELECT own rows via `ghl_contact_id`

### Staff Role Assignment SQL (run once per staff user)
```sql
UPDATE auth.users
SET raw_app_meta_data = raw_app_meta_data || '{"role": "staff"}'::jsonb
WHERE email = 'staff@honorchurch.biz';
```

### Member Auth Flow
1. GHL SMS URL: `https://honorchurch.org/auth/callback?cid=<ghl_contact_id>&token=<otp>&email=<email>`
2. `/auth/callback` calls `supabase.auth.verifyOtp()` then stores `ghl_contact_id` in `user_metadata`
3. Redirects to `/ticket`

### GHL Webhook Payload (from Edge Function, fire-and-forget)
```json
{
  "contact_id": "<ghl_contact_id>",
  "event_context": "sunday_main_service",
  "scanned_by": "staff@honorchurch.biz",
  "scanned_at": "2026-03-24T17:28:00.000Z",
  "source": "axon_qr_scanner"
}
```

### PWA
- Plugin: `@vite-pwa/astro`, `display: standalone`, `theme_color: #0F172A`
- Icons: `/public/icon-192.png`, `/public/icon-512.png`
- Start URL: `/ticket`

### Post-Deployment Checklist
- [ ] Create staff user accounts in Supabase Auth Dashboard
- [ ] Run staff role assignment SQL for each staff user
- [ ] Enable Supabase Realtime for `public.attendance_logs` in Dashboard → Database → Replication
- [ ] Configure GHL workflow to map `contact_id` from QR scan webhook payload
- [ ] Test magic-link flow end-to-end with a real GHL contact

---

## Phase 2: RBAC Identity Resolution System

### Architecture Overview

The identity system bridges Supabase Auth with GHL CRM to assign roles and permissions automatically when a user signs up or logs in.

```
User signs up (OAuth/Magic Link)
        │
        ▼
Supabase Database Webhook (auth.users INSERT)
        │
        ▼
sync-ghl-auth Edge Function
  ├── GHL contact search by email
  ├── Role evaluation (tags + custom fields)
  ├── INSERT into public.user_identities
  └── SET app_metadata: { role, ghl_id, is_staff, is_volunteer, identity_status }
        │
        ├── MATCH FOUND → role = "staff" | "member" → redirect to /scanner | /dashboard
        └── NO MATCH → role = "unverified" → redirect to /claim-profile
                              │
                              ▼
                    claim-ghl-profile Edge Function
                      ├── Step 1 (action: initiate): GHL phone search + OTP via Supabase
                      └── Step 2 (action: verify): OTP validation + identity bind
```

### Database Tables

**`public.user_identities`** — Identity ledger mapping Supabase UUIDs to GHL contact IDs.

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID (PK, FK → auth.users) | Supabase user ID |
| `ghl_contact_id` | TEXT UNIQUE | GHL contact ID |
| `ghl_household_id` | TEXT | GHL company/household ID |
| `is_staff` | BOOLEAN | True if staff role detected |
| `is_volunteer` | BOOLEAN | True if volunteer role detected |
| `created_at` | TIMESTAMPTZ | Row creation timestamp |
| `updated_at` | TIMESTAMPTZ | Auto-updated on change |

**RLS Policies:**
- `Users view own identity`: `SELECT` where `auth.uid() = id`
- `Service role can manage identities`: `ALL` for `service_role`

### JWT Claims (app_metadata)

All role-based access is driven by `app_metadata` in the Supabase JWT:

```json
{
  "role": "staff" | "member" | "unverified",
  "ghl_id": "GHL_CONTACT_ID",
  "ghl_household_id": "GHL_COMPANY_ID | null",
  "is_staff": true | false,
  "is_volunteer": true | false,
  "identity_status": "resolved" | "pending_claim"
}
```

### Role Evaluation Logic

Staff role is assigned when **any** of the following are true in GHL:
1. Contact has tag `[STATUS: STAFF]` or `staff`
2. `ENGAGEMENT_LEVEL` custom field (ID: `TSmV4Q8ZIq9Dl4ScYUs6`) contains `"Staff"`
3. `MINISTRY_INVOLVEMENT` custom field (ID: `Q6QSFMV8khnkIz1soORW`) contains `"Staff"`

Volunteer flag is set when:
1. `VOLUNTEER` custom field (ID: `YEPYN3OwFh2AKSx18pF8`) is `true` / `"Yes"`
2. `ENGAGEMENT_LEVEL` contains `"Volunteer"`

### Route Guards (src/middleware.ts)

| Route Pattern | Requirement | Redirect if Fails |
|---------------|-------------|-------------------|
| `/scanner`, `/admin/*` | `app_metadata.role === 'staff'` | `/admin/login` (unauthenticated) or `/dashboard?error=403` (wrong role) |
| `/dashboard`, `/ticket`, `/events/*` | Session + `ghl_id` resolved | `/admin/login` (no session) or `/claim-profile` (pending identity) |
| `/claim-profile` | Session exists | `/admin/login` |
| All other routes | Public | — |

### Edge Functions

**`sync-ghl-auth`** (verify_jwt: false)
- URL: `https://bxwzywekbbxdbhikicor.supabase.co/functions/v1/sync-ghl-auth`
- Triggered by: Supabase Database Webhook on `auth.users` INSERT
- **CTO Action Required**: Create the webhook in Supabase Dashboard → Database → Webhooks:
  - Table: `users` (schema: `auth`)
  - Events: `INSERT`
  - HTTP URL: `https://bxwzywekbbxdbhikicor.supabase.co/functions/v1/sync-ghl-auth`
  - HTTP Method: POST
  - Add header: `Authorization: Bearer <SUPABASE_WEBHOOK_SECRET>` (generate a random secret and set it as a Supabase project secret named `SUPABASE_WEBHOOK_SECRET`)

**`claim-ghl-profile`** (verify_jwt: true)
- URL: `https://bxwzywekbbxdbhikicor.supabase.co/functions/v1/claim-ghl-profile`
- Called by: `/claim-profile` frontend page
- Requires: Valid Supabase session JWT in `Authorization: Bearer` header
- Step 1 body: `{ "action": "initiate", "phone_number": "+15551234567" }`
- Step 2 body: `{ "action": "verify", "otp_token": "123456" }`

### Required Supabase Project Secrets

Ensure these are set in Supabase Dashboard → Settings → Edge Functions → Secrets:

| Secret Name | Value |
|-------------|-------|
| `GHL_API_KEY` | GHL Private Integration Token (Contacts read/write scope) |
| `GHL_SUNDAY_WEBHOOK_URL` | `https://services.leadconnectorhq.com/hooks/CyALeAwHJ8XOZYa39Hbf/webhook-trigger/6091b8d4-19ed-43a1-9a9f-35bbcfeab6b7` |
| `SUPABASE_WEBHOOK_SECRET` | Random secret string (generate with `openssl rand -hex 32`) |

### Assigning Staff Role to Existing Users

For existing staff users who already have Supabase accounts, run this SQL in the Supabase Dashboard → SQL Editor:

```sql
-- Assign staff role to a specific user by email
UPDATE auth.users
SET raw_app_meta_data = raw_app_meta_data || '{
  "role": "staff",
  "is_staff": true,
  "identity_status": "resolved"
}'::jsonb
WHERE email = 'staff@honorchurch.biz';

-- Verify the update
SELECT id, email, raw_app_meta_data->>'role' as role
FROM auth.users
WHERE email = 'staff@honorchurch.biz';
```

### New Pages Added

| Page | Path | Purpose |
|------|------|---------|
| Claim Profile | `/claim-profile` | Phone-based GHL identity claim for unverified users |

### Enabling Supabase Realtime (Required for /ticket live updates)

Supabase Dashboard → Database → Replication → Enable `public.attendance_logs`
