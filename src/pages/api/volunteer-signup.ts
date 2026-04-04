import type { APIRoute } from 'astro';
import { createClient } from '@supabase/supabase-js';

// Strictly require the Supabase Service Role Key, do not fallback
const SUPABASE_URL = import.meta.env.PUBLIC_SUPABASE_URL || import.meta.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = import.meta.env.SUPABASE_SERVICE_ROLE_KEY;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  throw new Error("500: Required environment variables for Supabase are missing.");
}
const supabase = createClient(
  SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY
);

const GHL_PIT = import.meta.env.GHL_API_KEY;
// Strictly depend on GHL_LOCATION_ID only, no hardcoded fallback
const GHL_LOC = import.meta.env.GHL_LOCATION_ID;
if (!GHL_LOC) {
  throw new Error("500: GHL_LOCATION_ID env variable is required.");
}

const GHL_BASE = 'https://services.leadconnectorhq.com';
const GHL_HEADERS = {
  'Authorization': `Bearer ${GHL_PIT}`,
  'Version': '2021-07-28',
  'Content-Type': 'application/json',
};

// ── GHL Contact Custom Field IDs (confirmed from API audit) ─────────────────
const GHL_FIELDS = {
  volunteer:            'YEPYN3OwFh2AKSx18pF8',  // Volunteer (RADIO yes/no)
  volunteer_frequency:  'PUUfu8XryNXQiyCHNRBg',  // Volunteer Frequency
  ministry_involvement: 'Q6QSFMV8khnkIz1soORW',  // Ministry Involvement (MULTIPLE_OPTIONS)
  assigned_rotation:    'RcTc6ujt5BzyUgC4NYNO',  // Assigned Rotation Team
  availability_status:  'VAEcfdzLmKioNiw8Njd9',  // Availability Status
  engagement_level:     'TSmV4Q8ZIq9Dl4ScYUs6',  // Engagement Level
  service_user:         'YoslfpbS1z7v8DTKgUsb',  // Service User
  household_id:         'uucUDeVIsnN3y4REF75k',  // Household ID
  household_name:       'vL8M4tUImlnrqiD8xMZw',  // Household Name
  sunday_confirmation:  'vrLpQb5Tr4Tykyju94lT',  // Sunday Confirmation
  next_scheduled_date:  'xx5jf9RSqKRUkgu80LCt',  // Next Scheduled Date
  connection_interest:  '8YhjwPsSlrj6Mtq5KYC0',  // Connection Interest
  background_check:     'ycLt6Us02G8CMofwvX7N',  // Background Check Cleared
};

// ── GHL Volunteer Onboarding Pipeline (confirmed) ───────────────────────────
const VOLUNTEER_PIPELINE_ID = 'AFHZ300yY84NmEBrGFSJ';
const VOLUNTEER_STAGES = {
  interest_flagged:      '7e6c9605-cfbd-4c92-baae-f039c0e551ab',
  discovery_interview:   '05c8496f-1fae-4f6f-b065-4dda9298837e',
  background_check:      '90f59da6-6356-4827-b9c0-200fcaca933b',
  orientation_scheduled: '9b0cc4cb-a4a5-430c-a0eb-0e265076f7ec',
  shadowing_first_serve: 'b42615a7-d0a4-4856-b592-73246190d908',
  active_in_rotation:    '857543d7-54b1-4e9b-bbe6-0798a8ef3e4b',
};

// ── ACXV Position ID Map (ACXV-1001 through ACXV-1034) ──────────────────────
// Maps team slug + role name to the ACXV position ID
const ACXV_POSITION_MAP: Record<string, string> = {
  'welcome-guest-services:door-greeter':           'ACXV-1001',
  'welcome-guest-services:guest-services-host':    'ACXV-1002',
  'welcome-guest-services:parking-lot-attendant':  'ACXV-1003',
  'welcome-guest-services:usher-seat-guide':       'ACXV-1004',
  'welcome-guest-services:guest-services-team-lead': 'ACXV-1005',
  'kids-ministry:nursery-caregiver':               'ACXV-1006',
  'kids-ministry:preschool-teacher':               'ACXV-1007',
  'kids-ministry:elementary-teacher':              'ACXV-1008',
  'kids-ministry:kids-check-in-volunteer':         'ACXV-1009',
  'kids-ministry:kids-ministry-director':          'ACXV-1010',
  'worship-creative-arts:vocalist-worship-singer': 'ACXV-1011',
  'worship-creative-arts:instrumentalist':         'ACXV-1012',
  'worship-creative-arts:worship-team-leader':     'ACXV-1013',
  'worship-creative-arts:creative-director':       'ACXV-1014',
  'worship-creative-arts:choir-ensemble-member':   'ACXV-1015',
  'youth-ministry:youth-small-group-leader':       'ACXV-1016',
  'youth-ministry:youth-event-volunteer':          'ACXV-1017',
  'youth-ministry:youth-worship-leader':           'ACXV-1018',
  'youth-ministry:youth-director':                 'ACXV-1019',
  'outreach-missions:community-outreach-volunteer': 'ACXV-1020',
  'outreach-missions:missions-trip-participant':   'ACXV-1021',
  'outreach-missions:prayer-team-member':          'ACXV-1022',
  'outreach-missions:benevolence-coordinator':     'ACXV-1023',
  'outreach-missions:outreach-team-lead':          'ACXV-1024',
  'technical-production:audio-engineer':           'ACXV-1025',
  'technical-production:video-camera-operator':    'ACXV-1026',
  'technical-production:lighting-technician':      'ACXV-1027',
  'technical-production:propresenter-slides-operator': 'ACXV-1028',
  'technical-production:production-director':      'ACXV-1029',
  'care-pastoral-support:hospital-home-visit-volunteer': 'ACXV-1030',
  'care-pastoral-support:grief-support-facilitator': 'ACXV-1031',
  'care-pastoral-support:meal-train-coordinator':  'ACXV-1032',
  'care-pastoral-support:stephen-minister':        'ACXV-1033',
  'care-pastoral-support:care-team-director':      'ACXV-1034',
};

// ── Smart squad assignment (balances squad sizes) ───────────────────────────
async function assignSquad(teamSlug: string): Promise<'A' | 'B' | 'C' | 'D'> {
  try {
    // Query Supabase for current squad distribution on this team
    const { data } = await supabase
      .from('volunteers')
      .select('squad')
      .eq('status', 'active_in_rotation')
      .not('squad', 'is', null);

    if (!data || data.length === 0) {
      return 'A'; // Default to Squad A for first volunteer
    }

    // Count volunteers per squad
    const counts: Record<string, number> = { A: 0, B: 0, C: 0, D: 0 };
    for (const v of data) {
      if (v.squad && counts[v.squad] !== undefined) {
        counts[v.squad]++;
      }
    }

    // Assign to the squad with the fewest volunteers
    const minSquad = Object.entries(counts).sort((a, b) => a[1] - b[1])[0][0];
    return minSquad as 'A' | 'B' | 'C' | 'D';
  } catch {
    // Fallback to round-robin if query fails
    const squads: ('A' | 'B' | 'C' | 'D')[] = ['A', 'B', 'C', 'D'];
    return squads[Math.floor(Math.random() * 4)];
  }
}

// ── Get ACXV position ID from team slug + role name ─────────────────────────
function getAcxvId(teamSlug: string, roleName: string): string | null {
  const roleSlug = roleName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const key = `${teamSlug}:${roleSlug}`;
  return ACXV_POSITION_MAP[key] || null;
}

export const POST: APIRoute = async ({ request }) => {
  try {
    const body = await request.json();
    const {
      firstName,
      lastName,
      email,
      phone,
      teamSlug,
      teamName,
      roleId,
      roleName,
      availability,       // 'weekends' | 'weekdays' | 'both'
      frequency,          // 'weekly' | 'biweekly' | 'monthly'
      motivationNote,
      churchId,
    } = body;

    // ── Validation ───────────────────────────────────────────────────────────
    if (!firstName || !lastName || !email || !teamSlug) {
      return new Response(JSON.stringify({ error: 'Missing required fields: firstName, lastName, email, teamSlug' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const squad = await assignSquad(teamSlug);
    const fullName = `${firstName} ${lastName}`;
    const acxvId = roleName ? getAcxvId(teamSlug, roleName) : null;

    // ── Build GHL tags ───────────────────────────────────────────────────────
    const ghlTags = [
      'volunteer',
      'serve',
      `team-${teamSlug}`,
      `squad-${squad.toLowerCase()}`,
      'volunteer-onboarding',
    ];
    // Add ACXV position tag if we have a specific role
    if (acxvId) {
      ghlTags.push(`volunteer-position-${acxvId.toLowerCase()}`);
      ghlTags.push(acxvId); // Also tag with the raw ACXV ID for easy filtering in GHL
    }

    // ── Step 1: Upsert GHL Contact ───────────────────────────────────────────
    let ghlContactId: string | null = null;

    // Search for existing contact by email
    const searchRes = await fetch(
      `${GHL_BASE}/contacts/search/duplicate?locationId=${GHL_LOC}&email=${encodeURIComponent(email)}`,
      { headers: GHL_HEADERS }
    );
    const searchData = await searchRes.json();
    const existingContact = searchData?.contact;

    const contactCustomFields = [
      { id: GHL_FIELDS.volunteer,            field_value: 'yes' },
      { id: GHL_FIELDS.service_user,         field_value: 'yes' },
      { id: GHL_FIELDS.ministry_involvement, field_value: [teamName] },
      { id: GHL_FIELDS.volunteer_frequency,  field_value: frequency || 'biweekly' },
      { id: GHL_FIELDS.assigned_rotation,    field_value: `Squad ${squad}` },
      { id: GHL_FIELDS.availability_status,  field_value: availability || 'weekends' },
      { id: GHL_FIELDS.engagement_level,     field_value: ['Volunteer'] },
      { id: GHL_FIELDS.connection_interest,  field_value: teamName },
    ];

    if (existingContact?.id) {
      ghlContactId = existingContact.id;
      // Update existing contact — add volunteer fields and tags
      await fetch(`${GHL_BASE}/contacts/${ghlContactId}`, {
        method: 'PUT',
        headers: GHL_HEADERS,
        body: JSON.stringify({
          firstName,
          lastName,
          phone,
          customFields: contactCustomFields,
          tags: ghlTags,
        }),
      });
    } else {
      // Create new contact
      const createRes = await fetch(`${GHL_BASE}/contacts/`, {
        method: 'POST',
        headers: GHL_HEADERS,
        body: JSON.stringify({
          firstName,
          lastName,
          email,
          phone,
          locationId: GHL_LOC,
          source: 'Volunteer Signup Form',
          customFields: contactCustomFields,
          tags: ghlTags,
        }),
      });
      const createData = await createRes.json();
      ghlContactId = createData?.contact?.id || null;
    }

    // ── Step 2: Create Volunteer Onboarding Opportunity ──────────────────────
    // Title includes ACXV position ID for easy identification in GHL
    let ghlOpportunityId: string | null = null;
    if (ghlContactId) {
      const oppTitle = acxvId
        ? `${fullName} — ${roleName} [${acxvId}]`
        : `${fullName} — ${teamName} Volunteer`;

      const oppRes = await fetch(`${GHL_BASE}/opportunities/`, {
        method: 'POST',
        headers: GHL_HEADERS,
        body: JSON.stringify({
          pipelineId: VOLUNTEER_PIPELINE_ID,
          locationId: GHL_LOC,
          name: oppTitle,
          pipelineStageId: VOLUNTEER_STAGES.interest_flagged,
          status: 'open',
          contactId: ghlContactId,
          customFields: [
            { id: GHL_FIELDS.assigned_rotation, field_value: `Squad ${squad}` },
          ],
        }),
      });
      const oppData = await oppRes.json();
      ghlOpportunityId = oppData?.opportunity?.id || null;
    }

    // ── Step 3: Get team record from Supabase ────────────────────────────────
    const { data: teamData } = await supabase
      .from('volunteer_teams')
      .select('id, name')
      .eq('slug', teamSlug)
      .single();

    const teamId = teamData?.id || null;

    // ── Step 4: Resolve role ID from Supabase ────────────────────────────────
    let resolvedRoleId = roleId || null;
    if (!resolvedRoleId && teamId && roleName) {
      const { data: roleData } = await supabase
        .from('volunteer_roles')
        .select('id')
        .eq('team_id', teamId)
        .ilike('role_name', `%${roleName.split('(')[0].trim()}%`)
        .single();
      resolvedRoleId = roleData?.id || null;
    }

    // ── Step 5: Look up ACXV position record in Supabase ────────────────────
    let acxvPositionRecord = null;
    if (acxvId) {
      const { data: posData } = await supabase
        .from('volunteer_positions')
        .select('*')
        .eq('id', acxvId)
        .single();
      acxvPositionRecord = posData;
    }

    // ── Step 6: Upsert volunteer record in Supabase ──────────────────────────
    const { data: volunteer, error: volError } = await supabase
      .from('volunteers')
      .upsert({
        church_id: churchId || '4e64839b-385b-4789-b2a2-25df9ac8d7cd',
        first_name: firstName,
        last_name: lastName,
        email,
        phone: phone || null,
        team_id: teamId,
        role_id: resolvedRoleId,
        squad,
        status: 'interest_flagged',
        availability: availability || 'weekends',
        frequency: frequency || 'biweekly',
        motivation_note: motivationNote || null,
        ghl_contact_id: ghlContactId,
        ghl_opportunity_id: ghlOpportunityId,
        ghl_pipeline_stage: 'Interest Flagged',
        acxv_position_id: acxvId || null,
      }, {
        onConflict: 'email,church_id',
        ignoreDuplicates: false,
      })
      .select()
      .single();

    if (volError) {
      console.error('Supabase volunteer upsert error:', volError);
      // Don't fail — GHL was already updated successfully
    }

    // ── Step 7: Increment role fill count ───────────────────────────────────
    if (resolvedRoleId) {
      await supabase.rpc('increment_role_filled', { role_id_param: resolvedRoleId });
    }

    // ── Step 8: Log the GHL pipeline stage to Supabase opportunities ─────────
    if (ghlOpportunityId && ghlContactId) {
      await supabase.from('opportunities').upsert({
        church_id: churchId || '4e64839b-385b-4789-b2a2-25df9ac8d7cd',
        ghl_opportunity_id: ghlOpportunityId,
        ghl_contact_id: ghlContactId,
        pipeline_name: 'Volunteer Onboarding',
        stage_name: 'Interest Flagged',
        title: acxvId
          ? `${fullName} — ${roleName} [${acxvId}]`
          : `${fullName} — ${teamName} Volunteer`,
        status: 'open',
      }, { onConflict: 'ghl_opportunity_id', ignoreDuplicates: false });
    }

    return new Response(JSON.stringify({
      success: true,
      squad,
      redirectUrl: `/serve/thank-you?name=${encodeURIComponent(firstName)}&team=${encodeURIComponent(teamName)}&squad=${squad}${acxvId ? `&position=${encodeURIComponent(acxvId)}` : ''}`,
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });

  } catch (err) {
    console.error('Volunteer signup error:', err);
    return new Response(JSON.stringify({ error: 'Internal server error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
