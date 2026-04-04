/**
 * /api/easter-vip-register
 *
 * Easter VIP Registration 2026 API endpoint.
 * Mirrors the plan-your-visit flow but is Easter-specific and captures staff_ref
 * for gamification tracking (invited vs. attended leaderboard).
 *
 * Flow:
 *   1. Validate required fields
 *   2. Create or update GHL contact
 *   3. Apply [REGISTERED: EASTER 2026] tag + staff-ref-{staff_ref} tag
 *   4. Insert into event_checkins with staff_ref, event_id = AXCE-1006
 *   5. Fire GHL Easter registration webhook (CTO workflow: assign contact to staff member)
 */

import type { APIRoute } from 'astro';
import { createClient } from '@supabase/supabase-js';
import { GHL_FIELDS } from '../../lib/ghl-fields';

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

  let body: Record<string, string>;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON body' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const {
    first_name,
    last_name,
    email,
    phone,
    service_time,
    guest_count,
    is_first_time,
    has_children,
    children_ages,
    staff_ref,       // GHL Contact ID of the inviting staff member
    prayer_request,
    questions,
  } = body;

  // ── Validation ────────────────────────────────────────────────────────────
  if (!first_name || !last_name || !email) {
    return new Response(
      JSON.stringify({ error: 'first_name, last_name, and email are required.' }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }

  let ghlContactId: string | null = null;

  // ── GHL: Create or update contact ─────────────────────────────────────────
  if (ghlApiKey) {
    try {
      // Search for existing contact
      const searchRes = await fetch(
        `${GHL_BASE}/contacts/search?email=${encodeURIComponent(email)}&locationId=${ghlLocationId}`,
        {
          headers: {
            Authorization: `Bearer ${ghlApiKey}`,
            Version: '2021-07-28',
          },
        }
      );
      const searchData = await searchRes.json();
      const existing = searchData?.contacts?.[0];

      // Build tags
      const tags: string[] = [
        '[REGISTERED: EASTER 2026]',
        'easter-2026',
        'event-easter-celebration-2026',
      ];
      if (is_first_time === 'yes') tags.push('first-time-visitor');
      if (has_children === 'yes') tags.push('has-children');
      if (staff_ref) tags.push(`staff-ref-${staff_ref}`);

      // Build custom fields
      const customFields: Array<{ id: string; value: string }> = [];
      if (service_time) {
        customFields.push({ id: GHL_FIELDS.NEXT_SCHEDULED_DATE, value: service_time });
      }
      if (prayer_request) {
        customFields.push({ id: GHL_FIELDS.PRAYER_REQUEST, value: prayer_request });
      }

      if (existing) {
        ghlContactId = existing.id;
        // Update contact: add tags
        await fetch(`${GHL_BASE}/contacts/${ghlContactId}`, {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${ghlApiKey}`,
            Version: '2021-07-28',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            tags,
            customFields: customFields.length ? customFields : undefined,
          }),
        });
      } else {
        // Create new contact
        const createRes = await fetch(`${GHL_BASE}/contacts/`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${ghlApiKey}`,
            Version: '2021-07-28',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            firstName: first_name,
            lastName: last_name,
            email,
            phone: phone || undefined,
            locationId: ghlLocationId,
            tags,
            customFields: customFields.length ? customFields : undefined,
            source: 'Easter VIP Registration 2026',
          }),
        });
        const createData = await createRes.json();
        ghlContactId = createData?.contact?.id || null;
      }

      // ── Fire Easter registration webhook (CTO workflow: assign to staff) ──
      // Fire-and-forget — do not await
      const easterRegWebhookUrl = import.meta.env.GHL_EASTER_REG_WEBHOOK_URL;
      if (easterRegWebhookUrl && ghlContactId) {
        fetch(easterRegWebhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'easter_registered',
            contact_id: ghlContactId,
            staff_ref: staff_ref || null,
            service_time: service_time || null,
            event_id: EASTER_EVENT_AXC_ID,
            source: 'axon-easter-vip-form',
          }),
        }).catch((err) => console.error('[easter-vip-register] GHL reg webhook error:', err));
      }
    } catch (ghlErr) {
      console.error('[easter-vip-register] GHL error (non-fatal):', ghlErr);
    }
  }

  // ── Supabase: Insert into event_checkins ──────────────────────────────────
  const { error: dbError } = await supabase.from('event_checkins').insert({
    event_id: EASTER_EVENT_SUPABASE_ID,
    ghl_contact_id: ghlContactId || `pending-${email}`,
    first_name,
    last_name,
    email,
    phone: phone || null,
    service_time: service_time || null,
    guest_count: guest_count ? parseInt(guest_count, 10) : 1,
    staff_ref: staff_ref || null,
    ghl_tag: '[REGISTERED: EASTER 2026]',
    rsvp_status: 'registered',
    checked_in: false,
    created_at: new Date().toISOString(),
  });

  if (dbError) {
    console.error('[easter-vip-register] Supabase insert error:', dbError);
    // Non-fatal — GHL registration succeeded
  }

  return new Response(
    JSON.stringify({
      success: true,
      message: `You're registered for Easter 2026! We can't wait to see you${service_time ? ` at the ${service_time} service` : ''}.`,
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
};
