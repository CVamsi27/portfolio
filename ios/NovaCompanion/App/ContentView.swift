import SwiftUI
import WidgetKit

struct ContentView: View {
    @StateObject private var healthKit = HealthKitSyncManager.shared
    @State private var snapshot: NovaWidgetSnapshot? = NovaSharedDefaults.loadSnapshot()
    @State private var tokenInput = NovaApiClient.shared.getBearerToken()
    @State private var statusMessage = ""
    @State private var busy = false

    // Custom timetable block draft
    @State private var showAddBlock = false
    @State private var draftTitle = ""
    @State private var draftSubtitle = ""
    @State private var draftStart = "09:00"
    @State private var draftDuration = "60"
    @State private var draftLinkLabel = ""
    @State private var draftLinkUrl = ""

    var body: some View {
        NavigationStack {
            TabView {
                todayTab
                    .tabItem { Label("Today", systemImage: "sparkles") }

                scheduleTab
                    .tabItem { Label("Timetable", systemImage: "calendar") }

                healthTab
                    .tabItem { Label("Health", systemImage: "heart.fill") }

                setupTab
                    .tabItem { Label("Setup", systemImage: "gearshape") }
            }
            .navigationTitle("NOVA Companion")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button(busy ? "Syncing..." : "Sync") {
                        Task { await refreshAll() }
                    }
                    .disabled(busy || !NovaApiClient.shared.isConfigured)
                }
            }
        }
        .task {
            if NovaApiClient.shared.isConfigured {
                await refreshAll()
            }
        }
        .sheet(isPresented: $showAddBlock) {
            addBlockSheet
        }
    }

    private var todayTab: some View {
        List {
            if !statusMessage.isEmpty {
                Section { Text(statusMessage).font(.caption).foregroundStyle(.secondary) }
            }

            if let snap = snapshot {
                Section("Personal Goal · \(snap.goal.dailyMetricToday)/\(snap.goal.dailyMetricTarget) \(snap.goal.dailyMetricLabel)") {
                    Text(snap.goal.title).font(.headline)
                    Text(snap.goal.why).font(.subheadline).foregroundStyle(.secondary)
                    Button("+1 \(snap.goal.dailyMetricLabel)") {
                        Task {
                            try? await NovaApiClient.shared.incrementGoalMetric(date: snap.date, delta: 1)
                            await refreshAll()
                        }
                    }
                }

                Section("Live Timetable (\(snap.timetable.count) blocks)") {
                    ForEach(snap.timetable) { block in
                        VStack(alignment: .leading, spacing: 4) {
                            Text("\(block.startLocal)–\(block.endLocal) · \(block.title)").font(.subheadline.bold())
                            if !block.subtitle.isEmpty {
                                Text(block.subtitle).font(.caption).foregroundStyle(.secondary)
                            }
                            if let url = URL(string: block.url) {
                                Link("Open Link ↗", destination: url).font(.caption)
                            }
                        }
                    }
                }

                Section("Daily Motivation") {
                    Text("“\(snap.motivation.dailyQuote)”").font(.subheadline)
                }
            } else {
                ContentUnavailableView("Connect iPhone Token", systemImage: "iphone.and.arrow.forward", description: Text("Open the Setup tab to paste your iPhone token from personal.buildora.work/health."))
            }
        }
    }

    private var scheduleTab: some View {
        List {
            Section {
                Button("+ Add Recurring Block") { showAddBlock = true }
            }
            let templates = (snapshot?.templateBlocks ?? []).filter { $0.deleted != true }
            Section("Your Custom Timetable Templates") {
                if templates.isEmpty {
                    Text("No custom templates saved yet. Add a recurring block above.")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                } else {
                    ForEach(templates) { tpl in
                        VStack(alignment: .leading, spacing: 4) {
                            Text("\(tpl.startLocal) · \(tpl.title) (\(tpl.durationMinutes)m)").font(.subheadline.bold())
                            if let sub = tpl.subtitle, !sub.isEmpty {
                                Text(sub).font(.caption).foregroundStyle(.secondary)
                            }
                        }
                        .swipeActions {
                            Button(role: .destructive) {
                                Task {
                                    try? await NovaApiClient.shared.deleteTimetableBlock(id: tpl.id)
                                    await refreshAll()
                                }
                            } label: {
                                Label("Delete", systemImage: "trash")
                            }
                        }
                    }
                }
            }
        }
    }

    private var healthTab: some View {
        List {
            Section("Read-Only Apple Health Sync") {
                Text("Food calories, hydration, workouts, sleep, steps, and weight sync automatically from Apple Health. Manual logging is disabled.")
                    .font(.caption)
                    .foregroundStyle(.secondary)
                Button("Sync Apple Health Now") {
                    Task { await refreshAll() }
                }
                .disabled(busy)
            }
            if let health = snapshot?.health {
                Section("Today's Summary") {
                    LabeledContent("Steps", value: "\(health.serverSteps ?? 0) / \(health.stepGoal)")
                    LabeledContent("Calories Consumed", value: "\(health.serverCaloriesConsumed ?? 0) kcal")
                    LabeledContent("Calorie Budget", value: "\(health.calorieBudget) kcal")
                    if let active = health.serverActiveCalories {
                        LabeledContent("Active Burn", value: "\(active) kcal")
                    }
                    if let sleep = health.serverSleepMinutes {
                        LabeledContent("Sleep", value: "\(sleep) min")
                    }
                    if let weight = health.serverWeightKg {
                        LabeledContent("Weight", value: String(format: "%.1f kg", weight))
                    }
                }
            }
        }
    }

    private var setupTab: some View {
        Form {
            Section("iPhone Pairing Credential") {
                SecureField("Bearer <deviceId>.<secret>", text: $tokenInput)
                Button("Save Token & Test Connection") {
                    NovaApiClient.shared.setBearerToken(tokenInput)
                    Task { await refreshAll() }
                }
            }
            Section("Permissions & Native Notifications") {
                Button("Allow Read-Only Apple Health") {
                    Task {
                        try? await healthKit.requestReadOnlyAuthorization()
                        statusMessage = healthKit.lastStatus
                    }
                }
                Button("Enable iOS Timetable Notifications") {
                    Task {
                        let granted = (try? await NotificationScheduler.shared.requestPermission()) ?? false
                        if granted, let snap = snapshot {
                            await NotificationScheduler.shared.scheduleTimetableAlerts(from: snap)
                        }
                        statusMessage = granted ? "iOS notifications enabled." : "Notification permission denied."
                    }
                }
                Button("Send Test iOS Notification") {
                    Task {
                        await NotificationScheduler.shared.sendLocalTest()
                        statusMessage = "Local iOS notification scheduled (2s)."
                    }
                }
            }
        }
    }

    private var addBlockSheet: some View {
        NavigationStack {
            Form {
                TextField("Title", text: $draftTitle)
                TextField("Subtitle (optional)", text: $draftSubtitle)
                TextField("Start Time (HH:MM)", text: $draftStart)
                TextField("Duration (minutes)", text: $draftDuration)
                TextField("Link Label (optional)", text: $draftLinkLabel)
                TextField("Link URL (https://... or /plan)", text: $draftLinkUrl)
            }
            .navigationTitle("Add Timetable Block")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { showAddBlock = false }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        Task {
                            let mins = Int(draftDuration) ?? 60
                            let cleanUrl = draftLinkUrl.trimmingCharacters(in: .whitespacesAndNewlines)
                            let links = cleanUrl.isEmpty ? [] : [NovaWidgetLink(label: draftLinkLabel.isEmpty ? "Open" : draftLinkLabel, url: cleanUrl)]
                            let block = NovaTemplateBlock(
                                title: draftTitle,
                                subtitle: draftSubtitle.isEmpty ? nil : draftSubtitle,
                                startLocal: draftStart,
                                durationMinutes: max(5, min(720, mins)),
                                days: [0, 1, 2, 3, 4, 5, 6],
                                kind: "focus",
                                links: links
                            )
                            try? await NovaApiClient.shared.saveTimetableBlock(block)
                            showAddBlock = false
                            draftTitle = ""
                            draftSubtitle = ""
                            await refreshAll()
                        }
                    }
                    .disabled(draftTitle.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
        }
    }

    private func refreshAll() async {
        busy = true
        defer { busy = false }
        do {
            if healthKit.authorized {
                _ = try? await healthKit.syncNow()
            }
            let latest = try await NovaApiClient.shared.fetchWidgetSnapshot()
            snapshot = latest
            await NotificationScheduler.shared.scheduleTimetableAlerts(from: latest)
            WidgetCenter.shared.reloadAllTimelines()
            statusMessage = "Synced at \(Date().formatted(date: .omitted, time: .shortened))"
        } catch {
            statusMessage = error.localizedDescription
        }
    }
}
