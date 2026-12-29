import CoreBluetooth
import Foundation
import Observation
import PistaCore

/// Conexión con la pulsera H59 y, opcionalmente, con una banda de pecho estándar.
/// CoreBluetooth trabaja en la cola principal, por eso los delegados pueden asumir MainActor.
@MainActor @Observable
final class BandManager: NSObject {
    enum Link: Equatable { case off, denied, unpaired, searching, connecting, connected }
    struct Found: Identifiable, Equatable { let id: UUID; let name: String; let rssi: Int; let isStrap: Bool }

    private(set) var link: Link = .unpaired
    private(set) var found: [Found] = []
    private(set) var scanning = false
    private(set) var battery: Int?
    private(set) var charging = false
    private(set) var syncing = false
    private(set) var syncStep = ""
    private(set) var syncError: String?
    private(set) var liveHR: Int?
    private(set) var liveHRDate: Date?
    private(set) var liveTrace: [Sample] = []
    private(set) var badContact = false
    private(set) var liveOn = false
    private(set) var strapName: String?
    private(set) var strapConnected = false
    private(set) var strapHRV: Double?
    private(set) var measuring: SpotReading.Metric?
    private(set) var stepsToday: Int?

    /// Eventos para el resto de la app.
    @ObservationIgnored var onHeartRate: ((Int, Date) -> Void)?
    @ObservationIgnored var onEvent: ((BandProtocol.Event) -> Void)?
    @ObservationIgnored var onReady: (() -> Void)?

    @ObservationIgnored private var central: CBCentralManager!
    @ObservationIgnored private var peripherals: [UUID: CBPeripheral] = [:]
    @ObservationIgnored private var band: CBPeripheral?
    @ObservationIgnored private var strap: CBPeripheral?
    @ObservationIgnored private var write: CBCharacteristic?
    @ObservationIgnored private var richWrite: CBCharacteristic?
    @ObservationIgnored private var notifyReady = false
    @ObservationIgnored private var richReady = false
    @ObservationIgnored private var loggedIn = false
    @ObservationIgnored private var frames: [[UInt8]] = []
    @ObservationIgnored private var collecting: UInt8?
    @ObservationIgnored private var assembler = RichAssembler()
    @ObservationIgnored private var richReply: (type: UInt8, body: [UInt8])?
    @ObservationIgnored private var spot: [BandProtocol.Event] = []
    @ObservationIgnored private var spotType: BandProtocol.Realtime?
    @ObservationIgnored private var liveTask: Task<Void, Never>?
    @ObservationIgnored private var rr: [Double] = []
    @ObservationIgnored private var strapDate = Date.distantPast
    @ObservationIgnored private var logLines: [String] = []

    private let defaults = UserDefaults.standard
    private var bandID: UUID? {
        get { defaults.string(forKey: "bandID").flatMap(UUID.init) }
        set { defaults.set(newValue?.uuidString, forKey: "bandID") }
    }
    private var strapID: UUID? {
        get { defaults.string(forKey: "strapID").flatMap(UUID.init) }
        set { defaults.set(newValue?.uuidString, forKey: "strapID") }
    }
    var isPaired: Bool { bandID != nil }
    /// Lo pide el canal que trae sueño y SpO₂. Es el usuario de QWatch Pro; con otro nombre también suele andar.
    var account: String {
        get { defaults.string(forKey: "bandAccount") ?? "pista" }
        set { defaults.set(newValue, forKey: "bandAccount"); loggedIn = false }
    }

    private static let command = CBUUID(string: BandProtocol.commandService), rich = CBUUID(string: BandProtocol.richService)
    private static let heartService = CBUUID(string: "180D"), heartChar = CBUUID(string: "2A37")

    func start() {
        guard central == nil else { return }
        central = CBCentralManager(delegate: self, queue: .main, options: [CBCentralManagerOptionRestoreIdentifierKey: "app.pista.central"])
    }

    // MARK: Vincular

    func scan() {
        start(); found = []
        guard central.state == .poweredOn else { return }
        scanning = true
        // Si ya está conectada a otra app del teléfono no se anuncia: la buscamos entre las conectadas.
        for p in central.retrieveConnectedPeripherals(withServices: [Self.command, Self.rich]) { add(p, rssi: 0, strap: false) }
        for p in central.retrieveConnectedPeripherals(withServices: [Self.heartService]) { add(p, rssi: 0, strap: true) }
        central.scanForPeripherals(withServices: nil)
        Task { try? await Task.sleep(for: .seconds(20)); stopScan() }
    }
    func stopScan() { if scanning { central.stopScan(); scanning = false } }
    private func add(_ p: CBPeripheral, rssi: Int, strap: Bool) {
        guard let name = p.name, !name.isEmpty, !found.contains(where: { $0.id == p.identifier }) else { return }
        peripherals[p.identifier] = p
        found.append(Found(id: p.identifier, name: name, rssi: rssi, isStrap: strap))
        found.sort { ($0.looksLikeBand ? 1 : 0, $0.rssi) > ($1.looksLikeBand ? 1 : 0, $1.rssi) }
    }
    func pair(_ f: Found) {
        guard let p = peripherals[f.id] else { return }
        stopScan()
        if f.isStrap { strapID = f.id; strapName = f.name; connectStrap(p) } else { bandID = f.id; connectBand(p) }
    }
    func unpair() {
        stopLive()
        if let band { central.cancelPeripheralConnection(band) }
        bandID = nil; band = nil; resetLink(); link = .unpaired
    }
    func unpairStrap() {
        if let strap { central.cancelPeripheralConnection(strap) }
        strapID = nil; strap = nil; strapName = nil; strapConnected = false
    }

    private func connectBand(_ p: CBPeripheral) {
        band = p; p.delegate = self; peripherals[p.identifier] = p
        if p.state == .connected { link = .connecting; p.discoverServices(nil) }
        else { link = .searching; central.connect(p) } // sin vencimiento: iOS reconecta solo cuando aparece
    }
    private func connectStrap(_ p: CBPeripheral) {
        strap = p; p.delegate = self; peripherals[p.identifier] = p; strapName = p.name ?? strapName
        if p.state == .connected { p.discoverServices([Self.heartService]) } else { central.connect(p) }
    }
    private func reconnect() {
        if let id = bandID, let p = band ?? central.retrievePeripherals(withIdentifiers: [id]).first { connectBand(p) } else { link = .unpaired }
        if let id = strapID, let p = strap ?? central.retrievePeripherals(withIdentifiers: [id]).first { connectStrap(p) }
    }
    private func resetLink() {
        write = nil; richWrite = nil; notifyReady = false; richReady = false; loggedIn = false
        assembler.reset(); badContact = false
    }

    // MARK: Pedidos

    struct NotConnected: LocalizedError { var errorDescription: String? { "La pulsera no está conectada" } }

    private func send(_ bytes: [UInt8], to c: CBCharacteristic?) throws {
        guard let band, let c, band.state == .connected else { throw NotConnected() }
        log("→", bytes)
        band.writeValue(Data(bytes), for: c, type: c.properties.contains(.writeWithoutResponse) ? .withoutResponse : .withResponse)
    }
    /// Junta las tramas de respuesta hasta la última, o hasta que se corta el flujo.
    private func request(_ packet: [UInt8], timeout: Double = 4) async throws -> [[UInt8]] {
        frames = []; collecting = packet[0]
        defer { collecting = nil }
        try send(packet, to: write)
        let limit = Date().addingTimeInterval(timeout); var count = 0, quiet = Date()
        while Date() < limit {
            try await Task.sleep(for: .milliseconds(40))
            if BandProtocol.isComplete(frames) { break }
            if frames.count != count { count = frames.count; quiet = Date() }
            if count > 0, Date().timeIntervalSince(quiet) > 1.2 { break }
        }
        return frames
    }
    private func richRequest(_ frame: [UInt8], timeout: Double = 5) async throws -> [UInt8]? {
        guard richReady else { return nil }
        if !loggedIn {
            try send(BandProtocol.richLogin(account: account), to: richWrite); try await Task.sleep(for: .milliseconds(400))
            try send(BandProtocol.richFrame(BandProtocol.Rich.initialize), to: richWrite); try await Task.sleep(for: .milliseconds(400))
            loggedIn = true
        }
        richReply = nil
        try send(frame, to: richWrite)
        let limit = Date().addingTimeInterval(timeout)
        while Date() < limit {
            try await Task.sleep(for: .milliseconds(50))
            if let r = richReply, r.type == frame[1], r.body.count > 3 { return r.body }
        }
        return nil
    }

    /// Descarga lo que falta. Devuelve si pudo completar.
    @discardableResult
    func sync(into store: Store, calendar cal: Calendar = .current) async -> Bool {
        guard link == .connected, !syncing, measuring == nil else { return false }
        syncing = true; syncError = nil
        defer { syncing = false; syncStep = "" }
        do {
            let now = Date()
            let last = (try? store.lastSampleDate()) ?? nil
            let days = min(max(last.map { cal.days(from: $0, to: now) } ?? 7, 0), 7)
            syncStep = "Poniendo en hora"
            _ = try await request(BandProtocol.setTime(now, calendar: cal), timeout: 1.5)
            _ = try await request(BandProtocol.packet(BandProtocol.Cmd.battery), timeout: 1.5)
            // Medición automática: pulso cada 5 min, estrés, HRV y SpO₂.
            for p in [BandProtocol.hrLogging(minutes: 5), BandProtocol.autoMonitor(BandProtocol.Cmd.stressAuto), BandProtocol.autoMonitor(BandProtocol.Cmd.hrvAuto), BandProtocol.autoMonitor(BandProtocol.Cmd.spo2Auto)] {
                try send(p, to: write); try await Task.sleep(for: .milliseconds(150))
            }
            func past(_ s: [Sample]) -> [Sample] { s.filter { $0.date <= now.addingTimeInterval(300) } }
            var received = 0
            for d in 0...days {
                let day = cal.day(now, -d); syncStep = d == 0 ? "Datos de hoy" : "Hace \(d) día\(d == 1 ? "" : "s")"
                let hr = past(BandProtocol.parseHR(try await request(BandProtocol.hrHistory(day: day, calendar: cal)), day: day, calendar: cal))
                try store.save(.hr, hr); received += hr.count
                try store.save(steps: BandProtocol.parseSteps(try await request(BandProtocol.steps(daysAgo: d)), calendar: cal))
                try store.save(.stress, past(BandProtocol.parseSlots(try await request(BandProtocol.stressHistory(daysAgo: d)), day: day, calendar: cal)))
                try store.save(.hrv, past(BandProtocol.parseSlots(try await request(BandProtocol.hrvHistory(daysAgo: d)), day: day, calendar: cal)))
                if let b = try await richRequest(BandProtocol.richSpo2(daysAgo: d)) {
                    let o = BandProtocol.parseSpo2(b, day: day, calendar: cal)
                    try store.save(.spo2, past(o.max)); try store.save(.spo2min, past(o.min))
                }
            }
            syncStep = "Sueño"
            if let b = try await richRequest(BandProtocol.richSleep()) {
                for n in BandProtocol.parseSleep(b, today: now, calendar: cal) where n.end <= now.addingTimeInterval(600) { try store.save(n) }
            }
            if received == 0, days >= 1 { syncError = "La pulsera respondió sin datos de pulso. Usala un rato y volvé a probar." }
            defaults.set(now, forKey: "lastSync")
            return true
        } catch { syncError = error.localizedDescription; return false }
    }
    var lastSync: Date? { defaults.object(forKey: "lastSync") as? Date }

    // MARK: En vivo

    /// Pulso continuo. La pulsera corta sola cada tanto: si deja de mandar, se vuelve a pedir.
    func startLive() {
        guard !liveOn else { return }
        liveOn = true; liveTrace = []
        liveTask = Task { [weak self] in
            var asked = Date.distantPast
            while !Task.isCancelled {
                guard let self else { return }
                if self.link == .connected, !self.syncing, self.measuring == nil {
                    let quiet = Date().timeIntervalSince(self.liveHRDate ?? .distantPast) > 6
                    if quiet, Date().timeIntervalSince(asked) > 8 { asked = Date(); try? self.send(BandProtocol.startRealtime(.hr), to: self.write) }
                }
                if let d = self.liveHRDate, Date().timeIntervalSince(d) > 15 { self.liveHR = nil }
                try? await Task.sleep(for: .seconds(1))
            }
        }
    }
    func stopLive() {
        guard liveOn else { return }
        liveOn = false; liveTask?.cancel(); liveTask = nil; liveHR = nil; badContact = false
        try? send(BandProtocol.stopRealtime(.hr), to: write)
    }
    func sport(_ a: BandProtocol.SportAction) { try? send(BandProtocol.sport(a), to: write) }

    func measure(_ m: SpotReading.Metric) async -> SpotReading? {
        guard link == .connected, measuring == nil, !syncing else { return nil }
        let t: BandProtocol.Realtime = [.hr: .hr, .spo2: .spo2, .pressure: .pressure, .stress: .stress][m]!
        measuring = m; spotType = t; spot = []
        let wasLive = liveOn; if wasLive { stopLive() }
        defer { measuring = nil; spotType = nil; if wasLive { startLive() } }
        try? send(BandProtocol.startRealtime(t), to: write)
        let limit = Date().addingTimeInterval(m == .pressure ? 60 : 40), want = m == .pressure ? 3 : 5
        while Date() < limit, spot.count < want, link == .connected { try? await Task.sleep(for: .milliseconds(200)) }
        try? send(BandProtocol.stopRealtime(t), to: write)
        func mid(_ v: [Int]) -> Double? { v.isEmpty ? nil : Double(v.sorted()[v.count / 2]) }
        let a = mid(spot.compactMap { switch $0 { case .heartRate(let v), .spo2(let v), .stress(let v), .pressure(let v, _): return v; default: return nil } })
        let b = mid(spot.compactMap { if case .pressure(_, let v) = $0 { return v } else { return nil } })
        return a.map { SpotReading(date: Date(), metric: m, value: $0, value2: b) }
    }

    private func receive(hr: Int, from isStrap: Bool) {
        let now = Date()
        if isStrap { strapDate = now } else if now.timeIntervalSince(strapDate) < 5 { return } // la banda de pecho manda
        liveHR = hr; liveHRDate = now; badContact = false
        liveTrace.append(Sample(now, Double(hr)))
        liveTrace.removeAll { now.timeIntervalSince($0.date) > 300 }
        onHeartRate?(hr, now)
    }

    fileprivate func handle(_ bytes: [UInt8]) {
        log("←", bytes)
        if bytes.first == collecting { frames.append(bytes) }
        guard let e = BandProtocol.parseEvent(bytes) else { return }
        switch e {
        case .battery(let p, let c): if (0...100).contains(p) { battery = p; charging = c }
        case .heartRate(let v):
            if spotType == .hr { spot.append(e) }
            if liveOn { receive(hr: v, from: false) }
        case .spo2: if spotType == .spo2 { spot.append(e) }
        case .stress: if spotType == .stress { spot.append(e) }
        case .pressure: if spotType == .pressure { spot.append(e) }
        case .realtimeEnded(let t): if t == .hr, liveOn { badContact = true }
        case .activityTotals(let s, _): stepsToday = s
        case .sportTick(_, let hr): if let hr { receive(hr: hr, from: false) }
        case .sportEnded, .newData: break
        }
        onEvent?(e)
    }

    // MARK: Diagnóstico

    private func log(_ dir: String, _ b: [UInt8]) {
        let t = Date().formatted(.dateTime.hour().minute().second())
        logLines.append("\(t) \(dir) \(b.map { String(format: "%02x", $0) }.joined(separator: " "))")
        if logLines.count > 3000 { logLines.removeFirst(500) }
    }
    /// Tramas crudas, para decodificar funciones nuevas (por ejemplo el registro nativo de deportes).
    var diagnosticText: String { (["Pista · registro del protocolo H59", "→ teléfono   ← pulsera", ""] + logLines).joined(separator: "\n") }

    func loadDemo() { link = .connected; battery = 64; stepsToday = 3120
        let now = Date(); liveTrace = (0..<150).map { Sample(now.addingTimeInterval(Double($0 - 150) * 2), 142 + 14 * sin(Double($0) / 16) + 3 * sin(Double($0) / 3)) }
        liveHR = 149; liveHRDate = now; liveOn = true }
}

extension BandManager.Found { var looksLikeBand: Bool { name.uppercased().hasPrefix("H59") } }

extension BandManager: CBCentralManagerDelegate, CBPeripheralDelegate {
    nonisolated func centralManagerDidUpdateState(_ c: CBCentralManager) {
        MainActor.assumeIsolated {
            switch c.state {
            case .poweredOn: reconnect()
            case .unauthorized: link = .denied
            default: resetLink(); link = .off
            }
        }
    }
    nonisolated func centralManager(_ c: CBCentralManager, willRestoreState s: [String: Any]) {
        MainActor.assumeIsolated {
            for p in s[CBCentralManagerRestoredStatePeripheralsKey] as? [CBPeripheral] ?? [] {
                peripherals[p.identifier] = p; p.delegate = self
                if p.identifier == bandID { band = p } else if p.identifier == strapID { strap = p }
            }
        }
    }
    nonisolated func centralManager(_ c: CBCentralManager, didDiscover p: CBPeripheral, advertisementData a: [String: Any], rssi: NSNumber) {
        MainActor.assumeIsolated {
            let s = a[CBAdvertisementDataServiceUUIDsKey] as? [CBUUID] ?? []
            add(p, rssi: rssi.intValue, strap: s.contains(Self.heartService) && !(p.name ?? "").uppercased().hasPrefix("H59"))
        }
    }
    nonisolated func centralManager(_ c: CBCentralManager, didConnect p: CBPeripheral) {
        MainActor.assumeIsolated {
            if p.identifier == bandID { link = .connecting; p.discoverServices(nil) } else { p.discoverServices([Self.heartService]) }
        }
    }
    nonisolated func centralManager(_ c: CBCentralManager, didFailToConnect p: CBPeripheral, error: Error?) {
        MainActor.assumeIsolated { lost(p) }
    }
    nonisolated func centralManager(_ c: CBCentralManager, didDisconnectPeripheral p: CBPeripheral, error: Error?) {
        MainActor.assumeIsolated { lost(p) }
    }
    private func lost(_ p: CBPeripheral) {
        if p.identifier == bandID { resetLink(); link = .searching; central.connect(p) }
        else if p.identifier == strapID { strapConnected = false; central.connect(p) }
    }
    nonisolated func peripheral(_ p: CBPeripheral, didDiscoverServices error: Error?) {
        for s in p.services ?? [] { p.discoverCharacteristics(nil, for: s) }
    }
    nonisolated func peripheral(_ p: CBPeripheral, didDiscoverCharacteristicsFor s: CBService, error: Error?) {
        MainActor.assumeIsolated {
            for c in s.characteristics ?? [] {
                switch c.uuid {
                case CBUUID(string: BandProtocol.commandWrite): write = c
                case CBUUID(string: BandProtocol.richWrite): richWrite = c
                case CBUUID(string: BandProtocol.commandNotify), CBUUID(string: BandProtocol.richNotify): p.setNotifyValue(true, for: c)
                case Self.heartChar where p.identifier == strapID: p.setNotifyValue(true, for: c)
                default: break
                }
            }
        }
    }
    nonisolated func peripheral(_ p: CBPeripheral, didUpdateNotificationStateFor c: CBCharacteristic, error: Error?) {
        MainActor.assumeIsolated {
            guard error == nil, c.isNotifying else { return }
            switch c.uuid {
            case CBUUID(string: BandProtocol.commandNotify): notifyReady = true
            case CBUUID(string: BandProtocol.richNotify): richReady = true
            case Self.heartChar: strapConnected = true
            default: break
            }
            if p.identifier == bandID, notifyReady, write != nil, link != .connected {
                link = .connected
                // Un segundo para que termine de aparecer el canal de sueño y SpO₂.
                Task { try? await Task.sleep(for: .seconds(1)); if link == .connected { onReady?() } }
            }
        }
    }
    nonisolated func peripheral(_ p: CBPeripheral, didUpdateValueFor c: CBCharacteristic, error: Error?) {
        guard let d = c.value else { return }
        let bytes = [UInt8](d), id = c.uuid
        MainActor.assumeIsolated {
            switch id {
            case CBUUID(string: BandProtocol.commandNotify): handle(bytes)
            case CBUUID(string: BandProtocol.richNotify):
                log("⇐", bytes)
                for f in assembler.feed(bytes) where f.body.count >= (richReply?.body.count ?? 0) || f.type != richReply?.type { richReply = f }
            case Self.heartChar:
                guard let h = HeartRateService.parse(bytes), (30...230).contains(h.hr) else { return }
                rr = Array((rr + h.rr).suffix(120)); strapHRV = HeartRateService.rmssd(rr)
                receive(hr: h.hr, from: true)
            default: break
            }
        }
    }
}
