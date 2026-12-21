import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { AppData, Habit, Task } from './types';
import { emptyData } from './types';
import { AUTH_KEY, isNative, nativeAuthStorage } from './native';

/** Where data lives. The app talks only to this interface. */
export interface Backend {
  kind: 'local' | 'cloud';
  load(): Promise<AppData>;
  saveHabit(h: Habit): Promise<void>;
  deleteHabit(id: string): Promise<void>;
  setLog(habitId: string, date: string, done: boolean): Promise<void>;
  saveTask(t: Task): Promise<void>;
  deleteTask(id: string): Promise<void>;
  /** Calls back when data changed somewhere else (another tab / device). */
  subscribe(onChange: () => void): () => void;
}

/* ---------------- Local (this device only) ---------------- */

const LOCAL_KEY = 'momentum:data:v1';

export function readLocal(): AppData {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    return raw ? { ...emptyData(), ...JSON.parse(raw) } : emptyData();
  } catch {
    return emptyData();
  }
}
export function writeLocal(d: AppData) {
  localStorage.setItem(LOCAL_KEY, JSON.stringify(d));
}

export function localBackend(): Backend {
  const mutate = async (fn: (d: AppData) => void) => {
    const d = readLocal();
    fn(d);
    writeLocal(d);
  };
  return {
    kind: 'local',
    load: async () => readLocal(),
    saveHabit: (h) =>
      mutate((d) => {
        const i = d.habits.findIndex((x) => x.id === h.id);
        if (i >= 0) d.habits[i] = h;
        else d.habits.push(h);
      }),
    deleteHabit: (id) =>
      mutate((d) => {
        d.habits = d.habits.filter((h) => h.id !== id);
        d.logs = d.logs.filter((l) => l.habitId !== id);
      }),
    setLog: (habitId, date, done) =>
      mutate((d) => {
        d.logs = d.logs.filter((l) => !(l.habitId === habitId && l.date === date));
        if (done) d.logs.push({ habitId, date });
      }),
    saveTask: (t) =>
      mutate((d) => {
        const i = d.tasks.findIndex((x) => x.id === t.id);
        if (i >= 0) d.tasks[i] = t;
        else d.tasks.push(t);
      }),
    deleteTask: (id) =>
      mutate((d) => {
        d.tasks = d.tasks.filter((t) => t.id !== id);
      }),
    subscribe: (cb) => {
      const h = (e: StorageEvent) => e.key === LOCAL_KEY && cb();
      window.addEventListener('storage', h);
      return () => window.removeEventListener('storage', h);
    },
  };
}

/* ---------------- Cloud (Supabase, synced across devices) ---------------- */

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const cloudConfigured = Boolean(url && anonKey && !url.includes('YOUR-PROJECT'));
export const cloudInfo = cloudConfigured ? { url: url!, anonKey: anonKey! } : null;
export const supabase: SupabaseClient | null = cloudConfigured
  ? createClient(url!, anonKey!, { auth: { storageKey: AUTH_KEY, ...(isNative ? { storage: nativeAuthStorage } : {}) } })
  : null;

const CACHE_KEY = 'momentum:cloud-cache:v1';
export const readCloudCache = (): AppData | null => {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

type HabitRow = {
  id: string; name: string; icon: string; color: string; days: number[];
  created_on: string; archived: boolean; sort_order: number;
};
type TaskRow = {
  id: string; title: string; day: string; time: string | null; done: boolean; kind: Task['kind'];
  priority: Task['priority']; notes: string; remind_minutes: number | null;
};

const habitToRow = (h: Habit): HabitRow => ({
  id: h.id, name: h.name, icon: h.icon, color: h.color, days: h.days,
  created_on: h.createdOn, archived: h.archived, sort_order: h.sortOrder,
});
const rowToHabit = (r: HabitRow): Habit => ({
  id: r.id, name: r.name, icon: r.icon, color: r.color, days: r.days,
  createdOn: r.created_on, archived: r.archived, sortOrder: r.sort_order,
});
const taskToRow = (t: Task): TaskRow => ({
  id: t.id, title: t.title, day: t.date, time: t.time, done: t.done, kind: t.kind,
  priority: t.priority, notes: t.notes, remind_minutes: t.remindMinutes,
});
const rowToTask = (r: TaskRow): Task => ({
  id: r.id, title: r.title, date: r.day, time: r.time ? r.time.slice(0, 5) : null, done: r.done, kind: r.kind,
  priority: r.priority, notes: r.notes ?? '', remindMinutes: r.remind_minutes,
});

const check = <T,>(res: { data: T; error: { message: string } | null }) => {
  if (res.error) throw new Error(res.error.message);
  return res.data;
};

export function cloudBackend(sb: SupabaseClient): Backend {
  return {
    kind: 'cloud',
    async load() {
      const [habits, logs, tasks] = await Promise.all([
        sb.from('habits').select('*').order('sort_order'),
        sb.from('habit_logs').select('habit_id, day'),
        sb.from('tasks').select('*'),
      ]);
      const data: AppData = {
        habits: (check(habits) as HabitRow[]).map(rowToHabit),
        logs: (check(logs) as { habit_id: string; day: string }[]).map((l) => ({ habitId: l.habit_id, date: l.day })),
        tasks: (check(tasks) as TaskRow[]).map(rowToTask),
      };
      localStorage.setItem(CACHE_KEY, JSON.stringify(data));
      return data;
    },
    async saveHabit(h) {
      check(await sb.from('habits').upsert(habitToRow(h)));
    },
    async deleteHabit(id) {
      check(await sb.from('habits').delete().eq('id', id));
    },
    async setLog(habitId, date, done) {
      if (done) check(await sb.from('habit_logs').upsert({ habit_id: habitId, day: date }));
      else check(await sb.from('habit_logs').delete().eq('habit_id', habitId).eq('day', date));
    },
    async saveTask(t) {
      check(await sb.from('tasks').upsert(taskToRow(t)));
    },
    async deleteTask(id) {
      check(await sb.from('tasks').delete().eq('id', id));
    },
    subscribe(cb) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const debounced = () => {
        clearTimeout(timer);
        timer = setTimeout(cb, 400);
      };
      const ch = sb
        .channel('momentum-sync')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'habits' }, debounced)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'habit_logs' }, debounced)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, debounced)
        .subscribe();
      // Also refresh when the app comes back to the foreground (phone wakes up etc.)
      const onVisible = () => document.visibilityState === 'visible' && cb();
      document.addEventListener('visibilitychange', onVisible);
      return () => {
        clearTimeout(timer);
        document.removeEventListener('visibilitychange', onVisible);
        sb.removeChannel(ch);
      };
    },
  };
}
