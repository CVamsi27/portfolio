# NOVA Android Companion & Home Screen Widget Suite

Read-only Google Health Connect companion, live changing timetable & link widgets, 2pm/6pm/9pm meal logging reminders, and personal goals/motivation machine for `personal.buildora.work` — built with **Jetpack Compose + Material 3** (`ui/` package): animated tab transitions, springy pills & counters, shimmer sync skeletons, and an in-app self-updater.

Uses Android Keystore AES-GCM for the random 32-byte device credential (no Google passwords, website session tokens, or Health Connect write permissions). Android backup is disabled.

## Automatic Updates

The app ships with a self-updater (`update/` package):

- On launch (throttled to once per day) and via WorkManager, NOVA queries the newest `companion-v*` tag on [GitHub Releases](https://github.com/CVamsi27/portfolio/releases) and semver-compares it with the installed build.
- When a newer release exists, an update card appears (Setup tab + a banner on Today) with a download progress bar; one tap hands the downloaded APK to the system installer via `FileProvider` (Android's "install unknown apps" flow is handled).

## Home Screen Widgets

1. **NOVA Command Center (`4×4`)** — Live NOW/NEXT timetable card with countdown, progress bar & `Open ↗` link CTA; Steps & Calories Consumed vs Budget bars; `2p Lunch` / `6p Snacks` / `9p Dinner` status pills; scrollable list of upcoming blocks, quick links & open NOVA tasks; plus `+1` goal counter and `Boost ↻` quote rotation.
2. **NOVA Live Timetable (`4×3`)** — Current block countdown + progress bar + clickable links & remaining daily schedule.
3. **NOVA Health & Calories (`4×2`)** — Daily Steps vs goal, Calories Consumed vs Budget (with remaining/over kcal), Sleep/Active Burn/Weight strip, and interactive `2p Lunch` / `6p Snacks` / `9p Dinner` meal logging pills.
4. **NOVA Goals & Boost (`4×2`)** — North Star Goal, consecutive-day streak badge, milestone progress bar, `+1` daily metric button (syncs to NOVA), and rotating motivation deck.

Pin any widget in one tap from the **Today** tab inside the app, or long-press your Android home screen → **Widgets → NOVA**.

## Meal Logging Reminders (2:00 PM · 6:00 PM · 9:00 PM)

- Scheduled daily via `AlarmManager` (defaulting to **14:00 Lunch**, **18:00 Snacks**, **21:00 Dinner**; customizable in the **Health** tab).
- Before firing a notification, NOVA reads today's `NutritionRecord` entries from **Google Health Connect** and classifies them by `MealType` (or local meal time fallback).
- If the meal is already logged in Health Connect, no reminder fires. If unlogged, a high-priority notification offers **Log Food** (opens your preferred Health Connect food app), **Snooze 30m**, and **Skip Today**.

## Direct APK Install (No Terminal Required)

Install NOVA directly on any Android 9+ phone without running Gradle or ADB:

1. Open **`https://personal.buildora.work/health?view=connections`** on your phone (or download the APK directly from [GitHub Releases](https://github.com/CVamsi27/portfolio/releases/download/companion-v0.3.0/nova-companion-android.apk)).
2. Tap **Download Android APK** and open the downloaded APK file to install **NOVA**.
3. Grant **Health Connect** read permissions (including Nutrition), pair with your expiring 16-character code, tap **Sync now**, and pin the widgets on your home screen.

## Optional Contributor Build From Source

If you want to modify and recompile the Android companion from source, use JDK 17, Android SDK platform 36, and build-tools 35:

```sh
./gradlew testDebugUnitTest assembleRelease lintDebug
```

Then run `pnpm companions:package` from the repository root to refresh the gitignored `public/downloads/` build output. Pushing a `companion-v*` tag publishes the packages automatically: [.github/workflows/companion-packages.yml](../../.github/workflows/companion-packages.yml) rebuilds everything in CI and attaches the binaries to a GitHub Release.

## Server contract

- `POST /api/health-connect/pair` unauthenticated `{deviceId,label,secretDigest}` → `{pairingCode,expiresAt}`.
- `GET /api/health-connect/status`, bearer `deviceId.secretBase64url` → `{paired,lastSyncAt}`.
- `POST /api/health-connect/sync` same bearer, `{records:[...]}` → `{count}`. Types: `weight`, `steps`, `sleep`, `exercise`, `active_calories`, `hydration`, `resting_hr`, and `calories_consumed` (with optional macros & `mealBreakdown`).
- `GET /api/health-connect/widget?date=YYYY-MM-DD&tz=...` same bearer → live timetable with links, open todos, calorie budget, meal checkpoints, goal state, and motivation deck.
- `POST /api/health-connect/widget` same bearer → quick widget actions (`increment_goal_metric`, `toggle_todo`, `complete_routine`, `add_motivation`).
