import { useState } from 'react';
import { newId } from '../lib/id';
import { useStore } from '../lib/store';
import type { ItemKind, Priority, Task } from '../lib/types';
import { Modal } from './ui';

const REMIND: [string, number | null][] = [
  ['None', null],
  ['At time', 0],
  ['5 min', 5],
  ['15 min', 15],
  ['30 min', 30],
  ['1 hour', 60],
  ['1 day', 1440],
];

export function TaskForm({ task, date, kind = 'task', onClose }: { task?: Task; date: string; kind?: ItemKind; onClose: () => void }) {
  const { saveTask, deleteTask } = useStore();
  const [title, setTitle] = useState(task?.title ?? '');
  const [k, setK] = useState<ItemKind>(task?.kind ?? kind);
  const [d, setD] = useState(task?.date ?? date);
  const [time, setTime] = useState(task?.time ?? '');
  const [priority, setPriority] = useState<Priority>(task?.priority ?? 'medium');
  const [notes, setNotes] = useState(task?.notes ?? '');
  const [remind, setRemind] = useState<number | null>(task?.remindMinutes ?? (kind === 'event' ? 15 : null));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !d) return;
    saveTask({
      id: task?.id ?? newId(),
      title: title.trim(),
      date: d,
      time: time || null,
      done: task?.done ?? false,
      kind: k,
      priority,
      notes: notes.trim(),
      remindMinutes: time ? remind : null,
    });
    onClose();
  };

  return (
    <Modal title={task ? (k === 'event' ? 'Edit event' : 'Edit task') : 'Create'} onClose={onClose}>
      <form onSubmit={submit} className="form">
        <div className="seg">
          <button type="button" className={k === 'task' ? 'on' : ''} onClick={() => setK('task')}>Task</button>
          <button type="button" className={k === 'event' ? 'on' : ''} onClick={() => setK('event')}>Event</button>
        </div>
        <label className="field">
          <span className="sr-only">Title</span>
          <input className="title-input" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add title" maxLength={120} />
        </label>
        <div className="row2">
          <label className="field">
            <span>Date</span>
            <input type="date" value={d} onChange={(e) => setD(e.target.value)} required />
          </label>
          <label className="field">
            <span>Time {k === 'task' && <em className="muted">(optional)</em>}</span>
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </label>
        </div>
        {time && (
          <div className="field">
            <span>Remind me</span>
            <div className="chips">
              {REMIND.map(([label, v]) => (
                <button type="button" key={label} className={`chip${remind === v ? ' on' : ''}`} onClick={() => setRemind(v)}>
                  {label}
                  {v != null && v > 0 ? ' before' : ''}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="field">
          <span>Priority</span>
          <div className="chips">
            {(['low', 'medium', 'high'] as Priority[]).map((p) => (
              <button type="button" key={p} className={`chip prio-${p}${priority === p ? ' on' : ''}`} onClick={() => setPriority(p)}>
                {p[0].toUpperCase() + p.slice(1)}
              </button>
            ))}
          </div>
        </div>
        <label className="field">
          <span>Notes</span>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="Optional details" />
        </label>
        <div className="form-actions">
          {task && (
            <button
              type="button"
              className="btn text danger"
              onClick={() => {
                deleteTask(task.id);
                onClose();
              }}
            >
              Delete
            </button>
          )}
          <span className="spacer" />
          <button className="btn filled" disabled={!title.trim()}>
            {task ? 'Save' : 'Add'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
