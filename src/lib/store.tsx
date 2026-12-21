import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Backend } from './backend';
import { buildLogSet, logKey, type LogSet } from './stats';
import type { AppData, Habit, Task } from './types';
import { emptyData } from './types';

type Store = {
  data: AppData;
  logs: LogSet;
  loading: boolean;
  backend: Backend;
  isDone: (habitId: string, date: string) => boolean;
  toggleHabit: (habitId: string, date: string) => void;
  saveHabit: (h: Habit) => void;
  deleteHabit: (id: string) => void;
  saveTask: (t: Task) => void;
  toggleTask: (id: string) => void;
  deleteTask: (id: string) => void;
  reload: () => Promise<void>;
  toast: string | null;
  showToast: (msg: string) => void;
};

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ backend, initial, children }: { backend: Backend; initial?: AppData | null; children: ReactNode }) {
  const [data, setData] = useState<AppData>(initial ?? emptyData());
  const [loading, setLoading] = useState(!initial);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Pending writes: don't let a background refresh overwrite an optimistic change mid-flight.
  const pending = useRef(0);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3500);
  }, []);

  const reload = useCallback(async () => {
    if (pending.current > 0) return;
    try {
      const d = await backend.load();
      if (pending.current === 0) setData(d);
    } catch (e) {
      showToast(`Couldn't load data: ${(e as Error).message}`);
    } finally {
      setLoading(false);
    }
  }, [backend, showToast]);

  useEffect(() => {
    reload();
    return backend.subscribe(reload);
  }, [backend, reload]);

  /** Apply the change on screen at once, then persist it; roll back by reloading if saving fails. */
  const run = useCallback(
    (optimistic: (d: AppData) => AppData, persist: () => Promise<void>) => {
      setData(optimistic);
      pending.current++;
      persist()
        .catch((e) => showToast(`Not saved: ${(e as Error).message}`))
        .finally(() => {
          pending.current--;
          if (pending.current === 0 && backend.kind === 'cloud') reload();
        });
    },
    [backend, reload, showToast],
  );

  const logs = useMemo(() => buildLogSet(data), [data]);

  const store = useMemo<Store>(
    () => ({
      data,
      logs,
      loading,
      backend,
      toast,
      showToast,
      reload,
      isDone: (habitId, date) => logs.has(logKey(habitId, date)),
      toggleHabit: (habitId, date) => {
        const done = !logs.has(logKey(habitId, date));
        if (done && navigator.vibrate) navigator.vibrate(15);
        run(
          (d) => ({
            ...d,
            logs: done
              ? [...d.logs, { habitId, date }]
              : d.logs.filter((l) => !(l.habitId === habitId && l.date === date)),
          }),
          () => backend.setLog(habitId, date, done),
        );
      },
      saveHabit: (h) =>
        run(
          (d) => ({ ...d, habits: d.habits.some((x) => x.id === h.id) ? d.habits.map((x) => (x.id === h.id ? h : x)) : [...d.habits, h] }),
          () => backend.saveHabit(h),
        ),
      deleteHabit: (id) =>
        run(
          (d) => ({ ...d, habits: d.habits.filter((h) => h.id !== id), logs: d.logs.filter((l) => l.habitId !== id) }),
          () => backend.deleteHabit(id),
        ),
      saveTask: (t) =>
        run(
          (d) => ({ ...d, tasks: d.tasks.some((x) => x.id === t.id) ? d.tasks.map((x) => (x.id === t.id ? t : x)) : [...d.tasks, t] }),
          () => backend.saveTask(t),
        ),
      toggleTask: (id) => {
        const t = data.tasks.find((x) => x.id === id);
        if (!t) return;
        const next = { ...t, done: !t.done };
        if (next.done && navigator.vibrate) navigator.vibrate(15);
        run((d) => ({ ...d, tasks: d.tasks.map((x) => (x.id === id ? next : x)) }), () => backend.saveTask(next));
      },
      deleteTask: (id) => run((d) => ({ ...d, tasks: d.tasks.filter((t) => t.id !== id) }), () => backend.deleteTask(id)),
    }),
    [data, logs, loading, backend, toast, showToast, reload, run],
  );

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore outside StoreProvider');
  return s;
}
