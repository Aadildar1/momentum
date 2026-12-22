import ICAL from 'ical.js';
import { supabase } from './backend';
import { addKey, toKey, todayKey } from './date';
import { isNative } from './native';

/** An event read from Google Calendar (read-only in Momentum). */
export type ExternalEvent = {
  id: string;
  title: string;
  /** yyyy-mm-dd */
  date: string;
  /** HH:MM, or null for all-day events */
  time: string | null;
  endTime: string | null;
  location: string;
};

const LOCAL_URL_KEY = 'momentum:gcal-url';
const CACHE_KEY = 'momentum:gcal-cache:v1';
const META_KEY = 'gcal_ical_url';
/** The live site's function; the Android app has no server of its own to call. */
const SITE = 'https://resonant-shortbread-90ebd8.netlify.app';
const PROXY = `${isNative ? SITE : ''}/.netlify/functions/ical`;
/** Events from this many days back up to this many days ahead are kept. */
const PAST_DAYS = 90;
const FUTURE_DAYS = 180;

/* ---------------- where the secret link is kept ---------------- */
// Signed in: in your Supabase account (so phone and laptop share it).
// Not signed in: only on this device.

export async function loadIcalUrl(): Promise<string | null> {
  if (supabase) {
    const { data } = await supabase.auth.getSession();
    if (data.session) {
      const { data: u } = await supabase.auth.getUser();
      return ((u.user ?? data.session.user).user_metadata?.[META_KEY] as string | undefined) || null;
    }
  }
  return localStorage.getItem(LOCAL_URL_KEY);
}

export async function saveIcalUrl(url: string | null) {
  if (supabase && (await supabase.auth.getSession()).data.session) {
    const { error } = await supabase.auth.updateUser({ data: { [META_KEY]: url } });
    if (error) throw new Error(error.message);
  } else if (url) localStorage.setItem(LOCAL_URL_KEY, url);
  else localStorage.removeItem(LOCAL_URL_KEY);
  if (!url) localStorage.removeItem(CACHE_KEY);
}

export function looksLikeIcalUrl(url: string) {
  try {
    const u = new URL(url.trim().replace(/^webcal:/i, 'https:'));
    return u.hostname === 'calendar.google.com' && /\.ics$/i.test(u.pathname);
  } catch {
    return false;
  }
}

/* ---------------- cache ---------------- */

export type GcalCache = { fetchedAt: number; events: ExternalEvent[] };
export function readGcalCache(): GcalCache | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/* ---------------- fetch + parse ---------------- */

const pad = (n: number) => String(n).padStart(2, '0');
const hhmm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const dateOf = (t: ICAL.Time) => `${t.year}-${pad(t.month)}-${pad(t.day)}`;

/** Turn an iCal file into dated events, expanding repeating events within the window. */
export function parseIcs(text: string): ExternalEvent[] {
  const root = new ICAL.Component(ICAL.parse(text));
  for (const tz of root.getAllSubcomponents('vtimezone')) {
    try {
      ICAL.TimezoneService.register(new ICAL.Timezone(tz));
    } catch {
      /* already registered */
    }
  }
  const from = addKey(todayKey(), -PAST_DAYS);
  const to = addKey(todayKey(), FUTURE_DAYS);
  const windowStart = ICAL.Time.fromDateString(from);
  const windowEnd = ICAL.Time.fromDateString(to);

  // Group by UID so moved/cancelled single occurrences replace the series' normal ones.
  const byUid = new Map<string, { base?: ICAL.Event; exceptions: ICAL.Event[] }>();
  for (const ve of root.getAllSubcomponents('vevent')) {
    if (String(ve.getFirstPropertyValue('status') ?? '').toUpperCase() === 'CANCELLED' && !ve.hasProperty('recurrence-id')) continue;
    const ev = new ICAL.Event(ve);
    const g = byUid.get(ev.uid) ?? { exceptions: [] };
    if (ev.isRecurrenceException()) g.exceptions.push(ev);
    else g.base = ev;
    byUid.set(ev.uid, g);
  }

  const out: ExternalEvent[] = [];
  const push = (uid: string, title: string, location: string, start: ICAL.Time, end: ICAL.Time | null) => {
    const allDay = start.isDate;
    let date: string;
    let time: string | null = null;
    let endTime: string | null = null;
    if (allDay) date = dateOf(start);
    else {
      const s = start.toJSDate();
      date = toKey(s);
      time = hhmm(s);
      if (end) endTime = hhmm(end.toJSDate());
    }
    if (date < from || date > to) return;
    out.push({ id: `${uid}@${date}${time ?? ''}`, title: title || '(No title)', date, time, endTime, location });
    // Multi-day all-day events: show on each day.
    if (allDay && end) {
      const last = addKey(dateOf(end), -1);
      for (let k = addKey(date, 1); k <= last && k <= to; k = addKey(k, 1)) {
        out.push({ id: `${uid}@${k}`, title: title || '(No title)', date: k, time: null, endTime: null, location });
      }
    }
  };

  for (const [uid, g] of byUid) {
    const base = g.base;
    if (!base) {
      // Only exceptions present: show them as single events.
      for (const ex of g.exceptions) if (String(ex.component.getFirstPropertyValue('status') ?? '').toUpperCase() !== 'CANCELLED') push(uid, ex.summary, ex.location ?? '', ex.startDate, ex.endDate);
      continue;
    }
    for (const ex of g.exceptions) base.relateException(ex);
    if (!base.isRecurring()) {
      push(uid, base.summary, base.location ?? '', base.startDate, base.endDate);
      continue;
    }
    const it = base.iterator();
    let next: ICAL.Time | null;
    let guard = 0;
    while ((next = it.next()) && guard++ < 2000) {
      if (next.compare(windowEnd) > 0) break;
      const occ = base.getOccurrenceDetails(next);
      if (occ.endDate.compare(windowStart) < 0) continue;
      const status = String(occ.item.component.getFirstPropertyValue('status') ?? '').toUpperCase();
      if (status === 'CANCELLED') continue;
      push(uid, occ.item.summary, occ.item.location ?? '', occ.startDate, occ.endDate);
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? ''));
}

export async function fetchGcal(url: string): Promise<GcalCache> {
  const res = await fetch(PROXY, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: url.trim() }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(text || `Sync failed (${res.status})`);
  const cache = { fetchedAt: Date.now(), events: parseIcs(text) };
  localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  return cache;
}
