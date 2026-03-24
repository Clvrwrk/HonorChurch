import { createBrowserClient } from '@supabase/ssr';

// ─── Browser-side Supabase client for Auth operations ────────────────────────
// This client uses cookie-based session storage (via @supabase/ssr) so that
// sessions persist across Astro SSR page navigations.

const supabaseUrl = import.meta.env.PUBLIC_SUPABASE_URL as string;
const supabaseAnonKey = import.meta.env.PUBLIC_SUPABASE_ANON_KEY as string;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing PUBLIC_SUPABASE_URL or PUBLIC_SUPABASE_ANON_KEY');
}

/**
 * Returns a browser-side Supabase client with cookie-based session persistence.
 * Call this inside client React components or browser-only scripts.
 */
export function createAuthClient() {
  return createBrowserClient(supabaseUrl, supabaseAnonKey);
}

// ─── Type helpers ─────────────────────────────────────────────────────────────

export interface StaffUser {
  id: string;
  email: string;
  role: 'staff';
}

export interface MemberUser {
  id: string;
  email?: string;
  ghl_contact_id: string;
}
