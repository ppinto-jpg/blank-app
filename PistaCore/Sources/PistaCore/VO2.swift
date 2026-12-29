import Foundation

public struct VO2Estimate: Equatable, Sendable {
    public struct Part: Equatable, Sendable, Identifiable {
        public var id: String { method }
        public let method: String
        public let detail: String
        public let value: Double
        public let weight: Double
    }
    public let value: Double
    public let low: Double
    public let high: Double
    public let category: String
    public let parts: [Part]
    /// Estimación desde carreras o ritmo; si es falso sólo hay fórmulas generales.
    public let isPersonal: Bool
}

public enum VO2 {
    // MARK: Daniels–Gilbert

    static func cost(_ v: Double) -> Double { -4.6 + 0.182258 * v + 0.000104 * v * v } // v en m/min
    static func fraction(_ t: Double) -> Double { 0.8 + 0.1894393 * exp(-0.012778 * t) + 0.2989558 * exp(-0.1932605 * t) }
    public static func vdot(meters: Double, seconds: Double) -> Double { let t = seconds / 60; return cost(meters / t) / fraction(t) }

    public static func predict(vdot target: Double, meters: Double) -> Double {
        var lo = meters / 12, hi = meters / 1.0 // entre 12 y 1 m/s
        for _ in 0..<60 { let m = (lo + hi) / 2; if vdot(meters: meters, seconds: m) > target { lo = m } else { hi = m } }
        return (lo + hi) / 2
    }
    /// Segundos por km para correr a una fracción del VDOT.
    static func pace(_ vdot: Double, _ f: Double) -> Double {
        let c = -4.6 - vdot * f, v = (-0.182258 + sqrt(0.182258 * 0.182258 - 4 * 0.000104 * c)) / (2 * 0.000104)
        return 60_000 / v
    }
    public struct Pace: Identifiable, Equatable, Sendable { public var id: String { name }; public let name: String; public let use: String; public let fast: Double; public let slow: Double }
    public static func trainingPaces(_ v: Double) -> [Pace] {
        [Pace(name: "Suave", use: "Rodajes y regenerativo", fast: pace(v, 0.74), slow: pace(v, 0.62)),
         Pace(name: "Umbral", use: "Continuo 20–40 min o cruceros", fast: pace(v, 0.89), slow: pace(v, 0.86)),
         Pace(name: "Intervalos", use: "Series de 3–5 min", fast: pace(v, 1.0), slow: pace(v, 0.96)),
         Pace(name: "Repeticiones", use: "200–400 m con pausa completa", fast: pace(v, 1.10), slow: pace(v, 1.05))]
    }

    // MARK: Métodos

    /// Costo de correr en llano (ACSM) sobre %reserva cardíaca ≈ %reserva de VO₂.
    static func fromRun(_ w: Workout, rest: Double, max: Double) -> Double? {
        guard w.kind == .run, w.activeSeconds >= 12 * 60, w.meters >= 1500 else { return nil }
        // Sacar los primeros 4 minutos: el pulso todavía está subiendo.
        let body = w.points.filter { $0.date.timeIntervalSince(w.start) >= 240 && $0.hr != nil && $0.meters != nil }
        var v = w.meters / w.minutes, hr = w.avgHR
        if body.count > 20, let a = body.first, let b = body.last, b.date.timeIntervalSince(a.date) > 480 {
            v = (b.meters! - a.meters!) / (b.date.timeIntervalSince(a.date) / 60)
            hr = Stat.mean(body.map { Double($0.hr!) })
        }
        guard let hr, (110...400).contains(v) else { return nil }
        let r = Heart.reserve(hr, rest: rest, max: max)
        guard (0.55...0.97).contains(r) else { return nil }
        let est = 0.2 * v / r + 3.5
        return (20...90).contains(est) ? est : nil
    }

    /// Metros por latido por encima del reposo: sube cuando corrés más rápido al mismo pulso.
    static func efficiency(_ w: Workout, rest: Double) -> Double? {
        guard w.kind == .run, w.activeSeconds >= 12 * 60, w.meters >= 1500, let hr = w.avgHR, hr > rest + 30 else { return nil }
        return w.meters / w.minutes / (hr - rest)
    }

    static func estimate(profile p: Profile, rest: Double?, workouts: [Workout], marks: [Mark], weeklyActiveMinutes: Double, at now: Date) -> VO2Estimate? {
        var parts: [VO2Estimate.Part] = []
        let mx = Swift.max(p.maxHR(at: now), 1)

        let recent = marks.filter { now >= $0.date && now.timeIntervalSince($0.date) < 120 * 86400 && (Mark.distances[$0.event] ?? 0) >= 1500 && !$0.event.contains("vallas") }
        if let best = recent.max(by: { vdot(meters: Mark.distances[$0.event]!, seconds: $0.value) < vdot(meters: Mark.distances[$1.event]!, seconds: $1.value) }) {
            let v = vdot(meters: Mark.distances[best.event]!, seconds: best.value)
            if (20...90).contains(v) { parts.append(.init(method: "Marca en carrera", detail: "\(best.event), tablas de Daniels", value: v, weight: 4)) }
        }
        if let rest {
            let runs = workouts.filter { now >= $0.start && now.timeIntervalSince($0.start) < 42 * 86400 }.compactMap { fromRun($0, rest: rest, max: mx) }
            if let m = Stat.median(runs) {
                parts.append(.init(method: "Ritmo vs. pulso", detail: "\(runs.count) rodaje\(runs.count == 1 ? "" : "s") en 6 semanas", value: m, weight: runs.count >= 3 ? 3 : 1.5))
            }
            // Uth et al. 2004
            parts.append(.init(method: "FC máx / reposo", detail: "Fórmula de Uth", value: Stat.clamp(15.3 * mx / rest, 20, 80), weight: 1))
        }
        // Jackson et al. 1990: actividad (0–7), edad, IMC y sexo.
        let activity = Stat.clamp(weeklyActiveMinutes / 180 * 5 + 1, 0, 7)
        let j = 56.363 + 1.921 * activity - 0.381 * p.age(at: now) - 0.754 * p.bmi + (p.sex == .male ? 10.987 : 0)
        parts.append(.init(method: "Perfil y actividad", detail: "Edad, sexo, peso, altura (Jackson)", value: Stat.clamp(j, 15, 80), weight: 1))

        let tw = parts.reduce(0) { $0 + $1.weight }, v = parts.reduce(0) { $0 + $1.value * $1.weight } / tw
        let spread = sqrt(parts.reduce(0) { $0 + $1.weight * pow($1.value - v, 2) } / tw)
        let margin = Swift.max(spread, tw >= 5 ? 2 : 4)
        return VO2Estimate(value: v, low: v - margin, high: v + margin, category: category(v, p, now), parts: parts, isPersonal: tw >= 3)
    }

    /// Tablas del Cooper Institute.
    static func category(_ v: Double, _ p: Profile, _ now: Date) -> String {
        let row = Int(Stat.clamp((p.age(at: now) - 20) / 10, 0, 4))
        let f = [[36.1, 39.5, 43.9, 49.6], [34.4, 37.8, 42.4, 47.4], [33.0, 36.3, 39.7, 45.3], [30.1, 33.0, 36.7, 41.1], [27.5, 30.0, 33.0, 37.8]]
        let m = [[41.7, 45.4, 51.1, 55.4], [40.5, 44.0, 48.3, 54.0], [38.5, 42.4, 46.4, 52.5], [35.6, 39.2, 43.4, 48.9], [32.3, 35.5, 39.5, 45.7]]
        let n = (p.sex == .female ? f : m)[row].filter { v >= $0 }.count
        return ["Bajo", "Aceptable", "Bueno", "Excelente", "Superior"][n]
    }
}
