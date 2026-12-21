import { useEffect, useRef, useState } from 'react';
import { EntryCard, sortEntries, useDayEntries, type Entry } from '../components/Agenda';
import { Icon } from '../components/Icon';
import { MiniMonth } from '../components/MiniMonth';
import { TaskForm } from '../components/TaskForm';
import { Check } from '../components/ui';
import { addDays, addKey, formatTime, fromKey, shortDay, startOfWeek, toKey, todayKey } from '../lib/date';
import { habitsDueOn } from '../lib/stats';
import { useStore } from '../lib/store';
import type { ItemKind } from '../lib/types';

const nowHHMM = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

function DayBlock({ date, selected, onAdd }: { date: string; selected: boolean; onAdd: (k: string) => void }) {
  const { entries, editors } = useDayEntries(date);
  const ref = useRef<HTMLElement>(null);
  const today = todayKey();
  const list = [...entries].sort(sortEntries);
  const now = nowHHMM();
  // Index where the red "now" line goes (before the first timed entry later than now).
  const nowAt = date === today && list.some((e) => e.time) ? list.findIndex((e) => !e.time || e.time > now) : -1;
  const nowLine = <li key="now" className="now-line" aria-label={`Now, ${formatTime(now)}`}><span /></li>;

  const mounted = useRef(false);
  useEffect(() => {
    // On phones, don't jump past the month picker when the page first opens.
    const first = !mounted.current;
    mounted.current = true;
    if (selected && (!first || window.innerWidth >= 900)) ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [selected]);

  const items: React.ReactNode[] = [];
  list.forEach((e: Entry, i) => {
    if (i === nowAt) items.push(nowLine);
    items.push(<EntryCard key={e.key} e={e} />);
  });
  if (date === today && list.length > 0 && list.every((e) => e.time && e.time <= now)) items.push(nowLine);

  return (
    <section ref={ref} className={`dayblock${date === today ? ' today' : ''}${selected ? ' on' : ''}`}>
      <header className="dayblock-date">
        <span className="big-num">{String(fromKey(date).getDate()).padStart(2, '0')}</span>
        <span className="big-dow">{shortDay(date)}</span>
      </header>
      <div className="dayblock-items">
        {list.length === 0 ? (
          <div className="ghost-card"><Icon name="day" size={20} /><span>Nothing planned yet</span></div>
        ) : (
          <ul className="ecards">{items}</ul>
        )}
        <button className="round-add" onClick={() => onAdd(date)} aria-label={`Add to ${date}`}><Icon name="plus" size={18} /></button>
      </div>
      {editors}
    </section>
  );
}

/** Calendar page: desk-calendar panel on the left, the week day by day on the right. */
export function CalendarView({ date, setDate }: { date: string; setDate: (k: string) => void }) {
  const { data, isDone, toggleHabit, toggleTask } = useStore();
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
          {events.length === 0 ? <p className="side-empty">No events</p> : events.map((t) => (
            <div key={t.id} className={`side-row${t.done ? ' done' : ''}`}>
              <i className="side-dot event" />
              <span className="side-title">{t.title}</span>
              <span className="side-time">{t.time ? formatTime(t.time) : ''}</span>
            </div>
          ))}
        </div>
        <div className="side-section">
          <div className="side-section-head"><span>Tasks</span><button className="icon-btn sm" onClick={() => setAdding({ date, kind: 'task' })} aria-label="Add task"><Icon name="plus" size={18} /></button></div>
          {tasks.length === 0 ? <p className="side-empty">No tasks</p> : tasks.map((t) => (
            <div key={t.id} className={`side-row${t.done ? ' done' : ''}`}>
              <span className="side-title">{t.title}</span>
              <Check checked={t.done} onClick={() => toggleTask(t.id)} label={`Mark ${t.title} done`} />
            </div>
          ))}
        </div>
        {habits.length > 0 && (
          <div className="side-section">
            <div className="side-section-head"><span>Habits</span></div>
            {habits.map((h) => (
              <div key={h.id} className={`side-row${isDone(h.id, date) ? ' done' : ''}`}>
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
