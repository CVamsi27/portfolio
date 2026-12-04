# NOVA Companion for iOS (SwiftUI + HealthKit + WidgetKit)

A multi-user SwiftUI starter for **NOVA (`personal.buildora.work`)** providing:

- **Read-only Apple Health (`HealthKit`) automatic sync** — steps, dietary calories consumed (`dietaryEnergyConsumed`), active calories (`activeEnergyBurned`), hydration, sleep analysis, body weight, and workouts. Zero manual food, water, or workout logging exists inside the app.
- **Home Screen & Lock Screen Widgets (`WidgetKit`)** — live timetable + action links, synced steps & calorie budget vs consumed, and daily goal momentum.
- **Custom Timetable & Links** — create/delete your own recurring blocks synced to `/api/health-connect/widget`.
- **Native iOS Notifications (`UNUserNotificationCenter`)** — local notifications when custom timetable blocks start or meal checkpoints arrive without synced HealthKit calories.

## Direct iPhone Downloads (No Terminal / No Xcode Required)

Downloadable iOS packages are served directly inside **`https://personal.buildora.work/health?view=connections`**:

- **Install iPhone App Profile** — [`nova-iphone.mobileconfig`](https://github.com/CVamsi27/portfolio/releases/download/companion-v0.2.0/nova-iphone.mobileconfig): one-tap full-screen Home Screen app installation enabling iOS 16.4+ native Web Push notifications (also linked in **Settings → Native Notifications**).
- **Apple Health Sync Shortcut** — [`nova-apple-health-sync.shortcut`](https://github.com/CVamsi27/portfolio/releases/download/companion-v0.2.0/nova-apple-health-sync.shortcut): signed Apple Shortcut pre-configured for `/api/health-connect/sync` with your one-time bearer token from **Health → Connections → Generate iPhone Sync Token** (no terminal or Xcode required).
- **Downloadable SwiftUI + HealthKit Source Archive** — [`nova-ios-companion.zip`](https://github.com/CVamsi27/portfolio/releases/download/companion-v0.2.0/nova-ios-companion.zip): packaged archive of `NovaCompanion` for native HealthKit + WidgetKit builds.

> All packages are published as [GitHub Release](https://github.com/CVamsi27/portfolio/releases) assets — the in-app links and this repository's docs point there, and no binaries live in git.

> **Why isn't there a raw `.ipa` file?** iOS Safari cannot sideload unsigned `.ipa` binaries outside the App Store or TestFlight, so `.mobileconfig` handles one-tap Home Screen app installation + Web Push while Apple Health sync runs via the signed Shortcut or downloadable SwiftUI archive.

## Optional Contributor Xcode Build

> **Note:** Compiling and code-signing the native SwiftUI Xcode project requires **Xcode 15+ on macOS** with an Apple Developer team profile (Command Line Tools alone do not include iOS SDKs or `xcodebuild`).

## Quick Xcode Setup

1. Open Xcode → **File → New → Project → iOS App** (`NovaCompanion`, SwiftUI, Swift).
2. Enable **HealthKit** and **App Groups** (`group.work.buildora.novacompanion`) under **Signing & Capabilities**.
3. Add a **Widget Extension** target (`NovaWidgets`) and add it to the same App Group (`group.work.buildora.novacompanion`).
4. Drop the files from `App/`, `Models/`, `Services/`, `Info.plist`, and `Widgets/` into the corresponding Xcode targets.
5. In `https://personal.buildora.work/health`, tap **Generate iPhone Sync Token**, copy the one-time Bearer token, and paste it into NOVA Companion → **Setup**.
