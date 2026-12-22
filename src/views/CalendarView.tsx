import { useEffect, useRef, useState } from 'react';
import { EntryCard, sortEntries, stagger, useDayEntries, type Entry } from '../components/Agenda';
import { Icon } from '../components/Icon';
import { MiniMonth } from '../components/MiniMonth';
import { TaskForm } from '../components/TaskForm';
import { Check } from '../components/ui';
import { addDays, addKey, formatTime, fromKey, shortDay, startOfWeek, toKey, todayKey } from '../lib/date';
import { habitsDueOn } from '../lib/stats';
import { useExternal } from '../lib/external';
import { useStore } from '../lib/store';
import type { ItemKind } from '../lib/types';

const nowHHMM = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const STEP = 200; // ms between cards

/**
 * Days that scroll into view at the same moment still come in one after another:
 * each day takes the next free start time (after the previous day's first cards).
 */
let queueFree = 0;
function claimStart(cards: number) {
  const now = performance.now();
  const start = Math.max(now, queueFree);
  queueFree = start + 220 + Math.min(cards, 3) * STEP;
  return Math.round(start - now);
}

function DayBlock({ date, selected, onAdd }: { date: string; selected: boolean; onAdd: (k: string) => void }) {
  const { entries, editors } = useDayEntries(date);
  const ref = useRef<HTMLElement>(null);
  const today = todayKey();
  const list = [...entries].sort(sortEntries);
  const now = nowHHMM();
  // Index where the red "now" line goes (before the first timed entry later than now).
  const nowAt = date === today && list.some((e) => e.time) ? list.findIndex((e) => !e.time || e.time > now) : -1;
  const nowLine = <li key="now" className="now-line" aria-label={`Now, ${formatTime(now)}`}><span /></li>;

  // Scroll to a day when you pick it. On first open only on laptops: on phones that
  // would jump past the month picker (and reveal every day on the way).
  const wasSelected = useRef<boolean | null>(null);
  useEffect(() => {
    const initial = wasSelected.current === null;
    const picked = selected && wasSelected.current === false;
    wasSelected.current = selected;
    if (picked || (initial && selected && window.innerWidth >= 900)) ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [selected]);

  // Animate this day only when it scrolls into view: its date first, then its cards one by one.
  const [start, setStart] = useState<number | null>(null);
  const cardCount = list.length;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setStart(claimStart(cardCount));
        io.disconnect();
      },
      { threshold: 0.12, rootMargin: '0px 0px -6% 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []); // eslint-disable-line
  const dayStart = start ?? 0;
  const items: React.ReactNode[] = [];
  list.forEach((e: Entry, i) => {
    if (i === nowAt) items.push(nowLine);
    items.push(<EntryCard key={e.key} e={e} delay={dayStart + 180 + Math.min(i, 10) * STEP} />);
  });
  if (date === today && list.length > 0 && list.every((e) => e.time && e.time <= now)) items.push(nowLine);

  return (
    <section ref={ref} className={`dayblock${date === today ? ' today' : ''}${selected ? ' on' : ''}${start == null ? ' waiting' : ''}`}>
      <header className="dayblock-date" style={{ '--d': `${dayStart}ms` } as React.CSSProperties}>
        <span className="big-num">{String(fromKey(date).getDate()).padStart(2, '0')}</span>
        <span className="big-dow">{shortDay(date)}</span>
      </header>
      <div className="dayblock-items">
        {list.length === 0 ? (
          <div className="ghost-card" style={{ '--d': `${dayStart + 180}ms` } as React.CSSProperties}><Icon name="day" size={20} /><span>Nothing planned yet</span></div>
        ) : (
          <ul className="ecards">{items}</ul>
        )}
        <button className="round-add" style={{ '--d': `${dayStart + 180 + Math.min(list.length, 10) * STEP}ms` } as React.CSSProperties} onClick={() => onAdd(date)} aria-label={`Add to ${date}`}><Icon name="plus" size={18} /></button>
      </div>
      {editors}
    </section>
  );
}

/** Calendar page: desk-calendar panel on the left, the week day by day on the right. */
export function CalendarView({ date, setDate }: { date: string; setDate: (k: string) => void }) {
  const { data, isDone, toggleHabit, toggleTask } = useStore();
  const { byDate: googleByDate } = useExternal();
  const [adding, setAdding] = useState<{ date: string; kind: ItemKind } | null>(null);
  const today = todayKey();
  const d = fromKey(date);
  const week = Array.from({ length: 7 }, (_, i) => toKey(addDays(startOfWeek(d), i)));
  const dayTasks = data.tasks.filter((t) => t.date === date).sort((a, b) => (a.time ?? '99').localeCompare(b.time ?? '99'));
  const events = dayTasks.filter((t) => t.kind === 'event');
  const tasks = dayTasks.filter((t) => t.kind === 'task');
  const habits = habitsDueOn(data.habits, date);
  const monthName = d.toLocaleString(undefined, { month: 'long' });

  return (
    <div className="calendar">
      <aside className="cal-side">
        <div className="cal-side-head">
          <h2>{monthName} <span className="muted-year">{d.getFullYear()}</span></h2>
          <div className="head-tools">
            <button className="icon-btn sm" onClick={() => setDate(toKey(new Date(d.getFullYear(), d.getMonth() - 1, 1)))} aria-label="Previous month"><Icon name="left" size={18} /></button>
            <button className="icon-btn sm" onClick={() => setDate(toKey(new Date(d.getFullYear(), d.getMonth() + 1, 1)))} aria-label="Next month"><Icon name="right" size={18} /></button>
          </div>
        </div>
        <MiniMonth value={date} onChange={setDate} />

        <div className="side-section">
          <div className="side-section-head"><span>Events</span><button className="icon-btn sm" onClick={() => setAdding({ date, kind: 'event' })} aria-label="Add event"><Icon name="plus" size={18} /></button></div>
          {events.length === 0 && !(googleByDate.get(date) ?? []).length ? <p className="side-empty">No events</p> : null}
          {(googleByDate.get(date) ?? []).map((g, i) => (
            <div key={g.id} className="side-row" style={{ '--d': `${stagger(i, 200, STEP)}ms` } as React.CSSProperties} title="From Google Calendar">
              <i className="side-dot gcal" />
              <span className="side-title">{g.title}</span>
              <span className="side-time">{g.time ? formatTime(g.time) : 'All day'}</span>
            </div>
          ))}
          {events.map((t, i) => (
            <div key={t.id} className={`side-row${t.done ? ' done' : ''}`} style={{ '--d': `${stagger((googleByDate.get(date) ?? []).length + i, 200, STEP)}ms` } as React.CSSProperties}>
              <i className="side-dot event" />
              <span className="side-title">{t.title}</span>
              <span className="side-time">{t.time ? formatTime(t.time) : ''}</span>
            </div>
          ))}
        </div>
        <div className="side-section">
          <div className="side-section-head"><span>Tasks</span><button className="icon-btn sm" onClick={() => setAdding({ date, kind: 'task' })} aria-label="Add task"><Icon name="plus" size={18} /></button></div>
          {tasks.length === 0 ? <p className="side-empty">No tasks</p> : tasks.map((t, i) => (
            <div key={t.id} className={`side-row${t.done ? ' done' : ''}`} style={{ '--d': `${stagger(i, 200, STEP)}ms` } as React.CSSProperties}>
              <span className="side-title">{t.title}</span>
              <Check checked={t.done} onClick={() => toggleTask(t.id)} label={`Mark ${t.title} done`} />
            </div>
          ))}
        </div>
        {habits.length > 0 && (
          <div className="side-section">
            <div className="side-section-head"><span>Habits</span></div>
            {habits.map((h, i) => (
              <div key={h.id} className={`side-row${isDone(h.id, date) ? ' done' : ''}`} style={{ '--d': `${stagger(i, 200, STEP)}ms` } as React.CSSProperties}>
                <i className="side-dot" style={{ background: h.color }} />
                <span className="side-title">{h.name}</span>
                {date <= today && <Check checked={isDone(h.id, date)} color={h.color} onClick={() => toggleHabit(h.id, date)} label={`Mark ${h.name} done`} />}
              </div>
            ))}
          </div>
        )}
      </aside>

      <div className="cal-main">
        <div className="cal-main-head">
          <h1 className="cal-title">{monthName} <span className="muted-year">{d.getFullYear()}</span></h1>
          <div className="head-tools">
            <button className="btn outline sm" onClick={() => setDate(today)}>Today</button>
            <button className="icon-btn" onClick={() => setDate(addKey(date, -7))} aria-label="Previous week"><Icon name="left" /></button>
            <button className="icon-btn" onClick={() => setDate(addKey(date, 7))} aria-label="Next week"><Icon name="right" /></button>
            <button className="btn filled pill" onClick={() => setAdding({ date, kind: 'event' })}><Icon name="plus" size={16} /> New</button>
          </div>
        </div>
        <div className="week-agenda">
          {week.map((k) => <DayBlock key={k} date={k} selected={k === date} onAdd={(day) => setAdding({ date: day, kind: 'task' })} />)}
        </div>
      </div>
      {adding && <TaskForm date={adding.date} kind={adding.kind} onClose={() => setAdding(null)} />}
    </div>
  );
}
