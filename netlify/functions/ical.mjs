// Fetches a Google Calendar iCal feed on the server, because browsers block
// reading calendar.google.com directly (CORS). The secret link is sent in the
// request body (never in the URL) and is not logged or stored.

const ALLOWED_HOSTS = ['calendar.google.com'];
const MAX_BYTES = 8_000_000;
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};
const reply = (body, status = 200, extra = {}) =>
  new Response(body, { status, headers: { ...CORS, 'Cache-Control': 'no-store', ...extra } });

export default async (req) => {
  if (req.method === 'OPTIONS') return reply(null, 204);
  if (req.method !== 'POST') return reply('Use POST', 405);

  let url;
  try {
    const { url: raw } = await req.json();
    url = new URL(String(raw).trim().replace(/^webcal:/i, 'https:'));
  } catch {
    return reply('Send {"url": "<your calendar link>"}', 400);
  }
  if (url.protocol !== 'https:' || !ALLOWED_HOSTS.includes(url.hostname)) {
    return reply('Only Google Calendar links (calendar.google.com) are supported', 400);
  }

  let res;
  try {
    res = await fetch(url, { headers: { Accept: 'text/calendar' }, redirect: 'follow' });
  } catch {
    return reply('Could not reach Google Calendar', 502);
  }
  if (!res.ok) {
    return reply(res.status === 404 ? 'Google says this calendar link does not exist (it may have been reset)' : `Google Calendar answered ${res.status}`, 502);
  }
  const text = await res.text();
  if (text.length > MAX_BYTES) return reply('Calendar is too large', 413);
  if (!text.includes('BEGIN:VCALENDAR')) return reply('That link did not return a calendar', 502);
  return reply(text, 200, { 'Content-Type': 'text/calendar; charset=utf-8' });
};
