import type { APIRoute } from 'astro';
import { submitContactToGHL } from '../../lib/ghl';
import { supabase } from '../../lib/supabase';

export const POST: APIRoute = async ({ request }) => {
  try {
    const body = await request.json();
    const {
      firstName,
      lastName,
      email,
      phone,
      subject,
      message,
      churchSlug = 'axon-church',
      locationId = 'CyALeAwHJ8XOZYa39Hbf'
    } = body;

    // Basic validation
    if (!firstName || !lastName || !email) {
      return new Response(
        JSON.stringify({ success: false, error: 'Name and email are required' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Get church ID from Supabase
    const { data: church } = await supabase
      .from('churches')
      .select('id')
      .eq('slug', churchSlug)
      .single();

    // Submit to GoHighLevel via MCP
    const ghlResult = await submitContactToGHL({
      firstName,
      lastName,
      email,
      phone,
      subject,
      message,
      locationId,
      churchName: 'Honor Church',
    });

    // Save submission to Supabase
    if (church?.id) {
      await supabase.from('contact_submissions').insert({
        church_id: church.id,
        full_name: `${firstName} ${lastName}`,
        email,
        phone: phone || null,
        subject: subject || null,
        message: message || null,
        ghl_contact_id: ghlResult.contactId || null,
        source: 'website',
        ip_address: request.headers.get('x-forwarded-for') || null
      });
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: "Thank you! We'll be in touch soon.",
        contactId: ghlResult.contactId
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );

  } catch (err) {
    console.error('Contact API error:', err);
    return new Response(
      JSON.stringify({ success: false, error: 'Server error. Please try again.' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
