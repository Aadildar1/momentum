import { useState } from 'react';
import { formatTime, todayKey } from '../lib/date';
import { useExternal } from '../lib/external';
import { newId } from '../lib/id';
import { currentStreak, habitsDueOn, logKey } from '../lib/stats';
import { useStore } from '../lib/store';
import type { Habit, Task } from '../lib/types';
import { HabitForm } from './HabitForm';
import { Icon } from './Icon';
import { TaskForm } from './TaskForm';
import { Check } from './ui';

export type Entry = {
  key: string;
  kind: 'habit' | 'task' | 'event' | 'gcal';
  title: string;
  time: string | null;
  done: boolean;
  color: string;
  label: string;
  note: string;
  rank: number;
  locked: boolean;
  toggle: () => void;
  open: () => void;
};

const PRIO_RANK = { high: 0, medium: 1, low: 2 };
export const sortEntries = (a: Entry, b: Entry) =>
  (a.time ?? '24:00').localeCompare(b.time ?? '24:00') || a.rank - b.rank || a.title.localeCompare(b.title);

const nowHHMM = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/** All habits, tasks and events of a day as one list of entries (Google events included, read-only). */
export function useDayEntries(date: string) {
  const { data, logs, toggleHabit, toggleTask } = useStore();
  const { byDate } = useExternal();
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const today = todayKey();
  const entries: Entry[] = [
    ...habitsDueOn(data.habits, date).map((h): Entry => {
      const streak = currentStreak(h, logs);
      return {
        key: `h${h.id}`,
        kind: 'habit',
        title: h.name,
        time: null,
        done: logs.has(logKey(h.id, date)),
        color: h.color,
        label: 'Habit',
        note: date === today && streak > 1 ? `${streak}-day streak` : '',
        rank: 3 + h.sortOrder / 1000,
        locked: date > today,
        toggle: () => toggleHabit(h.id, date),
        open: () => setEditingHabit(h),
      };
    }),
    ...data.tasks
      .filter((t) => t.date === date)
      .map((t): Entry => ({
        key: `t${t.id}`,
        kind: t.kind,
        title: t.title,
        time: t.time,
        done: t.done,
        color: t.kind === 'event' ? 'var(--event)' : 'var(--task)',
        label: (t.kind === 'event' ? 'Event' : 'Task') + (t.priority === 'high' ? ' · High priority' : ''),
        note: t.notes,
        rank: t.kind === 'event' ? 0 : 1 + PRIO_RANK[t.priority] / 10,
        locked: false,
        toggle: () => toggleTask(t.id),
        open: () => setEditingTask(t),
      })),
    ...(byDate.get(date) ?? []).map((g): Entry => ({
      key: `g${g.id}`,
      kind: 'gcal',
      title: g.title,
      time: g.time,
      // A Google event counts as "over" once its day (or end time today) has passed.
      done: date < today || (date === today && !!(g.endTime ?? g.time) && (g.endTime ?? g.time)! <= nowHHMM()),
      color: 'var(--gcal)',
      label: 'Google Calendar' + (g.time ? (g.endTime ? ` · until ${formatTime(g.endTime)}` : '') : ' · All day'),
      note: g.location,
      rank: -1,
      locked: true,
      toggle: () => {},
      open: () => {},
    })),
  ];
  const editors = (
    <>
      {editingTask && <TaskForm task={editingTask} date={date} onClose={() => setEditingTask(null)} />}
      {editingHabit && <HabitForm habit={editingHabit} onClose={() => setEditingHabit(null)} />}
    </>
  );
  return { entries, editors };
}

export function EntryCard({ e, delay = 0 }: { e: Entry; delay?: number }) {
  const [main, suffix] = e.time ? formatTime(e.time).split(/\s(?=[AaPp][Mm])/) : ['', ''];
  return (
    <li className={`ecard${e.done ? ' done' : ''}${e.time ? '' : ' compact'}${e.kind === 'gcal' ? ' gcal' : ''}`} style={{ '--d': `${delay}ms` } as React.CSSProperties} onClick={e.open}>
      {e.time && (
        <div className="ecard-time">
          {main}
          {suffix && <small>{suffix}</small>}
        </div>
      )}
      <span className="ecard-line" style={{ background: e.color }} />
      <div className="ecard-body">
        <div className="ecard-label" style={{ color: e.done ? undefined : e.color }}>{e.label}</div>
        <div className="ecard-title">{e.title}</div>
        {e.note && <div className="ecard-note">{e.note}</div>}
      </div>
      {!e.locked && <Check checked={e.done} color={e.kind === 'habit' ? e.color : undefined} onClick={e.toggle} label={`Mark ${e.title} ${e.done ? 'not done' : 'done'}`} />}
    </li>
  );
}

/** Start time for the n-th card: after the page header, then one every 0.2 s. */
export const stagger = (n: number, base = 120, step = 200) => base + Math.min(n, 12) * step;

/** One day: quick add, still-to-do first, completed below. */
export function Agenda({ date }: { date: string }) {
  const { data, saveTask } = useStore();
  const { entries, editors } = useDayEntries(date);
  const [showDone, setShowDone] = useState(true);
  const [quick, setQuick] = useState('');
  const today = todayKey();
  const past = date < today;
  const google = entries.filter((e) => e.kind === 'gcal').sort(sortEntries);
  const own = entries.filter((e) => e.kind !== 'gcal');
  const pending = own.filter((e) => !e.done).sort(sortEntries);
  const done = own.filter((e) => e.done).sort(sortEntries);

  const quickAdd = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!quick.trim()) return;
    saveTask({ id: newId(), title: quick.trim(), date, time: null, done: false, kind: 'task', priority: 'medium', notes: '', remindMinutes: null });
    setQuick('');
  };

  return (
    <div className="agenda">
      <form onSubmit={quickAdd} className="quick-add">
        <Icon name="plus" size={18} />
        <input value={quick} onChange={(e) => setQuick(e.target.value)} placeholder="Add a task for this day" aria-label="Add a task" />
        {quick.trim() && <button className="btn filled sm">Add</button>}
      </form>

      {entries.length === 0 ? (
        <div className="ghost-card">
          <Icon name="day" size={22} />
          <span>{data.habits.length ? 'Nothing scheduled for this day' : 'No habits yet. Create one from the + button.'}</span>
        </div>
      ) : (
        <>
          {google.length > 0 && (
            <section className="agenda-section">
              <h3 className="section-title">
                <span className="g-dot" /> Google Calendar <span className="count">{google.length}</span>
              </h3>
              <ul className="ecards">{google.map((e, i) => <EntryCard key={e.key} e={e} delay={stagger(i)} />)}</ul>
            </section>
          )}
          {own.length > 0 && (
          <section className="agenda-section">
            <h3 className={`section-title${past && pending.length ? ' warn' : ''}`}>
              {past ? 'Not completed' : date > today ? 'Planned' : 'To do'} <span className="count">{pending.length}</span>
            </h3>
            {pending.length === 0 ? (
              <div className="all-done"><Icon name="check" size={18} /> Everything for this day is complete</div>
            ) : (
              <ul className="ecards">{pending.map((e, i) => <EntryCard key={e.key} e={e} delay={stagger(google.length + i)} />)}</ul>
            )}
          </section>
          )}
          {done.length > 0 && (
            <section className="agenda-section">
              <button className="section-title toggle" onClick={() => setShowDone(!showDone)} aria-expanded={showDone}>
                Completed <span className="count">{done.length}</span>
                <Icon name={showDone ? 'up' : 'down'} size={16} />
              </button>
              {showDone && <ul className="ecards">{done.map((e, i) => <EntryCard key={e.key} e={e} delay={stagger(google.length + pending.length + i) + 120} />)}</ul>}
            </section>
          )}
        </>
      )}
      {editors}
    </div>
  );
}
