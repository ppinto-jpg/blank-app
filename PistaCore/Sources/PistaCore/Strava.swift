import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

public enum TCX {
    static func iso(_ d: Date) -> String {
        let f = ISO8601DateFormatter(); f.formatOptions = [.withInternetDateTime]; f.timeZone = TimeZone(identifier: "UTC")
        return f.string(from: d)
    }
    static func escape(_ s: String) -> String {
        s.replacingOccurrences(of: "&", with: "&amp;").replacingOccurrences(of: "<", with: "&lt;").replacingOccurrences(of: ">", with: "&gt;")
    }
    public static func build(_ w: Workout, kcal: Double? = nil) -> String {
        let sport: String
        switch w.kind { case .run, .track: sport = "Running"; case .walk: sport = "Walking"; case .ride: sport = "Biking"; case .swim: sport = "Swimming"; default: sport = "Other" }
        var pts = w.points
        // Strava exige puntos con hora: si no hay curva, alcanza con inicio y fin.
        if pts.count < 2 { pts = [TrackPoint(date: w.start, meters: w.meters > 0 ? 0 : nil), TrackPoint(date: w.end, meters: w.meters > 0 ? w.meters : nil)] }
        let cuts = [w.start] + w.laps.filter { $0 > w.start && $0 < w.end }.sorted() + [w.end]
        var x = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<TrainingCenterDatabase xmlns=\"http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2\">\n<Activities><Activity Sport=\"\(sport)\"><Id>\(iso(w.start))</Id>\n"
        for (i, (a, b)) in zip(cuts, cuts.dropFirst()).enumerated() {
            let last = i == cuts.count - 2
            let part = pts.filter { $0.date >= a && ($0.date < b || (last && $0.date <= b)) }
            let dist: Double
            if cuts.count == 2 { dist = w.meters } else {
                let m = part.compactMap(\.meters)
                dist = max(0, (m.last ?? 0) - (pts.last { $0.date < a && $0.meters != nil }?.meters ?? m.first ?? 0))
            }
            let secs = cuts.count == 2 ? w.activeSeconds : b.timeIntervalSince(a)
            x += "<Lap StartTime=\"\(iso(a))\"><TotalTimeSeconds>\(Int(secs))</TotalTimeSeconds><DistanceMeters>\(String(format: "%.1f", dist))</DistanceMeters>"
            x += "<Calories>\(Int((kcal ?? 0) * secs / max(w.activeSeconds, 1)))</Calories><Intensity>Active</Intensity><TriggerMethod>Manual</TriggerMethod><Track>\n"
            for p in part {
                x += "<Trackpoint><Time>\(iso(p.date))</Time>"
                if let la = p.lat, let lo = p.lon { x += String(format: "<Position><LatitudeDegrees>%.7f</LatitudeDegrees><LongitudeDegrees>%.7f</LongitudeDegrees></Position>", la, lo) }
                if let e = p.alt { x += String(format: "<AltitudeMeters>%.1f</AltitudeMeters>", e) }
                if let m = p.meters { x += String(format: "<DistanceMeters>%.1f</DistanceMeters>", m) }
                if let h = p.hr { x += "<HeartRateBpm><Value>\(h)</Value></HeartRateBpm>" }
                x += "</Trackpoint>\n"
            }
            x += "</Track></Lap>\n"
        }
        return x + "<Creator xsi:type=\"Device_t\" xmlns:xsi=\"http://www.w3.org/2001/XMLSchema-instance\"><Name>H59</Name></Creator></Activity></Activities></TrainingCenterDatabase>\n"
    }
}

public struct StravaCredentials: Codable, Equatable, Sendable {
    public var clientID: String
    public var clientSecret: String
    public var accessToken: String?
    public var refreshToken: String?
    public var expiresAt: Double = 0
    public var athlete: String?
    public init(clientID: String, clientSecret: String) { self.clientID = clientID; self.clientSecret = clientSecret }
    public var isConnected: Bool { refreshToken != nil }
}

public struct StravaError: Error, LocalizedError, Equatable {
    public let message: String
    /// Conviene reintentar (sin red, límite de uso, caída del servidor).
    public let transient: Bool
    public var errorDescription: String? { message }
}

public actor StravaClient {
    public typealias Transport = @Sendable (URLRequest) async throws -> (Data, Int)
    /// Strava anunció que la base pasa a api-v3.strava.com desde el 4/1/2027; por eso es configurable.
    public static let defaultBase = "https://www.strava.com/api/v3"
    public static let redirect = "pista://localhost"
    public static let scope = "read,activity:read_all,activity:write"

    private var cred: StravaCredentials
    private let base: String
    private let save: @Sendable (StravaCredentials) -> Void
    private let transport: Transport
    private let pollDelay: UInt64

    public init(_ cred: StravaCredentials, base: String = StravaClient.defaultBase, pollDelay: UInt64 = 1_500_000_000, transport: Transport? = nil, save: @escaping @Sendable (StravaCredentials) -> Void) {
        self.cred = cred; self.base = base; self.save = save; self.pollDelay = pollDelay
        self.transport = transport ?? StravaClient.network
    }
    static let network: Transport = { req in
        do {
            let (d, r) = try await URLSession.shared.data(for: req)
            return (d, (r as? HTTPURLResponse)?.statusCode ?? 0)
        } catch { throw StravaError(message: "Sin conexión con Strava", transient: true) }
    }

    public static func authorizeURL(clientID: String, state: String) -> URL {
        var c = URLComponents(string: "https://www.strava.com/oauth/mobile/authorize")!
        c.queryItems = [.init(name: "client_id", value: clientID), .init(name: "redirect_uri", value: redirect), .init(name: "response_type", value: "code"),
                        .init(name: "approval_prompt", value: "auto"), .init(name: "scope", value: scope), .init(name: "state", value: state)]
        return c.url!
    }
    /// Valida el regreso del login y devuelve el código.
    public static func code(from url: URL, state: String) throws -> String {
        let q = Dictionary((URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []).map { ($0.name, $0.value ?? "") }, uniquingKeysWith: { a, _ in a })
        guard q["state"] == state else { throw StravaError(message: "La respuesta de Strava no coincide con el pedido", transient: false) }
        guard let code = q["code"], !code.isEmpty else { throw StravaError(message: "No se autorizó el acceso", transient: false) }
        guard (q["scope"] ?? "").contains("activity:write") else { throw StravaError(message: "Falta el permiso para subir actividades: dejá todas las casillas marcadas", transient: false) }
        return code
    }

    // MARK: Tokens

    private struct Token: Decodable {
        struct Athlete: Decodable { let firstname: String? }
        let access_token: String, refresh_token: String, expires_at: Double, athlete: Athlete?
    }
    private func form(_ url: String, _ v: [String: String]) -> URLRequest {
        var r = URLRequest(url: URL(string: url)!); r.httpMethod = "POST"
        var ok = CharacterSet.alphanumerics; ok.insert(charactersIn: "-._~")
        r.httpBody = v.map { "\($0)=\($1.addingPercentEncoding(withAllowedCharacters: ok)!)" }.sorted().joined(separator: "&").data(using: .utf8)
        r.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        return r
    }
    private func token(_ extra: [String: String]) async throws {
        let v = ["client_id": cred.clientID, "client_secret": cred.clientSecret].merging(extra) { $1 }
        let t: Token = try decode(await check(transport(form("https://www.strava.com/oauth/token", v))))
        cred.accessToken = t.access_token; cred.refreshToken = t.refresh_token; cred.expiresAt = t.expires_at
        if let n = t.athlete?.firstname { cred.athlete = n }
        save(cred) // el refresh token rota: hay que guardarlo siempre
    }
    public func exchange(code: String) async throws { try await token(["code": code, "grant_type": "authorization_code"]) }

    private func authorized(_ path: String, method: String = "GET") async throws -> URLRequest {
        guard let refresh = cred.refreshToken else { throw StravaError(message: "Conectá Strava en Ajustes", transient: false) }
        if cred.accessToken == nil || cred.expiresAt < Date().timeIntervalSince1970 + 120 {
            try await token(["refresh_token": refresh, "grant_type": "refresh_token"])
        }
        var r = URLRequest(url: URL(string: base + path)!); r.httpMethod = method
        r.setValue("Bearer \(cred.accessToken!)", forHTTPHeaderField: "Authorization")
        return r
    }
    private func check(_ r: (Data, Int)) throws -> Data {
        switch r.1 {
        case 200..<300: return r.0
        case 401: throw StravaError(message: "Strava rechazó las credenciales: volvé a conectar", transient: false)
        case 403: throw StravaError(message: "Strava no permite la operación (¿suscripción o permisos?)", transient: false)
        case 429: throw StravaError(message: "Límite de uso de Strava: se reintenta más tarde", transient: true)
        case 500...: throw StravaError(message: "Strava no responde", transient: true)
        default:
            let e = (try? JSONSerialization.jsonObject(with: r.0)) as? [String: Any]
            throw StravaError(message: e?["error"] as? String ?? e?["message"] as? String ?? "Error \(r.1) de Strava", transient: false)
        }
    }
    private func decode<T: Decodable>(_ d: Data) throws -> T {
        do { return try JSONDecoder().decode(T.self, from: d) } catch { throw StravaError(message: "Respuesta inesperada de Strava", transient: false) }
    }

    // MARK: Subida

    private struct Upload: Decodable { let id: Int64?, error: String?, status: String?, activity_id: Int64? }

    static func multipart(_ fields: [(String, String)], file: Data, filename: String, boundary: String) -> Data {
        var d = Data()
        func s(_ t: String) { d.append(t.data(using: .utf8)!) }
        for (k, v) in fields { s("--\(boundary)\r\nContent-Disposition: form-data; name=\"\(k)\"\r\n\r\n\(v)\r\n") }
        s("--\(boundary)\r\nContent-Disposition: form-data; name=\"file\"; filename=\"\(filename)\"\r\nContent-Type: application/octet-stream\r\n\r\n")
        d.append(file); s("\r\n--\(boundary)--\r\n")
        return d
    }

    /// Sube y espera a que Strava procese. Un duplicado cuenta como éxito, así reintentar es seguro.
    public func upload(_ w: Workout, kcal: Double?, description: String) async throws -> Int64? {
        let boundary = "pista-\(UUID().uuidString)", id = "pista-\(w.id.uuidString)"
        var r = try await authorized("/uploads", method: "POST")
        r.setValue("multipart/form-data; boundary=\(boundary)", forHTTPHeaderField: "Content-Type")
        r.httpBody = StravaClient.multipart([("data_type", "tcx"), ("external_id", id), ("name", w.displayTitle), ("description", description), ("trainer", "0")],
                                            file: TCX.build(w, kcal: kcal).data(using: .utf8)!, filename: id + ".tcx", boundary: boundary)
        var u: Upload = try decode(check(await transport(r)))
        for _ in 0..<20 {
            if let e = u.error, !e.isEmpty {
                if e.lowercased().contains("duplicate") { return StravaClient.duplicateID(e) }
                throw StravaError(message: e, transient: false)
            }
            if let a = u.activity_id {
                await fixType(a, w.kind)
                return a
            }
            guard let uid = u.id else { throw StravaError(message: "Respuesta inesperada de Strava", transient: false) }
            try await Task.sleep(nanoseconds: pollDelay)
            u = try decode(check(await transport(try await authorized("/uploads/\(uid)"))))
        }
        throw StravaError(message: "Strava sigue procesando la actividad", transient: true)
    }
    /// "… duplicate of activity 123" o "duplicate of <a href='/activities/123'>".
    static func duplicateID(_ s: String) -> Int64? {
        guard let r = s.range(of: "duplicate", options: .caseInsensitive) else { return nil }
        return s[r.upperBound...].split { !$0.isNumber }.compactMap { Int64($0) }.max()
    }
    /// TCX no conoce "fuerza" ni "técnica": se corrige después. Si falla, la actividad igual quedó subida.
    private func fixType(_ id: Int64, _ k: WorkoutKind) async {
        guard ![.run, .track, .ride, .walk, .swim].contains(k), var r = try? await authorized("/activities/\(id)", method: "PUT") else { return }
        r.setValue("application/json", forHTTPHeaderField: "Content-Type")
        r.httpBody = try? JSONSerialization.data(withJSONObject: ["sport_type": k.stravaType])
        _ = try? await transport(r)
    }

    // MARK: Importación

    private struct Activity: Decodable {
        let id: Int64, name: String, sport_type: String?, start_date: String, moving_time: Double, elapsed_time: Double
        let distance: Double, average_heartrate: Double?, max_heartrate: Double?, external_id: String?
    }
    /// Actividades de los últimos `days` días: arman el baseline desde el primer día.
    public func activities(days: Int, now: Date = Date()) async throws -> [Workout] {
        let after = Int(now.timeIntervalSince1970) - days * 86400, iso = ISO8601DateFormatter()
        var out: [Workout] = []
        for page in 1...10 {
            let list: [Activity] = try decode(check(await transport(try await authorized("/athlete/activities?after=\(after)&per_page=100&page=\(page)"))))
            for a in list where !(a.external_id ?? "").hasPrefix("pista-") {
                guard let start = iso.date(from: a.start_date) else { continue }
                var w = Workout(kind: WorkoutKind(stravaType: a.sport_type ?? ""), source: .strava, start: start, end: start.addingTimeInterval(a.elapsed_time), activeSeconds: a.moving_time, meters: a.distance)
                w.title = a.name; w.avgHR = a.average_heartrate; w.maxHR = a.max_heartrate; w.strava = .uploaded(activityID: a.id)
                out.append(w)
            }
            if list.count < 100 { break }
        }
        return out
    }
}
