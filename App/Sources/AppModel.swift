import Foundation
import Observation
import PistaCore
import UIKit

@MainActor @Observable
final class AppModel {
    let band = BandManager()
    let recorder = WorkoutRecorder()
    private(set) var report: Report?
    private(set) var workouts: [Workout] = []
    private(set) var spots: [SpotReading] = []
    private(set) var marks: [Mark] = []
    private(set) var checkIns: [CheckIn] = []
    private(set) var competition: Competition?
    private(set) var strava: StravaCredentials?
    private(set) var uploading = false
    var message: String?
    var profile: Profile { didSet { if profile != oldValue { try? store.set("profile", profile); refresh() } } }
    var onboarded: Bool { didSet { UserDefaults.standard.set(onboarded, forKey: "onboarded") } }
    /// Publicar también lo que se dedujo del pulso y los pasos, sin preguntar.
    var autoUploadDetected: Bool { didSet { UserDefaults.standard.set(autoUploadDetected, forKey: "autoDetected") } }
    var stravaBase: String { didSet { UserDefaults.standard.set(stravaBase, forKey: "stravaBase") } }
    let isDemo: Bool

    @ObservationIgnored let store: Store
    @ObservationIgnored private var bandEnds: [Date] = []
    @ObservationIgnored private var ticks: [TrackPoint] = []
    @ObservationIgnored private var retry: Task<Void, Never>?
    @ObservationIgnored private var refreshing: Task<Void, Never>?
    @ObservationIgnored private var lastAttempt = Date.distantPast
    @ObservationIgnored private let login = StravaLogin()

    init(demo: Bool = false, scenario: Demo.Scenario = .peak) {
        isDemo = demo
        let u = UserDefaults.standard
        let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let path = dir.appending(path: "pista.sqlite").path()
        // Accesible con el teléfono bloqueado: la sincronización corre en segundo plano.
        try? FileManager.default.setAttributes([.protectionKey: FileProtectionType.completeUntilFirstUserAuthentication], ofItemAtPath: dir.path())
        let disk = try? Store(path: demo ? ":memory:" : path)
        store = disk ?? (try! Store(path: ":memory:"))
        if disk == nil { message = "No se pudo abrir la base de datos: los datos de esta sesión no se van a guardar." }
        profile = store.setting("profile", Profile.self) ?? Profile()
        onboarded = demo || u.bool(forKey: "onboarded")
        autoUploadDetected = u.bool(forKey: "autoDetected")
        stravaBase = u.string(forKey: "stravaBase") ?? StravaClient.defaultBase
        if demo { loadDemo(scenario) } else {
            strava = Keychain.load("strava", StravaCredentials.self)
            wire(); recoverDraft(); refresh()
            if onboarded { band.start() }
        }
    }

    private func loadDemo(_ s: Demo.Scenario) {
        let h = Demo.history(now: Date(), calendar: .current, scenario: s)
        profile = h.profile
        try? store.save(.hr, h.hr); try? store.save(.stress, h.stress); try? store.save(.hrv, h.hrv); try? store.save(.spo2, h.spo2); try? store.save(.spo2min, h.spo2min)
        try? store.save(steps: h.steps)
        h.nights.forEach { try? store.save($0) }; h.workouts.forEach { try? store.save($0) }; h.marks.forEach { try? store.save($0) }; h.checkIns.forEach { try? store.save($0) }
        try? store.set("competition", h.competition)
        band.loadDemo(); refresh()
    }

    // MARK: Conexiones

    private func wire() {
        band.onReady = { [weak self] in Task { await self?.sync(force: true) } }
        band.onHeartRate = { [weak self] hr, d in self?.recorder.heartRate(hr, at: d) }
        band.onEvent = { [weak self] e in self?.handle(e) }
        recorder.onDraft = { [weak self] w in try? self?.store.set("draft", w) }
    }
    private func handle(_ e: BandProtocol.Event) {
        switch e {
        case .sportTick(let s, let hr) where recorder.phase == .idle:
            // Ejercicio iniciado en la pulsera: vamos guardando la curva en vivo.
            let now = Date()
            if ticks.isEmpty, s > 0 { ticks.append(TrackPoint(date: now.addingTimeInterval(-Double(s)))) }
            ticks.append(TrackPoint(date: now, hr: hr))
        case .sportEnded where recorder.phase == .idle:
            bandEnds.append(Date())
            Task { await sync(force: true) }
        case .newData, .activityTotals, .battery:
            Task { await sync(force: false) }
        default: break
        }
    }

    func sync(force: Bool) async {
        guard !isDemo, recorder.phase == .idle, !band.liveOn || force else { return }
        guard force || Date().timeIntervalSince(lastAttempt) > 20 * 60 else { return }
        lastAttempt = Date()
        let bg = UIApplication.shared.beginBackgroundTask()
        defer { UIApplication.shared.endBackgroundTask(bg) }
        if await band.sync(into: store) { detect() }
        await compute()
        notify()
        await flushUploads()
    }

    /// Busca entrenamientos nuevos en lo recién descargado.
    private func detect() {
        let now = Date(), from = Calendar.current.day(now, -7)
        guard let hr = try? store.samples(.hr, from: from, to: now), let steps = try? store.steps(from: from, to: now),
              var existing = try? store.workouts(from: from.addingTimeInterval(-86400)) else { return }
        var new: [Workout] = []
        // Si la pulsera transmitió la sesión en vivo, esa curva es mejor que la reconstruida.
        if let end = bandEnds.last, let a = ticks.first, let b = ticks.last, b.date.timeIntervalSince(a.date) > 180, end.timeIntervalSince(b.date) < 600 {
            var w = Workout(kind: .other, source: .band, start: a.date, end: b.date); w.points = ticks.filter { $0.hr != nil }; w.refreshHeartStats()
            let span = steps.filter { $0.date < b.date && $0.date.addingTimeInterval(900) > a.date }
            func share(_ s: StepSlot) -> Double { max(0, min(s.date.addingTimeInterval(900), b.date).timeIntervalSince(max(s.date, a.date))) / 900 }
            let cadence = span.reduce(0) { $0 + Double($1.steps) * share($1) } / w.minutes
            if cadence >= 60 { w.kind = cadence >= 105 ? .run : .walk; w.meters = span.reduce(0) { $0 + Double($1.meters) * share($1) } }
            w.strava = .queued
            if !existing.contains(where: { $0.overlaps(w.start, w.end) }) { new.append(w); existing.append(w) }
        }
        new += ActivityDetector.detect(hr: hr, steps: steps, existing: existing, ignored: (try? store.ignoredSpans(from: from)) ?? [], profile: profile,
                                       rest: report?.restingHR ?? 60, bandEnded: bandEnds, now: now)
        // La pulsera guarda el pulso cada 5 min: el tramo final puede llegar recién en la próxima sincronización.
        let covered = new.filter { $0.source == .band }
        bandEnds.removeAll { e in now.timeIntervalSince(e) > 6 * 3600 || (covered + existing).contains { $0.source == .band && abs($0.end.timeIntervalSince(e)) < 1500 } }
        retry?.cancel(); retry = nil
        if bandEnds.isEmpty { ticks = [] }
        else if let e = bandEnds.last, now.timeIntervalSince(e) < 1500 {
            retry = Task { try? await Task.sleep(for: .seconds(360)); if !Task.isCancelled { Task { await sync(force: true) } } }
        }
        for var w in new {
            if w.source == .detected, autoUploadDetected { w.strava = .queued }
            if strava?.isConnected != true, w.strava == .queued { w.strava = .none }
            try? store.save(w)
            if w.strava == .needsConfirmation { Notifier.once("w-\(w.id)", title: "¿Entrenaste?", body: "Encontré \(w.kind.label.lowercased()) de \(Format.hm(w.minutes)). Abrí Pista para confirmarlo.") }
        }
    }

    // MARK: Análisis

    func refresh() {
        refreshing?.cancel()
        refreshing = Task { await compute() }
    }
    private func compute() async {
        let store = store, profile = profile, battery = band.battery
        let result = await Task.detached(priority: .userInitiated) { () -> (Report, [Workout], [SpotReading], [Mark], [CheckIn], Competition?)? in
            let now = Date()
            guard var h = try? store.history(profile: profile, now: now, calendar: .current) else { return nil }
            h.bandBattery = battery
            return (Analyzer.run(h), (try? store.workouts())?.reversed() ?? [], (try? store.spots(from: now.addingTimeInterval(-30 * 86400), to: now.addingTimeInterval(60))) ?? [], h.marks.reversed(), h.checkIns, h.competition)
        }.value
        guard let result, !Task.isCancelled else { return }
        (report, workouts, spots, marks, checkIns, competition) = result
    }

    private func notify() {
        guard let r = report else { return }
        let day = Int(r.today.day.timeIntervalSince1970)
        // Recién cuando está la noche completa: a mitad del sueño las señales engañan.
        guard let night = r.sleep?.night, Date().timeIntervalSince(night.end) > 20 * 60, Calendar.current.component(.hour, from: Date()) >= 6 else { return }
        if r.illness.level == .alert { Notifier.once("ill-\(day)", title: r.illness.title, body: r.illness.signs.prefix(2).joined(separator: ". ") + ". Hoy conviene descansar.") }
        else if r.illness.level == .watch { Notifier.once("ill-\(day)", title: r.illness.title, body: (r.illness.signs.first ?? "") + ". Bajá la intensidad y mirá cómo seguís.") }
        else if let x = r.readiness { Notifier.once("ready-\(day)", title: "Preparación \(x.score): \(x.title.lowercased())", body: x.advice) }
        if r.performance.status == .peaking { Notifier.once("peak-\(Calendar.current.component(.weekOfYear, from: r.now))", title: "Estás en pico", body: "Es una buena ventana para competir o testear.") }
    }

    // MARK: Entrenamientos

    func startWorkout(_ k: WorkoutKind) { recorder.start(k); band.startLive(); band.sport(.start) }
    func finishWorkout(rpe: Int?) {
        band.sport(.stop); band.stopLive()
        guard var w = recorder.finish() else { message = "Duró menos de un minuto: no se guardó."; return }
        w.rpe = rpe
        w.strava = strava?.isConnected == true ? .queued : .none
        save(w); Task { await flushUploads(); await sync(force: true) }
    }
    func discardWorkout() { band.sport(.stop); band.stopLive(); recorder.discard() }
    private func recoverDraft() {
        guard var w = store.setting("draft", Workout.self) else { return }
        try? store.set("draft", Workout?.none)
        guard w.activeSeconds > 120 else { return }
        w.strava = .needsConfirmation; try? store.save(w)
        message = "Recuperé un entrenamiento que había quedado sin cerrar."
    }
    func save(_ w: Workout) { try? store.save(w); if let i = workouts.firstIndex(where: { $0.id == w.id }) { workouts[i] = w }; refresh() }
    func delete(_ w: Workout) { try? store.delete(w); workouts.removeAll { $0.id == w.id }; refresh() }
    func publish(_ w: Workout) {
        guard strava?.isConnected == true else { message = "Primero conectá Strava en Ajustes."; return }
        var w = w; w.strava = .queued; save(w); Task { await flushUploads() }
    }
    func measure(_ m: SpotReading.Metric) async {
        if let r = await band.measure(m) { try? store.save(r); refresh() } else { message = "No pude medir. Ajustá la pulsera, quedate quieta y probá de nuevo." }
    }

    func save(_ c: CheckIn) { try? store.save(c); refresh() }
    func save(_ m: Mark) { try? store.save(m); refresh() }
    func delete(_ m: Mark) { try? store.delete(m); refresh() }
    func set(_ c: Competition?) { try? store.set("competition", c); refresh() }

    // MARK: Strava

    private func client(_ c: StravaCredentials) -> StravaClient {
        StravaClient(c, base: stravaBase) { new in Keychain.save("strava", new); Task { @MainActor in self.strava = new } }
    }
    func connectStrava(id: String, secret: String) async {
        let c = StravaCredentials(clientID: id.trimmingCharacters(in: .whitespacesAndNewlines), clientSecret: secret.trimmingCharacters(in: .whitespacesAndNewlines))
        guard Int(c.clientID) != nil, !c.clientSecret.isEmpty else { message = "Revisá el Client ID (son sólo números) y el Client Secret."; return }
        do {
            let code = try await login.run(clientID: c.clientID)
            try await client(c).exchange(code: code)
            await importStrava()
        } catch let e as ASCancel where e.isCancel { return } catch { message = error.localizedDescription }
    }
    func disconnectStrava() { Keychain.save("strava", StravaCredentials?.none); strava = nil }
    func importStrava() async {
        guard let c = Keychain.load("strava", StravaCredentials.self) else { return }
        do {
            let list = try await client(c).activities(days: 120)
            let mine = try store.workouts(), now = Date()
            var n = 0
            for w in list where !mine.contains(where: { $0.overlaps(w.start, w.end) }) && w.start < now { try store.save(w); n += 1 }
            message = n == 0 ? "Strava conectado. No había actividades nuevas." : "Importé \(n) actividades de Strava."
            await compute()
        } catch { message = error.localizedDescription }
    }
    func flushUploads() async {
        guard !uploading, !isDemo, let c = Keychain.load("strava", StravaCredentials.self), c.isConnected else { return }
        let queue = ((try? store.workouts()) ?? []).filter { $0.strava == .queued }
        guard !queue.isEmpty else { return }
        uploading = true
        let bg = UIApplication.shared.beginBackgroundTask()
        defer { uploading = false; UIApplication.shared.endBackgroundTask(bg) }
        let api = client(c)
        for var w in queue {
            do {
                w.strava = .uploaded(activityID: try await api.upload(w, kcal: Heart.kcal(w, profile: profile), description: "Registrado con Pista y pulsera H59"))
                Notifier.once("up-\(w.id)", title: "Publicado en Strava", body: "\(w.displayTitle) · \(Format.hm(w.minutes))")
            } catch let e as StravaError where e.transient { break } // queda en cola
            catch { w.strava = .failed(error.localizedDescription) }
            // Releer: pudo editarse mientras subía.
            if var now = (try? store.workouts(from: w.start.addingTimeInterval(-1), to: w.start.addingTimeInterval(2)))?.first(where: { $0.id == w.id }) { now.strava = w.strava; try? store.save(now) }
        }
        await compute()
    }
}

import AuthenticationServices
typealias ASCancel = ASWebAuthenticationSessionError
extension ASWebAuthenticationSessionError { var isCancel: Bool { code == .canceledLogin } }
