import { UUID, ask, parse, parseEvent, parseHeartRate, rmssd, isComplete, RichAssembler } from './protocol.js?v=6';
import { day, daysBetween, clamp, median, MIN } from './util.js?v=6';

const wait = ms => new Promise(r => setTimeout(r, ms));
const limit = (p, ms, what) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error(`sin respuesta (${what})`)), ms); })]).finally(() => clearTimeout(t)); };
const bytes = v => [...new Uint8Array(v.buffer, v.byteOffset, v.byteLength)];

/// Conexión con la pulsera (y, si hay, una banda de pecho) por Web Bluetooth.
/// `on(evento, dato)` avisa a la app: change, hr, sportEnded, ready.
export class Band {
  link = 'off'; // off · connecting · connected · lost
  battery = null; charging = false; syncing = null; error = null; measuring = null; stepsToday = null;
  auto = {}; checking = null; live = false; hr = null; silent = false; hrAt = 0; trace = []; badContact = false; strap = null; strapHRV = null;
  step = ''; #attempt = 0; #known = new WeakSet(); #device; #write; #rich; #richReady = false; #logged = false; #frames = []; #collecting = null; #reply = null; #assembler = new RichAssembler();
  #spot = null; #askedAt = 0; #frameAt = 0; #tries = 0; #type = 1; #cancel = false; #rr = []; #strapAt = 0; #log = []; #retry = 0; #queue = Promise.resolve();

  constructor(on, account = () => 'pista') { this.on = on; this.account = account; setInterval(() => this.#tick(), 1000); }
  static get supported() { return !!globalThis.navigator?.bluetooth; }
  get name() { return this.#device?.name; }

  /// Pide elegir la pulsera (exige un toque). Con `any`, muestra todos los dispositivos.
  async choose(any = false) {
    const optionalServices = [UUID.command, UUID.rich], old = this.#device;
    // Cortar cualquier intento a medias: mientras existe, la pulsera no aparece en la lista.
    this.#attempt++; this.#device = null; this.link = 'off'; this.error = null; old?.gatt?.disconnect?.();
    let d; const asked = navigator.bluetooth.requestDevice(any ? { acceptAllDevices: true, optionalServices } : { filters: [{ namePrefix: 'H59' }], optionalServices }); this.on('change');
    try { d = await asked; } catch (e) { if (old && !this.#device) { this.#device = old; this.link = 'lost'; this.on('change'); this.#again(old); } throw e; }
    this.#retry = 0; await this.#open(d);
  }
  /// Reconecta sin preguntar si el navegador recuerda el permiso. Devuelve si pudo intentar.
  /// Al recargar la página, iOS corta el Bluetooth siempre: esto es lo más rápido que se puede volver.
  async resume(id) {
    if (this.link === 'connected' || this.link === 'connecting') return true;
    if (this.#device) { this.#open(this.#device).catch(() => {}); return true; }
    const known = await navigator.bluetooth?.getDevices?.().catch(() => []) ?? [], d = known.find(x => id && x.id === id) ?? known.find(x => x.name?.startsWith('H59')) ?? (id && known.length === 1 ? known[0] : null);
    if (d) this.#open(d).catch(() => {});
    return !!d;
  }
  async #open(d) {
    if (!this.#known.has(d)) { this.#known.add(d); d.addEventListener('gattserverdisconnected', () => this.#lost(d)); }
    const id = ++this.#attempt; this.#device = d; this.link = 'connecting'; this.error = null;
    // iOS puede esperar una conexión para siempre: cada paso tiene un límite.
    const step = async (name, f, ms = 8000) => {
      if (id !== this.#attempt) throw new Error('reemplazado'); this.step = name; this.#note('·', [], name); this.on('change');
      const r = await limit(f(), ms, name); if (id !== this.#attempt) throw new Error('reemplazado'); return r;
    };
    try {
      const g = await step('Buscando la pulsera', () => d.gatt.connect(), 12000).catch(async e => { if (id !== this.#attempt || !d.watchAdvertisements) throw e; d.gatt.disconnect?.(); await this.#seen(d); return step('Segundo intento', () => d.gatt.connect(), 12000); });
      const s = await step('Leyendo servicios', () => g.getPrimaryService(UUID.command)), w = await step('Preparando el envío', () => s.getCharacteristic(UUID.commandWrite)), n = await step('Preparando la recepción', () => s.getCharacteristic(UUID.commandNotify));
      await step('Activando avisos', () => this.#listen(n, b => this.#handle(b)));
      this.#write = w; this.#queue = Promise.resolve(); this.#richReady = false; this.#logged = false; this.#assembler = new RichAssembler(); this.auto = {};
      try { // sueño y SpO₂ viajan por otro canal
        const r = await step('Canal de sueño', () => g.getPrimaryService(UUID.rich)); this.#rich = await step('Canal de sueño', () => r.getCharacteristic(UUID.richWrite));
        const c = await step('Canal de sueño', () => r.getCharacteristic(UUID.richNotify));
        await step('Canal de sueño', () => this.#listen(c, b => { this.#note('⇐', b); for (const f of this.#assembler.feed(b)) if (f.type !== this.#reply?.type || f.body.length >= this.#reply.body.length) this.#reply = f; }));
        this.#richReady = true;
      } catch (e) { if (id !== this.#attempt) throw e; this.#note('!', [], `sin canal de sueño: ${e.message}`); }
      this.link = 'connected'; this.#retry = 0; this.#askedAt = this.#frameAt = 0; d.keep?.().catch(() => {}); // en la app propia: que quede siempre conectada
      this.on('change'); this.on('ready', d.id || d.name);
    } catch (e) {
      if (id !== this.#attempt) return; // lo reemplazó otro intento
      this.#attempt++; this.#note('!', [], `${this.step}: ${e.message}`); d.gatt.disconnect?.(); // libera el pedido pendiente
      this.link = 'lost'; this.error = `No pude conectar (${this.step.toLowerCase()}). Cerrá QWatch Pro, acercá la pulsera y tocá Reconectar. Si sigue igual, apagá y prendé el Bluetooth del iPhone.`; this.on('change'); this.#again(d); throw e;
    }
  }
  /// Algunos navegadores sólo conectan con un dispositivo recordado después de volver a verlo.
  async #seen(d, ms = 8000) { const stop = new AbortController(); try { await Promise.race([new Promise(r => { d.addEventListener('advertisementreceived', r, { once: true }); d.watchAdvertisements({ signal: stop.signal }).catch(() => {}); }), wait(ms)]); } finally { stop.abort(); } }
  async #listen(c, f) { c.oncharacteristicvaluechanged = null; c.addEventListener('characteristicvaluechanged', e => f(bytes(e.target.value))); await c.startNotifications(); }
  #lost(d) { if (d !== this.#device || this.link !== 'connected') return; // si está conectando, avisa el propio intento
    this.#attempt++; this.link = 'lost'; this.#collecting = null; this.on('change'); this.#again(d); }
  /// Reintenta sin límite mientras la página siga viva, también en segundo plano si el navegador lo permite.
  #again(d) { if (d === this.#device) setTimeout(() => { if (this.link === 'lost' && d === this.#device) this.#open(d).catch(() => {}); }, Math.min(500 + 2000 * this.#retry++, 15000)); }
  wake(id) { this.#retry = 0; if (this.link === 'connected' && this.#device?.gatt?.connected === false) this.#lost(this.#device); // se cortó con la página dormida
    return this.resume(id); }
  /// Suelta la pulsera al irse de la página, para que vuelva a aparecer enseguida.
  release() { this.#device?.gatt?.disconnect?.(); }
  disconnect() { this.#attempt++; const d = this.#device; this.#device = null; this.link = 'off'; this.live = false; d?.gatt?.disconnect?.(); if (d?.keep) d.forget().catch(() => {}); this.on('change'); }

  // ── Pedidos ──
  #send(data, c = this.#write) {
    const go = async () => { if (this.link !== 'connected' || !c) throw new Error('La pulsera no está conectada'); this.#note('→', data); const v = new Uint8Array(data); await limit(c.properties?.writeWithoutResponse && c.writeValueWithoutResponse ? c.writeValueWithoutResponse(v) : c.writeValue(v), 4000, 'envío'); };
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

  /// Lee la configuración de medición automática y sólo la corrige si hace falta. Después la vuelve a leer.
  progress = '';
  async #setUp() {
    for (const k of ['hr', 'stress', 'hrv', 'spo2']) {
      const read = async () => parse.auto(await this.#request(ask.readAuto(k), 1200)); let a = await read();
      if (!a?.on || (k === 'hr' && a.every !== 5)) { await this.#send(ask.setAuto(k)); await wait(250); a = await read(); }
      this.auto[k] = a;
    }
  }
  /// Descarga lo que falta (la pulsera guarda unos 7 días) desde el último día completo, y entrega cada
  /// tramo a `save`. `richSince`: lo mismo para el oxígeno, que va por otro canal. Devuelve qué se completó.
  async sync(since, richSince, save) {
    if (this.link !== 'connected' || this.syncing || this.measuring || this.checking) return null;
    const step = s => { this.syncing = s; this.on('change'); }; this.error = null;
    try {
      step('Poniendo en hora');
      const now = Date.now(), back = t => t ? clamp(daysBetween(t, now), 0, 7) : 7, days = back(since), richDays = back(richSince), past = s => s.filter(x => x.t <= now); let got = 0, rich = this.#richReady; const first = {};
      // Si la pulsera ignora el número de día y repite lo de hoy, no archivarlo en otra fecha.
      const slots = async (k, d, at) => { const s = past(parse.slots(await this.#request(ask[k](d)), at)), key = s.map(x => `${x.t - at}:${x.v}`).join(); if (d && key && key === first[k]) return; if (!d) first[k] = key; save(k, s); };
      const alive = [...await this.#request(ask.setTime(now), 1500), ...await this.#request(ask.battery(), 1500)];
      if (!alive.length && !(await this.#request(ask.battery(), 3000)).length) throw new Error('La pulsera está conectada pero no contesta. Cerrá QWatch Pro y tocá Desconectar y Conectar en Ajustes.');
      for (let d = 0, n = Math.max(days, rich ? richDays : 0); d <= n; d++) {
        this.progress = `${d + 1}/${n + 2}`;
        const at = day(now, -d); step(d ? `Hace ${d} día${d > 1 ? 's' : ''}` : 'Datos de hoy');
        if (d <= days) {
        const hr = past(parse.hr(await this.#request(ask.hr(at)), at)); got += hr.length; save('hr', hr);
        save('steps', past(parse.steps(await this.#request(ask.steps(d)))));
        await slots('stress', d, at); await slots('hrv', d, at);
        }
        if (!rich || d > richDays) continue;
        const o = await this.#richRequest(ask.spo2(d)); if (!o) rich = false; else { const x = parse.spo2(o, at); save('spo2', past(x.max)); save('spo2min', past(x.min)); }
      }
      this.progress = ''; step('Sueño');
      const s = await this.#richRequest(ask.sleep()); if (s) save('nights', parse.sleep(s, now).filter(n => n.start < now));
      if (!this.auto.hr) { step('Medición automática'); await this.#setUp(); }
      if (!got && days) this.error = 'La pulsera respondió sin datos de pulso. Usala un rato y volvé a sincronizar.';
      else if (!s) this.error = 'No llegó el sueño. Revisá el usuario de QWatch en Ajustes → Avanzado.';
      return { rich };
    } catch (e) { this.error = e.message; return null; } finally { this.syncing = null; this.progress = ''; this.on('change'); }
  }

  // ── En vivo ──
  startLive() { if (!this.live) { this.live = true; this.trace = []; this.#askedAt = this.#frameAt = this.#tries = 0; this.silent = false; this.#tick(); } }
  stopLive() { if (!this.live) return; this.live = false; this.hr = null; this.badContact = false; this.#send(ask.stop('hr', this.#type)).catch(() => {}); this.on('change'); }
  /// Que la pulsera se haga notar (vibra o prende la pantalla, según el modelo).
  find() { return this.#send(ask.find()); }
  sport(on) { this.#send(ask.sport(on)).catch(() => {}); }
  /// La pulsera corta sola cada tanto: si deja de mandar, se vuelve a pedir. Mientras busca el pulso manda
  /// ceros, y puede tardar medio minuto: pedirlo otra vez en ese momento la haría empezar de nuevo.
  #tick() {
    if (!this.live) return; const now = Date.now();
    const heard = this.#frameAt > this.#askedAt, quiet = now - Math.max(this.#frameAt, this.#askedAt) > (heard ? 5000 : 12000), stuck = now - Math.max(this.hrAt, this.#askedAt) > 45000;
    if (this.link === 'connected' && !this.syncing && !this.measuring && !this.checking && now - this.#strapAt > 5000 && (quiet || stuck)) {
      if (this.#tries >= 2 && !heard) { this.silent = true; this.on('change'); }
      if (stuck && this.#askedAt) this.#send(ask.stop('hr', this.#type)).catch(() => {});
      // Si no contesta al pedido común, alternar con el de pulso continuo; el que funcione queda.
      this.#askedAt = now; if (this.#tries >= 2) this.#type = this.#tries % 2 ? 1 : 6; this.#tries++;
      this.#send(ask.start('hr', this.#type)).catch(() => {});
    }
    if (this.hr && now - this.hrAt > 15000) { this.hr = null; this.on('change'); }
  }
  #beat(hr, strap) {
    const now = Date.now(); if (strap) this.#strapAt = now; else if (now - this.#strapAt < 5000) return; // la banda de pecho manda
    this.hr = hr; this.hrAt = now; this.badContact = this.silent = false; this.#tries = 0; this.trace.push({ t: now, v: hr }); while (now - this.trace[0].t > 5 * MIN) this.trace.shift();
    this.on('hr', hr);
  }
  /// Una medición puntual. Devuelve la mediana de varias lecturas, o null.
  async measure(metric) { return (await this.measureAll([metric], () => {}))[0] ?? null; }
  /// Varias mediciones con un solo toque. El sensor es uno: van en fila, no al mismo tiempo.
  async measureAll(list, save) {
    if (this.link !== 'connected' || this.measuring || this.checking || this.syncing) return [];
    const wasLive = this.live, out = []; this.checking = { i: 0, n: list.length }; this.#cancel = false; if (wasLive) { this.stopLive(); await wait(500); }
    try { for (const [i, m] of list.entries()) { if (this.#cancel || this.link !== 'connected') break; this.checking.i = i; const r = await this.#spotOn(m); if (r) { out.push(r); save(r); } await wait(500); } }
    finally { this.checking = null; if (wasLive) this.startLive(); this.on('change'); }
    return out;
  }
  cancel() { this.#cancel = true; }
  async #spotOn(metric) {
    const pressure = metric === 'pressure', want = pressure ? 3 : 6, limit = pressure ? 60000 : 45000;
    this.measuring = metric; this.#spot = []; this.#spot.ended = false; this.on('change');
    try {
      await this.#send(ask.start(metric));
      for (const start = Date.now(); Date.now() - start < limit && this.#spot.length < want && !this.#cancel && this.link === 'connected'; await wait(200)) {
        if (this.#spot.length > 1 && Date.now() - this.#spot.at(-1).at > 5000) break; // dejó de mandar: alcanza con lo que hay
        if (this.#spot.ended) { if (this.#spot.length) break; this.#spot.ended = false; await wait(1000); await this.#send(ask.start(metric)); } // se movió o perdió contacto: reintentar
      }
      await this.#send(ask.stop(metric)); const s = this.#spot;
      return s.length && !this.#cancel ? { t: Date.now(), metric, v: Math.round(median(s.map(e => e.v))), v2: s[0].v2 ? Math.round(median(s.map(e => e.v2))) : null } : null;
    } catch { return null; } finally { this.measuring = null; this.#spot = null; this.on('change'); }
  }
  #handle(b) {
    this.#note('←', b); if (b[0] === this.#collecting) this.#frames.push(b);
    const e = parseEvent(b); if (!e) return;
    if (e.type === 'battery' && e.percent <= 100) { this.battery = e.percent; this.charging = e.charging; this.on('change'); }
    if (e.metric === 'hr') this.#frameAt = Date.now();
    if (e.type === 'value') { if (this.measuring === e.metric) this.#spot?.push({ ...e, at: Date.now() }); if (e.metric === 'hr' && this.live) this.#beat(e.v, false); }
    if (e.type === 'ended' && this.measuring === e.metric && this.#spot) this.#spot.ended = true;
    if (e.type === 'ended' && e.metric === 'hr' && this.live) { this.badContact = true; this.on('change'); }
    if (e.type === 'totals') this.stepsToday = { day: day(Date.now()), steps: e.steps };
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
  mark(text) { this.#note('·', [], text); }
  #note(dir, b, text = '') { this.#log.push(`${new Date().toLocaleTimeString('es-AR')} ${dir} ${text}${b.map(x => x.toString(16).padStart(2, '0')).join(' ')}`); if (this.#log.length > 3000) this.#log.splice(0, 500); }
  /// Tramas crudas, para decodificar funciones nuevas (por ejemplo el registro nativo de deportes).
  get log() { return ['Pista · registro del protocolo H59', '→ teléfono   ← ⇐ pulsera', '', ...this.#log].join('\n'); }
}
