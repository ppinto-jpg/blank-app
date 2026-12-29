import Charts
import PistaCore
import SwiftUI

struct SleepView: View {
    @Environment(AppModel.self) private var model
    var body: some View {
        Screen(title: "Sueño") {
            if let r = model.report, let s = r.sleep { detail(r, s) }
            else { Card { EmptyNote(icon: "moon.zzz", title: "Sin datos de anoche", text: "Dormí con la pulsera y sincronizá a la mañana.") } }
            if let r = model.report, r.sleepScores.count > 1 { history(r) }
        }
    }
    @ViewBuilder private func detail(_ r: Report, _ s: SleepReport) -> some View {
        let n = s.night
        Card {
            HStack(alignment: .firstTextBaseline) {
                Text("\(s.score)").font(.system(size: 58, weight: .bold)).monospacedDigit()
                VStack(alignment: .leading) { Text(s.score >= 85 ? "Muy buena noche" : s.score >= 70 ? "Buena noche" : s.score >= 55 ? "Noche regular" : "Noche floja").font(.title3.weight(.semibold)); Text("\(Fmt.hour(n.start)) a \(Fmt.hour(n.end))").foregroundStyle(.secondary) }
            }
            HStack { Stat2(label: "Dormiste", value: Format.hm(Double(n.asleepMinutes)), detail: "necesitabas \(Format.hm(s.needMinutes))"); Stat2(label: "Deuda de sueño", value: Format.hm(s.debtMinutes), detail: "últimas 2 semanas") }
        }
        Card(title: "Fases") {
            Chart(Array(n.timeline.enumerated()), id: \.offset) { _, x in
                BarMark(xStart: .value("Desde", x.start), xEnd: .value("Hasta", x.end), y: .value("Fase", x.stage.label), height: 22).foregroundStyle(Theme.stage(x.stage)).cornerRadius(3)
            }
            .chartYScale(domain: [SleepStage.awake, .rem, .light, .deep].map(\.label)).chartXScale(domain: n.start...n.end).frame(height: 170)
            ForEach([SleepStage.deep, .rem, .light, .awake], id: \.self) { st in
                let m = Double(n.minutes(st)), base = Double(st == .awake ? n.inBedMinutes : n.asleepMinutes)
                HStack {
                    Circle().fill(Theme.stage(st)).frame(width: 9, height: 9); Text(st.label)
                    Text([.deep: "ideal 13–23 %", .rem: "ideal 20–25 %", .light: "ideal 50–60 %", .awake: "ideal menos de 10 %"][st]!).font(.caption).foregroundStyle(.secondary)
                    Spacer(); Text(Format.hm(m)).monospacedDigit(); Text("\(Int((m / max(base, 1) * 100).rounded())) %").monospacedDigit().foregroundStyle(.secondary).frame(width: 46, alignment: .trailing)
                }.font(.subheadline)
            }
        }
        if s.hr.count > 6 {
            Card(title: "Pulso durante la noche", note: hrNote(s)) {
                Chart {
                    ForEach(s.hr, id: \.date) { LineMark(x: .value("Hora", $0.date), y: .value("Pulso", $0.value)).foregroundStyle(Theme.track).lineStyle(.init(lineWidth: 2)) }
                    if let m = s.minHR { PointMark(x: .value("Hora", m.date), y: .value("Pulso", m.value)).foregroundStyle(Theme.track).symbolSize(60).annotation(position: .bottom) { Text("\(Int(m.value))").font(.caption) } }
                }.chartYScale(domain: .automatic(includesZero: false)).chartXScale(domain: n.start...n.end).frame(height: 150)
                HStack { Stat2(label: "Promedio", value: s.avgHR.map { Format.num($0) } ?? "–", unit: "lpm"); Stat2(label: "Bajó", value: s.dip.map { Format.num($0) } ?? "–", unit: "%", detail: "ideal 10–20 %"); Stat2(label: "HRV", value: s.avgHRV.map { Format.num($0) } ?? "–", unit: "ms") }
            }
        }
        if s.hrv.count > 3 {
            Card(title: "HRV por media hora", note: "Lo ideal es que suba hacia la madrugada.") {
                Chart(s.hrv, id: \.date) { PointMark(x: .value("Hora", $0.date), y: .value("ms", $0.value)).foregroundStyle(Theme.sky).symbolSize(30); LineMark(x: .value("Hora", $0.date), y: .value("ms", $0.value)).foregroundStyle(Theme.sky).lineStyle(.init(lineWidth: 2)) }
                    .chartYScale(domain: .automatic(includesZero: false)).chartXScale(domain: n.start...n.end).frame(height: 120)
            }
        }
        Card(title: "Estructura") {
            LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 16) {
                Stat2(label: "Eficiencia", value: "\(Int((s.efficiency * 100).rounded()))", unit: "%", detail: "tiempo en cama durmiendo")
                Stat2(label: "Ciclos", value: "\(s.cycles)", detail: "lo habitual es 4–6")
                Stat2(label: "Despertares", value: "\(s.awakenings)", detail: "el más largo, \(s.longestAwake) min")
                Stat2(label: "Hasta el profundo", value: s.minutesToDeep.map(String.init) ?? "–", unit: "min")
                Stat2(label: "Hasta el REM", value: s.minutesToREM.map(String.init) ?? "–", unit: "min", detail: "lo habitual es 70–120")
                Stat2(label: "Profundo temprano", value: s.deepFirstHalf.map { "\(Int(($0 * 100).rounded()))" } ?? "–", unit: "%", detail: "en la primera mitad")
                Stat2(label: "Oxígeno mínimo", value: s.minSpo2.map { Format.num($0) } ?? "–", unit: "%")
                Stat2(label: "Regularidad", value: s.irregularity.map { "±\(Int($0))" } ?? "–", unit: "min", detail: "variación de horario")
            }
        }
        Card(title: "Qué sumó y qué restó") { ForEach(s.factors) { f in ComponentRow(c: .init(name: f.name, detail: "\(f.value) · \(Int(f.points.rounded())) de \(Int(f.maxPoints))", score: f.fraction * 100, weight: 1)) } }
    }
    private func hrNote(_ s: SleepReport) -> String {
        guard let m = s.minHR else { return "" }
        let f = m.date.timeIntervalSince(s.night.start) / max(s.night.end.timeIntervalSince(s.night.start), 1)
        return f > 0.75 ? "Tu mínimo llegó cerca del despertar: tu cuerpo tardó en recuperar (cena tarde, alcohol o entrenamiento nocturno)." : "Tu mínimo llegó a las \(Fmt.hour(m.date)), con tiempo para recuperar."
    }
    @ViewBuilder private func history(_ r: Report) -> some View {
        let d = r.days.suffix(14).filter { $0.asleepMinutes != nil }, scores = Array(r.sleepScores.suffix(30))
        Card(title: "Últimas dos semanas", note: "Horas dormidas; la línea es tu objetivo.") {
            Chart {
                ForEach(d) { BarMark(x: .value("Día", $0.day, unit: .day), y: .value("Horas", ($0.asleepMinutes ?? 0) / 60)).foregroundStyle(Theme.sky).cornerRadius(3) }
                RuleMark(y: .value("Objetivo", model.profile.sleepNeedHours)).foregroundStyle(.secondary).lineStyle(.init(lineWidth: 1, dash: [4, 4]))
            }.frame(height: 150)
        }
        Card(title: "Puntaje de sueño") {
            Chart(scores, id: \.date) { LineMark(x: .value("Día", $0.date, unit: .day), y: .value("Puntaje", $0.value)).foregroundStyle(Theme.sky).lineStyle(.init(lineWidth: 2)) }.chartYScale(domain: 0...100).frame(height: 120)
        }
    }
}
