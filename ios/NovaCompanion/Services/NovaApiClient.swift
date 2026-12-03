import Foundation

public enum NovaApiError: LocalizedError {
    case missingToken
    case serverError(Int, String)

    public var errorDescription: String? {
        switch self {
        case .missingToken:
            return "Paste your iPhone sync bearer token from personal.buildora.work/health first."
        case let .serverError(status, message):
            return "NOVA API error (\(status)): \(message)"
        }
    }
}

public final class NovaApiClient {
    public static let shared = NovaApiClient()
    private let origin = "https://personal.buildora.work"

    private var bearerToken: String {
        get { NovaSharedDefaults.shared.string(forKey: NovaSharedDefaults.bearerTokenKey) ?? "" }
        set { NovaSharedDefaults.shared.set(newValue.trimmingCharacters(in: .whitespacesAndNewlines), forKey: NovaSharedDefaults.bearerTokenKey) }
    }

    public var isConfigured: Bool { !bearerToken.isEmpty }

    public func setBearerToken(_ token: String) {
        bearerToken = token
    }

    public func getBearerToken() -> String {
        bearerToken
    }

    private func makeRequest(path: String, method: String, body: Data? = nil) throws -> URLRequest {
        guard !bearerToken.isEmpty else { throw NovaApiError.missingToken }
        guard let url = URL(string: "\(origin)/api/health-connect/\(path)") else {
            throw NovaApiError.serverError(400, "Invalid NOVA endpoint URL")
        }
        var request = URLRequest(url: url)
        request.httpMethod = method
        request.setValue("Bearer \(bearerToken)", forHTTPHeaderField: "Authorization")
        if let body {
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = body
        }
        return request
    }

    private func send(_ request: URLRequest) async throws -> Data {
        let (data, response) = try await URLSession.shared.data(for: request)
        guard let http = response as? HTTPURLResponse else {
            throw NovaApiError.serverError(500, "Unexpected response")
        }
        guard (200...299).contains(http.statusCode) else {
            let text = String(data: data, encoding: .utf8) ?? "Request failed"
            throw NovaApiError.serverError(http.statusCode, text)
        }
        return data
    }

    public func fetchWidgetSnapshot(date: String? = nil, timeZone: String = TimeZone.current.identifier) async throws -> NovaWidgetSnapshot {
        let calDate = date ?? Self.isoDateString(Date())
        let encodedDate = calDate.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? calDate
        let encodedTz = timeZone.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? "UTC"
        let request = try makeRequest(path: "widget?date=\(encodedDate)&tz=\(encodedTz)", method: "GET")
        let data = try await send(request)
        let snapshot = try JSONDecoder().decode(NovaWidgetSnapshot.self, from: data)
        NovaSharedDefaults.saveSnapshot(snapshot)
        return snapshot
    }

    public func syncHealthRecords(_ records: [NovaHealthRecordUpload]) async throws {
        guard !records.isEmpty else { return }
        struct Batch: Encodable {
            let records: [NovaHealthRecordUpload]
        }
        let body = try JSONEncoder().encode(Batch(records: records))
        let request = try makeRequest(path: "sync", method: "POST", body: body)
        _ = try await send(request)
    }

    public func incrementGoalMetric(date: String, delta: Int) async throws {
        let payload: [String: Any] = ["action": "increment_goal_metric", "date": date, "delta": delta]
        let body = try JSONSerialization.data(withJSONObject: payload)
        let request = try makeRequest(path: "widget", method: "POST", body: body)
        _ = try await send(request)
    }

    public func saveTimetableBlock(_ block: NovaTemplateBlock) async throws {
        struct ActionPayload: Encodable {
            let action = "save_timetable_block"
            let block: NovaTemplateBlock
        }
        let body = try JSONEncoder().encode(ActionPayload(block: block))
        let request = try makeRequest(path: "widget", method: "POST", body: body)
        _ = try await send(request)
    }

    public func deleteTimetableBlock(id: String) async throws {
        let payload: [String: Any] = ["action": "delete_timetable_block", "blockId": id]
        let body = try JSONSerialization.data(withJSONObject: payload)
        let request = try makeRequest(path: "widget", method: "POST", body: body)
        _ = try await send(request)
    }

    public static func isoDateString(_ date: Date) -> String {
        let formatter = DateFormatter()
        formatter.calendar = Calendar(identifier: .gregorian)
        formatter.dateFormat = "yyyy-MM-dd"
        formatter.timeZone = .current
        return formatter.string(from: date)
    }
}
