import type { APIRoute } from 'astro';
import { supabase } from '../../lib/supabase';

const PCO_CLIENT_ID = import.meta.env.PCO_CLIENT_ID;
const PCO_SECRET = import.meta.env.PCO_SECRET;
const PCO_BASE = 'https://api.planningcenteronline.com';

async function fetchPCO(path: string) {
  const credentials = Buffer.from(`${PCO_CLIENT_ID}:${PCO_SECRET}`).toString('base64');
  const res = await fetch(`${PCO_BASE}${path}`, {
    headers: {
      'Authorization': `Basic ${credentials}`,
      'Content-Type': 'application/json'
    }
  });
  if (!res.ok) throw new Error(`PCO API error: ${res.status}`);
  return res.json();
}

export const POST: APIRoute = async ({ request }) => {
  try {
    // Get church ID
    const { data: church } = await supabase
      .from('churches')
      .select('id')
      .eq('slug', 'axon-church')
      .single();

    if (!church?.id) {
      return new Response(JSON.stringify({ error: 'Church not found' }), { status: 404 });
    }

    // Fetch upcoming events from Planning Center Calendar
    const pcoData = await fetchPCO('/calendar/v2/events?filter=upcoming&per_page=10&include=event_instances');
    const pcoEvents = pcoData.data || [];

    let synced = 0;
    for (const event of pcoEvents) {
      const attrs = event.attributes || {};
      const eventDate = attrs.starts_at ? attrs.starts_at.split('T')[0] : null;

      const { error } = await supabase
        .from('events')
        .upsert({
          church_id: church.id,
          planning_center_id: event.id,
          title: attrs.name || 'Untitled Event',
          description: attrs.description || null,
          event_date: eventDate,
          location: attrs.location || null,
          is_active: true,
          updated_at: new Date().toISOString()
        }, {
          onConflict: 'planning_center_id'
        });

      if (!error) synced++;
    }

    return new Response(
      JSON.stringify({ success: true, synced, total: pcoEvents.length }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );

  } catch (err) {
    console.error('PCO sync error:', err);
    return new Response(
      JSON.stringify({ success: false, error: String(err) }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};

// Also support GET for manual trigger
export const GET: APIRoute = async (ctx) => POST(ctx);
