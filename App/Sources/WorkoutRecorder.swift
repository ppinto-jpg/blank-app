import CoreLocation
import Foundation
import Observation
import PistaCore

@MainActor @Observable
final class WorkoutRecorder: NSObject {
    enum Phase { case idle, running, paused }
    private(set) var phase: Phase = .idle
    private(set) var workout: Workout?
    private(set) var gpsAccuracy: Double?
    private(set) var locationDenied = false
    private(set) var lapStart = Date()
    private(set) var lapMeters = 0.0

    @ObservationIgnored private let location = CLLocationManager()
    @ObservationIgnored private var lastFix: CLLocation?
    @ObservationIgnored private var lastHR: (Int, Date)?
    @ObservationIgnored private var accumulated = 0.0
    @ObservationIgnored private var resumed = Date()
    @ObservationIgnored private var saved = Date.distantPast
    /// Copia de seguridad periódica por si iOS cierra la app en medio del entrenamiento.
    @ObservationIgnored var onDraft: ((Workout?) -> Void)?

    func elapsed(at d: Date = Date()) -> Double { accumulated + (phase == .running ? max(0, d.timeIntervalSince(resumed)) : 0) }

    func start(_ kind: WorkoutKind) {
        let now = Date()
        workout = Workout(kind: kind, source: .app, start: now, end: now)
        accumulated = 0; resumed = now; lapStart = now; lapMeters = 0; lastFix = nil; lastHR = nil; phase = .running
        guard kind.usesGPS else { return }
        location.delegate = self
        location.desiredAccuracy = kCLLocationAccuracyBestForNavigation; location.activityType = .fitness; location.distanceFilter = 3
        location.pausesLocationUpdatesAutomatically = false
        if location.authorizationStatus == .notDetermined { location.requestWhenInUseAuthorization() } else { begin() }
    }
    private func begin() {
        switch location.authorizationStatus {
        case .authorizedAlways, .authorizedWhenInUse:
            locationDenied = false
            location.allowsBackgroundLocationUpdates = true; location.showsBackgroundLocationIndicator = true
            location.startUpdatingLocation()
        case .denied, .restricted: locationDenied = true
        default: break
        }
    }
    func pause() { guard phase == .running else { return }; accumulated = elapsed(); phase = .paused; lastFix = nil }
    func resume() { guard phase == .paused else { return }; resumed = Date(); phase = .running }
    func lap() { guard phase == .running, workout != nil else { return }; let n = Date(); workout!.laps.append(n); lapStart = n; lapMeters = workout!.meters }

    func finish() -> Workout? {
        guard var w = workout else { return nil }
        w.activeSeconds = elapsed(); w.end = Date()
        w.refreshHeartStats()
        cleanup()
        return w.activeSeconds >= 60 ? w : nil
    }
    func discard() { cleanup() }
    private func cleanup() { location.stopUpdatingLocation(); phase = .idle; workout = nil; gpsAccuracy = nil; onDraft?(nil) }

    func heartRate(_ hr: Int, at d: Date) {
        lastHR = (hr, d)
        guard phase == .running, workout != nil else { return }
        if let l = workout!.points.last, d.timeIntervalSince(l.date) < 1 { workout!.points[workout!.points.count - 1].hr = hr; return }
        append(TrackPoint(date: d, hr: hr, meters: workout!.kind.usesGPS && workout!.meters > 0 ? workout!.meters : nil))
    }
    private func append(_ p: TrackPoint) {
        workout!.points.append(p); workout!.end = p.date
        if p.date.timeIntervalSince(saved) > 20 {
            saved = p.date; var w = workout!; w.activeSeconds = elapsed(); w.refreshHeartStats(); onDraft?(w)
        }
    }
    private func fix(_ l: CLLocation) {
        gpsAccuracy = l.horizontalAccuracy
        guard phase == .running, workout != nil, l.horizontalAccuracy >= 0, l.horizontalAccuracy <= 25, l.timestamp >= workout!.start, abs(l.timestamp.timeIntervalSinceNow) < 10 else { return }
        if let p = lastFix {
            let dt = l.timestamp.timeIntervalSince(p.timestamp), d = l.distance(from: p)
            guard dt > 0 else { return }
            // Más de 45 km/h a pie es un salto del GPS.
            if d / dt > (workout!.kind == .ride ? 28 : 12.5) { return }
            workout!.meters += d
        }
        lastFix = l
        let hr = lastHR.flatMap { l.timestamp.timeIntervalSince($0.1) < 12 ? $0.0 : nil }
        append(TrackPoint(date: l.timestamp, hr: hr, lat: l.coordinate.latitude, lon: l.coordinate.longitude, alt: l.verticalAccuracy > 0 ? l.altitude : nil, meters: workout!.meters))
    }
    /// Ritmo de los últimos ~20 segundos, en s/km.
    var currentPace: Double? {
        guard let w = workout, let b = w.points.last(where: { $0.meters != nil }), Date().timeIntervalSince(b.date) < 15,
              let a = w.points.last(where: { $0.meters != nil && b.date.timeIntervalSince($0.date) >= 20 }), let m = a.meters, b.meters! - m > 15 else { return nil }
        return b.date.timeIntervalSince(a.date) / ((b.meters! - m) / 1000)
    }
}

extension WorkoutRecorder: CLLocationManagerDelegate {
    nonisolated func locationManagerDidChangeAuthorization(_ m: CLLocationManager) {
        MainActor.assumeIsolated { if phase != .idle, workout?.kind.usesGPS == true { begin() } }
    }
    nonisolated func locationManager(_ m: CLLocationManager, didUpdateLocations l: [CLLocation]) {
        MainActor.assumeIsolated { l.forEach(fix) }
    }
    nonisolated func locationManager(_ m: CLLocationManager, didFailWithError error: Error) {}
}
