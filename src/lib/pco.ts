/**
 * Planning Center Online (PCO) API Client
 * Handles syncing events, groups, and people data into Supabase
 */

const PCO_BASE = 'https://api.planningcenteronline.com';
const PCO_CLIENT_ID = import.meta.env.PCO_CLIENT_ID;
const PCO_SECRET = import.meta.env.PCO_SECRET;

function pcoAuth(): string {
  const credentials = `${PCO_CLIENT_ID}:${PCO_SECRET}`;
  return `Basic ${btoa(credentials)}`;
}

export interface PCOEvent {
  id: string;
  name: string;
  description: string | null;
  starts_at: string | null;
  ends_at: string | null;
  registration_url: string | null;
  featured: boolean;
  image_url: string | null;
}

export interface PCOGroup {
  id: string;
  name: string;
  description: string | null;
  schedule: string | null;
  location: string | null;
  enrollment_status: string;
  contact_email: string | null;
}

export interface PCOPerson {
  id: string;
  first_name: string;
  last_name: string;
  name: string;
  email: string | null;
  membership: string;
  status: string;
}

/**
 * Fetch upcoming events from PCO Calendar
 */
export async function getPCOEvents(limit = 10): Promise<PCOEvent[]> {
  try {
    const res = await fetch(
      `${PCO_BASE}/calendar/v2/events?per_page=${limit}&filter=future&include=attachments`,
      { headers: { Authorization: pcoAuth() } }
    );
    if (!res.ok) return [];
    const data = await res.json();
    return (data.data || []).map((e: any) => ({
      id: e.id,
      name: e.attributes.name,
      description: e.attributes.description,
      starts_at: e.attributes.starts_at,
      ends_at: e.attributes.ends_at,
      registration_url: e.attributes.registration_url,
      featured: e.attributes.featured || false,
      image_url: e.attributes.image_url || null,
    }));
  } catch {
    return [];
  }
}

/**
 * Fetch active groups from PCO Groups
 */
export async function getPCOGroups(limit = 20): Promise<PCOGroup[]> {
  try {
    const res = await fetch(
      `${PCO_BASE}/groups/v2/groups?per_page=${limit}&filter=open`,
      { headers: { Authorization: pcoAuth() } }
    );
    if (!res.ok) return [];
    const data = await res.json();
    return (data.data || []).map((g: any) => ({
      id: g.id,
      name: g.attributes.name,
      description: g.attributes.description,
      schedule: g.attributes.schedule,
      location: g.attributes.location,
      enrollment_status: g.attributes.enrollment_status || 'open',
      contact_email: g.attributes.contact_email || null,
    }));
  } catch {
    return [];
  }
}

/**
 * Fetch total giving stats (for impact section)
 * Returns aggregate data only — no individual donor info
 */
export async function getPCOGivingStats(): Promise<{ total_ytd: number; total_funds: number }> {
  try {
    const res = await fetch(
      `${PCO_BASE}/giving/v2/funds?per_page=25`,
      { headers: { Authorization: pcoAuth() } }
    );
    if (!res.ok) return { total_ytd: 0, total_funds: 0 };
    const data = await res.json();
    return {
      total_ytd: 0, // Aggregate requires separate donations query
      total_funds: data.meta?.total_count || 0,
    };
  } catch {
    return { total_ytd: 0, total_funds: 0 };
  }
}

/**
 * Sync PCO events into Supabase events table
 * Called by /api/sync-pco endpoint
 */
export async function syncPCOEventsToSupabase(supabase: any, churchId: string): Promise<{ synced: number; errors: number }> {
  const events = await getPCOEvents(50);
  let synced = 0;
  let errors = 0;

  for (const event of events) {
    const { error } = await supabase
      .from('events')
      .upsert({
        church_id: churchId,
        title: event.name,
        description: event.description || '',
        event_date: event.starts_at ? new Date(event.starts_at).toISOString().split('T')[0] : null,
        event_time: event.starts_at ? new Date(event.starts_at).toTimeString().slice(0, 5) : null,
        registration_url: event.registration_url,
        image_url: event.image_url,
        is_featured: event.featured,
        source: 'planning_center',
        external_id: `pco_${event.id}`,
      }, { onConflict: 'external_id' });

    if (error) errors++;
    else synced++;
  }

  return { synced, errors };
}
