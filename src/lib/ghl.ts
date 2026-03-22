/**
 * GoHighLevel API helper
 * Used server-side only (API endpoint) to submit contacts and trigger workflows
 */

const GHL_PIT = import.meta.env.GHL_API_KEY;
const GHL_MCP_URL = 'https://services.leadconnectorhq.com/mcp/';

interface ContactPayload {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  subject?: string;
  message?: string;
  locationId: string;
  churchName?: string;
  visitSource?: string;
  connectionInterest?: string;
  prayerRequest?: string;
  tags?: string[];
}

interface GHLResponse {
  success: boolean;
  contactId?: string;
  error?: string;
}

async function callGHLMCP(toolName: string, params: Record<string, unknown>): Promise<unknown> {
  const payload = {
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/call',
    params: { name: toolName, arguments: params }
  };

  const res = await fetch(GHL_MCP_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${GHL_PIT}`,
      'locationId': params.body_locationId as string || 'CyALeAwHJ8XOZYa39Hbf',
      'Content-Type': 'application/json',
      'Accept': 'application/json, text/event-stream'
    },
    body: JSON.stringify(payload)
  });

  const raw = await res.text();
  // Parse SSE format
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (trimmed.startsWith('data:')) {
      try {
        const parsed = JSON.parse(trimmed.slice(5).trim());
        const content = parsed?.result?.content || [];
        for (const c of content) {
          if (c.type === 'text') {
            try { return JSON.parse(c.text); } catch { return c.text; }
          }
        }
        return parsed;
      } catch { /* continue */ }
    }
  }
  try { return JSON.parse(raw); } catch { return { raw }; }
}

/**
 * Determine GHL tags and pipeline stage based on form subject
 */
function getTagsForSubject(subject: string): string[] {
  const base = ['axon-church-website'];
  const s = subject.toLowerCase();
  if (s.includes('prayer')) return [...base, 'prayer-request'];
  if (s.includes('bapti')) return [...base, 'baptism-interest', 'connection-interest'];
  if (s.includes('member')) return [...base, 'membership-interest', 'connection-interest'];
  if (s.includes('visit') || s.includes('plan')) return [...base, 'plan-your-visit', 'new-guest'];
  if (s.includes('volunteer') || s.includes('serve')) return [...base, 'connection-interest'];
  return [...base, 'general-contact', 'new-guest'];
}

/**
 * Submit a contact form to GoHighLevel via MCP
 */
export async function submitContactToGHL(payload: ContactPayload): Promise<GHLResponse> {
  try {
    const tags = payload.tags || getTagsForSubject(payload.subject || '');

    // Build custom fields array
    const customFields: Array<{ id: string; value: string }> = [];
    if (payload.churchName) {
      customFields.push({ id: 'a9V21rHTv7dpyMqLufvT', value: payload.churchName });
    }
    if (payload.visitSource) {
      customFields.push({ id: 'VK65dEBnBdyRVnNRFwVC', value: payload.visitSource });
    }
    if (payload.connectionInterest) {
      customFields.push({ id: '8YhjwPsSlrj6Mtq5KYC0', value: payload.connectionInterest });
    }
    if (payload.prayerRequest) {
      customFields.push({ id: 'OJjYUKeCtoclMyEb0bGg', value: payload.prayerRequest });
    }

    const data = await callGHLMCP('contacts_upsert-contact', {
      body_firstName: payload.firstName,
      body_lastName: payload.lastName,
      body_email: payload.email,
      body_phone: payload.phone || '',
      body_locationId: payload.locationId,
      body_source: 'website',
      body_tags: tags,
      ...(customFields.length > 0 && { body_customFields: customFields })
    }) as Record<string, unknown>;

    const contact = (data as Record<string, unknown>)?.data as Record<string, unknown>;
    const contactObj = contact?.contact as Record<string, unknown>;
    const contactId = contactObj?.id as string || '';

    if (contactId) {
      return { success: true, contactId };
    }

    return { success: false, error: 'No contact ID returned' };
  } catch (err) {
    console.error('GHL submission error:', err);
    return { success: false, error: String(err) };
  }
}
