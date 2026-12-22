import { useState } from 'react';
import { HabitForm } from '../components/HabitForm';
import { Icon } from '../components/Icon';
import { addKey, rangeKeys, shortDay, todayKey, WEEKDAY_LABELS } from '../lib/date';
import { bestStreak, currentStreak, habitRate, isDue, pct } from '../lib/stats';
import { useStore } from '../lib/store';
import type { Habit } from '../lib/types';

const schedule = (h: Habit) =>
  h.days.length === 7 ? 'Every day' : h.days.join() === '1,2,3,4,5' ? 'Weekdays' : h.days.join() === '0,6' ? 'Weekends' : [1, 2, 3, 4, 5, 6, 0].filter((d) => h.days.includes(d)).map((d) => WEEKDAY_LABELS[d]).join(', ');

export function HabitsView() {
  const { data, logs, isDone, toggleHabit } = useStore();
  const [editing, setEditing] = useState<Habit | null>(null);
  const [adding, setAdding] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const today = todayKey();
  const last7 = rangeKeys(addKey(today, -6), today);
  const active = data.habits.filter((h) => !h.archived).sort((a, b) => a.sortOrder - b.sortOrder);
  const archived = data.habits.filter((h) => h.archived);

  const row = (h: Habit, idx: number) => {
    const rate = habitRate(h, logs, addKey(today, -29), addKey(today, -1));
    return (
      <tr key={h.id} onClick={() => setEditing(h)} style={{ '--d': `${180 + Math.min(idx, 12) * 200}ms` } as React.CSSProperties}>
        <td>
          <div className="habit-name">
            <span className="swatch-dot" style={{ background: h.color }} />
            <div>
              <div className="entry-title">{h.name}</div>
              <div className="entry-meta">{schedule(h)}</div>
            </div>
          </div>
        </td>
        <td className="num hide-sm"><span className="streak"><Icon name="flame" size={15} />{currentStreak(h, logs)}</span></td>
        <td className="num hide-sm">{bestStreak(h, logs)}</td>
        <td className="num">{pct(rate)}</td>
        <td>
          <div className="week-dots" onClick={(e) => e.stopPropagation()}>
            {last7.map((k) => {
              const due = isDue(h, k) || isDone(h.id, k);
              const done = isDone(h.id, k);
              return (
                <button
                  key={k}
                  className={`wdot${done ? ' on' : ''}${due ? '' : ' off'}`}
                  style={{ '--c': h.color } as React.CSSProperties}
                  disabled={!due}
                  onClick={() => toggleHabit(h.id, k)}
                  title={`${shortDay(k)} ${k}${done ? ' — done' : due ? ' — not done' : ' — not scheduled'}`}
                  aria-label={`${h.name} ${shortDay(k)} ${done ? 'done' : 'not done'}`}
                />
              );
            })}
          </div>
        </td>
      </tr>
    );
  };

  const table = (list: Habit[]) => (
    <table className="habit-table">
      <thead>
        <tr>
          <th>Habit</th>
          <th className="num hide-sm">Streak</th>
          <th className="num hide-sm">Best</th>
          <th className="num">30 days</th>
          <th>Last 7 days</th>
        </tr>
      </thead>
      <tbody>{list.map(row)}</tbody>
    </table>
  );

  return (
    <div className="view page">
      <div className="page-head">
        <div>
          <h1>Habits</h1>
          <p className="muted">The routines you want to follow. Tap a habit to edit it.</p>
        </div>
        <button className="btn tonal" onClick={() => setAdding(true)}><Icon name="plus" size={18} /> New habit</button>
      </div>
      {active.length === 0 ? (
        <div className="panel empty-panel">
          <p><b>No habits yet</b></p>
          <p className="muted">Add the things you want to do regularly: exercise, reading, sleeping on time.</p>
          <button className="btn filled" onClick={() => setAdding(true)}>Create a habit</button>
        </div>
      ) : (
        <div className="panel">{table(active)}</div>
      )}
      {archived.length > 0 && (
        <>
          <button className="btn text" onClick={() => setShowArchived(!showArchived)}>
            {showArchived ? 'Hide' : 'Show'} archived habits ({archived.length})
          </button>
          {showArchived && <div className="panel archived">{table(archived)}</div>}
        </>
      )}
      {(adding || editing) && <HabitForm habit={editing ?? undefined} onClose={() => { setAdding(false); setEditing(null); }} />}
    </div>
  );
}
