/* ============================================================
   REMO · Lectura de fotos con IA (Claude, y Gemini de respaldo)
   ------------------------------------------------------------
   El deportista saca una foto a la pantalla del ergómetro (PM5
   de Concept2, RP3, etc.) o del cuenta remadas del bote (NK
   SpeedCoach, CoxBox, relojes) y la IA devuelve los datos en
   JSON. La app los muestra para revisar antes de guardar.
   ============================================================ */
const Gemini = (() => {
  const CFG = window.REMO_CONFIG || {};
  // "claude": qué modelo de Claude se usa lo decide la función de Supabase. Si no tiene la clave, se sigue con Gemini.
  const MODELOS = ['claude', ...(CFG.GEMINI_MODELOS || ['gemini-flash-latest', 'gemini-2.5-flash'])];
  const SIN_CLAUDE_MS = 10 * 60e3;
  let sinClaudeHasta = 0; // la función todavía no tiene Claude: no se le vuelve a preguntar por un rato
  const REINTENTOS = 3;
  const ESPERA_MS = 2000;
  const MAX_FOTOS = 6;   // fotos por trabajo
  const POR_PEDIDO = 3;  // se mandan de a 3 imágenes por pedido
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
- El trabajo puede ser DE CORRIDO (una sola pieza sin descansos, con parciales) y no por intervalos. En ese caso el monitor muestra una columna ACUMULADA: el tiempo (5:00, 10:00, 15:00…) o los metros (500, 1000, 1500…). Poné en cada serie lo de ESE parcial, no lo acumulado: si dice 10:00 y el parcial anterior dice 5:00, su tiempo es "5:00.0". La "descripcion" es el total de la pieza, ej "35:00" o "5000m", sin "x".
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

  // Si Gemini se quedó sin cuota gratis, no se insiste por una hora: las fotos esperan en la fila
  const SIN_CUOTA_LS = 'remo-ia-sin-cuota';
  const HORAS_SIN_CUOTA = 1;
  const sinCuotaHasta = () => { try { return Number(localStorage.getItem(SIN_CUOTA_LS) || 0); } catch (e) { return 0; } };
  const marcarSinCuota = (on) => { try { on ? localStorage.setItem(SIN_CUOTA_LS, String(Math.min(Date.now() + HORAS_SIN_CUOTA * 3600e3, UsoIA.reinicio()))) : localStorage.removeItem(SIN_CUOTA_LS); } catch (e) { /* nada */ } };

  function sinFuncion() { const e = new Error(SIN_FUNCION); e.sinFuncion = true; return e; }

  async function llamarDirecto(payload) {
    if (payload.ping) return new Response(JSON.stringify({ ok: true, configurada: true, temporal: true }), { headers: { 'Content-Type': 'application/json' } });
    // La clave temporal es de Gemini: Claude solo se usa desde Supabase
    if (payload.modelo === 'claude') return new Response(JSON.stringify({ remo: true, error: { codigo: 'sin_claude' } }), { status: 412 });
    const clave = claveLocal();
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(payload.modelo)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': clave },
      body: JSON.stringify(payload.cuerpo),
    });
    res.claveUso = UsoIA.huella(clave); // a qué clave se le cuenta el pedido (ver js/uso-ia.js)
    return res;
  }

  async function llamar(payload) {
    if (directo && claveLocal()) return llamarDirecto(payload);
    const token = await DB.token();
    if (!token) {
      if (claveLocal()) return llamarDirecto(payload);
      const e = new Error('Tu sesión venció: volvé a entrar.'); e.sesion = true; throw e;
    }
    const pedir = (t) => fetch(URL_FUNCION, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}`, apikey: CFG.SUPABASE_KEY },
      body: JSON.stringify(payload),
    });
    let res = await pedir(token);
    // La función no aceptó la sesión: se renueva y se prueba una vez más
    if (res.status === 401) { const nuevo = await DB.renovarToken(); if (nuevo) res = await pedir(nuevo); }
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
            guardarClave(k); marcarSinCuota(false); ok = true; U.toast('Clave guardada en este dispositivo', 'ok'); close();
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
    try {
      const res = await llamar({ ping: true });
      if (res.status === 404) return { ok: false, sinFuncion: true, motivo: SIN_FUNCION };
      const j = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, motivo: j.error?.message || `La función respondió ${res.status}.` };
      return { ok: true, configurada: !!j.configurada, claude: !!j.claude, gemini: j.gemini !== false, temporal: !!j.temporal };
    } catch (e) {
      return { ok: false, motivo: e.sesion ? e.message : 'No se pudo conectar con Supabase.' };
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

  // Más de 3 fotos: se mandan en grupos de 3 y se juntan las sesiones
  async function analizar(files, onEstado = () => {}) {
    files = [...files].slice(0, MAX_FOTOS);
    if (files.length <= POR_PEDIDO) return analizarGrupo(files, onEstado, null);
    const sesiones = [], fotos = [];
    for (let i = 0; i < files.length; i += POR_PEDIDO) {
      const r = await analizarGrupo(files.slice(i, i + POR_PEDIDO), (t, d) => onEstado(`${t} (fotos ${i + 1}–${Math.min(i + POR_PEDIDO, files.length)})`, d), null);
      sesiones.push(...r.sesiones); fotos.push(...r.fotos);
    }
    // Las fotos del mismo trabajo: si todas son ergo o agua, se unen en una sesión
    const unidas = sesiones.length > 1 && sesiones.every((s) => s.medio === sesiones[0].medio)
      ? [{ ...sesiones[0], series: sesiones.flatMap((s) => s.series) }] : sesiones;
    return { sesiones: unidas, fotos };
  }
  // Lote: fotos de varios trabajos (de a 3 imágenes) en UN solo pedido, cada trabajo con su código.
  // items: [{ codigo: 'F1', files: [File] }] → { F1: [sesiones], F2: [...] }
  async function analizarLote(items, onEstado = () => {}) {
    const files = items.flatMap((it) => it.files);
    const etiquetas = []; let k = 0;
    items.forEach((it) => { etiquetas[k] = `Trabajo ${it.codigo} (${it.files.length === 1 ? '1 foto' : it.files.length + ' fotos'}):`; k += it.files.length; });
    const r = await analizarGrupo(files, onEstado, { etiquetas, codigos: items.map((it) => it.codigo) });
    return r.lote;
  }
  const PROMPT_LOTE = `Las fotos son de VARIOS deportistas distintos. Antes de las fotos de cada trabajo va su código (F1, F2…).
Respondé un elemento en "fotos" por cada código, con sus "sesiones" (mismas reglas). No mezcles datos de códigos distintos.
Si no podés leer un trabajo, poné "sesiones": [] para ese código.`;
  const ESQUEMA_LOTE = { type: 'OBJECT', properties: { fotos: { type: 'ARRAY', items: { type: 'OBJECT', properties: { codigo: { type: 'STRING' }, sesiones: ESQUEMA.properties.sesiones } } } }, required: ['fotos'] };

  // onEstado(texto, detalle): sin detalle es lo que está haciendo; con detalle { ms, mal, modelo, tokens, respuesta }
  // es un paso ya terminado, para el registro del administrador (js/proceso-ia.js).
  // No hay límite de tiempo: se espera lo que tarde.
  const MAX_MALAS = 2; // respuestas que no se entienden antes de darse por vencido (cada una gasta un pedido)
  function leerJSON(t) { try { return JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); } catch (e) { return null; } }
  async function analizarGrupo(files, onEstado, lote = null) {
    if (sinCuotaHasta() > Date.now()) { const e = new Error('se terminó la cuota gratis de la IA por ahora.'); e.sinCuota = true; throw e; }
    onEstado('Preparando fotos…');
    const fotos = await Promise.all(files.map(fotoABase64));
    const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
    const cuerpo = (modelo) => {
      const generationConfig = { responseMimeType: 'application/json', responseSchema: lote ? ESQUEMA_LOTE : ESQUEMA };
      if (/gemini-3/.test(modelo)) generationConfig.thinkingConfig = { thinkingLevel: 'low' };
      return ({
        contents: [{ parts: [{ text: lote ? PROMPT + '\n\n' + PROMPT_LOTE : PROMPT }, ...fotos.flatMap((f, i) => [
          ...(lote && lote.etiquetas[i] ? [{ text: lote.etiquetas[i] }] : []),
          { inline_data: { mime_type: f.mime, data: f.data } }])] }],
        generationConfig,
      });
    };

    let data = null, n429 = 0, nOtros = 0, malas = 0, leido = null;
    let ultimo = 'la IA no respondió.', primero = true, claudeFallo = false;
    const registro = [];
    modelos:
    for (let m = 0; m < MODELOS.length; m++) {
      const modelo = MODELOS[m], esClaude = modelo === 'claude';
      if (esClaude && sinClaudeHasta > Date.now()) continue;
      for (let intento = 1; intento <= REINTENTOS; intento++) {
        const nom = esClaude ? 'Claude' : modelo.replace(/^gemini-/, '');
        onEstado(esClaude ? 'Claude está leyendo la pantalla…' : primero && intento === 1 ? `Gemini está leyendo la pantalla (${nom})…` : intento > 1 ? `Reintentando con ${nom} (intento ${intento} de ${REINTENTOS})…` : `Probando con otro modelo (${nom})…`);
        const t0 = Date.now(), fin = (txt, x = {}) => onEstado(`${nom}: ${txt}`, { ms: Date.now() - t0, mal: true, ...x });
        let res;
        try {
          res = await llamar({ modelo, cuerpo: cuerpo(modelo) });
        } catch (e) {
          if (e.sesion) throw e;
          ultimo = 'no hay conexión con la IA.'; nOtros++; fin('sin conexión');
          if (intento < REINTENTOS) { await esperar(ESPERA_MS * 2 ** (intento - 1)); continue; }
          continue modelos;
        }
        if (res.ok) {
          try { data = await res.json(); } catch (e) { ultimo = 'se cortó la conexión con la IA.'; nOtros++; fin('se cortó la respuesta'); continue modelos; }
          if (esClaude) UsoIA.contarClaude(data.modelVersion, data.usd); else UsoIA.contar(res.claveUso, modelo, data.modelVersion);
          const texto = (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
          leido = leerJSON(texto);
          fin(leido ? 'contestó' : 'contestó algo que no se entiende', { mal: !leido, modelo: data.modelVersion || modelo, tokens: data.usageMetadata?.totalTokenCount, respuesta: texto });
          primero = false;
          if (!leido && ++malas < MAX_MALAS && m < MODELOS.length - 1) continue modelos; // puede ser cosa del modelo: se prueba con otro
          break modelos;
        }
        if (res.status === 404 && !directo) throw sinFuncion();
        let detalle = '', propio = false, info = null;
        try { const j = await res.json(); detalle = j.error?.message || ''; propio = !!j.remo; info = j.error; } catch (e) { /* nada */ }
        // Sin Claude (falta la clave, o la función es la de antes, que contesta "pedido"): sigue Gemini, sin contarlo como falla
        if (esClaude && propio && ['sin_claude', 'pedido'].includes(info?.codigo)) { sinClaudeHasta = Date.now() + SIN_CLAUDE_MS; continue modelos; }
        if (esClaude && propio && info?.codigo === 'claude') {
          fin(detalle); registro.push(`claude: ${info.estado || res.status}`);
          ultimo = `Claude: ${detalle}.`; claudeFallo = true; primero = false;
          if (info.revisar) UsoIA.fallaClaude(detalle); else nOtros++;
          continue modelos;
        }
        // Hay clave de Claude pero no de Gemini: vale lo que pasó con Claude
        if (propio && info?.codigo === 'sin_clave' && (claudeFallo || data)) break modelos;
        fin(`error ${res.status}${res.status === 429 ? ' (límite de la cuota)' : [500, 503].includes(res.status) ? ' (mucha demanda)' : [504, 546].includes(res.status) ? ' (Supabase cortó la espera)' : ''}${detalle ? `: ${detalle.split('\n')[0]}` : ''}`);
        // Errores de la función (sesión, permisos, falta la clave): no tiene sentido reintentar
        if (propio && res.status !== 502) throw new Error(detalle);
        registro.push(`${modelo}: ${res.status}`);
        if (res.status === 400 && /api key/i.test(detalle)) throw new Error('la clave de Gemini no es válida.');
        if (res.status === 403) throw new Error('la clave de Gemini no tiene permiso (revisá las restricciones de la clave).');
        if (res.status === 429) { UsoIA.limite(res.claveUso, modelo, info); n429++; ultimo = 'se terminó la cuota gratis de la IA por ahora.'; continue modelos; }
        nOtros++;
        if ([504, 546].includes(res.status)) { ultimo = 'la IA no llegó a contestar, se prueba más tarde.'; continue modelos; } // lento: insistir con el mismo no ayuda
        if ([500, 503].includes(res.status)) {
          ultimo = 'los servidores de la IA están con mucha demanda, probá en un rato.';
          if (intento < REINTENTOS) { await esperar(ESPERA_MS * 2 ** (intento - 1) + Math.random() * 500); continue; }
          continue modelos;
        }
        ultimo = detalle || `Gemini respondió ${res.status}`;
        continue modelos;
      }
    }
    // Todos los modelos dijeron "sin cuota": las próximas fotos se guardan directo para el entrenador
    if (!data && n429 && !nOtros) marcarSinCuota(true);
    if (data) marcarSinCuota(false);
    if (!data) { const e = new Error(ultimo + (registro.length ? ` [${[...new Set(registro)].join(' · ')}]` : '')); e.sinCuota = n429 > 0 && !nOtros; throw e; }
    if (!leido) throw Object.assign(new Error('la IA no devolvió datos legibles, probá con otra foto.'), { ilegible: true }); // contestó, pero no sirve: puede ser la foto
    const obj = leido;
    if (lote) {
      const porCod = {};
      (Array.isArray(obj.fotos) ? obj.fotos : []).forEach((x) => {
        const cod = String(x.codigo || '').trim().toUpperCase();
        if (lote.codigos.includes(cod)) porCod[cod] = (x.sesiones || []).map(normalizar).filter((s) => s.series.length);
      });
      return { lote: porCod, fotos };
    }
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
    // De corrido: si quedó una columna acumulada, se pasa a lo de cada parcial
    series = Logic.desacumular(series, 'ergo', { metros: Number(s.metros) || 0, tiempo: U.parseTiempo(s.tiempo) || 0 }) || series;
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

  return { analizar, analizarLote, desdeTexto, estado, pedirClave, sinCuota: () => sinCuotaHasta() > Date.now(), sinCuotaHasta, POR_PEDIDO, marcarSinCuota, tieneClave: () => !!claveLocal(), huellaClave: () => (claveLocal() ? UsoIA.huella(claveLocal()) : null), fotoABase64, MAX_FOTOS };
})();
