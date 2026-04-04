-- Security hardening: tighten RLS policies
-- Audit date: 2026-04-04
-- Fixes: event_checkins/prayer_requests/households/opportunities/form_submissions
--        public-read PII exposure; service insert/update open to all roles.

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
  ON "public"."prayer_requests" FOR SELECT TO authenticated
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

-- ── background_checks ─────────────────────────────────────────────────────────
-- Was: Public read (USING true) — exposed background check status data
DROP POLICY IF EXISTS "Public read" ON "public"."background_checks";

CREATE POLICY "Staff can read all background_checks"
  ON "public"."background_checks" FOR SELECT TO authenticated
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
