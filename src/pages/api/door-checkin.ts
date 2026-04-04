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
          return parseCookieHeader(request.headers.get('Cookie') ?? '').map(c => ({
            name: c.name,
            value: c.value ?? '',
          }));
        },
        setAll() {},
      },
    }
  );

  const { data: { user }, error: authError } = await supabaseAuth.auth.getUser();
  if (authError) {
    console.error('[door-checkin] getUser error:', authError.message);
    return new Response(JSON.stringify({ error: 'Auth service unavailable' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  if (!user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  if (user.app_metadata?.role !== 'staff') {
    return new Response(JSON.stringify({ error: 'Forbidden' }), {
      status: 403,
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
    const { error: updateError } = await supabase
      .from('event_checkins')
      .update({
        checked_in: true,
        check_in_time: new Date().toISOString(),
        ghl_tag: '[ATTENDED: EASTER 2026]',
      })
      .eq('id', existing.id);
    if (updateError) {
      console.error('[door-checkin] checkin update error:', updateError.message);
      return new Response(JSON.stringify({ error: 'Check-in write failed' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }
  } else {
    const { error: insertError } = await supabase.from('event_checkins').insert({
      event_id: EASTER_EVENT_SUPABASE_ID,
      ghl_contact_id: contact_id,
      checked_in: true,
      check_in_time: new Date().toISOString(),
      ghl_tag: '[ATTENDED: EASTER 2026]',
      rsvp_status: 'walk-in',
      created_at: new Date().toISOString(),
    });
    if (insertError) {
      console.error('[door-checkin] checkin insert error:', insertError.message);
      return new Response(JSON.stringify({ error: 'Check-in write failed' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }
  }

  // ── Also insert into attendance_logs (immutable ledger) ─────────────────────
  const { error: logError } = await supabase.from('attendance_logs').insert({
    contact_id,
    event_context,
    status: 'success',
    created_at: new Date().toISOString(),
  });
  if (logError) {
    console.error('[door-checkin] attendance log error:', logError.message);
    // Non-fatal: log but don't block the response
  }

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
