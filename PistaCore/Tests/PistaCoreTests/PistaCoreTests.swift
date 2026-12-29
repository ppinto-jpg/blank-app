import XCTest
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
#if canImport(FoundationXML)
import FoundationXML
#endif
@testable import PistaCore

let BA: Calendar = { var c = Calendar(identifier: .gregorian); c.timeZone = TimeZone(identifier: "America/Argentina/Buenos_Aires")!; return c }()
let NOW = BA.date(from: DateComponents(year: 2026, month: 12, day: 28, hour: 10, minute: 0))!
func hex(_ s: String) -> [UInt8] { s.split(separator: " ").map { UInt8($0, radix: 16)! } }

final class ProtocolTests: XCTestCase {
    func testPackets() {
        // Tramas reales documentadas.
        XCTAssertEqual(BandProtocol.sport(.start), hex("77 01 01 00 00 00 00 00 00 00 00 00 00 00 00 79"))
        XCTAssertEqual(BandProtocol.setTime(NOW, calendar: BA).prefix(8), [1, 0x26, 0x12, 0x28, 0x10, 0, 0, 1])
        XCTAssertEqual(BandProtocol.crc16(Array("123456789".utf8)), 0x4B37)
        XCTAssertEqual(BandProtocol.richFrame(0x30), [0xBC, 0x30, 0, 0, 0xFF, 0xFF])
        let p = BandProtocol.hrHistory(day: NOW, calendar: BA), t = p[1...4].reversed().reduce(0) { $0 << 8 | UInt32($1) }
        XCTAssertEqual(t % 86400, 0, "medianoche local codificada como UTC")
    }
    func testEvents() {
        XCTAssertEqual(BandProtocol.parseEvent(hex("73 12 00 00 19 00 03 84 00 00 14 00 00 00 00 39")), .activityTotals(steps: 25, meters: 20))
        XCTAssertEqual(BandProtocol.parseEvent(BandProtocol.packet(0x69, [1, 0, 72])), .heartRate(72))
        XCTAssertNil(BandProtocol.parseEvent(BandProtocol.packet(0x69, [1, 0, 0])))
        XCTAssertEqual(BandProtocol.parseEvent(BandProtocol.packet(0x69, [1, 2, 0])), .realtimeEnded(.hr))
        XCTAssertEqual(BandProtocol.parseEvent(BandProtocol.packet(0x69, [2, 0, 70, 117, 73])), .pressure(systolic: 117, diastolic: 73))
        XCTAssertEqual(BandProtocol.parseEvent(BandProtocol.packet(0x73, [7])), .sportEnded)
        XCTAssertEqual(BandProtocol.parseEvent(BandProtocol.packet(0x78, [1, 1, 0, 0x3D, 0x6F])), .sportTick(seconds: 61, hr: 111))
        var bad = BandProtocol.packet(0x69, [1, 0, 72]); bad[15] ^= 1
        XCTAssertNil(BandProtocol.parseEvent(bad))
    }
    func testHistories() {
        var f = [BandProtocol.packet(21, [0, 24, 5])]
        f.append(BandProtocol.packet(21, [1, 0, 0, 0, 0] + [60, 61, 0, 0, 0, 0, 0, 0, 68]))
        f.append(BandProtocol.packet(21, [2, 70]))
        let s = BandProtocol.parseHR(f, day: NOW, calendar: BA), mid = BA.startOfDay(for: NOW)
        XCTAssertEqual(s.map(\.value), [60, 61, 68, 70])
        XCTAssertEqual(s.map { $0.date.timeIntervalSince(mid) / 60 }, [0, 5, 40, 45])
        // Ejemplo real: estrés 45 en el bloque 43 (21:30)
        var sub: [UInt8] = [4] + [UInt8](repeating: 0, count: 13); sub[5] = 45
        let st = BandProtocol.parseSlots([BandProtocol.packet(55, [0, 5, 30]), BandProtocol.packet(55, sub)], day: NOW, calendar: BA)
        XCTAssertEqual(st, [Sample(mid.addingTimeInterval(21.5 * 3600), 45)])
        XCTAssertEqual(BandProtocol.parseSlots([BandProtocol.packet(55, [0xFF])], day: NOW, calendar: BA), [])
        let step = BandProtocol.parseSteps([BandProtocol.packet(67, [0x26, 0x12, 0x28, 34, 0, 1, 20, 0, 0x2C, 1, 0xC8, 0])], calendar: BA)
        XCTAssertEqual(step, [StepSlot(date: mid.addingTimeInterval(8.5 * 3600), steps: 300, kcal: 20, meters: 200)])
        XCTAssertTrue(BandProtocol.isComplete([BandProtocol.packet(67, [0x26, 0x12, 0x28, 34, 0, 1])]))
    }
    func testSleepAcrossMidnightAndSpo2() {
        // Dos noches: 23:20→00:20 (despierta hoy) y 00:41→01:41 (ayer)
        let body: [UInt8] = [2, 0, 12, 0x78, 0x05, 20, 0, 2, 30, 3, 20, 5, 10, 1, 8, 41, 0, 101, 0, 2, 40, 4, 20]
        let n = BandProtocol.parseSleep(body, today: NOW, calendar: BA)
        XCTAssertEqual(n.count, 2)
        XCTAssertEqual(n[0].start, BA.startOfDay(for: NOW).addingTimeInterval(-40 * 60))
        XCTAssertEqual(n[0].end, BA.startOfDay(for: NOW).addingTimeInterval(20 * 60))
        XCTAssertEqual(n[1].asleepMinutes, 60)
        XCTAssertEqual(BandProtocol.parseSleep([5, 0, 1, 0, 0, 200, 0, 2], today: NOW, calendar: BA).count, 0)
        let o = BandProtocol.parseSpo2([0, 95, 99, 0, 0, 93, 97], day: NOW, calendar: BA)
        XCTAssertEqual(o.max.map(\.value), [99, 97]); XCTAssertEqual(o.min.map(\.value), [95, 93])
    }
    func testAssemblerSplitAndGarbage() {
        var a = RichAssembler(); let f = BandProtocol.richFrame(0x2A, [0, 95, 0xBC, 99])
        XCTAssertTrue(a.feed([0x11, 0xBC, 0x01, 0x01, 0x00, 0x00, 0x00, 0x07] + f.prefix(5)).isEmpty)
        let r = a.feed(Array(f.dropFirst(5)) + f)
        XCTAssertEqual(r.count, 2); XCTAssertEqual(r[0].body, [0, 95, 0xBC, 99])
    }
    func testChestStrap() {
        XCTAssertEqual(HeartRateService.parse([0x10, 60, 0, 4])!.rr, [1000])
        XCTAssertEqual(HeartRateService.parse([0x01, 0x2C, 0x01])!.hr, 300)
        XCTAssertEqual(HeartRateService.rmssd((0..<40).map { $0 % 2 == 0 ? 1000 : 1050 })!, 50, accuracy: 0.01)
    }
}

final class AnalysisTests: XCTestCase {
    func testDanielsTables() {
        // 5 km en 20:00 → VDOT 49,8 en las tablas publicadas
        XCTAssertEqual(VO2.vdot(meters: 5000, seconds: 1200), 49.8, accuracy: 0.2)
        XCTAssertEqual(VO2.predict(vdot: VO2.vdot(meters: 5000, seconds: 1200), meters: 10000), 41 * 60 + 30, accuracy: 15)
    }
    func testZones() {
        let z = Heart.zones(rest: 50, max: 190)
        XCTAssertEqual([z[0].low, z[4].low, z[4].high], [120, 176, 190])
        for i in z { XCTAssertEqual(Heart.zone(Double(i.low), rest: 50, max: 190), i.id); XCTAssertEqual(Heart.zone(Double(i.high), rest: 50, max: 190), i.id) }
        XCTAssertEqual(Heart.zone(80, rest: 50, max: 190), 0)
    }
    func testLoadModel() {
        let flat = TrainingLoad.series((0..<120).map { (BA.day(NOW, $0 - 119), 60) })
        XCTAssertEqual(flat.last!.formPercent, 0, accuracy: 0.1)
        let p = TrainingLoad.taper(from: flat.last!, typical: 60, race: BA.day(NOW, 20), target: 8...25, calendar: BA)!
        XCTAssertTrue((8...25).contains(p.raceForm)); XCTAssertGreaterThan(p.fitnessKept, 0.8); XCTAssertGreaterThan(p.startsInDays, 0)
        XCTAssertNil(TrainingLoad.taper(from: flat.last!, typical: 60, race: BA.day(NOW, -3), target: 8...25, calendar: BA))
    }
    func testPeakScenario() {
        let r = Analyzer.run(Demo.history(now: NOW, calendar: BA))
        print("PEAK", r.performance.score, r.performance.status, r.readiness!.score, r.vo2!.value, r.sleep!.debtMinutes, r.load.last!.formPercent)
        r.insights.forEach { print("-", $0.severity, $0.title, "|", $0.evidence, "|", $0.action) }
        XCTAssertEqual(r.performance.status, .peaking)
        XCTAssertGreaterThan(r.performance.score, 60)
        XCTAssertEqual(r.illness.level, .none)
        XCTAssertTrue((40...62).contains(r.vo2!.value))
    }
    func testIllnessScenario() {
        let r = Analyzer.run(Demo.history(now: NOW, calendar: BA, scenario: .ill))
        XCTAssertEqual(r.illness.level, .alert); XCTAssertEqual(r.performance.status, .sick)
        XCTAssertLessThanOrEqual(r.readiness!.score, 30); XCTAssertEqual(r.insights.first?.id, "ill")
    }
    /// En un ciclo normal no debería gritar "lobo".
    func testIllnessFalseAlarms() {
        let full = Demo.history(now: NOW, calendar: BA, scenario: .build); var alerts = 0, watches = 0
        for ago in 0..<60 {
            var h = full; h.now = BA.date(byAdding: .day, value: -ago, to: NOW)!
            h.hr = h.hr.filter { $0.date <= h.now }; h.nights = h.nights.filter { $0.end <= h.now }; h.hrv = h.hrv.filter { $0.date <= h.now }
            h.workouts = h.workouts.filter { $0.end <= h.now }; h.checkIns = h.checkIns.filter { $0.day <= h.now }
            let l = Analyzer.run(h).illness.level; if l == .alert { alerts += 1 } else if l == .watch { watches += 1 }
        }
        XCTAssertEqual(alerts, 0); XCTAssertLessThanOrEqual(watches, 4)
    }
    func testEmptyAndSparse() {
        let r = Analyzer.run(History(profile: Profile(), now: NOW, calendar: BA))
        XCTAssertNil(r.readiness); XCTAssertEqual(r.performance.status, .calibrating); XCTAssertEqual(r.illness.level, .unknown)
        XCTAssertFalse(r.vo2?.isPersonal ?? true)
        for d in 1...10 { _ = Analyzer.run(Demo.history(now: NOW, calendar: BA, days: d)) }
    }
    func testBatteryChargesAtNight() {
        let b = Analyzer.run(Demo.history(now: NOW.addingTimeInterval(11 * 3600), calendar: BA, scenario: .build)).battery
        let morning = b.first { BA.component(.hour, from: $0.date) == 8 }!.value
        XCTAssertGreaterThan(morning, b.first!.value); XCTAssertLessThan(b.last!.value, morning - 25)
    }
    func testRPERaisesStrength() {
        var w = Workout(kind: .strength, source: .app, start: NOW, end: NOW.addingTimeInterval(3600)); w.avgHR = 95; w.rpe = 8
        XCTAssertEqual(Heart.load(w, profile: Profile(), rest: 50), 8 * 60 / 3.5, accuracy: 0.1)
    }
    func testMarksParsing() {
        XCTAssertEqual(Format.parseMark("4:41,20")!, 281.2, accuracy: 1e-6); XCTAssertEqual(Format.parseMark("12.34"), 12.34)
        XCTAssertNil(Format.parseMark("4:xx")); XCTAssertNil(Format.parseMark("")); XCTAssertNil(Format.parseMark("4:"))
    }
}

final class DetectorTests: XCTestCase {
    func make(_ level: Double, _ mins: Int, steps: Int) -> ([Sample], [StepSlot]) {
        let s = BA.startOfDay(for: NOW).addingTimeInterval(7 * 3600)
        var hr: [Sample] = [], st: [StepSlot] = []
        for i in 0..<36 { let on = i >= 6 && i < 6 + mins / 5; hr.append(Sample(s.addingTimeInterval(Double(i) * 300), on ? level : 68)) }
        for i in 0..<12 { let on = i >= 2 && i < 2 + mins / 15; st.append(StepSlot(date: s.addingTimeInterval(Double(i) * 900), steps: on ? steps : 40, kcal: 0, meters: on ? steps : 30)) }
        return (hr, st)
    }
    func testRunDetectedOnceAndDeduped() {
        let (hr, st) = make(155, 45, steps: 2500)
        let w = ActivityDetector.detect(hr: hr, steps: st, existing: [], profile: Profile(), rest: 52, now: NOW)
        XCTAssertEqual(w.count, 1); XCTAssertEqual(w[0].kind, .run); XCTAssertEqual(w[0].minutes, 45, accuracy: 6); XCTAssertEqual(w[0].meters, 7500, accuracy: 700)
        XCTAssertEqual(w[0].strava, .needsConfirmation)
        XCTAssertTrue(ActivityDetector.detect(hr: hr, steps: st, existing: w, profile: Profile(), rest: 52, now: NOW).isEmpty)
        XCTAssertTrue(ActivityDetector.detect(hr: hr, steps: st, existing: [], ignored: [(w[0].start, w[0].end)], profile: Profile(), rest: 52, now: NOW).isEmpty)
    }
    func testBandEventQueuesUpload() {
        let (hr, st) = make(108, 30, steps: 300), end = hr[12].date
        XCTAssertTrue(ActivityDetector.detect(hr: hr, steps: st, existing: [], profile: Profile(), rest: 52, now: NOW).isEmpty)
        let w = ActivityDetector.detect(hr: hr, steps: st, existing: [], profile: Profile(), rest: 52, bandEnded: [end], now: NOW)
        XCTAssertEqual(w.count, 1); XCTAssertEqual(w[0].source, .band); XCTAssertEqual(w[0].strava, .queued)
    }
}

final class StoreTests: XCTestCase {
    func testRoundTrip() throws {
        let s = try Store(path: ":memory:"), h = Demo.history(now: NOW, calendar: BA, days: 20)
        try s.save(.hr, h.hr); try s.save(.hr, h.hr); try s.save(steps: h.steps)
        try h.nights.forEach { try s.save($0) }; try h.workouts.forEach { try s.save($0) }; try h.marks.forEach { try s.save($0) }
        try s.set("competition", h.competition); try s.set("profile", h.profile)
        let b = try s.history(profile: h.profile, now: NOW, calendar: BA)
        XCTAssertEqual(b.hr, h.hr); XCTAssertEqual(b.steps, h.steps); XCTAssertEqual(b.nights.count, h.nights.count)
        XCTAssertEqual(b.workouts.map(\.id), h.workouts.map(\.id)); XCTAssertEqual(b.competition, h.competition)
        XCTAssertEqual(s.setting("profile", Profile.self), h.profile); XCTAssertEqual(try s.lastSampleDate(), h.hr.last!.date)
        try s.delete(h.workouts[0]); XCTAssertEqual(try s.workouts().count, h.workouts.count - 1); XCTAssertEqual(try s.ignoredSpans(from: .distantPast).count, 1)
    }
}

final class StravaTests: XCTestCase {
    final class Box: @unchecked Sendable { var reqs: [URLRequest] = []; var saved: StravaCredentials?; var replies: [(String, Int)] = [] }
    func client(_ b: Box, expired: Bool = false) -> StravaClient {
        var c = StravaCredentials(clientID: "1", clientSecret: "s&s"); c.accessToken = "A"; c.refreshToken = "R"; c.expiresAt = expired ? 0 : 4e9
        return StravaClient(c, pollDelay: 1, transport: { r in b.reqs.append(r); let x = b.replies.removeFirst(); return (x.0.data(using: .utf8)!, x.1) }, save: { b.saved = $0 })
    }
    func workout(_ k: WorkoutKind = .run) -> Workout { var w = Workout(kind: k, source: .app, start: NOW, end: NOW.addingTimeInterval(600), meters: 2000); w.points = (0...60).map { TrackPoint(date: NOW.addingTimeInterval(Double($0) * 10), hr: 150, lat: -34.5, lon: -58.4, meters: Double($0) * 33.3) }; return w }

    func testUploadRefreshesPollsAndFixesType() async throws {
        let b = Box()
        b.replies = [(#"{"access_token":"B","refresh_token":"R2","expires_at":4000000000}"#, 200), (#"{"id":9,"error":null,"status":"proc","activity_id":null}"#, 201), (#"{"id":9,"error":null,"status":"ok","activity_id":77}"#, 200), ("{}", 200)]
        let id = try await client(b, expired: true).upload(workout(.strength), kcal: 100, description: "x")
        XCTAssertEqual(id, 77); XCTAssertEqual(b.saved?.refreshToken, "R2")
        XCTAssertTrue(String(data: b.reqs[0].httpBody!, encoding: .utf8)!.contains("client_secret=s%26s"))
        XCTAssertEqual(b.reqs[1].value(forHTTPHeaderField: "Authorization"), "Bearer B")
        XCTAssertEqual(b.reqs[3].httpMethod, "PUT")
    }
    func testDuplicateIsSuccessAndErrorsClassified() async throws {
        let b = Box(); b.replies = [(#"{"id":9,"error":"pista.tcx duplicate of activity 14296882","status":"e","activity_id":null}"#, 201), ("{}", 429)]
        let c = client(b); let id = try await c.upload(workout(), kcal: nil, description: ""); XCTAssertEqual(id, 14296882)
        do { _ = try await c.upload(workout(), kcal: nil, description: ""); XCTFail() } catch let e as StravaError { XCTAssertTrue(e.transient) }
    }
    func testImportSkipsOwn() async throws {
        let b = Box(); b.replies = [(#"[{"id":1,"name":"Rodaje","sport_type":"Run","start_date":"2026-12-20T10:00:00Z","moving_time":1800,"elapsed_time":1900,"distance":6000,"average_heartrate":150.5,"max_heartrate":170,"external_id":"garmin"},{"id":2,"name":"X","sport_type":"Run","start_date":"2026-12-21T10:00:00Z","moving_time":1,"elapsed_time":1,"distance":0,"external_id":"pista-1.tcx"}]"#, 200)]
        let w = try await client(b).activities(days: 90, now: NOW); XCTAssertEqual(w.count, 1); XCTAssertEqual(w[0].avgHR, 150.5)
    }
    func testAuth() throws {
        XCTAssertThrowsError(try StravaClient.code(from: URL(string: "pista://localhost?state=b&code=c&scope=activity:write")!, state: "a"))
        XCTAssertThrowsError(try StravaClient.code(from: URL(string: "pista://localhost?state=a&code=c&scope=read")!, state: "a"))
        XCTAssertEqual(try StravaClient.code(from: URL(string: "pista://localhost?state=a&code=c&scope=read,activity:write")!, state: "a"), "c")
    }
    func testTCXIsValidXMLWithLaps() throws {
        var w = workout(); w.laps = [NOW.addingTimeInterval(300)]
        let x = TCX.build(w, kcal: 120)
        XCTAssertTrue(XMLParser(data: x.data(using: .utf8)!).parse())
        XCTAssertEqual(x.components(separatedBy: "<Lap ").count, 3); XCTAssertEqual(x.components(separatedBy: "<Trackpoint>").count, 62)
    }
}
