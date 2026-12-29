import PistaCore
import SwiftUI

struct RootView: View {
    @Environment(AppModel.self) private var model
    @State private var tab = ProcessInfo.processInfo.arguments.firstIndex(of: "-tab").flatMap { i in Int(ProcessInfo.processInfo.arguments[i + 1]) } ?? 0
    var body: some View {
        @Bindable var model = model
        Group {
            if model.onboarded {
                TabView(selection: $tab) {
                    NavigationStack { TodayView() }.tabItem { Label("Hoy", systemImage: "sun.max") }.tag(0)
                    NavigationStack { LiveView() }.tabItem { Label("En vivo", systemImage: "waveform.path.ecg") }.tag(1)
                    NavigationStack { SleepView() }.tabItem { Label("Sueño", systemImage: "moon.zzz") }.tag(2)
                    NavigationStack { PerformanceView() }.tabItem { Label("Rendimiento", systemImage: "chart.line.uptrend.xyaxis") }.tag(3)
                    NavigationStack { ActivitiesView() }.tabItem { Label("Actividades", systemImage: "figure.run") }.tag(4)
                }
            } else { OnboardingView() }
        }
        .tint(Theme.track)
        .alert("Pista", isPresented: .init(get: { model.message != nil }, set: { if !$0 { model.message = nil } })) { Button("Listo") {} } message: { Text(model.message ?? "") }
    }
}

struct OnboardingView: View {
    @Environment(AppModel.self) private var model
    @State private var step = 0
    var body: some View {
        @Bindable var model = model
        NavigationStack {
            Group {
                if step == 0 {
                    Form {
                        Section { ProfileFields(profile: $model.profile) } header: { Text("Tus datos") } footer: { Text("Se usan para las zonas cardíacas, el VO₂ máx y las calorías. Quedan en este teléfono.") }
                    }
                    .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Seguir") { step = 1; model.band.start(); Task { await Notifier.authorize() } } } }
                } else {
                    Form { BandSection() }
                        .toolbar { ToolbarItem(placement: .confirmationAction) { Button(model.band.isPaired ? "Empezar" : "Después") { model.onboarded = true } } }
                }
            }
            .navigationTitle(step == 0 ? "Hola" : "Tu pulsera")
        }
    }
}

struct ProfileFields: View {
    @Binding var profile: Profile
    var body: some View {
        TextField("Nombre", text: $profile.name)
        Picker("Sexo (fisiológico)", selection: $profile.sex) { Text("Mujer").tag(Sex.female); Text("Varón").tag(Sex.male) }
        DatePicker("Nacimiento", selection: $profile.birthDate, in: ...Date(), displayedComponents: .date)
        LabeledContent("Altura") { HStack { TextField("cm", value: $profile.heightCm, format: .number).keyboardType(.decimalPad).multilineTextAlignment(.trailing); Text("cm") } }
        LabeledContent("Peso") { HStack { TextField("kg", value: $profile.weightKg, format: .number).keyboardType(.decimalPad).multilineTextAlignment(.trailing); Text("kg") } }
        Picker("Especialidad", selection: $profile.discipline) { ForEach(Discipline.allCases, id: \.self) { Text($0.label).tag($0) } }
    }
}

struct BandSection: View {
    @Environment(AppModel.self) private var model
    var status: String {
        switch model.band.link {
        case .off: return "Bluetooth apagado"
        case .denied: return "Falta el permiso de Bluetooth"
        case .unpaired: return "Sin vincular"
        case .searching: return "Buscando…"
        case .connecting: return "Conectando…"
        case .connected: return "Conectada"
        }
    }
    var body: some View {
        let band = model.band
        Section {
            LabeledContent("Pulsera", value: status)
            if let b = band.battery { LabeledContent("Batería", value: "\(b) %\(band.charging ? " · cargando" : "")") }
            if band.link == .connected {
                Button(band.syncing ? "Sincronizando · \(band.syncStep)" : "Sincronizar ahora") { Task { await model.sync(force: true) } }.disabled(band.syncing)
            }
            if let e = band.syncError { Text(e).font(.footnote).foregroundStyle(.secondary) }
            if band.isPaired { Button("Desvincular", role: .destructive) { band.unpair() } }
            if let s = band.strapName {
                LabeledContent(s, value: band.strapConnected ? "Conectada" : "Buscando…")
                Button("Quitar banda de pecho", role: .destructive) { band.unpairStrap() }
            }
        } footer: {
            Text("La pulsera habla con una sola app a la vez: cerrá QWatch Pro y, si no aparece, quitale el permiso de Bluetooth. Si tenés una banda de pecho, también podés vincularla: en series es bastante más precisa que la muñeca.")
        }
        Section(band.scanning ? "Buscando…" : "Dispositivos cercanos") {
            ForEach(band.found) { f in
                Button { band.pair(f) } label: {
                    HStack { Image(systemName: f.isStrap ? "heart.circle" : "applewatch.side.right"); Text(f.name).foregroundStyle(.primary); Spacer(); if f.looksLikeBand { Text("Tu pulsera").font(.caption).foregroundStyle(.secondary) } }
                }
            }
            Button(band.scanning ? "Buscando…" : "Buscar") { band.scan() }.disabled(band.scanning)
        }
    }
}
