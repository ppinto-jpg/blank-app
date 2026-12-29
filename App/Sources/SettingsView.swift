import PistaCore
import SwiftUI

struct SettingsView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        @Bindable var model = model
        NavigationStack {
            Form {
                BandSection()
                Section("Strava") {
                    NavigationLink { StravaView() } label: { LabeledContent("Cuenta", value: model.strava?.isConnected == true ? model.strava?.athlete ?? "Conectada" : "Sin conectar") }
                    Toggle("Publicar también lo detectado sin preguntar", isOn: $model.autoUploadDetected)
                }
                Section("Perfil") { ProfileFields(profile: $model.profile) }
                Section {
                    Toggle("Conozco mi pulso máximo", isOn: Binding(get: { model.profile.measuredMaxHR != nil }, set: { model.profile.measuredMaxHR = $0 ? Int(model.report?.maxHR ?? 190) : nil }))
                    if let m = model.profile.measuredMaxHR { Stepper("\(m) lpm", value: Binding(get: { m }, set: { model.profile.measuredMaxHR = $0 }), in: 150...220) }
                    Stepper("Necesito \(Format.num(model.profile.sleepNeedHours, 1)) h de sueño", value: $model.profile.sleepNeedHours, in: 6...11, step: 0.5)
                    if model.profile.sex == .female { Toggle("Seguir mi ciclo menstrual", isOn: $model.profile.tracksCycle) }
                } header: { Text("Fisiología") } footer: { Text("Un pulso máximo medido en un test mejora mucho las zonas: la fórmula por edad puede errar ±10.") }
                Section {
                    LabeledContent("Usuario de QWatch") { TextField("pista", text: Binding(get: { model.band.account }, set: { model.band.account = $0 })).multilineTextAlignment(.trailing).textInputAutocapitalization(.never).autocorrectionDisabled() }
                    ShareLink("Exportar registro del protocolo", item: model.band.diagnosticText)
                } header: { Text("Avanzado") } footer: { Text("Si no llegan sueño ni oxígeno, poné la parte de tu mail anterior a la @ de QWatch Pro. El registro tiene las tramas crudas de la pulsera, que incluyen tus mediciones.") }
            }
            .navigationTitle("Ajustes").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Listo") { dismiss() } } }
        }
    }
}

struct StravaView: View {
    @Environment(AppModel.self) private var model
    @State private var id = ""
    @State private var secret = ""
    @State private var busy = false
    var body: some View {
        @Bindable var model = model
        Form {
            if model.strava?.isConnected == true {
                Section { LabeledContent("Cuenta", value: model.strava?.athlete ?? "Conectada"); Button("Importar últimos 4 meses") { run { await model.importStrava() } }; Button("Desconectar", role: .destructive) { model.disconnectStrava() } } footer: { Text("Lo que grabes en la app o en la pulsera se publica solo.") }
            } else {
                Section("1. Creá tu aplicación") {
                    Text("Entrá a Strava desde el navegador y creá una aplicación. En “Authorization Callback Domain” poné **localhost**. Strava pide tener suscripción para crearla.").font(.subheadline)
                    Link("Abrir strava.com/settings/api", destination: URL(string: "https://www.strava.com/settings/api")!)
                }
                Section("2. Pegá tus claves") { TextField("Client ID", text: $id).keyboardType(.numberPad); SecureField("Client Secret", text: $secret) }
                Section { Button("Conectar con Strava") { run { await model.connectStrava(id: id, secret: secret) } }.disabled(id.isEmpty || secret.isEmpty) } footer: { Text("Se guardan cifradas en el llavero de este teléfono.") }
            }
            Section { TextField("Servidor", text: $model.stravaBase).textInputAutocapitalization(.never).autocorrectionDisabled().font(.footnote) } header: { Text("Dirección de la API") } footer: { Text("Strava avisó que desde el 4/1/2027 habilita https://api-v3.strava.com. Si la actual deja de andar, cambiala acá.") }
        }.disabled(busy).overlay { if busy { ProgressView() } }.navigationTitle("Strava")
    }
    private func run(_ f: @escaping () async -> Void) { busy = true; Task { await f(); busy = false } }
}
