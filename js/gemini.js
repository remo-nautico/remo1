/* ============================================================
   REMO · Lectura de fotos con IA (Claude Haiku o Google Gemini)
   ------------------------------------------------------------
   El deportista saca una foto a la pantalla del ergómetro (PM5
   de Concept2, RP3, etc.) o del cuenta remadas del bote (NK
   SpeedCoach, CoxBox, relojes) y Gemini devuelve los datos en
   JSON. La app los muestra para revisar antes de guardar.
   Si la función "claude" de Supabase está instalada y tiene la clave
   (ANTHROPIC_API_KEY), se usa Claude Haiku 5.5 (pago, muy barato).
   Si no, Gemini (gratis), como siempre.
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
  const SIN_FUNCION = 'Falta instalar la función "gemini" en Supabase (ver README → Foto + IA).';

  // ---- Solución temporal: clave propia guardada SOLO en este dispositivo ----
  // Mientras la función de Supabase no esté instalada (responde 404), la app
  // puede llamar a Gemini directo con una clave que la persona pega en su
  // celular. No se sube a la base ni se comparte con nadie.
  const CLAVE_LS = 'remo-gemini-clave';
  const claveLocal = () => { try { return (localStorage.getItem(CLAVE_LS) || '').trim(); } catch (e) { return ''; } };
  const guardarClave = (k) => { try { k ? localStorage.setItem(CLAVE_LS, k.trim()) : localStorage.removeItem(CLAVE_LS); } catch (e) { /* nada */ } };
  let directo = false; // ya se vio que la función no existe en esta sesión

  // ---- Claude (función "claude" de Supabase) ----
  const URL_CLAUDE = `${(CFG.SUPABASE_URL || '').replace(/\/$/, '')}/functions/v1/claude`;
  let sinClaude = false; // no está instalada o no tiene clave: usar Gemini directo en esta sesión
  async function pedirClaude(payload) {
    const token = await DB.token();
    if (!token) return null;
    try {
      return await fetch(URL_CLAUDE, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, apikey: CFG.SUPABASE_KEY },
        body: JSON.stringify(payload),
      });
    } catch (e) { return null; }
  }
  // Devuelve las sesiones leídas por Claude, null si Claude no está disponible, o tira el error de Claude
  async function conClaude(fotos) {
    if (sinClaude) return null;
    const res = await pedirClaude({ fotos: fotos.map((f) => ({ mime: f.mime, data: f.data })) });
    if (!res) return null;
    if (res.status === 404 || res.status === 412) { sinClaude = true; return null; }
    const j = await res.json().catch(() => ({}));
    if (res.ok && Array.isArray(j.sesiones)) return j.sesiones;
    const e = new Error(j.error?.message || `Claude respondió ${res.status}.`);
    e.claude = true; e.status = res.status; e.codigo = j.error?.codigo;
    throw e;
  }

  function sinFuncion() { const e = new Error(SIN_FUNCION); e.sinFuncion = true; return e; }

  async function llamarDirecto(payload) {
    if (payload.ping) return new Response(JSON.stringify({ ok: true, configurada: true, temporal: true }), { headers: { 'Content-Type': 'application/json' } });
    return fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(payload.modelo)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': claveLocal() },
      body: JSON.stringify(payload.cuerpo),
    });
  }

  async function llamar(payload) {
    if (directo && claveLocal()) return llamarDirecto(payload);
    const token = await DB.token();
    if (!token) {
      if (claveLocal()) return llamarDirecto(payload);
      throw new Error('Tu sesión venció: volvé a entrar.');
    }
    const res = await fetch(URL_FUNCION, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, apikey: CFG.SUPABASE_KEY },
      body: JSON.stringify(payload),
    });
    if (res.status === 404 && claveLocal()) { directo = true; return llamarDirecto(payload); }
    return res;
  }

  // Modal para pegar la clave temporal. Devuelve true si se guardó una clave.
  function pedirClave({ motivo = '' } = {}) {
    return new Promise((resolve) => {
      let ok = false;
      const hay = !!claveLocal();
      U.modal({
        titulo: 'Clave temporal de Gemini',
        sub: 'Foto + IA',
        ancho: 460,
        html: `${motivo ? `<p class="small" style="margin-top:0">${U.esc(motivo)}</p>` : ''}
          <p class="small muted" style="margin-top:0">Mientras no esté lista la función de Supabase, podés pegar una clave de Gemini para usar las fotos <b>en este dispositivo</b>. Se guarda solo acá: no se sube a la base ni la ve nadie más.</p>
          <ol class="small muted" style="padding-left:18px;margin:0 0 12px">
            <li>Entrá a <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a> y tocá <b>Create API key</b> (es gratis).</li>
            <li>Copiala y pegala acá abajo.</li>
          </ol>
          <div class="field"><label>Clave</label><input class="input mono" data-clave autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="AIza…" value="${U.esc(claveLocal())}"></div>
          <div class="row gap end mt">
            ${hay ? '<button class="btn ghost danger" data-borrar>Borrar clave</button>' : ''}
            <button class="btn ghost" data-close>Cancelar</button>
            <button class="btn primary" data-ok>Guardar</button></div>`,
        onMount: (el, close) => {
          const inp = el.querySelector('[data-clave]');
          el.querySelector('[data-ok]').onclick = () => {
            const k = inp.value.trim();
            if (!/^[A-Za-z0-9_\-]{20,}$/.test(k)) { U.toast('Esa clave no parece válida: copiala completa desde AI Studio.', 'error'); return; }
            guardarClave(k); ok = true; U.toast('Clave guardada en este dispositivo', 'ok'); close();
          };
          const b = el.querySelector('[data-borrar]');
          if (b) b.onclick = () => { guardarClave(''); directo = false; U.toast('Clave borrada', 'ok'); close(); };
        },
        onClose: () => resolve(ok),
      });
    });
  }

  // Para el entrenador: ¿la IA está lista? → { ok, configurada } o { ok: false, motivo }
  async function estado() {
    const rc = await pedirClaude({ ping: true });
    if (rc && rc.ok) {
      const j = await rc.json().catch(() => ({}));
      if (j.configurada) return { ok: true, configurada: true, ia: 'Claude Haiku 5.5' };
    }
    try {
      const res = await llamar({ ping: true });
      if (res.status === 404) return { ok: false, sinFuncion: true, motivo: SIN_FUNCION };
      const j = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, motivo: j.error?.message || `La función respondió ${res.status}.` };
      return { ok: true, configurada: !!j.configurada, temporal: !!j.temporal, ia: 'Gemini' };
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
    // 1) Claude, si está instalado. Si falla por algo pasajero, se prueba con Gemini.
    let errClaude = null;
    onEstado('Leyendo la pantalla con IA…');
    try {
      const ses = await conClaude(fotos);
      if (ses) return { sesiones: ses.map(normalizar), fotos };
    } catch (e) {
      // Sesión vencida o cuenta fuera del club: Gemini daría el mismo error
      if ([401, 403].includes(e.status)) throw e;
      errClaude = e;
    }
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
        if (res.status === 404 && !directo) { if (errClaude) throw new Error(errClaude.message); throw sinFuncion(); }
        let detalle = '', propio = false;
        try { const j = await res.json(); detalle = j.error?.message || ''; propio = !!j.remo; } catch (e) { /* nada */ }
        // Errores de la función (sesión, permisos, falta la clave): no tiene sentido reintentar
        if (propio && res.status !== 502) throw new Error(errClaude && res.status === 412 ? errClaude.message : detalle);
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
    if (!data) {
      if (errClaude) throw new Error(errClaude.message.replace(/\.$/, '') + ' (y Gemini tampoco respondió).');
      throw new Error(ultimo + (registro.length ? ` [${[...new Set(registro)].join(' · ')}]` : ''));
    }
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

  // Lee la respuesta pegada desde otra IA (ChatGPT, Gemini, Claude…): busca el JSON y lo normaliza
  function desdeTexto(texto) {
    const t = String(texto || '').replace(/```(?:json)?/gi, '');
    const i0 = t.indexOf('{'), i1 = t.lastIndexOf('}');
    if (i0 === -1 || i1 <= i0) throw new Error('no encontré los datos en lo que pegaste. Copiá la respuesta completa de la IA.');
    let obj;
    try { obj = JSON.parse(t.slice(i0, i1 + 1)); } catch (e) { throw new Error('la respuesta no tiene el formato pedido. Pedile a la IA que responda solo con el JSON.'); }
    const lista = Array.isArray(obj.sesiones) ? obj.sesiones : obj.series ? [obj] : [];
    return lista.map(normalizar).filter((s) => s.series.length);
  }

  return { analizar, desdeTexto, estado, pedirClave, tieneClave: () => !!claveLocal(), MAX_FOTOS };
})();
