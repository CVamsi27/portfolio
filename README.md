# NOVA — Personal Execution OS & Editorial Portfolio

[![CI](https://github.com/CVamsi27/portfolio/actions/workflows/ci.yml/badge.svg)](https://github.com/CVamsi27/portfolio/actions/workflows/ci.yml)
![Companion release](https://img.shields.io/badge/companion-v0.3.2-18181b?logo=github&label=release)

One Next.js 16 + TypeScript codebase serving two strictly separated experiences by request host ([src/proxy.ts](src/proxy.ts)), with native Android and iOS companions that turn any phone into a **personal goals, reminders & motivation machine**:

- a **time-to-time changing timetable** with quick links,
- a **health tracker** (steps, calories consumed vs budget, sleep, weight, hydration),
- **2 PM lunch / 6 PM snacks / 9 PM dinner** meal-logging reminders fed from Health Connect / Apple Health,
- and home-screen **widgets** for all of the above.

| Surface | Host | Audience & Policy |
|---|---|---|
| **Public Portfolio** | `buildora.work`, `www.buildora.work`, `portfolio.buildora.work` | Public portfolio, architecture dossiers, and `/work/*` case studies only. Personal routes, `/sw.js`, NOVA icons, and private imagery redirect (`307`) to `/`; companion machine endpoints return `404`. |
| **NOVA Workspace** | `personal.buildora.work` | Private multi-user execution, timetable, motivation, reminder, and read-only health workspace. Non-indexable (`Disallow: /` + `noindex, nofollow`). Verified Google OAuth sessions get an isolated workspace; owner study modules stay gated (`isOwnerEmail`). |
| **Local Development** | `localhost:3000` | Full local workspace and E2E surface; runs offline on browser storage when Supabase env vars are blank. |

---

## 📲 Install the NOVA phone app (GitHub Releases)

Every companion package is published as a **[GitHub Release](https://github.com/CVamsi27/portfolio/releases) asset** — no git clone, no Gradle, ADB, Xcode, or terminal commands. The same links are wired into the app at **`personal.buildora.work/health?view=connections`** and **Settings → Native Notifications**.

| Platform | Download | What you get |
|---|---|---|
| **Android 9+** | [`nova-companion-android.apk`](https://github.com/CVamsi27/portfolio/releases/download/companion-v0.3.2/nova-companion-android.apk) · 5.1 MB | Full Jetpack Compose + Material 3 app with animated screens, edge-to-edge layout (camera cutout safe), pull-to-refresh sync, animated progress rings, read-only Health Connect sync, home-screen widget suite (live timetable + links, steps & calories vs budget, motivation), 2 PM / 6 PM / 9 PM meal reminders, and **in-app auto-updates** from GitHub Releases. |
| **iPhone / iPad** | [`nova-iphone.mobileconfig`](https://github.com/CVamsi27/portfolio/releases/download/companion-v0.3.2/nova-iphone.mobileconfig) · 11 KB | Installs NOVA as a full-screen Home Screen app with iOS 16.4+ native Web Push. |
| **iPhone Apple Health** | [`nova-apple-health-sync.shortcut`](https://github.com/CVamsi27/portfolio/releases/download/companion-v0.3.2/nova-apple-health-sync.shortcut) · 22 KB | Signed Shortcut that pushes Apple Health metrics to `/api/health-connect/sync` with a one-time bearer token. |
| **iPhone SwiftUI (Xcode)** | [`nova-ios-companion.zip`](https://github.com/CVamsi27/portfolio/releases/download/companion-v0.3.2/nova-ios-companion.zip) · 14 KB | SwiftUI + HealthKit + WidgetKit source bundle ([ios/NovaCompanion/](ios/NovaCompanion/)). |

> **Apple iOS note:** Safari cannot sideload raw `.ipa` installers outside the App Store or TestFlight, so the `.mobileconfig` profile installs the full-screen PWA + native Web Push directly, while Apple Health syncs via the signed Shortcut or the SwiftUI bundle.

Binaries never live in this repository — [scripts/package-companions.mjs](scripts/package-companions.mjs) writes them to the gitignored `public/downloads/` build output, and pushing a `companion-v*` tag makes [.github/workflows/companion-packages.yml](.github/workflows/companion-packages.yml) rebuild and attach them to a GitHub Release (see [Publishing a companion release](#publishing-a-companion-release)).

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
  └─ Companion Apps (binaries distributed via GitHub Releases)
       ├─ android/health-sync/  (Kotlin, Health Connect read-only sync, widget suite, WorkManager/AlarmManager)
       └─ ios/NovaCompanion/    (SwiftUI, HealthKit read-only sync, WidgetKit, UNUserNotificationCenter)
```

---

## Key Capabilities

### Public Portfolio (`buildora.work`)
- **Work & Technical Dossiers** — Interactive project catalog and `/work/[slug]` case studies covering architecture choices and verification strategies.
- **Keyboard-First Navigation** — Command palette (`⌘K`), terminal drawer (`~`), résumé viewer (`R`), theme toggle (`M`), shortcuts sheet (`?`).
- **Strict Boundary Isolation** — Isolated [PortfolioNavbar](src/components/Navbar.tsx), static sitemap/SEO routes, baseline security headers.

### NOVA Workspace (`personal.buildora.work`)
Every verified Google user gets their own personalized workspace:
- **Goals & Motivation (`/hub?setup=1`, `/goal`, `/motivation`)** — Guided setup for goal title, category, destination country/pathway, daily metric target, and step/calorie budgets ([Questionnaire.tsx](src/components/Questionnaire.tsx)). Motivation banners, reminders, and encouragement track each account's own saved goal.
- **Recurring Timetable & Links (`/plan?view=timetable`)** — Weekday/weekend/daily time blocks with attached quick links ([TimetableEditor.tsx](src/components/daily/TimetableEditor.tsx)). Blocks populate Today, Plan, native/Telegram notifications, and phone widgets (`/api/health-connect/widget`).
- **Automated Read-Only Health (`/health`)** — Steps, sleep (Deep/REM/Light), workouts, active calories, food calories vs budget, hydration, weight, and resting heart rate import automatically from **Google Health Connect** (Android companion) or **Apple Health** (iPhone). Companion health data is **pinned to the owner account (`cvamsik99@gmail.com`)**: pairing is restricted to that email and any historical rows from other accounts are reassigned by migration `0021`. Manual food/water/workout/fasting logging is retired — `/food`, `/workout-tracking`, `/intermittent-fasting`, and `/weight-loss` redirect to `/health`, and `/api/nutrition/*` returns `410`.
- **Native-First Notifications (`/settings#notifications`)** — **Web Push is the primary channel**: routine reminders, timetable block alerts, custom scheduled messages, and career sprint digests all arrive as OS notifications on desktop, Android, and iOS 16.4+ ([NativeNotifications.tsx](src/components/personal/NativeNotifications.tsx)), with an in-app history of recently dispatched alerts. Telegram remains an **optional legacy channel** (collapsed in Settings, off unless explicitly connected) during the native-delivery validation window, after which it will be removed. The PWA self-checks for new deploys and offers a one-tap **Refresh** banner when a new version is live.
- **Tasks, Focus, Review, Library & Sharing** — Priority tasks (`/todo`), focus sprints (`/plan?view=focus`), weekly review (`/review`), personal archive (`/archive`), expiring multi-image Share drops (`/share`), and full JSON backup/restore (`/settings#data`).

---

## Environment & Database Setup

Supabase variables are optional for local-only development; on `personal.buildora.work`, missing configuration fails closed.

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL (leave blank locally for browser-only mode) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or `…_ANON_KEY`) | Public anon key for Google OAuth & RLS-scoped sync |
| `SUPABASE_SERVICE_ROLE_KEY` (or `SUPABASE_SECRET_KEY`) | Server-only key for `/api/share/[shareId]`, `/api/push/dispatch`, `/api/telegram/dispatch` (never prefix with `NEXT_PUBLIC_`) |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT` | Web Push VAPID keys for background OS notifications |
| `TELEGRAM_BOT_TOKEN` | Optional shared server Telegram fallback for per-user Telegram Studio configs |
| `CRON_SECRET` | Bearer secret authorizing scheduled `/api/push/dispatch` and `/api/telegram/dispatch` runs |
| `TELEGRAM_OWNER_EMAIL` | Optional server-side owner identifier for owner-scoped dispatch jobs |

Apply SQL migrations in order from [supabase/migrations/](supabase/migrations/):

| Migrations | Provide |
|---|---|
| `0001` – `0007` | Per-user synced `tracker_data`, atomic record merges, private allowlisted Share drops (`drops` bucket) |
| `0008_routine_push.sql` | Web Push subscriptions & routine dispatch state |
| `0011`, `0013`, `0018`, `0019` (health connect) | Paired devices, read-only health metrics, nutrition calorie records, idempotent tombstones |
| `0015_telegram_delivery_state.sql` | Telegram dispatch ledger fencing |
| `0016`, `0017` | Career workflow records; multi-image Share drops |
| `0020_user_telegram.sql` | Per-user Telegram Studio settings (`user_telegram_settings`) with RLS policies |
| `0021_owner_pin_and_push_history.sql` | Pins companion health devices/records to the owner account (`cvamsik99@gmail.com`); adds push payload history + owner-select RLS |

---

## Development & Verification

```bash
pnpm install
pnpm dev                        # Local Next.js server on http://localhost:3000
pnpm lint                       # ESLint 9 (0 errors / 0 warnings policy)
pnpm exec tsc --noEmit          # Strict TypeScript check
pnpm build                      # Production build
```

### Test Suites
```bash
pnpm test:personal-access       # Auth, host isolation, Health Connect ownership, SW security
pnpm test:nova                  # Timetable, Health Connect types, widget feed, Telegram templates, Web Push
pnpm test:telegram              # Dispatch, ledger fencing, status endpoints
pnpm test:sync                  # Offline-first merge, gzip history, backup/restore
pnpm pretest:e2e && pnpm test:e2e  # Build local-mode bundle & run the Playwright E2E suite
pnpm companions:package         # Build/refresh companion packages into the gitignored public/downloads/
```

### Publishing a companion release

1. Bump `VERSION` in [scripts/package-companions.mjs](scripts/package-companions.mjs) and `COMPANION_RELEASE_TAG` + `COMPANION_VERSION` (+ package sizes/sha256) in [src/lib/companion-downloads.ts](src/lib/companion-downloads.ts).
2. Optionally sanity-check locally: `pnpm companions:package` (writes the gitignored `public/downloads/`).
3. Commit, push, then tag and push the tag:

```bash
git tag companion-v0.3.0 && git push origin companion-v0.3.0
```

CI then rebuilds the APK + iOS packages and attaches them to the GitHub Release; all in-app and README links update automatically because they resolve from [`src/lib/companion-downloads.ts`](src/lib/companion-downloads.ts). Two release-day notes: the Apple Health `.shortcut` can only be signed on macOS, so CI skips it — attach your locally signed copy when creating the release; and CI builds differ byte-wise from local ones, so after the release lands, sync the `sha256` constants from the release's `manifest.json`.

### Contributor source builds
End users always install from [GitHub Releases](https://github.com/CVamsi27/portfolio/releases). Contributors building from source: see [android/health-sync/README.md](android/health-sync/README.md) and [ios/NovaCompanion/README.md](ios/NovaCompanion/README.md).

```bash
cd android/health-sync
./gradlew testDebugUnitTest assembleRelease lintDebug
```
