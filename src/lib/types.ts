export type Habit = {
  id: string;
  name: string;
  icon: string;
  color: string;
  /** Days of week the habit is due: 0 = Sunday … 6 = Saturday */
  days: number[];
  /** yyyy-mm-dd the habit starts counting from */
  createdOn: string;
  archived: boolean;
  sortOrder: number;
};

export type HabitLog = { habitId: string; date: string };

export type ItemKind = 'task' | 'event';
export type Priority = 'low' | 'medium' | 'high';

export type Task = {
  id: string;
  title: string;
  /** yyyy-mm-dd */
  date: string;
  /** HH:MM or null for "any time" */
  time: string | null;
  done: boolean;
  kind: ItemKind;
  priority: Priority;
  notes: string;
  /** Minutes before `time` to remind, or null for no reminder */
  remindMinutes: number | null;
};

export type AppData = { habits: Habit[]; logs: HabitLog[]; tasks: Task[] };

export const emptyData = (): AppData => ({ habits: [], logs: [], tasks: [] });

/** The categorical palette (fixed order), used for habit colours. */
export const HABIT_COLORS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
