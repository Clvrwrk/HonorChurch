/**
 * GHL Sync API — POST /api/ghl-sync
 *
 * Syncs Supabase data to GHL Custom Object records.
 * Uses exact GHL field keys from the custom object schemas.
 *
 * ID Conventions:
 *   Events:              AXCE-1001, AXCE-1002, ...
 *   Ministries:          AXCM-1001, AXCM-1002, ...
 *   Volunteer Positions: AXCV-1001, AXCV-1002, ...
 *
 * GHL Custom Object Keys:
 *   custom_objects.events              (primary: event_id)
 *   custom_objects.ministries          (primary: ministry_id)
 *   custom_objects.volunteer_positions (primary: volunteer_position_id)
 *
 * Trigger:
 *   POST /api/ghl-sync?type=all|events|ministries|volunteers
 *   POST /api/ghl-sync?type=single&table=events&id=<uuid>
 *   Header: X-Sync-Secret: <SYNC_SECRET>
 */

import type { APIRoute } from 'astro';
import { createClient } from '@supabase/supabase-js';

const GHL_API_KEY = import.meta.env.GHL_API_KEY;
const GHL_LOC_ID  = import.meta.env.GHL_LOCATION_ID;
const GHL_BASE    = 'https://services.leadconnectorhq.com';
const SYNC_SECRET = import.meta.env.SYNC_SECRET;

const GHL_HEADERS = {
  'Authorization': `Bearer ${GHL_API_KEY}`,
  'Version': '2021-07-28',
  'Content-Type': 'application/json',
  'Accept': 'application/json',
};

// ─── GHL API helpers ──────────────────────────────────────────────────────────

async function ghlPost(path: string, body: Record<string, unknown>) {
  const r = await fetch(`${GHL_BASE}${path}`, {
    method: 'POST',
    headers: GHL_HEADERS,
    body: JSON.stringify(body),
  });
  return r.json();
}

async function ghlPut(path: string, body: Record<string, unknown>) {
  const r = await fetch(`${GHL_BASE}${path}`, {
    method: 'PUT',
    headers: GHL_HEADERS,
    body: JSON.stringify(body),
  });
  return r.json();
}

// Strip null/undefined/empty from properties
function cleanProps(props: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(props)) {
    if (v !== null && v !== undefined && v !== '') out[k] = v;
  }
  return out;
}

// Search for existing GHL record by a field value
async function findRecord(objectKey: string, fieldKey: string, value: string): Promise<string | null> {
  try {
    const result = await ghlPost(`/objects/${objectKey}/records/search`, {
      locationId: GHL_LOC_ID,
      filters: [{ field: fieldKey, operator: 'eq', value }],
    });
    return result?.records?.[0]?.id || null;
  } catch {
    return null;
  }
}

// Upsert a record: update if exists, create if not
async function upsertRecord(
  objectKey: string,
  primaryFieldKey: string,
  primaryValue: string,
  properties: Record<string, unknown>
): Promise<{ id: string; action: 'created' | 'updated' | 'error'; error?: string }> {
  const props = cleanProps(properties);
  const existingId = await findRecord(objectKey, primaryFieldKey, primaryValue);

  if (existingId) {
    const result = await ghlPut(`/objects/${objectKey}/records/${existingId}`, { properties: props });
    const id = result?.record?.id || existingId;
    return { id, action: 'updated' };
  } else {
    const result = await ghlPost(`/objects/${objectKey}/records`, {
      locationId: GHL_LOC_ID,
      properties: props,
    });
    const id = result?.record?.id || result?.id;
    if (!id) return { id: '', action: 'error', error: JSON.stringify(result).slice(0, 400) };
    return { id, action: 'created' };
  }
}

// ─── Events Sync ─────────────────────────────────────────────────────────────

async function syncEvents(supabase: ReturnType<typeof createClient>, singleId?: string) {
  // Get current max AXCE number to continue sequence
  const { data: maxRow } = await supabase
    .from('events')
    .select('axc_event_id')
    .not('axc_event_id', 'is', null)
    .order('axc_event_id', { ascending: false })
    .limit(1);

  let counter = 1001;
  if (maxRow?.length) {
    const lastId = maxRow[0].axc_event_id as string;
    const num = parseInt(lastId.replace('AXCE-', ''), 10);
    if (!isNaN(num)) counter = num + 1;
  }

  let query = supabase
    .from('events')
    .select(`id, title, slug, category, start_date, end_date, event_time,
             location, location_address, google_maps_url, add_to_calendar_url,
             description, price, image_url, share_url, phase, is_active,
             registration_url, leader, fundraising_goal, current_funds,
             axc_event_id, ghl_record_id`)
    .eq('is_active', true);

  if (singleId) query = query.eq('id', singleId) as typeof query;

  const { data: events, error } = await query;
  if (error) return { synced: 0, failed: 0, error: error.message, records: [] };
  if (!events?.length) return { synced: 0, failed: 0, records: [] };

  const results = [];
  for (const e of events) {
    // Assign AXCE ID if not already set
    let axcId = e.axc_event_id as string;
    if (!axcId) {
      axcId = `AXCE-${counter}`;
      counter++;
      await supabase.from('events').update({ axc_event_id: axcId }).eq('id', e.id);
    }

    const leaderObj = (e.leader && typeof e.leader === 'object') ? e.leader as Record<string, string> : {};

    const r = await upsertRecord(
      'custom_objects.events',
      'custom_objects.events.event_id',
      axcId,
      {
        // Event Logistics
        'custom_objects.events.event_id':               axcId,
        'custom_objects.events.event_name':             e.title,
        'custom_objects.events.event_category':         e.category,
        'custom_objects.events.event_start_datetime':   e.start_date,
        'custom_objects.events.event_stop_datetime':    e.end_date,
        'custom_objects.events.event_location':         e.location,
        'custom_objects.events.event_location_address': e.location_address,
        'custom_objects.events.event_google_maps_url':  e.google_maps_url,
        'custom_objects.events.event_add_to_calendar_url': e.add_to_calendar_url,
        'custom_objects.events.event_time':             e.event_time,
        'custom_objects.events.event_supabase_id':      e.id,
        'custom_objects.events.event_phase':            e.phase,
        'custom_objects.events.event_slug':             e.slug,
        // Event Support
        'custom_objects.events.event_leader_full_name': leaderObj.name || '',
        'custom_objects.events.registration_form_url':  e.registration_url,
        // Event Financials
        'custom_objects.events.event_financial_goal':   e.fundraising_goal,
        'custom_objects.events.monies_currently_raised': e.current_funds,
        // Event Marketing
        'custom_objects.events.event_cost_to_attendees': e.price || 'Free',
        'custom_objects.events.event_share_url':        e.share_url,
        'custom_objects.events.event_featured_image_url': e.image_url,
      }
    );

    results.push({ title: e.title, axcId, ...r });

    // Write GHL record ID back to Supabase
    if (r.id && r.action === 'created') {
      await supabase.from('events').update({ ghl_record_id: r.id }).eq('id', e.id);
    }
    await new Promise(res => setTimeout(res, 350));
  }

  return {
    synced: results.filter(r => r.action !== 'error').length,
    failed: results.filter(r => r.action === 'error').length,
    records: results,
  };
}

// ─── Ministries Sync ─────────────────────────────────────────────────────────

async function syncMinistries(supabase: ReturnType<typeof createClient>, singleId?: string) {
  const { data: maxRow } = await supabase
    .from('ministries')
    .select('axc_ministry_id')
    .not('axc_ministry_id', 'is', null)
    .order('axc_ministry_id', { ascending: false })
    .limit(1);

  let counter = 1001;
  if (maxRow?.length) {
    const lastId = maxRow[0].axc_ministry_id as string;
    const num = parseInt(lastId.replace('AXCM-', ''), 10);
    if (!isNaN(num)) counter = num + 1;
  }

  let query = supabase
    .from('ministries')
    .select(`id, name, slug, category, tagline, description, meeting_time,
             status, location, target_audience, is_active, ghl_pipeline_stage,
             director, axc_ministry_id, ghl_record_id`)
    .eq('is_active', true);

  if (singleId) query = query.eq('id', singleId) as typeof query;

  const { data: ministries, error } = await query;
  if (error) return { synced: 0, failed: 0, error: error.message, records: [] };
  if (!ministries?.length) return { synced: 0, failed: 0, records: [] };

  const results = [];
  for (const m of ministries) {
    let axcId = m.axc_ministry_id as string;
    if (!axcId) {
      axcId = `AXCM-${counter}`;
      counter++;
      await supabase.from('ministries').update({ axc_ministry_id: axcId }).eq('id', m.id);
    }

    const dir = (m.director && typeof m.director === 'object') ? m.director as Record<string, string> : {};

    const r = await upsertRecord(
      'custom_objects.ministries',
      'custom_objects.ministries.ministry_id',
      axcId,
      {
        // Ministry Info
        'custom_objects.ministries.ministry_id':          axcId,
        'custom_objects.ministries.ministry_name':        m.name,
        'custom_objects.ministries.ministry_category':    m.category,
        'custom_objects.ministries.ministry_tagline':     m.tagline,
        'custom_objects.ministries.ministry_description': (m.description || '').slice(0, 500),
        'custom_objects.ministries.ministry_meeting_time': m.meeting_time,
        'custom_objects.ministries.ministry_status':      m.status,
        'custom_objects.ministries.ministry_location':    m.location,
        'custom_objects.ministries.ministry_target_audience': m.target_audience,
        'custom_objects.ministries.ministry_active':      m.is_active,
        'custom_objects.ministries.ministry_slug':        m.slug,
        'custom_objects.ministries.ghl_pipeline_stage':  m.ghl_pipeline_stage,
        'custom_objects.ministries.ministry_supabase_id': m.id,
        // Director Info
        'custom_objects.ministries.director_name':        dir.name || '',
        'custom_objects.ministries.director_title':       dir.title || '',
        'custom_objects.ministries.director_image':       dir.image || '',
        'custom_objects.ministries.director_brief_bio':   dir.bio || '',
        'custom_objects.ministries.director_email':       dir.email || '',
      }
    );

    results.push({ name: m.name, axcId, ...r });

    if (r.id && r.action === 'created') {
      await supabase.from('ministries').update({ ghl_record_id: r.id }).eq('id', m.id);
    }
    await new Promise(res => setTimeout(res, 350));
  }

  return {
    synced: results.filter(r => r.action !== 'error').length,
    failed: results.filter(r => r.action === 'error').length,
    records: results,
  };
}

// ─── Volunteer Positions Sync ─────────────────────────────────────────────────

async function syncVolunteerPositions(supabase: ReturnType<typeof createClient>, singleId?: string) {
  const { data: maxRow } = await supabase
    .from('volunteer_positions')
    .select('axc_volunteer_id')
    .not('axc_volunteer_id', 'is', null)
    .order('axc_volunteer_id', { ascending: false })
    .limit(1);

  let counter = 1001;
  if (maxRow?.length) {
    const lastId = maxRow[0].axc_volunteer_id as string;
    const num = parseInt(lastId.replace('AXCV-', ''), 10);
    if (!isNaN(num)) counter = num + 1;
  }

  let query = supabase
    .from('volunteer_positions')
    .select(`id, team_slug, team_name, role_name, engagement_level,
             description, commitment, squad_eligible, ghl_tag,
             target_headcount, current_confirmed, gap_status,
             axc_volunteer_id, ghl_record_id`);

  if (singleId) query = query.eq('id', singleId) as typeof query;

  const { data: positions, error } = await query;
  if (error) return { synced: 0, failed: 0, error: error.message, records: [] };
  if (!positions?.length) return { synced: 0, failed: 0, records: [] };

  const results = [];
  for (const p of positions) {
    let axcId = p.axc_volunteer_id as string;
    if (!axcId) {
      axcId = `AXCV-${counter}`;
      counter++;
      await supabase.from('volunteer_positions').update({ axc_volunteer_id: axcId }).eq('id', p.id);
    }

    // Auto-compute gap_status if not set
    const target = (p.target_headcount as number) || 0;
    const confirmed = (p.current_confirmed as number) || 0;
    const gapStatus = p.gap_status || (target === 0 ? 'Open' : confirmed >= target ? 'Filled' : confirmed > 0 ? 'Partial' : 'Open');

    const r = await upsertRecord(
      'custom_objects.volunteer_positions',
      'custom_objects.volunteer_positions.volunteer_position_id',
      axcId,
      {
        // Volunteer Position Info
        'custom_objects.volunteer_positions.volunteer_position_id': axcId,
        'custom_objects.volunteer_positions.role_name':             p.role_name,
        'custom_objects.volunteer_positions.team_name':             p.team_name,
        'custom_objects.volunteer_positions.team_slug':             p.team_slug,
        'custom_objects.volunteer_positions.engagement_level':      p.engagement_level,
        'custom_objects.volunteer_positions.volunteer_description': p.description,
        'custom_objects.volunteer_positions.volunteer_commitment':  p.commitment,
        'custom_objects.volunteer_positions.squad_eligible':        p.squad_eligible,
        'custom_objects.volunteer_positions.ghl_tag':               p.ghl_tag,
        'custom_objects.volunteer_positions.target_headcount':      target,
        'custom_objects.volunteer_positions.current_confirmed':     confirmed,
        'custom_objects.volunteer_positions.gap_status':            gapStatus,
        'custom_objects.volunteer_positions.volunteer_position_supabase_id': p.id,
      }
    );

    results.push({ role: p.role_name, team: p.team_name, axcId, ...r });

    if (r.id && r.action === 'created') {
      await supabase.from('volunteer_positions').update({ ghl_record_id: r.id }).eq('id', p.id);
    }
    await new Promise(res => setTimeout(res, 350));
  }

  return {
    synced: results.filter(r => r.action !== 'error').length,
    failed: results.filter(r => r.action === 'error').length,
    records: results,
  };
}

// ─── API Route ────────────────────────────────────────────────────────────────

export const POST: APIRoute = async ({ request, url }) => {
  if (!SYNC_SECRET) {
    return new Response(JSON.stringify({ error: 'SYNC_SECRET not configured' }), { status: 503 });
  }
  const secret = request.headers.get('X-Sync-Secret') || url.searchParams.get('secret');
  if (!secret || secret !== SYNC_SECRET) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  if (!GHL_LOC_ID) {
    return new Response(JSON.stringify({ error: 'GHL_LOCATION_ID not configured' }), { status: 503 });
  }

  const syncType = url.searchParams.get('type') || 'all';
  const singleId = url.searchParams.get('id') || undefined;
  const table    = url.searchParams.get('table') || undefined;

  const supabase = createClient(
    import.meta.env.PUBLIC_SUPABASE_URL,
    import.meta.env.PUBLIC_SUPABASE_ANON_KEY
  );

  try {
    const results: Record<string, unknown> = {};

    if (syncType === 'all' || syncType === 'events' || (syncType === 'single' && table === 'events')) {
      results.events = await syncEvents(supabase, syncType === 'single' ? singleId : undefined);
    }
    if (syncType === 'all' || syncType === 'ministries' || (syncType === 'single' && table === 'ministries')) {
      results.ministries = await syncMinistries(supabase, syncType === 'single' ? singleId : undefined);
    }
    if (syncType === 'all' || syncType === 'volunteers' || (syncType === 'single' && table === 'volunteer_positions')) {
      results.volunteer_positions = await syncVolunteerPositions(supabase, syncType === 'single' ? singleId : undefined);
    }

    return new Response(JSON.stringify({ success: true, syncType, timestamp: new Date().toISOString(), results }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('GHL sync error:', msg);
    return new Response(JSON.stringify({ error: msg }), { status: 500 });
  }
};

export const GET: APIRoute = async ({ url }) => {
  if (!SYNC_SECRET) {
    return new Response(JSON.stringify({ error: 'SYNC_SECRET not configured' }), { status: 503 });
  }
  const secret = url.searchParams.get('secret');
  if (!secret || secret !== SYNC_SECRET) {
    return new Response(JSON.stringify({ status: 'GHL Sync API ready' }), { status: 200 });
  }
  return new Response(JSON.stringify({
    status: 'ready',
    id_conventions: {
      events: 'AXCE-1001, AXCE-1002, ...',
      ministries: 'AXCM-1001, AXCM-1002, ...',
      volunteer_positions: 'AXCV-1001, AXCV-1002, ...',
    },
    ghl_objects: {
      events: 'custom_objects.events (primary: event_id)',
      ministries: 'custom_objects.ministries (primary: ministry_id)',
      volunteer_positions: 'custom_objects.volunteer_positions (primary: volunteer_position_id)',
    },
    endpoints: {
      'POST /api/ghl-sync?type=all': 'Full backfill',
      'POST /api/ghl-sync?type=events': 'Events only',
      'POST /api/ghl-sync?type=ministries': 'Ministries only',
      'POST /api/ghl-sync?type=volunteers': 'Volunteer positions only',
      'POST /api/ghl-sync?type=single&table=events&id=<uuid>': 'Single record',
    }
  }), { status: 200 });
};
