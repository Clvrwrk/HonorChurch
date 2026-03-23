/**
 * GHL Webhook Receiver — POST /api/ghl-webhook
 *
 * Receives webhook events from GHL when custom object records are
 * created or updated, then syncs the changes back to Supabase.
 *
 * GHL Webhook Setup (in GHL Settings → Integrations → Webhooks):
 *   URL:    https://axonchurch.com/api/ghl-webhook
 *   Events: CustomObject.Create, CustomObject.Update
 *
 * Supported Objects:
 *   custom_objects.events              → Supabase events table
 *   custom_objects.ministries          → Supabase ministries table
 *   custom_objects.volunteer_positions → Supabase volunteer_positions table
 *
 * Field Mapping:
 *   GHL event_supabase_id / ministry_supabase_id / volunteer_position_supabase_id
 *   → used to find the matching Supabase row and update it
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

// ─── Helper: map GHL properties to Supabase update object ────────────────────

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

// ─── Helper: extract director fields from GHL ministry properties ─────────────

function extractDirector(props: Record<string, unknown>): Record<string, string> {
  return {
    name:  String(props['custom_objects.ministries.director_name'] || ''),
    title: String(props['custom_objects.ministries.director_title'] || ''),
    image: String(props['custom_objects.ministries.director_image'] || ''),
    bio:   String(props['custom_objects.ministries.director_brief_bio'] || ''),
    email: String(props['custom_objects.ministries.director_email'] || ''),
  };
}

// ─── API Route ────────────────────────────────────────────────────────────────

export const POST: APIRoute = async ({ request }) => {
  let payload: Record<string, unknown>;

  try {
    payload = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), { status: 400 });
  }

  // Log the incoming webhook for debugging
  console.log('[GHL Webhook] Received:', JSON.stringify(payload).slice(0, 500));

  const supabase = createClient(
    import.meta.env.PUBLIC_SUPABASE_URL,
    import.meta.env.PUBLIC_SUPABASE_ANON_KEY
  );

  try {
    // GHL webhook payload structure:
    // { type: "CustomObject.Create" | "CustomObject.Update", objectKey: "custom_objects.events", record: { id, properties: {...} } }
    const eventType   = String(payload.type || '');
    const objectKey   = String(payload.objectKey || payload.object_key || '');
    const record      = (payload.record || payload.data || {}) as Record<string, unknown>;
    const ghlRecordId = String(record.id || '');
    const properties  = (record.properties || record.fields || {}) as Record<string, unknown>;

    if (!eventType.startsWith('CustomObject')) {
      return new Response(JSON.stringify({ skipped: true, reason: 'Not a CustomObject event' }), { status: 200 });
    }

    // ── EVENTS ──────────────────────────────────────────────────────────────
    if (objectKey === 'custom_objects.events') {
      const supabaseId = String(properties['custom_objects.events.event_supabase_id'] || '');
      const axcId      = String(properties['custom_objects.events.event_id'] || '');

      const updates = mapProperties(properties, EVENT_FIELD_MAP);
      updates.ghl_record_id = ghlRecordId;

      let result;
      if (supabaseId) {
        result = await supabase.from('events').update(updates).eq('id', supabaseId);
      } else if (axcId) {
        result = await supabase.from('events').update(updates).eq('axc_event_id', axcId);
      } else {
        // New record from GHL — insert into Supabase
        const newRecord = {
          ...updates,
          ghl_record_id: ghlRecordId,
          is_active: true,
          church_id: 'axon-church',
        };
        result = await supabase.from('events').insert(newRecord);
      }

      if (result.error) {
        console.error('[GHL Webhook] Event sync error:', result.error.message);
        return new Response(JSON.stringify({ error: result.error.message }), { status: 500 });
      }

      console.log(`[GHL Webhook] Event synced: ${axcId || supabaseId} (${eventType})`);
      return new Response(JSON.stringify({ success: true, object: 'event', action: eventType }), { status: 200 });
    }

    // ── MINISTRIES ──────────────────────────────────────────────────────────
    if (objectKey === 'custom_objects.ministries') {
      const supabaseId = String(properties['custom_objects.ministries.ministry_supabase_id'] || '');
      const axcId      = String(properties['custom_objects.ministries.ministry_id'] || '');

      const updates = mapProperties(properties, MINISTRY_FIELD_MAP);
      updates.ghl_record_id = ghlRecordId;

      // Merge director fields into JSONB
      const directorUpdate = extractDirector(properties);
      if (Object.values(directorUpdate).some(v => v)) {
        updates.director = directorUpdate;
      }

      let result;
      if (supabaseId) {
        result = await supabase.from('ministries').update(updates).eq('id', supabaseId);
      } else if (axcId) {
        result = await supabase.from('ministries').update(updates).eq('axc_ministry_id', axcId);
      } else {
        const newRecord = {
          ...updates,
          ghl_record_id: ghlRecordId,
          is_active: true,
          church_id: 'axon-church',
        };
        result = await supabase.from('ministries').insert(newRecord);
      }

      if (result.error) {
        console.error('[GHL Webhook] Ministry sync error:', result.error.message);
        return new Response(JSON.stringify({ error: result.error.message }), { status: 500 });
      }

      console.log(`[GHL Webhook] Ministry synced: ${axcId || supabaseId} (${eventType})`);
      return new Response(JSON.stringify({ success: true, object: 'ministry', action: eventType }), { status: 200 });
    }

    // ── VOLUNTEER POSITIONS ──────────────────────────────────────────────────
    if (objectKey === 'custom_objects.volunteer_positions') {
      const supabaseId = String(properties['custom_objects.volunteer_positions.volunteer_position_supabase_id'] || '');
      const axcId      = String(properties['custom_objects.volunteer_positions.volunteer_position_id'] || '');

      const updates = mapProperties(properties, VOLUNTEER_FIELD_MAP);
      updates.ghl_record_id = ghlRecordId;

      let result;
      if (supabaseId) {
        result = await supabase.from('volunteer_positions').update(updates).eq('id', supabaseId);
      } else if (axcId) {
        result = await supabase.from('volunteer_positions').update(updates).eq('axc_volunteer_id', axcId);
      } else {
        const newRecord = {
          ...updates,
          ghl_record_id: ghlRecordId,
        };
        result = await supabase.from('volunteer_positions').insert(newRecord);
      }

      if (result.error) {
        console.error('[GHL Webhook] Volunteer sync error:', result.error.message);
        return new Response(JSON.stringify({ error: result.error.message }), { status: 500 });
      }

      console.log(`[GHL Webhook] Volunteer position synced: ${axcId || supabaseId} (${eventType})`);
      return new Response(JSON.stringify({ success: true, object: 'volunteer_position', action: eventType }), { status: 200 });
    }

    // Unknown object — acknowledge but skip
    return new Response(JSON.stringify({ skipped: true, reason: `Unknown object: ${objectKey}` }), { status: 200 });

  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[GHL Webhook] Unexpected error:', msg);
    return new Response(JSON.stringify({ error: msg }), { status: 500 });
  }
};

// GET endpoint for webhook verification (some platforms send a GET to verify the URL)
export const GET: APIRoute = async () => {
  return new Response(JSON.stringify({
    status: 'GHL Webhook receiver ready',
    endpoint: 'POST /api/ghl-webhook',
    supported_events: ['CustomObject.Create', 'CustomObject.Update'],
    supported_objects: [
      'custom_objects.events',
      'custom_objects.ministries',
      'custom_objects.volunteer_positions',
    ],
  }), { status: 200 });
};
