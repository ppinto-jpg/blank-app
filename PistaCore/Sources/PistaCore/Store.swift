import CSQLite
import Foundation

/// Todo queda en un SQLite local del teléfono.
public final class Store: @unchecked Sendable {
    public struct Failure: Error, CustomStringConvertible { public let description: String }
    private var db: OpaquePointer?
    private let lock = NSRecursiveLock()
    private let enc = JSONEncoder(), dec = JSONDecoder()

    public init(path: String) throws {
        guard sqlite3_open_v2(path, &db, SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE | SQLITE_OPEN_FULLMUTEX, nil) == SQLITE_OK else {
            throw Failure(description: "No se pudo abrir la base de datos")
        }
        try exec("PRAGMA journal_mode=WAL")
        try exec("CREATE TABLE IF NOT EXISTS samples(kind TEXT, ts INTEGER, value REAL, PRIMARY KEY(kind, ts)) WITHOUT ROWID")
        try exec("CREATE TABLE IF NOT EXISTS steps(ts INTEGER PRIMARY KEY, steps INTEGER, kcal INTEGER, meters INTEGER)")
        // Documentos JSON: noches, entrenamientos, mediciones, check-ins, marcas y ajustes.
        try exec("CREATE TABLE IF NOT EXISTS docs(type TEXT, id TEXT, ts INTEGER, json BLOB, PRIMARY KEY(type, id))")
        try exec("CREATE INDEX IF NOT EXISTS docs_ts ON docs(type, ts)")
    }
    deinit { sqlite3_close(db) }

    // MARK: SQL mínimo

    private enum Bind { case int(Int64), real(Double), text(String), blob(Data) }
    private static let transient = unsafeBitCast(-1, to: sqlite3_destructor_type.self)

    private func exec(_ sql: String, _ binds: [Bind] = [], row: ((OpaquePointer) throws -> Void)? = nil) throws {
        lock.lock(); defer { lock.unlock() }
        var st: OpaquePointer?
        guard sqlite3_prepare_v2(db, sql, -1, &st, nil) == SQLITE_OK, let st else { throw error() }
        defer { sqlite3_finalize(st) }
        for (i, b) in binds.enumerated() {
            let n = Int32(i + 1)
            switch b {
            case .int(let v): sqlite3_bind_int64(st, n, v)
            case .real(let v): sqlite3_bind_double(st, n, v)
            case .text(let v): sqlite3_bind_text(st, n, v, -1, Store.transient)
            case .blob(let v): _ = v.withUnsafeBytes { sqlite3_bind_blob(st, n, $0.baseAddress, Int32(v.count), Store.transient) }
            }
        }
        while true {
            switch sqlite3_step(st) {
            case SQLITE_ROW: try row?(st)
            case SQLITE_DONE: return
            default: throw error()
            }
        }
    }
    private func error() -> Failure { Failure(description: String(cString: sqlite3_errmsg(db))) }
    private func transaction(_ body: () throws -> Void) throws {
        lock.lock(); defer { lock.unlock() }
        try exec("BEGIN")
        do { try body(); try exec("COMMIT") } catch { try? exec("ROLLBACK"); throw error }
    }
    private func ts(_ d: Date) -> Int64 { Int64(d.timeIntervalSince1970.rounded()) }
    private func date(_ st: OpaquePointer, _ i: Int32) -> Date { Date(timeIntervalSince1970: Double(sqlite3_column_int64(st, i))) }

    // MARK: Series

    public func save(_ kind: SampleKind, _ s: [Sample]) throws {
        guard !s.isEmpty else { return }
        try transaction {
            for x in s { try exec("INSERT OR REPLACE INTO samples VALUES(?,?,?)", [.text(kind.rawValue), .int(ts(x.date)), .real(x.value)]) }
        }
    }
    public func samples(_ kind: SampleKind, from: Date, to: Date) throws -> [Sample] {
        var out: [Sample] = []
        try exec("SELECT ts, value FROM samples WHERE kind=? AND ts>=? AND ts<? ORDER BY ts", [.text(kind.rawValue), .int(ts(from)), .int(ts(to))]) {
            out.append(Sample(self.date($0, 0), sqlite3_column_double($0, 1)))
        }
        return out
    }
    public func save(steps: [StepSlot]) throws {
        try transaction {
            for x in steps {
                try exec("INSERT OR REPLACE INTO steps VALUES(?,?,?,?)", [.int(ts(x.date)), .int(Int64(x.steps)), .int(Int64(x.kcal)), .int(Int64(x.meters))])
            }
        }
    }
    public func steps(from: Date, to: Date) throws -> [StepSlot] {
        var out: [StepSlot] = []
        try exec("SELECT ts, steps, kcal, meters FROM steps WHERE ts>=? AND ts<? ORDER BY ts", [.int(ts(from)), .int(ts(to))]) {
            out.append(StepSlot(date: self.date($0, 0), steps: Int(sqlite3_column_int64($0, 1)), kcal: Int(sqlite3_column_int64($0, 2)), meters: Int(sqlite3_column_int64($0, 3))))
        }
        return out
    }
    public func lastSampleDate() throws -> Date? {
        var d: Date?
        try exec("SELECT MAX(ts) FROM samples WHERE kind='hr'") { if sqlite3_column_type($0, 0) != SQLITE_NULL { d = self.date($0, 0) } }
        return d
    }

    // MARK: Documentos

    private func put<T: Encodable>(_ type: String, _ id: String, _ date: Date, _ v: T) throws {
        try exec("INSERT OR REPLACE INTO docs VALUES(?,?,?,?)", [.text(type), .text(id), .int(ts(date)), .blob(try enc.encode(v))])
    }
    private func list<T: Decodable>(_ type: String, _: T.Type, from: Date = .distantPast, to: Date = .distantFuture) throws -> [T] {
        var out: [T] = []
        try exec("SELECT json FROM docs WHERE type=? AND ts>=? AND ts<? ORDER BY ts", [.text(type), .int(ts(from)), .int(ts(to))]) {
            guard let p = sqlite3_column_blob($0, 0) else { return }
            // Un documento ilegible (de una versión vieja) no debe tapar al resto.
            if let v = try? self.dec.decode(T.self, from: Data(bytes: p, count: Int(sqlite3_column_bytes($0, 0)))) { out.append(v) }
        }
        return out
    }
    private func remove(_ type: String, _ id: String) throws { try exec("DELETE FROM docs WHERE type=? AND id=?", [.text(type), .text(id)]) }
    private func key(_ d: Date) -> String { String(ts(d)) }

    public func save(_ n: SleepNight) throws { try put("night", key(n.day), n.day, n) }
    public func nights(from: Date, to: Date) throws -> [SleepNight] { try list("night", SleepNight.self, from: from, to: to) }

    public func save(_ w: Workout) throws { try put("workout", w.id.uuidString, w.start, w) }
    public func workouts(from: Date = .distantPast, to: Date = .distantFuture) throws -> [Workout] { try list("workout", Workout.self, from: from, to: to) }
    public func delete(_ w: Workout) throws {
        try remove("workout", w.id.uuidString)
        // Recordar el tramo para que la detección automática no lo vuelva a crear.
        try put("ignored", w.id.uuidString, w.start, [w.start, w.end])
    }
    public func ignoredSpans(from: Date) throws -> [(Date, Date)] { try list("ignored", [Date].self, from: from).map { ($0[0], $0[1]) } }

    public func save(_ r: SpotReading) throws { try put("spot", UUID().uuidString, r.date, r) }
    public func spots(from: Date, to: Date) throws -> [SpotReading] { try list("spot", SpotReading.self, from: from, to: to) }
    public func save(_ c: CheckIn) throws { try put("checkin", key(c.day), c.day, c) }
    public func checkIns(from: Date, to: Date) throws -> [CheckIn] { try list("checkin", CheckIn.self, from: from, to: to) }
    public func save(_ m: Mark) throws { try put("mark", m.id.uuidString, m.date, m) }
    public func marks() throws -> [Mark] { try list("mark", Mark.self) }
    public func delete(_ m: Mark) throws { try remove("mark", m.id.uuidString) }

    public func setting<T: Decodable>(_ name: String, _ t: T.Type) -> T? {
        try? list("setting:" + name, t).first
    }
    public func set<T: Encodable>(_ name: String, _ v: T?) throws {
        if let v { try put("setting:" + name, "v", Date(timeIntervalSince1970: 0), v) } else { try remove("setting:" + name, "v") }
    }

    /// Historial completo que consume el analizador.
    public func history(profile: Profile, now: Date, days: Int = 150, calendar: Calendar) throws -> History {
        let from = calendar.day(now, -days), to = now.addingTimeInterval(60)
        var h = History(profile: profile, now: now, calendar: calendar)
        h.hr = try samples(.hr, from: from, to: to)
        h.stress = try samples(.stress, from: from, to: to)
        h.hrv = try samples(.hrv, from: from, to: to)
        h.spo2 = try samples(.spo2, from: from, to: to)
        h.spo2min = try samples(.spo2min, from: from, to: to)
        h.steps = try steps(from: from, to: to)
        h.nights = try nights(from: from, to: to)
        h.workouts = try workouts(from: from, to: to)
        h.checkIns = try checkIns(from: from, to: to)
        h.marks = try marks()
        h.competition = setting("competition", Competition.self)
        return h
    }
}
