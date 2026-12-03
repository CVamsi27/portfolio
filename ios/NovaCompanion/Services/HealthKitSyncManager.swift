import Foundation
import HealthKit

@MainActor
public final class HealthKitSyncManager: ObservableObject {
    public static let shared = HealthKitSyncManager()
    private let store = HKHealthStore()

    @Published public private(set) var authorized = false
    @Published public private(set) var lastStatus = "Ready for read-only Apple Health sync"

    private var readTypes: Set<HKObjectType> {
        var types = Set<HKObjectType>()
        let identifiers: [HKQuantityTypeIdentifier] = [
            .stepCount,
            .activeEnergyBurned,
            .dietaryEnergyConsumed,
            .dietaryWater,
            .bodyMass,
            .restingHeartRate,
        ]
        for id in identifiers {
            if let q = HKObjectType.quantityType(forIdentifier: id) {
                types.insert(q)
            }
        }
        if let sleep = HKObjectType.categoryType(forIdentifier: .sleepAnalysis) {
            types.insert(sleep)
        }
        types.insert(HKObjectType.workoutType())
        return types
    }

    public var isHealthDataAvailable: Bool {
        HKHealthStore.isHealthDataAvailable()
    }

    public func requestReadOnlyAuthorization() async throws {
        guard isHealthDataAvailable else {
            lastStatus = "Apple Health is unavailable on this device."
            return
        }
        try await store.requestAuthorization(toShare: [], read: readTypes)
        authorized = true
        lastStatus = "Read-only Apple Health access granted."
    }

    public func collectTodayRecords(now: Date = Date()) async throws -> [NovaHealthRecordUpload] {
        guard isHealthDataAvailable else { return [] }
        let cal = Calendar.current
        let start = cal.startOfDay(for: now)
        let dateKey = NovaApiClient.isoDateString(now)
        let measuredAt = ISO8601DateFormatter().string(from: now)
        let updatedAt = Int64(now.timeIntervalSince1970 * 1000)

        var records: [NovaHealthRecordUpload] = []

        if let steps = try await cumulativeSum(.stepCount, unit: .count(), start: start, end: now), steps > 0 {
            records.append(NovaHealthRecordUpload(id: "ios-steps-\(dateKey)", type: "steps", date: dateKey, value: steps, unit: "count", measuredAt: measuredAt, updatedAt: updatedAt))
        }
        if let consumed = try await cumulativeSum(.dietaryEnergyConsumed, unit: .kilocalorie(), start: start, end: now), consumed > 0 {
            records.append(NovaHealthRecordUpload(id: "ios-kcal-consumed-\(dateKey)", type: "calories_consumed", date: dateKey, value: consumed, unit: "kcal", measuredAt: measuredAt, updatedAt: updatedAt))
        }
        if let active = try await cumulativeSum(.activeEnergyBurned, unit: .kilocalorie(), start: start, end: now), active > 0 {
            records.append(NovaHealthRecordUpload(id: "ios-active-kcal-\(dateKey)", type: "active_calories", date: dateKey, value: active, unit: "kcal", measuredAt: measuredAt, updatedAt: updatedAt))
        }
        if let water = try await cumulativeSum(.dietaryWater, unit: .literUnit(with: .milli), start: start, end: now), water > 0 {
            records.append(NovaHealthRecordUpload(id: "ios-hydration-\(dateKey)", type: "hydration", date: dateKey, value: water, unit: "ml", measuredAt: measuredAt, updatedAt: updatedAt))
        }
        if let weight = try await latestQuantity(.bodyMass, unit: .gramUnit(with: .kilo)), weight > 0 {
            records.append(NovaHealthRecordUpload(id: "ios-weight-\(dateKey)", type: "weight", date: dateKey, value: weight, unit: "kg", measuredAt: measuredAt, updatedAt: updatedAt))
        }
        if let rhr = try await latestQuantity(.restingHeartRate, unit: HKUnit.count().unitDivided(by: .minute())), rhr > 0 {
            records.append(NovaHealthRecordUpload(id: "ios-rhr-\(dateKey)", type: "resting_hr", date: dateKey, value: rhr, unit: "bpm", measuredAt: measuredAt, updatedAt: updatedAt))
        }

        let workoutMinutes = try await workoutDurationMinutes(start: start, end: now)
        if workoutMinutes > 0 {
            records.append(NovaHealthRecordUpload(id: "ios-exercise-\(dateKey)", type: "exercise", date: dateKey, value: workoutMinutes, unit: "minutes", measuredAt: measuredAt, updatedAt: updatedAt, title: "Apple Health Workouts"))
        }

        let sleepMinutes = try await sleepDurationMinutes(start: cal.date(byAdding: .hour, value: -18, to: start) ?? start, end: now)
        if sleepMinutes > 0 {
            records.append(NovaHealthRecordUpload(id: "ios-sleep-\(dateKey)", type: "sleep", date: dateKey, value: sleepMinutes, unit: "minutes", measuredAt: measuredAt, updatedAt: updatedAt))
        }

        return records
    }

    public func syncNow() async throws -> Int {
        let records = try await collectTodayRecords()
        try await NovaApiClient.shared.syncHealthRecords(records)
        lastStatus = "Synced \(records.count) read-only Apple Health metric(s)."
        return records.count
    }

    private func cumulativeSum(_ id: HKQuantityTypeIdentifier, unit: HKUnit, start: Date, end: Date) async throws -> Double? {
        guard let qType = HKObjectType.quantityType(forIdentifier: id) else { return nil }
        let predicate = HKQuery.predicateForSamples(withStart: start, end: end, options: .strictStartDate)
        return try await withCheckedThrowingContinuation { continuation in
            let query = HKStatisticsQuery(quantityType: qType, quantitySamplePredicate: predicate, options: .cumulativeSum) { _, result, error in
                if let error {
                    continuation.resume(throwing: error)
                    return
                }
                continuation.resume(returning: result?.sumQuantity()?.doubleValue(for: unit))
            }
            store.execute(query)
        }
    }

    private func latestQuantity(_ id: HKQuantityTypeIdentifier, unit: HKUnit) async throws -> Double? {
        guard let qType = HKObjectType.quantityType(forIdentifier: id) else { return nil }
        let sort = [NSSortDescriptor(key: HKSampleSortIdentifierEndDate, ascending: false)]
        return try await withCheckedThrowingContinuation { continuation in
            let query = HKSampleQuery(sampleType: qType, predicate: nil, limit: 1, sortDescriptors: sort) { _, samples, error in
                if let error {
                    continuation.resume(throwing: error)
                    return
                }
                let sample = samples?.first as? HKQuantitySample
                continuation.resume(returning: sample?.quantity.doubleValue(for: unit))
            }
            store.execute(query)
        }
    }

    private func workoutDurationMinutes(start: Date, end: Date) async throws -> Double {
        let predicate = HKQuery.predicateForSamples(withStart: start, end: end, options: .strictStartDate)
        return try await withCheckedThrowingContinuation { continuation in
            let query = HKSampleQuery(sampleType: HKObjectType.workoutType(), predicate: predicate, limit: 50, sortDescriptors: nil) { _, samples, error in
                if let error {
                    continuation.resume(throwing: error)
                    return
                }
                let mins = (samples as? [HKWorkout] ?? []).reduce(0.0) { $0 + $1.duration / 60.0 }
                continuation.resume(returning: mins.rounded())
            }
            store.execute(query)
        }
    }

    private func sleepDurationMinutes(start: Date, end: Date) async throws -> Double {
        guard let sleepType = HKObjectType.categoryType(forIdentifier: .sleepAnalysis) else { return 0 }
        let predicate = HKQuery.predicateForSamples(withStart: start, end: end, options: .strictStartDate)
        return try await withCheckedThrowingContinuation { continuation in
            let query = HKSampleQuery(sampleType: sleepType, predicate: predicate, limit: 200, sortDescriptors: nil) { _, samples, error in
                if let error {
                    continuation.resume(throwing: error)
                    return
                }
                let asleepValues: Set<Int> = [
                    HKCategoryValueSleepAnalysis.asleepUnspecified.rawValue,
                    HKCategoryValueSleepAnalysis.asleepCore.rawValue,
                    HKCategoryValueSleepAnalysis.asleepDeep.rawValue,
                    HKCategoryValueSleepAnalysis.asleepREM.rawValue,
                ]
                let mins = (samples as? [HKCategorySample] ?? [])
                    .filter { asleepValues.contains($0.value) }
                    .reduce(0.0) { $0 + $1.endDate.timeIntervalSince($1.startDate) / 60.0 }
                continuation.resume(returning: mins.rounded())
            }
            store.execute(query)
        }
    }
}
