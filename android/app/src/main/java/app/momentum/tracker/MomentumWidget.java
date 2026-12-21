package app.momentum.tracker;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.text.SpannableString;
import android.text.Spanned;
import android.text.style.StrikethroughSpan;
import android.view.View;
import android.widget.RemoteViews;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.FormatStyle;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Home-screen widget: today's habits, tasks and events in one list, still-to-do first.
 * Tap a row to tick it off; ticks sync to Supabase directly, or are handed to the app later.
 */
public class MomentumWidget extends AppWidgetProvider {
    static final String ACTION_TOGGLE = "app.momentum.tracker.TOGGLE";
    static final String ACTION_REFRESH = "app.momentum.tracker.REFRESH";

    private static final int[] ROWS = { R.id.row_0, R.id.row_1, R.id.row_2, R.id.row_3, R.id.row_4, R.id.row_5, R.id.row_6, R.id.row_7 };
    private static final int[] ROW_BARS = { R.id.row_0_bar, R.id.row_1_bar, R.id.row_2_bar, R.id.row_3_bar, R.id.row_4_bar, R.id.row_5_bar, R.id.row_6_bar, R.id.row_7_bar };
    private static final int[] ROW_TITLES = { R.id.row_0_title, R.id.row_1_title, R.id.row_2_title, R.id.row_3_title, R.id.row_4_title, R.id.row_5_title, R.id.row_6_title, R.id.row_7_title };
    private static final int[] ROW_METAS = { R.id.row_0_meta, R.id.row_1_meta, R.id.row_2_meta, R.id.row_3_meta, R.id.row_4_meta, R.id.row_5_meta, R.id.row_6_meta, R.id.row_7_meta };
    private static final int[] ROW_CHECKS = { R.id.row_0_check, R.id.row_1_check, R.id.row_2_check, R.id.row_3_check, R.id.row_4_check, R.id.row_5_check, R.id.row_6_check, R.id.row_7_check };

    /* ---------------- data ---------------- */

    private static final class Item {
        String type; // habit | task | event
        String id;
        String title;
        String meta;
        String time;
        String date;
        int color;
        boolean done;
        float rank;
    }

    private static int parseColor(String hex, int fallback) {
        try {
            return Color.parseColor(hex);
        } catch (Exception e) {
            return fallback;
        }
    }

    private static List<Item> itemsFor(Context ctx, JSONObject snap, String today) {
        boolean night = WidgetArt.isNight(ctx);
        int eventColor = night ? 0xFFFF5A50 : 0xFFE5322D;
        int taskColor = night ? 0xFFB5B2A8 : 0xFF55524B;
        List<Item> out = new ArrayList<>();
        if (snap == null) return out;
        int dow = LocalDate.parse(today).getDayOfWeek().getValue() % 7; // Sunday = 0
        Set<String> logs = new HashSet<>();
        JSONArray la = snap.optJSONArray("logs");
        if (la != null) for (int i = 0; i < la.length(); i++) logs.add(la.optString(i));

        JSONArray ha = snap.optJSONArray("habits");
        if (ha != null) {
            for (int i = 0; i < ha.length(); i++) {
                JSONObject h = ha.optJSONObject(i);
                if (h == null || h.optBoolean("archived")) continue;
                String created = h.optString("createdOn", "0000-00-00");
                if (created.compareTo(today) > 0) continue;
                JSONArray days = h.optJSONArray("days");
                boolean due = false;
                if (days != null) for (int d = 0; d < days.length(); d++) if (days.optInt(d) == dow) due = true;
                if (!due) continue;
                Item it = new Item();
                it.type = "habit";
                it.id = h.optString("id");
                it.title = h.optString("name");
                it.meta = "Habit";
                it.date = today;
                it.color = parseColor(h.optString("color"), eventColor);
                it.done = logs.contains(it.id + "|" + today);
                it.rank = 3 + h.optInt("sortOrder") / 1000f;
                out.add(it);
            }
        }
        JSONArray ta = snap.optJSONArray("tasks");
        if (ta != null) {
            for (int i = 0; i < ta.length(); i++) {
                JSONObject t = ta.optJSONObject(i);
                if (t == null || !today.equals(t.optString("date"))) continue;
                Item it = new Item();
                boolean event = "event".equals(t.optString("kind"));
                it.type = event ? "event" : "task";
                it.id = t.optString("id");
                it.title = t.optString("title");
                it.date = today;
                it.time = t.isNull("time") ? null : t.optString("time", null);
                it.color = event ? eventColor : taskColor;
                it.done = t.optBoolean("done");
                String prio = t.optString("priority", "medium");
                it.rank = event ? 0 : ("high".equals(prio) ? 1f : "low".equals(prio) ? 1.2f : 1.1f);
                it.meta = (event ? "Event" : "Task") + ("high".equals(prio) ? " · High priority" : "");
                out.add(it);
            }
        }
        out.sort((a, b) -> {
            int c = (a.time == null ? "24:00" : a.time).compareTo(b.time == null ? "24:00" : b.time);
            if (c != 0) return c;
            c = Float.compare(a.rank, b.rank);
            return c != 0 ? c : a.title.compareToIgnoreCase(b.title);
        });
        return out;
    }

    private static String formatTime(String hhmm) {
        try {
            String[] p = hhmm.split(":");
            return java.time.LocalTime.of(Integer.parseInt(p[0]), Integer.parseInt(p[1]))
                .format(DateTimeFormatter.ofLocalizedTime(FormatStyle.SHORT));
        } catch (Exception e) {
            return hhmm;
        }
    }

    /* ---------------- rendering ---------------- */

    static void updateAll(Context ctx) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
        int[] ids = mgr.getAppWidgetIds(new ComponentName(ctx, MomentumWidget.class));
        for (int id : ids) render(ctx, mgr, id);
        scheduleMidnight(ctx);
    }

    private static int visibleRows(AppWidgetManager mgr, int widgetId) {
        Bundle o = mgr.getAppWidgetOptions(widgetId);
        int h = o == null ? 0 : o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
        if (h <= 0) return 4;
        return Math.max(1, Math.min(ROWS.length, (h - 96) / 44));
    }

    static void render(Context ctx, AppWidgetManager mgr, int widgetId) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_momentum);
        String today = LocalDate.now().toString();
        JSONObject snap = WidgetStore.readSnapshot(ctx);
        List<Item> items = itemsFor(ctx, snap, today);
        List<Item> pending = new ArrayList<>();
        List<Item> done = new ArrayList<>();
        for (Item it : items) (it.done ? done : pending).add(it);

        int total = items.size();
        float score = total == 0 ? 0 : done.size() / (float) total;
        LocalDate now = LocalDate.now();
        v.setTextViewText(R.id.w_daynum, String.format(Locale.getDefault(), "%02d", now.getDayOfMonth()));
        v.setTextViewText(R.id.w_dow, now.format(DateTimeFormatter.ofPattern("EEE", Locale.getDefault())));
        String month = now.format(DateTimeFormatter.ofPattern("MMMM", Locale.getDefault()));
        v.setTextViewText(R.id.w_subtitle, total == 0 ? month : done.size() + " of " + total + " done");
        v.setImageViewBitmap(R.id.w_ring, WidgetArt.ring(ctx, score, total > 0));

        // Header opens the app, + opens "new task".
        Intent open = new Intent(ctx, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        v.setOnClickPendingIntent(R.id.w_header, PendingIntent.getActivity(ctx, 1, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        Intent add = new Intent(Intent.ACTION_VIEW, Uri.parse("momentum://new")).setPackage(ctx.getPackageName())
            .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        v.setOnClickPendingIntent(R.id.w_add, PendingIntent.getActivity(ctx, 2, add, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));

        if (snap == null) {
            v.setTextViewText(R.id.w_section, "");
            v.setTextViewText(R.id.w_empty, "Open Momentum once to set up the widget.");
            v.setViewVisibility(R.id.w_empty, View.VISIBLE);
        } else if (total == 0) {
            v.setTextViewText(R.id.w_section, "");
            v.setTextViewText(R.id.w_empty, "Nothing scheduled today. Tap + to add a task.");
            v.setViewVisibility(R.id.w_empty, View.VISIBLE);
        } else {
            v.setViewVisibility(R.id.w_empty, View.GONE);
            v.setTextViewText(R.id.w_section, pending.isEmpty() ? "ALL DONE FOR TODAY" : "TO DO  " + pending.size());
        }
        v.setTextColor(R.id.w_section, pending.isEmpty() && total > 0
            ? (WidgetArt.isNight(ctx) ? 0xFF5BB974 : 0xFF1E8E3E)
            : ctx.getColor(R.color.w_text2));

        List<Item> shown = new ArrayList<>(pending);
        shown.addAll(done);
        int max = visibleRows(mgr, widgetId);
        for (int i = 0; i < ROWS.length; i++) {
            if (i >= max || i >= shown.size()) {
                v.setViewVisibility(ROWS[i], View.GONE);
                continue;
            }
            Item it = shown.get(i);
            v.setViewVisibility(ROWS[i], View.VISIBLE);
            v.setInt(ROW_BARS[i], "setColorFilter", it.color);
            v.setInt(ROW_BARS[i], "setImageAlpha", it.done ? 90 : 255);
            if (it.done) {
                SpannableString s = new SpannableString(it.title);
                s.setSpan(new StrikethroughSpan(), 0, s.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
                v.setTextViewText(ROW_TITLES[i], s);
                v.setTextColor(ROW_TITLES[i], ctx.getColor(R.color.w_text2));
            } else {
                v.setTextViewText(ROW_TITLES[i], it.title);
                v.setTextColor(ROW_TITLES[i], ctx.getColor(R.color.w_text));
            }
            v.setTextViewText(ROW_METAS[i], (it.time != null ? formatTime(it.time) + "  ·  " : "") + it.meta);
            v.setTextColor(ROW_METAS[i], it.done ? ctx.getColor(R.color.w_text2) : it.color);
            v.setImageViewBitmap(ROW_CHECKS[i], WidgetArt.check(ctx, it.done, it.type.equals("habit") ? it.color : ctx.getColor(R.color.w_text)));

            Intent toggle = new Intent(ctx, MomentumWidget.class).setAction(ACTION_TOGGLE)
                .putExtra("type", it.type.equals("habit") ? "habit" : "task")
                .putExtra("id", it.id)
                .putExtra("date", it.date)
                .setData(Uri.parse("momentum://toggle/" + widgetId + "/" + it.type + "/" + it.id + "/" + it.date));
            v.setOnClickPendingIntent(ROWS[i], PendingIntent.getBroadcast(ctx, (widgetId * 31 + i), toggle,
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        }
        int hidden = Math.max(0, shown.size() - Math.min(max, ROWS.length));
        v.setViewVisibility(R.id.w_more, hidden > 0 ? View.VISIBLE : View.GONE);
        v.setTextViewText(R.id.w_more, "+" + hidden + " more");
        v.setOnClickPendingIntent(R.id.w_more, PendingIntent.getActivity(ctx, 3, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        mgr.updateAppWidget(widgetId, v);
    }

    /** Redraw just after midnight so the widget moves on to the new day. */
    private static void scheduleMidnight(Context ctx) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        long at = LocalDate.now().plusDays(1).atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli() + 30_000;
        Intent i = new Intent(ctx, MomentumWidget.class).setAction(ACTION_REFRESH);
        am.set(AlarmManager.RTC, at, PendingIntent.getBroadcast(ctx, 9, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
    }

    /* ---------------- events ---------------- */

    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        updateAll(ctx);
        syncFromCloud(ctx);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context ctx, AppWidgetManager mgr, int id, Bundle newOptions) {
        render(ctx, mgr, id);
    }

    @Override
    public void onReceive(Context ctx, Intent intent) {
        super.onReceive(ctx, intent);
        String action = intent.getAction();
        if (ACTION_REFRESH.equals(action)) {
            updateAll(ctx);
            syncFromCloud(ctx);
        } else if (ACTION_TOGGLE.equals(action)) {
            toggle(ctx, intent.getStringExtra("type"), intent.getStringExtra("id"), intent.getStringExtra("date"));
        }
    }

    private void syncFromCloud(Context ctx) {
        JSONObject snap = WidgetStore.readSnapshot(ctx);
        if (!CloudClient.isCloud(snap)) return;
        final PendingResult pr = goAsync();
        new Thread(() -> {
            try {
                JSONObject s = WidgetStore.readSnapshot(ctx);
                if (s != null && new CloudClient(ctx, s).refreshInto(s)) {
                    synchronized (WidgetStore.LOCK) {
                        WidgetStore.writeSnapshot(ctx, s);
                    }
                    updateAll(ctx);
                }
            } catch (Exception ignored) {
            } finally {
                pr.finish();
            }
        }).start();
    }

    private void toggle(Context ctx, String type, String id, String date) {
        if (type == null || id == null || date == null) return;
        final PendingResult pr = goAsync();
        new Thread(() -> {
            try {
                boolean nowDone = false;
                String title = "";
                JSONObject snap;
                synchronized (WidgetStore.LOCK) {
                    snap = WidgetStore.readSnapshot(ctx);
                    if (snap == null) return;
                    if ("habit".equals(type)) {
                        String key = id + "|" + date;
                        JSONArray logs = snap.optJSONArray("logs");
                        if (logs == null) logs = new JSONArray();
                        JSONArray next = new JSONArray();
                        boolean had = false;
                        for (int i = 0; i < logs.length(); i++) {
                            if (key.equals(logs.optString(i))) had = true;
                            else next.put(logs.optString(i));
                        }
                        if (!had) next.put(key);
                        nowDone = !had;
                        snap.put("logs", next);
                    } else {
                        JSONArray tasks = snap.optJSONArray("tasks");
                        if (tasks == null) return;
                        for (int i = 0; i < tasks.length(); i++) {
                            JSONObject t = tasks.getJSONObject(i);
                            if (id.equals(t.optString("id"))) {
                                nowDone = !t.optBoolean("done");
                                title = t.optString("title");
                                t.put("done", nowDone);
                            }
                        }
                    }
                    WidgetStore.writeSnapshot(ctx, snap);
                }
                updateAll(ctx);

                boolean saved = false;
                if (CloudClient.isCloud(snap)) {
                    try {
                        CloudClient c = new CloudClient(ctx, snap);
                        saved = "habit".equals(type) ? c.setHabit(id, date, nowDone) : c.setTask(id, title, date, nowDone);
                    } catch (Exception ignored) {
                    }
                }
                if (!saved) {
                    WidgetStore.queueOp(ctx, new JSONObject().put("type", type).put("id", id).put("date", date).put("done", nowDone));
                }
            } catch (Exception ignored) {
            } finally {
                pr.finish();
            }
        }).start();
    }
}
