import type { APIRoute } from 'astro';
import { supabase } from '../../lib/supabase';
import { GHL_FIELDS, getAgeClassification, getGeneration, getMinistryForAge } from '../../lib/ghl-fields';

const GHL_PIT = import.meta.env.GHL_API_KEY;
const GHL_LOCATION_ID = 'CyALeAwHJ8XOZYa39Hbf';
const GHL_MCP_URL = 'https://services.leadconnectorhq.com/mcp/';
const PCO_BASE = 'https://api.planningcenteronline.com';
const PCO_CLIENT_ID = import.meta.env.PCO_CLIENT_ID;
const PCO_SECRET = import.meta.env.PCO_SECRET;

// ─── GHL MCP Helper ───────────────────────────────────────────────────────────

async function callGHL(toolName: string, args: Record<string, unknown>): Promise<{ success: boolean; data?: unknown; error?: string }> {
  try {
    const res = await fetch(GHL_MCP_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${GHL_PIT}`,
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: Date.now(),
        method: 'tools/call',
        params: { name: toolName, arguments: args },
      }),
    });
    const text = await res.text();
    for (const line of text.split('\n').filter(l => l.startsWith('data:'))) {
      try {
        const parsed = JSON.parse(line.replace('data:', '').trim());
        if (parsed?.result?.content?.[0]?.text) {
          return { success: true, data: JSON.parse(parsed.result.content[0].text) };
        }
      } catch { /* continue */ }
    }
    try { return { success: true, data: JSON.parse(text) }; } catch { /* ignore */ }
    return { success: true };
  } catch (err) {
    console.error(`GHL MCP error [${toolName}]:`, err);
    return { success: false, error: String(err) };
  }
}

// ─── Planning Center Helper ───────────────────────────────────────────────────

async function createPCOPerson(person: {
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  birthdate?: string;
  child?: boolean;
}): Promise<string | null> {
  if (!PCO_CLIENT_ID || !PCO_SECRET) return null;
  try {
    const auth = `Basic ${Buffer.from(`${PCO_CLIENT_ID}:${PCO_SECRET}`).toString('base64')}`;
    const body: Record<string, unknown> = {
      data: {
        type: 'Person',
        attributes: {
          first_name: person.firstName,
          last_name: person.lastName,
          child: person.child || false,
        },
      },
    };
    if (person.birthdate) {
      (body.data as Record<string, unknown>).attributes = {
        ...(body.data as Record<string, unknown>).attributes as object,
        birthdate: person.birthdate,
      };
    }
    const res = await fetch(`${PCO_BASE}/people/v2/people`, {
      method: 'POST',
      headers: { 'Authorization': auth, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const pcoId = data?.data?.id as string | undefined;

    // Add email if provided
    if (pcoId && person.email) {
      await fetch(`${PCO_BASE}/people/v2/people/${pcoId}/emails`, {
        method: 'POST',
        headers: { 'Authorization': auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          data: { type: 'Email', attributes: { address: person.email, location: 'Home', primary: true } },
        }),
      });
    }
    // Add phone if provided
    if (pcoId && person.phone) {
      await fetch(`${PCO_BASE}/people/v2/people/${pcoId}/phone_numbers`, {
        method: 'POST',
        headers: { 'Authorization': auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          data: { type: 'PhoneNumber', attributes: { number: person.phone, location: 'Mobile', primary: true } },
        }),
      });
    }
    return pcoId || null;
  } catch (err) {
    console.error('PCO createPerson error:', err);
    return null;
  }
}

async function createPCOHousehold(
  householdName: string,
  primaryPersonId: string,
  memberIds: string[]
): Promise<string | null> {
  if (!PCO_CLIENT_ID || !PCO_SECRET) return null;
  try {
    const auth = `Basic ${Buffer.from(`${PCO_CLIENT_ID}:${PCO_SECRET}`).toString('base64')}`;
    const res = await fetch(`${PCO_BASE}/people/v2/households`, {
      method: 'POST',
      headers: { 'Authorization': auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        data: {
          type: 'Household',
          attributes: { name: householdName },
          relationships: {
            primary_contact: { data: { type: 'Person', id: primaryPersonId } },
            people: { data: [primaryPersonId, ...memberIds].map(id => ({ type: 'Person', id })) },
          },
        },
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.data?.id as string | null;
  } catch (err) {
    console.error('PCO createHousehold error:', err);
    return null;
  }
}

// ─── API Route ────────────────────────────────────────────────────────────────

export const POST: APIRoute = async ({ request }) => {
  try {
    const body = await request.json();
    const {
      firstName, lastName, email, phone,
      preferredContact, gender, maritalStatus,
      visitDate, serviceTime, isFirstTime, partySize, hasChildren,
      children = [], kidsFirstTime, kidsSpecialRequests,
      heardAboutUs, accessibility = [], prayerRequest, questions,
      locationId = GHL_LOCATION_ID,
    } = body;

    // ── Validation ─────────────────────────────────────────────────────
    if (!firstName || !lastName || !email) {
      return new Response(JSON.stringify({ error: 'First name, last name, and email are required.' }), {
        status: 400, headers: { 'Content-Type': 'application/json' },
      });
    }
    if (!visitDate || new Date(visitDate) < new Date(new Date().toDateString())) {
      return new Response(JSON.stringify({ error: 'Visit date must be today or in the future.' }), {
        status: 400, headers: { 'Content-Type': 'application/json' },
      });
    }

    // ── Get Church Record ──────────────────────────────────────────────
    const { data: church } = await supabase
      .from('churches')
      .select('id')
      .eq('slug', 'axon-church')
      .single();
    const churchId = church?.id;

    // ─────────────────────────────────────────────────────────────────────
    // STEP 1: Create or find the Household in GHL (Company object)
    // ─────────────────────────────────────────────────────────────────────
    const householdName = `${lastName} Family`;
    let ghlCompanyId: string | undefined;
    let supabaseHouseholdId: string | undefined;

    // Check if household already exists in Supabase
    const { data: existingHousehold } = await supabase
      .from('households')
      .select('id, ghl_company_id')
      .eq('household_name', householdName)
      .eq('church_id', churchId)
      .maybeSingle();

    if (existingHousehold) {
      supabaseHouseholdId = existingHousehold.id;
      ghlCompanyId = existingHousehold.ghl_company_id;
    } else {
      // Create GHL Company (Household)
      const companyResult = await callGHL('companies_create-company', {
        body_name: householdName,
        body_locationId: locationId,
        body_tags: ['household', 'axon-church'],
      });
      ghlCompanyId = (companyResult.data as Record<string, unknown>)?.company?.id as string | undefined;

      // Create Supabase household record
      if (churchId) {
        const { data: newHousehold } = await supabase
          .from('households')
          .insert({
            church_id: churchId,
            household_name: householdName,
            ghl_company_id: ghlCompanyId || null,
          })
          .select('id')
          .single();
        supabaseHouseholdId = newHousehold?.id;
      }
    }

    // ─────────────────────────────────────────────────────────────────────
    // STEP 2: Create the Adult Contact in GHL, linked to Household
    // ─────────────────────────────────────────────────────────────────────
    const tags: string[] = ['new-guest', 'plan-your-visit', 'vip-registered'];
    if (isFirstTime === 'yes') tags.push('first-time-visitor');
    else tags.push('returning-visitor');
    if (hasChildren === 'yes') {
      tags.push('has-children');
      if (kidsFirstTime === 'yes') tags.push('kids-first-time');
    }

    const customFields: Array<{ id: string; value: string | string[] }> = [
      { id: GHL_FIELDS.CHURCH_NAME, value: 'Honor Church' },
      { id: GHL_FIELDS.ATTENDANCE_STATUS, value: 'Pending' },
      { id: GHL_FIELDS.SUNDAY_CONFIRMATION, value: 'Pending' },
      { id: GHL_FIELDS.IS_ADULT, value: 'true' },
      { id: GHL_FIELDS.IS_CHILD, value: 'false' },
      { id: GHL_FIELDS.HOUSEHOLD_NAME, value: householdName },
    ];
    if (gender)        customFields.push({ id: GHL_FIELDS.GENDER, value: gender });
    if (maritalStatus) customFields.push({ id: GHL_FIELDS.MARITAL_STATUS, value: maritalStatus });
    if (visitDate)     customFields.push({ id: GHL_FIELDS.FIRST_VISIT_DATE, value: visitDate });
    if (heardAboutUs)  customFields.push({ id: GHL_FIELDS.VISIT_SOURCE, value: heardAboutUs });
    if (preferredContact) customFields.push({ id: GHL_FIELDS.CONNECTION_INTEREST, value: preferredContact });
    if (prayerRequest) customFields.push({ id: GHL_FIELDS.PRAYER_REQUEST, value: prayerRequest });
    if (accessibility?.length > 0) customFields.push({ id: GHL_FIELDS.PHYSICAL_MOBILITY, value: accessibility });

    const careNotesParts: string[] = [];
    if (serviceTime)         careNotesParts.push(`Service Time: ${serviceTime}`);
    if (partySize)           careNotesParts.push(`Party Size: ${partySize}`);
    if (questions)           careNotesParts.push(`Questions: ${questions}`);
    if (kidsSpecialRequests) careNotesParts.push(`Kids Special Requests: ${kidsSpecialRequests}`);
    if (careNotesParts.length > 0) customFields.push({ id: GHL_FIELDS.CARE_NOTES, value: careNotesParts.join('\n') });

    const ghlAdultPayload: Record<string, unknown> = {
      body_firstName: firstName,
      body_lastName: lastName,
      body_email: email,
      body_locationId: locationId,
      body_source: 'Plan Your Visit Form',
      body_tags: tags,
      body_customFields: customFields,
    };
    if (phone) ghlAdultPayload.body_phone = phone;
    // Link to GHL Company (Household)
    if (ghlCompanyId) ghlAdultPayload.body_companyId = ghlCompanyId;

    const ghlAdultResult = await callGHL('contacts_upsert-contact', ghlAdultPayload);
    const ghlContactId = (ghlAdultResult.data as Record<string, unknown>)?.contact?.id as string | undefined;

    // ─────────────────────────────────────────────────────────────────────
    // STEP 3: Create Adult in Planning Center People
    // ─────────────────────────────────────────────────────────────────────
    const pcoPersonId = await createPCOPerson({
      firstName, lastName, email, phone,
    });

    // Update GHL contact with PCO person ID
    if (ghlContactId && pcoPersonId) {
      await callGHL('contacts_update-contact', {
        contactId: ghlContactId,
        body_locationId: locationId,
        body_customFields: [{ id: GHL_FIELDS.PC_PERSON_ID, value: pcoPersonId }],
      });
    }

    // ─────────────────────────────────────────────────────────────────────
    // STEP 4: Create each Child Contact in GHL, linked to Household
    // ─────────────────────────────────────────────────────────────────────
    const childContactIds: string[] = [];
    const childPcoIds: string[] = [];

    if (hasChildren === 'yes' && children.length > 0) {
      for (const child of children) {
        const childAge = parseInt(child.age);
        const childFirstName = child.name.split(' ')[0] || child.name;
        const childLastName = child.name.split(' ').slice(1).join(' ') || lastName;
        const childEmail = `${email.split('@')[0]}+${child.name.toLowerCase().replace(/\s+/g, '')}@${email.split('@')[1]}`;

        const childFields: Array<{ id: string; value: string | string[] }> = [
          { id: GHL_FIELDS.CHURCH_NAME, value: 'Honor Church' },
          { id: GHL_FIELDS.IS_CHILD, value: 'true' },
          { id: GHL_FIELDS.IS_ADULT, value: 'false' },
          { id: GHL_FIELDS.HOUSEHOLD_NAME, value: householdName },
        ];

        if (!isNaN(childAge)) {
          childFields.push({ id: GHL_FIELDS.AGE_CLASSIFICATION, value: getAgeClassification(childAge) });
          const birthYear = new Date().getFullYear() - childAge;
          childFields.push({ id: GHL_FIELDS.GENERATION, value: getGeneration(birthYear) });
        }
        if (child.grade) childFields.push({ id: GHL_FIELDS.GRADE, value: child.grade });
        if (child.allergies || child.specialNeeds) {
          const medNote = [
            child.allergies && `Allergies: ${child.allergies}`,
            child.specialNeeds && `Special Needs: ${child.specialNeeds}`,
          ].filter(Boolean).join('\n');
          childFields.push({ id: GHL_FIELDS.CARE_NOTES, value: medNote });
        }
        // Link parent contact ID
        if (ghlContactId) childFields.push({ id: GHL_FIELDS.HOUSEHOLD_ID, value: ghlContactId });

        const childTags = ['child', 'honor-kids', 'plan-your-visit'];
        if (kidsFirstTime === 'yes') childTags.push('kids-first-time');

        const childPayload: Record<string, unknown> = {
          body_firstName: childFirstName,
          body_lastName: childLastName,
          body_email: childEmail,
          body_locationId: locationId,
          body_source: 'Plan Your Visit Form — Child',
          body_tags: childTags,
          body_customFields: childFields,
        };
        if (ghlCompanyId) childPayload.body_companyId = ghlCompanyId;

        const childResult = await callGHL('contacts_upsert-contact', childPayload);
        const childContactId = (childResult.data as Record<string, unknown>)?.contact?.id as string | undefined;
        if (childContactId) childContactIds.push(childContactId);

        // Create child in Planning Center
        const childPcoId = await createPCOPerson({
          firstName: childFirstName,
          lastName: childLastName,
          child: true,
        });
        if (childPcoId) {
          childPcoIds.push(childPcoId);
          // Update GHL child contact with PCO ID
          await callGHL('contacts_update-contact', {
            contactId: childContactId,
            body_locationId: locationId,
            body_customFields: [{ id: GHL_FIELDS.PC_PERSON_ID, value: childPcoId }],
          });
        }
      }
    }

    // ─────────────────────────────────────────────────────────────────────
    // STEP 5: Create PCO Household linking all members
    // ─────────────────────────────────────────────────────────────────────
    let pcoHouseholdId: string | null = null;
    if (pcoPersonId) {
      pcoHouseholdId = await createPCOHousehold(householdName, pcoPersonId, childPcoIds);
      // Update Supabase household with PCO household ID
      if (pcoHouseholdId && supabaseHouseholdId) {
        await supabase
          .from('households')
          .update({ pco_household_id: pcoHouseholdId })
          .eq('id', supabaseHouseholdId);
      }
    }

    // ─────────────────────────────────────────────────────────────────────
    // STEP 6: Create GHL Opportunity (Connection Pathway)
    // ─────────────────────────────────────────────────────────────────────
    let ghlOpportunityId: string | undefined;
    if (ghlContactId) {
      const oppResult = await callGHL('opportunities_create-opportunity', {
        body_locationId: locationId,
        body_name: `${firstName} ${lastName} — New Guest Visit ${visitDate}`,
        body_contactId: ghlContactId,
        body_pipelineId: 'connection-pathway',
        body_pipelineStageId: 'new-guest',
        body_status: 'open',
        body_monetaryValue: 0,
      });
      ghlOpportunityId = (oppResult.data as Record<string, unknown>)?.opportunity?.id as string | undefined;
    }

    // ─────────────────────────────────────────────────────────────────────
    // STEP 7: Save everything to Supabase (single source of truth)
    // ─────────────────────────────────────────────────────────────────────
    if (churchId) {
      // Save VIP guest record
      await supabase.from('vip_guests').insert({
        church_id: churchId,
        household_id: supabaseHouseholdId || null,
        first_name: firstName,
        last_name: lastName,
        email,
        phone: phone || null,
        visit_date: visitDate,
        service_time: serviceTime,
        is_first_time: isFirstTime === 'yes',
        party_size: parseInt(partySize) || 1,
        has_children: hasChildren === 'yes',
        children: children.length > 0 ? children : null,
        kids_special_requests: kidsSpecialRequests || null,
        heard_about_us: heardAboutUs || null,
        accessibility_needs: accessibility.length > 0 ? accessibility : null,
        prayer_request: prayerRequest || null,
        questions: questions || null,
        ghl_contact_id: ghlContactId || null,
        ghl_child_contact_ids: childContactIds.length > 0 ? childContactIds : null,
        ghl_opportunity_id: ghlOpportunityId || null,
        pco_person_id: pcoPersonId || null,
        pco_household_id: pcoHouseholdId || null,
        preferred_contact: preferredContact || null,
        gender: gender || null,
        marital_status: maritalStatus || null,
        pathway_stage: 'new-guest',
        status: 'pending',
        submitted_at: new Date().toISOString(),
      });

      // Save opportunity record
      if (ghlContactId) {
        await supabase.from('opportunities').insert({
          church_id: churchId,
          contact_id: email,
          ghl_contact_id: ghlContactId,
          ghl_opportunity_id: ghlOpportunityId || null,
          pco_person_id: pcoPersonId || null,
          household_id: supabaseHouseholdId || null,
          pipeline_name: 'Connection Pathway',
          stage: 'New Guest',
          status: 'open',
          title: `${firstName} ${lastName} — New Guest Visit ${visitDate}`,
        });
      }

      // Save prayer request separately if provided
      if (prayerRequest) {
        await supabase.from('prayer_requests').insert({
          church_id: churchId,
          ghl_contact_id: ghlContactId || null,
          first_name: firstName,
          last_name: lastName,
          email,
          phone: phone || null,
          request: prayerRequest,
          is_private: false,
          status: 'received',
        });
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        contactId: ghlContactId,
        childContactIds,
        householdId: supabaseHouseholdId,
        pcoPersonId,
        pcoHouseholdId,
        message: `Welcome, ${firstName}! You are on the VIP list for ${visitDate}.`,
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    console.error('VIP Guest API error:', err);
    return new Response(
      JSON.stringify({ error: 'Failed to process registration. Please try again.' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
