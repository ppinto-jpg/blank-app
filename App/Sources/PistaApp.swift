import BackgroundTasks
import PistaCore
import SwiftUI

@main
struct PistaApp: App {
    @State private var model: AppModel
    @Environment(\.scenePhase) private var phase

    init() {
        // -demo peak|build|ill y -tab N: para probar sin pulsera y para las capturas del CI.
        let a = ProcessInfo.processInfo.arguments
        let demo = a.firstIndex(of: "-demo").map { a.count > $0 + 1 ? a[$0 + 1] : "peak" }
        _model = State(initialValue: AppModel(demo: demo != nil, scenario: demo.flatMap { Demo.Scenario(rawValue: $0) } ?? .peak))
    }
    var body: some Scene {
        WindowGroup { RootView().environment(model) }
            .onChange(of: phase) { _, p in
                if p == .active { Task { await model.sync(force: false); await model.flushUploads() }; model.refresh() }
                if p == .background { schedule() }
            }
            .backgroundTask(.appRefresh("app.pista.refresh")) { await model.sync(force: false); await schedule() }
    }
    @MainActor private func schedule() {
        let r = BGAppRefreshTaskRequest(identifier: "app.pista.refresh"); r.earliestBeginDate = Date().addingTimeInterval(1800)
        try? BGTaskScheduler.shared.submit(r)
    }
}
