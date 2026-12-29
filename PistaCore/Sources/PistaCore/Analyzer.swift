import Foundation

public struct History: Sendable {
    public var profile: Profile
    public var now: Date
    public var calendar: Calendar
    public var hr: [Sample] = [], stress: [Sample] = [], hrv: [Sample] = [], spo2: [Sample] = [], spo2min: [Sample] = []
    public var steps: [StepSlot] = []
    public var nights: [SleepNight] = []
    public var workouts: [Workout] = []
    public var checkIns: [CheckIn] = []
    public var marks: [Mark] = []
    public var competition: Competition?
    public var bandBattery: Int?
    public init(profile: Profile, now: Date, calendar: Calendar) { self.profile = profile; self.now = now; self.calendar = calendar }

    /// Tramo [a, b) de una serie ordenada, por búsqueda binaria.
    func slice(_ s: [Sample], _ a: Date, _ b: Date) -> [Sample] {
        func lower(_ d: Date) -> Int {
            var lo = 0, hi = s.count
            while lo < hi { let m = (lo + hi) / 2; if s[m].date < d { lo = m + 1 } else { hi = m } }
            return lo
        }
        let i = lower(a), j = lower(b)
        return i < j ? Array(s[i..<j]) : []
    }
}

/// Resumen de un día. Los valores nocturnos son de la noche que terminó ese día.
public struct DayMetrics: Equatable, Sendable, Identifiable {
    public var id: Date { day }
    public let day: Date
    public var restingHR: Double?
    public var nightHR: Double?
    public var hrv: Double?
    public var nightStress: Double?
    public var stress: Double?
    public var spo2: Double?
    public var spo2Low: Double?
    public var steps = 0
    public var meters = 0
    public var activeKcal = 0.0
    public var activeMinutes = 0.0
    public var asleepMinutes: Double?
    public var awakeMinutes: Double?
    public var load = 0.0
    public var hasData = false
}

/// Comparación con tu propio promedio de las 4 semanas previas.
public struct Deviation: Equatable, Sendable {
    public let value: Double
    public let baseline: Double
    public let z: Double
}

public struct Component: Equatable, Sendable, Identifiable {
    public var id: String { name }
    public let name: String
    public let detail: String
    /// Puntaje 0–100 del componente.
    public let score: Double
    public let weight: Double
}

public struct Readiness: Equatable, Sendable {
    public let score: Int
    public let title: String
    public let advice: String
    public let components: [Component]
}

public enum PerformanceStatus: String, Sendable {
    case calibrating, sick, overreached, peaking, fresh, building, maintaining, detraining
    public var label: String {
        switch self {
        case .calibrating: return "Calibrando"
        case .sick: return "Cuidate"
        case .overreached: return "Sobrecargada"
        case .peaking: return "En pico"
        case .fresh: return "Fresca"
        case .building: return "Construyendo"
        case .maintaining: return "Estable"
        case .detraining: return "Perdiendo forma"
        }
    }
    public var explanation: String {
        switch self {
        case .calibrating: return "Hacen falta unas 3 semanas de datos para conocer tu baseline. Hasta entonces, tomalo como orientativo."
        case .sick: return "Tu cuerpo muestra señales de estar peleando contra algo. Hoy el rendimiento no es prioridad."
        case .overreached: return "La fatiga está muy por encima de tu fitness. Si no descargás, el rendimiento cae."
        case .peaking: return "Conservás casi todo tu fitness y ya soltaste la fatiga. Es la ventana para competir o testear."
        case .fresh: return "Estás descansada, pero el fitness o las señales de recuperación todavía no acompañan un pico."
        case .building: return "Tu fitness viene subiendo. Es normal sentirse cargada: el pico llega al descargar."
        case .maintaining: return "Estás en tu nivel habitual. Para subir hace falta más estímulo; para un pico, una descarga."
        case .detraining: return "Hay mucha frescura pero el fitness cae. Conviene retomar carga de a poco."
        }
    }
}

public struct Performance: Equatable, Sendable {
    /// 50 = tu baseline de los últimos 90 días.
    public let score: Int
    public let status: PerformanceStatus
    public let components: [Component]
}

public struct Illness: Equatable, Sendable {
    public enum Level: Int, Comparable, Sendable { case unknown, none, watch, alert
        public static func < (a: Level, b: Level) -> Bool { a.rawValue < b.rawValue } }
    public let level: Level
    public let score: Double
    public let signs: [String]
    public let context: [String]
    public var title: String {
        switch level {
        case .unknown: return "Todavía sin baseline"
        case .none: return "Sin señales raras"
        case .watch: return "Algo cambió: prestá atención"
        case .alert: return "Podrías estar por enfermarte"
        }
    }
}

public struct CycleInfo: Equatable, Sendable {
    public let day: Int
    public let typicalLength: Int?
    public let phase: String?
    public let isLateLuteal: Bool
}

public struct Report: Sendable {
    public var now: Date
    public var days: [DayMetrics]
    public var today: DayMetrics
    public var restingHR: Double?
    public var maxHR: Double
    public var zones: [HRZone]
    public var load: [LoadDay]
    public var monotony: Double?
    public var sleep: SleepReport?
    public var sleepScores: [Sample]
    public var battery: [Sample]
    public var stressToday: [Sample]
    public var readiness: Readiness?
    public var performance: Performance
    public var performanceTrend: [Sample]
    public var vo2: VO2Estimate?
    public var vo2Trend: [Sample]
    public var racePredictions: [(event: String, seconds: Double)]
    public var paces: [VO2.Pace]
    public var illness: Illness
    public var cycle: CycleInfo?
    public var taper: TrainingLoad.TaperPlan?
    public var hrvDeviation: Deviation?
    public var rhrDeviation: Deviation?
    public var weekZones: [Double]
    public var insights: [Insight]
}

public enum Analyzer {
    public static func run(_ h: History) -> Report { Run(h).report() }
}

private struct Run {
    let h: History
    let cal: Calendar
    var days: [DayMetrics] = []
    var load: [LoadDay] = []
    let maxHR: Double
    var rest: Double?
    var nightByDay: [Date: SleepNight] = [:]
    var checkByDay: [Date: CheckIn] = [:]
    var restOr: Double { rest ?? 60 }

    init(_ h: History) {
        self.h = h; cal = h.calendar
        // Un máximo real registrado en un entrenamiento manda sobre la fórmula (salvo que lo haya fijado a mano).
        let formula = h.profile.maxHR(at: h.now)
        let seen = h.workouts.compactMap(\.maxHR).filter { $0 <= 215 }.max() ?? 0
        maxHR = h.profile.measuredMaxHR != nil ? formula : max(formula, seen)
        for n in h.nights { nightByDay[n.day] = n }
        for c in h.checkIns { checkByDay[cal.startOfDay(for: c.day)] = c }
        let first = [h.hr.first?.date, h.steps.first?.date, h.nights.first?.day, h.workouts.map(\.start).min()].compactMap { $0 }.min() ?? h.now
        for i in stride(from: min(max(0, cal.days(from: first, to: h.now)), 365), through: 0, by: -1) { days.append(vitals(cal.day(h.now, -i))) }
        rest = Stat.median(days.suffix(14).compactMap(\.restingHR))
        fillLoads()
        load = TrainingLoad.series(days.map { ($0.day, $0.load) })
    }

    // MARK: Métricas diarias

    func vitals(_ day: Date) -> DayMetrics {
        var m = DayMetrics(day: day)
        let next = cal.day(day, 1), hr = h.slice(h.hr, day, next)
        m.hasData = hr.count > 24
        if let n = nightByDay[day] {
            let night = h.slice(h.hr, n.start, n.end).map(\.value)
            m.nightHR = Stat.mean(night)
            // Reposo = media hora más baja durmiendo.
            if night.count >= 12 { m.restingHR = (0...(night.count - 6)).map { Stat.mean(Array(night[$0..<$0 + 6]))! }.min() }
            m.hrv = Stat.mean(h.slice(h.hrv, n.start, n.end).map(\.value))
            m.nightStress = Stat.mean(h.slice(h.stress, n.start, n.end).map(\.value))
            let ox = h.slice(h.spo2, n.start, n.end).map(\.value), low = h.slice(h.spo2min, n.start, n.end).map(\.value)
            m.spo2 = Stat.mean(ox); m.spo2Low = (low.isEmpty ? ox : low).min()
            m.asleepMinutes = Double(n.asleepMinutes); m.awakeMinutes = Double(n.minutes(.awake))
        }
        if m.restingHR == nil, hr.count >= 60 { m.restingHR = Stat.percentile(hr.map(\.value), 0.05) }
        if m.hrv == nil { m.hrv = Stat.mean(h.slice(h.hrv, day, day.addingTimeInterval(9 * 3600)).map(\.value)) }
        m.stress = Stat.mean(h.slice(h.stress, day, next).map(\.value))
        for s in h.steps where s.date >= day && s.date < next { m.steps += s.steps; m.meters += s.meters }
        return m
    }

    mutating func fillLoads() {
        for i in days.indices {
            let a = days[i].day, b = cal.day(a, 1)
            let ws = h.workouts.filter { $0.start >= a && $0.start < b }
            for w in ws {
                days[i].load += Heart.load(w, profile: h.profile, rest: restOr)
                days[i].activeKcal += Heart.kcal(w, profile: h.profile) ?? 0
                days[i].activeMinutes += w.minutes
            }
            // Actividad intensa que no quedó dentro de ningún entrenamiento también cansa.
            for s in h.slice(h.hr, a, b) where !ws.contains(where: { $0.start <= s.date && s.date <= $0.end }) {
                let r = Heart.reserve(s.value, rest: restOr, max: maxHR)
                if r >= 0.45 {
                    days[i].load += Heart.trimpPerMinute(r, sex: h.profile.sex) * 5
                    days[i].activeKcal += Heart.kcalPerMinute(s.value, profile: h.profile, at: a) * 5
                    days[i].activeMinutes += 5
                }
            }
        }
    }

    func deviation(_ i: Int, _ key: (DayMetrics) -> Double?, floor: Double, log: Bool = false) -> Deviation? {
        guard let v = key(days[i]) else { return nil }
        let base = days[max(0, i - 28)..<i].compactMap(key)
        guard base.count >= 7 else { return nil }
        let t = { (x: Double) in log ? Foundation.log(max(x, 1)) : x }
        let m = Stat.mean(base.map(t))!, s = max(Stat.sd(base.map(t))!, floor)
        return Deviation(value: v, baseline: log ? exp(m) : m, z: Stat.clamp((t(v) - m) / s, -5, 5))
    }
    func rhr(_ i: Int) -> Deviation? { deviation(i, { $0.restingHR }, floor: 1.5) }
    func hrv(_ i: Int) -> Deviation? { deviation(i, { $0.hrv }, floor: 0.07, log: true) }

    // MARK: Ciclo

    func cycle() -> CycleInfo? {
        guard h.profile.tracksCycle else { return nil }
        let starts = h.checkIns.filter(\.periodStart).map(\.day).sorted()
        guard let last = starts.last else { return nil }
        let gaps = zip(starts, starts.dropFirst()).map { Double(cal.days(from: $0, to: $1)) }.filter { (15...90).contains($0) }
        let len = Stat.median(gaps).map { Int($0.rounded()) }, day = cal.days(from: last, to: h.now) + 1
        let l = len ?? 28
        let phase: String? = day > l + 7 ? nil : day <= 5 ? "Menstruación" : day < l - 15 ? "Folicular" : day <= l - 12 ? "Ventana ovulatoria (estimada)" : "Lútea"
        return CycleInfo(day: day, typicalLength: len, phase: phase, isLateLuteal: phase == "Lútea")
    }

    // MARK: Enfermedad

    /// Puntaje de un día, sin mirar los vecinos.
    func illnessRaw(_ i: Int, luteal: Bool) -> (Double, [String]) {
        guard i >= 0 else { return (0, []) }
        var s = 0.0, signs: [String] = []
        func add(_ d: Deviation?, sign: Double, weight: Double, from: Double, _ text: (Deviation) -> String) {
            guard let d else { return }
            let e = d.z * sign - from
            if e > 0 { s += weight * min(e, 3); signs.append(text(d)) }
        }
        let shift = luteal ? 0.7 : 0 // en fase lútea el pulso sube y la HRV baja sin estar enferma
        // Reposo y pulso nocturno miden casi lo mismo: cuenta sólo el más desviado.
        let a = rhr(i), b = deviation(i, { $0.nightHR }, floor: 2)
        let heart = (b?.z ?? -9) > (a?.z ?? -9) ? b : a
        add(heart, sign: 1, weight: 1.3, from: 1.0 + shift) { "Pulso nocturno \(Format.num($0.value)) (tu normal: \(Format.num($0.baseline)))" }
        add(hrv(i), sign: -1, weight: 1.0, from: 1.0 + shift) { "HRV \(Format.num($0.value)) ms (tu normal: \(Format.num($0.baseline)))" }
        add(deviation(i, { $0.nightStress }, floor: 4), sign: 1, weight: 0.7, from: 1.2) { "Estrés durmiendo \(Format.num($0.value)) (normal: \(Format.num($0.baseline)))" }
        add(deviation(i, { $0.spo2 }, floor: 0.8), sign: -1, weight: 0.9, from: 1.2) { "SpO₂ nocturna \(Format.num($0.value)) % (normal: \(Format.num($0.baseline)) %)" }
        add(deviation(i, { $0.awakeMinutes }, floor: 12), sign: 1, weight: 0.4, from: 1.2) { "\(Format.num($0.value)) min despierta en la noche" }
        return (s, signs)
    }

    func illness(_ i: Int, luteal: Bool) -> Illness {
        let check = checkByDay[days[i].day]
        guard rhr(i) != nil || hrv(i) != nil else {
            return Illness(level: check?.symptoms == true ? .watch : .unknown, score: 0, signs: check?.symptoms == true ? ["Anotaste síntomas"] : [], context: [])
        }
        var (s, signs) = illnessRaw(i, luteal: luteal)
        let physiological = signs.count
        var context: [String] = []
        let (prev, _) = illnessRaw(i - 1, luteal: luteal)
        if s >= 1, prev >= 1.5 { s += min(prev, 3) * 0.4; signs.append("Es el segundo día seguido") }
        if check?.symptoms == true { s += 2; signs.append("Anotaste síntomas") }
        // Otras explicaciones posibles de las mismas señales.
        if i > 0, load[i - 1].fitness > 5, days[i - 1].load > 1.8 * load[i - 1].fitness { s *= 0.65; context.append("Ayer entrenaste mucho más de lo habitual: puede ser sólo fatiga.") }
        if check?.alcohol == true { s *= 0.6; context.append("Anotaste alcohol: sube el pulso y baja la HRV.") }
        if luteal { context.append("Estás en fase lútea: ya descontamos el cambio esperable.") }
        // Una sola métrica rara suele ser ruido del sensor.
        let level: Illness.Level = s >= 3.2 && (physiological >= 2 || check?.symptoms == true) ? .alert : s >= 1.6 ? .watch : .none
        return Illness(level: level, score: s, signs: signs, context: context)
    }

    // MARK: Preparación de hoy

    func readiness(_ i: Int, sleepScore: Int?, ill: Illness) -> Readiness? {
        var c: [Component] = []
        func z(_ v: Double) -> Double { Stat.clamp(72 + 16 * v, 0, 100) }
        if let d = hrv(i) { c.append(.init(name: "HRV", detail: "\(Format.num(d.value)) ms · normal \(Format.num(d.baseline))", score: z(min(d.z, 1.5)), weight: 30)) }
        if let d = rhr(i) { c.append(.init(name: "Pulso en reposo", detail: "\(Format.num(d.value)) · normal \(Format.num(d.baseline))", score: z(-d.z), weight: 20)) }
        if let sleepScore { c.append(.init(name: "Sueño", detail: "\(sleepScore)/100", score: Double(sleepScore), weight: 25)) }
        guard !c.isEmpty else { return nil }
        if load[i].fitness > 5 {
            let f = load[i].formPercent
            c.append(.init(name: "Carga acumulada", detail: "Forma \(Format.signed(f)) %", score: Stat.clamp(75 + f * 1.1, 10, 100), weight: 15))
        }
        if let k = checkByDay[days[i].day] {
            c.append(.init(name: "Cómo te sentís", detail: "Energía \(k.energy)/5 · dolor \(k.soreness)/5",
                           score: Stat.clamp(Double(k.energy + k.mood) * 10 + Double(5 - k.soreness) * 5, 0, 100), weight: 15))
        }
        var s = c.reduce(0) { $0 + $1.score * $1.weight } / c.reduce(0) { $0 + $1.weight }
        if ill.level == .alert { s = min(s, 30) } else if ill.level == .watch { s = min(s, 60) }
        let (t, a): (String, String)
        switch s {
        case 80...: (t, a) = ("Lista para exigirte", "Buen día para series, fuerza máxima o un test. No todos los días dan esto: aprovechalo.")
        case 65..<80: (t, a) = ("Bien", "Podés hacer lo planificado. Si toca calidad, entrá en calor largo y ajustá por sensaciones.")
        case 45..<65: (t, a) = ("A media máquina", "Mejor rodaje en Z2, técnica o fuerza liviana. Pasá las series fuertes a otro día.")
        default: (t, a) = ("Recuperá", ill.level == .alert ? "Descanso total o caminata suave, líquidos y a dormir temprano." : "Descanso o 20–30 min muy suaves en Z1. Hoy se mejora recuperando.")
        }
        return Readiness(score: Int(s.rounded()), title: t, advice: a, components: c)
    }

    // MARK: Rendimiento vs. baseline

    func performance(_ i: Int, ill: Illness.Level = .none) -> Performance {
        var c: [Component] = []
        func add(_ n: String, _ d: String, _ z: Double, _ w: Double) { c.append(.init(name: n, detail: d, score: Stat.clamp(50 + 20 * z, 0, 100), weight: w)) }
        let L = load[i], window = load[max(0, i - 89)...i].map(\.fitness), target = h.profile.discipline.targetForm
        let day = cal.day(days[i].day, 1)

        if window.count >= 14, L.fitness > 5, let m = Stat.mean(window) {
            add("Fitness", "\(Format.num(L.fitness)) · 90 días \(Format.num(m))", Stat.clamp((L.fitness - m) / max(Stat.sd(window)!, m * 0.08), -2.5, 2.5), 25)
            let f = L.formPercent, off = f < target.lowerBound ? target.lowerBound - f : max(0, f - target.upperBound)
            add("Frescura", "\(Format.signed(f)) % · ideal \(Int(target.lowerBound)) a \(Int(target.upperBound))", max(-2.5, 1.5 - off / 10), 25)
        }
        func trend(_ key: (DayMetrics) -> Double?, _ minSD: Double) -> (Double, Double, Double)? {
            let a = days[max(0, i - 6)...i].compactMap(key), b = days[max(0, i - 66)..<max(0, i - 6)].compactMap(key)
            guard a.count >= 3, b.count >= 14, let x = Stat.mean(a), let y = Stat.mean(b) else { return nil }
            return (x, y, Stat.clamp((x - y) / max(Stat.sd(b)! * 0.6, minSD), -2.5, 2.5))
        }
        if let (x, y, z) = trend({ $0.hrv }, 2) { add("HRV semanal", "\(Format.num(x)) ms · normal \(Format.num(y))", z, 15) }
        if let (x, y, z) = trend({ $0.restingHR }, 1) { add("Reposo semanal", "\(Format.num(x, 1)) · normal \(Format.num(y, 1))", -z, 10) }

        let runs = h.workouts.filter { $0.start < day }
        func eff(_ a: Int, _ b: Int) -> [Double] {
            runs.filter { let d = cal.days(from: $0.start, to: days[i].day); return d >= a && d < b }.compactMap { VO2.efficiency($0, rest: restOr) }
        }
        let now = eff(0, 21), before = eff(21, 90)
        if now.count >= 2, before.count >= 3, let x = Stat.median(now), let y = Stat.median(before) {
            add("Eficiencia al correr", "\(Format.signed((x / y - 1) * 100, 1)) % de velocidad al mismo pulso", Stat.clamp((x / y - 1) / 0.03, -2.5, 2.5), 15)
        }
        // Marcas: la mejor de los últimos 45 días contra la mejor anterior de la misma prueba.
        let marks = h.marks.filter { $0.date < day }
        let ratios: [(String, Double)] = Set(marks.map(\.event)).compactMap { e in
            let all = marks.filter { $0.event == e }
            let new = all.filter { cal.days(from: $0.date, to: days[i].day) <= 45 }, old = all.filter { let d = cal.days(from: $0.date, to: days[i].day); return d > 45 && d <= 540 }
            guard let ref = old.max(by: { $0.ratio(to: 1) < $1.ratio(to: 1) }), let r = new.map({ $0.ratio(to: ref.value) }).max() else { return nil }
            return (e, r)
        }
        if let (e, r) = ratios.max(by: { $0.1 < $1.1 }) { add("Marcas", "\(e): \(Format.signed((r - 1) * 100, 1)) % vs. tu mejor previa", Stat.clamp(1 + (r - 1) / 0.01, -2.5, 2.5), 20) }

        let score = c.isEmpty ? 50 : c.reduce(0) { $0 + $1.score * $1.weight } / c.reduce(0) { $0 + $1.weight }
        let best = window.max() ?? 0, past = load[max(0, i - 21)].fitness, f = L.formPercent
        let status: PerformanceStatus
        if ill == .alert { status = .sick }
        else if i < 21 || c.count < 2 { status = .calibrating }
        else if f < -35 || (f < -20 && (hrv(i)?.z ?? 0) < -1.5) { status = .overreached }
        else if target.contains(f), L.fitness >= best * 0.85, score >= 60 { status = .peaking }
        else if L.fitness < past * 0.88, f > target.upperBound { status = .detraining }
        else if L.fitness > past * 1.04 { status = .building }
        else if f > 5 { status = .fresh }
        else { status = .maintaining }
        return Performance(score: Int(score.rounded()), status: status, components: c)
    }

    // MARK: Todo junto

    func sleepScore(_ i: Int) -> SleepReport? {
        guard let n = nightByDay[days[i].day] else { return nil }
        let typical = Stat.mean(days[max(0, i - 28)..<i].map(\.load)) ?? 0
        let need = SleepAnalysis.need(profile: h.profile, previousLoad: i > 0 ? days[i - 1].load : 0, typicalLoad: typical)
        return SleepAnalysis.report(n, h: h, previous: h.nights.filter { $0.day < n.day }, need: need, nightHRV: days[i].hrv, hrvZ: hrv(i)?.z)
    }

    func vo2(_ i: Int, at now: Date) -> VO2Estimate? {
        let active = days[max(0, i - 27)...i].map(\.activeMinutes)
        let r = Stat.median(days[max(0, i - 13)...i].compactMap(\.restingHR))
        return VO2.estimate(profile: h.profile, rest: r, workouts: h.workouts, marks: h.marks, weeklyActiveMinutes: active.reduce(0, +) / Double(max(active.count, 7)) * 7, at: now)
    }

    func report() -> Report {
        let i = days.count - 1, today = days[i], cyc = cycle(), luteal = cyc?.isLateLuteal ?? false
        let ill = illness(i, luteal: luteal), sleep = sleepScore(i)
        let scores = (max(0, i - 59)...i).compactMap { k in sleepScore(k).map { Sample(days[k].day, Double($0.score)) } }
        let zmap = Dictionary(uniqueKeysWithValues: (max(0, i - 4)...i).map { (days[$0].day, hrv($0)?.z) })
        let battery = BodyBattery.series(h, from: cal.day(h.now, -3), to: h.now, hrvZ: { zmap[$0] ?? nil }, rest: restOr, maxHR: maxHR)
            .filter { $0.date >= today.day }
        let est = vo2(i, at: h.now)
        let perf = performance(i, ill: ill.level)
        let typical = Stat.mean(days[max(0, i - 28)..<max(i, 0)].map(\.load)) ?? 0
        let taper = h.competition.flatMap { TrainingLoad.taper(from: load[i], typical: typical, race: $0.date, target: h.profile.discipline.targetForm, calendar: cal) }
        var weekZones = [Double](repeating: 0, count: 6)
        for w in h.workouts where w.start >= cal.day(h.now, -6) {
            for (k, m) in Heart.timeInZones(w.points, rest: restOr, max: maxHR).enumerated() { weekZones[k] += m }
        }
        var r = Report(now: h.now, days: days, today: today, restingHR: rest, maxHR: maxHR, zones: Heart.zones(rest: restOr, max: maxHR), load: load,
                       monotony: i >= 13 ? TrainingLoad.monotony(days[max(0, i - 7)..<i].map(\.load)) : nil,
                       sleep: sleep, sleepScores: scores, battery: battery, stressToday: h.slice(h.stress, today.day, h.now.addingTimeInterval(60)),
                       readiness: readiness(i, sleepScore: sleep?.score, ill: ill), performance: perf,
                       performanceTrend: (min(14, i)...i).suffix(90).map { Sample(days[$0].day, Double(performance($0).score)) },
                       vo2: est, vo2Trend: stride(from: i % 7, through: i, by: 7).filter { $0 >= 7 }.compactMap { k in vo2(k, at: cal.day(days[k].day, 1)).map { Sample(days[k].day, $0.value) } },
                       racePredictions: [], paces: [], illness: ill, cycle: cyc, taper: taper, hrvDeviation: hrv(i), rhrDeviation: rhr(i), weekZones: weekZones, insights: [])
        if let est, est.isPersonal {
            r.racePredictions = [("1500 m", 1500), ("3000 m", 3000), ("5000 m", 5000), ("10000 m", 10000), ("21,1 km", 21097.5)].map { ($0.0, VO2.predict(vdot: est.value, meters: $0.1)) }
            r.paces = VO2.trainingPaces(est.value)
        }
        r.insights = Insights.build(r, history: h)
        return r
    }
}
