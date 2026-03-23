import type { APIRoute } from 'astro';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  import.meta.env.SUPABASE_URL,
  import.meta.env.SUPABASE_SERVICE_KEY
);

const GHL_PIT = import.meta.env.GHL_API_KEY;
const GHL_LOC = import.meta.env.GHL_LOCATION_ID || 'CyALeAwHJ8XOZYa39Hbf';
const GHL_BASE = 'https://services.leadconnectorhq.com';
const GHL_HEADERS = {
  'Authorization': `Bearer ${GHL_PIT}`,
  'Version': '2021-07-28',
  'Content-Type': 'application/json',
};

// ── GHL Field IDs (confirmed from API) ──────────────────────────────────────
const GHL_FIELDS = {
  volunteer:            'YEPYN3OwFh2AKSx18pF8',
  volunteer_frequency:  'PUUfu8XryNXQiyCHNRBg',
  ministry_involvement: 'Q6QSFMV8khnkIz1soORW',
  assigned_rotation:    'RcTc6ujt5BzyUgC4NYNO',
  availability_status:  'VAEcfdzLmKioNiw8Njd9',
  engagement_level:     'TSmV4Q8ZIq9Dl4ScYUs6',
  service_user:         'YoslfpbS1z7v8DTKgUsb',
  given_name:           'ZtZzuofDKFIOLLmQ5Pbo',
  household_id:         'uucUDeVIsnN3y4REF75k',
  household_name:       'vL8M4tUImlnrqiD8xMZw',
  sunday_confirmation:  'vrLpQb5Tr4Tykyju94lT',
  next_scheduled_date:  'xx5jf9RSqKRUkgu80LCt',
  connection_interest:  '8YhjwPsSlrj6Mtq5KYC0',
};

// ── GHL Volunteer Onboarding Pipeline ───────────────────────────────────────
const VOLUNTEER_PIPELINE_ID = 'AFHZ300yY84NmEBrGFSJ';
const VOLUNTEER_STAGE_INTEREST = '7e6c9605-cfbd-4c92-baae-f039c0e551ab'; // Interest Flagged

// ── Assign squad based on current month/week ────────────────────────────────
function assignSquad(): 'A' | 'B' | 'C' | 'D' {
  const squads: ('A' | 'B' | 'C' | 'D')[] = ['A', 'B', 'C', 'D'];
  // Distribute evenly — in production, query Supabase for current squad counts
  return squads[Math.floor(Math.random() * 4)];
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
      return new Response(JSON.stringify({ error: 'Missing required fields' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const squad = assignSquad();
    const fullName = `${firstName} ${lastName}`;

    // ── Step 1: Upsert GHL Contact ───────────────────────────────────────────
    let ghlContactId: string | null = null;

    // Search for existing contact by email
    const searchRes = await fetch(
      `${GHL_BASE}/contacts/search/duplicate?locationId=${GHL_LOC}&email=${encodeURIComponent(email)}`,
      { headers: GHL_HEADERS }
    );
    const searchData = await searchRes.json();
    const existingContact = searchData?.contact;

    if (existingContact?.id) {
      // Update existing contact
      ghlContactId = existingContact.id;
      await fetch(`${GHL_BASE}/contacts/${ghlContactId}`, {
        method: 'PUT',
        headers: GHL_HEADERS,
        body: JSON.stringify({
          firstName,
          lastName,
          phone,
          customFields: [
            { id: GHL_FIELDS.volunteer, field_value: 'yes' },
            { id: GHL_FIELDS.service_user, field_value: 'yes' },
            { id: GHL_FIELDS.ministry_involvement, field_value: [teamName] },
            { id: GHL_FIELDS.volunteer_frequency, field_value: frequency || 'biweekly' },
            { id: GHL_FIELDS.assigned_rotation, field_value: `Squad ${squad}` },
            { id: GHL_FIELDS.availability_status, field_value: availability || 'weekends' },
            { id: GHL_FIELDS.engagement_level, field_value: ['Volunteer'] },
            { id: GHL_FIELDS.connection_interest, field_value: teamName },
          ],
          tags: ['volunteer', 'serve', `team-${teamSlug}`, `squad-${squad.toLowerCase()}`],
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
          customFields: [
            { id: GHL_FIELDS.volunteer, field_value: 'yes' },
            { id: GHL_FIELDS.service_user, field_value: 'yes' },
            { id: GHL_FIELDS.ministry_involvement, field_value: [teamName] },
            { id: GHL_FIELDS.volunteer_frequency, field_value: frequency || 'biweekly' },
            { id: GHL_FIELDS.assigned_rotation, field_value: `Squad ${squad}` },
            { id: GHL_FIELDS.availability_status, field_value: availability || 'weekends' },
            { id: GHL_FIELDS.engagement_level, field_value: ['Volunteer'] },
            { id: GHL_FIELDS.connection_interest, field_value: teamName },
          ],
          tags: ['volunteer', 'serve', `team-${teamSlug}`, `squad-${squad.toLowerCase()}`],
        }),
      });
      const createData = await createRes.json();
      ghlContactId = createData?.contact?.id || null;
    }

    // ── Step 2: Create Volunteer Onboarding Opportunity ──────────────────────
    let ghlOpportunityId: string | null = null;
    if (ghlContactId) {
      const oppRes = await fetch(`${GHL_BASE}/opportunities/`, {
        method: 'POST',
        headers: GHL_HEADERS,
        body: JSON.stringify({
          pipelineId: VOLUNTEER_PIPELINE_ID,
          locationId: GHL_LOC,
          name: `${fullName} — ${teamName} Volunteer`,
          pipelineStageId: VOLUNTEER_STAGE_INTEREST,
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

    // ── Step 3: Get team ID from Supabase ────────────────────────────────────
    const { data: teamData } = await supabase
      .from('volunteer_teams')
      .select('id, name')
      .eq('slug', teamSlug)
      .single();

    const teamId = teamData?.id || null;

    // ── Step 4: Get role ID if provided ─────────────────────────────────────
    let resolvedRoleId = roleId || null;
    if (!resolvedRoleId && teamId) {
      const { data: roleData } = await supabase
        .from('volunteer_roles')
        .select('id')
        .eq('team_id', teamId)
        .eq('title', roleName)
        .single();
      resolvedRoleId = roleData?.id || null;
    }

    // ── Step 5: Upsert volunteer record in Supabase ──────────────────────────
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
        squad: squad,
        status: 'interest_flagged',
        availability: availability || 'weekends',
        frequency: frequency || 'biweekly',
        motivation_note: motivationNote || null,
        ghl_contact_id: ghlContactId,
        ghl_opportunity_id: ghlOpportunityId,
        ghl_pipeline_stage: 'Interest Flagged',
      }, {
        onConflict: 'email,church_id',
        ignoreDuplicates: false,
      })
      .select()
      .single();

    if (volError) {
      console.error('Supabase volunteer upsert error:', volError);
      // Don't fail the request — GHL was already updated
    }

    // ── Step 6: Update role fill count ──────────────────────────────────────
    if (resolvedRoleId) {
      await supabase.rpc('increment_role_filled', { role_id_param: resolvedRoleId });
    }

    return new Response(JSON.stringify({
      success: true,
      squad,
      ghlContactId,
      ghlOpportunityId,
      volunteerId: volunteer?.id || null,
      redirectUrl: `/serve/thank-you?name=${encodeURIComponent(firstName)}&team=${encodeURIComponent(teamName)}&squad=${squad}`,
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
