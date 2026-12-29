import AuthenticationServices
import Foundation
import PistaCore
import Security
import UIKit
import UserNotifications

enum Keychain {
    private static func query(_ k: String) -> [String: Any] { [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "app.pista", kSecAttrAccount as String: k] }
    static func save<T: Encodable>(_ k: String, _ v: T?) {
        SecItemDelete(query(k) as CFDictionary)
        guard let v, let d = try? JSONEncoder().encode(v) else { return }
        var q = query(k); q[kSecValueData as String] = d
        // Legible con el teléfono bloqueado, para subir en segundo plano.
        q[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        SecItemAdd(q as CFDictionary, nil)
    }
    static func load<T: Decodable>(_ k: String, _: T.Type) -> T? {
        var q = query(k); q[kSecReturnData as String] = true
        var r: AnyObject?
        guard SecItemCopyMatching(q as CFDictionary, &r) == errSecSuccess, let d = r as? Data else { return nil }
        return try? JSONDecoder().decode(T.self, from: d)
    }
}

@MainActor
final class StravaLogin: NSObject, ASWebAuthenticationPresentationContextProviding {
    private var session: ASWebAuthenticationSession?
    func run(clientID: String) async throws -> String {
        let state = UUID().uuidString
        let url: URL = try await withCheckedThrowingContinuation { k in
            let s = ASWebAuthenticationSession(url: StravaClient.authorizeURL(clientID: clientID, state: state), callbackURLScheme: "pista") { u, e in
                if let u { k.resume(returning: u) } else { k.resume(throwing: e ?? StravaError(message: "Login cancelado", transient: false)) }
            }
            s.presentationContextProvider = self
            session = s
            if !s.start() { k.resume(throwing: StravaError(message: "No se pudo abrir Strava", transient: false)) }
        }
        return try StravaClient.code(from: url, state: state)
    }
    nonisolated func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        MainActor.assumeIsolated {
            UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.keyWindow }.first ?? ASPresentationAnchor()
        }
    }
}

enum Notifier {
    static func authorize() async { _ = try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) }
    /// Una sola vez por clave: evita repetir el mismo aviso en cada sincronización.
    static func once(_ key: String, title: String, body: String) {
        var seen = UserDefaults.standard.stringArray(forKey: "notified") ?? []
        guard !seen.contains(key) else { return }
        seen.append(key); UserDefaults.standard.set(Array(seen.suffix(60)), forKey: "notified")
        let c = UNMutableNotificationContent(); c.title = title; c.body = body; c.sound = .default
        UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: key, content: c, trigger: nil))
    }
}
