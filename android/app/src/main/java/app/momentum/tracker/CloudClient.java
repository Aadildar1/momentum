package app.momentum.tracker;

import android.content.Context;
import android.content.SharedPreferences;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import org.json.JSONArray;
import org.json.JSONObject;

/** Minimal Supabase REST client so the widget can sync without opening the app. */
final class CloudClient {
    private final String url;
    private final String anonKey;
    private final String authKey;
    private final SharedPreferences prefs;

    CloudClient(Context ctx, JSONObject snap) {
        this.url = snap.optString("supabaseUrl", "");
        this.anonKey = snap.optString("anonKey", "");
        this.authKey = snap.optString("authKey", "momentum-auth");
        this.prefs = WidgetStore.prefs(ctx);
    }

    static boolean isCloud(JSONObject snap) {
        return snap != null && "cloud".equals(snap.optString("mode")) && !snap.optString("supabaseUrl").isEmpty();
    }

    private static final class Resp {
        int code;
        String body;
    }

    private Resp http(String method, String path, String body, String token, String prefer) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url + path).openConnection();
        c.setConnectTimeout(8000);
        c.setReadTimeout(8000);
        c.setRequestMethod(method);
        c.setRequestProperty("apikey", anonKey);
        // New-style publishable keys only go in "apikey"; Authorization carries the user login when there is one.
        if (token != null) c.setRequestProperty("Authorization", "Bearer " + token);
        c.setRequestProperty("Accept", "application/json");
        if (prefer != null) c.setRequestProperty("Prefer", prefer);
        if (body != null) {
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/json");
            try (OutputStream os = c.getOutputStream()) {
                os.write(body.getBytes(StandardCharsets.UTF_8));
            }
        }
        Resp r = new Resp();
        r.code = c.getResponseCode();
        InputStream in = r.code >= 400 ? c.getErrorStream() : c.getInputStream();
        if (in != null) {
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int n;
            while ((n = in.read(buf)) > 0) bos.write(buf, 0, n);
            r.body = bos.toString("UTF-8");
            in.close();
        }
        c.disconnect();
        return r;
    }

    /** A valid access token, refreshing the stored login if it has expired. Null when signed out. */
    private String token() throws Exception {
        String raw = prefs.getString(authKey, null);
        if (raw == null) return null;
        JSONObject s = new JSONObject(raw);
        long now = System.currentTimeMillis() / 1000;
        if (s.optLong("expires_at", 0) - 60 > now) return s.optString("access_token", null);
        String refresh = s.optString("refresh_token", "");
        if (refresh.isEmpty()) return null;
        Resp r = http("POST", "/auth/v1/token?grant_type=refresh_token", new JSONObject().put("refresh_token", refresh).toString(), null, null);
        if (r.code != 200 || r.body == null) return null;
        JSONObject ns = new JSONObject(r.body);
        if (!ns.has("expires_at")) ns.put("expires_at", now + ns.optLong("expires_in", 3600));
        prefs.edit().putString(authKey, ns.toString()).commit();
        return ns.optString("access_token", null);
    }

    private static String enc(String v) throws Exception {
        return URLEncoder.encode(v, "UTF-8");
    }

    boolean setHabit(String habitId, String date, boolean done) throws Exception {
        String t = token();
        if (t == null) return false;
        Resp r = done
            ? http("POST", "/rest/v1/habit_logs", new JSONObject().put("habit_id", habitId).put("day", date).toString(), t,
                "resolution=merge-duplicates,return=minimal")
            : http("DELETE", "/rest/v1/habit_logs?habit_id=eq." + enc(habitId) + "&day=eq." + enc(date), null, t, "return=minimal");
        return r.code >= 200 && r.code < 300;
    }

    /** Upsert of the existing row (Android's HTTP client has no PATCH); only the sent columns change. */
    boolean setTask(String taskId, String title, String date, boolean done) throws Exception {
        String t = token();
        if (t == null) return false;
        JSONObject body = new JSONObject().put("id", taskId).put("title", title).put("day", date).put("done", done);
        Resp r = http("POST", "/rest/v1/tasks", body.toString(), t, "resolution=merge-duplicates,return=minimal");
        return r.code >= 200 && r.code < 300;
    }

    /** Pull fresh habits, completions and tasks into the snapshot. */
    boolean refreshInto(JSONObject snap) throws Exception {
        String t = token();
        if (t == null) return false;
        LocalDate today = LocalDate.now();
        Resp h = http("GET", "/rest/v1/habits?select=id,name,color,days,created_on,sort_order&archived=eq.false&order=sort_order", null, t, null);
        Resp l = http("GET", "/rest/v1/habit_logs?select=habit_id,day&day=gte." + today.minusDays(14), null, t, null);
        Resp k = http("GET", "/rest/v1/tasks?select=id,title,day,time,done,kind,priority&day=gte." + today.minusDays(1) + "&day=lte." + today.plusDays(14), null, t, null);
        if (h.code != 200 || l.code != 200 || k.code != 200) return false;

        JSONArray habits = new JSONArray();
        JSONArray hr = new JSONArray(h.body);
        for (int i = 0; i < hr.length(); i++) {
            JSONObject o = hr.getJSONObject(i);
            habits.put(new JSONObject()
                .put("id", o.getString("id"))
                .put("name", o.optString("name"))
                .put("color", o.optString("color", "#1f6fd1"))
                .put("days", o.optJSONArray("days") != null ? o.getJSONArray("days") : new JSONArray())
                .put("createdOn", o.optString("created_on"))
                .put("sortOrder", o.optInt("sort_order")));
        }
        JSONArray logs = new JSONArray();
        JSONArray lr = new JSONArray(l.body);
        for (int i = 0; i < lr.length(); i++) {
            JSONObject o = lr.getJSONObject(i);
            logs.put(o.getString("habit_id") + "|" + o.getString("day"));
        }
        JSONArray tasks = new JSONArray();
        JSONArray kr = new JSONArray(k.body);
        for (int i = 0; i < kr.length(); i++) {
            JSONObject o = kr.getJSONObject(i);
            String time = o.isNull("time") ? null : o.optString("time");
            tasks.put(new JSONObject()
                .put("id", o.getString("id"))
                .put("title", o.optString("title"))
                .put("date", o.optString("day"))
                .put("time", time == null ? JSONObject.NULL : time.substring(0, Math.min(5, time.length())))
                .put("done", o.optBoolean("done"))
                .put("kind", o.optString("kind", "task"))
                .put("priority", o.optString("priority", "medium")));
        }
        snap.put("habits", habits).put("logs", logs).put("tasks", tasks).put("updatedAt", System.currentTimeMillis());
        return true;
    }
}
