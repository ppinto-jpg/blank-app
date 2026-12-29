import CoreBluetooth
import UIKit

/// Bluetooth para la página, con la misma forma que Web Bluetooth (ver `puente.js`).
/// La conexión vive de este lado: sobrevive a que la página se recargue o se congele, y si se corta
/// queda pedida a iOS, que la retoma apenas la pulsera vuelve a estar cerca, aun de fondo.
final class Bluetooth: NSObject {
    typealias Reply = (Any?, String?) -> Void

    var emit: ([String: Any]) -> Void = { _ in }
    var heard: () -> Void = {}

    private var central: CBCentralManager!
    private var peripherals: [UUID: CBPeripheral] = [:]
    private var queued: [() -> Void] = []
    private var connecting: [UUID: [Reply]] = [:]
    private var discovering: [UUID: [(service: CBUUID, reply: Reply)]] = [:]
    private var exploring: [String: [(characteristic: CBUUID, reply: Reply)]] = [:]
    private var subscribing: [String: [Reply]] = [:]
    private var writing: [String: [Reply]] = [:]
    private var unsent: [UUID: [(data: Data, characteristic: CBCharacteristic, reply: Reply)]] = [:]
    private var chooser: Chooser?

    override init() {
        super.init()
        central = CBCentralManager(delegate: self, queue: .main, options: [CBCentralManagerOptionRestoreIdentifierKey: "app.pista.central", CBCentralManagerOptionShowPowerAlertKey: true])
    }

    // MARK: Dispositivos recordados

    private struct Known: Codable { var name: String; var keep: Bool }
    private var known: [String: Known] {
        get { UserDefaults.standard.data(forKey: "conocidos").flatMap { try? JSONDecoder().decode([String: Known].self, from: $0) } ?? [:] }
        set { UserDefaults.standard.set(try? JSONEncoder().encode(newValue), forKey: "conocidos") }
    }

    private func find(_ id: String) -> CBPeripheral? {
        guard let uuid = UUID(uuidString: id) else { return nil }
        if let p = peripherals[uuid] { return p }
        return central.retrievePeripherals(withIdentifiers: [uuid]).first.map(adopt)
    }

    @discardableResult private func adopt(_ p: CBPeripheral) -> CBPeripheral {
        if let old = peripherals[p.identifier] { return old }
        p.delegate = self
        peripherals[p.identifier] = p
        return p
    }

    /// Deja pedida la conexión de lo que debe estar siempre conectado. iOS no le pone vencimiento.
    func reconnect() {
        guard central.state == .poweredOn else { return }
        for (id, k) in known where k.keep { if let p = find(id), p.state == .disconnected { central.connect(p) } }
    }

    // MARK: Pedidos de la página

    func handle(_ op: String, _ body: [String: Any], presenter: UIViewController, reply: @escaping Reply) {
        switch central.state {
        case .poweredOn: run(op, body, presenter, reply)
        case .unknown, .resetting: queued.append { [weak self, weak presenter] in if let self, let presenter { self.handle(op, body, presenter: presenter, reply: reply) } }
        case .unauthorized: reply(nil, "NotAllowedError|Pista no tiene permiso de Bluetooth. Activalo en Ajustes del iPhone → Pista.")
        case .poweredOff: reply(nil, "NotAllowedError|El Bluetooth del iPhone está apagado.")
        default: reply(nil, "NotSupportedError|Este dispositivo no tiene Bluetooth.")
        }
    }

    private func run(_ op: String, _ body: [String: Any], _ presenter: UIViewController, _ reply: @escaping Reply) {
        let id = body["id"] as? String ?? ""
        if op == "ble.known" { return reply(known.map { ["id": $0.key, "name": $0.value.name] }, nil) }
        if op == "ble.request" { return choose(body, presenter, reply) }
        guard let p = find(id) else { return reply(nil, "NotFoundError|No encuentro ese dispositivo.") }
        let service = (body["service"] as? String).map(CBUUID.init(string:)), wanted = (body["characteristic"] as? String).map(CBUUID.init(string:))

        switch op {
        case "ble.connect":
            if p.state == .connected { return reply(true, nil) }
            connecting[p.identifier, default: []].append(reply)
            central.connect(p)
        case "ble.disconnect":
            drop(p, "La conexión se canceló.")
            central.cancelPeripheralConnection(p)
            // Un intento cancelado no la olvida: queda pedida otra vez, para cuando vuelva a aparecer.
            DispatchQueue.main.asyncAfter(deadline: .now() + 2) { [weak self] in self?.reconnect() }
            reply(true, nil)
        case "ble.keep":
            known[id, default: Known(name: p.name ?? "", keep: true)].keep = true
            reply(true, nil)
        case "ble.forget":
            known[id] = nil
            drop(p, "La conexión se canceló.")
            central.cancelPeripheralConnection(p)
            reply(true, nil)
        default:
            guard p.state == .connected else { return reply(nil, "NetworkError|La pulsera no está conectada.") }
            guard let service else { return reply(nil, "TypeError|Falta el servicio.") }
            guard let found = p.services?.first(where: { $0.uuid == service }) else {
                guard op == "ble.service" else { return reply(nil, "NotFoundError|Falta el servicio.") }
                discovering[p.identifier, default: []].append((service, reply))
                return p.discoverServices([service])
            }
            if op == "ble.service" { return reply(true, nil) }
            guard let wanted else { return reply(nil, "TypeError|Falta la característica.") }
            guard let c = found.characteristics?.first(where: { $0.uuid == wanted }) else {
                guard op == "ble.characteristic" else { return reply(nil, "NotFoundError|Falta la característica.") }
                exploring[key(p, service), default: []].append((wanted, reply))
                return p.discoverCharacteristics([wanted], for: found)
            }
            switch op {
            case "ble.characteristic": reply(describe(c), nil)
            case "ble.notify":
                if c.isNotifying { return reply(true, nil) }
                subscribing[key(p, c.uuid), default: []].append(reply)
                p.setNotifyValue(true, for: c)
            case "ble.write":
                let data = Data((body["data"] as? [NSNumber] ?? []).map(\.uint8Value))
                if body["response"] as? Bool ?? false {
                    writing[key(p, c.uuid), default: []].append(reply)
                    p.writeValue(data, for: c, type: .withResponse)
                } else {
                    unsent[p.identifier, default: []].append((data, c, reply))
                    flush(p)
                }
            default: reply(nil, "NotSupportedError|\(op)")
            }
        }
    }

    private func key(_ p: CBPeripheral, _ uuid: CBUUID) -> String { "\(p.identifier.uuidString)/\(uuid.uuidString)" }
    private func describe(_ c: CBCharacteristic) -> [String: Any] {
        ["write": c.properties.contains(.write), "writeWithoutResponse": c.properties.contains(.writeWithoutResponse), "notify": c.properties.contains(.notify), "read": c.properties.contains(.read)]
    }

    private func flush(_ p: CBPeripheral) {
        while p.canSendWriteWithoutResponse, var list = unsent[p.identifier], !list.isEmpty {
            let next = list.removeFirst()
            unsent[p.identifier] = list
            p.writeValue(next.data, for: next.characteristic, type: .withoutResponse)
            next.reply(true, nil)
        }
    }

    /// Ningún pedido puede quedar esperando después de un corte.
    private func drop(_ p: CBPeripheral, _ why: String) {
        let error = "NetworkError|\(why)", prefix = p.identifier.uuidString
        var replies = connecting.removeValue(forKey: p.identifier) ?? []
        replies += (discovering.removeValue(forKey: p.identifier) ?? []).map(\.reply)
        replies += (unsent.removeValue(forKey: p.identifier) ?? []).map(\.reply)
        for k in exploring.keys.filter({ $0.hasPrefix(prefix) }) { replies += (exploring.removeValue(forKey: k) ?? []).map(\.reply) }
        for k in subscribing.keys.filter({ $0.hasPrefix(prefix) }) { replies += subscribing.removeValue(forKey: k) ?? [] }
        for k in writing.keys.filter({ $0.hasPrefix(prefix) }) { replies += writing.removeValue(forKey: k) ?? [] }
        replies.forEach { $0(nil, error) }
    }

    // MARK: Elegir dispositivo

    private func choose(_ body: [String: Any], _ presenter: UIViewController, _ reply: @escaping Reply) {
        guard chooser == nil else { return reply(nil, "InvalidStateError|Ya hay una lista abierta.") }
        let prefixes = body["prefixes"] as? [String] ?? [], services = (body["services"] as? [String] ?? []).map(CBUUID.init(string:)), optional = (body["optional"] as? [String] ?? []).map(CBUUID.init(string:))
        let matches = { (name: String) in prefixes.isEmpty || prefixes.contains { name.hasPrefix($0) } }
        let list = Chooser { [weak self] picked in
            guard let self else { return }
            self.central.stopScan()
            self.chooser = nil
            guard let picked else { return reply(nil, "NotFoundError|No elegiste ningún dispositivo.") }
            let p = self.adopt(picked.peripheral), id = p.identifier.uuidString
            self.known[id] = Known(name: picked.name, keep: self.known[id]?.keep ?? false)
            reply(["id": id, "name": picked.name], nil)
        }
        list.accepts = { name, _ in matches(name) }
        chooser = list
        presenter.present(UINavigationController(rootViewController: list), animated: true)
        // Lo que ya está conectado al iPhone no se anuncia, así que no aparecería buscando.
        for p in central.retrieveConnectedPeripherals(withServices: services + optional) { list.add(p, name: p.name ?? "Sin nombre", rssi: nil) }
        for (id, k) in known { if let p = find(id), services.isEmpty { list.add(p, name: k.name, rssi: nil) } }
        central.scanForPeripherals(withServices: services.isEmpty ? nil : services)
    }
}

extension Bluetooth: CBCentralManagerDelegate {
    /// iOS cerró la app por memoria y la volvió a abrir porque pasó algo con la pulsera.
    func centralManager(_: CBCentralManager, willRestoreState state: [String: Any]) {
        (state[CBCentralManagerRestoredStatePeripheralsKey] as? [CBPeripheral] ?? []).forEach { adopt($0) }
    }

    func centralManagerDidUpdateState(_ central: CBCentralManager) {
        if central.state != .poweredOn {
            for p in peripherals.values { drop(p, "El Bluetooth del iPhone está apagado."); emit(["type": "disconnected", "id": p.identifier.uuidString]) }
            if central.state == .poweredOff { peripherals = [:] }
        }
        guard central.state != .unknown, central.state != .resetting else { return }
        reconnect()
        let waiting = queued; queued = []; waiting.forEach { $0() }
    }

    func centralManager(_: CBCentralManager, didDiscover p: CBPeripheral, advertisementData data: [String: Any], rssi: NSNumber) {
        guard let name = data[CBAdvertisementDataLocalNameKey] as? String ?? p.name else { return }
        chooser?.add(p, name: name, rssi: rssi.intValue)
    }

    func centralManager(_: CBCentralManager, didConnect p: CBPeripheral) {
        let waiting = connecting.removeValue(forKey: p.identifier) ?? []
        if waiting.isEmpty { emit(["type": "available", "id": p.identifier.uuidString]); heard() }
        waiting.forEach { $0(true, nil) }
    }

    func centralManager(_ central: CBCentralManager, didFailToConnect p: CBPeripheral, error: Error?) {
        drop(p, error?.localizedDescription ?? "No pude conectar.")
        if known[p.identifier.uuidString]?.keep == true { DispatchQueue.main.asyncAfter(deadline: .now() + 2) { [weak self] in self?.reconnect() } }
    }

    func centralManager(_ central: CBCentralManager, didDisconnectPeripheral p: CBPeripheral, error: Error?) {
        drop(p, error?.localizedDescription ?? "Se cortó la conexión.")
        emit(["type": "disconnected", "id": p.identifier.uuidString])
        if error != nil, known[p.identifier.uuidString]?.keep == true { central.connect(p) }
    }
}

extension Bluetooth: CBPeripheralDelegate {
    func peripheral(_ p: CBPeripheral, didDiscoverServices error: Error?) {
        let asked = discovering.removeValue(forKey: p.identifier) ?? []
        var pending: [(service: CBUUID, reply: Reply)] = []
        for (i, x) in asked.enumerated() {
            if p.services?.contains(where: { $0.uuid == x.service }) == true { x.reply(true, nil) }
            else if i == 0 { x.reply(nil, "NotFoundError|\(error?.localizedDescription ?? "El dispositivo no tiene ese servicio.")") }
            else { pending.append(x) } // llega en su propia respuesta
        }
        if !pending.isEmpty { discovering[p.identifier] = pending }
    }

    func peripheral(_ p: CBPeripheral, didDiscoverCharacteristicsFor service: CBService, error: Error?) {
        let k = key(p, service.uuid), asked = exploring.removeValue(forKey: k) ?? []
        var pending: [(characteristic: CBUUID, reply: Reply)] = []
        for (i, x) in asked.enumerated() {
            if let c = service.characteristics?.first(where: { $0.uuid == x.characteristic }) { x.reply(describe(c), nil) }
            else if i == 0 { x.reply(nil, "NotFoundError|\(error?.localizedDescription ?? "El dispositivo no tiene esa característica.")") }
            else { pending.append(x) }
        }
        if !pending.isEmpty { exploring[k] = pending }
    }

    func peripheral(_ p: CBPeripheral, didUpdateNotificationStateFor c: CBCharacteristic, error: Error?) {
        (subscribing.removeValue(forKey: key(p, c.uuid)) ?? []).forEach { $0(error == nil ? true : nil, error.map { "NetworkError|\($0.localizedDescription)" }) }
    }

    func peripheral(_ p: CBPeripheral, didWriteValueFor c: CBCharacteristic, error: Error?) {
        let k = key(p, c.uuid)
        guard var list = writing[k], !list.isEmpty else { return }
        let reply = list.removeFirst()
        writing[k] = list
        reply(error == nil ? true : nil, error.map { "NetworkError|\($0.localizedDescription)" })
    }

    func peripheralIsReady(toSendWriteWithoutResponse p: CBPeripheral) { flush(p) }

    func peripheral(_ p: CBPeripheral, didUpdateValueFor c: CBCharacteristic, error: Error?) {
        guard error == nil, let data = c.value else { return }
        emit(["type": "value", "id": p.identifier.uuidString, "characteristic": c.uuid.uuidString, "data": [UInt8](data).map(Int.init)])
        heard()
    }

    func peripheral(_ p: CBPeripheral, didModifyServices _: [CBService]) {}
}

/// Lista de dispositivos cercanos.
final class Chooser: UITableViewController, UIAdaptivePresentationControllerDelegate {
    struct Item { let peripheral: CBPeripheral; let name: String; var rssi: Int? }
    var accepts: (String, CBPeripheral) -> Bool = { _, _ in true }
    private var items: [Item] = []
    private var done: ((Item?) -> Void)?

    init(done: @escaping (Item?) -> Void) {
        self.done = done
        super.init(style: .insetGrouped)
        title = "Elegí tu pulsera"
        navigationItem.leftBarButtonItem = UIBarButtonItem(systemItem: .cancel, primaryAction: UIAction { [weak self] _ in self?.finish(nil) })
        let spinner = UIActivityIndicatorView(style: .medium)
        spinner.startAnimating()
        navigationItem.rightBarButtonItem = UIBarButtonItem(customView: spinner)
    }

    @available(*, unavailable) required init?(coder _: NSCoder) { fatalError() }

    override func viewWillAppear(_ animated: Bool) { super.viewWillAppear(animated); navigationController?.presentationController?.delegate = self }
    func presentationControllerDidDismiss(_: UIPresentationController) { let f = done; done = nil; f?(nil) }

    func add(_ p: CBPeripheral, name: String, rssi: Int?) {
        guard accepts(name, p) else { return }
        if let i = items.firstIndex(where: { $0.peripheral.identifier == p.identifier }) { if let rssi { items[i].rssi = rssi } } else { items.append(Item(peripheral: p, name: name, rssi: rssi)) }
        tableView.reloadData()
    }

    private func finish(_ item: Item?) { let f = done; done = nil; dismiss(animated: true) { f?(item) } }

    override func tableView(_: UITableView, numberOfRowsInSection _: Int) -> Int { items.count }
    override func tableView(_: UITableView, titleForFooterInSection _: Int) -> String? { "Si no aparece, cerrá QWatch Pro, acercá la pulsera y esperá unos segundos." }
    override func tableView(_: UITableView, cellForRowAt path: IndexPath) -> UITableViewCell {
        let cell = UITableViewCell(style: .value1, reuseIdentifier: nil), item = items[path.row]
        cell.textLabel?.text = item.name
        cell.detailTextLabel?.text = item.rssi.map { $0 > -65 ? "Muy cerca" : $0 > -85 ? "Cerca" : "Lejos" } ?? "Conocida"
        return cell
    }
    override func tableView(_: UITableView, didSelectRowAt path: IndexPath) { finish(items[path.row]) }
}
