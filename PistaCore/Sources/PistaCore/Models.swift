import Foundation

public enum Sex: String, Codable, CaseIterable, Sendable { case female, male }

/// Grupo de prueba: cambia la frescura objetivo para competir y el tipo de consejo.
public enum Discipline: String, Codable, CaseIterable, Sendable {
    case sprint, middle, long, jumps, throwing
    public var label: String {
        switch self {
        case .sprint: return "Velocidad y vallas"
        case .middle: return "Medio fondo"
        case .long: return "Fondo"
        case .jumps: return "Saltos"
        case .throwing: return "Lanzamientos"
        }
    }
    /// Rango de forma (TSB como % del fitness) buscado el día de la competencia.
    public var targetForm: ClosedRange<Double> {
        switch self {
        case .sprint, .jumps, .throwing: return 10...30
        case .middle: return 8...25
        case .long: return 5...20
        }
    }
}

public struct Profile: Codable, Equatable, Sendable {
    public var name = ""
    public var sex: Sex = .female
    public var birthDate = Date(timeIntervalSince1970: 946_684_800) // 2000-01-01
    public var heightCm = 165.0
    public var weightKg = 58.0
    public var discipline: Discipline = .middle
    /// FC máxima medida; si es nil se estima por edad.
    public var measuredMaxHR: Int?
    public var sleepNeedHours = 8.5
    public var tracksCycle = false
    public init() {}

    public func age(at date: Date = Date()) -> Double {
        max(10, date.timeIntervalSince(birthDate) / (365.25 * 86400))
    }
    public var bmi: Double { weightKg / pow(heightCm / 100, 2) }
    /// Gulati (mujeres) / Tanaka (varones) si no hay una máxima medida.
    public func maxHR(at date: Date = Date()) -> Double {
        if let m = measuredMaxHR { return Double(m) }
        return sex == .female ? 206 - 0.88 * age(at: date) : 208 - 0.7 * age(at: date)
    }
}

public struct Sample: Codable, Equatable, Sendable {
    public var date: Date
    public var value: Double
    public init(_ date: Date, _ value: Double) { self.date = date; self.value = value }
}

public enum SampleKind: String, CaseIterable, Sendable { case hr, stress, hrv, spo2, spo2min }

/// Bloque de 15 minutos.
public struct StepSlot: Codable, Equatable, Sendable {
    public var date: Date
    public var steps: Int
    public var kcal: Int
    public var meters: Int
    public init(date: Date, steps: Int, kcal: Int, meters: Int) {
        self.date = date; self.steps = steps; self.kcal = kcal; self.meters = meters
    }
}

public enum SleepStage: String, Codable, CaseIterable, Sendable {
    case light, deep, rem, awake
    public var label: String {
        switch self {
        case .light: return "Liviano"
        case .deep: return "Profundo"
        case .rem: return "REM"
        case .awake: return "Despierta"
        }
    }
}

public struct SleepSegment: Codable, Equatable, Sendable {
    public var stage: SleepStage
    public var minutes: Int
    public init(_ stage: SleepStage, _ minutes: Int) { self.stage = stage; self.minutes = minutes }
}

public struct SleepNight: Codable, Equatable, Sendable {
    /// Medianoche local del día en que se despertó.
    public var day: Date
    public var start: Date
    public var segments: [SleepSegment]
    public init(day: Date, start: Date, segments: [SleepSegment]) {
        self.day = day; self.start = start; self.segments = segments
    }
    public var inBedMinutes: Int { segments.reduce(0) { $0 + $1.minutes } }
    public var end: Date { start.addingTimeInterval(Double(inBedMinutes) * 60) }
    public func minutes(_ s: SleepStage) -> Int { segments.filter { $0.stage == s }.reduce(0) { $0 + $1.minutes } }
    public var asleepMinutes: Int { inBedMinutes - minutes(.awake) }
    /// Segmentos ubicados en el reloj.
    public var timeline: [(start: Date, end: Date, stage: SleepStage)] {
        var t = start
        return segments.map { s in
            let e = t.addingTimeInterval(Double(s.minutes) * 60)
            defer { t = e }
            return (t, e, s.stage)
        }
    }
    public func stage(at date: Date) -> SleepStage? {
        guard date >= start, date < end else { return nil }
        return timeline.first { date >= $0.start && date < $0.end }?.stage
    }
}

public enum WorkoutKind: String, Codable, CaseIterable, Sendable {
    case run, track, walk, ride, strength, technique, swim, other
    public var label: String {
        switch self {
        case .run: return "Rodaje"
        case .track: return "Series en pista"
        case .walk: return "Caminata"
        case .ride: return "Bici"
        case .strength: return "Fuerza"
        case .technique: return "Técnica / saltos"
        case .swim: return "Natación"
        case .other: return "Entrenamiento"
        }
    }
    public var symbol: String {
        switch self {
        case .run: return "figure.run"
        case .track: return "stopwatch"
        case .walk: return "figure.walk"
        case .ride: return "figure.outdoor.cycle"
        case .strength: return "dumbbell"
        case .technique: return "figure.track.and.field"
        case .swim: return "figure.pool.swim"
        case .other: return "figure.mixed.cardio"
        }
    }
    public var stravaType: String {
        switch self {
        case .run, .track: return "Run"
        case .walk: return "Walk"
        case .ride: return "Ride"
        case .strength: return "WeightTraining"
        case .swim: return "Swim"
        case .technique, .other: return "Workout"
        }
    }
    public init(stravaType: String) {
        switch stravaType {
        case "Run", "TrailRun", "VirtualRun": self = .run
        case "Walk", "Hike": self = .walk
        case "Ride", "VirtualRide", "GravelRide", "MountainBikeRide": self = .ride
        case "WeightTraining", "Crossfit": self = .strength
        case "Swim": self = .swim
        default: self = .other
        }
    }
    public var isRunning: Bool { self == .run || self == .track }
    public var usesGPS: Bool { [.run, .track, .walk, .ride].contains(self) }
    /// Trabajo explosivo o de fuerza: el pulso subestima la carga, conviene usar el esfuerzo percibido.
    public var heartRateUnderestimates: Bool { [.track, .strength, .technique].contains(self) }
}

public enum WorkoutSource: String, Codable, Sendable {
    case app       // grabado en vivo desde la app
    case band      // iniciado en la pulsera
    case detected  // deducido del historial de pulso y pasos
    case strava    // importado
}

public struct TrackPoint: Codable, Equatable, Sendable {
    public var date: Date
    public var hr: Int?
    public var lat: Double?
    public var lon: Double?
    public var alt: Double?
    public var meters: Double?
    public init(date: Date, hr: Int? = nil, lat: Double? = nil, lon: Double? = nil, alt: Double? = nil, meters: Double? = nil) {
        self.date = date; self.hr = hr; self.lat = lat; self.lon = lon; self.alt = alt; self.meters = meters
    }
}

public enum StravaState: Codable, Equatable, Sendable {
    case none
    case needsConfirmation
    case queued
    case uploaded(activityID: Int64?)
    case failed(String)
}

public struct Workout: Codable, Identifiable, Equatable, Sendable {
    public var id = UUID()
    public var kind: WorkoutKind
    public var source: WorkoutSource
    public var start: Date
    public var end: Date
    /// Tiempo en movimiento (sin pausas).
    public var activeSeconds: Double
    public var meters: Double
    public var points: [TrackPoint] = []
    /// Marcas de vuelta manuales.
    public var laps: [Date] = []
    public var avgHR: Double?
    public var maxHR: Double?
    /// Esfuerzo percibido 1–10.
    public var rpe: Int?
    public var title: String?
    public var strava: StravaState = .none

    public init(kind: WorkoutKind, source: WorkoutSource, start: Date, end: Date, activeSeconds: Double? = nil, meters: Double = 0) {
        self.kind = kind; self.source = source; self.start = start; self.end = end
        self.activeSeconds = activeSeconds ?? end.timeIntervalSince(start)
        self.meters = meters
    }
    public var minutes: Double { activeSeconds / 60 }
    public var displayTitle: String { title ?? kind.label }
    /// Segundos por kilómetro.
    public var pace: Double? { meters > 200 && activeSeconds > 60 ? activeSeconds / (meters / 1000) : nil }
    public mutating func refreshHeartStats() {
        let v = points.compactMap(\.hr).map(Double.init)
        guard !v.isEmpty else { return }
        avgHR = v.reduce(0, +) / Double(v.count); maxHR = v.max()
    }
    public func overlaps(_ a: Date, _ b: Date) -> Bool { start < b && end > a }
}

/// Medición puntual pedida desde la app.
public struct SpotReading: Codable, Equatable, Sendable {
    public enum Metric: String, Codable, Sendable { case hr, spo2, pressure, stress }
    public var date: Date
    public var metric: Metric
    public var value: Double
    public var value2: Double?
    public init(date: Date, metric: Metric, value: Double, value2: Double? = nil) {
        self.date = date; self.metric = metric; self.value = value; self.value2 = value2
    }
}

/// Registro diario subjetivo (10 segundos por la mañana).
public struct CheckIn: Codable, Equatable, Sendable {
    public var day: Date
    public var energy = 3      // 1 agotada … 5 con todo
    public var soreness = 2    // 1 nada … 5 mucho
    public var mood = 3        // 1 … 5
    public var symptoms = false // garganta, congestión, fiebre, malestar
    public var alcohol = false
    public var periodStart = false
    public init(day: Date) { self.day = day }
}

/// Marca en competencia o test.
public struct Mark: Codable, Identifiable, Equatable, Sendable {
    public var id = UUID()
    public var date: Date
    public var event: String
    /// Segundos en carreras, metros en saltos y lanzamientos.
    public var value: Double
    public init(date: Date, event: String, value: Double) { self.date = date; self.event = event; self.value = value }
    public static let events = ["100 m", "200 m", "400 m", "800 m", "1500 m", "3000 m", "5000 m", "10000 m", "21,1 km",
                                "100/110 m vallas", "400 m vallas", "Largo", "Triple", "Alto", "Garrocha",
                                "Bala", "Disco", "Jabalina", "Martillo"]
    public static let distances: [String: Double] = ["100 m": 100, "200 m": 200, "400 m": 400, "800 m": 800, "1500 m": 1500,
        "3000 m": 3000, "5000 m": 5000, "10000 m": 10000, "21,1 km": 21097.5, "100/110 m vallas": 100, "400 m vallas": 400]
    public var isTimed: Bool { Mark.distances[event] != nil }
    /// 1.0 = igual a la referencia; mayor es mejor.
    public func ratio(to best: Double) -> Double { isTimed ? best / value : value / best }
}

public struct Competition: Codable, Equatable, Sendable {
    public var name: String
    public var date: Date
    public init(name: String, date: Date) { self.name = name; self.date = date }
}

public extension Calendar {
    func days(from a: Date, to b: Date) -> Int { dateComponents([.day], from: startOfDay(for: a), to: startOfDay(for: b)).day ?? 0 }
    func day(_ d: Date, _ offset: Int) -> Date { date(byAdding: .day, value: offset, to: startOfDay(for: d))! }
}

enum Stat {
    static func mean(_ v: [Double]) -> Double? { v.isEmpty ? nil : v.reduce(0, +) / Double(v.count) }
    static func sd(_ v: [Double]) -> Double? {
        guard v.count > 1, let m = mean(v) else { return nil }
        return sqrt(v.reduce(0) { $0 + ($1 - m) * ($1 - m) } / Double(v.count - 1))
    }
    static func percentile(_ v: [Double], _ p: Double) -> Double? {
        guard !v.isEmpty else { return nil }
        let s = v.sorted(), i = p * Double(s.count - 1), lo = Int(i), hi = min(lo + 1, s.count - 1)
        return s[lo] + (s[hi] - s[lo]) * (i - Double(lo))
    }
    static func median(_ v: [Double]) -> Double? { percentile(v, 0.5) }
    static func clamp(_ x: Double, _ a: Double, _ b: Double) -> Double { min(max(x, a), b) }
}
