// Se ejecuta antes que la página. Le da Bluetooth, GPS y archivos con la misma forma que en un navegador,
// pero hechos por la app: así web/ es el mismo código en Bluefy y acá.
(() => {
  const native = async (op, body = {}) => {
    try { return await webkit.messageHandlers.pista.postMessage({ op, ...body }); }
    catch (e) { const [name, ...text] = String(e?.message ?? e).split('|'); throw text.length ? new DOMException(text.join('|'), name) : e; }
  };
  const NAMES = { heart_rate: '180d', heart_rate_measurement: '2a37' }, short = u => (NAMES[u] ?? String(u)).toLowerCase();
  // iOS abrevia los identificadores estándar: comparar siempre en la forma larga.
  const long = u => { u = short(u); return u.length === 4 ? `0000${u}-0000-1000-8000-00805f9b34fb` : u; };

  class Characteristic extends EventTarget {
    value = null;
    constructor(device, service, uuid, properties) { super(); Object.assign(this, { device, service, uuid, properties }); }
    #at() { return { id: this.device.id, service: this.service, characteristic: this.uuid }; }
    async startNotifications() { this.device.gatt.listening.set(long(this.uuid), this); await native('ble.notify', this.#at()); return this; }
    #write(v, response) { return native('ble.write', { ...this.#at(), response, data: [...new Uint8Array(v.buffer ?? v, v.byteOffset ?? 0, v.byteLength)] }); }
    writeValueWithoutResponse(v) { return this.#write(v, false); }
    writeValueWithResponse(v) { return this.#write(v, true); }
    writeValue(v) { return this.#write(v, this.properties.write); }
  }
  class Server {
    connected = false; listening = new Map();
    constructor(device) { this.device = device; }
    async connect() { await native('ble.connect', { id: this.device.id }); this.connected = true; this.listening.clear(); return this; }
    disconnect() { native('ble.disconnect', { id: this.device.id }).catch(() => {}); this.lost(); }
    lost() { const was = this.connected; this.connected = false; this.listening.clear(); if (was) this.device.dispatchEvent(new Event('gattserverdisconnected')); }
    async getPrimaryService(service) {
      service = short(service); await native('ble.service', { id: this.device.id, service });
      return { uuid: service, getCharacteristic: async c => { c = short(c); return new Characteristic(this.device, service, c, await native('ble.characteristic', { id: this.device.id, service, characteristic: c })); } };
    }
  }
  class Device extends EventTarget {
    constructor({ id, name }) { super(); this.id = id; this.name = name; this.gatt = new Server(this); }
    /// Que la app la mantenga conectada, también de fondo.
    keep() { return native('ble.keep', { id: this.id }); }
    async forget() { devices.delete(this.id); await native('ble.forget', { id: this.id }); this.gatt.lost(); }
  }
  const devices = new Map(), device = x => { if (!devices.has(x.id)) devices.set(x.id, new Device(x)); return devices.get(x.id); };
  const bluetooth = Object.assign(new EventTarget(), {
    getAvailability: async () => true,
    getDevices: async () => (await native('ble.known')).map(device),
    requestDevice: async ({ filters = [], optionalServices = [] } = {}) => device(await native('ble.request', { prefixes: filters.map(f => f.namePrefix).filter(Boolean), services: filters.flatMap(f => f.services ?? []).map(short), optional: optionalServices.map(short) })),
    setScreenDimEnabled: on => native('awake', { on: !!on }),
  });

  const watches = new Map(); let next = 1;
  const geolocation = {
    watchPosition(ok, fail) { watches.set(next, { ok, fail }); native('gps.start'); return next++; },
    clearWatch(id) { if (watches.delete(id) && !watches.size) native('gps.stop'); },
    getCurrentPosition(ok, fail) { const id = this.watchPosition(p => { this.clearWatch(id); ok(p); }, e => { this.clearWatch(id); fail?.(e); }); },
  };

  globalThis.__pista = e => {
    const d = e.id && devices.get(e.id);
    if (e.type === 'value') { const c = d?.gatt.listening.get(long(e.characteristic)); if (c) { c.value = new DataView(new Uint8Array(e.data).buffer); c.dispatchEvent(new Event('characteristicvaluechanged')); } }
    if (e.type === 'disconnected') d?.gatt.lost();
    if (e.type === 'available') dispatchEvent(new CustomEvent('pulsera-cerca', { detail: e.id }));
    if (e.type === 'gps') for (const w of [...watches.values()]) w.ok({ timestamp: e.t, coords: { latitude: e.lat, longitude: e.lon, altitude: e.alt, accuracy: e.accuracy } });
    if (e.type === 'gpsError') for (const w of [...watches.values()]) w.fail?.({ code: e.code, message: 'Sin permiso de ubicación' });
  };

  const put = (name, value) => Object.defineProperty(navigator, name, { value, configurable: true });
  put('bluetooth', bluetooth); put('geolocation', geolocation);
  put('canShare', x => !!(x?.files?.length || x?.text));
  put('share', async ({ files, text }) => { if (!await native('share', files ? { name: files[0].name, text: await files[0].text() } : { text })) throw new DOMException('Cancelado', 'AbortError'); });
  put('clipboard', { writeText: text => native('copy', { text }) });
  globalThis.pistaApp = { save: text => native('save', { text }), load: () => native('load'), say: text => native('say', { text }), notify: x => native('notify', x), allowNotices: () => native('allowNotices') };
})();
