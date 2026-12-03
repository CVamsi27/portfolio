# Editorial Portfolio & NOVA Personal Execution OS

One Next.js 16 TypeScript codebase serving two strictly separated web experiences by request host at [src/proxy.ts](src/proxy.ts), backed by native Android and iOS health-sync companions.

| Surface | Host | Audience & Policy |
|---|---|---|
| **Public Portfolio** | `buildora.work`, `www.buildora.work`, `portfolio.buildora.work` | Public software engineering portfolio, architecture dossiers, and `/work/*` case studies only. Redirects personal routes, `/sw.js`, `/icons/nova.svg`, and `/images/motivation/*` back to `/` (`307`), and returns `404` for companion machine endpoints. |
| **NOVA Workspace** | `personal.buildora.work` | Private multi-user execution, timetable, motivation, reminder, and read-only health workspace. Non-indexable (`Disallow: /` in [src/app/robots.ts](src/app/robots.ts) + `noindex, nofollow` metadata in [src/app/layout.tsx](src/app/layout.tsx)). Verified Google OAuth sessions receive an isolated account workspace; owner-specific study modules remain gated to the owner account (`isOwnerEmail`). |
| **Local Development** | `localhost:3000` | Full local workspace and E2E test surface; runs offline with browser storage when Supabase env vars are blank. |

---

## Architecture Overview

```text
Request ─▶ src/proxy.ts (host router & access gate)
  ├─ buildora.work / www / portfolio
  │    └─ PortfolioNavbar + public pages & /work/[slug] case studies
  │       (no personal hooks, auth listeners, study modals, or NOVA SW registration)
  │
  ├─ personal.buildora.work
  │    └─ Verified Google OAuth PKCE (/auth/callback) ─▶ TrackerNavbar + NOVA pages
  │         ├─ Account storage: localStorage (vk:account:<userId>:*) + Supabase tracker_data RLS
  │         ├─ Companion APIs: Android Health Connect + iPhone Apple Health (/api/health-connect/*)
  │         └─ Alerts: Native Web Push (public/sw.js + /api/push/*) & per-user Telegram (/api/telegram/*)
  │
  └─ Companion Apps
       ├─ android/health-sync/  (Kotlin, Health Connect read-only sync, Glance widget, WorkManager)
       └─ ios/NovaCompanion/    (SwiftUI, HealthKit read-only sync, WidgetKit, UNUserNotificationCenter)
```

---

## Key Capabilities

### Public Portfolio (`buildora.work`)
- **Work & Technical Dossiers** — Interactive project catalog and `/work/[slug]` case studies covering architecture choices, verification strategies, and live previews.
- **Keyboard-First Navigation** — Portfolio command palette (`⌘K`), interactive terminal drawer (`~`), résumé viewer (`R`), theme toggle (`M`), and keyboard shortcuts sheet (`?`).
- **Strict Boundary Isolation** — Isolated navigation component (`PortfolioNavbar` in [src/components/Navbar.tsx](src/components/Navbar.tsx)), static sitemap/SEO routes, and baseline security headers.

### NOVA Workspace (`personal.buildora.work`)
Every verified Google user gets their own personalized workspace (`isAllowedPersonalUser`):
- **Personalized Goals & Motivation (`/hub?setup=1`, `/goal`, `/motivation`)** — New users choose their own goal title, category, optional destination country/pathway, daily metric target, milestones, and step/calorie budgets via guided setup ([src/components/Questionnaire.tsx](src/components/Questionnaire.tsx)) or the Goals workspace. Every account's motivation banner, reminders, and encouragement track their own saved goal.
- **Custom Recurring Timetable & Links (`/plan?view=timetable`)** — Create weekday, weekend, or daily recurring time blocks with attached quick links ([src/components/daily/TimetableEditor.tsx](src/components/daily/TimetableEditor.tsx)). Blocks populate Today (`/hub`), Plan (`/plan`), native/Telegram notifications, and phone home-screen widgets (`/api/health-connect/widget`).
- **Automated Read-Only Health (`/health`)** — All steps, sleep (with Deep/REM/Light stages), workouts, active calories, nutrition food calories vs budget, hydration, weight, and resting heart rate import automatically from **Google Health Connect** (Android) or **Apple Health** (iPhone Shortcuts or `ios/NovaCompanion/`).
  - Manual food, water, workout, and fasting logging have been retired: `/food`, `/workout-tracking`, `/intermittent-fasting`, and `/weight-loss` redirect cleanly to `/health`, and `/api/nutrition/*` endpoints return `410`.
- **Self-Service Telegram Studio & Native Web Push (`/settings#notifications`)** — Connect your own Telegram chat ID/bot token and configure custom scheduled messages with dynamic placeholders (`{{date}}`, `{{goal}}`, `{{steps}}`, `{{calories}}`) via [src/components/personal/TelegramStudio.tsx](src/components/personal/TelegramStudio.tsx). Subscribe to OS Web Push alerts via [src/components/personal/NativeNotifications.tsx](src/components/personal/NativeNotifications.tsx) and [public/sw.js](public/sw.js) across desktop, Android, and iOS 16.4+ Home Screen PWAs.
- **Tasks, Focus, Review, Library & Sharing** — Priority task capture (`/todo`), focus sprint timer (`/plan?view=focus`), weekly journal review (`/review`), personal archive (`/archive`), expiring multi-image Share drops (`/share`), and full JSON backup/restore (`/settings#data`).

---

## Companion Apps

Zero-terminal installable packages live at **`https://personal.buildora.work/health?view=connections`** (no Gradle, ADB, Xcode, or CLI commands needed for end users):

| Platform | Direct Package | What It Installs |
|---|---|---|
| **Android (9+)** | [`public/downloads/nova-companion-android.apk`](public/downloads/nova-companion-android.apk) (`v0.2.0`) | Read-only Google Health Connect sync, home screen timetable/health widgets, and meal reminders. |
| **iPhone / iPad** | [`public/downloads/nova-iphone.mobileconfig`](public/downloads/nova-iphone.mobileconfig) | Installs NOVA as a full-screen iPhone Home Screen app with iOS 16.4+ Web Push notifications. |
| **iPhone Apple Health** | [`public/downloads/nova-apple-health-sync.shortcut`](public/downloads/nova-apple-health-sync.shortcut) | Signed Apple Shortcut template paired with one-time Bearer tokens generated on `/health?view=connections`. |
| **iPhone SwiftUI (Xcode)** | [`public/downloads/nova-ios-companion.zip`](public/downloads/nova-ios-companion.zip) | Packaged SwiftUI + HealthKit + WidgetKit source bundle ([ios/NovaCompanion/](ios/NovaCompanion/)). |

> **Apple iOS note:** Safari cannot sideload raw `.ipa` installers outside the App Store or TestFlight, so `.mobileconfig` installs the full-screen PWA + native Web Push directly while Apple Health syncs via Shortcuts or the downloadable SwiftUI bundle.

For contributor/developer source builds, see [android/health-sync/README.md](android/health-sync/README.md) and [ios/NovaCompanion/README.md](ios/NovaCompanion/README.md).

---

## Environment & Database Setup

Supabase variables are optional for local-only development; on `personal.buildora.work`, missing configuration fails closed.

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL (leave blank locally for browser-only mode) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or `NEXT_PUBLIC_SUPABASE_ANON_KEY`) | Public anon/publishable key for Google OAuth & RLS-scoped sync |
| `SUPABASE_SERVICE_ROLE_KEY` (or `SUPABASE_SECRET_KEY`) | Server-only key for `/api/share/[shareId]`, `/api/push/dispatch`, and `/api/telegram/dispatch` (never prefix with `NEXT_PUBLIC_`) |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT` | Web Push VAPID keys for background OS notifications |
| `TELEGRAM_BOT_TOKEN` | Optional shared server Telegram bot fallback for per-user Telegram Studio configs |
| `CRON_SECRET` | Bearer secret authorizing scheduled `/api/push/dispatch` and `/api/telegram/dispatch` runs |
| `TELEGRAM_OWNER_EMAIL` | Optional server-side owner email identifier for owner-scoped dispatch jobs |

### Supabase Migrations
Apply SQL migrations in order from [supabase/migrations/](supabase/migrations/):
- `0001_tracker_data.sql` – `0007_merge_tracker_records.sql`: Per-user synced `tracker_data`, atomic record merges, and private/allowlisted Share drops storage (`drops` bucket).
- `0008_routine_push.sql`: Web Push subscriptions & routine dispatch state.
- `0011_health_connect.sql`, `0013_health_connect_lifecycle.sql`, `0018_health_connect_expanded_types.sql`, `0019_health_connect_nutrition.sql`: Paired health devices, read-only health metrics, nutrition calorie records, and idempotent tombstones.
- `0015_telegram_delivery_state.sql`, `0016_career_workflow_records.sql`, `0017_share_multi_image.sql`.
- `0020_user_telegram.sql`: Per-user Telegram Studio settings (`user_telegram_settings`) with RLS policies.

---

## Development & Verification

```bash
pnpm install
pnpm dev                        # Start local Next.js dev server on http://localhost:3000
pnpm lint                       # ESLint 9 check (0 errors / 0 warnings policy)
pnpm exec tsc --noEmit          # Strict TypeScript check
pnpm build                      # Production build
```

### Test Suites
```bash
pnpm test:personal-access       # Auth, host isolation, Health Connect ownership, SW security
pnpm test:nova                  # Timetable, Health Connect types, widget feed, Telegram templates, Web Push
pnpm test:telegram              # Dispatch, ledger fencing, status endpoints
pnpm test:sync                  # Offline-first merge, gzip history, backup/restore
pnpm test:share                 # Share drops validation & media upload helpers
pnpm pretest:e2e && pnpm test:e2e  # Build local-mode bundle & run Playwright E2E suite
pnpm companions:package         # Build/refresh downloadable packages in public/downloads/
```

### Optional Developer Companion Builds
End users download packages directly from `/health?view=connections`; contributors building from source use:
```bash
cd android/health-sync
./gradlew testDebugUnitTest assembleRelease lintDebug
```
