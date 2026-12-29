import Foundation

public struct Insight: Equatable, Sendable, Identifiable {
    public enum Severity: Int, Comparable, Sendable { case good, info, warning, alert
        public static func < (a: Severity, b: Severity) -> Bool { a.rawValue < b.rawValue } }
    public let id: String
    public let severity: Severity
    public let title: String
    /// Qué dato lo disparó.
    public let evidence: String
    public let action: String
}

enum Insights {
    static func build(_ r: Report, history h: History) -> [Insight] {
        var o: [Insight] = []
        func add(_ id: String, _ s: Insight.Severity, _ t: String, _ e: String, _ a: String) { o.append(.init(id: id, severity: s, title: t, evidence: e, action: a)) }
        let L = r.load.last!, cal = h.calendar, last7 = r.days.suffix(8).dropLast()

        // Salud
        switch r.illness.level {
        case .alert: add("ill", .alert, r.illness.title, (r.illness.signs + r.illness.context).joined(separator: ". ") + ".",
                         "Hoy no entrenes fuerte. Hidratate, dormí más y fijate cómo amanecés. Con fiebre, dolor de pecho o falta de aire, consultá a un médico.")
        case .watch: add("ill", .warning, r.illness.title, (r.illness.signs + r.illness.context).joined(separator: ". ") + ".",
                         "Bajá la intensidad hoy y anotá si aparecen síntomas. Si mañana sigue igual, descansá.")
        default: break
        }
        let lowOx = r.days.suffix(3).compactMap(\.spo2).filter { $0 < 93 }
        if lowOx.count >= 2 { add("ox", .warning, "Oxígeno bajo varias noches", "Promedio nocturno debajo de 93 % en \(lowOx.count) de las últimas 3 noches.",
                                  "Ajustá la pulsera (el sensor falla si está floja) o mirá si estás en altura. Si se repite, consultalo.") }
        if let c = r.cycle {
            if c.day > 45 { add("red", .warning, "Más de 45 días sin registrar un período", "Van \(c.day) días desde el último que anotaste.",
                                "En atletas puede indicar que comés menos de lo que gastás (RED-S), con riesgo de lesiones óseas. Si no hay otra explicación, consultá a una médica deportóloga.") }
            else if c.isLateLuteal { add("lut", .info, "Fase lútea", "Día \(c.day) del ciclo.", "Es normal ver el pulso algo más alto y la HRV más baja. Cuidá la hidratación y sumá carbohidratos si toca calidad.") }
        }

        // Carga
        if let x = L.ratio, r.load.count >= 28 {
            if x > 1.5 { add("acwr", .alert, "Subiste la carga demasiado rápido", "Tu semana es \(Format.num(x, 1)) veces tu media de 6 semanas.", "Cortá un 30–40 % los próximos 4–5 días. Los saltos bruscos se asocian a más lesiones.") }
            else if x > 1.3 { add("acwr", .warning, "Carga en el límite", "Fatiga/fitness en \(Format.num(x, 2)). Conviene quedar por debajo de 1,3.", "Que el próximo entrenamiento sea suave y no agregues volumen esta semana.") }
        }
        if let m = r.monotony, m > 2 { add("mono", .warning, "Todos tus días se parecen", "Monotonía \(Format.num(m, 1)) (ideal: menos de 2).", "Hacé los días suaves más suaves y dejá al menos uno de descanso real.") }
        let z = r.weekZones, total = z.dropFirst().reduce(0, +)
        if total > 90, z[3] / total > 0.4 { add("grey", .info, "Mucho tiempo en zona gris", "\(Int(z[3] / total * 100)) % de la semana en Z3.", "Z3 cansa como fuerte y mejora como suave. Probá 80 % en Z1–Z2 y el resto en Z4–Z5.") }

        // Sueño
        if let s = r.sleep {
            if s.debtMinutes > 240 { add("debt", .warning, "Deuda de sueño de \(Format.hm(s.debtMinutes))", "Dormiste \(Format.hm(Double(s.night.asleepMinutes))) y necesitabas \(Format.hm(s.needMinutes)).", "Acostate 45–60 min antes durante esta semana. Una siesta de 20–30 min también suma.") }
            if let i = s.irregularity, i > 60 { add("reg", .info, "Horarios de sueño irregulares", "Tu horario varía ±\(Int(i)) min.", "Fijá la hora de levantarte, también el fin de semana.") }
            if Double(s.night.minutes(.deep)) < 0.10 * Double(s.night.asleepMinutes) { add("deep", .info, "Poco sueño profundo", "\(s.night.minutes(.deep)) min anoche.", "Evitá alcohol, comida pesada y entrenar fuerte en las 3 horas previas. Habitación fresca.") }
            if let d = s.dip, d < 8 { add("dip", .info, "El pulso casi no bajó anoche", "Bajó \(Format.num(d)) % respecto del día; lo habitual es 10–20 %.", "Suele pasar tras cenar tarde, tomar alcohol o entrenar de noche.") }
            if s.score >= 85 { add("sleepok", .good, "Dormiste muy bien", "Puntaje \(s.score), \(Format.hm(Double(s.night.asleepMinutes))).", "Buen día para la sesión clave de la semana.") }
        }

        // Estrés
        let high = r.stressToday.filter { $0.value >= 60 }.count
        if high >= 6 { add("stress", .warning, "Tarde cargada", "\(high) mediciones de estrés medio o alto hoy.", "Pará 5 minutos: inhalá 4 segundos, exhalá 6. Cuenta como carga aunque no entrenes.") }

        // Rendimiento
        switch r.performance.status {
        case .peaking: add("peak", .good, "Estás en pico", "Rendimiento \(r.performance.score) (baseline 50) y forma \(Format.signed(L.formPercent)) %.", "Es la ventana para competir o testear. Mantené intensidad corta y poco volumen: dura entre 1 y 2 semanas.")
        case .overreached: add("over", .alert, "Fatiga muy alta", "Forma \(Format.signed(L.formPercent)) %.", "Tomá 3–5 días de descarga antes de otra sesión de calidad.")
        case .detraining: add("detr", .warning, "Estás perdiendo fitness", "Bajó más de 12 % en 3 semanas.", "Volvé con 3–4 estímulos por semana, subiendo cerca de 10 % semanal.")
        case .building: if let x = L.ratio, x <= 1.3 { add("build", .good, "Construyendo bien", "El fitness sube con una carga controlada (\(Format.num(x, 2))).", "Seguí así y planificá una semana de descarga cada 3 o 4.") }
        default: break
        }
        if let c = h.competition {
            let n = cal.days(from: r.now, to: c.date)
            if let t = r.taper, t.raceForm > h.profile.discipline.targetForm.upperBound, t.startsInDays <= 3 {
                add("taper", .info, "\(c.name): faltan \(n) días", "Ya soltaste la fatiga: si seguís descargando llegás con forma \(Format.signed(t.raceForm)) %, más de lo ideal.",
                    "No bajes más el volumen. Meté 1 o 2 estímulos cortos a ritmo de competencia y descansá el día previo.")
            } else if r.taper != nil, n <= 14, L.formPercent >= h.profile.discipline.targetForm.lowerBound {
                add("taper", .good, "\(c.name): faltan \(n) días", "Ya estás en la frescura ideal (\(Format.signed(L.formPercent)) %).",
                    "Sostené este volumen, con toques cortos a ritmo de competencia. No agregues nada nuevo.")
            } else if let t = r.taper {
                let when = t.startsInDays == 0 ? "Empezá a descargar ya" : "Empezá a descargar en \(t.startsInDays) días"
                add("taper", t.startsInDays <= 1 ? .warning : .info, "\(c.name): faltan \(n) días", "\(when) para llegar con forma \(Format.signed(t.raceForm)) % conservando \(Int(t.fitnessKept * 100)) % del fitness.",
                    "Bajá el volumen de a poco durante \(t.taperDays) días hasta el \(Int(t.finalLoad * 100)) % y mantené la intensidad.")
            } else if n == 0 || n == 1 { add("race", .good, "\(c.name) es \(n == 0 ? "hoy" : "mañana")", "El trabajo ya está hecho.", "Nada nuevo: misma comida, mismo calentamiento, dormir temprano.") }
        }
        if let d = r.hrvDeviation, d.z < -1.2, r.illness.level < .watch { add("hrv", .warning, "HRV por debajo de tu rango", "\(Format.num(d.value)) ms; tu normal es \(Format.num(d.baseline)).", "Cambiá calidad por Z2 hoy.") }

        // Datos
        let missing = last7.filter { !$0.hasData }.count
        if r.days.count > 7, missing >= 3 { add("gap", .info, "Faltan datos", "\(missing) de los últimos 7 días casi sin mediciones.", "Usá la pulsera también de noche: casi todo el análisis sale de ahí.") }
        if let b = h.bandBattery, b <= 20 { add("bat", .info, "Pulsera con \(b) % de batería", "Podría no aguantar la noche.", "Cargala mientras te duchás o cenás.") }
        return o.enumerated().sorted { ($0.element.severity.rawValue, -$0.offset) > ($1.element.severity.rawValue, -$1.offset) }.map(\.element)
    }
}
