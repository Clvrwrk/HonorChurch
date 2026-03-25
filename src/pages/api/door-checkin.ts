/**
 * /api/door-checkin
 *
 * Staff door check-in endpoint.
 * Called by the /check-in page when a staff member scans a member's QR code
 * (formatted as https://axonchurch.com/check-in?contact_id={{contact.id}}).
 *
 * Flow:
 *   1. Validate contact_id
 *   2. Update event_checkins: set checked_in = true, check_in_time = NOW()
 *   3. Fire GHL_EASTER_WEBHOOK_URL (fire-and-forget) → CTO workflow applies [ATTENDED: EASTER 2026]
 *   4. Return success/already-checked-in status
 */

import type { APIRoute } from 'astro';
import { createClient } from '@supabase/supabase-js';

const GHL_EASTER_WEBHOOK_URL =
  'https://services.leadconnectorhq.com/hooks/CyALeAwHJ8XOZYa39Hbf/webhook-trigger/8fca1bed-d6b6-4fb3-9de5-d443aa049eb9';

const EASTER_EVENT_SUPABASE_ID = 'ff0857ff-7e16-4926-9935-d74b7f1a911f';
const EASTER_EVENT_AXC_ID = 'AXCE-1006';

export const POST: APIRoute = async ({ request }) => {
  const supabase = createClient(
    import.meta.env.PUBLIC_SUPABASE_URL,
    import.meta.env.SUPABASE_SERVICE_ROLE_KEY || import.meta.env.PUBLIC_SUPABASE_ANON_KEY
  );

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

  // ── Check if already checked in ──────────────────────────────────────────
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
        check_in_time: existing.check_in_time,
      }),
      { status: 409, headers: { 'Content-Type': 'application/json' } }
    );
  }

  // ── Mark as checked in ────────────────────────────────────────────────────
  if (existing) {
    // Update existing registration record
    await supabase
      .from('event_checkins')
      .update({
        checked_in: true,
        check_in_time: new Date().toISOString(),
        ghl_tag: '[ATTENDED: EASTER 2026]',
      })
      .eq('id', existing.id);
  } else {
    // Walk-in: create a new check-in record (no prior registration)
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

  // ── Also insert into attendance_logs (immutable QR scan ledger) ───────────
  await supabase.from('attendance_logs').insert({
    contact_id,
    event_context,
    status: 'success',
    created_at: new Date().toISOString(),
  });

  // ── Fire GHL Easter webhook (fire-and-forget) ─────────────────────────────
  const webhookUrl = import.meta.env.GHL_EASTER_WEBHOOK_URL || GHL_EASTER_WEBHOOK_URL;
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

  return new Response(
    JSON.stringify({
      status: 'success',
      message: `${existing?.first_name ? `Welcome, ${existing.first_name}!` : 'Welcome!'} Check-in complete.`,
      first_name: existing?.first_name || null,
      last_name: existing?.last_name || null,
      service_time: existing?.service_time || null,
      staff_ref: existing?.staff_ref || null,
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
};
