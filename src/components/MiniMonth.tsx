import { addDays, fromKey, startOfWeek, toKey, todayKey } from '../lib/date';
import { useExternal } from '../lib/external';
import { useStore } from '../lib/store';

/** Compact month picker with a dot per scheduled item, like a desk calendar. */
export function MiniMonth({ value, onChange }: { value: string; onChange: (k: string) => void }) {
  const { data } = useStore();
  const d = fromKey(value);
  const first = new Date(d.getFullYear(), d.getMonth(), 1);
  const days = Array.from({ length: 42 }, (_, i) => toKey(addDays(startOfWeek(first), i)));
  const today = todayKey();
  const byDay = new Map<string, string[]>();
  const { byDate: google } = useExternal();
  for (const [day, evs] of google) byDay.set(day, evs.map(() => 'gcal'));
  for (const t of data.tasks) byDay.set(t.date, [...(byDay.get(t.date) ?? []), t.kind]);
  return (
    <div className="mini">
      {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((w) => <span key={w} className="mini-dow">{w}</span>)}
      {days.map((k) => {
        const kinds = byDay.get(k) ?? [];
        return (
          <button
            key={k}
            className={`mini-day${fromKey(k).getMonth() !== d.getMonth() ? ' out' : ''}${k === today ? ' today' : ''}${k === value ? ' on' : ''}`}
            onClick={() => onChange(k)}
          >
            <span className="mini-num">{fromKey(k).getDate()}</span>
            <span className="mini-dots">
              {kinds.slice(0, 3).map((kind, i) => <i key={i} className={kind} />)}
            </span>
          </button>
        );
      })}
    </div>
  );
}
