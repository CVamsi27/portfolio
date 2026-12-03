import SwiftUI
import WidgetKit

struct NovaTimelineEntry: TimelineEntry {
    let date: Date
    let snapshot: NovaWidgetSnapshot?
}

struct NovaTimelineProvider: TimelineProvider {
    func placeholder(in context: Context) -> NovaTimelineEntry {
        NovaTimelineEntry(date: Date(), snapshot: nil)
    }

    func getSnapshot(in context: Context, completion: @escaping (NovaTimelineEntry) -> Void) {
        completion(NovaTimelineEntry(date: Date(), snapshot: NovaSharedDefaults.loadSnapshot()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<NovaTimelineEntry>) -> Void) {
        Task {
            let snap = (try? await NovaApiClient.shared.fetchWidgetSnapshot()) ?? NovaSharedDefaults.loadSnapshot()
            let nextRefresh = Calendar.current.date(byAdding: .minute, value: 15, to: Date()) ?? Date().addingTimeInterval(900)
            completion(Timeline(entries: [NovaTimelineEntry(date: Date(), snapshot: snap)], policy: .after(nextRefresh)))
        }
    }
}

struct NovaWidgetEntryView: View {
    let entry: NovaTimelineEntry
    @Environment(\.widgetFamily) private var family

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                Text("NOVA")
                    .font(.caption2.bold())
                    .foregroundStyle(.teal)
                Spacer()
                if let goal = entry.snapshot?.goal {
                    Text("\(goal.dailyMetricToday)/\(goal.dailyMetricTarget)")
                        .font(.caption2.bold())
                        .foregroundStyle(.green)
                }
            }

            if let snap = entry.snapshot {
                if let current = currentBlock(in: snap) {
                    Text("NOW · \(current.startLocal) \(current.title)")
                        .font(.caption.bold())
                        .lineLimit(1)
                } else if let next = snap.timetable.first {
                    Text("NEXT · \(next.startLocal) \(next.title)")
                        .font(.caption.bold())
                        .lineLimit(1)
                } else {
                    Text(snap.goal.title)
                        .font(.caption.bold())
                        .lineLimit(1)
                }

                Text("Steps: \(snap.health.serverSteps ?? 0)/\(snap.health.stepGoal) · \(snap.health.serverCaloriesConsumed ?? 0)/\(snap.health.calorieBudget) kcal")
                    .font(.caption2)
                    .foregroundStyle(.secondary)
                    .lineLimit(1)

                if family != .systemSmall {
                    Text("“\(snap.motivation.dailyQuote)”")
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                        .lineLimit(2)
                }
            } else {
                Text("Open NOVA Companion to sync your iPhone token & Apple Health.")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
        }
        .padding()
        .containerBackground(.background, for: .widget)
    }

    private func currentBlock(in snap: NovaWidgetSnapshot) -> NovaTimetableBlock? {
        let nowMs = entry.date.timeIntervalSince1970 * 1000
        return snap.timetable.first { $0.startAtMs <= nowMs && nowMs < $0.endAtMs }
    }
}

struct NovaCommandWidget: Widget {
    let kind = "NovaCommandWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: NovaTimelineProvider()) { entry in
            NovaWidgetEntryView(entry: entry)
        }
        .configurationDisplayName("NOVA Companion")
        .description("Live timetable, Apple Health steps vs calorie budget, and goal motivation.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    }
}
