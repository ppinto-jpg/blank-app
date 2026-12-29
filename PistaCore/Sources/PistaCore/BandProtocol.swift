import Foundation

/// Protocolo BLE de la pulsera H59 (familia QC Wireless / Colmi, app QWatch Pro).
/// Basado en la ingeniería inversa de OpenH59; las notificaciones 0x73/0x77/0x78 salen de la
/// documentación comunitaria de dispositivos de la misma familia. Todo acá es código puro y testeable.
public enum BandProtocol {
    public static let commandService = "6E40FFF0-B5A3-F393-E0A9-E50E24DCCA9E"
    public static let commandWrite = "6E400002-B5A3-F393-E0A9-E50E24DCCA9E"
    public static let commandNotify = "6E400003-B5A3-F393-E0A9-E50E24DCCA9E"
    public static let richService = "DE5BF728-D711-4E47-AF26-65E3012A5DC7"
    public static let richWrite = "DE5BF72A-D711-4E47-AF26-65E3012A5DC7"
    public static let richNotify = "DE5BF729-D711-4E47-AF26-65E3012A5DC7"

    public enum Cmd {
        public static let setTime: UInt8 = 1, battery: UInt8 = 3, hrHistory: UInt8 = 21, hrLog: UInt8 = 22
        public static let spo2Auto: UInt8 = 0x2C, stressAuto: UInt8 = 0x36, stressHistory: UInt8 = 55
        public static let hrvAuto: UInt8 = 0x38, hrvHistory: UInt8 = 57, steps: UInt8 = 67
        public static let realtime: UInt8 = 105, realtimeStop: UInt8 = 106
        public static let notify: UInt8 = 0x73, sport: UInt8 = 0x77, sportTick: UInt8 = 0x78
    }
    public enum Rich { public static let login: UInt8 = 0x4A, initialize: UInt8 = 0x30, sleep: UInt8 = 0x27, spo2: UInt8 = 0x2A }
    public enum Realtime: UInt8, Sendable { case hr = 1, pressure = 2, spo2 = 3, stress = 8 }
    public enum SportAction: UInt8, Sendable { case start = 1, pause = 2, resume = 3, stop = 4 }

    // MARK: Tramas

    /// 16 bytes: comando, 14 de datos, checksum.
    public static func packet(_ cmd: UInt8, _ sub: [UInt8] = []) -> [UInt8] {
        precondition(sub.count <= 14)
        var p = [cmd] + sub
        p += [UInt8](repeating: 0, count: 15 - p.count)
        p.append(p.reduce(0, &+))
        return p
    }
    public static func isValid(_ p: [UInt8]) -> Bool { p.count == 16 && p[0..<15].reduce(0, &+) == p[15] }

    public static func crc16(_ data: [UInt8]) -> UInt16 {
        var crc: UInt16 = 0xFFFF
        for b in data {
            crc ^= UInt16(b)
            for _ in 0..<8 { crc = crc & 1 == 1 ? (crc >> 1) ^ 0xA001 : crc >> 1 }
        }
        return crc
    }
    /// Canal "rico": 0xBC | tipo | largo LE | crc16 LE | cuerpo.
    public static func richFrame(_ type: UInt8, _ body: [UInt8] = []) -> [UInt8] {
        let n = UInt16(body.count), c = crc16(body)
        return [0xBC, type, UInt8(n & 255), UInt8(n >> 8), UInt8(c & 255), UInt8(c >> 8)] + body
    }

    // MARK: Pedidos

    static func bcd(_ v: Int) -> UInt8 { UInt8((v / 10) << 4 | v % 10) }
    static func unbcd(_ b: UInt8) -> Int { Int(b >> 4) * 10 + Int(b & 15) }

    public static func setTime(_ date: Date, calendar: Calendar) -> [UInt8] {
        let c = calendar.dateComponents([.year, .month, .day, .hour, .minute, .second], from: date)
        return packet(Cmd.setTime, [bcd(c.year! % 100), bcd(c.month!), bcd(c.day!), bcd(c.hour!), bcd(c.minute!), bcd(c.second!), 1])
    }
    /// El reloj de la pulsera es local "ingenuo": pide la medianoche local como si fuera UTC.
    public static func hrHistory(day: Date, calendar: Calendar) -> [UInt8] {
        let mid = calendar.startOfDay(for: day)
        let t = UInt32(mid.timeIntervalSince1970) &+ UInt32(truncatingIfNeeded: calendar.timeZone.secondsFromGMT(for: mid))
        return packet(Cmd.hrHistory, (0..<4).map { UInt8(t >> ($0 * 8) & 255) })
    }
    public static func stressHistory(daysAgo: Int) -> [UInt8] { packet(Cmd.stressHistory, [UInt8(daysAgo)]) }
    public static func hrvHistory(daysAgo: Int) -> [UInt8] { packet(Cmd.hrvHistory, [UInt8(daysAgo)]) }
    public static func steps(daysAgo: Int) -> [UInt8] { packet(Cmd.steps, [UInt8(daysAgo), 0x0F, 0, 0x5F, 1]) }
    public static func hrLogging(minutes: UInt8) -> [UInt8] { packet(Cmd.hrLog, [2, 1, minutes]) }
    public static func autoMonitor(_ cmd: UInt8) -> [UInt8] { packet(cmd, [2, 1]) }
    public static func startRealtime(_ t: Realtime) -> [UInt8] { packet(Cmd.realtime, [t.rawValue, 1]) }
    public static func stopRealtime(_ t: Realtime) -> [UInt8] { packet(Cmd.realtimeStop, [t.rawValue, 0, 0]) }
    public static func sport(_ a: SportAction, type: UInt8 = 1) -> [UInt8] { packet(Cmd.sport, [a.rawValue, type]) }
    public static func richLogin(account: String) -> [UInt8] {
        richFrame(Rich.login, [1, 1, 0, 0xFF, 0xFE] + account.utf16.flatMap { [UInt8($0 & 255), UInt8($0 >> 8)] })
    }
    public static func richSpo2(daysAgo: Int) -> [UInt8] { richFrame(Rich.spo2, [UInt8(truncatingIfNeeded: -daysAgo)]) }
    /// Un solo pedido trae todas las noches guardadas.
    public static func richSleep() -> [UInt8] { richFrame(Rich.sleep, [0xFF, 1]) }

    // MARK: Respuestas históricas

    /// ¿Ya llegó el último paquete de una respuesta multi-trama?
    public static func isComplete(_ frames: [[UInt8]]) -> Bool {
        guard let last = frames.last else { return false }
        if last[1] == 0xFF { return true }
        if last[0] == Cmd.steps { return last[6] > 0 && last[5] == last[6] - 1 }
        guard let head = frames.first(where: { $0[1] == 0 }), head[2] > 1 else { return false }
        return last[1] == head[2] - 1
    }

    public static func parseHR(_ frames: [[UInt8]], day: Date, calendar: Calendar) -> [Sample] {
        let base = calendar.startOfDay(for: day)
        var interval = 5, out: [Sample] = []
        for p in frames where isValid(p) && p[0] == Cmd.hrHistory {
            if p[1] == 0xFF { return [] }
            if p[1] == 0 { if (1...60).contains(p[3]) { interval = Int(p[3]) }; continue }
            let first = p[1] == 1
            let offset = first ? 0 : 9 + (Int(p[1]) - 2) * 13
            for (i, v) in p[(first ? 6 : 2)..<15].enumerated() where v > 0 && v < 255 {
                let minute = (offset + i) * interval
                if minute < 1440 { out.append(Sample(base.addingTimeInterval(Double(minute) * 60), Double(v))) }
            }
        }
        return out.sorted { $0.date < $1.date }
    }

    /// Estrés (55) y HRV (57): un valor por bloque, normalmente de 30 minutos.
    public static func parseSlots(_ frames: [[UInt8]], day: Date, calendar: Calendar) -> [Sample] {
        let base = calendar.startOfDay(for: day)
        var interval = 30, out: [Sample] = []
        for p in frames where isValid(p) {
            if p[1] == 0xFF { return [] }
            if p[1] == 0 { if p[3] > 0 { interval = Int(p[3]) }; continue }
            for (i, v) in p[2..<15].enumerated() where v > 0 && v < 255 {
                let minute = ((Int(p[1]) - 1) * 13 + i) * interval
                if minute < 1440 { out.append(Sample(base.addingTimeInterval(Double(minute) * 60), Double(v))) }
            }
        }
        return out.sorted { $0.date < $1.date }
    }

    public static func parseSteps(_ frames: [[UInt8]], calendar: Calendar) -> [StepSlot] {
        frames.compactMap { p in
            guard isValid(p), p[0] == Cmd.steps, p[1] != 0xFF, p[1] != 0xF0, p[4] < 96 else { return nil }
            var c = DateComponents()
            c.year = 2000 + unbcd(p[1]); c.month = unbcd(p[2]); c.day = unbcd(p[3])
            c.hour = Int(p[4]) / 4; c.minute = Int(p[4]) % 4 * 15
            guard (1...12).contains(c.month!), (1...31).contains(c.day!), let d = calendar.date(from: c) else { return nil }
            func u16(_ i: Int) -> Int { Int(p[i]) | Int(p[i + 1]) << 8 }
            return StepSlot(date: d, steps: u16(9), kcal: u16(7), meters: u16(11))
        }
    }

    /// Cuerpo: [día] + 24 pares (mín, máx), uno por hora.
    public static func parseSpo2(_ body: [UInt8], day: Date, calendar: Calendar) -> (max: [Sample], min: [Sample]) {
        let base = calendar.startOfDay(for: day)
        var hi: [Sample] = [], lo: [Sample] = []
        for h in 0..<24 where body.count > 2 + 2 * h {
            let d = base.addingTimeInterval(Double(h) * 3600), a = body[1 + 2 * h], b = body[2 + 2 * h]
            if (50...100).contains(b) { hi.append(Sample(d, Double(b))) }
            if (50...100).contains(a) { lo.append(Sample(d, Double(a))) }
        }
        return (hi, lo)
    }

    /// Cuerpo: N, y por noche [días atrás][?][inicio u16][fin u16] + pares (fase, minutos).
    public static func parseSleep(_ body: [UInt8], today: Date, calendar: Calendar) -> [SleepNight] {
        let map: [UInt8: SleepStage] = [2: .light, 3: .deep, 4: .rem, 5: .awake]
        guard body.count >= 8 else { return [] }
        var out: [SleepNight] = [], i = 1
        for _ in 0..<body[0] {
            guard i + 6 <= body.count else { break }
            let ago = Int(body[i])
            let start = Int(body[i + 2]) | Int(body[i + 3]) << 8, end = Int(body[i + 4]) | Int(body[i + 5]) << 8
            let duration = ((end - start) % 1440 + 1440) % 1440
            i += 6
            var segs: [SleepSegment] = [], acc = 0
            while i + 2 <= body.count, acc < duration, let stage = map[body[i]] {
                let m = Int(body[i + 1])
                if m > 0 {
                    if segs.last?.stage == stage { segs[segs.count - 1].minutes += m } else { segs.append(SleepSegment(stage, m)) }
                }
                acc += m; i += 2
            }
            guard !segs.isEmpty else { continue }
            let day = calendar.day(today, -ago)
            // Si se durmió antes de medianoche, el inicio cae en el día anterior.
            let shift = start > end ? start - 1440 : start
            out.append(SleepNight(day: day, start: day.addingTimeInterval(Double(shift) * 60), segments: segs))
        }
        return out
    }

    // MARK: Tramas en vivo

    public enum Event: Equatable, Sendable {
        case battery(percent: Int, charging: Bool)
        case heartRate(Int)
        case spo2(Int)
        case stress(Int)
        case pressure(systolic: Int, diastolic: Int)
        /// La pulsera dice que no está bien apoyada, o cortó la medición.
        case realtimeEnded(Realtime)
        /// Totales del día en vivo.
        case activityTotals(steps: Int, meters: Int)
        /// Terminó un ejercicio iniciado en la pulsera.
        case sportEnded
        /// Latido de una sesión de ejercicio activa.
        case sportTick(seconds: Int, hr: Int?)
        case newData
    }

    public static func parseEvent(_ p: [UInt8]) -> Event? {
        guard isValid(p) else { return nil }
        func u24(_ i: Int) -> Int { Int(p[i]) << 16 | Int(p[i + 1]) << 8 | Int(p[i + 2]) }
        switch p[0] {
        case Cmd.battery: return .battery(percent: Int(p[1]), charging: p[2] > 0)
        case Cmd.realtime:
            guard let t = Realtime(rawValue: p[1]) else { return nil }
            if p[2] != 0 { return .realtimeEnded(t) }
            switch t {
            case .hr: return (30...230).contains(p[3]) ? .heartRate(Int(p[3])) : nil
            case .spo2: return (50...100).contains(p[3]) ? .spo2(Int(p[3])) : nil
            case .stress: return p[3] > 0 ? .stress(Int(p[3])) : nil
            case .pressure: return p[4] > 0 && p[5] > 0 ? .pressure(systolic: Int(p[4]), diastolic: Int(p[5])) : nil
            }
        case Cmd.notify:
            switch p[1] {
            case 1, 3, 4, 0x2B, 0x2C: return .newData
            case 7: return .sportEnded
            case 0x0C: return .battery(percent: Int(p[2]), charging: p[3] > 0)
            case 0x12: return .activityTotals(steps: u24(2), meters: u24(8))
            default: return nil
            }
        case Cmd.sportTick:
            return .sportTick(seconds: Int(p[3]) << 8 | Int(p[4]), hr: (30...230).contains(p[5]) ? Int(p[5]) : nil)
        default: return nil
        }
    }
}

/// Rearma tramas del canal rico, que llegan partidas en varias notificaciones.
public struct RichAssembler: Sendable {
    private var buffer: [UInt8] = []
    public init() {}
    public mutating func reset() { buffer = [] }
    public mutating func feed(_ data: [UInt8]) -> [(type: UInt8, body: [UInt8])] {
        buffer += data
        var out: [(UInt8, [UInt8])] = []
        while let i = buffer.firstIndex(of: 0xBC) {
            buffer.removeFirst(i)
            guard buffer.count >= 6 else { return out }
            let n = Int(buffer[2]) | Int(buffer[3]) << 8
            guard buffer.count >= 6 + n else { return out }
            let body = Array(buffer[6..<6 + n])
            let crc = UInt16(buffer[4]) | UInt16(buffer[5]) << 8
            if n == 0 || crc == BandProtocol.crc16(body) {
                out.append((buffer[1], body)); buffer.removeFirst(6 + n)
            } else {
                buffer.removeFirst() // 0xBC falso: resincronizar
            }
        }
        buffer = []
        return out
    }
}

/// Característica estándar 0x2A37: bandas de pecho y sensores de brazo.
public enum HeartRateService {
    public static func parse(_ d: [UInt8]) -> (hr: Int, rr: [Double])? {
        guard d.count >= 2 else { return nil }
        let flags = d[0]; var i = 1; let hr: Int
        if flags & 1 == 1 { guard d.count >= 3 else { return nil }; hr = Int(d[1]) | Int(d[2]) << 8; i = 3 } else { hr = Int(d[1]); i = 2 }
        if flags & 8 != 0 { i += 2 }
        var rr: [Double] = []
        if flags & 16 != 0 { while i + 1 < d.count { rr.append(Double(Int(d[i]) | Int(d[i + 1]) << 8) / 1.024); i += 2 } }
        return (hr, rr)
    }
    /// rMSSD en ms, descartando saltos de más del 20 % (latidos ectópicos o artefactos).
    public static func rmssd(_ rr: [Double]) -> Double? {
        let d = zip(rr, rr.dropFirst()).filter { abs($1 - $0) < 0.2 * $0 }.map { pow($1 - $0, 2) }
        return d.count >= 20 ? sqrt(d.reduce(0, +) / Double(d.count)) : nil
    }
}
