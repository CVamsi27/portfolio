# NOVA Modernization Design — Compose Rewrite, Auto-Update, Web Motion Polish

Date: 2026-12-04
Status: Approved (user selected: full Compose rewrite · check/download/install-prompt auto-update · NOVA workspace-wide web polish)

## Goals

1. Rewrite the Android companion UI in **Jetpack Compose + Material 3** with animations throughout, preserving 100% of existing behavior.
2. Add **auto-update**: check GitHub Releases → download → one-tap system install.
3. Polish the **NOVA web workspace** with motion and micro-interactions (CSS/TSX-level, no data/routing changes).
4. Ship as `companion-v0.3.0` so the update system delivers the rewrite to the user's phone.

## Non-Goals

- Widget providers stay XML RemoteViews (Compose does not apply to widgets).
- No changes to server APIs, sync protocol, Health Connect logic, or reminder scheduling logic.
- No public-portfolio polish in this pass.

## 1. Android — Compose Rewrite

### Preserved (untouched) logic
`NovaApi`, `HealthReader`, `HealthBudgetEngine`, `TimetableEngine`, `MotivationEngine`, `WidgetStateStore`,
`NovaSyncCoordinator`, `NovaRefreshWorker`, `ReminderScheduler`, `NotificationHelper`, `FoodAppRouter`,
`DeviceSecrets`, all widget providers, `PrivacyActivity` logic.

### New structure (`work.buildora.healthsync.ui`)
- `NovaTheme.kt` — Material 3 dark theme with the NOVA palette (teal `#14B8A6` on shell `#0B1215`,
  card `#132026`, emerald/amber/red/violet/blue accents, slate text ramp). Rounded 14–16dp cards.
- `MainActivity.kt` — thin host: keeps `EXTRA_TAB` intent handling, Health Connect + notification
  permission contracts, `onCreate` bootstrap (channels, workers, reminder scheduling), `onResume`
  refresh. Exposes a `NovaAppState` (compose state holder) instead of imperative rendering.
- `NovaAppState.kt` — single source of UI truth as Compose state: `activeTab`, `statusMessage`,
  `busy`, `grantedPermissions`, `dashboardModel` (from `WidgetStateStore.loadResolvedModel`),
  `updateState`. All mutations (sync, pairing, save settings, dialogs) live here as `suspend`/plain
  functions calling the preserved logic; UI recomposes from state.
- `screens/TodayScreen.kt` — hero NOW/NEXT block card (animated progress, link pills), health &
  calorie card (animated step/calorie counters, meal pills with status color springs), goal &
  motivation card (+1 with spring scale bump, quote crossfade), pin-widget rows.
- `screens/ScheduleScreen.kt` — animated block list (active block highlighted, `animateItem()`),
  custom recurring timetable editor (Compose `AlertDialog`), open tasks, quick links (add/remove).
- `screens/HealthScreen.kt` — calories vs budget ring/bar (`animateFloatAsState`), vitals grid,
  macro chips, meal checkpoints, budget & reminder settings form (OutlinedTextField + Switch),
  food-app picker.
- `screens/GoalsScreen.kt` — goal/streak/milestone card, motivation deck, add-reminder dialog.
- `screens/SetupScreen.kt` — permission checklist with granted/needed chips + action buttons,
  reminder toggles, test notifications, pairing card (pair/check/sync/reset + privacy), **App
  version + update card**.
- `components/` — `NovaCard`, `PillButton` (press-scale + ripple), `AnimatedProgressBar`,
  `ShimmerBox`, `SectionLabel`, `StatPill`, dialogs.

### Animation inventory
Tab switches: `AnimatedContent` slide+fade. Progress bars/rings: `animateFloatAsState(tween)`.
Counters: `animateIntAsState`. Meal pill status: `animateColorAsState`. Lists:
`animateItem()` placement. Shimmer: `infiniteTransition` while syncing. Haptics via
`LocalHapticFeedback` on primary actions. All respect system motion settings where the API allows.

### Auto-update (`work.buildora.healthsync.update`)
- `UpdateChecker.kt` — `GET https://api.github.com/repos/CVamsi27/portfolio/releases?per_page=10`,
  pick first release whose tag matches `companion-vX.Y.Z`, parse semver, compare with
  `BuildConfig.VERSION_NAME`. Pure function `parseTag`/`isNewer` is unit-tested.
- `ApkDownloader.kt` — streams the `nova-companion-android.apk` asset to `cacheDir` with progress
  callback (Compose progress state), size + tag recorded.
- `ApkInstaller.kt` — FileProvider URI + `ACTION_VIEW` install intent; routes to
  `ACTION_MANAGE_UNKNOWN_APP_SOURCES` when install permission missing.
- `UpdateState` — idle / checking / available(version, size) / downloading(percent) / ready(file) /
  error(msg) / upToDate. Rendered as an animated card on Setup (and a compact banner on Today when
  available). Launch-time check throttled to once per 24h (SharedPreferences); WorkManager
  `NovaRefreshWorker` gains an update-check that posts a notification when a new build ships.
- Manifest: `REQUEST_INSTALL_PACKAGES`, `FileProvider` + `file_paths.xml`.

### Build config
- Kotlin 2.1.10 + `org.jetbrains.kotlin.plugin.compose` 2.1.10; Compose BOM (stable), Material3,
  Activity-Compose, Lifecycle-Runtime-Compose. minSdk 28 unchanged.
- `versionCode = 3`, `versionName = "0.3.0"`.

## 2. Web — NOVA Workspace Motion & Micro-interaction Polish

- `ui-system.css` additions (tokens + shared classes): motion duration/easing tokens
  (`--nova-dur-*`, `--nova-ease-*`), `.nova-pressable` (active scale + shine), `.nova-card-hover`,
  animated focus rings, shimmer keyframes, all guarded by `prefers-reduced-motion`.
- `template.tsx` — App Router template with mount fade/slide-up for route changes.
- Components: count-up hook (`useCountUp`) + animated progress bars in Hub/Health/Progress;
  shimmer skeleton for loading rows; friendlier empty states (icon + line + action).
- Only CSS/TSX presentation changes — every existing data flow, route, and test contract unchanged.

## 3. Verification & Release

- Android: `./gradlew testDebugUnitTest assembleRelease lintDebug` (+ new unit tests for
  `UpdateChecker` semver/tag parsing and state logic). No emulator exists here — first visual
  verification happens on the user's phone via the auto-update flow; every follow-up fix is one
  tag away.
- Web: `pnpm lint`, `tsc --noEmit`, unit suites, full Playwright E2E (360 tests must stay green).
- Release: bump version, `pnpm companions:package` sanity, commit, push, tag `companion-v0.3.0` —
  CI builds and attaches; installed apps auto-discover v0.3.0 via the new updater.

## Risks

- Blind Compose rewrite (no emulator): mitigated by keeping all state/logic in preserved classes,
  compiling against real APIs, unit-testing the pure logic, and fast iteration via auto-update.
- GitHub API rate limits (60/hr unauthenticated): launch check is daily-throttled; failure modes
  are silent or a one-line status — never blocking.
- E2E regressions from web CSS: all changes presentational; suite is the gate.
