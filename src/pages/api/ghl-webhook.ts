/**
 * GHL Webhook Receiver — POST /api/ghl-webhook
 *
 * Handles two types of incoming calls:
 *
 * 1. GHL Workflow "Custom Webhook" action (hourly or event-triggered)
 *    Payload: { id, name, email, phone, ...contact fields, event_id?, action? }
 *    Used for: contact-level event registration, attendee tracking, sync triggers
 *
 * 2. GHL Custom Object sync (CustomObject.Create / CustomObject.Update)
 *    Payload: { type, objectKey, record: { id, properties: {...} } }
 *    Used for: syncing event/ministry/volunteer data back to Supabase
 *
 * GHL Workflow Setup:
 *   Action: Custom Webhook
 *   URL: https://axonchurch.com/api/ghl-webhook
 *   Method: POST
 *   Content-Type: application/json
 *   Raw Body (Custom Values):
 *   {
 *     "action": "{{workflow.action}}",
 *     "id": "{{contact.id}}",
 *     "name": "{{contact.name}}",
 *     "email": "{{contact.email}}",
 *     "phone": "{{contact.phone}}",
 *     "event_id": "{{custom_objects.events.event_id}}",
 *     "event_name": "{{custom_objects.events.event_name}}",
 *     "event_supabase_id": "{{custom_objects.events.event_supabase_id}}",
 *     "tags": "{{contact.tags}}"
 *   }
 *
 * Supported Actions:
 *   - "register"        : RSVP / register contact for an event
 *   - "checkin"         : Mark contact as checked in
 *   - "sync_event"      : Sync a GHL event record to Supabase
 *   - "sync_ministry"   : Sync a GHL ministry record to Supabase
 *   - "sync_volunteer"  : Sync a GHL volunteer position to Supabase
 *   - "sync_all"        : Trigger full Supabase → GHL sync
 *   - (none/omitted)    : Auto-detect from payload shape
 */

import type { APIRoute } from 'astro';
import { createClient } from '@supabase/supabase-js';

// ─── Field maps: GHL property key → Supabase column ──────────────────────────

const EVENT_FIELD_MAP: Record<string, string> = {
  'custom_objects.events.event_id':               'axc_event_id',
  'custom_objects.events.event_name':             'title',
  'custom_objects.events.event_category':         'category',
  'custom_objects.events.event_start_datetime':   'start_date',
  'custom_objects.events.event_stop_datetime':    'end_date',
  'custom_objects.events.event_location':         'location',
  'custom_objects.events.event_location_address': 'location_address',
  'custom_objects.events.event_google_maps_url':  'google_maps_url',
  'custom_objects.events.event_add_to_calendar_url': 'add_to_calendar_url',
  'custom_objects.events.event_time':             'event_time',
  'custom_objects.events.event_phase':            'phase',
  'custom_objects.events.event_slug':             'slug',
  'custom_objects.events.registration_form_url':  'registration_url',
  'custom_objects.events.event_financial_goal':   'fundraising_goal',
  'custom_objects.events.monies_currently_raised': 'current_funds',
  'custom_objects.events.event_cost_to_attendees': 'price',
  'custom_objects.events.event_share_url':        'share_url',
  'custom_objects.events.event_featured_image_url': 'image_url',
  'custom_objects.events.max_registrations_allowed': 'max_registrations',
  'custom_objects.events.volunteers_needed':      'volunteers_needed',
  'custom_objects.events.event_leader_full_name': 'leader_name',
  'custom_objects.events.event_supabase_id':       'id',
  'custom_objects.events.volunteer_status':        'volunteer_status',
  'custom_objects.events.donantion_link':          'donation_link',
  'custom_objects.events.donation_tiers':          'donation_tiers',
  'custom_objects.events.allocation_segment':      'allocation_segment',
  'custom_objects.events.current_registrations':   'total_registrations',
};

const MINISTRY_FIELD_MAP: Record<string, string> = {
  'custom_objects.ministries.ministry_id':          'axc_ministry_id',
  'custom_objects.ministries.ministry_name':        'name',
  'custom_objects.ministries.ministry_category':    'category',
  'custom_objects.ministries.ministry_tagline':     'tagline',
  'custom_objects.ministries.ministry_description': 'description',
  'custom_objects.ministries.ministry_meeting_time': 'meeting_time',
  'custom_objects.ministries.ministry_status':      'status',
  'custom_objects.ministries.ministry_location':    'location',
  'custom_objects.ministries.ministry_target_audience': 'target_audience',
  'custom_objects.ministries.ministry_active':      'is_active',
  'custom_objects.ministries.ministry_slug':        'slug',
  'custom_objects.ministries.ghl_pipeline_stage':  'ghl_pipeline_stage',
};

const VOLUNTEER_FIELD_MAP: Record<string, string> = {
  'custom_objects.volunteer_positions.volunteer_position_id': 'axc_volunteer_id',
  'custom_objects.volunteer_positions.role_name':             'role_name',
  'custom_objects.volunteer_positions.team_name':             'team_name',
  'custom_objects.volunteer_positions.team_slug':             'team_slug',
  'custom_objects.volunteer_positions.engagement_level':      'engagement_level',
  'custom_objects.volunteer_positions.volunteer_description': 'description',
  'custom_objects.volunteer_positions.volunteer_commitment':  'commitment',
  'custom_objects.volunteer_positions.squad_eligible':        'squad_eligible',
  'custom_objects.volunteer_positions.ghl_tag':               'ghl_tag',
  'custom_objects.volunteer_positions.target_headcount':      'target_headcount',
  'custom_objects.volunteer_positions.current_confirmed':     'current_confirmed',
  'custom_objects.volunteer_positions.gap_status':            'gap_status',
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function mapProperties(
  ghlProperties: Record<string, unknown>,
  fieldMap: Record<string, string>
): Record<string, unknown> {
  const update: Record<string, unknown> = {};
  for (const [ghlKey, supabaseCol] of Object.entries(fieldMap)) {
    if (ghlKey in ghlProperties) {
      update[supabaseCol] = ghlProperties[ghlKey];
    }
  }
  return update;
}

function extractDirector(props: Record<string, unknown>): Record<string, string> {
  return {
    name:  String(props['custom_objects.ministries.director_name'] || ''),
    title: String(props['custom_objects.ministries.director_title'] || ''),
    image: String(props['custom_objects.ministries.director_image'] || ''),
    bio:   String(props['custom_objects.ministries.director_brief_bio'] || ''),
    email: String(props['custom_objects.ministries.director_email'] || ''),
  };
}

/**
 * Strip unresolved GHL template placeholders like {{custom_objects.events.event_id}}.
 * When GHL runs a test without a selected contact/object, it sends the raw
 * template string as the value. Passing those into Supabase causes type errors
 * (e.g. "invalid input syntax for type uuid"). This function replaces any
 * value that is ONLY a {{...}} placeholder with null so it is safely ignored.
 */
function sanitizePayload(payload: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(payload)) {
    if (typeof v === 'string' && /^\{\{.*\}\}$/.test(v.trim())) {
      clean[k] = null; // unresolved placeholder → treat as empty
    } else {
      clean[k] = v;
    }
  }
  return clean;
}

/** Generate a URL-safe slug from a string */
function slugify(str: string): string {
  return str.toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .trim();
}

/** Generate an event tag from the event name (e.g. "Easter Celebration 2026" → "event-easter-celebration-2026") */
function generateEventTag(eventName: string): string {
  return `event-${slugify(eventName)}`;
}

// ─── Handler: Event Registration (RSVP) ──────────────────────────────────────

async function handleEventRegistration(
  payload: Record<string, unknown>,
  supabase: ReturnType<typeof createClient>
): Promise<Response> {
  const contactId    = String(payload.id || payload.contact_id || '');
  const firstName    = String(payload.first_name || (String(payload.name || '')).split(' ')[0] || '');
  const lastName     = String(payload.last_name || (String(payload.name || '')).split(' ').slice(1).join(' ') || '');
  const email        = String(payload.email || '');
  const phone        = String(payload.phone || '');
  const eventAxcId   = String(payload.event_id || '');
  const eventSupaId  = String(payload.event_supabase_id || '');
  const guestCount   = parseInt(String(payload.guest_count || '1'), 10) || 1;

  if (!email && !phone) {
    return new Response(JSON.stringify({ error: 'No email or phone provided for registration' }), { status: 400 });
  }

  // Find the event in Supabase
  let eventQuery = supabase.from('events').select('id, title, event_tag, total_registrations, slug, axc_event_id');
  if (eventSupaId) {
    eventQuery = eventQuery.eq('id', eventSupaId);
  } else if (eventAxcId) {
    eventQuery = eventQuery.eq('axc_event_id', eventAxcId);
  } else {
    return new Response(JSON.stringify({ error: 'No event_id or event_supabase_id provided' }), { status: 400 });
  }

  const { data: events, error: eventError } = await eventQuery.limit(1);
  if (eventError || !events || events.length === 0) {
    return new Response(JSON.stringify({ error: `Event not found: ${eventAxcId || eventSupaId}` }), { status: 404 });
  }

  const event = events[0] as Record<string, unknown>;
  const eventId = String(event.id);
  const eventTitle = String(event.title || '');
  const eventTag = String(event.event_tag || generateEventTag(eventTitle));
  const currentRegistrations = parseInt(String(event.total_registrations || '0'), 10);

  // Upsert the registration into event_checkins (match by email + event_id)
  const checkinData = {
    church_id: '4e64839b-385b-4789-b2a2-25df9ac8d7cd', // Axon Church UUID
    event_id: eventId,
    ghl_contact_id: contactId,
    first_name: firstName,
    last_name: lastName,
    email: email,
    phone: phone,
    rsvp_status: 'registered',
    guest_count: guestCount,
    ghl_tag: eventTag,
    checked_in: false,
    created_at: new Date().toISOString(),
  };

  // Check if already registered
  const { data: existing } = await supabase
    .from('event_checkins')
    .select('id')
    .eq('event_id', eventId)
    .eq('email', email)
    .limit(1);

  let checkinResult;
  if (existing && existing.length > 0) {
    // Update existing registration
    checkinResult = await supabase
      .from('event_checkins')
      .update({ guest_count: guestCount, rsvp_status: 'registered', ghl_tag: eventTag })
      .eq('event_id', eventId)
      .eq('email', email);
  } else {
    // New registration
    checkinResult = await supabase.from('event_checkins').insert(checkinData);

    // Increment total_registrations on the event
    await supabase
      .from('events')
      .update({
        total_registrations: currentRegistrations + guestCount,
        event_tag: eventTag,
      })
      .eq('id', eventId);
  }

  if (checkinResult.error) {
    console.error('[GHL Webhook] Registration error:', checkinResult.error.message);
    return new Response(JSON.stringify({ error: checkinResult.error.message }), { status: 500 });
  }

  console.log(`[GHL Webhook] Registered ${email} for event ${eventAxcId || eventId} (tag: ${eventTag})`);

  return new Response(JSON.stringify({
    success: true,
    action: 'register',
    event_id: eventAxcId || eventId,
    event_title: eventTitle,
    event_tag: eventTag,
    contact_id: contactId,
    email: email,
    guest_count: guestCount,
    total_registrations: currentRegistrations + (existing?.length ? 0 : guestCount),
  }), { status: 200 });
}

// ─── Handler: Check-in ────────────────────────────────────────────────────────

async function handleCheckin(
  payload: Record<string, unknown>,
  supabase: ReturnType<typeof createClient>
): Promise<Response> {
  const email      = String(payload.email || '');
  const eventAxcId = String(payload.event_id || '');
  const eventSupaId = String(payload.event_supabase_id || '');

  if (!email) {
    return new Response(JSON.stringify({ error: 'No email provided for check-in' }), { status: 400 });
  }

  // Find the event
  let eventQuery = supabase.from('events').select('id, title, total_attendees');
  if (eventSupaId) {
    eventQuery = eventQuery.eq('id', eventSupaId);
  } else if (eventAxcId) {
    eventQuery = eventQuery.eq('axc_event_id', eventAxcId);
  } else {
    return new Response(JSON.stringify({ error: 'No event_id provided for check-in' }), { status: 400 });
  }

  const { data: events } = await eventQuery.limit(1);
  if (!events || events.length === 0) {
    return new Response(JSON.stringify({ error: 'Event not found' }), { status: 404 });
  }

  const event = events[0] as Record<string, unknown>;
  const eventId = String(event.id);
  const currentAttendees = parseInt(String(event.total_attendees || '0'), 10);

  // Mark as checked in
  const { data: checkin } = await supabase
    .from('event_checkins')
    .update({ checked_in: true, check_in_time: new Date().toISOString(), rsvp_status: 'attended' })
    .eq('event_id', eventId)
    .eq('email', email)
    .select('guest_count')
    .limit(1);

  const guestCount = checkin && checkin.length > 0 ? parseInt(String((checkin[0] as Record<string, unknown>).guest_count || '1'), 10) : 1;

  // Increment total_attendees
  await supabase
    .from('events')
    .update({ total_attendees: currentAttendees + guestCount })
    .eq('id', eventId);

  console.log(`[GHL Webhook] Checked in ${email} for event ${eventAxcId || eventId}`);

  return new Response(JSON.stringify({
    success: true,
    action: 'checkin',
    event_id: eventAxcId || eventId,
    email: email,
    total_attendees: currentAttendees + guestCount,
  }), { status: 200 });
}

// ─── Handler: Custom Object Sync ─────────────────────────────────────────────

async function handleObjectSync(
  payload: Record<string, unknown>,
  supabase: ReturnType<typeof createClient>
): Promise<Response> {
  const objectKey   = String(payload.objectKey || payload.object_key || '');
  const record      = (payload.record || payload.data || {}) as Record<string, unknown>;
  const ghlRecordId = String(record.id || '');
  const properties  = (record.properties || record.fields || {}) as Record<string, unknown>;

  // ── EVENTS ────────────────────────────────────────────────────────────────
  if (objectKey === 'custom_objects.events') {
    const supabaseId = String(properties['custom_objects.events.event_supabase_id'] || '');
    const axcId      = String(properties['custom_objects.events.event_id'] || '');

    // If both IDs are empty (e.g. GHL test with no member selected), skip DB write
    if (!supabaseId && !axcId) {
      console.log('[GHL Webhook] sync_event: no event_id or event_supabase_id — skipping (likely a GHL test with no member selected)');
      return new Response(JSON.stringify({ success: true, skipped: true, reason: 'No event ID provided — GHL test payload with unresolved placeholders' }), { status: 200 });
    }

    const updates = mapProperties(properties, EVENT_FIELD_MAP);
    // Remove null/empty values so we don't overwrite real data with blanks
    for (const key of Object.keys(updates)) {
      if (updates[key] === null || updates[key] === '') delete updates[key];
    }
    if (ghlRecordId) updates.ghl_record_id = ghlRecordId;

    // Auto-generate event_tag if event name is present
    if (updates.title) {
      updates.event_tag = generateEventTag(String(updates.title));
    }

    let result;
    if (supabaseId) {
      result = await supabase.from('events').update(updates).eq('id', supabaseId);
    } else {
      result = await supabase.from('events').update(updates).eq('axc_event_id', axcId);
    }

    if (result.error) {
      return new Response(JSON.stringify({ error: result.error.message }), { status: 500 });
    }
    return new Response(JSON.stringify({ success: true, object: 'event', axc_id: axcId }), { status: 200 });
  }

  // ── MINISTRIES ────────────────────────────────────────────────────────────
  if (objectKey === 'custom_objects.ministries') {
    const supabaseId = String(properties['custom_objects.ministries.ministry_supabase_id'] || '');
    const axcId      = String(properties['custom_objects.ministries.ministry_id'] || '');

    if (!supabaseId && !axcId) {
      return new Response(JSON.stringify({ success: true, skipped: true, reason: 'No ministry ID — GHL test payload' }), { status: 200 });
    }

    const updates = mapProperties(properties, MINISTRY_FIELD_MAP);
    for (const key of Object.keys(updates)) {
      if (updates[key] === null || updates[key] === '') delete updates[key];
    }
    if (ghlRecordId) updates.ghl_record_id = ghlRecordId;

    const directorUpdate = extractDirector(properties);
    if (Object.values(directorUpdate).some(v => v)) {
      updates.director = directorUpdate;
    }

    let result;
    if (supabaseId) {
      result = await supabase.from('ministries').update(updates).eq('id', supabaseId);
    } else {
      result = await supabase.from('ministries').update(updates).eq('axc_ministry_id', axcId);
    }

    if (result.error) {
      return new Response(JSON.stringify({ error: result.error.message }), { status: 500 });
    }
    return new Response(JSON.stringify({ success: true, object: 'ministry', axc_id: axcId }), { status: 200 });
  }

  // ── VOLUNTEER POSITIONS ───────────────────────────────────────────────────
  if (objectKey === 'custom_objects.volunteer_positions') {
    const supabaseId = String(properties['custom_objects.volunteer_positions.volunteer_position_supabase_id'] || '');
    const axcId      = String(properties['custom_objects.volunteer_positions.volunteer_position_id'] || '');

    if (!supabaseId && !axcId) {
      return new Response(JSON.stringify({ success: true, skipped: true, reason: 'No volunteer ID — GHL test payload' }), { status: 200 });
    }

    const updates = mapProperties(properties, VOLUNTEER_FIELD_MAP);
    for (const key of Object.keys(updates)) {
      if (updates[key] === null || updates[key] === '') delete updates[key];
    }
    if (ghlRecordId) updates.ghl_record_id = ghlRecordId;

    let result;
    if (supabaseId) {
      result = await supabase.from('volunteer_positions').update(updates).eq('id', supabaseId);
    } else {
      result = await supabase.from('volunteer_positions').update(updates).eq('axc_volunteer_id', axcId);
    }

    if (result.error) {
      return new Response(JSON.stringify({ error: result.error.message }), { status: 500 });
    }
    return new Response(JSON.stringify({ success: true, object: 'volunteer_position', axc_id: axcId }), { status: 200 });
  }

  return new Response(JSON.stringify({ skipped: true, reason: `Unknown object: ${objectKey}` }), { status: 200 });
}

// ─── Main API Route ───────────────────────────────────────────────────────────

export const POST: APIRoute = async ({ request }) => {
  let payload: Record<string, unknown>;

  try {
    payload = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON body' }), { status: 400 });
  }

  console.log('[GHL Webhook] Received:', JSON.stringify(payload).slice(0, 600));

  const supabase = createClient(
    import.meta.env.PUBLIC_SUPABASE_URL,
    import.meta.env.PUBLIC_SUPABASE_ANON_KEY
  );

  try {
    // ── Determine the action ──────────────────────────────────────────────────
    const action    = String(payload.action || '').toLowerCase();
    const eventType = String(payload.type || '');

    // 1. Explicit action from GHL workflow
    if (action === 'register') {
      return await handleEventRegistration(payload, supabase);
    }

    if (action === 'checkin') {
      return await handleCheckin(payload, supabase);
    }

    // ── sync_event: GHL Workflow fires with all event fields in flat payload ──
    if (action === 'sync_event') {
      const clean = sanitizePayload(payload);
      const properties: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(clean)) {
        if (k !== 'action') properties[k] = v;
      }
      return await handleObjectSync(
        { objectKey: 'custom_objects.events', record: { id: String(clean['event_id'] || ''), properties } },
        supabase
      );
    }

    if (action === 'sync_ministry') {
      const clean = sanitizePayload(payload);
      const properties: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(clean)) {
        if (k !== 'action') properties[k] = v;
      }
      return await handleObjectSync(
        { objectKey: 'custom_objects.ministries', record: { id: String(clean['ministry_id'] || ''), properties } },
        supabase
      );
    }

    if (action === 'sync_volunteer') {
      const clean = sanitizePayload(payload);
      const properties: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(clean)) {
        if (k !== 'action') properties[k] = v;
      }
      return await handleObjectSync(
        { objectKey: 'custom_objects.volunteer_positions', record: { id: String(clean['volunteer_position_id'] || ''), properties } },
        supabase
      );
    }

    if (action === 'sync_all') {
      // Trigger the ghl-sync endpoint internally
      const syncUrl = new URL('/api/ghl-sync?type=all', import.meta.env.PUBLIC_SITE_URL || 'https://axonchurch.com');
      const syncResp = await fetch(syncUrl.toString(), {
        method: 'POST',
        headers: { 'X-Sync-Secret': import.meta.env.SYNC_SECRET || 'axon-sync-2026' },
      });
      const syncData = await syncResp.json() as Record<string, unknown>;
      return new Response(JSON.stringify({ success: true, action: 'sync_all', result: syncData }), { status: 200 });
    }

    // 2. GHL Custom Object webhook (CustomObject.Create / CustomObject.Update)
    if (eventType.startsWith('CustomObject') || payload.objectKey || payload.object_key) {
      return await handleObjectSync(payload, supabase);
    }

    // 3. Contact-level payload from GHL workflow (no explicit action)
    //    If it has an event_id, treat as registration
    if (payload.event_id || payload.event_supabase_id) {
      return await handleEventRegistration(payload, supabase);
    }

    // 4. Unknown payload — log and acknowledge
    console.log('[GHL Webhook] Unrecognized payload shape, acknowledging');
    return new Response(JSON.stringify({
      received: true,
      message: 'Payload received but no matching action found. Add "action" field to your GHL workflow webhook body.',
      supported_actions: ['register', 'checkin', 'sync_all'],
      payload_keys: Object.keys(payload),
    }), { status: 200 });

  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[GHL Webhook] Unexpected error:', msg);
    return new Response(JSON.stringify({ error: msg }), { status: 500 });
  }
};

// GET — health check and documentation
export const GET: APIRoute = async () => {
  return new Response(JSON.stringify({
    status: 'GHL Webhook receiver ready',
    version: '2.0',
    endpoint: 'POST /api/ghl-webhook',
    supported_actions: {
      register: 'RSVP a contact for an event (requires: email/phone, event_id)',
      checkin: 'Mark a contact as checked in (requires: email, event_id)',
      sync_all: 'Trigger full Supabase → GHL sync',
    },
    supported_objects: [
      'custom_objects.events',
      'custom_objects.ministries',
      'custom_objects.volunteer_positions',
    ],
    ghl_workflow_body_template: {
      action: 'register',
      id: '{{contact.id}}',
      name: '{{contact.name}}',
      email: '{{contact.email}}',
      phone: '{{contact.phone}}',
      event_id: '{{custom_objects.events.event_id}}',
      event_supabase_id: '{{custom_objects.events.event_supabase_id}}',
      guest_count: '1',
    },
  }), { status: 200 });
};
