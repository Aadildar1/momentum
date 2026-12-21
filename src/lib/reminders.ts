import { formatTime, fromKey } from './date';
import { isNative, scheduleNativeReminders } from './native';
import type { Task } from './types';

/**
 * In-app reminders: while the app is open (or installed and running in the background
 * on the laptop), schedule a notification before each timed task/event.
 * Reminders when the app is fully closed come with the Android app (phase 2).
 */
let timers: ReturnType<typeof setTimeout>[] = [];
const fired = new Set<string>();

export const notificationsSupported = () => typeof Notification !== 'undefined';
export const notificationsOn = () => notificationsSupported() && Notification.permission === 'granted';

async function notify(title: string, body: string, tag: string) {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) await reg.showNotification(title, { body, tag, icon: '/icon-192.png', badge: '/icon-192.png' });
    else new Notification(title, { body, tag, icon: '/icon-192.png' });
  } catch {
    /* ignore: notifications are best-effort */
  }
}

export function scheduleReminders(tasks: Task[]) {
  if (isNative) {
    scheduleNativeReminders(tasks);
    return;
  }
  timers.forEach(clearTimeout);
  timers = [];
  if (!notificationsOn()) return;
  const now = Date.now();
  const horizon = now + 36 * 3600 * 1000;
  for (const t of tasks) {
    if (t.done || !t.time || t.remindMinutes == null) continue;
    const [h, m] = t.time.split(':').map(Number);
    const at = fromKey(t.date);
    at.setHours(h, m, 0, 0);
    const fireAt = at.getTime() - t.remindMinutes * 60000;
    const tag = `${t.id}@${fireAt}`;
    if (fireAt < now - 60000 || fireAt > horizon || fired.has(tag)) continue;
    timers.push(
      setTimeout(() => {
        fired.add(tag);
        const when = t.remindMinutes ? `in ${t.remindMinutes} min (${formatTime(t.time)})` : `now (${formatTime(t.time)})`;
        notify(t.kind === 'event' ? `📅 ${t.title}` : `✅ ${t.title}`, `Starts ${when}`, tag);
      }, Math.max(0, fireAt - now)),
    );
  }
}
