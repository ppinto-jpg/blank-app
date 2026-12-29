import { UUID, ask, parse, parseEvent, parseHeartRate, rmssd, isComplete, RichAssembler } from './protocol.js';
import { day, daysBetween, clamp, median, MIN } from './util.js';

const wait = ms => new Promise(r => setTimeout(r, ms));
const bytes = v => [...new Uint8Array(v.buffer, v.byteOffset, v.byteLength)];

/// Conexión con la pulsera (y, si hay, una banda de pecho) por Web Bluetooth.
/// `on(evento, dato)` avisa a la app: change, hr, sportEnded, ready.
export class Band {
  link = 'off'; // off · connecting · connected · lost
  battery = null; charging = false; syncing = null; error = null; measuring = null; stepsToday = null;
  live = false; hr = null; hrAt = 0; trace = []; badContact = false; strap = null; strapHRV = null;
  #device; #write; #rich; #richReady = false; #logged = false; #frames = []; #collecting = null; #reply = null; #assembler = new RichAssembler();
  #spot = null; #askedAt = 0; #rr = []; #strapAt = 0; #log = []; #retry = 0; #queue = Promise.resolve();

  constructor(on, account = () => 'pista') { this.on = on; this.account = account; setInterval(() => this.#tick(), 1000); }
  static get supported() { return !!globalThis.navigator?.bluetooth; }
  get name() { return this.#device?.name; }

  /// Pide elegir la pulsera (exige un toque). Con `any`, muestra todos los dispositivos.
  async choose(any = false) {
    const optionalServices = [UUID.command, UUID.rich];
    const d = await navigator.bluetooth.requestDevice(any ? { acceptAllDevices: true, optionalServices } : { filters: [{ namePrefix: 'H59' }], optionalServices });
    await this.#open(d);
  }
  /// Reconecta sin preguntar si el navegador recuerda el permiso. Devuelve si pudo intentar.
  async resume() {
    if (this.link === 'connected' || this.link === 'connecting') return true;
    if (this.#device) { this.#open(this.#device).catch(() => {}); return true; }
    const known = await navigator.bluetooth?.getDevices?.().catch(() => []) ?? [], d = known.find(x => x.name?.startsWith('H59'));
    if (d) this.#open(d).catch(() => {});
    return !!d;
  }
  async #open(d) {
    if (this.#device !== d) { this.#device?.gatt?.disconnect?.(); this.#device = d; d.addEventListener('gattserverdisconnected', () => this.#lost(d)); }
    this.link = 'connecting'; this.error = null; this.on('change');
    try {
      const g = await d.gatt.connect(), s = await g.getPrimaryService(UUID.command);
      this.#write = await s.getCharacteristic(UUID.commandWrite);
      await this.#listen(await s.getCharacteristic(UUID.commandNotify), b => this.#handle(b));
      this.#richReady = false; this.#logged = false; this.#assembler = new RichAssembler();
      try { // sueño y SpO₂ viajan por otro canal
        const r = await g.getPrimaryService(UUID.rich);
        this.#rich = await r.getCharacteristic(UUID.richWrite);
        await this.#listen(await r.getCharacteristic(UUID.richNotify), b => { this.#note('⇐', b); for (const f of this.#assembler.feed(b)) if (f.type !== this.#reply?.type || f.body.length >= this.#reply.body.length) this.#reply = f; });
        this.#richReady = true;
      } catch (e) { this.#note('!', [], `sin canal de sueño: ${e.message}`); }
      this.link = 'connected'; this.#retry = 0; this.on('change'); this.on('ready');
    } catch (e) { this.link = 'lost'; this.error = 'No pude conectar. Fijate que QWatch Pro esté cerrada y la pulsera cerca.'; this.#note('!', [], e.message); this.on('change'); this.#again(d); throw e; }
  }
  async #listen(c, f) { c.oncharacteristicvaluechanged = null; c.addEventListener('characteristicvaluechanged', e => f(bytes(e.target.value))); await c.startNotifications(); }
  #lost(d) { if (d !== this.#device) return; this.link = 'lost'; this.#collecting = null; this.on('change'); this.#again(d); }
  #again(d) { if (this.#retry++ < 20 && d === this.#device) setTimeout(() => { if (this.link === 'lost' && !document.hidden) this.#open(d).catch(() => {}); }, Math.min(2000 * this.#retry, 15000)); }
  wake() { this.#retry = 0; return this.resume(); }
  disconnect() { const d = this.#device; this.#device = null; this.link = 'off'; this.live = false; d?.gatt?.disconnect?.(); this.on('change'); }

  // ── Pedidos ──
  #send(data, c = this.#write) {
    const go = async () => { if (this.link !== 'connected' || !c) throw new Error('La pulsera no está conectada'); this.#note('→', data); const v = new Uint8Array(data); await (c.properties?.writeWithoutResponse && c.writeValueWithoutResponse ? c.writeValueWithoutResponse(v) : c.writeValue(v)); };
    const p = this.#queue.then(go); this.#queue = p.catch(() => {}); return p; // Web Bluetooth no admite dos escrituras a la vez
  }
  /// Junta las tramas de respuesta hasta la última, o hasta que se corta el flujo.
  async #request(data, timeout = 4000) {
    this.#frames = []; this.#collecting = data[0];
    try {
      await this.#send(data); const start = Date.now(); let n = 0, quiet = start;
      while (Date.now() - start < timeout) {
        await wait(30); if (isComplete(this.#frames)) break;
        if (this.#frames.length !== n) { n = this.#frames.length; quiet = Date.now(); }
        if (n && Date.now() - quiet > 1200) break;
        if (this.link !== 'connected') throw new Error('Se cortó la conexión. Acercá la pulsera y probá de nuevo.');
      }
      return this.#frames;
    } finally { this.#collecting = null; }
  }
  async #richRequest(data, timeout = 5000) {
    if (!this.#richReady) return null;
    if (!this.#logged) { await this.#send(ask.login(this.account()), this.#rich); await wait(400); await this.#send(ask.richInit(), this.#rich); await wait(400); this.#logged = true; }
    this.#reply = null; await this.#send(data, this.#rich);
    for (const start = Date.now(); Date.now() - start < timeout; await wait(40)) if (this.#reply?.type === data[1] && this.#reply.body.length > 3) return this.#reply.body;
    return null;
  }
  relogin() { this.#logged = false; }

  /// Descarga lo que falta (la pulsera guarda unos 7 días). Entrega cada tramo a `save`.
  async sync(lastSample, save) {
    if (this.link !== 'connected' || this.syncing || this.measuring) return false;
    const step = s => { this.syncing = s; this.on('change'); }; this.error = null;
    try {
      step('Poniendo en hora');
      const now = Date.now(), days = lastSample ? clamp(daysBetween(lastSample, now), 0, 7) : 7, past = s => s.filter(x => x.t <= now + 5 * MIN); let got = 0;
      await this.#request(ask.setTime(now), 1500); await this.#request(ask.battery(), 1500);
      for (const p of ask.autoMeasure()) { await this.#send(p); await wait(120); }
      for (let d = 0; d <= days; d++) {
        const at = day(now, -d); step(d ? `Hace ${d} día${d > 1 ? 's' : ''}` : 'Datos de hoy');
        const hr = past(parse.hr(await this.#request(ask.hr(at)), at)); got += hr.length; save('hr', hr);
        save('steps', past(parse.steps(await this.#request(ask.steps(d)))));
        save('stress', past(parse.slots(await this.#request(ask.stress(d)), at))); save('hrv', past(parse.slots(await this.#request(ask.hrv(d)), at)));
        const o = await this.#richRequest(ask.spo2(d)); if (o) { const x = parse.spo2(o, at); save('spo2', past(x.max)); save('spo2min', past(x.min)); }
      }
      step('Sueño');
      const s = await this.#richRequest(ask.sleep()); if (s) save('nights', parse.sleep(s, now).filter(n => n.start < now));
      if (!got && days) this.error = 'La pulsera respondió sin datos de pulso. Usala un rato y volvé a sincronizar.';
      else if (!s) this.error = 'No llegó el sueño. Revisá el usuario de QWatch en Ajustes → Avanzado.';
      return true;
    } catch (e) { this.error = e.message; return false; } finally { this.syncing = null; this.on('change'); }
  }

  // ── En vivo ──
  startLive() { if (!this.live) { this.live = true; this.trace = []; this.#askedAt = 0; this.#tick(); } }
  stopLive() { if (!this.live) return; this.live = false; this.hr = null; this.badContact = false; this.#send(ask.stop('hr')).catch(() => {}); this.on('change'); }
  sport(on) { this.#send(ask.sport(on)).catch(() => {}); }
  /// La pulsera corta sola cada tanto: si deja de mandar, se vuelve a pedir.
  #tick() {
    if (!this.live) return; const now = Date.now();
    if (this.link === 'connected' && !this.syncing && !this.measuring && now - this.hrAt > 6000 && now - this.#askedAt > 8000 && now - this.#strapAt > 5000) { this.#askedAt = now; this.#send(ask.start('hr')).catch(() => {}); }
    if (this.hr && now - this.hrAt > 15000) { this.hr = null; this.on('change'); }
  }
  #beat(hr, strap) {
    const now = Date.now(); if (strap) this.#strapAt = now; else if (now - this.#strapAt < 5000) return; // la banda de pecho manda
    this.hr = hr; this.hrAt = now; this.badContact = false; this.trace.push({ t: now, v: hr }); while (now - this.trace[0].t > 5 * MIN) this.trace.shift();
    this.on('hr', hr);
  }
  async measure(metric) {
    if (this.link !== 'connected' || this.measuring || this.syncing) return null;
    const wasLive = this.live; if (wasLive) this.stopLive();
    this.measuring = metric; this.#spot = []; this.on('change');
    try {
      await this.#send(ask.start(metric));
      for (const start = Date.now(), pressure = metric === 'pressure'; Date.now() - start < (pressure ? 60000 : 40000) && this.#spot.length < (pressure ? 3 : 5) && this.link === 'connected'; await wait(200));
      await this.#send(ask.stop(metric)); const s = this.#spot;
      return s.length ? { t: Date.now(), metric, v: Math.round(median(s.map(e => e.v))), v2: s[0].v2 ? Math.round(median(s.map(e => e.v2))) : null } : null;
    } catch { return null; } finally { this.measuring = null; this.#spot = null; if (wasLive) this.startLive(); this.on('change'); }
  }
  #handle(b) {
    this.#note('←', b); if (b[0] === this.#collecting) this.#frames.push(b);
    const e = parseEvent(b); if (!e) return;
    if (e.type === 'battery' && e.percent <= 100) { this.battery = e.percent; this.charging = e.charging; this.on('change'); }
    if (e.type === 'value') { if (this.measuring === e.metric) this.#spot?.push(e); if (e.metric === 'hr' && this.live) this.#beat(e.v, false); }
    if (e.type === 'ended' && e.metric === 'hr' && this.live) { this.badContact = true; this.on('change'); }
    if (e.type === 'totals') this.stepsToday = e.steps;
    if (e.type === 'sportEnded') this.on('sportEnded', Date.now());
  }

  /// Banda de pecho o brazo con perfil estándar de pulso.
  async chooseStrap() {
    const d = await navigator.bluetooth.requestDevice({ filters: [{ services: ['heart_rate'] }] });
    const open = async () => {
      const g = await d.gatt.connect(), c = await (await g.getPrimaryService('heart_rate')).getCharacteristic('heart_rate_measurement');
      await this.#listen(c, b => { const h = parseHeartRate(b); if (!h || h.hr < 30 || h.hr > 230) return; this.#rr = [...this.#rr, ...h.rr].slice(-120); this.strapHRV = rmssd(this.#rr); this.#beat(h.hr, true); });
      this.strap = { name: d.name ?? 'Banda de pecho', on: true }; this.on('change');
    };
    d.addEventListener('gattserverdisconnected', () => { if (this.strap) this.strap.on = false; this.on('change'); setTimeout(() => open().catch(() => {}), 3000); });
    await open();
  }

  // ── Diagnóstico ──
  #note(dir, b, text = '') { this.#log.push(`${new Date().toLocaleTimeString('es-AR')} ${dir} ${text}${b.map(x => x.toString(16).padStart(2, '0')).join(' ')}`); if (this.#log.length > 3000) this.#log.splice(0, 500); }
  /// Tramas crudas, para decodificar funciones nuevas (por ejemplo el registro nativo de deportes).
  get log() { return ['Pista · registro del protocolo H59', '→ teléfono   ← ⇐ pulsera', '', ...this.#log].join('\n'); }
}
