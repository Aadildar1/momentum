import { App as CapApp } from '@capacitor/app';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Preferences } from '@capacitor/preferences';
import { addKey, formatTime, fromKey, todayKey } from './date';
import type { AppData, Task } from './types';

/** True inside the Android app; false in a normal browser. */
export const isNative = Capacitor.isNativePlatform();

/** Key the Supabase login is stored under; the widget reads it to sync on its own. */
export const AUTH_KEY = 'momentum-auth';
const SNAPSHOT_KEY = 'momentum.widget.snapshot';

type WidgetBridgeApi = { refresh(): Promise<void>; takeOps(): Promise<{ ops: string }> };
const WidgetBridge = registerPlugin<WidgetBridgeApi>('WidgetBridge');

/** Store the Supabase session in Android SharedPreferences so the widget can use it too. */
export const nativeAuthStorage = {
  getItem: async (key: string) => (await Preferences.get({ key })).value,
  setItem: async (key: string, value: string) => Preferences.set({ key, value }),
  removeItem: async (key: string) => Preferences.remove({ key }),
};

/** Give the widget what it needs: habits, recent completions and the next two weeks of tasks. */
export async function pushWidgetSnapshot(data: AppData, mode: 'local' | 'cloud', cloud: { url: string; anonKey: string } | null) {
  if (!isNative) return;
  const today = todayKey();
  const snap = {
    v: 1,
    mode,
    supabaseUrl: cloud?.url ?? '',
    anonKey: cloud?.anonKey ?? '',
    authKey: AUTH_KEY,
    updatedAt: Date.now(),
    habits: data.habits
      .filter((h) => !h.archived)
      .map((h) => ({ id: h.id, name: h.name, color: h.color, days: h.days, createdOn: h.createdOn, sortOrder: h.sortOrder })),
    logs: data.logs.filter((l) => l.date >= addKey(today, -14)).map((l) => `${l.habitId}|${l.date}`),
    tasks: data.tasks
      .filter((t) => t.date >= addKey(today, -1) && t.date <= addKey(today, 14))
      .map((t) => ({ id: t.id, title: t.title, date: t.date, time: t.time, done: t.done, kind: t.kind, priority: t.priority })),
  };
  try {
    await Preferences.set({ key: SNAPSHOT_KEY, value: JSON.stringify(snap) });
    await WidgetBridge.refresh();
  } catch {
    /* widget is optional */
  }
}

export type WidgetOp = { type: 'habit' | 'task'; id: string; date?: string; done: boolean };

/** Ticks made on the widget that couldn't be saved yet (offline, or no sync). Reading clears them. */
export async function takeWidgetOps(): Promise<WidgetOp[]> {
  if (!isNative) return [];
  try {
    const { ops } = await WidgetBridge.takeOps();
    return ops ? (JSON.parse(ops) as WidgetOp[]) : [];
  } catch {
    return [];
  }
}

const hashId = (s: string) => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return Math.abs(h % 2_000_000_000) + 1;
};

/** Android notifications that fire even when the app is closed. */
export async function scheduleNativeReminders(tasks: Task[]) {
  if (!isNative) return;
  try {
    if ((await LocalNotifications.checkPermissions()).display !== 'granted') return;
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length) await LocalNotifications.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) });
    const now = Date.now();
    const list = tasks
      .filter((t) => !t.done && t.time && t.remindMinutes != null)
      .map((t) => {
        const [h, m] = t.time!.split(':').map(Number);
        const at = fromKey(t.date);
        at.setHours(h, m, 0, 0);
        return { t, fireAt: at.getTime() - t.remindMinutes! * 60000 };
      })
      .filter((x) => x.fireAt > now && x.fireAt < now + 30 * 86400000)
      .sort((a, b) => a.fireAt - b.fireAt)
      .slice(0, 60)
      .map(({ t, fireAt }) => ({
        id: hashId(`${t.id}@${t.date}${t.time}`),
        title: t.title,
        body: t.remindMinutes ? `${t.kind === 'event' ? 'Starts' : 'Due'} at ${formatTime(t.time)} (in ${t.remindMinutes >= 60 ? `${t.remindMinutes / 60} h` : `${t.remindMinutes} min`})` : `${t.kind === 'event' ? 'Starting' : 'Due'} now`,
        schedule: { at: new Date(fireAt), allowWhileIdle: true },
        smallIcon: 'ic_stat_momentum',
      }));
    if (list.length) await LocalNotifications.schedule({ notifications: list });
  } catch {
    /* best effort */
  }
}

export async function requestNativeNotifications() {
  const p = await LocalNotifications.requestPermissions();
  return p.display === 'granted';
}
export async function nativeNotificationsOn() {
  return isNative && (await LocalNotifications.checkPermissions()).display === 'granted';
}

/** momentum://new (widget's + button) and app resume. */
export function onNativeEvents(handlers: { url: (url: string) => void; resume: () => void }) {
  if (!isNative) return () => {};
  CapApp.getLaunchUrl().then((r) => r?.url && handlers.url(r.url));
  const subs = [CapApp.addListener('appUrlOpen', (e) => handlers.url(e.url)), CapApp.addListener('resume', handlers.resume)];
  return () => subs.forEach((s) => s.then((x) => x.remove()));
}
