import Foundation

public struct SleepReport: Equatable, Sendable {
    public struct Factor: Equatable, Sendable, Identifiable {
        public var id: String { name }
        public let name: String
        public let value: String
        public let points: Double
        public let maxPoints: Double
        public var fraction: Double { points / maxPoints }
    }
    public let night: SleepNight
    public let score: Int
    public let factors: [Factor]
    public let needMinutes: Double
    /// Deuda acumulada en 14 noches.
    public let debtMinutes: Double
    public let efficiency: Double
    public let awakenings: Int
    public let longestAwake: Int
    public let minutesToDeep: Int?
    public let minutesToREM: Int?
    public let cycles: Int
    /// Fracción del sueño profundo que cayó en la primera mitad de la noche.
    public let deepFirstHalf: Double?
    /// Desvío (min) del punto medio del sueño en 14 noches.
    public let irregularity: Double?
    public let hr: [Sample]
    public let avgHR: Double?
    public let minHR: Sample?
    /// Cuánto baja el pulso dormida respecto del día. Lo habitual es 10–20 %.
    public let dip: Double?
    public let hrv: [Sample]
    public let avgHRV: Double?
    public let minSpo2: Double?
    public let avgStress: Double?
}

enum SleepAnalysis {
    static func need(profile: Profile, previousLoad: Double, typicalLoad: Double) -> Double {
        let extra = typicalLoad > 5 ? Stat.clamp((previousLoad / typicalLoad - 1) * 30, 0, 45) : 0
        return profile.sleepNeedHours * 60 + extra
    }

    static func report(_ n: SleepNight, h: History, previous: [SleepNight], need: Double, nightHRV: Double?, hrvZ: Double?) -> SleepReport {
        func inside(_ s: [Sample]) -> [Sample] { h.slice(s, n.start, n.end) }
        let hr = inside(h.hr), hrv = inside(h.hrv), spo2 = inside(h.spo2min.isEmpty ? h.spo2 : h.spo2min), stress = inside(h.stress)
        let line = n.timeline
        let asleep = Double(n.asleepMinutes), bed = Double(max(n.inBedMinutes, 1)), eff = asleep / bed
        let wakes = line.filter { $0.stage == .awake && $0.start > n.start && $0.end < n.end }
        let deepPct = Double(n.minutes(.deep)) / max(asleep, 1), remPct = Double(n.minutes(.rem)) / max(asleep, 1)
        func first(_ s: SleepStage) -> Int? { line.first { $0.stage == s }.map { Int($0.start.timeIntervalSince(n.start) / 60) } }

        // Un ciclo termina en cada bloque REM; bloques a menos de 40 min son el mismo.
        var cycles = 0, lastREM: Date?
        for s in line where s.stage == .rem {
            if lastREM == nil || s.start.timeIntervalSince(lastREM!) > 2400 { cycles += 1 }
            lastREM = s.end
        }
        let half = n.start.addingTimeInterval(bed * 30)
        let deepEarly = line.filter { $0.stage == .deep }.reduce(0.0) { $0 + max(0, min($1.end, half).timeIntervalSince($1.start)) / 60 }

        let window = previous.suffix(13) + [n]
        let mids = window.map { x in x.start.addingTimeInterval(Double(x.inBedMinutes) * 30).timeIntervalSince(x.day) / 60 }
        let irregular = mids.count >= 5 ? Stat.sd(mids) : nil
        // Deuda con olvido: la noche pasada pesa más que la de hace dos semanas.
        var debt = 0.0
        for x in window { debt = max(0, debt * 0.8 + (x.day == n.day ? need : h.profile.sleepNeedHours * 60) - Double(x.asleepMinutes)) }

        let awakeDay = h.slice(h.hr, n.start.addingTimeInterval(-10 * 3600), n.start).map(\.value)
        let avg = Stat.mean(hr.map(\.value))
        let dip = avg.flatMap { a in Stat.mean(awakeDay).map { (1 - a / $0) * 100 } }

        var f: [SleepReport.Factor] = []
        f.append(.init(name: "Duración", value: Format.hm(asleep), points: 35 * Stat.clamp((asleep / need - 0.5) / 0.5, 0, 1), maxPoints: 35))
        f.append(.init(name: "Profundo", value: "\(Int(deepPct * 100)) %", points: 15 * Stat.clamp(deepPct / 0.16, 0, 1), maxPoints: 15))
        f.append(.init(name: "REM", value: "\(Int(remPct * 100)) %", points: 15 * Stat.clamp(remPct / 0.20, 0, 1), maxPoints: 15))
        f.append(.init(name: "Continuidad", value: "\(wakes.count) despertares", points: 15 * Stat.clamp((eff - 0.7) / 0.23, 0, 1) * (wakes.count > 5 ? 0.8 : 1), maxPoints: 15))
        if let irregular { f.append(.init(name: "Regularidad", value: "±\(Int(irregular)) min", points: 10 * Stat.clamp((100 - irregular) / 75, 0, 1), maxPoints: 10)) }
        if let hrvZ, let nightHRV { f.append(.init(name: "Recuperación", value: "HRV \(Int(nightHRV)) ms", points: 10 * Stat.clamp(0.7 + hrvZ * 0.3, 0, 1), maxPoints: 10)) }
        let score = f.reduce(0) { $0 + $1.points } / f.reduce(0) { $0 + $1.maxPoints } * 100

        return SleepReport(night: n, score: Int(score.rounded()), factors: f, needMinutes: need, debtMinutes: debt, efficiency: eff,
                           awakenings: wakes.count, longestAwake: wakes.map { Int($0.end.timeIntervalSince($0.start) / 60) }.max() ?? 0,
                           minutesToDeep: first(.deep), minutesToREM: first(.rem), cycles: cycles,
                           deepFirstHalf: n.minutes(.deep) > 0 ? deepEarly / Double(n.minutes(.deep)) : nil,
                           irregularity: irregular, hr: hr, avgHR: avg, minHR: hr.min { $0.value < $1.value }, dip: dip, hrv: hrv, avgHRV: nightHRV,
                           minSpo2: spo2.map(\.value).min(), avgStress: Stat.mean(stress.map(\.value)))
    }
}


public enum Format {
    public static func hm(_ minutes: Double) -> String { let m = Int(minutes.rounded()); return m < 60 ? "\(m) min" : "\(m / 60) h \(String(format: "%02d", m % 60))" }
    public static func clock(_ s: Double) -> String {
        let t = Int(s.rounded())
        return t >= 3600 ? String(format: "%d:%02d:%02d", t / 3600, t / 60 % 60, t % 60) : String(format: "%d:%02d", t / 60, t % 60)
    }
    public static func num(_ v: Double, _ d: Int = 0) -> String { String(format: "%.\(d)f", v).replacingOccurrences(of: ".", with: ",") }
    public static func signed(_ v: Double, _ d: Int = 0) -> String { (v >= 0 ? "+" : "−") + num(abs(v), d) }
    /// "12,34", "2:05,3" o "1:20:03" → segundos (o metros).
    public static func parseMark(_ s: String) -> Double? {
        let p = s.trimmingCharacters(in: .whitespaces).replacingOccurrences(of: ",", with: ".").split(separator: ":", omittingEmptySubsequences: false).map { Double($0) }
        guard !p.isEmpty, p.count <= 3, !p.contains(where: { $0 == nil || $0! < 0 }) else { return nil }
        let v = p.reduce(0.0) { $0 * 60 + $1! }
        return v > 0 ? v : nil
    }
}

public enum StressBand: Int, CaseIterable, Sendable {
    case rest, normal, medium, high
    public init(_ v: Double) { self = v < 30 ? .rest : v < 60 ? .normal : v < 80 ? .medium : .high }
    public var label: String { ["Relajada", "Normal", "Medio", "Alto"][rawValue] }
}

/// Batería corporal: se carga durmiendo y en calma, se gasta con esfuerzo, estrés y horas despierta.
enum BodyBattery {
    static func series(_ h: History, from: Date, to: Date, hrvZ: (Date) -> Double?, rest: Double, maxHR: Double) -> [Sample] {
        var level = 60.0, t = from, out: [Sample] = []
        var iHR = h.hr.startIndex, iStress = h.stress.startIndex
        while t <= to {
            while iHR < h.hr.count, h.hr[iHR].date <= t { iHR += 1 }
            while iStress < h.stress.count, h.stress[iStress].date <= t { iStress += 1 }
            let hr = iHR > 0 && t.timeIntervalSince(h.hr[iHR - 1].date) < 900 ? h.hr[iHR - 1].value : nil
            let stress = iStress > 0 && t.timeIntervalSince(h.stress[iStress - 1].date) < 3600 ? h.stress[iStress - 1].value : nil
            let night = h.nights.last { $0.start <= t && t < $0.end }
            var d: Double
            if let night, let stage = night.stage(at: t), stage != .awake {
                let rate: Double = stage == .deep ? 1.35 : stage == .rem ? 0.95 : 0.75
                let quality = Stat.clamp(1 + 0.15 * (hrvZ(night.day) ?? 0) - 0.008 * max(0, (stress ?? 25) - 25), 0.5, 1.25)
                d = rate * quality * (1 - pow(level / 100, 5)) // cuesta más llegar a 100
            } else {
                d = -0.2
                if let stress { d -= max(0, stress - 30) / 100 * 0.45; if stress < 25 { d += 0.15 } }
                if let hr { let r = Heart.reserve(hr, rest: rest, max: maxHR); if r > 0.3 { d -= r * r * 2.6 } }
            }
            level = Stat.clamp(level + d, 5, 100)
            out.append(Sample(t, level))
            t = t.addingTimeInterval(300)
        }
        return out
    }
}
