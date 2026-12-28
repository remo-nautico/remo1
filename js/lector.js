/* ============================================================
   REMO · Lector propio de pantallas (respaldo de Gemini)
   ------------------------------------------------------------
   Corre en el celular, sin internet, sin clave y gratis. Usa
   Tesseract (reconocimiento de texto libre, js/vendor/tesseract) y
   reglas propias para entender la tabla del PM5 / cuenta remadas:
   tiempo · metros · /500 m · paladas por minuto.

   Es la PRIMERA opción (gratis); si no puede, se prueba con Gemini y,
   si tampoco, la foto queda guardada para el entrenador. Cada fila se
   comprueba con la cuenta tiempo × 500 / metros = parcial: así no se
   cuelan números mal leídos y, si falta uno, se calcula con los otros.
   ============================================================ */
const Lector = (() => {
  const BASE = 'js/vendor/tesseract/';
  let cargando = null;

  // ---------- Cargar Tesseract (solo la primera vez: ~7 MB) ----------
  function cargarScript() {
    if (window.Tesseract) return Promise.resolve();
    return new Promise((ok, mal) => {
      const s = document.createElement('script');
      s.src = BASE + 'tesseract.min.js';
      s.onload = ok;
      s.onerror = () => mal(new Error('no se pudo cargar el lector del celular.'));
      document.head.appendChild(s);
    });
  }
  function worker(onEstado) {
    if (!cargando) {
      cargando = (async () => {
        await cargarScript();
        const w = await window.Tesseract.createWorker('eng', 1, {
          workerPath: BASE + 'worker.min.js', corePath: BASE, langPath: BASE, workerBlobURL: false, gzip: true,
          logger: (m) => { if (/loading|initializ/i.test(m.status || '')) onEstado('Preparando el lector del celular…'); },
        });
        await w.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' });
        return w;
      })().catch((e) => { cargando = null; throw e; });
    }
    return cargando;
  }

  // ---------- Preparar la imagen: grises, más grande y en blanco y negro ----------
  // modo 'local': umbral adaptativo (cada punto se compara con su zona), aguanta sombras y reflejos
  // modo 'otsu': un solo umbral para toda la foto · modo 'gris': sin umbral
  async function preparar(file, modo = 'local') {
    const bmp = await createImageBitmap(file);
    const k = Math.min(2.5, 1800 / Math.max(bmp.width, bmp.height));
    const cv = document.createElement('canvas');
    const W = cv.width = Math.round(bmp.width * k), H = cv.height = Math.round(bmp.height * k);
    const cx = cv.getContext('2d', { willReadFrequently: true });
    cx.drawImage(bmp, 0, 0, W, H);
    if (bmp.close) bmp.close();
    const img = cx.getImageData(0, 0, W, H), d = img.data;
    const gris = new Uint8ClampedArray(W * H);
    const hist = new Array(256).fill(0);
    for (let i = 0, j = 0; i < d.length; i += 4, j++) { const g = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) | 0; gris[j] = g; hist[g]++; }
    const out = new Uint8ClampedArray(W * H);
    if (modo === 'local') {
      // Bradley: imagen integral y ventana de ~1/12 del ancho
      const ii = new Float64Array((W + 1) * (H + 1));
      for (let y = 1; y <= H; y++) { let fila = 0; for (let x = 1; x <= W; x++) { fila += gris[(y - 1) * W + x - 1]; ii[y * (W + 1) + x] = ii[(y - 1) * (W + 1) + x] + fila; } }
      const r = Math.max(8, Math.round(W / 24)), T = 0.12;
      for (let y = 0; y < H; y++) {
        const y0 = Math.max(0, y - r), y1 = Math.min(H, y + r + 1);
        for (let x = 0; x < W; x++) {
          const x0 = Math.max(0, x - r), x1 = Math.min(W, x + r + 1);
          const n = (x1 - x0) * (y1 - y0);
          const suma = ii[y1 * (W + 1) + x1] - ii[y0 * (W + 1) + x1] - ii[y1 * (W + 1) + x0] + ii[y0 * (W + 1) + x0];
          out[y * W + x] = gris[y * W + x] * n < suma * (1 - T) ? 0 : 255;
        }
      }
    } else {
      let t = 128;
      if (modo === 'otsu') {
        const n = gris.length; let suma = 0; for (let i = 0; i < 256; i++) suma += i * hist[i];
        let sB = 0, wB = 0, mejor = 0;
        for (let i = 0; i < 256; i++) {
          wB += hist[i]; if (!wB) continue; const wF = n - wB; if (!wF) break;
          sB += i * hist[i]; const mB = sB / wB, mF = (suma - sB) / wF; const v = wB * wF * (mB - mF) ** 2;
          if (v > mejor) { mejor = v; t = i; }
        }
      }
      for (let j = 0; j < gris.length; j++) out[j] = modo === 'otsu' ? (gris[j] > t ? 255 : 0) : gris[j];
    }
    // Si quedó más oscuro que claro (números claros sobre fondo oscuro), se invierte
    if (modo !== 'gris') { let claros = 0; for (let j = 0; j < out.length; j++) if (out[j]) claros++; if (claros < out.length / 2) for (let j = 0; j < out.length; j++) out[j] = 255 - out[j]; }
    for (let i = 0, j = 0; i < d.length; i += 4, j++) d[i] = d[i + 1] = d[i + 2] = out[j];
    cx.putImageData(img, 0, 0);
    return cv;
  }

  // ---------- Entender el texto leído ----------
  const seg = (t) => U.parseTiempo(t);
  const fmt = (s) => U.fmtTiempo(s);
  // Arregla letras que el lector confunde con números (O→0, l→1, S→5…) dentro de palabras numéricas
  function limpiarLinea(l) {
    return l.replace(/[“”"']/g, '').replace(/[;,](?=\d)/g, '.').replace(/(?<=\d)[;](?=\d)/g, ':')
      .replace(/\S+/g, (w) => (/\d/.test(w) && /^[\dOoQDIlLiSsBZz:.\/]+$/.test(w)
        ? w.replace(/[OoQD]/g, '0').replace(/[IlLi]/g, '1').replace(/[Ss]/g, '5').replace(/B/g, '8').replace(/[Zz]/g, '2') : w));
  }
  // Un número del PM5 leído sin los ":" o "." ("1503" = 1:50.3, "4000" = 4:00.0): posibles tiempos en segundos
  function tiemposDe(tok) {
    const D = tok.replace(/\D/g, '');
    const out = [];
    const probar = (d) => {
      const L = d.length;
      if (L >= 4) { const m = d.slice(0, L - 3), ss = +d.slice(L - 3, L - 1), t = +d[L - 1]; if (ss < 60 && m.length <= 3) out.push(+m * 60 + ss + t / 10); }
      if (L >= 3 && L <= 4) { const m = d.slice(0, L - 2), ss = +d.slice(L - 2); if (ss < 60) out.push(+m * 60 + ss); }
    };
    if (D.length >= 3 && D.length <= 7) probar(D);
    // Un carácter de más leído al principio o al final
    if (D.length >= 5 && D.length <= 8) { probar(D.slice(1)); probar(D.slice(0, -1)); }
    return [...new Set(out)].filter((x) => x > 0);
  }
  const RX_TOK = /[\dOoQDIlLiSsBZz$+][\dOoQDIlLiSsBZz:.,;$+]*/g;
  // Una fila de la tabla: tiempo · metros · /500 · paladas. Alcanza con dos de los tres primeros
  // si la cuenta tiempo × 500 / metros = parcial cierra; el que falta se calcula.
  const RX_FECHA = /\b(ene|feb|mar|abr|may|jun|jul|ago|sep|set|oct|nov|dic|jan|apr|aug|dec)\b.*\b20\d\d\b/i;
  function fila(linea) {
    if (RX_FECHA.test(linea)) return null; // la línea de la fecha ("Dic 26 2026")
    const l = limpiarLinea(linea).replace(/[$+]/g, '4');
    // "153224" = parcial 1:53.2 y paladas 24 leídos pegados
    const toks = (l.match(RX_TOK) || []).filter((w) => /\d/.test(w))
      .flatMap((w) => (/^1\d{3}(1[2-9]|[2-5]\d)$/.test(w) ? [w.slice(0, 4), w.slice(4)] : [w]));
    if (toks.length < 2) return null;
    const cand = toks.map((w, i) => {
      const D = w.replace(/\D/g, '');
      return { i, D, tiempos: tiemposDe(w), metros: !/[:.,]/.test(w) && /^\d{3,5}$/.test(D) && +D >= 100 && +D <= 30000 ? +D : null, spm: /^\d{2}$/.test(D) && +D >= 12 && +D <= 60 ? +D : null };
    });
    const cierra = (t, m, p) => Math.abs(t * 500 / m - p) / p < 0.012;
    let mejor = null;
    // 1) Los tres leídos y la cuenta cierra
    for (const a of cand) for (const b of cand) if (b.i > a.i && b.metros) for (const c of cand) if (c.i > b.i) {
      for (const t of a.tiempos) for (const p of c.tiempos) if (p >= 60 && p <= 240 && cierra(t, b.metros, p)) { mejor = mejor || { tiempo: t, metros: b.metros, parcial: p, i: c.i, ok: 3 }; }
    }
    // 2) Metros y parcial leídos: el tiempo se calcula
    if (!mejor) for (const b of cand) if (b.metros) for (const c of cand) if (c.i > b.i && !mejor) {
      const p = c.tiempos.find((x) => x >= 60 && x <= 240);
      if (p) mejor = { tiempo: +(p * b.metros / 500).toFixed(1), metros: b.metros, parcial: p, i: c.i, ok: 2, calc: 'tiempo' };
    }
    // 3) Tiempo y metros leídos: el parcial se calcula
    if (!mejor) for (const a of cand) for (const b of cand) if (b.i > a.i && b.metros && !mejor) {
      const t = a.tiempos.find((x) => x >= 30);
      if (t && t * 500 / b.metros >= 70 && t * 500 / b.metros <= 200) mejor = { tiempo: t, metros: b.metros, parcial: +(t * 500 / b.metros).toFixed(1), i: b.i, ok: 2, calc: 'parcial' };
    }
    if (!mejor) {
      // 4) Solo el parcial y las paladas: los metros salen después con el tiempo de los demás intervalos
      const c = cand.find((x) => x.tiempos.some((t) => t >= 60 && t <= 240) && cand.some((y) => y.i > x.i && y.spm));
      if (!c) return null;
      return { soloParcial: c.tiempos.find((t) => t >= 60 && t <= 240), spm: cand.find((y) => y.i > c.i && y.spm).spm };
    }
    const spm = (cand.find((x) => x.i > mejor.i && x.spm) || {}).spm ?? null;
    return { metros: mejor.metros, tiempo: mejor.tiempo, parcial: mejor.parcial, spm, ok: mejor.ok, calc: mejor.calc || null };
  }
  // Intervalos con el mismo tiempo (8×4:00): los tiempos calculados se redondean al que se repite
  function ajustarTiempos(filas) {
    const leidos = filas.filter((f) => !f.calc).map((f) => Math.round(f.tiempo * 10) / 10);
    const cuenta = {}; leidos.forEach((t) => { cuenta[t] = (cuenta[t] || 0) + 1; });
    const moda = Object.entries(cuenta).sort((a, b) => b[1] - a[1])[0];
    if (!moda || moda[1] < 2) return filas.filter((f) => !f.soloParcial);
    const tm = Number(moda[0]);
    return filas.map((f) => (f.soloParcial ? { metros: Math.round(tm * 500 / f.soloParcial), tiempo: tm, parcial: f.soloParcial, spm: f.spm, calc: 'metros' }
      : f.calc === 'tiempo' && Math.abs(f.tiempo - tm) / tm < 0.02 ? { ...f, tiempo: tm } : f));
  }
  const cerca = (a, b, tol) => a && b && Math.abs(a - b) / b <= tol;
  // Recibe el texto de una foto y devuelve una sesión en el formato de la app (o null)
  function interpretar(texto) {
    const filas = ajustarTiempos(String(texto || '').split(/\r?\n/).map(fila).filter(Boolean));
    if (!filas.length) return null;
    let series = filas, total = null;
    // En el PM5 la primera fila es el total de la sesión: si las demás suman eso, se saca
    if (filas.length >= 2) {
      const [tot, ...rest] = filas;
      const sm = rest.reduce((a, r) => a + r.metros, 0), st = rest.reduce((a, r) => a + r.tiempo, 0);
      if (cerca(sm, tot.metros, 0.06) || cerca(st, tot.tiempo, 0.06)) { series = rest; total = tot; }
      else if (rest.every((r) => r.metros === tot.metros && Math.abs(r.tiempo - tot.tiempo) < 1)) series = [tot];
    }
    // Seguridad: si no se pueden comprobar con la cuenta (tiempo, metros y parcial leídos y que
    // cierren) al menos 2 filas y el 40 % de ellas, no se muestra nada: mejor que datos falsos
    const verificadas = series.filter((r) => r.ok === 3).length;
    if (verificadas < Math.min(2, series.length) || verificadas / series.length < 0.4) return null;
    const iguales = (k) => series.every((r) => Math.abs(r[k] - series[0][k]) <= (k === 'metros' ? 2 : 1));
    const totalM = series.reduce((a, r) => a + r.metros, 0);
    const minutos = (t) => `${fmt(t).replace(/\.0$/, '')}`;
    // Un trabajo continuo (2000 m, 30 minutos) con sus parciales, o intervalos con descanso ("rest", "r")
    const intervalos = /interval|rest\b|\br\s?\d|\d\s?r\b/i.test(texto);
    let descripcion;
    if (total && !intervalos) descripcion = Math.abs(total.tiempo % 60) < 0.5 && total.metros % 100 ? minutos(total.tiempo) : `${total.metros}m`;
    else descripcion = series.length === 1 ? `${series[0].metros}m`
      : iguales('metros') ? `${series.length}x${series[0].metros}m`
      : iguales('tiempo') ? `${series.length}x${minutos(series[0].tiempo)}` : `${totalM}m`;
    return {
      medio: 'ergo', fecha: null, descripcion,
      series: series.map((r) => ({ metros: r.metros, tiempo: +r.tiempo.toFixed(1), spm: r.spm, ppm: null })),
    };
  }

  // ---------- Leer las fotos ----------
  async function leer(files, onEstado = () => {}) {
    files = [...files].slice(0, 6);
    onEstado('Preparando el lector del celular…');
    const w = await worker(onEstado);
    const sesiones = [];
    for (let i = 0; i < files.length; i++) {
      onEstado(files.length > 1 ? `Leyendo la foto ${i + 1} de ${files.length} con el lector del celular…` : 'Leyendo la pantalla con el lector del celular…');
      // Primero con el umbral por zonas (aguanta sombras); si lee pocas filas, se prueba de otras formas
      let s = null;
      for (const modo of ['local', 'otsu', 'gris']) {
        const cv = await preparar(files[i], modo);
        const { data } = await w.recognize(cv);
        const x = interpretar(data.text);
        if (x && (!s || x.series.length > s.series.length)) s = x;
        if (s && s.series.length >= 3) break;
      }
      if (s) sesiones.push(s);
    }
    // Varias fotos del mismo entreno (resumen + parciales): quedarse con la que tiene más filas
    sesiones.sort((a, b) => b.series.length - a.series.length);
    return { sesiones: sesiones.slice(0, 1), local: true };
  }

  return { leer, interpretar };
})();
