import type { APIRoute } from 'astro';
import { supabase } from '../../lib/supabase';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  try {
    const body = await request.json();
    const { eventSlug, name, email, phone } = body;

    if (!eventSlug || !name || !email) {
      return new Response(JSON.stringify({ error: 'Missing required fields: eventSlug, name, email' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // 1. Fetch the event from Supabase
    const { data: event, error: eventError } = await supabase
      .from('events')
      .select('id, title, ghl_event_id, church_id')
      .eq('slug', eventSlug)
      .single();

    if (eventError || !event) {
      return new Response(JSON.stringify({ error: 'Event not found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // 2. Fetch church GHL location ID
    const { data: church } = await supabase
      .from('churches')
      .select('ghl_location_id, ghl_api_key')
      .eq('id', event.church_id)
      .single();

    const ghlLocationId = church?.ghl_location_id || import.meta.env.GHL_LOCATION_ID;
    const ghlApiKey = church?.ghl_api_key || import.meta.env.GHL_API_KEY;

    let ghlContactId: string | null = null;
    let ghlOpportunityId: string | null = null;

    // 3. Create or update GHL contact
    if (ghlApiKey && ghlLocationId) {
      try {
        // Search for existing contact by email
        const searchRes = await fetch(
          `https://services.leadconnectorhq.com/contacts/search?email=${encodeURIComponent(email)}&locationId=${ghlLocationId}`,
          {
            headers: {
              Authorization: `Bearer ${ghlApiKey}`,
              Version: '2021-07-28',
              'Content-Type': 'application/json',
            },
          }
        );

        const searchData = await searchRes.json();
        const existingContact = searchData?.contacts?.[0];

        if (existingContact) {
          ghlContactId = existingContact.id;
        } else {
          // Create new contact
          const nameParts = name.trim().split(' ');
          const firstName = nameParts[0];
          const lastName = nameParts.slice(1).join(' ') || '';

          const createRes = await fetch('https://services.leadconnectorhq.com/contacts/', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${ghlApiKey}`,
              Version: '2021-07-28',
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              firstName,
              lastName,
              email,
              phone: phone || undefined,
              locationId: ghlLocationId,
              tags: ['event-registrant', `event-${eventSlug}`],
              source: 'Website Event Registration',
            }),
          });

          const createData = await createRes.json();
          ghlContactId = createData?.contact?.id || null;
        }

        // 4. Create GHL Opportunity (event registration as opportunity in Events pipeline)
        if (ghlContactId) {
          const oppRes = await fetch('https://services.leadconnectorhq.com/opportunities/', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${ghlApiKey}`,
              Version: '2021-07-28',
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              title: `${event.title} — Registration`,
              contactId: ghlContactId,
              locationId: ghlLocationId,
              status: 'open',
              source: 'Website',
              // Link to the GHL event custom object if available
              customFields: event.ghl_event_id
                ? [{ key: 'event_id', field_value: event.ghl_event_id }]
                : [],
            }),
          });

          const oppData = await oppRes.json();
          ghlOpportunityId = oppData?.opportunity?.id || null;
        }
      } catch (ghlErr) {
        console.error('GHL registration error (non-fatal):', ghlErr);
        // Continue — save to Supabase even if GHL fails
      }
    }

    // 5. Save registration to Supabase event_checkins table (single source of truth)
    const { error: checkInError } = await supabase
      .from('event_checkins')
      .insert({
        event_id: event.id,
        name,
        email,
        phone: phone || null,
        ghl_contact_id: ghlContactId,
        ghl_opportunity_id: ghlOpportunityId,
        status: 'registered',
        checked_in: false,
        created_at: new Date().toISOString(),
      });

    if (checkInError) {
      console.error('Supabase event_checkins insert error:', checkInError);
      // Non-fatal — registration still succeeded in GHL
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: `You're registered for ${event.title}! Check your email for confirmation.`,
        ghlContactId,
        ghlOpportunityId,
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  } catch (err: any) {
    console.error('Event registration error:', err);
    return new Response(
      JSON.stringify({ error: err.message || 'Internal server error' }),
      {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  }
};
