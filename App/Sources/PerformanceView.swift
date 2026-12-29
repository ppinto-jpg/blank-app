import Charts
import PistaCore
import SwiftUI

struct PerformanceView: View {
    @Environment(AppModel.self) private var model
    @State private var addMark = false
    @State private var editRace = false
    var body: some View {
        Screen(title: "Rendimiento") {
            if let r = model.report {
                hero(r); race(r); load(r); vo2(r)
                if r.weekZones.dropFirst().reduce(0, +) > 0 { ZonesCard(zones: r.zones, minutes: r.weekZones) }
                marks
            }
        }
        .sheet(isPresented: $addMark) { MarkEditor() }.sheet(isPresented: $editRace) { RaceEditor() }
    }
    private func hero(_ r: Report) -> some View {
        let p = r.performance
        return Card {
            HStack(alignment: .firstTextBaseline, spacing: 12) {
                Text("\(p.score)").font(.system(size: 64, weight: .bold)).monospacedDigit()
                VStack(alignment: .leading) { Text(p.status.label).font(.title2.weight(.semibold)); Text(p.score == 50 ? "igual a tu baseline" : "\(abs(p.score - 50)) puntos \(p.score > 50 ? "sobre" : "bajo") tu baseline").foregroundStyle(.secondary) }
            }
            Text(p.status.explanation).font(.subheadline).fixedSize(horizontal: false, vertical: true)
            if r.performanceTrend.count > 3 {
                Chart {
                    RuleMark(y: .value("Baseline", 50)).foregroundStyle(.secondary).lineStyle(.init(lineWidth: 1, dash: [4, 4])).annotation(position: .top, alignment: .leading) { Text("baseline").font(.caption2).foregroundStyle(.secondary) }
                    ForEach(r.performanceTrend, id: \.date) { LineMark(x: .value("Día", $0.date), y: .value("Rendimiento", $0.value)).foregroundStyle(Theme.track).lineStyle(.init(lineWidth: 2)) }
                    if let l = r.performanceTrend.last { PointMark(x: .value("Día", l.date), y: .value("Rendimiento", l.value)).foregroundStyle(Theme.track).symbolSize(70) }
                }.chartYScale(domain: 0...100).frame(height: 150)
            }
            VStack(spacing: 13) { ForEach(p.components) { ComponentRow(c: $0, reference: 50) } }
        }
    }
    @ViewBuilder private func race(_ r: Report) -> some View {
        if let c = model.competition {
            let n = Calendar.current.days(from: Date(), to: c.date)
            Card(title: c.name, note: n > 0 ? "Faltan \(n) días" : n == 0 ? "Es hoy" : "Ya pasó") {
                if let t = r.taper {
                    let target = model.profile.discipline.targetForm
                    let past = Array(r.load.suffix(21))
                    Chart {
                        RectangleMark(yStart: .value("", target.lowerBound), yEnd: .value("", target.upperBound)).foregroundStyle(Theme.grass.opacity(0.16))
                        ForEach(past) { LineMark(x: .value("Día", $0.day), y: .value("Forma", $0.formPercent), series: .value("", "real")).foregroundStyle(Theme.sky).lineStyle(.init(lineWidth: 2)) }
                        ForEach(t.projection) { LineMark(x: .value("Día", $0.day), y: .value("Forma", $0.formPercent), series: .value("", "plan")).foregroundStyle(Theme.sky).lineStyle(.init(lineWidth: 2, dash: [5, 4])) }
                        RuleMark(x: .value("Día", c.date)).foregroundStyle(Theme.track).annotation(position: .top, alignment: .trailing) { Text("competencia").font(.caption2) }
                    }.frame(height: 160)
                    Text("Forma en % de tu fitness. Banda verde: rango ideal para \(model.profile.discipline.label.lowercased()). Punteado: con la descarga sugerida.").font(.caption).foregroundStyle(.secondary)
                    if let i = r.insights.first(where: { $0.id == "taper" }) { InsightRow(insight: i) }
                } else if n > 1 { Text("Con unas semanas de datos te voy a decir cuándo empezar la puesta a punto.").font(.subheadline).foregroundStyle(.secondary) }
                Button("Cambiar competencia") { editRace = true }.font(.subheadline)
            }
        } else { Card(title: "Tu próxima competencia", note: "Cargá la fecha y te calculo cuándo empezar a descargar para llegar en pico.") { Button("Agregar competencia") { editRace = true } } }
    }
    @ViewBuilder private func load(_ r: Report) -> some View {
        let d = Array(r.load.suffix(90)), l = r.load.last!
        Card(title: "Fitness y fatiga", note: "Fitness: carga de 6 semanas. Fatiga: carga de 7 días. Cuando la fatiga cae por debajo, aparece la forma.") {
            Chart {
                ForEach(d) { LineMark(x: .value("Día", $0.day), y: .value("Carga", $0.fitness), series: .value("Serie", "Fitness")).foregroundStyle(by: .value("Serie", "Fitness")).lineStyle(.init(lineWidth: 2.5)) }
                ForEach(d) { LineMark(x: .value("Día", $0.day), y: .value("Carga", $0.fatigue), series: .value("Serie", "Fatiga")).foregroundStyle(by: .value("Serie", "Fatiga")).lineStyle(.init(lineWidth: 1.5)) }
            }.chartForegroundStyleScale(["Fitness": Theme.sky, "Fatiga": Theme.track]).frame(height: 180)
            HStack { Stat2(label: "Fitness", value: Format.num(l.fitness)); Stat2(label: "Fatiga", value: Format.num(l.fatigue)); Stat2(label: "Forma", value: Format.signed(l.formPercent), unit: "%") }
            HStack { Stat2(label: "Fatiga / fitness", value: l.ratio.map { Format.num($0, 2) } ?? "–", detail: "cómodo: 0,8 a 1,3"); Stat2(label: "Monotonía", value: r.monotony.map { Format.num($0, 1) } ?? "–", detail: "ideal: menos de 2") }
        }
    }
    @ViewBuilder private func vo2(_ r: Report) -> some View {
        if let v = r.vo2 {
            Card(title: "VO₂ máx", note: v.isPersonal ? "Estimado con tus carreras, tu pulso y tu perfil." : "Por ahora sólo con fórmulas generales. Corré 15 min o más con GPS para personalizarlo.") {
                HStack { Stat2(label: "Estimado", value: Format.num(v.value, 1), unit: "ml/kg/min", detail: "entre \(Format.num(v.low)) y \(Format.num(v.high))"); Stat2(label: "Para tu edad y sexo", value: v.category) }
                if r.vo2Trend.count > 2 { Chart(r.vo2Trend, id: \.date) { LineMark(x: .value("Semana", $0.date), y: .value("VO₂", $0.value)).foregroundStyle(Theme.grass).lineStyle(.init(lineWidth: 2)) }.chartYScale(domain: .automatic(includesZero: false)).frame(height: 110) }
                DisclosureGroup("Cómo se calcula") { VStack(spacing: 10) { ForEach(v.parts) { p in HStack { VStack(alignment: .leading) { Text(p.method); Text(p.detail).font(.caption).foregroundStyle(.secondary) }; Spacer(); Text(Format.num(p.value, 1)).monospacedDigit() } } }.padding(.top, 8) }.font(.subheadline)
            }
            if !r.racePredictions.isEmpty {
                Card(title: "Tiempos que tu motor permite", note: "Equivalencias de Daniels: suponen que entrenaste la distancia.") { ForEach(r.racePredictions, id: \.event) { p in HStack { Text(p.event); Spacer(); Text(Format.clock(p.seconds)).monospacedDigit().fontWeight(.semibold) } } }
                Card(title: "Ritmos de entrenamiento") { ForEach(r.paces) { p in HStack { VStack(alignment: .leading) { Text(p.name).fontWeight(.medium); Text(p.use).font(.caption).foregroundStyle(.secondary) }; Spacer(); Text("\(Format.clock(p.fast))–\(Format.clock(p.slow)) /km").monospacedDigit() } } }
            }
        }
    }
    private var marks: some View {
        let best = Dictionary(grouping: model.marks, by: \.event).mapValues { $0.max { $0.ratio(to: 1) < $1.ratio(to: 1) }! }
        return Card(title: "Marcas", note: "Son la medida más honesta de tu rendimiento: pesan en el puntaje.") {
            ForEach(model.marks.prefix(12)) { m in
                HStack {
                    VStack(alignment: .leading) { Text(m.event).fontWeight(.medium); Text(Fmt.day(m.date)).font(.caption).foregroundStyle(.secondary) }
                    Spacer()
                    if best[m.event]?.id == m.id { Text("PB").font(.caption.weight(.bold)).foregroundStyle(Theme.grass) }
                    Text(m.isTimed ? (m.value < 60 ? Format.num(m.value, 2) : Format.clock(m.value.rounded(.down)) + "," + String(Int((m.value * 10).rounded(.down)) % 10)) : "\(Format.num(m.value, 2)) m").monospacedDigit()
                }.contextMenu { Button("Borrar", role: .destructive) { model.delete(m) } }
            }
            Button("Agregar marca") { addMark = true }
        }
    }
}

struct MarkEditor: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var event = "1500 m"
    @State private var date = Date()
    @State private var text = ""
    var body: some View {
        let timed = Mark.distances[event] != nil, v = Format.parseMark(text)
        NavigationStack {
            Form {
                Picker("Prueba", selection: $event) { ForEach(Mark.events, id: \.self) { Text($0) } }
                DatePicker("Fecha", selection: $date, in: ...Date(), displayedComponents: .date)
                Section { TextField(timed ? "4:41,2" : "5,48", text: $text).keyboardType(.numbersAndPunctuation).autocorrectionDisabled() } header: { Text(timed ? "Tiempo" : "Metros") } footer: { Text(timed ? "minutos:segundos,décimas. Hasta 60 s podés poner sólo 12,34." : "Metros con coma o punto.") }
            }.navigationTitle("Nueva marca").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancelar") { dismiss() } }; ToolbarItem(placement: .confirmationAction) { Button("Guardar") { model.save(Mark(date: date, event: event, value: v!)); dismiss() }.disabled(v == nil) } }
        }
    }
}
struct RaceEditor: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var date = Date().addingTimeInterval(28 * 86400)
    var body: some View {
        NavigationStack {
            Form {
                TextField("Nombre", text: $name); DatePicker("Fecha", selection: $date, in: Date()..., displayedComponents: .date)
                if model.competition != nil { Button("Quitar competencia", role: .destructive) { model.set(Competition?.none); dismiss() } }
            }.navigationTitle("Competencia").navigationBarTitleDisplayMode(.inline)
            .onAppear { if let c = model.competition { name = c.name; date = max(c.date, Date()) } }
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancelar") { dismiss() } }; ToolbarItem(placement: .confirmationAction) { Button("Guardar") { model.set(Competition(name: name.isEmpty ? "Competencia" : name, date: date)); dismiss() } } }
        }
    }
}
