import { addKey, rangeKeys, todayKey, weekday } from './date';
import type { AppData, Habit, Task } from './types';

export const logKey = (habitId: string, date: string) => `${habitId}|${date}`;
export type LogSet = Set<string>;
export const buildLogSet = (d: AppData): LogSet => new Set(d.logs.map((l) => logKey(l.habitId, l.date)));

export const isDue = (h: Habit, date: string) => !h.archived && h.createdOn <= date && h.days.includes(weekday(date));
export const habitsDueOn = (habits: Habit[], date: string) => habits.filter((h) => isDue(h, date));
export const tasksOn = (tasks: Task[], date: string) =>
  tasks
    .filter((t) => t.date === date)
    .sort((a, b) => (a.time ?? '99:99').localeCompare(b.time ?? '99:99') || a.title.localeCompare(b.title));

export type DayStats = {
  date: string;
  habitsDue: number;
  habitsDone: number;
  tasksTotal: number;
  tasksDone: number;
  /** 0..1 or null when nothing was planned */
  habitRate: number | null;
  taskRate: number | null;
  score: number | null;
};

export function dayStats(d: AppData, logs: LogSet, date: string): DayStats {
  const due = habitsDueOn(d.habits, date);
  const habitsDone = due.filter((h) => logs.has(logKey(h.id, date))).length;
  const items = d.tasks.filter((t) => t.date === date);
  const tasksDone = items.filter((t) => t.done).length;
  const total = due.length + items.length;
  return {
    date,
    habitsDue: due.length,
    habitsDone,
    tasksTotal: items.length,
    tasksDone,
    habitRate: due.length ? habitsDone / due.length : null,
    taskRate: items.length ? tasksDone / items.length : null,
    score: total ? (habitsDone + tasksDone) / total : null,
  };
}

/** Consecutive due days completed, counting back from today. An unfinished today doesn't break it. */
export function currentStreak(h: Habit, logs: LogSet, today = todayKey()): number {
  let n = 0;
  for (let k = today; k >= h.createdOn; k = addKey(k, -1)) {
    if (!h.days.includes(weekday(k))) continue;
    if (logs.has(logKey(h.id, k))) n++;
    else if (k !== today) break;
  }
  return n;
}

export function bestStreak(h: Habit, logs: LogSet, today = todayKey()): number {
  let best = 0;
  let run = 0;
  for (const k of rangeKeys(h.createdOn, today)) {
    if (!h.days.includes(weekday(k))) continue;
    if (logs.has(logKey(h.id, k))) best = Math.max(best, ++run);
    else if (k !== today) run = 0;
  }
  return best;
}

/** Share of due days done in [from, to] (to capped at today). null if never due. */
export function habitRate(h: Habit, logs: LogSet, from: string, to: string): number | null {
  let due = 0;
  let done = 0;
  const end = to > todayKey() ? todayKey() : to;
  for (const k of rangeKeys(from < h.createdOn ? h.createdOn : from, end)) {
    if (!h.days.includes(weekday(k))) continue;
    due++;
    if (logs.has(logKey(h.id, k))) done++;
  }
  return due ? done / due : null;
}

export const pct = (v: number | null | undefined) => (v == null ? '–' : `${Math.round(v * 100)}%`);
