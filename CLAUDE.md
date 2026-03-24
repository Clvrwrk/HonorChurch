# Axon Church - Astro Project Context

## Project Overview
This is a rebuild of the Axon Church website from a Figma design into a production-ready Astro application. The site uses Astro for hybrid rendering (SSG/SSR), Tailwind CSS for styling, and React for interactive islands.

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
WHERE email = 'staff@axonchurch.com';
```

### Member Auth Flow
1. GHL SMS URL: `https://axonchurch.com/auth/callback?cid=<ghl_contact_id>&token=<otp>&email=<email>`
2. `/auth/callback` calls `supabase.auth.verifyOtp()` then stores `ghl_contact_id` in `user_metadata`
3. Redirects to `/ticket`

### GHL Webhook Payload (from Edge Function, fire-and-forget)
```json
{
  "contact_id": "<ghl_contact_id>",
  "event_context": "sunday_main_service",
  "scanned_by": "staff@axonchurch.com",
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
