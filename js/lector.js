/* ============================================================
   REMO · Lector propio de pantallas (respaldo de Gemini)
   ------------------------------------------------------------
   Corre en el celular, sin internet, sin clave y gratis. Usa
   Tesseract (reconocimiento de texto libre, js/vendor/tesseract) y
   reglas propias para entender la tabla del PM5 / cuenta remadas:
   tiempo · metros · /500 m · paladas por minuto.

   Es menos preciso que Gemini, por eso es la SEGUNDA opción: se usa
   solo cuando Gemini no anda. Cada fila se comprueba con la cuenta
   tiempo × 500 / metros = parcial, así no se cuelan números mal leídos.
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
  async function preparar(file, umbral) {
    const bmp = await createImageBitmap(file);
    const k = Math.min(2.5, 1800 / Math.max(bmp.width, bmp.height));
    const cv = document.createElement('canvas');
    cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
    const cx = cv.getContext('2d');
    cx.drawImage(bmp, 0, 0, cv.width, cv.height);
    if (bmp.close) bmp.close();
    const img = cx.getImageData(0, 0, cv.width, cv.height), d = img.data;
    const gris = new Uint8ClampedArray(d.length / 4);
    const hist = new Array(256).fill(0);
    for (let i = 0, j = 0; i < d.length; i += 4, j++) { const g = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) | 0; gris[j] = g; hist[g]++; }
    // Umbral de Otsu: separa números del fondo sin importar la luz de la foto
    let t = 128;
    if (umbral) {
      const n = gris.length; let suma = 0; for (let i = 0; i < 256; i++) suma += i * hist[i];
      let sB = 0, wB = 0, mejor = 0;
      for (let i = 0; i < 256; i++) {
        wB += hist[i]; if (!wB) continue; const wF = n - wB; if (!wF) break;
        sB += i * hist[i]; const mB = sB / wB, mF = (suma - sB) / wF; const v = wB * wF * (mB - mF) ** 2;
        if (v > mejor) { mejor = v; t = i; }
      }
    }
    // Si la pantalla es oscura con números claros, se invierte (Tesseract lee mejor negro sobre blanco)
    let claros = 0; for (let j = 0; j < gris.length; j++) if (gris[j] > t) claros++;
    const invertir = claros < gris.length / 2;
    for (let i = 0, j = 0; i < d.length; i += 4, j++) {
      let g = gris[j]; if (umbral) g = g > t ? 255 : 0; if (invertir) g = 255 - g;
      d[i] = d[i + 1] = d[i + 2] = g;
    }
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
  const RX_T = /(?<![\d:.])(\d{1,2}:\d{2}:\d{2}(?:\.\d)?|\d{1,2}:\d{2}(?:\.\d)?)(?![\d:])/g;
  // Una fila de la tabla: tiempo, metros, /500 y paladas (en cualquier orden que tenga sentido)
  function fila(linea) {
    const l = limpiarLinea(linea);
    const tiempos = [...l.matchAll(RX_T)].map((m) => ({ txt: m[1], s: seg(m[1]) })).filter((x) => x.s > 0);
    const resto = l.replace(RX_T, ' ');
    const nums = [...resto.matchAll(/(?<![\d.])(\d{2,5})(?![\d.])/g)].map((m) => Number(m[1]));
    if (!tiempos.length) return null;
    const metrosC = nums.filter((n) => n >= 100 && n <= 50000);
    const spmC = nums.filter((n) => n >= 12 && n <= 60);
    const ok = (t, m, p) => t && m && p && Math.abs(t * 500 / m - p) / p < 0.035;
    let mejor = null;
    // Probar todas las combinaciones y quedarse con la que cierra la cuenta
    for (const tt of tiempos) {
      for (const pp of tiempos) {
        if (pp === tt || pp.s < 60 || pp.s > 240) continue;
        for (const m of metrosC) if (ok(tt.s, m, pp.s)) { mejor = { tiempo: tt.s, metros: m, parcial: pp.s }; break; }
        if (mejor) break;
      }
      if (mejor) break;
    }
    if (!mejor) return null;
    const usados = [mejor.metros];
    const spm = spmC.find((n) => !usados.includes(n)) ?? null;
    return { metros: mejor.metros, tiempo: mejor.tiempo, parcial: mejor.parcial, spm: spm && spm <= 60 ? spm : null };
  }
  const cerca = (a, b, tol) => a && b && Math.abs(a - b) / b <= tol;
  // Recibe el texto de una foto y devuelve una sesión en el formato de la app (o null)
  function interpretar(texto) {
    const filas = String(texto || '').split(/\r?\n/).map(fila).filter(Boolean);
    if (!filas.length) return null;
    let series = filas, total = null;
    // En el PM5 la primera fila es el total de la sesión: si las demás suman eso, se saca
    if (filas.length >= 2) {
      const [tot, ...rest] = filas;
      const sm = rest.reduce((a, r) => a + r.metros, 0), st = rest.reduce((a, r) => a + r.tiempo, 0);
      if (cerca(sm, tot.metros, 0.06) || cerca(st, tot.tiempo, 0.06)) { series = rest; total = tot; }
      else if (rest.every((r) => r.metros === tot.metros && Math.abs(r.tiempo - tot.tiempo) < 1)) series = [tot];
    }
    const iguales = (k) => series.every((r) => Math.abs(r[k] - series[0][k]) <= (k === 'metros' ? 2 : 1));
    const totalM = series.reduce((a, r) => a + r.metros, 0);
    const minutos = (t) => `${fmt(t).replace(/\.0$/, '')}`;
    // Un trabajo continuo (2000 m, 30 minutos) con sus parciales, o intervalos con descanso ("rest", "r")
    const intervalos = /interval|rest\b|\br\s?\d/i.test(texto);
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
      // Primero en blanco y negro; si no sale nada, con la foto en grises
      let s = null;
      for (const umbral of [true, false]) {
        const cv = await preparar(files[i], umbral);
        const { data } = await w.recognize(cv);
        s = interpretar(data.text);
        if (s) break;
      }
      if (s) sesiones.push(s);
    }
    // Varias fotos del mismo entreno (resumen + parciales): quedarse con la que tiene más filas
    sesiones.sort((a, b) => b.series.length - a.series.length);
    return { sesiones: sesiones.slice(0, 1), local: true };
  }

  return { leer, interpretar };
})();
