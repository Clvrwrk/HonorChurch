import type { APIRoute } from 'astro';
import { supabase } from '../../lib/supabase';

const GHL_PIT = import.meta.env.GHL_API_KEY;
const GHL_LOCATION_ID = 'CyALeAwHJ8XOZYa39Hbf';
const GHL_MCP_URL = 'https://services.leadconnectorhq.com/mcp/';

// ─── GHL Custom Field IDs ─────────────────────────────────────────────────────
const FIELDS = {
  CHURCH_NAME:         'a9V21rHTv7dpyMqLufvT',
  GENDER:              'oXJzZiO9U0mYaQ4jsKTL',
  MARITAL_STATUS:      'WsnLfThYyh6CIFT8jebt',
  GENERATION:          'O9hjW7dQv4myKn21uhqL',
  AGE_CLASSIFICATION:  'dgu07LdQZL5567lBofbj',
  FIRST_VISIT_DATE:    's10rkPpmF2Lu3NNcvuBy',
  ATTENDANCE_STATUS:   'Q7mBr6PWul9d2HEkD0Vr',
  SUNDAY_CONFIRMATION: 'vrLpQb5Tr4Tykyju94lT',
  MINISTRY_INVOLVEMENT:'Q6QSFMV8khnkIz1soORW',
  ENGAGEMENT_LEVEL:    'TSmV4Q8ZIq9Dl4ScYUs6',
  DIETARY_PREFERENCE:  'R4GG1pmPJJPSUaVduFq2',
  PHYSICAL_MOBILITY:   'uxzbz6mzRAXezmOOuJgK',
  PRAYER_REQUEST:      'OJjYUKeCtoclMyEb0bGg',
  VISIT_SOURCE:        'VK65dEBnBdyRVnNRFwVC',
  CONNECTION_INTEREST: '8YhjwPsSlrj6Mtq5KYC0',
  CARE_NOTES:          'Z6eDsA28HaKGJ0yW0qSH',
  IS_CHILD:            'RPG4Odqahq7GaJQctsnb',
  IS_ADULT:            'Va9KRNUPTvbKVo3QGKJR',
  HOUSEHOLD_NAME:      'vL8M4tUImlnrqiD8xMZw',
  GRADE:               'xWTBr1QsKKNkx2nF9j6s',
  SCHOOL_NAME:         'yHkuOtd8Yb932rsBsMP1',
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getAgeClassification(age: number): string {
  if (age <= 2)  return 'Infant 0-2';
  if (age <= 10) return 'Child 3-10';
  if (age <= 13) return 'Youth 11-13';
  if (age <= 17) return 'Teen 14-17';
  if (age <= 29) return 'Young Adult 18-29';
  if (age <= 64) return 'Adult 30-64';
  return 'Senior 65+';
}

function getGeneration(birthYear: number): string {
  if (birthYear >= 1928 && birthYear <= 1945) return 'Silent Gen 1928-1945';
  if (birthYear >= 1946 && birthYear <= 1964) return 'Boomer 1946-1964';
  if (birthYear >= 1965 && birthYear <= 1980) return 'Gen X 1965-1980';
  if (birthYear >= 1981 && birthYear <= 1996) return 'Millennial (Y) 1981-1996';
  if (birthYear >= 1997 && birthYear <= 2012) return 'Gen Z 1997-2012';
  return 'Gen Alpha 2013-2025+';
}

async function callGHLMCP(toolName: string, args: Record<string, unknown>): Promise<{ success: boolean; data?: unknown; error?: string }> {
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
    // Parse SSE or JSON response
    const lines = text.split('\n').filter(l => l.startsWith('data:'));
    for (const line of lines) {
      try {
        const parsed = JSON.parse(line.replace('data:', '').trim());
        if (parsed?.result?.content?.[0]?.text) {
          const inner = JSON.parse(parsed.result.content[0].text);
          return { success: true, data: inner };
        }
      } catch { /* continue */ }
    }
    // Fallback: try direct JSON parse
    try {
      const json = JSON.parse(text);
      return { success: true, data: json };
    } catch { /* ignore */ }
    return { success: true };
  } catch (err) {
    return { success: false, error: String(err) };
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
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (!visitDate || new Date(visitDate) < new Date(new Date().toDateString())) {
      return new Response(JSON.stringify({ error: 'Visit date must be today or in the future.' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // ── Build GHL Tags ─────────────────────────────────────────────────
    const tags: string[] = ['new-guest', 'plan-your-visit', 'vip-registered'];
    if (isFirstTime === 'yes') tags.push('first-time-visitor');
    else tags.push('returning-visitor');
    if (hasChildren === 'yes') {
      tags.push('has-children');
      if (kidsFirstTime === 'yes') tags.push('kids-first-time');
    }

    // ── Build Custom Fields ────────────────────────────────────────────
    const customFields: Array<{ id: string; value: string | string[] }> = [
      { id: FIELDS.CHURCH_NAME, value: 'Axon Church' },
      { id: FIELDS.ATTENDANCE_STATUS, value: 'Pending' },
      { id: FIELDS.SUNDAY_CONFIRMATION, value: 'Pending' },
      { id: FIELDS.IS_ADULT, value: 'true' },
    ];

    if (gender)        customFields.push({ id: FIELDS.GENDER, value: gender });
    if (maritalStatus) customFields.push({ id: FIELDS.MARITAL_STATUS, value: maritalStatus });
    if (visitDate)     customFields.push({ id: FIELDS.FIRST_VISIT_DATE, value: visitDate });
    if (heardAboutUs)  customFields.push({ id: FIELDS.VISIT_SOURCE, value: heardAboutUs });
    if (preferredContact) customFields.push({ id: FIELDS.CONNECTION_INTEREST, value: preferredContact });
    if (prayerRequest) customFields.push({ id: FIELDS.PRAYER_REQUEST, value: prayerRequest });
    if (accessibility?.length > 0) customFields.push({ id: FIELDS.PHYSICAL_MOBILITY, value: accessibility });

    // Build care notes from all optional fields
    const careNotesParts: string[] = [];
    if (serviceTime)    careNotesParts.push(`Service Time: ${serviceTime}`);
    if (partySize)      careNotesParts.push(`Party Size: ${partySize}`);
    if (questions)      careNotesParts.push(`Questions: ${questions}`);
    if (kidsSpecialRequests) careNotesParts.push(`Kids Special Requests: ${kidsSpecialRequests}`);
    if (careNotesParts.length > 0) {
      customFields.push({ id: FIELDS.CARE_NOTES, value: careNotesParts.join('\n') });
    }

    // ── Submit Primary Contact to GHL ──────────────────────────────────
    const ghlPayload: Record<string, unknown> = {
      body_firstName: firstName,
      body_lastName: lastName,
      body_email: email,
      body_locationId: locationId,
      body_source: 'Plan Your Visit Form',
      body_tags: tags,
      body_customFields: customFields,
    };
    if (phone) ghlPayload.body_phone = phone;

    const ghlResult = await callGHLMCP('contacts_upsert-contact', ghlPayload);
    const contactId = (ghlResult.data as Record<string, unknown>)?.contact?.id as string | undefined;

    // ── Submit Child Contacts to GHL (if applicable) ───────────────────
    const childContactIds: string[] = [];
    if (hasChildren === 'yes' && children.length > 0) {
      for (const child of children) {
        const childAge = parseInt(child.age);
        const childFields: Array<{ id: string; value: string | string[] }> = [
          { id: FIELDS.CHURCH_NAME, value: 'Axon Church' },
          { id: FIELDS.IS_CHILD, value: 'true' },
          { id: FIELDS.IS_ADULT, value: 'false' },
          { id: FIELDS.HOUSEHOLD_NAME, value: `${lastName} Family` },
        ];

        if (!isNaN(childAge)) {
          childFields.push({ id: FIELDS.AGE_CLASSIFICATION, value: getAgeClassification(childAge) });
          const birthYear = new Date().getFullYear() - childAge;
          childFields.push({ id: FIELDS.GENERATION, value: getGeneration(birthYear) });
        }
        if (child.grade) childFields.push({ id: FIELDS.GRADE, value: child.grade });
        if (child.allergies || child.specialNeeds) {
          const medNote = [child.allergies && `Allergies: ${child.allergies}`, child.specialNeeds && `Special Needs: ${child.specialNeeds}`].filter(Boolean).join('\n');
          childFields.push({ id: FIELDS.CARE_NOTES, value: medNote });
        }

        const childTags = ['child', 'axon-kids', 'plan-your-visit'];
        if (kidsFirstTime === 'yes') childTags.push('kids-first-time');

        const childResult = await callGHLMCP('contacts_upsert-contact', {
          body_firstName: child.name.split(' ')[0] || child.name,
          body_lastName: child.name.split(' ').slice(1).join(' ') || lastName,
          body_email: `${email.split('@')[0]}+${child.name.toLowerCase().replace(/\s+/g, '')}@${email.split('@')[1]}`,
          body_locationId: locationId,
          body_source: 'Plan Your Visit Form — Child',
          body_tags: childTags,
          body_customFields: childFields,
        });

        const childContactId = (childResult.data as Record<string, unknown>)?.contact?.id as string | undefined;
        if (childContactId) childContactIds.push(childContactId);
      }
    }

    // ── Save to Supabase ───────────────────────────────────────────────
    const { data: church } = await supabase
      .from('churches')
      .select('id')
      .eq('slug', 'axon-church')
      .single();

    if (church) {
      await supabase.from('vip_guests').insert({
        church_id: church.id,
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
        ghl_contact_id: contactId || null,
        ghl_child_contact_ids: childContactIds.length > 0 ? childContactIds : null,
        preferred_contact: preferredContact || null,
        gender: gender || null,
        marital_status: maritalStatus || null,
        status: 'pending',
        submitted_at: new Date().toISOString(),
      });
    }

    return new Response(
      JSON.stringify({
        success: true,
        contactId,
        childContactIds,
        message: `Welcome, ${firstName}! You're on the VIP list for ${visitDate}.`,
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  } catch (err) {
    console.error('VIP Guest API error:', err);
    return new Response(
      JSON.stringify({ error: 'Failed to process registration. Please try again.' }),
      {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  }
};
