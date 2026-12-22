# Momentum — habits, to-dos & calendar

A personal habit tracker, to-do list and calendar with progress charts.
Works in the browser on your laptop and as an Android app with a home-screen widget.

**What it does**
- **Habits**: daily habits (or chosen weekdays), with streaks, best streak and a 30-day score.
- **To-dos & events**: add them on any day, with time, priority, notes and a reminder.
- **Calendar**: month view showing events, to-dos and how many habits you did each day.
- **Progress**: week / month / 3-month charts, habits vs to-dos, best weekday,
  per-habit consistency and a 6-month heatmap.
- **Sync**: with Supabase, phone and laptop share the same data and update live.
- Dark mode, backup export/import, Android home-screen shortcuts.

## Run it on your laptop

```powershell
npm install
npm run dev
```

Open http://localhost:5173. With no Supabase set up, it saves data in this browser only.

## Turn on sync (Supabase, free)

1. Create a free account at https://supabase.com and click **New project**.
2. In the project, open **SQL Editor**, paste the whole of `supabase/schema.sql`, and click **Run**.
3. Open **Project Settings → API**. Copy the **Project URL** and the **anon public** key.
4. In this folder, copy `.env.example` to `.env` and paste the two values in.
5. Restart `npm run dev`. The app now shows a sign-in screen. Create your account.
6. Optional: in Supabase **Authentication → Sign In / Providers → Email**, turn off
   "Confirm email" so you can sign in straight away.

If you used the app before turning on sync, open **Settings → Move it to my account**
to upload what you already had.

## Host it online (always on, no server to run)

The simplest free option is **Netlify Drop**:

1. Build the website: `npm run build` (makes the `dist` folder, with your Supabase keys from `.env`).
2. Open https://app.netlify.com/drop, sign up or log in (free, e.g. with Google or GitHub).
3. Drag the `dist` folder onto the page. You get an address like `https://something.netlify.app`.
4. Optional: **Site configuration → Change site name** for a nicer address.
5. In Supabase **Authentication → URL Configuration**, set **Site URL** to that address
   (so sign-up and password emails open the right place).
6. Open the address in Chrome/Edge and click the install icon in the address bar to get
   Momentum as an app on the laptop.

The site is now linked to the GitHub repo, so every push to `main` redeploys it automatically
(build settings are in `netlify.toml`).

## Google Calendar (read-only)

Settings → **Google Calendar**: paste your calendar's **Secret address in iCal format**
(Google Calendar → Settings → your calendar → Integrate calendar). Events then show on
Today and Calendar, refreshed every 15 minutes. They are read-only and don't count towards
your score. The link is saved in your Supabase account (user metadata), so you paste it once.

Browsers can't read calendar.google.com directly, so `netlify/functions/ical.mjs` fetches the
feed server-side (Google links only; the link is sent in the request body and not stored).
`npm run dev` serves the same function locally.

## Android app and home-screen widget

The `android/` folder wraps this same app as a real Android app (with Capacitor) and adds a
home-screen widget:

- The widget shows **today's habits, tasks and events in one list**, unfinished first,
  with the day number, how many are done, and a progress ring.
- **Tap a row** on the widget to tick it off. With sync on, the widget saves straight to
  Supabase; otherwise the app picks the tick up the next time it opens.
- **+** on the widget opens the app on "New task". Tapping the date opens the app.
- Reminders become real Android notifications, so they fire even when the app is closed.

### Build the APK

Needs JDK 21 and the Android SDK (installed in `C:\Users\<you>\Android`). Windows can't
handle this folder's long path, so build through a short drive letter:

```powershell
subst M: "<path to this momentum folder>"
cd M:\
npm run build
npx cap sync android
cd android
$env:JAVA_HOME = "$HOME\Android\jdk-21"
.\gradlew.bat assembleDebug
```

The APK is `android\app\build\outputs\apk\debug\app-debug.apk`.

### Install it on your phone

1. Copy `app-debug.apk` to the phone (USB cable, Google Drive, or email it to yourself).
2. Open it on the phone. Android asks to allow installing from that app: allow it, then **Install**.
3. Open Momentum once (and sign in, if sync is on).
4. Long-press an empty spot on the home screen → **Widgets** → **Momentum** → drag it onto the screen.
   Resize it taller to see more rows.

If you add Supabase keys to `.env` later, rebuild the APK so the app and widget can sync.

## Making changes later

The code lives in the private GitHub repo **Aadildar1/momentum**. To work on it:

1. Get a copy in a short folder (long Windows paths break the Android build):

   ```powershell
   git clone https://Aadildar1@github.com/Aadildar1/momentum.git C:\Users\aadil\momentum
   cd C:\Users\aadil\momentum
   npm install
   ```

2. Create `.env` with the two Supabase values (they are not in git):

   ```
   VITE_SUPABASE_URL=https://hdtglpdnwjkfdbnhyqzv.supabase.co
   VITE_SUPABASE_ANON_KEY=<publishable key from Supabase → Project Settings → API Keys>
   ```

3. Run `npm run dev` and open http://localhost:5173. Edits show up instantly.
4. Save and upload your changes:

   ```powershell
   git add -A
   git commit -m "Describe the change"
   git push
   ```

5. The live website updates **automatically**: Netlify is linked to this repo and rebuilds
   https://resonant-shortbread-90ebd8.netlify.app about a minute after every push to `main`.
   (The Supabase values for that build are in Netlify → Manage → Keys and secrets.)
   The repo is public because Netlify's free plan only auto-builds private repos for one
   linked Git account. No keys or data are in it; they live in Netlify and Supabase.
6. Update the phone app (only if the change matters on the phone): `npm run build`,
   `npx cap sync android`, then `cd android` and `.\gradlew.bat assembleDebug` with
   `JAVA_HOME` set to `C:\Users\aadil\Android\jdk-21`. Install the new APK over the old one;
   your data is kept.

Or open the folder in Claude Code and describe the change; it can do all of the above.

## Project layout

| Path | What it is |
|---|---|
| `src/views/` | The screens: Today, Calendar, Habits, Insights, Settings |
| `src/components/` | Day list and cards, mini month, habit and task forms |
| `src/lib/backend.ts` | Where data is saved: this device, or Supabase |
| `src/lib/store.tsx` | App state; changes show instantly, then save |
| `src/lib/stats.ts` | Streaks, completion rates and daily scores |
| `src/lib/native.ts` | Android only: widget data, login sharing, notifications |
| `android/app/src/main/java/.../MomentumWidget.java` | The home-screen widget |
| `supabase/schema.sql` | Database tables and security rules |
