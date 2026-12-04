# NOVA Modernization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rewrite the NOVA Android companion in Jetpack Compose with animations + auto-update from GitHub Releases, and polish the NOVA web workspace with motion; ship as `companion-v0.3.0`.

**Architecture:** Android UI becomes thin `MainActivity` → `NovaAppState` (Compose state holder) → 5 animated screens calling preserved logic classes. Auto-update is a self-contained `update/` package (GitHub Releases API → download → FileProvider install). Web polish is presentational only (CSS tokens + small TSX components). Spec: [docs/superpowers/specs/2026-12-04-nova-modernization-design.md](../specs/2026-12-04-nova-modernization-design.md)

**Tech Stack:** Kotlin 2.1.10, AGP 8.10.1, `org.jetbrains.kotlin.plugin.compose` 2.1.10, Compose BOM 2025.06.01 (fallback 2024.12.01 if unresolvable), Material3, Activity-Compose 1.10.1, lifecycle-runtime-compose 2.8.7; Next.js 16 + CSS for web.

## Global Constraints

- Preserve every existing behavior and user-facing string of `MainActivity` (tab names, button labels, pairing notices, test notifications, dialogs).
- Widgets stay XML RemoteViews; `NovaApi`, `HealthReader`, engines, `WidgetStateStore`, `ReminderScheduler`, `NotificationHelper`, `FoodAppRouter`, `NovaSyncCoordinator` are consumed, never edited.
- Android verification per task: `cd android/health-sync && ./gradlew testDebugUnitTest assembleRelease lintDebug` (Homebrew JDK 17). No emulator exists — compile + tests + lint are the gate.
- Web verification per task: `pnpm lint && pnpm exec tsc --noEmit`, then full `pnpm test:e2e` (360 tests) before release. Empty-state copy is e2e-asserted — text must not change, only presentation around it.
- Repo style: conventional commits; web code passes 0-warning ESLint.

---

### Task 1: Compose build setup + version bump

**Files:**
- Modify: `android/health-sync/app/build.gradle.kts`, `android/health-sync/app/proguard-rules.pro`

**Interfaces:**
- Produces: `buildFeatures { compose = true; buildConfig = true }`, `BuildConfig.VERSION_NAME` = "0.3.0", `versionCode` 3 — consumed by Tasks 2–7.

- [ ] Add `id("org.jetbrains.kotlin.plugin.compose") version "2.1.10" apply false` to root `build.gradle.kts`; apply plugin in app module. Add compose BOM + `material3`, `androidx.compose.ui:ui*`, `activity-compose:1.10.1`, `lifecycle-runtime-compose:2.8.7`. Enable `buildConfig` + `compose`. Bump to `versionCode 3 / versionName "0.3.0"`. Keep `-keep` rules for engines; add none for Compose (default fine).
- [ ] Verify: `./gradlew :app:assembleDebug` resolves and builds (empty compose usage OK — add a placeholder `setContent {}` if needed to force compilation).
- [ ] Commit: `build(android): add compose toolchain and bump to 0.3.0`

### Task 2: Update subsystem (pure logic first)

**Files:**
- Create: `app/src/main/java/work/buildora/healthsync/update/UpdateState.kt`, `update/UpdateChecker.kt`, `update/ApkDownloader.kt`, `update/ApkInstaller.kt`
- Test: `app/src/test/java/work/buildora/healthsync/UpdateCheckerTest.kt`

**Interfaces:**
- Produces: `sealed interface UpdateState { Idle; Checking; UpToDate; Available(version,sizeBytes,downloadUrl); Downloading(percent,version); Ready(file,version); Failed(message) }`
- `object UpdateChecker { data class CompanionRelease(version,apkUrl,sizeBytes); fun parseSemver(tag): List<Int>?; fun isNewer(remote: List<Int>, localVersion: String): Boolean; fun parseReleasesJson(json: String, localVersion: String): CompanionRelease?; suspend fun checkLatest(context, force=false): CompanionRelease? (24h SharedPreferences throttle "update.lastCheckAt") }`
- `class ApkDownloader(context) { suspend fun download(url: String, version: String, onProgress: (Int) -> Unit): File }` → `context.cacheDir/update/nova-companion-<version>.apk`
- `object ApkInstaller { fun canInstallUnknownApps(ctx): Boolean; fun installIntent(ctx, file): Intent; fun unknownSourcesIntent(ctx): Intent; fun launchInstall(ctx, file) }`

- [ ] **Write failing tests first** (`UpdateCheckerTest`): `parseSemver("companion-v0.3.0") == [0,3,0]`; `parseSemver("v1.2") == null` for non-companion; `isNewer([0,3,0], "0.2.0")` true; `isNewer([0,2,0], "0.2.0")` false; `parseReleasesJson` picks newest `companion-v*` from a fixture array of mixed releases (skip drafts), extracting first asset named `nova-companion-android.apk` (browser_download_url, size); returns null when none newer.
- [ ] Run: `./gradlew :app:testDebugUnitTest --tests "*UpdateCheckerTest*"` → expect FAIL (unresolved).
- [ ] Implement `UpdateState.kt`, `UpdateChecker.kt` (org.json parsing, `HttpURLConnection` + `Accept: application/vnd.github+json`, `User-Agent` header), `ApkDownloader.kt` (stream with 4KB buffer, percent callback, mkdirs, atomic `.part` → rename), `ApkInstaller.kt`.
- [ ] Run tests → PASS. Commit: `feat(android): github releases update checker, downloader, installer`

### Task 3: Manifest + FileProvider

**Files:**
- Modify: `app/src/main/AndroidManifest.xml`; Create: `app/src/main/res/xml/file_paths.xml`

- [ ] Add `<uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES"/>`; add provider `androidx.core.content.FileProvider` authority `${applicationId}.updateprovider` with meta-data `android.support.FILE_PROVIDER_PATHS` → `@xml/file_paths`; `file_paths.xml`: `<cache-path name="update" path="update/"/>`.
- [ ] Verify: `./gradlew :app:lintDebug` passes. Commit: `feat(android): allow sideload updates via FileProvider`

### Task 4: NovaTheme + shared components

**Files:**
- Create: `app/src/main/java/work/buildora/healthsync/ui/NovaTheme.kt`, `ui/components/NovaComponents.kt`

**Interfaces:**
- Produces: `@Composable fun NovaTheme(content: @Composable () -> Unit)`; `NovaCard(title: String, titleColor: Color, active: Boolean = false, content: @Composable ColumnScope.() -> Unit)`; `PillButton(label: String, color: Color, filled: Boolean = false, onClick: () -> Unit)` (animatedScale press + ripple + haptic); `AnimatedProgressBar(percent: Float, color: Color)` (`animateFloatAsState`); `SectionLabel(text, color)`; `NovaStatRow(...)`; `ShimmerBox(modifier)` (`infiniteTransition`); `fun novaColor(status) helpers`. Exact palette: shell `0xFF0B1215`, card `0xFF132026`, active `0xFF162A32`, border `0xFF1D3038`, teal `0xFF14B8A6`, emerald `0xFF10B981`, amber `0xFFF59E0B`, red `0xFFEF4444`, violet `0xFFA78BFA`, blue `0xFF38BDF8`, text `0xFFF1F5F9/0xFF94A3B8/0xFF64748B`.
- [ ] Implement; verify `./gradlew :app:assembleDebug`. Commit: `feat(android): nova material3 theme and animated primitives`

### Task 5: NovaAppState (all operations, zero UI)

**Files:**
- Create: `app/src/main/java/work/buildora/healthsync/ui/NovaAppState.kt`; Rewrite: `MainActivity.kt`

**Interfaces:**
- Consumes: `DeviceSecrets`, `WidgetStateStore`, `NovaSyncCoordinator`, `NovaApi`, `HealthReader`, `ReminderScheduler`, `NotificationHelper`, `WidgetUpdater`, `UpdateChecker`, `ApkDownloader`, `ApkInstaller`.
- Produces (screens consume these):
```kotlin
class NovaAppState(activity: ComponentActivity, val secrets: DeviceSecrets, val store: WidgetStateStore) {
    val activeTab: Int; val busy: Boolean; val statusMessage: String?; val grantedPermissions: Set<String>
    val model: NovaDashboardModel?          // recomputed via refreshModel() after every mutation
    val updateState: UpdateState
    fun setTab(tab: Int); fun refreshModel(); fun bootstrap()          // onResume path
    fun requestHealthPermissions(perms: Set<String>)                   // HC contract callback → sync
    fun requestNotificationPermission(); fun requestExactAlarms(); fun openHealthConnectPlayStore()
    fun syncAll(); fun pairWithNova(); fun checkConnection(); fun syncNow(); fun openConnectionsPage()
    fun openPrivacy(); fun resetPairing()
    fun incrementGoal(delta: Int); fun nextQuote(); fun dismissMeal(slot: MealSlot)
    fun pinWidget(provider: Class<*>, title: String)
    fun saveHealthSettings(budget: Int?, steps: Int?, includeBurn: Boolean, lunch: String?, snack: String?, dinner: String?)
    fun saveTimetableBlock(existing: CustomTimetableTemplate?, draft: BlockDraft)   // data class BlockDraft(title, subtitle, startLocal, durationMinutes, days: List<Int>, kind, linkLabel, linkUrl) with validate(): String?
    fun deleteTimetableBlock(tpl: CustomTimetableTemplate)
    fun addQuickLink(label: String, url: String): Boolean; fun removeQuickLink(url: String)
    fun addMotivation(text: String); fun pickFoodApp(packageName: String)
    fun testMealNotification(); fun testTimetableNotification()
    fun checkForUpdate(force: Boolean); fun downloadAndStageUpdate(); fun installStagedUpdate()
    val foodAppCandidates: List<FoodAppRouter.FoodAppInfo>; val pairingNotice: String
}
```
- All validation regexes copied verbatim from old MainActivity (`^([01]\d|2[0-3]):[0-5]\d$`, URL rules, duration clamps). Status strings preserved exactly ("Pairing code: …\nExpires: …", "Waiting for website approval.", etc.).
- [ ] Implement state holder; rewrite `MainActivity` as host: `onCreate` → channels/workers/reminders, `setContent { NovaTheme { NovaApp(state) } }`; keep both activity-result contracts wired into state callbacks; `onNewIntent` → `setTab`.
- [ ] Verify: `./gradlew :app:assembleDebug` + `lintDebug`. Commit: `feat(android): compose state holder replacing imperative activity`

### Task 6: Scaffold + Today/Schedule screens

**Files:**
- Create: `ui/NovaApp.kt` (scaffold: header with sync-all, status banner, M3 `NavigationBar` 5 tabs, `AnimatedContent` tab body), `ui/screens/TodayScreen.kt`, `ui/screens/ScheduleScreen.kt`, `ui/dialogs/TimetableBlockDialog.kt`

**Content contract (strings preserved from old UI):** Today = hero NOW·Xm left (progress+links) / health & calorie card (animated counters, meal status pills, Open Food App / Health Details →) / goal card (+1, Next Quote) / pin widgets card. Schedule = TODAY'S TIMETABLE · date, blocks (NOW/✓ styling via color, links), CUSTOM RECURRING TIMETABLE (n) with + New/Edit/Delete, OPEN TASKS with Focus ↗, QUICK LINKS with + Add Link/Remove. Dialog = full BlockDraft editor (title, subtitle, start HH:MM, duration, kind dropdown focus/work/study/health/meal/event, day toggles Sun–Sat, link label/url).
- [ ] Implement with `AnimatedContent` (slide based on tab index delta), `animateItem()` on block lists, shimmer while `busy`. Dialogs via state in `NovaApp`.
- [ ] Verify: assembleDebug + lintDebug. Commit: `feat(android): animated scaffold, today & schedule screens`

### Task 7: Health/Goals/Setup screens + update card

**Files:**
- Create: `ui/screens/HealthScreen.kt`, `ui/screens/GoalsScreen.kt`, `ui/screens/SetupScreen.kt`, `ui/dialogs/SimpleInputDialogs.kt`

**Content contract:** Health = CALORIES CONSUMED VS BUDGET (animated bar, kcal headline, macros, vitals line, nutrition grant hint) / MEAL CHECKPOINTS (read-only) rows with Logged(kcal)/DUE NOW/Skipped/Scheduled badges + Open Food App/Skip / BUDGET & REMINDER SETTINGS form (budget, step goal, burn switch, 3 HH:mm fields, Save Health Settings, Pick Food App dialog). Goals = PERSONAL GOAL & STREAK (+/-1 counters, Open Goal Page ↗) / MOTIVATION MACHINE (quote, Next Quote, + Add Personal Reminder, deck list). Setup = PERMISSIONS & BACKGROUND SYNC checklist (5 rows with Granted/Needed chips + action buttons incl. HC permission flow, notifications, exact alarms) / 3 reminder toggles / test notification buttons / NOVA CLOUD PAIRING & SYNC (pair code block selectable, Check connection, Sync now, Open connections, Privacy, Reset with confirm) / **APP VERSION & UPDATES** card: current version, "Check for updates", state machine UI (Checking spinner → Available: version+size+`Download update` → progress bar → `Install now`; UpToDate ✓; Failed message + retry), launch-time auto-check surfaced here.
- [ ] Implement (quote crossfade via `Crossfade`, counters `animateIntAsState`, spring on +1 tap). Verify: `./gradlew testDebugUnitTest assembleRelease lintDebug` — full gate. Commit: `feat(android): health, goals, setup screens with self-update UI`

### Task 8: Release companion-v0.3.0

- [ ] `pnpm companions:package` sanity (runs packaging script; APK refreshed by gradle build), commit any manifest delta, push main, `git tag companion-v0.3.0 && git push origin companion-v0.3.0`.
- [ ] Watch CI (background `gh run watch`) → verify release assets + `UpdateChecker` would see v0.3.0 (unit test already proves parse).
- [ ] Commit: release tag only (no code commit needed).

### Task 9: Web — motion tokens + route transitions

**Files:**
- Modify: `src/app/ui-system.css` (append tokens + `.nova-pressable`, `.nova-card-hover`, `.nova-skeleton`, `@keyframes nova-shine/-fade-up`, reduced-motion guards)
- Create: `src/app/template.tsx` (fade/slide-up on route mount, `prefers-reduced-motion` respected)

- [ ] Verify: `pnpm lint && pnpm exec tsc --noEmit`. Commit: `feat(web): motion tokens, press/hover micro-interactions, route transitions`

### Task 10: Web — animated data + skeletons + empty states

**Files:**
- Create: `src/lib/use-count-up.ts` (hook: animate number on value change, respects reduced motion)
- Modify: `src/components/progress/ProgressChart.tsx` (CSS-transition bar fill + count-up value), `src/components/daily/HealthWorkspace.tsx` + `src/components/progress/MetricSummary.tsx` (count-up on stat values), 1–2 loading surfaces get `.nova-skeleton` (locate via grep for `loading`/`skeleton` usage), empty-state wrappers keep exact copy

- [ ] Verify: `pnpm lint && tsc`, then full `pnpm test:e2e` — all 360 must pass. Commit: `feat(web): animated health/progress metrics, skeletons, empty states`

### Task 11: Final release + docs

- [ ] Update README companion section line for v0.3.0 (feature line: "Compose UI + auto-update"), sub-README `android/health-sync/README.md` (Compose rewrite + update behavior + CI gate).
- [ ] Full verification: web suites + android gate. Commit: `docs: v0.3.0 companion release notes`, push, done (tag already pushed in Task 8; docs ride on main).
