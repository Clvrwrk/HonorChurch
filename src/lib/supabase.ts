import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.PUBLIC_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing Supabase environment variables');
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// ─── Type definitions matching the database schema ───────────────────────────

export interface Church {
  id: string;
  slug: string;
  name: string;
  tagline?: string;
  description?: string;
  logo_url?: string;
  logo_dark_url?: string;
  hero_image_url?: string;
  address_street?: string;
  address_city?: string;
  address_state?: string;
  address_zip?: string;
  phone?: string;
  email?: string;
  timezone: string;
  service_times: ServiceTime[];
  social_links: Record<string, string>;
  brand_colors: Record<string, string>;
  ghl_location_id?: string;
  planning_center_org_id?: string;
  is_active: boolean;
}

export interface ServiceTime {
  day: string;
  time: string;
  label: string;
}

export interface Leader {
  id: string;
  church_id: string;
  name: string;
  title: string;
  campus?: string;
  bio?: string;
  quote?: string;
  image_url?: string;
  initials?: string;
  avatar_color?: string;
  sort_order: number;
}

export interface Belief {
  id: string;
  church_id: string;
  title: string;
  description: string;
  sort_order: number;
}

export interface Event {
  id: string;
  church_id: string;
  planning_center_id?: string;
  title: string;
  description?: string;
  category?: string;
  image_url?: string;
  event_date?: string;
  event_end_date?: string;
  event_time?: string;
  location?: string;
  price?: string;
  registration_url?: string;
  is_featured: boolean;
}

export interface Sermon {
  id: string;
  church_id: string;
  title: string;
  speaker: string;
  series?: string;
  description?: string;
  thumbnail_url?: string;
  video_url?: string;
  sermon_date: string;
  duration_minutes?: number;
  is_featured: boolean;
}

export interface ConnectPathway {
  id: string;
  church_id: string;
  tab_key: string;
  tab_label: string;
  title: string;
  description: string;
  cta_text: string;
  cta_url?: string;
  image_url?: string;
  sort_order: number;
}

export interface ImpactStat {
  id: string;
  church_id: string;
  label: string;
  value: string;
  sort_order: number;
}

export interface GivingMethod {
  id: string;
  church_id: string;
  method_type: 'app' | 'online' | 'in_person';
  title: string;
  description?: string;
  cta_text?: string;
  cta_url?: string;
  sort_order: number;
}

export interface SiteSetting {
  key: string;
  value?: string;
  value_json?: Record<string, unknown>;
}

// ─── Data fetching functions ──────────────────────────────────────────────────

export async function getChurch(slug: string): Promise<Church | null> {
  const { data, error } = await supabase
    .from('churches')
    .select('*')
    .eq('slug', slug)
    .eq('is_active', true)
    .single();
  if (error) { console.error('getChurch error:', error); return null; }
  return data as Church;
}

export async function getLeadership(churchId: string): Promise<Leader[]> {
  const { data, error } = await supabase
    .from('leadership')
    .select('*')
    .eq('church_id', churchId)
    .eq('is_active', true)
    .order('sort_order');
  if (error) { console.error('getLeadership error:', error); return []; }
  return (data || []) as Leader[];
}

export async function getBeliefs(churchId: string): Promise<Belief[]> {
  const { data, error } = await supabase
    .from('beliefs')
    .select('*')
    .eq('church_id', churchId)
    .order('sort_order');
  if (error) { console.error('getBeliefs error:', error); return []; }
  return (data || []) as Belief[];
}

export async function getEvents(churchId: string, limit = 4): Promise<Event[]> {
  const { data, error } = await supabase
    .from('events')
    .select('*')
    .eq('church_id', churchId)
    .eq('is_active', true)
    .gte('event_date', new Date().toISOString().split('T')[0])
    .order('event_date')
    .limit(limit);
  if (error) { console.error('getEvents error:', error); return []; }
  return (data || []) as Event[];
}

export async function getSermons(churchId: string, limit = 3): Promise<Sermon[]> {
  const { data, error } = await supabase
    .from('sermons')
    .select('*')
    .eq('church_id', churchId)
    .eq('is_active', true)
    .order('sermon_date', { ascending: false })
    .limit(limit);
  if (error) { console.error('getSermons error:', error); return []; }
  return (data || []) as Sermon[];
}

export async function getConnectPathways(churchId: string): Promise<ConnectPathway[]> {
  const { data, error } = await supabase
    .from('connect_pathways')
    .select('*')
    .eq('church_id', churchId)
    .eq('is_active', true)
    .order('sort_order');
  if (error) { console.error('getConnectPathways error:', error); return []; }
  return (data || []) as ConnectPathway[];
}

export async function getImpactStats(churchId: string): Promise<ImpactStat[]> {
  const { data, error } = await supabase
    .from('impact_stats')
    .select('*')
    .eq('church_id', churchId)
    .order('sort_order');
  if (error) { console.error('getImpactStats error:', error); return []; }
  return (data || []) as ImpactStat[];
}

export async function getGivingMethods(churchId: string): Promise<GivingMethod[]> {
  const { data, error } = await supabase
    .from('giving_methods')
    .select('*')
    .eq('church_id', churchId)
    .eq('is_active', true)
    .order('sort_order');
  if (error) { console.error('getGivingMethods error:', error); return []; }
  return (data || []) as GivingMethod[];
}

export async function getSiteSettings(churchId: string): Promise<Record<string, string>> {
  const { data, error } = await supabase
    .from('site_settings')
    .select('key, value')
    .eq('church_id', churchId);
  if (error) { console.error('getSiteSettings error:', error); return {}; }
  const settings: Record<string, string> = {};
  for (const row of (data || [])) {
    if (row.value) settings[row.key] = row.value;
  }
  return settings;
}

// ─── Ministry ─────────────────────────────────────────────────────────────────
export interface Ministry {
  id: string;
  church_id: string;
  name: string;
  category: string;
  tagline: string | null;
  description: string | null;
  meeting_time: string | null;
  status: string | null;
  cta_text: string | null;
  cta_url: string | null;
  image_url: string | null;
  color: string | null;
  sort_order: number;
  is_active: boolean;
  ghl_pipeline_stage: string | null;
  pco_group_id: string | null;
}

export async function getMinistries(churchId: string): Promise<Ministry[]> {
  const { data, error } = await supabase
    .from('ministries')
    .select('*')
    .eq('church_id', churchId)
    .eq('is_active', true)
    .order('sort_order');
  if (error) { console.error('getMinistries error:', error); return []; }
  return (data || []) as Ministry[];
}

// ─── Households ───────────────────────────────────────────────────────────────
export interface Household {
  id: string;
  church_id: string;
  household_name: string;
  ghl_company_id: string | null;
  pco_household_id: string | null;
  address_street: string | null;
  address_city: string | null;
  address_state: string | null;
  address_zip: string | null;
  created_at: string;
}

export async function getHousehold(churchId: string, householdName: string): Promise<Household | null> {
  const { data, error } = await supabase
    .from('households')
    .select('*')
    .eq('church_id', churchId)
    .eq('household_name', householdName)
    .maybeSingle();
  if (error) { console.error('getHousehold error:', error); return null; }
  return data as Household | null;
}

// ─── Prayer Requests ──────────────────────────────────────────────────────────
export interface PrayerRequest {
  id: string;
  church_id: string;
  ghl_contact_id: string | null;
  first_name: string;
  last_name: string | null;
  email: string | null;
  request: string;
  is_private: boolean;
  status: string;
  created_at: string;
}

export async function getPrayerRequests(churchId: string, includePrivate = false): Promise<PrayerRequest[]> {
  let query = supabase
    .from('prayer_requests')
    .select('*')
    .eq('church_id', churchId)
    .order('created_at', { ascending: false });
  if (!includePrivate) query = query.eq('is_private', false);
  const { data, error } = await query;
  if (error) { console.error('getPrayerRequests error:', error); return []; }
  return (data || []) as PrayerRequest[];
}
