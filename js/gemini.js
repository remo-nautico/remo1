/* ============================================================
   REMO · Lectura de fotos con Google Gemini
   ------------------------------------------------------------
   El deportista saca una foto a la pantalla del ergómetro (PM5
   de Concept2, RP3, etc.) o del cuenta remadas del bote (NK
   SpeedCoach, CoxBox, relojes) y Gemini devuelve los datos en
   JSON. La app los muestra para revisar antes de guardar.
   ============================================================ */
const Gemini = (() => {
  const CFG = window.REMO_CONFIG || {};
  const MODELOS = CFG.GEMINI_MODELOS || ['gemini-flash-latest', 'gemini-2.5-flash'];
  const REINTENTOS = 3;
  const ESPERA_MS = 2000;
  const MAX_FOTOS = 6;
  const MAX_LADO = 1280;

  const PROMPT = `Sos un asistente de un club de remo. Te paso una o más fotos de:
- la pantalla de un ergómetro de remo (monitor PM5 de Concept2, RP3, WaterRower u otro), o
- la pantalla de un cuenta remadas / medidor de a bordo (NK SpeedCoach, CoxBox, Garmin, reloj) usado en el agua.
Devolvé los entrenamientos que veas siguiendo el esquema JSON pedido.
Reglas:
- "medio": "ergo" si es un ergómetro, "agua" si es un medidor de bote.
- Si varias fotos son del MISMO entrenamiento (ej: resumen + pantalla de intervalos/parciales), unilas en UNA sola sesión.
- Si son entrenamientos DISTINTOS, devolvé una sesión por cada uno.
- "descripcion": texto corto del trabajo, ej "8x500m", "4x10:00", "2000m", "60:00".
- Tiempos siempre como texto "m:ss.d" o "h:mm:ss" (ej "1:47.6", "7:14.8", "1:00:00.0").
- "parcial" es el promedio /500m. "spm" son paladas por minuto (s/m o SPM). "ppm" es el pulso (corazón) si aparece.
- En "series" va un elemento por cada intervalo o parcial, en orden, con sus metros, tiempo, parcial, spm, ppm y vatios.
  En un PM5 la primera fila de la tabla es el total o promedio de la sesión: NO la repitas como serie.
- Si un dato no se ve, poné null. No inventes datos.`;

  const T = (t) => ({ type: t, nullable: true });
  const ESQUEMA = {
    type: 'OBJECT',
    properties: {
      sesiones: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            medio: T('STRING'), fecha: T('STRING'), descripcion: T('STRING'),
            metros: T('NUMBER'), tiempo: T('STRING'), parcial: T('STRING'),
            spm: T('NUMBER'), ppm: T('NUMBER'), vatios: T('NUMBER'),
            series: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                properties: { metros: T('NUMBER'), tiempo: T('STRING'), parcial: T('STRING'), spm: T('NUMBER'), ppm: T('NUMBER'), vatios: T('NUMBER') },
              },
            },
          },
        },
      },
    },
    required: ['sesiones'],
  };

  // La clave NO está en el navegador: la app le pide a la función "gemini"
  // de Supabase que llame a Gemini (ver supabase/functions/gemini).
  const URL_FUNCION = `${(CFG.SUPABASE_URL || '').replace(/\/$/, '')}/functions/v1/gemini`;
  async function llamar(payload) {
    const token = await DB.token();
    if (!token) throw new Error('Tu sesión venció: volvé a entrar.');
    return fetch(URL_FUNCION, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, apikey: CFG.SUPABASE_KEY },
      body: JSON.stringify(payload),
    });
  }
  const SIN_FUNCION = 'Falta instalar la función "gemini" en Supabase (ver README → Foto + IA).';

  // Para el entrenador: ¿la IA está lista? → { ok, configurada } o { ok: false, motivo }
  async function estado() {
    try {
      const res = await llamar({ ping: true });
      if (res.status === 404) return { ok: false, motivo: SIN_FUNCION };
      const j = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, motivo: j.error?.message || `La función respondió ${res.status}.` };
      return { ok: true, configurada: !!j.configurada };
    } catch (e) {
      return { ok: false, motivo: 'No se pudo conectar con Supabase.' };
    }
  }

  // Reduce la foto antes de enviarla: sube más rápido y gasta menos cuota
  async function fotoABase64(file) {
    try {
      const bmp = await createImageBitmap(file);
      const k = Math.min(1, MAX_LADO / Math.max(bmp.width, bmp.height));
      const cv = document.createElement('canvas');
      cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
      cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
      if (bmp.close) bmp.close();
      const url = cv.toDataURL('image/jpeg', 0.85);
      return { mime: 'image/jpeg', data: url.split(',')[1], url };
    } catch (e) {
      return new Promise((resolve, reject) => {
        const rd = new FileReader();
        rd.onload = () => resolve({ mime: file.type || 'image/jpeg', data: String(rd.result).split(',')[1] || '', url: String(rd.result) });
        rd.onerror = () => reject(new Error('No se pudo leer la imagen.'));
        rd.readAsDataURL(file);
      });
    }
  }

  async function analizar(files, onEstado = () => {}) {
    files = [...files].slice(0, MAX_FOTOS);
    onEstado('Preparando fotos…');
    const fotos = await Promise.all(files.map(fotoABase64));
    const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
    const cuerpo = (modelo) => {
      const generationConfig = { responseMimeType: 'application/json', responseSchema: ESQUEMA };
      if (/gemini-3/.test(modelo)) generationConfig.thinkingConfig = { thinkingLevel: 'low' };
      return ({
        contents: [{ parts: [{ text: PROMPT }, ...fotos.map((f) => ({ inline_data: { mime_type: f.mime, data: f.data } }))] }],
        generationConfig,
      });
    };

    let data = null;
    let ultimo = 'Gemini no respondió.';
    const registro = [];
    modelos:
    for (let m = 0; m < MODELOS.length; m++) {
      const modelo = MODELOS[m];
      for (let intento = 1; intento <= REINTENTOS; intento++) {
        onEstado(m === 0 && intento === 1 ? 'Leyendo la pantalla con IA…' : `Reintentando (${modelo})…`);
        let res;
        try {
          res = await llamar({ modelo, cuerpo: cuerpo(modelo) });
        } catch (e) {
          ultimo = 'no hay conexión con Gemini.';
          if (intento < REINTENTOS) { await esperar(ESPERA_MS * 2 ** (intento - 1)); continue; }
          continue modelos;
        }
        if (res.ok) { data = await res.json(); break modelos; }
        if (res.status === 404) throw new Error(SIN_FUNCION);
        let detalle = '', propio = false;
        try { const j = await res.json(); detalle = j.error?.message || ''; propio = !!j.remo; } catch (e) { /* nada */ }
        // Errores de la función (sesión, permisos, falta la clave): no tiene sentido reintentar
        if (propio && res.status !== 502) throw new Error(detalle);
        registro.push(`${modelo}: ${res.status}`);
        if (res.status === 400 && /api key/i.test(detalle)) throw new Error('la clave de Gemini no es válida.');
        if (res.status === 403) throw new Error('la clave de Gemini no tiene permiso (revisá las restricciones de la clave).');
        if (res.status === 429) { ultimo = 'se alcanzó el límite gratuito por ahora, probá en un minuto.'; continue modelos; }
        if ([500, 503, 504].includes(res.status)) {
          ultimo = 'los servidores de la IA están con mucha demanda, probá en un rato.';
          if (intento < REINTENTOS) { await esperar(ESPERA_MS * 2 ** (intento - 1) + Math.random() * 500); continue; }
          continue modelos;
        }
        ultimo = detalle || `Gemini respondió ${res.status}`;
        continue modelos;
      }
    }
    if (!data) throw new Error(ultimo + (registro.length ? ` [${[...new Set(registro)].join(' · ')}]` : ''));
    const texto = (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
    const i0 = texto.indexOf('{'), i1 = texto.lastIndexOf('}');
    if (i0 === -1 || i1 <= i0) throw new Error('la IA no devolvió datos legibles, probá con otra foto.');
    let obj;
    try { obj = JSON.parse(texto.slice(i0, i1 + 1)); } catch (e) { throw new Error('la IA no devolvió un JSON válido.'); }
    const sesiones = Array.isArray(obj.sesiones) ? obj.sesiones : [];
    return { sesiones: sesiones.map(normalizar), fotos };
  }

  // Pasa la sesión de la IA al formato de series de la app (segundos y números)
  function normalizar(s) {
    let series = (s.series || []).map((x) => {
      const metros = x.metros != null ? Number(x.metros) : null;
      let tiempo = U.parseTiempo(x.tiempo);
      const parcial = U.parseTiempo(x.parcial);
      if (!tiempo && metros && parcial) tiempo = +(parcial * metros / 500).toFixed(1);
      return { metros, tiempo, spm: x.spm ?? null, ppm: x.ppm ?? null };
    }).filter((x) => x.metros || x.tiempo);
    if (!series.length) {
      const metros = s.metros != null ? Number(s.metros) : null;
      let tiempo = U.parseTiempo(s.tiempo);
      const parcial = U.parseTiempo(s.parcial);
      if (!tiempo && metros && parcial) tiempo = +(parcial * metros / 500).toFixed(1);
      if (metros || tiempo) series = [{ metros, tiempo, spm: s.spm ?? null, ppm: s.ppm ?? null }];
    }
    return {
      medio: s.medio === 'agua' ? 'agua' : 'ergo',
      fecha: /^\d{4}-\d{2}-\d{2}$/.test(s.fecha || '') ? s.fecha : null,
      descripcion: (s.descripcion || '').trim(),
      series,
    };
  }

  return { analizar, estado, MAX_FOTOS };
})();
