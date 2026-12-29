import Charts
import PistaCore
import SwiftUI

struct TodayView: View {
    @Environment(AppModel.self) private var model
    @State private var settings = false
    @State private var checkIn = false

    var body: some View {
        Screen(title: model.profile.name.isEmpty ? "Hoy" : "Hola, \(model.profile.name)") {
            if let r = model.report {
                hero(r)
                if r.illness.level >= .watch { IllnessCard(illness: r.illness) }
                if !model.checkIns.contains(where: { Calendar.current.isDateInToday($0.day) }) {
                    Button { checkIn = true } label: {
                        Card { HStack { VStack(alignment: .leading) { Text("¿Cómo amaneciste?").font(.headline); Text("10 segundos. Afina la preparación y el aviso de enfermedad.").font(.subheadline).foregroundStyle(.secondary) }; Spacer(); Image(systemName: "chevron.right").foregroundStyle(.secondary) } }
                    }.buttonStyle(.plain)
                }
                let list = r.insights.filter { $0.id != "ill" }
                if !list.isEmpty { Card(title: "Para tener en cuenta") { ForEach(list) { InsightRow(insight: $0); if $0.id != list.last?.id { Divider() } } } }
                vitals(r)
                if r.battery.count > 6 { BatteryCard(series: r.battery) }
                if !r.stressToday.isEmpty { StressCard(samples: r.stressToday) }
                if let c = r.cycle { Card(title: "Ciclo") { HStack { Stat2(label: "Día", value: "\(c.day)"); Stat2(label: "Fase", value: c.phase ?? "–") } } }
                Text("Pista orienta tu entrenamiento. No es un dispositivo médico ni reemplaza una consulta.").font(.caption).foregroundStyle(.secondary).padding(.top, 4)
            } else { ProgressView().padding(80) }
        }
        .toolbar {
            ToolbarItem(placement: .topBarLeading) { syncBadge }
            ToolbarItem(placement: .topBarTrailing) { Button { settings = true } label: { Image(systemName: "gearshape") }.accessibilityLabel("Ajustes") }
        }
        .refreshable { await model.sync(force: true); model.refresh() }
        .sheet(isPresented: $settings) { SettingsView() }
        .sheet(isPresented: $checkIn) { CheckInView().presentationDetents([.large]) }
    }

    private var syncBadge: some View {
        HStack(spacing: 5) {
            if model.band.syncing { ProgressView().controlSize(.small) }
            else { Image(systemName: model.band.link == .connected ? "checkmark.circle" : "applewatch.slash") }
            if let b = model.band.battery { Text("\(b) %").monospacedDigit() }
        }.font(.footnote).foregroundStyle(.secondary).accessibilityLabel(model.band.link == .connected ? "Pulsera conectada" : "Pulsera desconectada")
    }

    @ViewBuilder private func hero(_ r: Report) -> some View {
        let battery = r.battery.last?.value
        Card {
            TrackGauge(lanes: [.init(id: "Preparación", value: r.readiness.map { Double($0.score) }, color: Theme.track),
                               .init(id: "Sueño", value: r.sleep.map { Double($0.score) }, color: Theme.sky),
                               .init(id: "Batería", value: battery, color: Theme.grass)]) {
                VStack(spacing: 0) {
                    Text(r.readiness.map { "\($0.score)" } ?? "–").font(.system(size: 58, weight: .bold)).monospacedDigit()
                    Text("preparación").font(.subheadline).foregroundStyle(.secondary)
                }
            }
            HStack {
                key("Preparación", r.readiness.map { "\($0.score)" }, Theme.track); Spacer()
                key("Sueño", r.sleep.map { "\($0.score)" }, Theme.sky); Spacer()
                key("Batería", battery.map { "\(Int($0))" }, Theme.grass)
            }
            if let x = r.readiness {
                VStack(alignment: .leading, spacing: 3) { Text(x.title).font(.title3.weight(.semibold)); Text(x.advice).foregroundStyle(.secondary) }.fixedSize(horizontal: false, vertical: true)
                DisclosureGroup("De dónde sale") { VStack(spacing: 12) { ForEach(x.components) { ComponentRow(c: $0) } }.padding(.top, 10) }.font(.subheadline)
            } else { Text("Dormí con la pulsera puesta y mañana vas a tener tu primera preparación.").foregroundStyle(.secondary) }
        }
    }
    private func key(_ n: String, _ v: String?, _ c: Color) -> some View {
        HStack(spacing: 6) { Circle().fill(c).frame(width: 9, height: 9); Text(n).foregroundStyle(.secondary); Text(v ?? "–").fontWeight(.semibold).monospacedDigit() }.font(.subheadline)
    }

    @ViewBuilder private func vitals(_ r: Report) -> some View {
        let t = r.today
        Card(title: "Mediciones", note: "Tocá una para ver la evolución.") {
            LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 16) {
                link(.restingHR) { Stat2(label: "Pulso en reposo", value: t.restingHR.map { Format.num($0) } ?? "–", unit: "lpm", detail: r.rhrDeviation.map { "normal \(Format.num($0.baseline))" }) }
                link(.hrv) { Stat2(label: "HRV nocturna", value: t.hrv.map { Format.num($0) } ?? "–", unit: "ms", detail: r.hrvDeviation.map { "normal \(Format.num($0.baseline))" }) }
                link(.spo2) { Stat2(label: "SpO₂ nocturna", value: t.spo2.map { Format.num($0) } ?? "–", unit: "%", detail: t.spo2Low.map { "mínima \(Format.num($0)) %" }) }
                link(.stress) { Stat2(label: "Estrés", value: t.stress.map { Format.num($0) } ?? "–", detail: t.stress.map { StressBand($0).label }) }
                link(.steps) { Stat2(label: "Pasos", value: max(t.steps, model.band.stepsToday ?? 0).formatted(), detail: "\(Format.num(Double(t.meters) / 1000, 1)) km") }
                link(.kcal) { Stat2(label: "Calorías activas", value: Format.num(t.activeKcal), unit: "kcal", detail: "\(Format.num(t.activeMinutes)) min intensos") }
            }
        }
    }
    private func link<V: View>(_ m: Metric, @ViewBuilder _ v: () -> V) -> some View { NavigationLink { MetricView(metric: m) } label: { v() }.buttonStyle(.plain) }
}

struct IllnessCard: View {
    let illness: Illness
    var body: some View {
        let s = Theme.severity(illness.level == .alert ? .alert : .warning)
        Card {
            HStack(spacing: 10) { Image(systemName: s.1).foregroundStyle(s.0).font(.title2); Text(illness.title).font(.title3.weight(.semibold)) }
            VStack(alignment: .leading, spacing: 5) { ForEach(illness.signs, id: \.self) { Text($0) } }.font(.subheadline)
            ForEach(illness.context, id: \.self) { Text($0).font(.subheadline).foregroundStyle(.secondary) }
            Text(illness.level == .alert ? "Hoy no entrenes fuerte: líquidos, comida y a dormir temprano. Con fiebre, dolor de pecho o falta de aire, consultá." : "Bajá la intensidad hoy. Si mañana sigue igual, descansá.").font(.subheadline.weight(.medium))
        }.overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).strokeBorder(s.0, lineWidth: 1.5))
    }
}

struct BatteryCard: View {
    let series: [Sample]
    var body: some View {
        let hi = series.map(\.value).max() ?? 0, lo = series.map(\.value).min() ?? 0
        Card(title: "Batería corporal", note: "Se carga durmiendo y en calma; se gasta con esfuerzo y estrés.") {
            Chart(series, id: \.date) {
                AreaMark(x: .value("Hora", $0.date), y: .value("Batería", $0.value)).foregroundStyle(Theme.grass.opacity(0.15))
                LineMark(x: .value("Hora", $0.date), y: .value("Batería", $0.value)).foregroundStyle(Theme.grass).lineStyle(.init(lineWidth: 2))
            }.chartYScale(domain: 0...100).frame(height: 130)
            HStack { Stat2(label: "Ahora", value: "\(Int(series.last?.value ?? 0))"); Stat2(label: "Máxima", value: "\(Int(hi))"); Stat2(label: "Mínima", value: "\(Int(lo))") }
        }
    }
}

struct StressCard: View {
    let samples: [Sample]
    var body: some View {
        let n = Double(samples.count)
        Card(title: "Estrés de hoy", note: "Promedio \(Int(samples.map(\.value).reduce(0, +) / n)) · un valor cada media hora") {
            Chart(samples, id: \.date) { BarMark(x: .value("Hora", $0.date, unit: .minute), y: .value("Estrés", $0.value), width: 4).foregroundStyle(color(StressBand($0.value))).cornerRadius(2) }
                .chartYScale(domain: 0...100).chartYAxis { AxisMarks(values: [0, 30, 60, 80, 100]) }.frame(height: 130)
            ForEach(StressBand.allCases, id: \.self) { b in
                let share = Double(samples.filter { StressBand($0.value) == b }.count) / n
                HStack { Circle().fill(color(b)).frame(width: 9, height: 9); Text(b.label); Spacer(); Text("\(Int((share * 100).rounded())) %").monospacedDigit().foregroundStyle(.secondary) }.font(.subheadline)
            }
        }
    }
    private func color(_ b: StressBand) -> Color { [Theme.sky, Theme.grass, Theme.gold, Theme.track][b.rawValue] }
}

struct CheckInView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var c = CheckIn(day: Calendar.current.startOfDay(for: Date()))
    var body: some View {
        NavigationStack {
            Form {
                scale("Energía", $c.energy, "Agotada", "Con todo"); scale("Dolor muscular", $c.soreness, "Nada", "Mucho"); scale("Ánimo", $c.mood, "Bajo", "Muy bueno")
                Section {
                    Toggle("Síntomas (garganta, congestión, fiebre, malestar)", isOn: $c.symptoms)
                    Toggle("Alcohol anoche", isOn: $c.alcohol)
                    if model.profile.tracksCycle { Toggle("Hoy empezó el período", isOn: $c.periodStart) }
                }
            }
            .navigationTitle("Esta mañana").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancelar") { dismiss() } }; ToolbarItem(placement: .confirmationAction) { Button("Guardar") { model.save(c); dismiss() } } }
        }
    }
    private func scale(_ t: String, _ v: Binding<Int>, _ a: String, _ b: String) -> some View {
        Section(t) { Picker(t, selection: v) { ForEach(1...5, id: \.self) { Text("\($0)").tag($0) } }.pickerStyle(.segmented); HStack { Text(a); Spacer(); Text(b) }.font(.caption).foregroundStyle(.secondary) }
    }
}

enum Metric: String, CaseIterable {
    case restingHR, hrv, spo2, stress, steps, kcal
    var title: String { ["Pulso en reposo", "HRV nocturna", "SpO₂ nocturna", "Estrés", "Pasos", "Calorías activas"][Metric.allCases.firstIndex(of: self)!] }
    var help: String {
        switch self {
        case .restingHR: return "La media hora más baja mientras dormís. Baja con el fitness; sube con fatiga, calor, alcohol o enfermedad."
        case .hrv: return "Variación entre latidos. Compará siempre contra vos misma: más alta que tu normal suele indicar buena recuperación."
        case .spo2: return "Oxígeno en sangre. Lo habitual es 95–100 %. Una lectura baja aislada suele ser la pulsera floja."
        case .stress: return "Lo calcula la pulsera a partir de la HRV. Menos de 30 es calma; más de 60, activación."
        case .steps: return "Total del día."
        case .kcal: return "Estimadas con tu pulso, peso, edad y sexo durante la actividad intensa."
        }
    }
    func value(_ d: DayMetrics) -> Double? {
        switch self {
        case .restingHR: return d.restingHR
        case .hrv: return d.hrv
        case .spo2: return d.spo2
        case .stress: return d.stress
        case .steps: return d.steps > 0 ? Double(d.steps) : nil
        case .kcal: return d.activeKcal > 0 ? d.activeKcal : nil
        }
    }
    var isTotal: Bool { self == .steps || self == .kcal }
}

struct MetricView: View {
    @Environment(AppModel.self) private var model
    let metric: Metric
    @State private var range = 30
    @State private var picked: Date?
    var body: some View {
        let data = (model.report?.days.suffix(range) ?? []).compactMap { d in metric.value(d).map { Sample(d.day, $0) } }
        let mean = data.isEmpty ? 0 : data.map(\.value).reduce(0, +) / Double(data.count)
        let sel = picked.flatMap { p in data.min { abs($0.date.timeIntervalSince(p)) < abs($1.date.timeIntervalSince(p)) } }
        Screen(title: metric.title) {
            Picker("Período", selection: $range) { Text("7 días").tag(7); Text("30 días").tag(30); Text("90 días").tag(90) }.pickerStyle(.segmented)
            Card {
                if data.count < 2 { EmptyNote(icon: "chart.xyaxis.line", title: "Todavía hay pocos datos", text: "Usá la pulsera unos días, también de noche.") } else {
                    HStack {
                        Stat2(label: sel.map { Fmt.day($0.date) } ?? "Último", value: Format.num((sel ?? data.last!).value))
                        Stat2(label: "Promedio", value: Format.num(mean))
                        Stat2(label: "Rango", value: "\(Format.num(data.map(\.value).min()!))–\(Format.num(data.map(\.value).max()!))")
                    }
                    Chart {
                        ForEach(data, id: \.date) { s in
                            if metric.isTotal { BarMark(x: .value("Día", s.date, unit: .day), y: .value(metric.title, s.value)).foregroundStyle(Theme.sky).cornerRadius(3) }
                            else {
                                LineMark(x: .value("Día", s.date, unit: .day), y: .value(metric.title, s.value)).foregroundStyle(Theme.sky).lineStyle(.init(lineWidth: 2))
                                if range <= 30 { PointMark(x: .value("Día", s.date, unit: .day), y: .value(metric.title, s.value)).foregroundStyle(Theme.sky).symbolSize(28) }
                            }
                        }
                        RuleMark(y: .value("Promedio", mean)).foregroundStyle(.secondary).lineStyle(.init(lineWidth: 1, dash: [4, 4]))
                        if let sel { RuleMark(x: .value("Día", sel.date, unit: .day)).foregroundStyle(.secondary.opacity(0.5)) }
                    }
                    .chartYScale(domain: .automatic(includesZero: metric.isTotal)).chartXSelection(value: $picked).frame(height: 240)
                }
            }
            Card { Text(metric.help).font(.subheadline) }
        }.navigationBarTitleDisplayMode(.inline)
    }
}
