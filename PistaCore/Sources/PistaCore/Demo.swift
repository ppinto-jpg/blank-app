import Foundation

/// Datos inventados pero verosímiles, para probar la app sin pulsera.
public enum Demo {
    struct RNG: RandomNumberGenerator { var s: UInt64; mutating func next() -> UInt64 { s = s &* 6364136223846793005 &+ 1442695040888963407; return s ^ (s >> 29) } }

    public enum Scenario: String, Sendable { case peak, build, ill }

    public static func history(now: Date, calendar cal: Calendar, days: Int = 110, scenario: Scenario = .peak) -> History {
        var g = RNG(s: 42)
        func r(_ a: Double, _ b: Double) -> Double { Double.random(in: a...b, using: &g) }
        var p = Profile(); p.name = "Demo"; p.sex = .female; p.birthDate = cal.date(byAdding: .year, value: -24, to: now)!; p.weightKg = 56; p.heightCm = 167; p.measuredMaxHR = 194
        var h = History(profile: p, now: now, calendar: cal)

        for ago in stride(from: days, through: 0, by: -1) {
            let day = cal.day(now, -ago), wd = cal.component(.weekday, from: day)
            let prog = Double(days - ago) / Double(days) // mejora a lo largo del ciclo
            let taper = scenario == .peak && ago <= 8
            let sick = scenario == .ill && ago <= 1
            let rest = 51 - 3 * prog + (sick ? 8 : 0) + r(-1, 1)
            let hrv = 58 + 9 * prog - (sick ? 24 : 0) + (taper ? 5 : 0) + r(-5, 5)

            // Noche previa
            var segs: [SleepSegment] = []
            let bed = (sick ? -30 : -55) + r(-22, 22)
            for c in 0..<5 {
                segs += [.init(.light, Int(r(22, 34))), .init(.deep, Int([38, 28, 16, 8, 4][c] + r(0, 8))), .init(.light, Int(r(14, 22))), .init(.rem, Int([9, 15, 22, 28, 32][c] + r(0, 6)))]
                if r(0, 1) < (sick ? 0.95 : 0.35) { segs.append(.init(.awake, Int(sick ? r(8, 20) : r(2, 8)))) }
            }
            if segs.last?.stage == .awake { segs.removeLast() }
            let n = SleepNight(day: day, start: day.addingTimeInterval(bed.rounded() * 60), segments: segs)
            if n.end <= now { h.nights.append(n) }

            // Entrenamiento: L suave, M series, X suave, J tempo, V fuerza, S largo, D descanso
            let plan: [Int: (WorkoutKind, Double, Double)] = [2: (.run, 42, 0.62), 3: (.track, 58, 0.78), 4: (.run, 38, 0.60), 5: (.run, 45, 0.76), 6: (.strength, 50, 0.45), 7: (.run, 75, 0.66)]
            var win: (Date, Date, Double)?
            if let (kind, m0, reserve) = plan[wd], !sick {
                let vol = scenario == .peak ? (taper ? 0.68 : 1.02) : 0.8 + 0.4 * prog
                let mins = m0 * vol * r(0.93, 1.07), start = day.addingTimeInterval(18.25 * 3600 + r(-900, 900)), end = start.addingTimeInterval(mins * 60)
                if end < now {
                    let vmax = 246 + 14 * prog // m/min a VO₂ máx: mejora 5–6 %
                    var w = Workout(kind: kind, source: ago % 3 == 0 ? .band : .app, start: start, end: end)
                    var dist = 0.0, t = start, k = 0
                    while t <= end {
                        let min = t.timeIntervalSince(start) / 60
                        let wave = kind == .track && min > 14 && min < mins - 8 ? (Int(min) % 5 < 3 ? 0.17 : -0.12) : 0
                        let e = Stat.clamp(reserve + wave + r(-0.02, 0.02), 0.3, 0.98) * Swift.min(1, 0.72 + min / 12)
                        let a = Double(k) / 45
                        var tp = TrackPoint(date: t, hr: Int(rest + e * (194 - rest)))
                        if kind.isRunning {
                            dist += vmax * e / 6; tp.meters = dist
                            tp.lat = -34.5705 + 0.0062 * sin(a); tp.lon = -58.4118 + 0.0085 * cos(a) * (1 + 0.2 * sin(3 * a)); tp.alt = 12
                        }
                        w.points.append(tp); t = t.addingTimeInterval(10); k += 1
                    }
                    w.meters = dist; w.rpe = [.track: 8, .strength: 6][kind] ?? (reserve > 0.7 ? 7 : 4)
                    w.refreshHeartStats(); w.strava = .uploaded(activityID: nil)
                    h.workouts.append(w); win = (start, end, reserve)
                }
            }

            // Series de la pulsera
            let next = cal.day(day, 1); var t = day
            let evening = SleepNight(day: next, start: next.addingTimeInterval(-55 * 60), segments: [.init(.light, 480)])
            while t < next, t <= now {
                let hour = t.timeIntervalSince(day) / 3600
                let asleep = (t >= n.start && t < n.end) || t >= evening.start
                var hr: Double
                if let w = win, t >= w.0, t <= w.1 { hr = rest + w.2 * (194 - rest) }
                else if asleep { hr = rest + 4 + 4 * abs(sin(hour * 1.1)) + r(-1.5, 1.5) - (hour > 3 && hour < 5 ? 3 : 0) }
                else { hr = rest + 20 + 7 * sin(hour * 0.9) + r(-4, 6); if let w = win, t > w.1, t.timeIntervalSince(w.1) < 2400 { hr += 22 * (1 - t.timeIntervalSince(w.1) / 2400) } }
                h.hr.append(Sample(t, hr.rounded()))
                if Int(t.timeIntervalSince(day)) % 1800 == 0 {
                    let s = asleep ? 17 + (sick ? 16 : 0) + r(-4, 5) : 36 + 15 * sin((hour - 9) / 2.4) + r(-7, 8)
                    h.stress.append(Sample(t, max(5, s.rounded())))
                    if asleep || Int(hour) % 3 == 0 { h.hrv.append(Sample(t, (asleep ? hrv + r(-6, 6) : hrv * 0.72 + r(-4, 4)).rounded())) }
                }
                if Int(t.timeIntervalSince(day)) % 3600 == 0 {
                    let o = (sick && asleep ? 94.5 : 97) + r(-0.6, 1.4)
                    h.spo2.append(Sample(t, o.rounded())); h.spo2min.append(Sample(t, (o - r(0.6, 2)).rounded()))
                }
                if Int(t.timeIntervalSince(day)) % 900 == 0, !asleep {
                    let run = win.map { t >= $0.0 && t < $0.1 && $0.2 > 0.5 } ?? false
                    let s = run ? 2450.0 : max(0, r(-120, 320))
                    h.steps.append(StepSlot(date: t, steps: Int(s), kcal: Int(s * 0.04), meters: Int(s * (run ? 1.05 : 0.72))))
                }
                t = t.addingTimeInterval(300)
            }
            var c = CheckIn(day: day); c.energy = sick ? 2 : taper ? 5 : 3; c.soreness = taper ? 1 : 3; c.mood = taper ? 5 : 4
            h.checkIns.append(c)
        }
        func mark(_ ago: Int, _ e: String, _ v: Double) { h.marks.append(Mark(date: cal.day(now, -ago).addingTimeInterval(64800), event: e, value: v)) }
        mark(100, "1500 m", 288.4); mark(72, "1500 m", 285.9); mark(100, "800 m", 137.8)
        if scenario == .peak { mark(9, "1500 m", 281.2); h.competition = Competition(name: "Nacional", date: cal.day(now, 6)) }
        else { h.competition = Competition(name: "Nacional", date: cal.day(now, 24)) }
        h.bandBattery = 64
        return h
    }
}
