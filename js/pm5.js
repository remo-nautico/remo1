/* ==========================================================================
   PM5 — conexión por Bluetooth al monitor Concept2 PM5 (Web Bluetooth).
   Lee en vivo tiempo, metros, ritmo, paladas, vatios, pulso, fuerza y
   los parciales/intervalos que va cerrando el monitor.
   Funciona en Chrome (Android, Windows, Mac). En iPhone Safari no existe
   Web Bluetooth: hay que usar un navegador con Bluetooth (p. ej. Bluefy).
   ========================================================================== */
const PM5 = (() => {
  const uuid = (x) => `ce06${x}-43e5-11e4-916c-0800200c9a66`;
  const SERV_INFO = uuid('0010');
  const SERV_CTRL = uuid('0020');
  const SERV_REMO = uuid('0030');
  // Características que se escuchan (servicio de remo)
  const CARACT = ['0031', '0032', '0033', '0035', '0036', '0037', '0038'];
  const RATE = uuid('0034'); // 0 = 1 s, 1 = 500 ms, 2 = 250 ms, 3 = 100 ms

  const INTERVALOS = new Set([6, 7, 8, 9, 12]); // tipos de entreno por intervalos
  const ESTADOS = { 0: 'Esperando', 1: 'Remando', 2: 'Pausa', 3: 'Descanso', 4: 'Remando', 5: 'Remando', 6: 'Descanso', 7: 'Descanso', 8: 'Remando', 9: 'Remando', 10: 'Terminado', 11: 'Terminado', 12: 'Terminado', 13: 'Esperando' };
  const LBS_A_N = 4.44822;

  let device = null;
  let escuchas = [];
  let d = null; // estado en vivo

  const soportado = () => typeof navigator !== 'undefined' && !!navigator.bluetooth;
  const esIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  function nuevoEstado() {
    return {
      conectado: false, nombre: '', estado: 0, estadoTxt: 'Esperando', tipoEntreno: null, porIntervalos: false,
      tiempo: 0, metros: 0, ritmo: null, ritmoProm: null, spm: null, ppm: null, vatios: null, vatiosProm: null, calorias: null, drag: null,
      paladas: 0, distPalada: null, fuerzaPico: null, fuerzaProm: null, largoPalada: null, tiempoDrive: null, tiempoRecup: null,
      intervalo: 0, descanso: false, restoDescanso: null, parciales: [], historial: [], proyectadoMetros: null, proyectadoTiempo: null, ultimo: Date.now(),
    };
  }
  const u8 = (v, o) => v.getUint8(o);
  const u16 = (v, o) => v.getUint16(o, true);
  const u24 = (v, o) => v.getUint8(o) | (v.getUint8(o + 1) << 8) | (v.getUint8(o + 2) << 16);
  const emitir = () => { d.ultimo = Date.now(); escuchas.forEach((f) => { try { f(d); } catch (e) { console.error(e); } }); };

  // Procesa un paquete de una característica (id corto, p. ej. '0031')
  function procesar(id, v) {
    if (!d) d = nuevoEstado();
    switch (id) {
      case '0031': // estado general
        d.tiempo = u24(v, 0) / 100;
        d.metros = u24(v, 3) / 10;
        d.tipoEntreno = u8(v, 6);
        d.porIntervalos = INTERVALOS.has(d.tipoEntreno);
        d.estado = u8(v, 8);
        d.estadoTxt = ESTADOS[d.estado] || '—';
        d.descanso = [3, 6, 7].includes(d.estado);
        if (v.byteLength > 18) d.drag = u8(v, 18) || d.drag;
        break;
      case '0032': { // estado adicional 1
        const spm = u8(v, 5); const hr = u8(v, 6);
        d.spm = spm || null;
        d.ppm = hr && hr !== 255 ? hr : null;
        const rit = u16(v, 7); d.ritmo = rit ? rit / 100 : null;
        const prom = u16(v, 9); d.ritmoProm = prom ? prom / 100 : null;
        // Durante el descanso entre intervalos: tiempo de descanso que marca el monitor
        if (v.byteLength >= 16) d.restoDescanso = u24(v, 13) / 100 || null;
        break;
      }
      case '0033': // estado adicional 2
        d.intervalo = u8(v, 3);
        d.vatiosProm = u16(v, 4) || null;
        d.calorias = u16(v, 6);
        break;
      case '0035': // datos de la palada
        d.largoPalada = u8(v, 6) / 100 || null;
        d.tiempoDrive = u8(v, 7) / 100 || null;
        d.tiempoRecup = u16(v, 8) / 100 || null;
        d.distPalada = u16(v, 10) / 100 || null;
        d.fuerzaPico = u16(v, 12) ? Math.round((u16(v, 12) / 10) * LBS_A_N) : null;
        d.fuerzaProm = u16(v, 14) ? Math.round((u16(v, 14) / 10) * LBS_A_N) : null;
        d.paladas = u16(v, 18);
        break;
      case '0036': // datos adicionales de la palada
        d.vatios = u16(v, 3) || null;
        d.paladas = u16(v, 7) || d.paladas;
        d.proyectadoTiempo = u24(v, 9) || null;
        d.proyectadoMetros = u24(v, 12) || null;
        // historial para el gráfico: una muestra por palada
        if (d.ritmo && !d.descanso && (!d.historial.length || d.historial[d.historial.length - 1].palada !== d.paladas)) {
          d.historial.push({ palada: d.paladas, t: d.tiempo, ritmo: d.ritmo, spm: d.spm, vatios: d.vatios, ppm: d.ppm });
          if (d.historial.length > 5000) d.historial.shift();
        }
        break;
      case '0037': { // parcial / intervalo cerrado
        const n = u8(v, 17);
        const p = parcial(n);
        p.tiempo = u24(v, 6) / 10;
        p.metros = u24(v, 9);
        p.descanso = u16(v, 12) || 0;
        break;
      }
      case '0038': { // datos adicionales del parcial
        const n = u8(v, 17);
        const p = parcial(n);
        p.spm = u8(v, 3) || null;
        const hr = u8(v, 4); p.ppm = hr && hr !== 255 ? hr : null;
        p.vatios = u16(v, 14) || null;
        break;
      }
      default: return;
    }
    emitir();
  }
  function parcial(n) {
    let p = d.parciales.find((x) => x.n === n);
    if (!p) { p = { n, tiempo: null, metros: null, spm: null, ppm: null, vatios: null, descanso: 0 }; d.parciales.push(p); d.parciales.sort((a, b) => a.n - b.n); }
    return p;
  }

  async function conectar() {
    if (!soportado()) throw new Error(esIOS() ? 'En iPhone, Safari no tiene Bluetooth para páginas web. Abrí la app con el navegador Bluefy.' : 'Este navegador no tiene Bluetooth. Usá Chrome.');
    device = await navigator.bluetooth.requestDevice({ filters: [{ namePrefix: 'PM5' }], optionalServices: [SERV_INFO, SERV_CTRL, SERV_REMO] });
    device.addEventListener('gattserverdisconnected', () => { if (d) { d.conectado = false; emitir(); } });
    const server = await device.gatt.connect();
    const serv = await server.getPrimaryService(SERV_REMO);
    d = nuevoEstado();
    d.nombre = device.name || 'PM5';
    try { const r = await serv.getCharacteristic(RATE); await r.writeValue(new Uint8Array([1])); } catch (e) { /* algunos firmwares no lo permiten */ }
    for (const id of CARACT) {
      try {
        const c = await serv.getCharacteristic(uuid(id));
        c.addEventListener('characteristicvaluechanged', (ev) => procesar(id, ev.target.value));
        await c.startNotifications();
      } catch (e) { console.warn('PM5: no se pudo escuchar', id, e); }
    }
    d.conectado = true;
    emitir();
    return d;
  }
  /* ---------- Modo prueba: un PM5 inventado para ver el diseño sin ergómetro ----------
     Rema el plan elegido (o un remo continuo) 3 veces más rápido que el tiempo real. */
  const VEL = 3;
  let demoTimer = null;
  function demo(plan) {
    pararDemo();
    const series = (plan || []).filter((s) => s && s.valor);
    d = nuevoEstado();
    Object.assign(d, { conectado: true, demo: true, nombre: 'PM5 de prueba', drag: 118, porIntervalos: series.length > 1, tipoEntreno: series.length > 1 ? 8 : 1, estado: 1, estadoTxt: 'Remando', ppm: 120 });
    let idx = 0, fase = 'remo', t = 0, m = 0, ritmos = [], vats = [], sigPalada = 0, cal = 0, sigParcial = 500, tPar = 0, mPar = 0;
    const objetivo = () => series[idx] || null;
    const cerrarParcial = (metros, tiempo) => {
      d.parciales.push({ n: d.parciales.length + 1, metros: Math.round(metros), tiempo: +tiempo.toFixed(1), spm: d.spm, ppm: d.ppm, vatios: d.vatios, descanso: 0 });
    };
    const tick = () => {
      const dt = 0.25 * VEL;
      if (fase === 'descanso') {
        d.restoDescanso = Math.max(0, d.restoDescanso - dt);
        d.ppm = Math.max(115, (d.ppm || 150) - dt * 0.9);
        d.ppm = Math.round(d.ppm);
        if (d.restoDescanso <= 0) { idx++; fase = 'remo'; t = 0; m = 0; ritmos = []; vats = []; Object.assign(d, { descanso: false, estado: 1, estadoTxt: 'Remando', restoDescanso: null, intervalo: idx }); }
        emitir(); return;
      }
      if (fase !== 'remo') return;
      // ritmo que va y viene alrededor de 1:50, con un poco de ruido
      const ritmo = 110 + Math.sin((d.paladas || 0) / 6) * 1.8 + (Math.random() - .5) * 1.2 + (series.length > 1 ? idx * .25 : 0);
      const vel = 500 / ritmo;
      t += dt; m += vel * dt; tPar += dt; mPar += vel * dt;
      const spm = Math.round(29 + Math.sin((d.paladas || 0) / 9) * 1.5);
      const w = Math.round(2.8 / Math.pow(ritmo / 500, 3));
      cal += (4 * w + 300) * dt / 3600;
      ritmos.push(ritmo); vats.push(w);
      Object.assign(d, {
        tiempo: t, metros: m, ritmo, spm, vatios: w, calorias: Math.round(cal),
        ppm: Math.round(Math.min(182, (d.ppm || 120) + dt * 0.6)),
        ritmoProm: ritmos.reduce((a, b) => a + b, 0) / ritmos.length, vatiosProm: Math.round(vats.reduce((a, b) => a + b, 0) / vats.length),
        distPalada: (vel * 60) / spm, largoPalada: 1.44 + Math.random() * .04, tiempoDrive: .74, tiempoRecup: 60 / spm - .74,
        fuerzaPico: Math.round(780 + Math.random() * 60), fuerzaProm: Math.round(480 + Math.random() * 30),
      });
      sigPalada -= dt;
      if (sigPalada <= 0) { sigPalada += 60 / spm; d.paladas++; d.historial.push({ palada: d.paladas, t, ritmo, spm, vatios: w, ppm: d.ppm }); if (d.historial.length > 5000) d.historial.shift(); }
      const o = objetivo();
      if (o) {
        if (o.tipo === 'dist') { d.proyectadoTiempo = t + (o.valor - m) / vel; d.proyectadoMetros = null; }
        else { d.proyectadoMetros = m + vel * (o.valor - t); d.proyectadoTiempo = null; }
        const listo = o.tipo === 'dist' ? m >= o.valor : t >= o.valor;
        if (listo) {
          cerrarParcial(o.tipo === 'dist' ? o.valor : m, o.tipo === 'dist' ? t - (m - o.valor) / vel : o.valor);
          if (idx < series.length - 1) Object.assign(d, { descanso: true, estado: 3, estadoTxt: 'Descanso', restoDescanso: o.descanso || 60, ritmo: null, spm: 0, vatios: 0 }), fase = 'descanso';
          else { Object.assign(d, { estado: 10, estadoTxt: 'Terminado', ritmo: null, spm: 0, vatios: 0 }); fase = 'fin'; pararDemo(); }
        }
      } else if (mPar >= sigParcial) { cerrarParcial(500, tPar - (mPar - 500) / vel); mPar -= 500; tPar = (mPar) / vel; }
      emitir();
    };
    demoTimer = setInterval(tick, 250);
    emitir();
    return d;
  }
  function pararDemo() { if (demoTimer) { clearInterval(demoTimer); demoTimer = null; } }

  function desconectar() {
    pararDemo();
    try { if (device && device.gatt.connected) device.gatt.disconnect(); } catch (e) { /* nada */ }
    device = null;
    if (d) d.conectado = false;
  }
  const escuchar = (f) => { escuchas.push(f); return () => { escuchas = escuchas.filter((x) => x !== f); }; };

  // Pasa lo remado a series para anotar el resultado
  function aSeries() {
    if (!d) return [];
    const prom = (k) => { const xs = d.historial.map((h) => h[k]).filter(Boolean); return xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null; };
    const ps = d.parciales.filter((p) => p.metros && p.tiempo);
    if (d.porIntervalos && ps.length) return ps.map((p) => ({ metros: Math.round(p.metros), tiempo: +p.tiempo.toFixed(1), spm: p.spm, ppm: p.ppm }));
    if (!d.metros || !d.tiempo) return [];
    return [{ metros: Math.round(d.metros), tiempo: +d.tiempo.toFixed(1), spm: prom('spm'), ppm: prom('ppm') }];
  }
  const estado = () => d;
  const reiniciar = () => { d = nuevoEstado(); };

  return { soportado, esIOS, conectar, desconectar, demo, escuchar, aSeries, estado, reiniciar, _procesar: procesar };
})();
