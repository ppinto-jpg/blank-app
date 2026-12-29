import Foundation

public struct HRZone: Identifiable, Equatable, Sendable {
    public let id: Int
    public let name: String
    public let purpose: String
    public let low: Int
    public let high: Int
}

public enum Heart {
    static let bounds = [0.5, 0.6, 0.7, 0.8, 0.9, 1.0]
    static let names = ["Regenerativo", "Base aeróbica", "Tempo", "Umbral", "Máximo"]
    static let purposes = ["Recuperar, entrar en calor", "Rodajes: construye el motor", "Ritmo sostenido", "Subir el umbral de lactato", "Series, VO₂ máx"]

    /// Fracción de la reserva cardíaca (Karvonen).
    public static func reserve(_ hr: Double, rest: Double, max: Double) -> Double { Stat.clamp((hr - rest) / Swift.max(max - rest, 1), 0, 1) }

    public static func zones(rest: Double, max: Double) -> [HRZone] {
        (0..<5).map { i in
            HRZone(id: i + 1, name: names[i], purpose: purposes[i],
                   low: Int((rest + bounds[i] * (max - rest)).rounded()), high: Int((rest + bounds[i + 1] * (max - rest)).rounded()) - (i < 4 ? 1 : 0))
        }
    }
    /// 0 = por debajo de zona 1.
    public static func zone(_ hr: Double, rest: Double, max: Double) -> Int {
        let r = (hr - rest) / Swift.max(max - rest, 1)
        return bounds[0..<5].filter { r >= $0 }.count
    }
    /// Minutos en cada zona (índice 0 = debajo de Z1).
    public static func timeInZones(_ points: [TrackPoint], rest: Double, max: Double) -> [Double] {
        var out = [Double](repeating: 0, count: 6)
        for (a, b) in zip(points, points.dropFirst()) {
            guard let hr = a.hr else { continue }
            let dt = b.date.timeIntervalSince(a.date)
            if dt > 0, dt <= 330 { out[zone(Double(hr), rest: rest, max: max)] += dt / 60 }
        }
        return out
    }
    /// TRIMP de Banister por minuto, con los coeficientes por sexo.
    public static func trimpPerMinute(_ r: Double, sex: Sex) -> Double {
        sex == .female ? r * 0.86 * exp(1.67 * r) : r * 0.64 * exp(1.92 * r)
    }
    /// kcal por minuto (Keytel 2005, sin VO₂ medido).
    public static func kcalPerMinute(_ hr: Double, profile p: Profile, at date: Date) -> Double {
        let a = p.age(at: date)
        let kj = p.sex == .female ? -20.4022 + 0.4472 * hr - 0.1263 * p.weightKg + 0.074 * a
                                  : -55.0969 + 0.6309 * hr + 0.1988 * p.weightKg + 0.2017 * a
        return Swift.max(0, kj / 4.184)
    }
    public static func kcal(_ w: Workout, profile: Profile) -> Double? {
        w.avgHR.map { kcalPerMinute($0, profile: profile, at: w.start) * w.minutes }
    }

    public static func load(_ w: Workout, profile: Profile, rest: Double) -> Double {
        let mx = Swift.max(profile.maxHR(at: w.start), w.maxHR ?? 0)
        var trimp = 0.0, covered = 0.0
        for (a, b) in zip(w.points, w.points.dropFirst()) {
            guard let hr = a.hr else { continue }
            let dt = b.date.timeIntervalSince(a.date) / 60
            guard dt > 0, dt <= 5.5 else { continue }
            trimp += trimpPerMinute(reserve(Double(hr), rest: rest, max: mx), sex: profile.sex) * dt
            covered += dt
        }
        // Sin curva suficiente, usar el promedio.
        if covered < w.minutes * 0.6, let avg = w.avgHR {
            trimp = trimpPerMinute(reserve(avg, rest: rest, max: mx), sex: profile.sex) * w.minutes
        }
        guard let rpe = w.rpe else { return trimp }
        let session = Double(rpe) * w.minutes / 3.5 // carga por esfuerzo percibido (Foster) llevada a escala TRIMP
        if trimp == 0 { return session }
        return w.kind.heartRateUnderestimates ? Swift.max(trimp, session) : trimp
    }
}

/// Fitness, fatiga y forma (modelo de Banister con medias exponenciales).
public struct LoadDay: Equatable, Sendable, Identifiable {
    public var id: Date { day }
    public let day: Date
    public let load: Double
    public let fitness: Double   // 42 días
    public let fatigue: Double   // 7 días
    /// Con qué forma arrancaste el día.
    public let form: Double
    public var formPercent: Double { fitness > 1 ? form / fitness * 100 : 0 }
    public var ratio: Double? { fitness > 5 ? fatigue / fitness : nil }
}

public enum TrainingLoad {
    static let kFit = 1 - exp(-1.0 / 42), kFat = 1 - exp(-1.0 / 7)

    public static func series(_ loads: [(day: Date, load: Double)]) -> [LoadDay] {
        // Arrancar del promedio inicial evita el falso "en alza" de las primeras semanas.
        let seed = Stat.mean(loads.prefix(21).map(\.load)) ?? 0
        var fit = seed, fat = seed
        return loads.map { d in
            let form = fit - fat
            fit += (d.load - fit) * kFit
            fat += (d.load - fat) * kFat
            return LoadDay(day: d.day, load: d.load, fitness: fit, fatigue: fat, form: form)
        }
    }
    /// Monotonía de Foster: media / desvío de 7 días. Arriba de 2 todos los días son iguales.
    public static func monotony(_ last7: [Double]) -> Double? {
        guard last7.count == 7, let m = Stat.mean(last7), let s = Stat.sd(last7), m > 5 else { return nil }
        return Swift.min(m / Swift.max(s, 0.01), 10)
    }

    public struct TaperPlan: Equatable, Sendable {
        public let startsInDays: Int
        public let taperDays: Int
        /// Carga del último día como fracción de la habitual.
        public let finalLoad: Double
        public let raceForm: Double
        public let fitnessKept: Double
        public let projection: [LoadDay]
    }

    /// Prueba combinaciones de puesta a punto y elige la que llega en forma perdiendo menos fitness.
    public static func taper(from last: LoadDay, typical: Double, race: Date, target: ClosedRange<Double>, calendar: Calendar) -> TaperPlan? {
        let n = calendar.days(from: last.day, to: race)
        guard (2...84).contains(n), typical > 5, last.fitness > 5 else { return nil }
        var best: (cost: Double, plan: TaperPlan)?
        for length in stride(from: Swift.min(4, n), through: Swift.min(21, n), by: 1) {
            for final in [0.6, 0.5, 0.4, 0.3, 0.2] {
                var fit = last.fitness, fat = last.fatigue, days: [LoadDay] = []
                for i in 1...n {
                    let into = i - (n - length)
                    let f = into <= 0 ? 1 : 1 - (1 - final) * Double(into) / Double(length)
                    let load = i == n ? 0 : typical * f, form = fit - fat
                    fit += (load - fit) * kFit; fat += (load - fat) * kFat
                    days.append(LoadDay(day: calendar.day(last.day, i), load: load, fitness: fit, fatigue: fat, form: form))
                }
                let r = days.last!, kept = r.fitness / last.fitness
                let mid = (target.lowerBound + target.upperBound) / 2
                let cost = abs(r.formPercent - mid) / 5 + (1 - kept) * 20
                if best == nil || cost < best!.cost {
                    best = (cost, TaperPlan(startsInDays: n - length, taperDays: length, finalLoad: final, raceForm: r.formPercent, fitnessKept: kept, projection: days))
                }
            }
        }
        return best?.plan
    }
}
