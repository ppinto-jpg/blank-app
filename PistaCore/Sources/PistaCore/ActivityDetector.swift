import Foundation

/// Reconstruye entrenamientos desde el historial de la pulsera (pulso cada 5 min, pasos cada 15).
/// El registro nativo de deportes del H59 no está documentado; esto funciona sin él.
public enum ActivityDetector {
    /// - bandEnded: momento en que la pulsera avisó que terminó un ejercicio, si avisó.
    public static func detect(hr: [Sample], steps: [StepSlot], existing: [Workout], ignored: [(Date, Date)] = [], profile: Profile, rest: Double, bandEnded: [Date] = [], now: Date) -> [Workout] {
        let mx = profile.maxHR(at: now)
        func reserve(_ s: Sample) -> Double { Heart.reserve(s.value, rest: rest, max: mx) }
        func slot(_ d: Date) -> StepSlot? { steps.last { $0.date <= d && d < $0.date.addingTimeInterval(900) } }
        func active(_ s: Sample, relaxed: Bool) -> Bool {
            let r = reserve(s)
            return r >= (relaxed ? 0.35 : 0.5) || (r >= 0.33 && (slot(s.date)?.steps ?? 0) >= 1200)
        }
        func groups(_ hr: [Sample], relaxed: Bool) -> [[Sample]] {
            var out: [[Sample]] = [], cur: [Sample] = []
            for s in hr where active(s, relaxed: relaxed) {
                if let l = cur.last, s.date.timeIntervalSince(l.date) > 660 { out.append(cur); cur = [] } // tolera un hueco
                cur.append(s)
            }
            return cur.isEmpty ? out : out + [cur]
        }

        var found: [Workout] = []
        func add(_ g: [Sample], source: WorkoutSource) {
            let start = g[0].date.addingTimeInterval(-150), end = g.last!.date.addingTimeInterval(150)
            guard !(existing + found).contains(where: { $0.overlaps(start, end) }), !ignored.contains(where: { $0.0 < end && $0.1 > start }) else { return }
            /// Suma lineal de los bloques de 15 minutos que caen antes de `d`.
            func until(_ d: Date, _ k: (StepSlot) -> Int) -> Double {
                steps.reduce(0) { a, s in
                    let x = max(s.date, start), y = min(s.date.addingTimeInterval(900), d)
                    return y > x ? a + Double(k(s)) * y.timeIntervalSince(x) / 900 : a
                }
            }
            let mins = end.timeIntervalSince(start) / 60, cadence = until(end) { $0.steps } / mins, avg = Stat.mean(g.map(reserve))!
            let kind: WorkoutKind = cadence >= 105 && avg >= 0.45 ? .run : cadence >= 60 ? .walk : .other
            var w = Workout(kind: kind, source: source, start: start, end: end, meters: kind == .other ? 0 : until(end) { $0.meters })
            w.points = hr.filter { $0.date >= start && $0.date <= end }.map { TrackPoint(date: $0.date, hr: Int($0.value), meters: kind == .other ? nil : until($0.date) { $0.meters }) }
            w.refreshHeartStats()
            w.strava = source == .band ? .queued : .needsConfirmation
            found.append(w)
        }

        // 1. Avisos de la pulsera: buscamos el tramo activo que termina ahí.
        for e in bandEnded {
            let near = hr.filter { $0.date <= e && e.timeIntervalSince($0.date) < 4 * 3600 }
            if let g = groups(near, relaxed: true).last, e.timeIntervalSince(g.last!.date) < 1200, g.count >= 2 { add(g, source: .band) }
        }
        // 2. Sin aviso: exigimos más y que haya terminado hace rato.
        for g in groups(hr, relaxed: false) where g.last!.date.timeIntervalSince(g[0].date) >= 900 && now.timeIntervalSince(g.last!.date) >= 900 { add(g, source: .detected) }
        return found
    }
}
