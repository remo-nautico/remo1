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
          if (d.historial.length > 600) d.historial.shift();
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
  function desconectar() {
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

  return { soportado, esIOS, conectar, desconectar, escuchar, aSeries, estado, reiniciar, _procesar: procesar };
})();
