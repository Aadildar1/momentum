const pad = (n: number) => String(n).padStart(2, '0');

export const toKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromKey = (k: string) => {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const todayKey = () => toKey(new Date());
export const addDays = (d: Date, n: number) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
export const addKey = (k: string, n: number) => toKey(addDays(fromKey(k), n));
/** Monday-based start of week */
export const startOfWeek = (d: Date) => addDays(d, -((d.getDay() + 6) % 7));
export const rangeKeys = (from: string, to: string) => {
  const out: string[] = [];
  for (let k = from; k <= to; k = addKey(k, 1)) out.push(k);
  return out;
};
export const weekday = (k: string) => fromKey(k).getDay();

const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(undefined, o);
const fShortDay = fmt({ weekday: 'short' });
const fLong = fmt({ weekday: 'long', day: 'numeric', month: 'long' });
const fDayMonth = fmt({ day: 'numeric', month: 'short' });
const fMonthYear = fmt({ month: 'long', year: 'numeric' });

export const shortDay = (k: string) => fShortDay.format(fromKey(k));
export const longDate = (k: string) => fLong.format(fromKey(k));
export const dayMonth = (k: string) => fDayMonth.format(fromKey(k));
export const monthYear = (d: Date) => fMonthYear.format(d);
export const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const relativeLabel = (k: string) => {
  const t = todayKey();
  if (k === t) return 'Today';
  if (k === addKey(t, 1)) return 'Tomorrow';
  if (k === addKey(t, -1)) return 'Yesterday';
  return longDate(k);
};

export const formatTime = (t: string | null) => {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(2000, 0, 1, h, m));
};
