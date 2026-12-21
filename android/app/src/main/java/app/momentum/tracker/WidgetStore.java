package app.momentum.tracker;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONObject;

/** Shared storage between the app (via Capacitor Preferences) and the widget. */
final class WidgetStore {
    static final Object LOCK = new Object();
    static final String PREFS = "CapacitorStorage";
    static final String SNAPSHOT_KEY = "momentum.widget.snapshot";
    static final String OPS_KEY = "momentum.widget.ops";

    private WidgetStore() {}

    static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static JSONObject readSnapshot(Context ctx) {
        String raw = prefs(ctx).getString(SNAPSHOT_KEY, null);
        if (raw == null) return null;
        try {
            return new JSONObject(raw);
        } catch (Exception e) {
            return null;
        }
    }

    static void writeSnapshot(Context ctx, JSONObject snap) {
        prefs(ctx).edit().putString(SNAPSHOT_KEY, snap.toString()).commit();
    }

    /** Remember a widget tick that still has to be saved by the app. Newer ticks replace older ones. */
    static void queueOp(Context ctx, JSONObject op) {
        synchronized (LOCK) {
            try {
                JSONArray old = new JSONArray(prefs(ctx).getString(OPS_KEY, "[]"));
                JSONArray next = new JSONArray();
                for (int i = 0; i < old.length(); i++) {
                    JSONObject o = old.getJSONObject(i);
                    boolean same = o.optString("type").equals(op.optString("type"))
                        && o.optString("id").equals(op.optString("id"))
                        && o.optString("date").equals(op.optString("date"));
                    if (!same) next.put(o);
                }
                next.put(op);
                prefs(ctx).edit().putString(OPS_KEY, next.toString()).commit();
            } catch (Exception ignored) {
            }
        }
    }

    static String takeOps(Context ctx) {
        synchronized (LOCK) {
            String raw = prefs(ctx).getString(OPS_KEY, "[]");
            prefs(ctx).edit().remove(OPS_KEY).commit();
            return raw;
        }
    }
}
