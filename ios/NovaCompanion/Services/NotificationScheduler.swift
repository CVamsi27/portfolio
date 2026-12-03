import Foundation
import UserNotifications

public final class NotificationScheduler {
    public static let shared = NotificationScheduler()
    private let center = UNUserNotificationCenter.current()

    public func requestPermission() async throws -> Bool {
        try await center.requestAuthorization(options: [.alert, .sound, .badge])
    }

    public func scheduleTimetableAlerts(from snapshot: NovaWidgetSnapshot) async {
        let existing = await center.pendingNotificationRequests()
        let timetableIds = existing.map(\.identifier).filter { $0.hasPrefix("nova-block-") }
        center.removePendingNotificationRequests(withIdentifiers: timetableIds)

        let nowMs = Date().timeIntervalSince1970 * 1000
        for block in snapshot.timetable where block.startAtMs > nowMs && !block.done {
            let fireDate = Date(timeIntervalSince1970: block.startAtMs / 1000)
            let comps = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute], from: fireDate)
            let content = UNMutableNotificationContent()
            content.title = "Now: \(block.title)"
            content.body = "\(block.startLocal)–\(block.endLocal)\(block.subtitle.isEmpty ? "" : " · \(block.subtitle)")"
            content.sound = .default
            content.userInfo = ["url": block.url]

            let trigger = UNCalendarNotificationTrigger(dateMatching: comps, repeats: false)
            let request = UNNotificationRequest(
                identifier: "nova-block-\(block.id)",
                content: content,
                trigger: trigger
            )
            try? await center.add(request)
        }
    }

    public func sendLocalTest() async {
        let content = UNMutableNotificationContent()
        content.title = "NOVA Native iOS Alert"
        content.body = "Timetable and Apple Health reminders are ready."
        content.sound = .default
        let trigger = UNTimeIntervalNotificationTrigger(timeInterval: 2, repeats: false)
        let request = UNNotificationRequest(identifier: "nova-ios-test", content: content, trigger: trigger)
        try? await center.add(request)
    }
}
