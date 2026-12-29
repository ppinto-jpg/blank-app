import PistaCore
import SwiftUI
import UIKit

/// Colores de una pista: tartán, césped, cielo. Validados para daltonismo en claro y oscuro.
enum Theme {
    static func c(_ light: UInt32, _ dark: UInt32) -> Color {
        Color(UIColor { t in
            let v = t.userInterfaceStyle == .dark ? dark : light
            return UIColor(red: CGFloat(v >> 16 & 255) / 255, green: CGFloat(v >> 8 & 255) / 255, blue: CGFloat(v & 255) / 255, alpha: 1)
        })
    }
    static let track = c(0xC8452D, 0xE4694F)
    static let sky = c(0x2F6FB5, 0x4D8FD6)
    static let grass = c(0x1F8A66, 0x2FA37C)
    static let gold = c(0xB07A00, 0xBE8A1E)
    static let ground = c(0xE9EDF0, 0x0C1318)
    static let card = c(0xFFFFFF, 0x162129)
    static let lane = c(0xDDE3E8, 0x26343E)
    static let deepSleep = c(0x1D3F78, 0x2F62A8)

    static func stage(_ s: SleepStage) -> Color {
        switch s { case .deep: return deepSleep; case .light: return sky; case .rem: return grass; case .awake: return track }
    }
    /// Zonas: un solo tono, de claro a intenso.
    static func zone(_ i: Int) -> Color { i == 0 ? lane : track.opacity([0.25, 0.42, 0.6, 0.8, 1][min(max(i, 1), 5) - 1]) }
    static func severity(_ s: Insight.Severity) -> (Color, String) {
        switch s {
        case .good: return (grass, "checkmark.circle.fill")
        case .info: return (sky, "info.circle.fill")
        case .warning: return (gold, "exclamationmark.triangle.fill")
        case .alert: return (track, "exclamationmark.octagon.fill")
        }
    }
}

struct Card<Content: View>: View {
    var title: String?
    var note: String?
    @ViewBuilder var content: Content
    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if title != nil || note != nil {
                VStack(alignment: .leading, spacing: 2) {
                    if let title { Text(title).font(.headline) }
                    if let note { Text(note).font(.subheadline).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true) }
                }
            }
            content
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .background(Theme.card, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
    }
}

struct Screen<Content: View>: View {
    let title: String
    @ViewBuilder var content: Content
    var body: some View {
        ScrollView { VStack(spacing: 14) { content }.padding(.horizontal, 16).padding(.bottom, 24) }
            .background(Theme.ground)
            .navigationTitle(title)
    }
}

/// Recta más curva: el recorrido de un andarivel, con la largada abajo al centro.
struct Oval: Shape {
    func path(in r: CGRect) -> Path {
        let k = r.height / 2; var p = Path()
        p.move(to: CGPoint(x: r.midX, y: r.maxY))
        p.addLine(to: CGPoint(x: r.maxX - k, y: r.maxY))
        p.addArc(center: CGPoint(x: r.maxX - k, y: r.midY), radius: k, startAngle: .degrees(90), endAngle: .degrees(-90), clockwise: true)
        p.addLine(to: CGPoint(x: r.minX + k, y: r.minY))
        p.addArc(center: CGPoint(x: r.minX + k, y: r.midY), radius: k, startAngle: .degrees(-90), endAngle: .degrees(90), clockwise: true)
        p.closeSubpath()
        return p
    }
}

/// La portada: tres andariveles que se completan según preparación, sueño y batería.
struct TrackGauge<Center: View>: View {
    struct Lane: Identifiable { let id: String; let value: Double?; let color: Color }
    let lanes: [Lane]
    @ViewBuilder var center: Center
    private let width: CGFloat = 15, gap: CGFloat = 5
    var body: some View {
        ZStack {
            ForEach(Array(lanes.enumerated()), id: \.element.id) { i, l in
                let inset = CGFloat(i) * (width + gap) + width / 2
                Oval().stroke(Theme.lane, lineWidth: width).padding(inset)
                Oval().trim(from: 0, to: min(max((l.value ?? 0) / 100, 0), 1)).stroke(l.color, style: .init(lineWidth: width, lineCap: .round)).padding(inset)
            }
            center
        }
        .aspectRatio(1.62, contentMode: .fit)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(lanes.map { "\($0.id) \($0.value.map { String(Int($0)) } ?? "sin datos")" }.joined(separator: ", "))
    }
}

struct Stat2: View {
    let label: String
    let value: String
    var unit = ""
    var detail: String?
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(label).font(.subheadline).foregroundStyle(.secondary)
            HStack(alignment: .firstTextBaseline, spacing: 3) {
                Text(value).font(.title2.weight(.semibold)).monospacedDigit()
                if !unit.isEmpty { Text(unit).font(.subheadline).foregroundStyle(.secondary) }
            }
            if let detail { Text(detail).font(.caption).foregroundStyle(.secondary) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }
}

struct InsightRow: View {
    let insight: Insight
    var body: some View {
        let s = Theme.severity(insight.severity)
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: s.1).foregroundStyle(s.0).font(.title3).accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 4) {
                Text(insight.title).font(.subheadline.weight(.semibold))
                Text(insight.evidence).font(.subheadline).foregroundStyle(.secondary)
                Text(insight.action).font(.subheadline)
            }.fixedSize(horizontal: false, vertical: true)
        }
    }
}

/// Barra 0–100 con marca de referencia.
struct ComponentRow: View {
    let c: Component
    var reference: Double?
    var body: some View {
        VStack(alignment: .leading, spacing: 5) {
            HStack { Text(c.name).font(.subheadline.weight(.medium)); Spacer(); Text(c.detail).font(.caption).foregroundStyle(.secondary).multilineTextAlignment(.trailing) }
            GeometryReader { g in
                ZStack(alignment: .leading) {
                    Capsule().fill(Theme.lane)
                    if let reference {
                        let a = g.size.width * min(c.score, reference) / 100, b = g.size.width * abs(c.score - reference) / 100
                        Capsule().fill(c.score >= reference ? Theme.grass : Theme.track).frame(width: max(b, 6)).offset(x: a)
                        Rectangle().fill(.primary).frame(width: 2, height: 14).offset(x: g.size.width * reference / 100 - 1)
                    } else { Capsule().fill(Theme.sky).frame(width: max(6, g.size.width * c.score / 100)) }
                }
            }.frame(height: 8)
        }.accessibilityElement(children: .combine).accessibilityValue("\(Int(c.score)) de 100")
    }
}

struct EmptyNote: View {
    let icon: String, title: String, text: String
    var body: some View { ContentUnavailableView(title, systemImage: icon, description: Text(text)).frame(maxWidth: .infinity) }
}

enum Fmt {
    static func pace(_ s: Double?) -> String { s.map { Text2.clock($0) } ?? "–" }
    static func km(_ m: Double) -> String { Text2.num(m / 1000, 2) }
    static func hour(_ d: Date) -> String { d.formatted(.dateTime.hour().minute()) }
    static func day(_ d: Date) -> String { d.formatted(.dateTime.weekday(.abbreviated).day().month(.abbreviated)) }
}
typealias Text2 = PistaCore.Text
