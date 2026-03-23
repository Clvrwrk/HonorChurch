/**
 * GHL Sync API — POST /api/ghl-sync
 *
 * Syncs Supabase data (events, ministries, volunteer_positions) to GHL
 * as Custom Object records. Runs from the Coolify server which is trusted
 * by GHL's Cloudflare protection.
 *
 * Trigger methods:
 *   1. POST /api/ghl-sync?type=all            — full backfill
 *   2. POST /api/ghl-sync?type=events         — events only
 *   3. POST /api/ghl-sync?type=ministries     — ministries only
 *   4. POST /api/ghl-sync?type=volunteers     — volunteer positions only
 *   5. POST /api/ghl-sync?type=single&table=events&id=<uuid>  — single record
 *
 * Security: requires X-Sync-Secret header matching SYNC_SECRET env var
 *
 * GHL Custom Object Keys (pre-existing in GHL):
 *   - custom_objects.events            (primary: event_id)
 *   - custom_objects.ministries        (primary: ministry_id)
 *   - custom_objects.volunteer_positions (primary: volunteer_position_id)
 *
 * NOTE: Properties must be added to these schemas via GHL UI before sync works.
 * See /home/ubuntu/ghl-setup-guide.md for step-by-step instructions.
 */

import type { APIRoute } from 'astro';
import { createClient } from '@supabase/supabase-js';

const GHL_API_KEY  = import.meta.env.GHL_API_KEY;
const GHL_LOC_ID   = import.meta.env.GHL_LOCATION_ID || 'CyALeAwHJ8XOZYa39Hbf';
const GHL_BASE     = 'https://services.leadconnectorhq.com';
const SYNC_SECRET  = import.meta.env.SYNC_SECRET || 'axon-sync-2026';

const GHL_HEADERS  = {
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

// ─── Record helpers ───────────────────────────────────────────────────────────

async function searchRecord(objectKey: string, fieldKey: string, value: string): Promise<string | null> {
  try {
    const result = await ghlPost(`/objects/${objectKey}/records/search`, {
      locationId: GHL_LOC_ID,
      filters: [{ field: fieldKey, operator: 'eq', value }],
    });
    const records = result?.records || [];
    return records[0]?.id || null;
  } catch {
    return null;
  }
}

async function upsertRecord(
  objectKey: string,
  primaryFieldKey: string,
  primaryValue: string,
  properties: Record<string, unknown>
): Promise<{ id: string; action: 'created' | 'updated' | 'error'; error?: string }> {
  // Remove null/undefined/empty values
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(properties)) {
    if (v !== null && v !== undefined && v !== '') clean[k] = v;
  }

  // Check if record already exists by primary field
  const existingId = await searchRecord(objectKey, primaryFieldKey, primaryValue);

  if (existingId) {
    const result = await ghlPut(`/objects/${objectKey}/records/${existingId}`, {
      properties: clean,
    });
    const id = result?.record?.id || existingId;
    return { id, action: 'updated' };
  } else {
    const result = await ghlPost(`/objects/${objectKey}/records`, {
      locationId: GHL_LOC_ID,
      properties: clean,
    });
    const id = result?.record?.id || result?.id;
    if (!id) return { id: '', action: 'error', error: JSON.stringify(result).slice(0, 300) };
    return { id, action: 'created' };
  }
}

// ─── Sync functions ───────────────────────────────────────────────────────────

async function syncEvents(supabase: ReturnType<typeof createClient>, singleId?: string) {
  let query = supabase
    .from('events')
    .select('id,title,slug,category,start_date,end_date,event_time,location,description,price,is_active,is_featured,phase')
    .eq('is_active', true);
  if (singleId) query = query.eq('id', singleId) as typeof query;

  const { data: events, error } = await query;
  if (error) return { synced: 0, failed: 0, error: error.message, records: [] };
  if (!events?.length) return { synced: 0, failed: 0, records: [] };

  const results = [];
  for (const e of events) {
    // Use Supabase UUID as the GHL event_id primary field
    const r = await upsertRecord(
      'custom_objects.events',
      'custom_objects.events.event_id',
      e.id,
      {
        'custom_objects.events.event_id':    e.id,
        'custom_objects.events.title':       e.title,
        'custom_objects.events.slug':        e.slug,
        'custom_objects.events.category':    e.category,
        'custom_objects.events.start_date':  e.start_date,
        'custom_objects.events.end_date':    e.end_date,
        'custom_objects.events.event_time':  e.event_time,
        'custom_objects.events.location':    e.location,
        'custom_objects.events.description': (e.description || '').slice(0, 500),
        'custom_objects.events.price':       e.price || 'Free',
        'custom_objects.events.phase':       e.phase,
        'custom_objects.events.supabase_id': e.id,
      }
    );
    results.push({ title: e.title, ...r });

    // Write GHL record ID back to Supabase
    if (r.action === 'created' && r.id) {
      await supabase.from('events').update({ ghl_event_id: r.id }).eq('id', e.id);
    }
    await new Promise(res => setTimeout(res, 300));
  }

  return {
    synced: results.filter(r => r.action !== 'error').length,
    failed: results.filter(r => r.action === 'error').length,
    records: results,
  };
}

async function syncMinistries(supabase: ReturnType<typeof createClient>, singleId?: string) {
  let query = supabase
    .from('ministries')
    .select('id,name,slug,category,tagline,description,status,meeting_time,location,target_audience,director,is_active')
    .eq('is_active', true);
  if (singleId) query = query.eq('id', singleId) as typeof query;

  const { data: ministries, error } = await query;
  if (error) return { synced: 0, failed: 0, error: error.message, records: [] };
  if (!ministries?.length) return { synced: 0, failed: 0, records: [] };

  const results = [];
  for (const m of ministries) {
    const director = (m.director && typeof m.director === 'object') ? m.director as Record<string, string> : {};
    const r = await upsertRecord(
      'custom_objects.ministries',
      'custom_objects.ministries.ministry_id',
      m.id,
      {
        'custom_objects.ministries.ministry_id':   m.id,
        'custom_objects.ministries.name':          m.name,
        'custom_objects.ministries.slug':          m.slug,
        'custom_objects.ministries.category':      m.category,
        'custom_objects.ministries.tagline':       m.tagline,
        'custom_objects.ministries.description':   (m.description || '').slice(0, 500),
        'custom_objects.ministries.status':        m.status,
        'custom_objects.ministries.meeting_time':  m.meeting_time,
        'custom_objects.ministries.location':      m.location,
        'custom_objects.ministries.target_audience': m.target_audience,
        'custom_objects.ministries.director_name': director.name || '',
        'custom_objects.ministries.supabase_id':   m.id,
      }
    );
    results.push({ name: m.name, ...r });
    await new Promise(res => setTimeout(res, 300));
  }

  return {
    synced: results.filter(r => r.action !== 'error').length,
    failed: results.filter(r => r.action === 'error').length,
    records: results,
  };
}

async function syncVolunteerPositions(supabase: ReturnType<typeof createClient>, singleId?: string) {
  let query = supabase
    .from('volunteer_positions')
    .select('id,team_slug,team_name,role_name,engagement_level,description,commitment,squad_eligible,ghl_tag');
  if (singleId) query = query.eq('id', singleId) as typeof query;

  const { data: positions, error } = await query;
  if (error) return { synced: 0, failed: 0, error: error.message, records: [] };
  if (!positions?.length) return { synced: 0, failed: 0, records: [] };

  const results = [];
  for (const p of positions) {
    const r = await upsertRecord(
      'custom_objects.volunteer_positions',
      'custom_objects.volunteer_positions.volunteer_position_id',
      p.id,
      {
        'custom_objects.volunteer_positions.volunteer_position_id': p.id,
        'custom_objects.volunteer_positions.role_name':             p.role_name,
        'custom_objects.volunteer_positions.team_name':             p.team_name,
        'custom_objects.volunteer_positions.team_slug':             p.team_slug,
        'custom_objects.volunteer_positions.engagement_level':      p.engagement_level,
        'custom_objects.volunteer_positions.description':           (p.description || '').slice(0, 500),
        'custom_objects.volunteer_positions.commitment':            p.commitment,
        'custom_objects.volunteer_positions.ghl_tag':               p.ghl_tag,
        'custom_objects.volunteer_positions.squad_eligible':        p.squad_eligible,
      }
    );
    results.push({ role: p.role_name, team: p.team_name, ...r });
    await new Promise(res => setTimeout(res, 300));
  }

  return {
    synced: results.filter(r => r.action !== 'error').length,
    failed: results.filter(r => r.action === 'error').length,
    records: results,
  };
}

// ─── API Route ────────────────────────────────────────────────────────────────

export const POST: APIRoute = async ({ request, url }) => {
  // Security check
  const secret = request.headers.get('X-Sync-Secret') || url.searchParams.get('secret');
  if (secret !== SYNC_SECRET) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  const syncType = url.searchParams.get('type') || 'all';
  const singleId = url.searchParams.get('id') || undefined;
  const table    = url.searchParams.get('table') || undefined;

  const supabase = createClient(
    import.meta.env.PUBLIC_SUPABASE_URL,
    import.meta.env.PUBLIC_SUPABASE_ANON_KEY
  );

  try {
    let results: Record<string, unknown> = {};

    if (syncType === 'all' || syncType === 'events' || (syncType === 'single' && table === 'events')) {
      results.events = await syncEvents(supabase, syncType === 'single' ? singleId : undefined);
    }
    if (syncType === 'all' || syncType === 'ministries' || (syncType === 'single' && table === 'ministries')) {
      results.ministries = await syncMinistries(supabase, syncType === 'single' ? singleId : undefined);
    }
    if (syncType === 'all' || syncType === 'volunteers' || (syncType === 'single' && table === 'volunteer_positions')) {
      results.volunteer_positions = await syncVolunteerPositions(supabase, syncType === 'single' ? singleId : undefined);
    }

    return new Response(JSON.stringify({ success: true, syncType, results }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('GHL sync error:', msg);
    return new Response(JSON.stringify({ error: msg }), { status: 500 });
  }
};

// Also allow GET for health check
export const GET: APIRoute = async ({ url }) => {
  const secret = url.searchParams.get('secret');
  if (secret !== SYNC_SECRET) {
    return new Response(JSON.stringify({ status: 'GHL Sync API ready' }), { status: 200 });
  }
  return new Response(JSON.stringify({
    status: 'ready',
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
