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

async function ghlGet(path: string) {
  const r = await fetch(`${GHL_BASE}${path}`, { headers: GHL_HEADERS });
  return r.json();
}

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

// ─── Schema management ────────────────────────────────────────────────────────

const SCHEMAS = [
  {
    key: 'custom_objects.church_event',
    labels: { singular: 'Church Event', plural: 'Church Events' },
    description: 'Events hosted by Axon Church, synced from website database',
    primaryDisplayPropertyDetails: {
      key: 'custom_objects.church_event.title',
      name: 'Event Title',
      dataType: 'TEXT',
    },
  },
  {
    key: 'custom_objects.church_ministry',
    labels: { singular: 'Church Ministry', plural: 'Church Ministries' },
    description: 'Ministry programs at Axon Church, synced from website database',
    primaryDisplayPropertyDetails: {
      key: 'custom_objects.church_ministry.name',
      name: 'Ministry Name',
      dataType: 'TEXT',
    },
  },
  {
    key: 'custom_objects.volunteer_position',
    labels: { singular: 'Volunteer Position', plural: 'Volunteer Positions' },
    description: 'Open volunteer roles at Axon Church, synced from website database',
    primaryDisplayPropertyDetails: {
      key: 'custom_objects.volunteer_position.role_name',
      name: 'Role Name',
      dataType: 'TEXT',
    },
  },
];

async function ensureSchemas(): Promise<Record<string, string>> {
  const existing = await ghlGet(`/objects/?locationId=${GHL_LOC_ID}`);
  const existingMap: Record<string, string> = {};
  for (const obj of (existing.objects || [])) {
    existingMap[obj.key] = obj.id;
  }

  const schemaIds: Record<string, string> = {};
  for (const schema of SCHEMAS) {
    if (existingMap[schema.key]) {
      schemaIds[schema.key] = existingMap[schema.key];
    } else {
      const result = await ghlPost('/objects/', {
        ...schema,
        locationId: GHL_LOC_ID,
      });
      const id = result?.object?.id || result?.id;
      if (id) schemaIds[schema.key] = id;
      await new Promise(r => setTimeout(r, 500));
    }
  }
  return schemaIds;
}

// ─── Record helpers ───────────────────────────────────────────────────────────

async function searchRecord(objectKey: string, supabaseId: string): Promise<string | null> {
  try {
    const result = await ghlPost(`/objects/${objectKey}/records/search`, {
      locationId: GHL_LOC_ID,
      filters: [{ field: `${objectKey}.supabase_id`, operator: 'eq', value: supabaseId }],
    });
    const records = result?.records || [];
    return records[0]?.id || null;
  } catch {
    return null;
  }
}

async function upsertRecord(
  objectKey: string,
  supabaseId: string,
  properties: Record<string, unknown>
): Promise<{ id: string; action: 'created' | 'updated' | 'error'; error?: string }> {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(properties)) {
    if (v !== null && v !== undefined && v !== '') clean[k] = v;
  }

  // Check if record already exists
  const existingId = await searchRecord(objectKey, supabaseId);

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
    if (!id) return { id: '', action: 'error', error: JSON.stringify(result).slice(0, 200) };
    return { id, action: 'created' };
  }
}

// ─── Sync functions ───────────────────────────────────────────────────────────

async function syncEvents(supabase: ReturnType<typeof createClient>, singleId?: string) {
  let query = supabase
    .from('events')
    .select('id,title,slug,category,start_date,end_date,event_time,location,description,price,is_active,is_featured')
    .eq('is_active', true);
  if (singleId) query = query.eq('id', singleId) as typeof query;

  const { data: events } = await query;
  if (!events?.length) return { synced: 0, failed: 0, records: [] };

  const results = [];
  for (const e of events) {
    const r = await upsertRecord('custom_objects.church_event', e.id, {
      'custom_objects.church_event.title':       e.title,
      'custom_objects.church_event.slug':        e.slug,
      'custom_objects.church_event.category':    e.category,
      'custom_objects.church_event.start_date':  e.start_date,
      'custom_objects.church_event.end_date':    e.end_date,
      'custom_objects.church_event.event_time':  e.event_time,
      'custom_objects.church_event.location':    e.location,
      'custom_objects.church_event.description': (e.description || '').slice(0, 500),
      'custom_objects.church_event.price':       e.price || 'Free',
      'custom_objects.church_event.supabase_id': e.id,
    });
    results.push({ title: e.title, ...r });
    // Update ghl_event_id in Supabase if newly created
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

  const { data: ministries } = await query;
  if (!ministries?.length) return { synced: 0, failed: 0, records: [] };

  const results = [];
  for (const m of ministries) {
    const director = (m.director && typeof m.director === 'object') ? m.director as Record<string, string> : {};
    const r = await upsertRecord('custom_objects.church_ministry', m.id, {
      'custom_objects.church_ministry.name':         m.name,
      'custom_objects.church_ministry.slug':         m.slug,
      'custom_objects.church_ministry.category':     m.category,
      'custom_objects.church_ministry.tagline':      m.tagline,
      'custom_objects.church_ministry.description':  (m.description || '').slice(0, 500),
      'custom_objects.church_ministry.status':       m.status,
      'custom_objects.church_ministry.meeting_time': m.meeting_time,
      'custom_objects.church_ministry.location':     m.location,
      'custom_objects.church_ministry.audience':     m.target_audience,
      'custom_objects.church_ministry.director':     director.name || '',
      'custom_objects.church_ministry.supabase_id':  m.id,
    });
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

  const { data: positions } = await query;
  if (!positions?.length) return { synced: 0, failed: 0, records: [] };

  const results = [];
  for (const p of positions) {
    const r = await upsertRecord('custom_objects.volunteer_position', p.id, {
      'custom_objects.volunteer_position.role_name':        p.role_name,
      'custom_objects.volunteer_position.team_name':        p.team_name,
      'custom_objects.volunteer_position.team_slug':        p.team_slug,
      'custom_objects.volunteer_position.engagement_level': p.engagement_level,
      'custom_objects.volunteer_position.description':      (p.description || '').slice(0, 500),
      'custom_objects.volunteer_position.commitment':       p.commitment,
      'custom_objects.volunteer_position.ghl_tag':          p.ghl_tag,
      'custom_objects.volunteer_position.squad_eligible':   p.squad_eligible,
      'custom_objects.volunteer_position.position_id':      p.id,
    });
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
    // Ensure schemas exist first
    await ensureSchemas();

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
    endpoints: {
      'POST /api/ghl-sync?type=all': 'Full backfill',
      'POST /api/ghl-sync?type=events': 'Events only',
      'POST /api/ghl-sync?type=ministries': 'Ministries only',
      'POST /api/ghl-sync?type=volunteers': 'Volunteer positions only',
      'POST /api/ghl-sync?type=single&table=events&id=<uuid>': 'Single record',
    }
  }), { status: 200 });
};
