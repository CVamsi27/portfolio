import Foundation

public struct NovaWidgetLink: Codable, Hashable, Identifiable {
    public var id: String { "\(label):\(url)" }
    public let label: String
    public let url: String

    public init(label: String, url: String) {
        self.label = label
        self.url = url
    }
}

public struct NovaTimetableBlock: Codable, Hashable, Identifiable {
    public let id: String
    public let startLocal: String
    public let endLocal: String
    public let startAtMs: Double
    public let endAtMs: Double
    public let durationMinutes: Int
    public let title: String
    public let subtitle: String
    public let kind: String
    public let done: Bool
    public let url: String
    public let links: [NovaWidgetLink]
}

public struct NovaTemplateBlock: Codable, Hashable, Identifiable {
    public var id: String
    public var title: String
    public var subtitle: String?
    public var startLocal: String
    public var durationMinutes: Int
    public var days: [Int]
    public var kind: String
    public var links: [NovaWidgetLink]
    public var enabled: Bool
    public var updatedAt: Int64
    public var deleted: Bool?

    public init(
        id: String = UUID().uuidString,
        title: String,
        subtitle: String? = nil,
        startLocal: String,
        durationMinutes: Int,
        days: [Int],
        kind: String,
        links: [NovaWidgetLink] = [],
        enabled: Bool = true,
        updatedAt: Int64 = Int64(Date().timeIntervalSince1970 * 1000),
        deleted: Bool? = nil
    ) {
        self.id = id
        self.title = title
        self.subtitle = subtitle
        self.startLocal = startLocal
        self.durationMinutes = durationMinutes
        self.days = days
        self.kind = kind
        self.links = links
        self.enabled = enabled
        self.updatedAt = updatedAt
        self.deleted = deleted
    }
}

public struct NovaHealthSummary: Codable {
    public let stepGoal: Int
    public let calorieBudget: Int
    public let serverSteps: Int?
    public let serverCaloriesConsumed: Int?
    public let serverActiveCalories: Int?
    public let serverSleepMinutes: Int?
    public let serverWeightKg: Double?
    public let serverHydrationMl: Int?
}

public struct NovaGoalSummary: Codable {
    public let title: String
    public let category: String
    public let why: String
    public let dailyMetricLabel: String
    public let dailyMetricTarget: Int
    public let dailyMetricToday: Int
    public let streakDays: Int
    public let milestonesDone: Int
    public let milestonesTotal: Int
    public let nextMilestone: String?
}

public struct NovaMotivationSummary: Codable {
    public let dailyQuote: String
    public let deck: [String]
}

public struct NovaTodoItem: Codable, Identifiable {
    public let id: String
    public let text: String
    public let priority: String
    public let tag: String
    public let date: String
    public let url: String
}

public struct NovaWidgetSnapshot: Codable {
    public let version: Int
    public let isOwner: Bool?
    public let date: String
    public let timeZone: String
    public let generatedAt: String
    public let timetable: [NovaTimetableBlock]
    public let templateBlocks: [NovaTemplateBlock]?
    public let todos: [NovaTodoItem]
    public let quickLinks: [NovaWidgetLink]
    public let health: NovaHealthSummary
    public let goal: NovaGoalSummary
    public let motivation: NovaMotivationSummary
}

public struct NovaHealthRecordUpload: Encodable {
    public let id: String
    public let type: String
    public let date: String
    public let value: Double
    public let unit: String
    public let source: String
    public let measuredAt: String
    public let updatedAt: Int64
    public let title: String?

    public init(
        id: String,
        type: String,
        date: String,
        value: Double,
        unit: String,
        source: String = "Apple Health",
        measuredAt: String,
        updatedAt: Int64 = Int64(Date().timeIntervalSince1970 * 1000),
        title: String? = nil
    ) {
        self.id = id
        self.type = type
        self.date = date
        self.value = value
        self.unit = unit
        self.source = source
        self.measuredAt = measuredAt
        self.updatedAt = updatedAt
        self.title = title
    }
}

public enum NovaSharedDefaults {
    public static let suiteName = "group.work.buildora.novacompanion"
    public static let snapshotKey = "nova_cached_widget_snapshot"
    public static let bearerTokenKey = "nova_ios_bearer_token"

    public static var shared: UserDefaults {
        UserDefaults(suiteName: suiteName) ?? .standard
    }

    public static func saveSnapshot(_ snapshot: NovaWidgetSnapshot) {
        if let encoded = try? JSONEncoder().encode(snapshot) {
            shared.set(encoded, forKey: snapshotKey)
        }
    }

    public static func loadSnapshot() -> NovaWidgetSnapshot? {
        guard let data = shared.data(forKey: snapshotKey) else { return nil }
        return try? JSONDecoder().decode(NovaWidgetSnapshot.self, from: data)
    }
}
