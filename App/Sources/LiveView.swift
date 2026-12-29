import Charts
import PistaCore
import SwiftUI

struct LiveView: View {
    @Environment(AppModel.self) private var model
    @State private var choosing = false
    var body: some View {
        ZStack { if model.recorder.phase == .idle { monitor } else { WorkoutLiveView() } }
            .onAppear { if model.band.link == .connected { model.band.startLive() } }
            .onDisappear { if model.recorder.phase == .idle, !model.isDemo { model.band.stopLive() } }
            .onChange(of: model.recorder.phase) { _, p in if p == .idle, model.band.link == .connected { model.band.startLive() } }
            .onChange(of: model.band.link) { _, l in if l == .connected { model.band.startLive() } }
    }
    private var monitor: some View {
        Screen(title: "En vivo") {
            Card {
                HeartNow(zones: model.report?.zones ?? [])
                HeartTrace(samples: model.band.liveTrace, zones: model.report?.zones ?? [])
            }
            Button { choosing = true } label: { Label("Empezar entrenamiento", systemImage: "play.fill").font(.headline).frame(maxWidth: .infinity).padding(.vertical, 8) }
                .buttonStyle(.borderedProminent).buttonBorderShape(.roundedRectangle(radius: 14))
            Card(title: "Medir ahora", note: "Quedate quieta, con la pulsera firme y a un dedo de la muñeca.") {
                measure(.spo2, "Oxígeno", "lungs", "%"); Divider(); measure(.pressure, "Presión", "heart.text.square", "mmHg"); Divider(); measure(.stress, "Estrés", "brain.head.profile", "")
                Text("La presión es una estimación óptica: sirve para ver tendencias, no para diagnosticar.").font(.caption).foregroundStyle(.secondary)
            }
            ZonesCard(zones: model.report?.zones ?? [], minutes: nil)
        }
        .confirmationDialog("¿Qué vas a hacer?", isPresented: $choosing, titleVisibility: .visible) { ForEach(WorkoutKind.allCases, id: \.self) { k in Button(k.label) { model.startWorkout(k) } } }
    }
    private func measure(_ m: SpotReading.Metric, _ name: String, _ icon: String, _ unit: String) -> some View {
        let last = model.spots.last { $0.metric == m }
        return HStack {
            Image(systemName: icon).frame(width: 28).foregroundStyle(.secondary)
            VStack(alignment: .leading) {
                Text(name)
                if let l = last { Text(l.date.formatted(.relative(presentation: .named))).font(.caption).foregroundStyle(.secondary) }
            }
            Spacer()
            if let l = last { Text("\(Format.num(l.value))\(l.value2.map { "/" + Format.num($0) } ?? "") \(unit)").fontWeight(.semibold).monospacedDigit() }
            if model.band.measuring == m { ProgressView().frame(width: 60) }
            else { Button("Medir") { Task { await model.measure(m) } }.buttonStyle(.bordered).disabled(model.band.link != .connected || model.band.measuring != nil || model.band.syncing) }
        }
    }
}

struct HeartNow: View {
    @Environment(AppModel.self) private var model
    let zones: [HRZone]
    var body: some View {
        let b = model.band, hr = b.liveHR, z = hr.flatMap { h in zones.last { h >= $0.low } }
        HStack(alignment: .center) {
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Text(hr.map(String.init) ?? "–").font(.system(size: 76, weight: .bold)).monospacedDigit().contentTransition(.numericText())
                Text("lpm").foregroundStyle(.secondary)
            }
            Spacer()
            if let z { VStack(alignment: .trailing) { Text("Zona \(z.id)").font(.title3.weight(.semibold)); Text(z.name).foregroundStyle(.secondary) } }
            else if hr != nil { Text("Debajo de Z1").foregroundStyle(.secondary) }
        }
        if let v = b.strapHRV, b.strapConnected { Text("HRV en vivo (banda de pecho): \(Format.num(v)) ms").font(.subheadline).foregroundStyle(.secondary) }
        if hr == nil {
            Text(b.link != .connected && !b.strapConnected ? "Acercá la pulsera para conectarla." : b.badContact ? "No hace buen contacto: ajustala un poco más arriba de la muñeca." : "Buscando tu pulso…").font(.subheadline).foregroundStyle(.secondary)
        }
    }
}

struct HeartTrace: View {
    let samples: [Sample], zones: [HRZone]
    var body: some View {
        let v = samples.map(\.value), lo = (v.min() ?? 50) - 8, hi = (v.max() ?? 120) + 8
        Chart {
            ForEach(zones.filter { Double($0.high) > lo && Double($0.low) < hi }) { z in
                RectangleMark(yStart: .value("", max(Double(z.low), lo)), yEnd: .value("", min(Double(z.high) + 1, hi))).foregroundStyle(Theme.zone(z.id).opacity(0.22))
                    .annotation(position: .overlay, alignment: .topLeading) { Text("Z\(z.id)").font(.caption2).foregroundStyle(.secondary).padding(.leading, 3) }
            }
            ForEach(samples, id: \.date) { LineMark(x: .value("Hora", $0.date), y: .value("Pulso", $0.value)).foregroundStyle(Theme.track).lineStyle(.init(lineWidth: 2)) }
        }
        .chartYScale(domain: lo...hi).chartXAxis { AxisMarks(values: .automatic(desiredCount: 4)) { AxisGridLine(); AxisValueLabel(format: .dateTime.hour().minute()) } }
        .frame(height: 170).accessibilityLabel("Pulso de los últimos 5 minutos")
    }
}

struct ZonesCard: View {
    let zones: [HRZone]
    let minutes: [Double]?
    var body: some View {
        let total = max(minutes?.reduce(0, +) ?? 1, 0.1)
        Card(title: minutes == nil ? "Tus zonas cardíacas" : "Tiempo en zonas", note: minutes == nil ? "Calculadas con tu pulso en reposo y tu máximo." : nil) {
            ForEach(zones.reversed()) { z in
                HStack(spacing: 10) {
                    RoundedRectangle(cornerRadius: 3).fill(Theme.zone(z.id)).frame(width: 6, height: 34)
                    VStack(alignment: .leading, spacing: 1) { Text("Z\(z.id) \(z.name)").font(.subheadline.weight(.medium)); Text(minutes == nil ? z.purpose : "\(z.low)–\(z.high) lpm").font(.caption).foregroundStyle(.secondary) }
                    Spacer(minLength: 8)
                    if let m = minutes?[z.id] {
                        GeometryReader { g in Capsule().fill(Theme.zone(z.id)).frame(width: max(2, g.size.width * m / total), height: 8).frame(maxHeight: .infinity) }.frame(width: 90, height: 20)
                        Text(Format.hm(m)).font(.subheadline).monospacedDigit().frame(width: 74, alignment: .trailing)
                    } else { Text("\(z.low)–\(z.high)").monospacedDigit() }
                }.accessibilityElement(children: .combine)
            }
        }
    }
}

struct WorkoutLiveView: View {
    @Environment(AppModel.self) private var model
    @State private var ending = false
    @State private var rpe = 5.0
    var body: some View {
        let r = model.recorder, w = r.workout
        TimelineView(.periodic(from: .now, by: 1)) { t in
            Screen(title: w?.kind.label ?? "") {
                Card {
                    Text(Format.clock(r.elapsed(at: t.date))).font(.system(size: 62, weight: .bold)).monospacedDigit()
                    if w?.kind.usesGPS == true {
                        HStack { Stat2(label: "Distancia", value: Fmt.km(w?.meters ?? 0), unit: "km"); Stat2(label: "Ritmo", value: Fmt.pace(r.currentPace), unit: "/km"); Stat2(label: "Vuelta \((w?.laps.count ?? 0) + 1)", value: Format.clock(max(0, t.date.timeIntervalSince(r.lapStart))), detail: "\(Int((w?.meters ?? 0) - r.lapMeters)) m") }
                        if r.locationDenied { Text("Sin permiso de ubicación: se graba sólo el pulso.").font(.footnote).foregroundStyle(.secondary) }
                        else if r.gpsAccuracy == nil || r.gpsAccuracy! > 25 { Text("Buscando señal GPS…").font(.footnote).foregroundStyle(.secondary) }
                    }
                }
                Card { HeartNow(zones: model.report?.zones ?? []); HeartTrace(samples: model.band.liveTrace, zones: model.report?.zones ?? []) }
                HStack(spacing: 12) {
                    big(r.phase == .running ? "Pausa" : "Seguir", r.phase == .running ? "pause.fill" : "play.fill") { r.phase == .running ? r.pause() : r.resume() }
                    big("Vuelta", "flag") { r.lap() }.disabled(r.phase != .running)
                    big("Terminar", "stop.fill") { r.pause(); ending = true }
                }
            }
        }
        .sheet(isPresented: $ending) {
            NavigationStack {
                VStack(alignment: .leading, spacing: 18) {
                    Text("¿Qué tan duro fue?").font(.title2.weight(.semibold))
                    Text("\(Int(rpe)) · \(["Muy suave", "Suave", "Cómodo", "Algo duro", "Exigente", "Duro", "Duro", "Muy duro", "Casi máximo", "Máximo"][Int(rpe) - 1])").font(.title3)
                    Slider(value: $rpe, in: 1...10, step: 1).accessibilityLabel("Esfuerzo percibido")
                    Text("En series, saltos y fuerza el pulso no muestra toda la carga: este número la corrige.").font(.subheadline).foregroundStyle(.secondary)
                    Button { ending = false; model.finishWorkout(rpe: Int(rpe)) } label: { Text(model.strava?.isConnected == true ? "Guardar y publicar en Strava" : "Guardar").font(.headline).frame(maxWidth: .infinity).padding(.vertical, 6) }.buttonStyle(.borderedProminent)
                    Button("Seguir entrenando") { ending = false; r.resume() }.frame(maxWidth: .infinity)
                    Button("Descartar", role: .destructive) { ending = false; model.discardWorkout() }.frame(maxWidth: .infinity)
                    Spacer()
                }.padding(20)
            }.presentationDetents([.medium, .large]).interactiveDismissDisabled()
        }
    }
    private func big(_ t: String, _ i: String, _ a: @escaping () -> Void) -> some View {
        Button(action: a) { VStack(spacing: 6) { Image(systemName: i).font(.title2); Text(t).font(.subheadline) }.frame(maxWidth: .infinity).padding(.vertical, 12) }.buttonStyle(.bordered).buttonBorderShape(.roundedRectangle(radius: 16))
    }
}
