import BackgroundTasks
import UIKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    static let refreshID = "app.pista.refresh"

    func application(_ app: UIApplication, didFinishLaunchingWithOptions _: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        BGTaskScheduler.shared.register(forTaskWithIdentifier: Self.refreshID, using: .main) { task in
            Self.schedule()
            var open = true
            let finish = { (ok: Bool) in if open { open = false; task.setTaskCompleted(success: ok) } }
            task.expirationHandler = { finish(false) }
            Page.shared.syncInBackground { finish(true) }
        }
        // Se crea acá, y no con la ventana: iOS puede abrir la app de fondo cuando aparece la pulsera.
        _ = Page.shared
        return true
    }

    /// Pide a iOS un rato de fondo. Cuándo lo da, lo decide iOS.
    static func schedule() {
        let request = BGAppRefreshTaskRequest(identifier: refreshID)
        request.earliestBeginDate = Date(timeIntervalSinceNow: 30 * 60)
        try? BGTaskScheduler.shared.submit(request)
    }
}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo _: UISceneSession, options _: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        let window = UIWindow(windowScene: scene)
        window.rootViewController = Page.shared
        window.makeKeyAndVisible()
        self.window = window
    }

    func sceneDidEnterBackground(_: UIScene) { AppDelegate.schedule(); Page.shared.enteredBackground() }
    func sceneWillEnterForeground(_: UIScene) { Page.shared.enteredForeground() }
}
