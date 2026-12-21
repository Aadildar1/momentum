import { useState } from 'react';
import { todayKey, WEEKDAY_LABELS } from '../lib/date';
import { newId } from '../lib/id';
import { useStore } from '../lib/store';
import { HABIT_COLORS, type Habit } from '../lib/types';
import { Modal } from './ui';

const ALL = [0, 1, 2, 3, 4, 5, 6];
const PRESETS: [string, number[]][] = [
  ['Every day', ALL],
  ['Weekdays', [1, 2, 3, 4, 5]],
  ['Weekends', [0, 6]],
];
// Week shown Monday-first
const ORDER = [1, 2, 3, 4, 5, 6, 0];

export function HabitForm({ habit, onClose }: { habit?: Habit; onClose: () => void }) {
  const { data, saveHabit, deleteHabit } = useStore();
  const [name, setName] = useState(habit?.name ?? '');
  const [color, setColor] = useState(habit?.color ?? HABIT_COLORS[data.habits.length % HABIT_COLORS.length]);
  const [days, setDays] = useState<number[]>(habit?.days ?? ALL);

  const toggleDay = (d: number) => setDays((x) => (x.includes(d) ? x.filter((y) => y !== d) : [...x, d].sort()));
  const valid = name.trim() && days.length > 0;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    saveHabit({
      id: habit?.id ?? newId(),
      name: name.trim(),
      icon: habit?.icon ?? '',
      color,
      days,
      createdOn: habit?.createdOn ?? todayKey(),
      archived: habit?.archived ?? false,
      sortOrder: habit?.sortOrder ?? Math.max(0, ...data.habits.map((h) => h.sortOrder + 1)),
    });
    onClose();
  };

  return (
    <Modal title={habit ? 'Edit habit' : 'New habit'} onClose={onClose}>
      <form onSubmit={submit} className="form">
        <label className="field">
          <span>Name</span>
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Read 20 pages" maxLength={60} />
        </label>

        <div className="field">
          <span>Colour</span>
          <div className="swatches">
            {HABIT_COLORS.map((c) => (
              <button type="button" key={c} className={`swatch${color === c ? ' on' : ''}`} style={{ background: c }} onClick={() => setColor(c)} aria-label={`Colour ${c}`} />
            ))}
          </div>
        </div>

        <div className="field">
          <span>Repeat on</span>
          <div className="chips">
            {PRESETS.map(([label, set]) => (
              <button type="button" key={label} className={`chip${set.length === days.length && set.every((d) => days.includes(d)) ? ' on' : ''}`} onClick={() => setDays(set)}>
                {label}
              </button>
            ))}
          </div>
          <div className="days">
            {ORDER.map((d) => (
              <button type="button" key={d} className={`day-pick${days.includes(d) ? ' on' : ''}`} onClick={() => toggleDay(d)}>
                {WEEKDAY_LABELS[d][0]}
              </button>
            ))}
          </div>
        </div>

        <div className="form-actions">
          {habit && (
            <>
              <button
                type="button"
                className="btn text danger"
                onClick={() => {
                  if (confirm(`Delete "${habit.name}" and all its history? This can't be undone.`)) {
                    deleteHabit(habit.id);
                    onClose();
                  }
                }}
              >
                Delete
              </button>
              <button
                type="button"
                className="btn text"
                onClick={() => {
                  saveHabit({ ...habit, archived: !habit.archived });
                  onClose();
                }}
              >
                {habit.archived ? 'Restore' : 'Archive'}
              </button>
            </>
          )}
          <span className="spacer" />
          <button className="btn filled" disabled={!valid}>
            {habit ? 'Save' : 'Add habit'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
