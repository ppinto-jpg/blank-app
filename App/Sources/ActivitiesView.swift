import Charts
import MapKit
import PistaCore
import SwiftUI

struct ActivitiesView: View {
    @Environment(AppModel.self) private var model
    var body: some View {
        List {
            if model.strava?.isConnected != true { Section { NavigationLink { StravaView() } label: { Label("Conectar Strava para publicar solo", systemImage: "arrow.up.circle") } } }
            let pending = model.workouts.filter { $0.strava == .needsConfirmation }
            if !pending.isEmpty {
                Section { ForEach(pending) { w in
                    VStack(alignment: .leading, spacing: 10) {
                        NavigationLink { WorkoutDetail(id: w.id) } label: { WorkoutRow(w: w) }
                        HStack {
                            Button(model.strava?.isConnected == true ? "Publicar" : "Confirmar") { if model.strava?.isConnected == true { model.publish(w) } else { var x = w; x.strava = .none; model.save(x) } }.buttonStyle(.borderedProminent)
                            Button("No fue un entrenamiento") { model.delete(w) }.buttonStyle(.bordered)
                        }.controlSize(.small)
                    }
                } } header: { Text("¿Entrenaste?") } footer: { Text("Los deduje de tu pulso y tus pasos. En Ajustes podés hacer que se publiquen sin preguntar.") }
            }
            Section { ForEach(model.workouts.filter { $0.strava != .needsConfirmation }) { w in
                NavigationLink { WorkoutDetail(id: w.id) } label: { WorkoutRow(w: w) }.swipeActions { Button("Borrar", role: .destructive) { model.delete(w) } }
            } }
        }
        .scrollContentBackground(.hidden).background(Theme.ground).navigationTitle("Actividades")
        .overlay { if model.workouts.isEmpty { EmptyNote(icon: "figure.run", title: "Tu primer entrenamiento", text: "Empezalo desde En vivo o desde la pulsera.") } }
    }
}

struct WorkoutRow: View {
    let w: Workout
    var body: some View {
        HStack(spacing: 12) {
            Image(systemName: w.kind.symbol).font(.title3).frame(width: 32).foregroundStyle(Theme.track)
            VStack(alignment: .leading, spacing: 2) {
                Text(w.displayTitle).fontWeight(.medium)
                Text("\(Fmt.day(w.start)) · \(Format.hm(w.minutes))\(w.meters > 200 ? " · \(Fmt.km(w.meters)) km" : "")").font(.subheadline).foregroundStyle(.secondary)
            }
            Spacer(); badge
        }
    }
    @ViewBuilder private var badge: some View {
        switch w.strava {
        case .uploaded: Image(systemName: "checkmark.circle.fill").foregroundStyle(Theme.grass).accessibilityLabel("En Strava")
        case .queued: Image(systemName: "arrow.up.circle").foregroundStyle(.secondary).accessibilityLabel("En cola para Strava")
        case .failed: Image(systemName: "exclamationmark.triangle.fill").foregroundStyle(Theme.gold).accessibilityLabel("Falló la publicación")
        case .none, .needsConfirmation: EmptyView()
        }
    }
}

struct WorkoutDetail: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let id: UUID
    var body: some View {
        if let w = model.workouts.first(where: { $0.id == id }), let r = model.report { content(w, r) }
    }
    private func edit(_ w: Workout, _ f: (inout Workout) -> Void) { var x = w; f(&x); model.save(x) }

    @ViewBuilder private func content(_ w: Workout, _ r: Report) -> some View {
        let track = w.points.compactMap { p in p.lat.flatMap { a in p.lon.map { CLLocationCoordinate2D(latitude: a, longitude: $0) } } }
        let hr = thin(w.points.filter { $0.hr != nil }, 300)
        Screen(title: w.displayTitle) {
            if track.count > 5 { Map(interactionModes: []) { MapPolyline(coordinates: track).stroke(Theme.track, lineWidth: 4) }.frame(height: 220).clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous)) }
            Card(note: "\(Fmt.day(w.start)), \(Fmt.hour(w.start)) · \([.app: "grabado en la app", .band: "desde la pulsera", .detected: "detectado", .strava: "importado de Strava"][w.source]!)") {
                LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible()), GridItem(.flexible())], spacing: 14) {
                    Stat2(label: "Tiempo", value: Format.clock(w.activeSeconds))
                    if w.meters > 200 { Stat2(label: "Distancia", value: Fmt.km(w.meters), unit: "km") }
                    if let p = w.pace, w.kind != .ride { Stat2(label: "Ritmo", value: Format.clock(p), unit: "/km") }
                    if let h = w.avgHR { Stat2(label: "Pulso medio", value: Format.num(h)) }
                    if let h = w.maxHR { Stat2(label: "Pulso máx", value: Format.num(h)) }
                    Stat2(label: "Carga", value: Format.num(Heart.load(w, profile: model.profile, rest: r.restingHR ?? 60)))
                    if let k = Heart.kcal(w, profile: model.profile) { Stat2(label: "Calorías", value: Format.num(k)) }
                }
            }
            if hr.count > 3 {
                Card(title: "Pulso") {
                    Chart(hr, id: \.date) { LineMark(x: .value("Hora", $0.date), y: .value("Pulso", $0.hr!)).foregroundStyle(Theme.track).lineStyle(.init(lineWidth: 2)) }.chartYScale(domain: .automatic(includesZero: false)).frame(height: 160)
                    if let d = recovery(w) { Text("Bajaste \(d) latidos en el último minuto. Más de 25 indica buena recuperación.").font(.subheadline).foregroundStyle(.secondary) }
                }
                ZonesCard(zones: r.zones, minutes: Heart.timeInZones(w.points, rest: r.restingHR ?? 60, max: r.maxHR))
            }
            if !w.laps.isEmpty { laps(w) }
            Card(title: "Editar") {
                Picker("Tipo", selection: Binding(get: { w.kind }, set: { k in edit(w) { $0.kind = k } })) { ForEach(WorkoutKind.allCases, id: \.self) { Text($0.label).tag($0) } }
                Picker("Esfuerzo percibido", selection: Binding(get: { w.rpe ?? 0 }, set: { v in edit(w) { $0.rpe = v == 0 ? nil : v } })) { Text("Sin dato").tag(0); ForEach(1...10, id: \.self) { Text("\($0)").tag($0) } }
            }
            Card(title: "Strava") {
                switch w.strava {
                case .uploaded(let a):
                    if let a { Link("Ver en Strava", destination: URL(string: "https://www.strava.com/activities/\(a)")!) } else { Text("Publicada") }
                case .queued: Text(model.uploading ? "Publicando…" : "En cola: se publica cuando haya conexión.")
                case .failed(let e): Text(e).font(.subheadline); Button("Reintentar") { model.publish(w) }
                case .none, .needsConfirmation: Button("Publicar en Strava") { model.publish(w) }
                }
                if w.source != .strava, let f = file(w) { ShareLink("Exportar archivo TCX", item: f) }
            }
            Button("Borrar actividad", role: .destructive) { dismiss(); model.delete(w) }
        }.navigationBarTitleDisplayMode(.inline)
    }
    private func laps(_ w: Workout) -> some View {
        let cuts = [w.start] + w.laps + [w.end]
        func m(_ d: Date) -> Double { w.points.last { $0.date <= d && $0.meters != nil }?.meters ?? 0 }
        return Card(title: "Vueltas") { ForEach(0..<(cuts.count - 1), id: \.self) { i in
            HStack { Text("\(i + 1)").foregroundStyle(.secondary).frame(width: 28, alignment: .leading); Text(Format.clock(cuts[i + 1].timeIntervalSince(cuts[i]))).monospacedDigit(); Spacer(); Text("\(Int(m(cuts[i + 1]) - m(cuts[i]))) m").monospacedDigit().foregroundStyle(.secondary) }
        } }
    }
    private func thin(_ p: [TrackPoint], _ n: Int) -> [TrackPoint] { p.count <= n ? p : stride(from: 0, to: p.count, by: p.count / n + 1).map { p[$0] } }
    private func recovery(_ w: Workout) -> Int? {
        guard w.source == .app, let last = w.points.last(where: { $0.hr != nil }), let before = w.points.last(where: { $0.hr != nil && last.date.timeIntervalSince($0.date) >= 60 }), last.date.timeIntervalSince(before.date) < 75 else { return nil }
        let d = before.hr! - last.hr!; return d >= 12 ? d : nil
    }
    private func file(_ w: Workout) -> URL? {
        let u = FileManager.default.temporaryDirectory.appending(path: "pista-\(Int(w.start.timeIntervalSince1970)).tcx")
        return (try? TCX.build(w, kcal: Heart.kcal(w, profile: model.profile)).write(to: u, atomically: true, encoding: .utf8)).map { u }
    }
}
