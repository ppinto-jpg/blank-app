import UIKit
import UniformTypeIdentifiers
import UserNotifications
import WebKit

/// Muestra las pantallas de `web/` y atiende lo que iOS no le deja hacer a una página:
/// Bluetooth, GPS con la pantalla apagada, compartir archivos y guardar una copia de los datos.
final class Page: UIViewController {
    static let shared = Page()

    private(set) var web: WKWebView!
    private let band = Bluetooth()
    private let gps = Location()
    private let voice = Voice()
    private var recording = false
    private var lastBackground = Date.distantPast
    private var working = false
    private var loaded = false
    private var waiting: [() -> Void] = []

    private init() {
        super.init(nibName: nil, bundle: nil)
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(Files(), forURLScheme: Files.scheme)
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "pista")
        if let url = Bundle.main.url(forResource: "puente", withExtension: "js"), let source = try? String(contentsOf: url, encoding: .utf8) {
            config.userContentController.addUserScript(WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        if #available(iOS 17.0, *) { config.preferences.inactiveSchedulingPolicy = .none }

        web = WKWebView(frame: .zero, configuration: config)
        web.uiDelegate = self
        web.navigationDelegate = self
        web.isOpaque = false
        web.backgroundColor = .clear
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.bounces = false
        web.isInspectable = true

        band.emit = { [weak self] event in self?.send(event) }
        band.heard = { [weak self] in self?.heardInBackground() }
        gps.emit = { [weak self] event in self?.send(event) }
        web.load(URLRequest(url: home))
    }

    @available(*, unavailable) required init?(coder _: NSCoder) { fatalError() }

    private var home: URL {
        var parts = URLComponents(string: "\(Files.scheme)://app/index.html")!
        let args = UserDefaults.standard // `-demo peak -tab sueno` al abrir, para probar
        let query = ["demo", "tab"].compactMap { name in args.string(forKey: name).map { URLQueryItem(name: name, value: $0) } }
        if !query.isEmpty { parts.queryItems = query }
        return parts.url!
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor { $0.userInterfaceStyle == .dark ? UIColor(red: 0.047, green: 0.075, blue: 0.094, alpha: 1) : UIColor(red: 0.914, green: 0.929, blue: 0.941, alpha: 1) }
        web.frame = view.bounds
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(web)
        #if DEBUG
        if UserDefaults.standard.bool(forKey: "selftest") { whenLoaded { self.selfTest() } }
        #endif
    }

    // MARK: Hacia la página

    private func send(_ event: [String: Any]) {
        guard let data = try? JSONSerialization.data(withJSONObject: event), let json = String(data: data, encoding: .utf8) else { return }
        web.evaluateJavaScript("globalThis.__pista?.(\(json))", completionHandler: nil)
    }

    /// Lo que se le pide a la página antes de que cargue se pierde: corre en un documento vacío que iOS descarta.
    private func whenLoaded(_ action: @escaping () -> Void) { if loaded { action() } else { waiting.append(action) } }

    func webView(_: WKWebView, didFinish _: WKNavigation!) {
        loaded = true
        let actions = waiting
        waiting = []
        actions.forEach { $0() }
    }

    // MARK: Segundo plano

    /// La página también se congela de fondo, salvo mientras le quede un pedido nuestro sin terminar.
    /// Con un entrenamiento en curso, el pulso y el GPS mantienen viva la app; esto mantiene viva la página.
    func enteredBackground() {
        guard recording else { return }
        web.callAsyncJavaScript("await new Promise(done => { globalThis.__soltar = done; })", arguments: [:], in: nil, in: .page, completionHandler: nil)
    }

    func enteredForeground() {
        web.evaluateJavaScript("globalThis.__soltar?.(); globalThis.__soltar = null;", completionHandler: nil)
        band.reconnect()
    }

    /// La pulsera mandó algo y la app está de fondo: aprovechar para bajar lo nuevo.
    private func heardInBackground() {
        guard UIApplication.shared.applicationState == .background, !recording, Date().timeIntervalSince(lastBackground) > 15 * 60 else { return }
        syncInBackground {}
    }

    func syncInBackground(_ done: @escaping () -> Void) {
        guard !working else { return done() }
        working = true
        lastBackground = Date()
        var task = UIBackgroundTaskIdentifier.invalid
        var finished = false
        let finish = { [weak self] in
            guard !finished else { return }
            finished = true
            self?.working = false
            done()
            UIApplication.shared.endBackgroundTask(task)
        }
        task = UIApplication.shared.beginBackgroundTask(expirationHandler: finish)
        band.reconnect()
        // Si iOS acaba de abrir la app, la página puede estar cargando, y después tarda en leer los datos.
        whenLoaded { [weak self] in self?.web.callAsyncJavaScript("for (let i = 0; i < 50 && !globalThis.pistaDeFondo; i++) await new Promise(r => setTimeout(r, 200)); await globalThis.pistaDeFondo?.();",
                                arguments: [:], in: nil, in: .page) { _ in finish() } }
    }

    /// Si ya hay una ventana abierta, lo nuevo va encima: iOS ignora el pedido si no.
    private var top: UIViewController {
        var at: UIViewController = self
        while let next = at.presentedViewController, !next.isBeingDismissed { at = next }
        return at
    }

    // MARK: Archivos

    private var backup: URL { FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("pista-copia.json") }

    /// Con nombre, comparte un archivo; sin nombre, el texto.
    private func share(name: String?, text: String, reply: @escaping (Any?, String?) -> Void) {
        var item: Any = text
        if let name {
            let file = FileManager.default.temporaryDirectory.appendingPathComponent((name as NSString).lastPathComponent)
            do { try text.write(to: file, atomically: true, encoding: .utf8) } catch { return reply(nil, "NotAllowedError|\(error.localizedDescription)") }
            item = file
        }
        let sheet = UIActivityViewController(activityItems: [item], applicationActivities: nil)
        sheet.completionWithItemsHandler = { _, completed, _, _ in reply(completed, nil) }
        sheet.popoverPresentationController?.sourceView = view
        top.present(sheet, animated: true)
    }

    #if DEBUG
    /// Comprobaciones dentro del simulador: el resultado queda en Documents para que lo lea el CI.
    private func selfTest() {
        let script = """
        for (let i = 0; i < 200 && !document.querySelector('#main .card'); i++) await new Promise(r => setTimeout(r, 200));
        const out = { secure: isSecureContext, bluetooth: !!navigator.bluetooth?.getDevices, geo: !!navigator.geolocation?.watchPosition, screen: document.querySelector('#main').innerText.slice(0, 80) };
        try { out.known = (await navigator.bluetooth.getDevices()).length; } catch (e) { out.knownError = e.name + ': ' + e.message; }
        await pistaApp.save('{"prueba":"ñandú"}'); out.backup = await pistaApp.load();
        out.db = await new Promise(r => { const q = indexedDB.open('prueba', 1); q.onsuccess = () => r(true); q.onerror = () => r(String(q.error)); });
        out.modules = [...document.querySelectorAll('script')].map(s => s.src);
        return JSON.stringify(out);
        """
        web.callAsyncJavaScript(script, arguments: [:], in: nil, in: .page) { result in
            let text: String
            switch result { case .success(let value): text = value as? String ?? "?"; case .failure(let error): text = "ERROR \(error)" }
            try? text.write(to: self.backup.deletingLastPathComponent().appendingPathComponent("selftest.json"), atomically: true, encoding: .utf8)
        }
    }
    #endif
}

extension Page: WKScriptMessageHandlerWithReply {
    func userContentController(_: WKUserContentController, didReceive message: WKScriptMessage, replyHandler reply: @escaping (Any?, String?) -> Void) {
        guard let body = message.body as? [String: Any], let op = body["op"] as? String else { return reply(nil, "TypeError|Pedido inválido") }
        switch op {
        case "gps.start": gps.start(); reply(true, nil)
        case "gps.stop": gps.stop(); reply(true, nil)
        case "awake":
            recording = body["on"] as? Bool ?? false
            UIApplication.shared.isIdleTimerDisabled = recording
            reply(true, nil)
        case "share": share(name: body["name"] as? String, text: body["text"] as? String ?? "", reply: reply)
        case "say": voice.say(body["text"] as? String ?? ""); reply(true, nil)
        case "allowNotices": UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { on, _ in DispatchQueue.main.async { reply(on, nil) } }
        case "notify":
            let note = UNMutableNotificationContent()
            note.title = body["title"] as? String ?? "Pista"
            note.body = body["body"] as? String ?? ""
            note.sound = .default
            UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: body["id"] as? String ?? "aviso", content: note, trigger: nil))
            reply(true, nil)
        case "save":
            do { try (body["text"] as? String ?? "").write(to: backup, atomically: true, encoding: .utf8); reply(true, nil) } catch { reply(nil, "NotAllowedError|\(error.localizedDescription)") }
        case "load": reply((try? String(contentsOf: backup, encoding: .utf8)) ?? NSNull(), nil)
        case "copy": UIPasteboard.general.string = body["text"] as? String; reply(true, nil)
        default: band.handle(op, body, presenter: self, reply: reply)
        }
    }
}

extension Page: WKNavigationDelegate, WKUIDelegate {
    /// iOS puede cerrar la página para liberar memoria. La conexión con la pulsera queda de este lado.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { loaded = false; webView.load(URLRequest(url: home)) }

    func webView(_: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url, url.scheme != Files.scheme, url.scheme != "about", url.scheme != "blob" else { return decisionHandler(.allow) }
        UIApplication.shared.open(url)
        decisionHandler(.cancel)
    }

    func webView(_: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame _: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Listo", style: .default) { _ in completionHandler() })
        top.present(alert, animated: true)
    }

    func webView(_: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame _: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Cancelar", style: .cancel) { _ in completionHandler(false) })
        alert.addAction(UIAlertAction(title: "Sí", style: .default) { _ in completionHandler(true) })
        top.present(alert, animated: true)
    }
}

/// Entrega los archivos de `web/` que viajan dentro de la app.
final class Files: NSObject, WKURLSchemeHandler {
    static let scheme = "pista"

    func webView(_: WKWebView, start task: WKURLSchemeTask) {
        let url = task.request.url!
        let root = Bundle.main.bundleURL.appendingPathComponent("web").standardizedFileURL
        let file = root.appendingPathComponent(url.path.isEmpty || url.path == "/" ? "index.html" : url.path).standardizedFileURL
        guard file.path.hasPrefix(root.path + "/"), let data = try? Data(contentsOf: file) else {
            task.didReceive(HTTPURLResponse(url: url, statusCode: 404, httpVersion: "HTTP/1.1", headerFields: nil)!)
            return task.didFinish()
        }
        let type = UTType(filenameExtension: file.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
        let text = type.hasPrefix("text/") || type.contains("javascript")
        task.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: ["Content-Type": text ? "\(type); charset=utf-8" : type, "Content-Length": "\(data.count)", "Cache-Control": "no-store"])!)
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_: WKWebView, stop _: WKURLSchemeTask) {}
}
