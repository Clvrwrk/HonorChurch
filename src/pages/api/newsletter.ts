import type { APIRoute } from 'astro';

export const POST: APIRoute = async ({ request }) => {
  try {
    const body = await request.json();
    const { email } = body;

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    if (!email || typeof email !== 'string' || !emailRegex.test(email) || email.length > 254) {
      return new Response(JSON.stringify({ error: 'Valid email required' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const ghlApiKey = import.meta.env.GHL_API_KEY;
    const ghlLocationId = import.meta.env.GHL_LOCATION_ID;

    if (!ghlApiKey || !ghlLocationId) {
      // Gracefully succeed if GHL not configured (dev/staging)
      console.warn('GHL not configured, skipping newsletter subscription');
      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Create or update contact in GHL
    const ghlResponse = await fetch('https://rest.gohighlevel.com/v1/contacts/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${ghlApiKey}`,
      },
      body: JSON.stringify({
        email,
        locationId: ghlLocationId,
        tags: ['newsletter', 'events-page'],
        source: 'Events Page Newsletter',
      }),
    });

    if (!ghlResponse.ok) {
      const errText = await ghlResponse.text();
      console.error('GHL newsletter error:', errText);
      // Still return success to user (don't expose internal errors)
      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error('Newsletter API error:', err);
    return new Response(JSON.stringify({ error: 'Internal server error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
