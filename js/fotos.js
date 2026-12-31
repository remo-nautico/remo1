/* ============================================================
   REMO · Fotos que la IA no pudo leer
   ------------------------------------------------------------
   Si la IA falla, la foto se guarda en Supabase
   (colección "fotos", ver js/store.js). Si no hay señal, queda en
   la cola del celular y se sube sola cuando vuelve.
   Después:
   - el deportista la puede reintentar desde Anotar;
   - el entrenador la ve en "Fotos para revisar": baja TODAS en un PDF
     para pasarlas a otra IA (Gemini, ChatGPT, Claude), pega la
     respuesta y revisa cada una; o la lee con IA o a mano. Al guardar,
     la foto sale de la lista y se archiva con su resultado (js/ejemplos.js).
   ============================================================ */
const Fotos = (() => {
  const { esc, $ } = U;
  const MAX_GUARDAR = 3;     // fotos por trabajo que se guardan
  const LADO = 1024;         // más chicas que las que van a la IA: ocupan menos en la base
  const LATIDO_MS = 90e3;    // cada cuánto se avisa que la lectura sigue (tiene que ser menos que LEYENDO_VENCE_MIN)

  // Achica una foto a JPEG para guardarla (data URL)
  async function achicar(file) {
    try {
      const bmp = await createImageBitmap(file);
      const k = Math.min(1, LADO / Math.max(bmp.width, bmp.height));
      const cv = document.createElement('canvas');
      cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
      cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
      if (bmp.close) bmp.close();
      return cv.toDataURL('image/jpeg', 0.72);
    } catch (e) {
      return new Promise((resolve, reject) => {
        const rd = new FileReader();
        rd.onload = () => resolve(String(rd.result));
        rd.onerror = () => reject(new Error('No se pudo leer la imagen.'));
        rd.readAsDataURL(file);
      });
    }
  }
  const prepararChicas = (files) => Promise.all([...files].slice(0, MAX_GUARDAR).map(achicar));

  // Data URL → File (para volver a mandarla a la IA)
  function aFile(url, i = 0) {
    const [cab, b64] = String(url).split(',');
    const mime = (cab.match(/data:([^;]+)/) || [])[1] || 'image/jpeg';
    const bin = atob(b64 || '');
    const arr = new Uint8Array(bin.length);
    for (let k = 0; k < bin.length; k++) arr[k] = bin.charCodeAt(k);
    return new File([arr], `foto-${i + 1}.jpg`, { type: mime });
  }
  const aFiles = (f) => (f.fotos || []).map(aFile);

  // Mientras se lee, sin límite de tiempo: cada minuto y medio renueva la marca de "leyendo", así otro
  // celular no la toma por abandonada. soltar() guarda el resultado solo si la foto sigue siendo nuestra.
  function latido(l, proc) {
    const mias = new Map(l.map((f) => [f.id, f.leyendo]));
    let enCurso = Promise.resolve();
    const t = setInterval(() => {
      proc.latir();
      enCurso = Promise.all([...mias].map(async ([id, mia]) => {
        const leyendo = new Date().toISOString();
        const r = await DB.cambiar('fotos', id, (x) => (x.leyendo === mia ? { ...x, leyendo } : null));
        if (r.ok) mias.set(id, leyendo);
      }));
    }, LATIDO_MS);
    const parar = () => clearInterval(t);
    return {
      parar,
      async soltar(id, parche) {
        parar(); await enCurso;
        const p = { leyendo: null, leyendoDesde: null, ...parche };
        const r = await DB.cambiar('fotos', id, (x) => (x.leyendo === mias.get(id) ? { ...x, ...p } : null));
        if (r.ok) return true;
        if (r.motivo === 'red' && DB.get('fotos', id)) { await DB.parchar('fotos', id, p); return true; } // sin señal: queda en la cola
        proc.paso('El resultado no se guardó: la foto ya se anotó, se borró o la tomó otro dispositivo', { mal: true });
        return false;
      },
    };
  }

  // Guarda (o actualiza) la foto pendiente de un deportista
  function guardar({ id, deportistaId, entrenoId, fecha, tipo, titulo, fotos, motivo, cola = false }) {
    const viejo = id ? DB.get('fotos', id) : null;
    return DB.put('fotos', {
      ...(viejo || {}),
      ...(id ? { id } : {}),
      deportistaId, entrenoId: entrenoId || null, fecha: fecha || U.hoy(), tipo: tipo || 'ergo', titulo: titulo || '',
      fotos: fotos || (viejo && viejo.fotos) || [],
      motivo: motivo || '', intentos: ((viejo && viejo.intentos) || 0) + 1,
      cola, leyendo: null, leyendoDesde: null, lectura: null, intentosIA: 0, esperaIA: null,
      creado: (viejo && viejo.creado) || new Date().toISOString(),
    });
  }
  const todas = () => DB.all('fotos').filter((f) => f.fotos && f.fotos.length).sort((a, b) => (b.creado || '').localeCompare(a.creado || ''));
  const deDep = (depId) => todas().filter((f) => f.deportistaId === depId);
  // Al anotar el trabajo (de cualquier forma), la foto pendiente de ese entreno ya no hace falta
  // y se guarda con el resultado para entrenar una IA propia (js/ejemplos.js)
  function resolver(depId, entrenoId, fotoId, res) {
    DB.all('fotos').filter((f) => f.id === fotoId || (entrenoId && f.deportistaId === depId && f.entrenoId === entrenoId)).forEach((f) => { Ejemplos.guardar(f, res); DB.del('fotos', f.id); });
  }

  const horaDe = (t) => { const d = new Date(t); return `${U.pad(d.getHours())}:${U.pad(d.getMinutes())}`; };
  const cuandoTxt = (f) => `${U.cuando(f.fecha)}${f.creado ? ` · subida ${U.fechaCorta(U.iso(new Date(f.creado)))} ${horaDe(f.creado)}` : ''}`;
  const miniaturas = (f, clase = '') => `<div class="thumbs ${clase}">${(f.fotos || []).map((u, i) => `<img src="${u}" alt="Foto ${i + 1}" data-ver-foto="${i}">`).join('')}</div>`;

  // Foto en grande (para leer los números a mano)
  function verGrande(url) {
    U.modal({ titulo: 'Foto', ancho: 900, html: `<img src="${url}" alt="" style="width:100%;border-radius:10px;display:block">` });
  }

  /* ---------------- Fila de la IA: de a 3 fotos por pedido ----------------
     Las fotos de los deportistas esperan en la fila hasta juntar 3 imágenes y se
     mandan juntas a la IA en UN pedido (así alcanza el límite gratis de Gemini para más
     fotos). Si en 15 minutos no se juntaron 3, se mandan igual con las que haya.
     La lee sola la función "gemini" de Supabase, una vez por minuto, sin ningún
     celular abierto. Si no está activada (o se cae), la procesa cualquier celular con
     la app abierta: el del entrenador, todas; el de un deportista, solo las suyas.
     Si la lectura falla se espera 1 hora (esperaIA) y se prueba de nuevo. Una foto que
     la IA no entiende 2 veces deja la fila y espera al entrenador, sin vencimiento.
     La lectura no tiene límite de tiempo: mientras sigue, se renueva la marca (latido). */
  const POR_PEDIDO = 3, ESPERA_GRUPO_MIN = 15, LEYENDO_VENCE_MIN = 5, REINTENTO_MIN = 60, MAX_ILEGIBLE = 2;
  const enUnaHora = () => new Date(Date.now() + REINTENTO_MIN * 60e3).toISOString();
  const enEspera = (f) => !!f.esperaIA && Date.parse(f.esperaIA) > Date.now();
  const enFila = (f) => f.cola && f.fotos && f.fotos.length && !f.lectura;
  const ocupada = (f) => !!f.leyendo && Date.now() - Date.parse(f.leyendo) < LEYENDO_VENCE_MIN * 60e3;
  const esCoach = () => DB.session && DB.session.rol === 'entrenador';
  function fila() {
    const yo = DB.session && DB.session.userId;
    return DB.all('fotos').filter((f) => enFila(f) && !ocupada(f) && !enEspera(f) && (esCoach() || f.deportistaId === yo))
      .sort((a, b) => (a.creado || '').localeCompare(b.creado || ''));
  }
  // Toma de la fila trabajos enteros hasta 3 imágenes
  function armarGrupo(l) {
    const g = []; let n = 0;
    for (const f of l) { const k = Math.min(f.fotos.length, POR_PEDIDO); if (n + k > POR_PEDIDO) break; g.push(f); n += k; }
    return { g, lleno: n >= POR_PEDIDO || g.length < l.length };
  }
  const lecturaDe = (s) => ({ series: s.series, medio: s.medio, descripcion: s.descripcion || '', fecha: s.fecha || null, cuando: new Date().toISOString() });
  // Lo que leyó, en pocas palabras (para el registro que ve el administrador)
  const resumenDe = (l) => (l[0] ? `${l[0].series.length} serie${l[0].series.length === 1 ? '' : 's'}${l[0].descripcion ? ` · ${l[0].descripcion}` : ''}${l.length > 1 ? ` (había ${l.length} trabajos en la foto: se tomó el primero)` : ''}` : 'no encontró datos');
  // Cómo queda una foto que no se pudo leer. pasajera: no es culpa de la foto (cuota, conexión, demanda)
  function fallo(f, motivo, pasajera = false) {
    const intentosIA = (f.intentosIA || 0) + (pasajera ? 0 : 1), sigue = intentosIA < MAX_ILEGIBLE;
    return { intentosIA, cola: sigue, esperaIA: sigue ? enUnaHora() : null, motivo };
  }
  let procesando = false;
  // Marca la foto como "leyendo" para que ningún otro celular la mande a la IA. Lo consigue uno solo.
  // enCola: solo si sigue en la fila · releer: aunque ya esté leída (lo pidió el entrenador)
  const tomar = (id, { enCola = false, releer = false } = {}) => DB.cambiar('fotos', id, (x) =>
    (ocupada(x) || (x.lectura && !releer) || (enCola && (!x.cola || enEspera(x))) ? null : { ...x, leyendo: new Date().toISOString(), leyendoDesde: new Date().toISOString(), ...(enCola ? { esperaIA: enUnaHora() } : {}) })); // si se corta a mitad de camino, también espera 1 hora
  const unas = new Map(); // lecturas sueltas de ESTE dispositivo (botón Leer con IA): id → { desde, estado }
  let proceso = null; // lo que está leyendo ESTE dispositivo: { ids, desde, estado }
  // forzar: manda aunque no haya 3 ni pasaron 15 minutos. Devuelve cuántas leyó.
  async function procesarFila({ forzar = false, onEstado = () => {} } = {}) {
    if (procesando || !DB.session || Gemini.sinCuota()) return 0;
    procesando = true;
    let hechas = 0;
    try {
      for (;;) {
        const l = fila();
        if (!l.length) break;
        const { g: grupo, lleno } = armarGrupo(l);
        const viejo = Date.now() - Date.parse(l[0].creado || 0) >= ESPERA_GRUPO_MIN * 60e3;
        if (!forzar && !lleno && !viejo) break; // todavía se espera a juntar 3
        // Se toman de a una: el que consigue la primera se queda con el grupo (así no se parte en dos pedidos)
        const primera = await tomar(grupo[0].id, { enCola: true });
        if (!primera.ok) {
          if (primera.motivo === 'red' || (primera.obj && ocupada(primera.obj))) break; // la está leyendo otro: se mira de nuevo en un minuto
          continue; // ya no está en la fila
        }
        const g = [primera.obj];
        for (const f of grupo.slice(1)) { const t = await tomar(f.id, { enCola: true }); if (t.ok) g.push(t.obj); }
        proceso = { ids: g.map((f) => f.id), desde: Date.now(), estado: 'Preparando las fotos…' };
        onEstado(`Leyendo ${g.length === 1 ? '1 foto' : g.length + ' fotos'} con IA…`);
        const p = proceso, proc = ProcesoIA.abrir(g), marca = latido(g, proc);
        try {
          const r = await Gemini.analizarLote(g.map((f, i) => ({ codigo: `F${i + 1}`, files: aFiles(f).slice(0, POR_PEDIDO) })), (t, d) => { if (!d) p.estado = t; proc.paso(t, d); });
          const bien = (await Promise.all(g.map(async (f, i) => {
            const l = r[`F${i + 1}`] || [], s = l[0];
            proc.resultado(f.id, resumenDe(l));
            return (await marca.soltar(f.id, s ? { cola: false, esperaIA: null, motivo: '', lectura: lecturaDe(s) } : fallo(f, 'La IA no encontró los datos en la foto.'))) && !!s;
          }))).filter(Boolean).length;
          hechas += bien;
          proc.cerrar(bien === g.length ? 'ok' : bien ? 'parcial' : 'error', `Terminó: ${bien} de ${g.length} ${g.length === 1 ? 'trabajo leído' : 'trabajos leídos'}`);
        } catch (err) {
          console.warn('Fila de la IA:', err);
          // Solo es culpa de la foto si la IA contestó algo que no se entiende (igual que en el servidor).
          // Cuota, conexión, sesión o clave mal puesta: la foto sigue en la fila y se prueba en una hora.
          await Promise.all(g.map((f) => marca.soltar(f.id, fallo(f, err.message, !err.ilegible))));
          proc.cerrar('error', `No se pudo: ${err.message}`);
          break;
        } finally { marca.parar(); }
      }
    } finally { procesando = false; proceso = null; }
    return hechas;
  }
  // Cada minuto (y al terminar los 15 minutos) se mira la fila; si se leyó algo, se avisa
  async function ciclo() {
    if (!DB.session || document.visibilityState === 'hidden') return;
    // El deportista espera una foto: se mira si ya la leyó el servidor u otro celular.
    // No mientras anota: volver a pintar la pantalla borraría lo que está escribiendo.
    if (!esCoach() && navigator.onLine && deDep(DB.session.userId).some((f) => !f.lectura) && !document.querySelector('.modal-bg, [data-salir]')) await DB.recargar().catch((e) => console.warn(e));
    if (!DB.session) return;
    avisarLeidas();
    if (UsoIA.servidorActivo()) return; // la fila la lee Supabase solo
    const n = await procesarFila().catch(() => 0);
    if (!n) return;
    if (esCoach()) { if (location.hash === '#/fotos' && !document.querySelector('.modal-bg')) App.route(); }
    else avisarLeidas();
  }
  // Al deportista: avisa una vez por cada foto suya que ya se leyó
  const avisadas = new Set();
  function avisarLeidas() {
    if (esCoach()) return;
    const l = deDep(DB.session.userId).filter((f) => f.lectura && !avisadas.has(f.id));
    l.forEach((f) => avisadas.add(f.id));
    if (l.length) U.toast('La IA ya leyó tu foto: entrá a Anotar para revisarla y enviarla', 'ok');
  }
  setInterval(ciclo, 60e3);

  /* ---------------- Cómo va cada foto (en vivo, para el entrenador) ---------------- */
  const reloj = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${U.pad(s % 60)}`; };
  const imagenes = (g) => g.reduce((n, f) => n + Math.min(f.fotos.length, POR_PEDIDO), 0);
  // La fila repartida en pedidos: [{ g, n, falta }] · falta = ms para que salga (0 = sale ahora)
  function grupos() {
    let l = fila(); const out = [];
    while (l.length) {
      const { g, lleno } = armarGrupo(l);
      out.push({ g, n: imagenes(g), falta: lleno ? 0 : Math.max(0, Date.parse(l[0].creado || 0) + ESPERA_GRUPO_MIN * 60e3 - Date.now()) });
      l = l.slice(g.length);
    }
    return out;
  }
  const pausada = () => Gemini.sinCuota() && !UsoIA.servidorActivo(); // el límite que vio este celular no frena al servidor
  const barraTiempo = (parte, color) => `<div class="progress mt-s"><i style="width:${Math.round(Math.max(0, Math.min(1, parte)) * 100)}%;background:var(--${color})"></i></div>`;
  const lineaLeyendo = (f) => {
    const mia = unas.get(f.id) || (proceso && proceso.ids.includes(f.id) ? proceso : null), va = Date.now() - (mia ? mia.desde : Date.parse(f.leyendoDesde || f.leyendo));
    return { txt: mia ? mia.estado : UsoIA.servidorActivo() ? 'La IA la está leyendo…' : 'La está leyendo otro dispositivo del club…', va };
  };
  function estadoHTML(f, gs) {
    if (f.lectura && !ocupada(f)) return `<div class="small green">${ICON.check} Leída por la IA: ${f.lectura.series.length} serie${f.lectura.series.length > 1 ? 's' : ''}${f.lectura.cuando ? ` · ${horaDe(f.lectura.cuando)}` : ''}</div>`;
    if (ocupada(f)) { const { txt, va } = lineaLeyendo(f); return `<div class="row gap-s small cyan"><span class="spinner" style="width:14px;height:14px;flex:none"></span><span>${esc(txt)} <b class="mono">${reloj(va)}</b></span></div>`; }
    const anterior = f.motivo ? `<div class="xs muted mt-s">Último intento: ${esc(f.motivo)}</div>` : '';
    if (f.cola && enEspera(f)) return `<div class="small amber">${ICON.clock} No se pudo leer: prueba de nuevo sola a las ${horaDe(f.esperaIA)} (en <b class="mono">${reloj(Date.parse(f.esperaIA) - Date.now())}</b>)</div>${anterior}`;
    if (f.cola) {
      const i = gs.findIndex((x) => x.g.some((y) => y.id === f.id)), x = gs[i];
      const cuando = pausada() ? `en pausa por el límite de la IA hasta las ${horaDe(Gemini.sinCuotaHasta())}` : !x || !x.falta ? (i > 0 ? `sale después de ${i === 1 ? 'otro pedido' : `otros ${i} pedidos`}` : 'sale en un momento') : `sale en <b class="mono">${reloj(x.falta)}</b> como mucho`;
      return `<div class="small cyan">${ICON.clock} En la fila: ${cuando}</div>${anterior}`;
    }
    return `<div class="small amber">La IA no la pudo leer: queda acá hasta que la cargues a mano o pruebes de nuevo</div>${f.motivo ? `<div class="xs muted mt-s">Motivo: ${esc(f.motivo)}</div>` : ''}`;
  }
  // Resumen de arriba: qué se está leyendo y cuánto falta para el próximo pedido
  function panelHTML(l, gs) {
    const leyendo = l.filter(ocupada), aLaEspera = l.filter((f) => enFila(f) && !ocupada(f) && enEspera(f)), espera = gs.reduce((n, x) => n + x.g.length, 0);
    const cuenta = [[espera, 'en la fila', 'cyan'], [leyendo.length, 'leyendo ahora', 'cyan'], ...(aLaEspera.length ? [[aLaEspera.length, 'esperando 1 hora para reintentar', 'amber']] : []), [l.filter((f) => f.lectura && !ocupada(f)).length, 'para revisar', 'green'], [l.filter((f) => !f.lectura && !f.cola && !ocupada(f)).length, 'sin leer', 'amber']];
    let h = `<div class="row gap wrap small">${cuenta.map(([n, t, c]) => `<span class="${n ? '' : 'muted'}"><b class="mono ${n ? c : ''}">${n}</b> ${t}</span>`).join('')}</div>`;
    if (leyendo.length) {
      const { txt, va } = lineaLeyendo(leyendo[0]);
      h += `<div class="mt small"><b>Leyendo ${leyendo.length === 1 ? '1 trabajo' : `${leyendo.length} trabajos`}</b> · ${esc(txt)} <span class="muted">Va <b class="mono">${reloj(va)}</b>.</span></div>`;
    }
    if (gs.length) {
      const x = gs[0];
      if (pausada()) h += `<div class="mt small amber">La fila está en pausa en este dispositivo: se llegó al límite de la IA. Vuelve a probar a las ${horaDe(Gemini.sinCuotaHasta())}.</div>`;
      else if (!x.falta) h += `<div class="mt small"><b>Próximo pedido:</b> ${x.n} de ${POR_PEDIDO} fotos · ${leyendo.length ? 'sale cuando termine el actual' : 'sale en un momento'}</div>`;
      else h += `<div class="mt small"><b>Próximo pedido:</b> ${x.n} de ${POR_PEDIDO} fotos · sale en <b class="mono cyan">${reloj(x.falta)}</b> (a las ${horaDe(Date.now() + x.falta)}), o antes si se junta${POR_PEDIDO - x.n === 1 ? ' 1 más' : `n ${POR_PEDIDO - x.n} más`}</div>${barraTiempo(1 - x.falta / (ESPERA_GRUPO_MIN * 60e3), 'cyan')}`;
      h += `<div class="xs muted mt-s">${UsoIA.servidorActivo() ? 'Sale sola, aunque no haya ningún celular con la app abierta.' : 'Para que salga tiene que haber un celular con la app abierta. Para que se lean solas hay que activar la lectura automática en Supabase (está en el README, «Lectura automática»).'}</div>`;
    }
    return h;
  }
  // Cambia cuando hay que volver a pintar las tarjetas (no solo los tiempos)
  const firma = (l) => l.map((f) => `${f.id}:${f.lectura ? 'l' : f.cola ? (enEspera(f) ? 'e' : 'c') : 'x'}`).join('|');
  let firmaVista = '', ultimaBajada = Date.now(), ultimoCiclo = 0;
  function refrescar() {
    const panel = document.querySelector('[data-panel-ia]');
    if (!panel || !DB.session || document.visibilityState === 'hidden') return;
    const l = todas(), gs = grupos();
    if (firma(l) !== firmaVista && !procesando && !unas.size && !document.querySelector('.modal-bg')) { App.route(); return; }
    panel.innerHTML = panelHTML(l, gs);
    document.querySelectorAll('[data-vivo-foto]').forEach((el) => { const f = DB.get('fotos', el.dataset.vivoFoto); if (!f) return; el.innerHTML = estadoHTML(f, gs); const b = el.parentElement.querySelector('[data-ia]'); if (b) b.disabled = ocupada(f); });
    // Se cumplieron los 15 minutos (o se juntaron 3): sale ya, sin esperar la vuelta del minuto
    if (gs.length && !gs[0].falta && !procesando && Date.now() - ultimoCiclo > 60e3) { ultimoCiclo = Date.now(); ciclo(); }
    // Lo que suben o leen los otros celulares (no mientras se lee acá: volver a pintar borraría el avance)
    if (!procesando && !unas.size && !document.querySelector('.modal-bg') && Date.now() - ultimaBajada > 20e3 && navigator.onLine) { ultimaBajada = Date.now(); DB.recargar().catch((e) => console.warn(e)); }
  }
  setInterval(refrescar, 1000);

  /* ---------------- Exportar a otra IA ----------------
     Para cuando la IA de la app no anda: se descargan (o comparten) las fotos y se copia
     un texto con instrucciones para pegar en ChatGPT, Gemini, Claude u otra IA. Después
     se pega la respuesta acá y se abre el editor con las series cargadas. */
  const nombreArchivo = (f, i) => `${Logic.nombreDep(f.deportistaId)}-${f.fecha}-${i + 1}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.-]+/g, '-').toLowerCase() + '.jpg';
  function promptIA(f) {
    const e = f.entrenoId ? DB.get('entrenos', f.entrenoId) : null;
    const trabajo = e ? `${e.titulo || 'Entreno'}${(e.bloques || []).length ? ' (' + e.bloques.map((b) => `${b.reps > 1 ? b.reps + 'x' : ''}${b.tipo === 'tiempo' ? U.fmtTiempo(b.valor) : b.valor + 'm'}`).join(' + ') + ')' : ''}` : (f.titulo || 'sesión libre');
    const n = (f.fotos || []).length;
    return `Te paso ${n === 1 ? 'una foto' : n + ' fotos'} de la pantalla de un ergómetro de remo (PM5 de Concept2 u otro) o de un medidor de bote (SpeedCoach, CoxBox, reloj).
Deportista: ${Logic.nombreDep(f.deportistaId)} · Fecha: ${f.fecha} · Trabajo programado: ${trabajo}.

Leé los números de la pantalla y respondé SOLO con este JSON, sin texto antes ni después:
{"sesiones":[{"medio":"ergo","fecha":null,"descripcion":"8x500m","metros":4000,"tiempo":"14:20.0","parcial":"1:47.5","spm":30,"ppm":null,"vatios":null,
  "series":[{"metros":500,"tiempo":"1:46.2","parcial":"1:46.2","spm":31,"ppm":null,"vatios":null}]}]}

Reglas:
- "medio": "ergo" si es un ergómetro, "agua" si es un medidor de bote.
- Si las fotos son del mismo entrenamiento (resumen + intervalos), unilas en UNA sola sesión.
- Tiempos como texto "m:ss.d" o "h:mm:ss". "parcial" es el promedio /500m, "spm" las paladas por minuto, "ppm" el pulso.
- En "series" va un elemento por cada intervalo o parcial, en orden. En un PM5 la primera fila de la tabla es el total: NO la repitas como serie.
- Si el trabajo es de corrido (una sola pieza sin descansos), el monitor muestra el tiempo o los metros ACUMULADOS (5:00, 10:00, 15:00…): poné en cada serie solo lo de ese parcial (5:00, 5:00, 5:00…).
- Si un dato no se ve, poné null. No inventes datos.`;
  }
  function descargar(f) {
    (f.fotos || []).forEach((u, i) => setTimeout(() => { const a = document.createElement('a'); a.href = u; a.download = nombreArchivo(f, i); document.body.appendChild(a); a.click(); a.remove(); }, i * 400));
  }
  const copiar = (txt) => (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => true, () => false);
  function otraIAModal(f, alLeer) {
    const archivos = (f.fotos || []).map((u, i) => new File([aFile(u, i)], nombreArchivo(f, i), { type: 'image/jpeg' }));
    const puedeCompartir = !!(navigator.canShare && navigator.canShare({ files: archivos }));
    const prompt = promptIA(f);
    U.modal({
      titulo: 'Leer con otra IA', sub: Logic.nombreDep(f.deportistaId), ancho: 620,
      html: `<ol class="small pasos-ia" style="padding-left:18px;margin-top:0">
          <li><b>Copiá las instrucciones</b> y las fotos.<div class="row gap wrap mt-s"><button class="btn sm primary" data-copiar-prompt>Copiar instrucciones</button>${puedeCompartir ? `<button class="btn sm" data-compartir>${ICON.camera} Compartir fotos</button>` : ''}<button class="btn sm" data-bajar>${ICON.download} Descargar ${archivos.length > 1 ? 'fotos' : 'foto'}</button></div></li>
          <li class="mt">Abrí una IA, pegá las instrucciones y adjuntá las fotos.<div class="row gap wrap mt-s"><a class="btn sm ghost" href="https://chatgpt.com/" target="_blank" rel="noopener">ChatGPT</a><a class="btn sm ghost" href="https://gemini.google.com/app" target="_blank" rel="noopener">Gemini</a><a class="btn sm ghost" href="https://claude.ai/new" target="_blank" rel="noopener">Claude</a></div></li>
          <li class="mt">Copiá la respuesta de la IA y pegala acá:</li></ol>
        <textarea class="input mono" rows="6" data-respuesta placeholder='{"sesiones":[ … ]}' style="width:100%;font-size:12px"></textarea>
        <details class="mt-s"><summary class="xs muted">Ver las instrucciones</summary><pre class="xs muted" style="white-space:pre-wrap;margin:8px 0 0">${esc(prompt)}</pre></details>
        <div class="xs" data-msg></div>
        <div class="row gap end mt"><button class="btn ghost" data-close>Cancelar</button><button class="btn primary" data-cargar>Cargar datos</button></div>`,
      onMount: (el, close) => {
        $('[data-copiar-prompt]', el).onclick = async () => { const ok = await copiar(prompt); U.toast(ok ? 'Instrucciones copiadas: pegalas en la IA' : 'No se pudo copiar: abrí «Ver las instrucciones» y copialas a mano', ok ? 'ok' : 'error'); };
        $('[data-bajar]', el).onclick = () => { descargar(f); U.toast(archivos.length > 1 ? 'Descargando las fotos' : 'Descargando la foto', 'ok'); };
        const comp = $('[data-compartir]', el);
        if (comp) comp.onclick = async () => { await copiar(prompt); try { await navigator.share({ files: archivos, text: prompt }); } catch (e) { /* canceló */ } };
        $('[data-cargar]', el).onclick = () => {
          const msg = $('[data-msg]', el);
          try {
            const ses = Gemini.desdeTexto($('[data-respuesta]', el).value);
            if (!ses.length) throw new Error('la respuesta no trae series con metros o tiempo.');
            close(); alLeer(ses[0]);
          } catch (err) { msg.innerHTML = `<span class="red">${esc(err.message)}</span>`; }
        };
      },
    });
  }

  /* ---------------- Todas las fotos juntas, en un PDF, para otra IA ----------------
     El entrenador baja UN archivo con todas las fotos pendientes (cada página lleva un
     código F1, F2…), lo adjunta en ChatGPT, Gemini o Claude con las instrucciones y pega
     la respuesta: cada foto queda con sus series cargadas para revisar y guardar. */
  const codigos = (l) => l.map((f, i) => ({ f, cod: `F${i + 1}` }));
  const trabajoDe = (f) => {
    const e = f.entrenoId ? DB.get('entrenos', f.entrenoId) : null;
    return e ? `${e.titulo || 'Entreno'}${(e.bloques || []).length ? ' (' + U.descBloques(e.bloques) + ')' : ''}` : (f.titulo || 'sesión libre');
  };
  // Texto en el PDF: solo letras latinas (las fuentes básicas del PDF no traen más)
  const pdfTxt = (s) => String(s).replace(/[\\()]/g, (c) => '\\' + c).replace(/[^\x20-\x7e\xa0-\xff]/g, '-');
  // Cualquier foto guardada → JPEG con su tamaño
  function aJpeg(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const cv = document.createElement('canvas'); cv.width = img.naturalWidth; cv.height = img.naturalHeight;
        cv.getContext('2d').drawImage(img, 0, 0);
        const bin = atob(cv.toDataURL('image/jpeg', 0.8).split(',')[1]);
        const bytes = new Uint8Array(bin.length); for (let k = 0; k < bin.length; k++) bytes[k] = bin.charCodeAt(k);
        resolve({ w: cv.width, h: cv.height, bytes });
      };
      img.onerror = () => reject(new Error('no se pudo abrir una foto.'));
      img.src = url;
    });
  }
  // PDF mínimo hecho a mano: una página A4 por foto, con el código arriba
  async function armarPDF(l) {
    const partes = [], offs = [];
    let largo = 0;
    const lat = (s) => Uint8Array.from(String(s), (c) => c.charCodeAt(0) & 255);
    const add = (x) => { const b = typeof x === 'string' ? lat(x) : x; partes.push(b); largo += b.length; };
    const obj = (n, cuerpo, stream) => {
      offs[n] = largo;
      add(`${n} 0 obj\n${cuerpo}\n`);
      if (stream) { add('stream\n'); add(stream); add('\nendstream\n'); }
      add('endobj\n');
    };
    const paginas = [];
    for (const { f, cod } of codigos(l)) (f.fotos || []).forEach((u, i) => paginas.push({ f, cod, u, i, n: f.fotos.length }));
    add('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');
    const W = 595, H = 842, M = 36;
    let n = 4; const kids = [];
    for (const p of paginas) {
      const img = await aJpeg(p.u);
      const nImg = n++, nCont = n++, nPag = n++;
      const k = Math.min((W - 2 * M) / img.w, (H - 2 * M - 70) / img.h);
      const iw = +(img.w * k).toFixed(1), ih = +(img.h * k).toFixed(1);
      const t1 = `${p.cod}${p.n > 1 ? `  (foto ${p.i + 1} de ${p.n})` : ''}`;
      const t2 = `${Logic.nombreDep(p.f.deportistaId)} - ${p.f.fecha} - ${trabajoDe(p.f)}`;
      const cont = `BT /F1 26 Tf ${M} ${H - M - 22} Td (${pdfTxt(t1)}) Tj ET\nBT /F1 11 Tf ${M} ${H - M - 42} Td (${pdfTxt(t2.slice(0, 95))}) Tj ET\nq ${iw} 0 0 ${ih} ${M} ${(H - M - 60 - ih).toFixed(1)} cm /Im Do Q`;
      obj(nImg, `<< /Type /XObject /Subtype /Image /Width ${img.w} /Height ${img.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.bytes.length} >>`, img.bytes);
      obj(nCont, `<< /Length ${lat(cont).length} >>`, cont);
      obj(nPag, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R >> /XObject << /Im ${nImg} 0 R >> >> /Contents ${nCont} 0 R >>`);
      kids.push(`${nPag} 0 R`);
    }
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${kids.length} >>`);
    obj(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    const xref = largo;
    let x = `xref\n0 ${n}\n0000000000 65535 f \n`;
    for (let i = 1; i < n; i++) x += `${String(offs[i]).padStart(10, '0')} 00000 n \n`;
    add(`${x}trailer\n<< /Size ${n} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(partes, { type: 'application/pdf' });
  }
  function promptLote(l) {
    const lista = codigos(l).map(({ f, cod }) => `- ${cod}: ${Logic.nombreDep(f.deportistaId)} · ${f.fecha} · trabajo programado: ${trabajoDe(f)}`).join('\n');
    return `Te paso un PDF con fotos de pantallas de ergómetro de remo (PM5 de Concept2 u otro) o de medidores de bote (SpeedCoach, CoxBox, reloj).
Cada página tiene arriba un código (F1, F2…). Las páginas con el mismo código son fotos del mismo trabajo.

${lista}

Leé los números de cada pantalla y respondé SOLO con este JSON, sin texto antes ni después, con un elemento por código:
{"fotos":[{"codigo":"F1","sesiones":[{"medio":"ergo","fecha":null,"descripcion":"8x500m","metros":4000,"tiempo":"14:20.0","parcial":"1:47.5","spm":30,"ppm":null,
  "series":[{"metros":500,"tiempo":"1:46.2","parcial":"1:46.2","spm":31,"ppm":null}]}]}]}

Reglas:
- "medio": "ergo" si es un ergómetro, "agua" si es un medidor de bote.
- Las fotos del mismo código van en UNA sola sesión (resumen + intervalos).
- Tiempos como texto "m:ss.d" o "h:mm:ss". "parcial" es el promedio /500m, "spm" las paladas por minuto, "ppm" el pulso.
- En "series" va un elemento por cada intervalo o parcial, en orden. En un PM5 la primera fila de la tabla es el total: NO la repitas como serie.
- Si el trabajo es de corrido (una sola pieza sin descansos), el monitor muestra el tiempo o los metros ACUMULADOS (5:00, 10:00, 15:00…): poné en cada serie solo lo de ese parcial (5:00, 5:00, 5:00…).
- Si no podés leer una foto, poné "sesiones":[] para ese código. Si un dato no se ve, poné null. No inventes datos.`;
  }
  // Lee la respuesta de la IA: { F1: sesión, F2: sesión… }
  function leerLote(texto, l) {
    const t = String(texto || '').replace(/```(?:json)?/gi, '');
    const i0 = t.indexOf('{'), i1 = t.lastIndexOf('}');
    if (i0 === -1 || i1 <= i0) throw new Error('no encontré los datos en lo que pegaste. Copiá la respuesta completa de la IA.');
    let obj;
    try { obj = JSON.parse(t.slice(i0, i1 + 1)); } catch (e) { throw new Error('la respuesta no tiene el formato pedido. Pedile a la IA que responda solo con el JSON.'); }
    const items = Array.isArray(obj.fotos) ? obj.fotos : [];
    const out = [];
    for (const { f, cod } of codigos(l)) {
      const it = items.find((x) => String(x.codigo || '').trim().toUpperCase() === cod);
      if (!it) continue;
      const ses = Gemini.desdeTexto(JSON.stringify({ sesiones: it.sesiones || [] }));
      if (ses.length) out.push({ f, s: ses[0] });
    }
    return out;
  }
  function loteModal(l, alCargar) {
    const prompt = promptLote(l);
    const nFotos = l.reduce((a, f) => a + (f.fotos || []).length, 0);
    const nombre = `fotos-remo-${U.hoy()}.pdf`;
    U.modal({
      titulo: 'Pasar todas a una IA', sub: `${l.length} trabajo${l.length > 1 ? 's' : ''} · ${nFotos} foto${nFotos > 1 ? 's' : ''} en un solo archivo`, ancho: 620,
      html: `<ol class="small pasos-ia" style="padding-left:18px;margin-top:0">
          <li><b>Bajá el archivo</b> con todas las fotos y <b>copiá las instrucciones</b>.<div class="row gap wrap mt-s"><button class="btn sm primary" data-pdf>${ICON.download} Descargar archivo (PDF)</button><button class="btn sm" data-copiar-prompt>Copiar instrucciones</button></div><div class="xs" data-pdf-msg></div></li>
          <li class="mt">Abrí una IA, adjuntá el archivo y pegá las instrucciones.<div class="row gap wrap mt-s"><a class="btn sm ghost" href="https://gemini.google.com/app" target="_blank" rel="noopener">Gemini</a><a class="btn sm ghost" href="https://chatgpt.com/" target="_blank" rel="noopener">ChatGPT</a><a class="btn sm ghost" href="https://claude.ai/new" target="_blank" rel="noopener">Claude</a></div></li>
          <li class="mt">Copiá toda la respuesta y pegala acá:</li></ol>
        <textarea class="input mono" rows="6" data-respuesta placeholder='{"fotos":[ … ]}' style="width:100%;font-size:12px"></textarea>
        <details class="mt-s"><summary class="xs muted">Ver las instrucciones</summary><pre class="xs muted" style="white-space:pre-wrap;margin:8px 0 0">${esc(prompt)}</pre></details>
        <div class="xs" data-msg></div>
        <div class="row gap end mt"><button class="btn ghost" data-close>Cancelar</button><button class="btn primary" data-cargar>Cargar datos</button></div>`,
      onMount: (el, close) => {
        let blob = null;
        $('[data-pdf]', el).onclick = async (ev) => {
          const b = ev.currentTarget, msg = $('[data-pdf-msg]', el);
          b.disabled = true; msg.textContent = 'Armando el archivo…';
          try {
            blob = blob || await armarPDF(l);
            const file = new File([blob], nombre, { type: 'application/pdf' });
            // En el celular se puede mandar directo a la app de la IA; si no, se descarga
            if (navigator.canShare && navigator.canShare({ files: [file] }) && /Android|iPhone|iPad/i.test(navigator.userAgent)) {
              await copiar(prompt);
              try { await navigator.share({ files: [file], text: prompt }); } catch (e) { /* canceló */ }
              msg.textContent = 'Instrucciones copiadas: pegalas junto con el archivo.';
            } else {
              const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nombre;
              document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
              msg.textContent = `Listo: se bajó «${nombre}».`;
            }
          } catch (err) { msg.innerHTML = `<span class="red">No se pudo armar el archivo: ${esc(err.message)}</span>`; }
          b.disabled = false;
        };
        $('[data-copiar-prompt]', el).onclick = async () => { const ok = await copiar(prompt); U.toast(ok ? 'Instrucciones copiadas: pegalas en la IA' : 'No se pudo copiar: abrí «Ver las instrucciones» y copialas a mano', ok ? 'ok' : 'error'); };
        $('[data-cargar]', el).onclick = () => {
          const msg = $('[data-msg]', el);
          try {
            const leidas = leerLote($('[data-respuesta]', el).value, l);
            if (!leidas.length) throw new Error('la respuesta no trae datos de ninguna foto (revisá que tenga los códigos F1, F2…).');
            leidas.forEach(({ f, s }) => DB.parchar('fotos', f.id, { cola: false, lectura: lecturaDe(s) })); // ya leídas: salen de la fila
            close(); alCargar(leidas.length);
          } catch (err) { msg.innerHTML = `<span class="red">${esc(err.message)}</span>`; }
        };
      },
    });
  }

  /* ---------------- Entrenador ---------------- */
  function avisoCoachHTML() {
    const n = todas().length;
    if (!n) return '';
    const l = todas(), leidas = l.filter((f) => f.lectura).length, fila = l.filter((f) => f.cola && !f.lectura).length, no = n - leidas - fila;
    const det = [leidas && `${leidas} ya leída${leidas > 1 ? 's' : ''} por la IA`, fila && `${fila} en la fila de la IA`, no && `${no} que la IA no pudo leer`].filter(Boolean).join(' · ');
    return `<a class="card aviso-fotos mb" href="#/fotos"><span class="amber">${ICON.camera}</span><div class="grow"><b>${n} foto${n > 1 ? 's' : ''} para revisar</b><div class="xs muted">${det}. Revisalas para que cuenten.</div></div><span class="dim">${ICON.right}</span></a>`;
  }

  function vistaCoach(main) {
    const l = todas(), gs = grupos();
    firmaVista = firma(l);
    const leidas = l.filter((f) => f.lectura && f.lectura.series && f.lectura.series.length);
    // Cada vez que se vuelve a pintar, los clics de la pintada anterior dejan de valer
    const tok = main._fotosTok = {};
    const on = (sel, fn) => U.on(main, 'click', sel, (ev, b) => { if (main._fotosTok === tok) fn(ev, b); });
    main.innerHTML = `<div class="page-head"><div><div class="eyebrow">Foto + IA</div><h1>Fotos para revisar</h1></div></div>
      <details class="plegable card tight mb"><summary><span class="grow">La IA lee las fotos de a 3, o a los 15 minutos</span><span class="muted">Cómo funciona</span></summary><p class="small" style="margin:10px 0 0">Si no puede leer una, queda acá para que la cargues. Con <b>Pasar todas a una IA</b> baja un solo archivo con las fotos para usar en Gemini, ChatGPT o Claude; pegás la respuesta y revisás cada una. Al guardar, el trabajo queda anotado y la foto sale de esta lista (se guarda para entrenar tu propia IA, en Ajustes del club).</p></details>
      ${l.length ? `<div class="card tight mb"><div class="eyebrow mb-s">Cómo va la IA</div><div data-panel-ia>${panelHTML(l, gs)}</div></div>` : '<div data-panel-ia hidden></div>'}
      ${l.length ? `<div class="card tight row gap wrap mb" style="align-items:center"><div class="grow small"><b>${l.length} foto${l.length > 1 ? 's' : ''} pendiente${l.length > 1 ? 's' : ''}</b>${leidas.length ? ` · <span class="green">${leidas.length} ya leída${leidas.length > 1 ? 's' : ''} por la IA</span>` : ''}</div>
          ${leidas.length ? `<button class="btn sm primary" data-revisar-todas>${ICON.check} Revisar y guardar (${leidas.length})</button>` : ''}
          ${l.some((f) => !f.lectura && !ocupada(f)) ? `<button class="btn sm ${leidas.length ? '' : 'primary'}" data-leer-todas ${procesando ? 'disabled' : ''}>${ICON.sparkle} Leer todas con IA</button>` : ''}
          <button class="btn sm" data-lote>${ICON.sparkle} Pasar todas a una IA</button></div>` : ''}
      <div class="card tight mb">${UsoIA.html({ corto: true })}</div>
      <div class="xs mb" data-cola></div>
      ${l.length ? `<div class="fotos-grid">${l.map((f) => {
        const e = f.entrenoId ? DB.get('entrenos', f.entrenoId) : null;
        return `<div class="card foto-card" data-foto-id="${f.id}">
          ${miniaturas(f)}
          <div class="mt-s"><b>${esc(Logic.nombreDep(f.deportistaId))}</b></div>
          <div class="small">${esc(e ? e.titulo : f.titulo || 'Sesión libre')}</div>
          <div class="xs muted">${esc(cuandoTxt(f))}${f.intentos > 1 ? ` · ${f.intentos} intentos` : ''}</div>
          <div class="mt-s" data-vivo-foto="${f.id}">${estadoHTML(f, gs)}</div>
          ${f.lectura ? `<button class="btn sm primary mt-s" data-revisar>Revisar y guardar</button>` : ''}
          <div class="row gap wrap mt"><button class="btn sm ${f.lectura ? '' : 'primary'}" data-ia ${ocupada(f) ? 'disabled' : ''}>${ICON.sparkle} ${f.lectura ? 'Volver a leer' : 'Leer con IA'}</button><button class="btn sm" data-otra-ia title="Copiar instrucciones y fotos para ChatGPT, Gemini o Claude">${ICON.sparkle} Otra IA</button><button class="btn sm" data-mano>${ICON.edit} Cargar a mano</button><span class="grow"></span><button class="icon-btn sm" data-borrar title="Borrar foto">${ICON.trash}</button></div>
          <div class="xs" data-estado></div>
        </div>`;
      }).join('')}</div>` : '<div class="empty">No hay fotos para revisar.</div>'}`;
    const de = (b) => DB.get('fotos', b.closest('[data-foto-id]').dataset.fotoId);
    on('[data-ver-foto]', (ev, img) => verGrande(img.src));
    on('[data-borrar]', async (ev, b) => {
      const f = de(b);
      if (!f || !(await U.confirmar(`¿Borrar la foto de ${Logic.nombreDep(f.deportistaId)}? El trabajo no se anota.`, { ok: 'Borrar', peligro: true }))) return;
      DB.del('fotos', f.id); U.toast('Foto borrada', 'ok'); vistaCoach(main);
    });
    const abrirEditor = (f, extra = {}) => {
      const e = f.entrenoId ? DB.get('entrenos', f.entrenoId) : null;
      Registro.editorModal({
        deportistaId: f.deportistaId, entreno: e, fecha: f.fecha, tipo: f.tipo, titulo: f.titulo, fuente: 'foto',
        fotos: (f.fotos || []).map((url) => ({ url })),
        sensaciones: { energia: f.energia ?? null, coste: f.coste ?? null, comentario: f.comentario || '' },
        ...extra,
        onGuardado: (res) => { resolver(f.deportistaId, res.entrenoId, f.id, res); U.toast('Trabajo anotado', 'ok'); vistaCoach(main); },
      });
    };
    on('[data-mano]', (ev, b) => { const f = de(b); if (f) abrirEditor(f); });
    // Con lo que leyó la IA (en lote): se abre el editor ya cargado; "en fila" pasa a la siguiente al guardar
    const conLectura = (f) => { const s = f.lectura; return { series: s.series, tipo: f.entrenoId ? f.tipo : s.medio, titulo: f.entrenoId ? f.titulo : s.descripcion || f.titulo, fecha: f.entrenoId ? f.fecha : s.fecha || f.fecha }; };
    const revisarEnFila = (ids, hechas = 0) => {
      const f = ids.length ? DB.get('fotos', ids[0]) : null;
      if (!f) { if (hechas) U.toast(`Listo: ${hechas} trabajo${hechas > 1 ? 's' : ''} anotado${hechas > 1 ? 's' : ''}`, 'ok'); vistaCoach(main); return; }
      const e = f.entrenoId ? DB.get('entrenos', f.entrenoId) : null;
      Registro.editorModal({
        deportistaId: f.deportistaId, entreno: e, fecha: f.fecha, tipo: f.tipo, titulo: f.titulo, fuente: 'foto',
        fotos: (f.fotos || []).map((url) => ({ url })),
        sensaciones: { energia: f.energia ?? null, coste: f.coste ?? null, comentario: f.comentario || '' },
        ...conLectura(f),
        onGuardado: (res) => { if (res) resolver(f.deportistaId, res.entrenoId, f.id, res); setTimeout(() => revisarEnFila(ids.slice(1), hechas + (res ? 1 : 0)), 250); },
      });
    };
    on('[data-revisar]', (ev, b) => { const f = de(b); if (f && f.lectura) revisarEnFila([f.id]); });
    on('[data-revisar-todas]', () => revisarEnFila(leidas.map((f) => f.id)));
    // Leer todas con IA ya, sin esperar a juntar 3 ni los 15 minutos (igual van de a 3 por pedido)
    on('[data-leer-todas]', async (ev, btn) => {
      const msg = $('[data-cola]', main);
      // Las que la IA ya no pudo leer también entran a la fila
      btn.disabled = true;
      await Promise.all(todas().filter((f) => !f.lectura && (!f.cola || enEspera(f)) && !ocupada(f)).map((f) => DB.parchar('fotos', f.id, { cola: true, intentosIA: 0, esperaIA: null })));
      const enOtro = () => todas().filter((f) => ocupada(f) && !(proceso && proceso.ids.includes(f.id))).length;
      const yaLeyendo = procesando;
      const n = await procesarFila({ forzar: true, onEstado: (t) => { msg.textContent = t; } });
      if (main._fotosTok !== tok) return;
      const quedan = todas().filter((f) => !f.lectura).length;
      if (!n && (yaLeyendo || enOtro())) U.toast('La IA ya las está leyendo: esperá el resultado', 'ok');
      else U.toast(n ? `La IA leyó ${n}${quedan ? ` · ${quedan} sin leer` : ''}` : Gemini.sinCuota() ? 'Se terminó la cuota gratis de la IA por ahora' : 'La IA no pudo leerlas', n ? 'ok' : 'error');
      vistaCoach(main);
    });
    on('[data-lote]', () => loteModal(l, (n) => { U.toast(`La IA leyó ${n} de ${l.length}: revisalas y guardalas`, 'ok'); vistaCoach(main); setTimeout(() => { const b = $('[data-revisar-todas]', main); if (b) b.focus(); }, 50); }));
    on('[data-otra-ia]', (ev, b) => {
      const f = de(b); if (!f) return;
      otraIAModal(f, (s) => abrirEditor(f, { series: s.series, tipo: f.entrenoId ? f.tipo : s.medio, titulo: f.entrenoId ? f.titulo : s.descripcion || f.titulo, fecha: f.entrenoId ? f.fecha : s.fecha || f.fecha }));
    });
    on('[data-ia]', async (ev, b) => {
      const f = de(b);
      if (!f) return;
      const out = $('[data-estado]', b.closest('[data-foto-id]'));
      out.textContent = '';
      b.disabled = true;
      // Se avisa a los demás celulares que esta foto ya se está leyendo
      const releer = !!f.lectura;
      const t = await tomar(f.id, { releer });
      if (!t.ok) {
        const act = t.obj;
        const txt = act && act.lectura ? 'La IA ya leyó esta foto: tocá Revisar y guardar' : act && ocupada(act) ? 'Esta foto ya se está leyendo: esperá el resultado' : t.motivo === 'falta' ? 'Esta foto ya se anotó o se borró' : 'No se pudo empezar: revisá la conexión y probá de nuevo';
        U.toast(txt, t.motivo === 'red' ? 'error' : 'ok');
        if (main._fotosTok === tok) vistaCoach(main);
        return;
      }
      const una = { desde: Date.now(), estado: 'Preparando las fotos…' };
      unas.set(f.id, una);
      const proc = ProcesoIA.abrir([f]), marca = latido([t.obj], proc);
      refrescar();
      try {
        const { sesiones } = await Gemini.analizar(aFiles(f), (e, d) => { if (!d) una.estado = e; proc.paso(e, d); }).finally(() => { unas.delete(f.id); ultimaBajada = Date.now(); });
        const s = sesiones[0];
        proc.resultado(f.id, resumenDe(sesiones.filter((x) => x.series.length)));
        if (!s || !s.series.length) throw new Error('no se encontraron datos en la foto.');
        // La lectura queda guardada: si se cierra sin guardar no hace falta volver a leerla
        await marca.soltar(f.id, { cola: false, lectura: lecturaDe(s) });
        proc.cerrar('ok', 'Terminó: 1 trabajo leído');
        if (main._fotosTok === tok) vistaCoach(main);
        abrirEditor(f, { series: s.series, tipo: f.entrenoId ? f.tipo : s.medio, titulo: f.entrenoId ? f.titulo : s.descripcion || f.titulo, fecha: f.entrenoId ? f.fecha : s.fecha || f.fecha });
      } catch (err) {
        marca.soltar(f.id, { motivo: err.message, ...(f.cola ? { esperaIA: enUnaHora() } : {}) }); // queda en la tarjeta aunque se vuelva a pintar
        proc.cerrar('error', `No se pudo: ${err.message}`);
        if (err.sinFuncion && !Gemini.tieneClave()) {
          out.innerHTML = `<span class="red">La IA no está disponible.</span> <button class="link-btn xs" data-clave>Usar clave temporal</button> o cargalo a mano.`;
          const c = $('[data-clave]', out);
          if (c) c.onclick = async () => { if (await Gemini.pedirClave()) b.click(); };
        } else out.innerHTML = `<span class="red">No se pudo leer: ${esc(err.message)}</span> Probá de nuevo, usá <b>Otra IA</b> o cargalo a mano.`;
      }
      b.disabled = false;
    });
  }

  /* ---------------- Deportista ---------------- */
  // En Semana: queda a la vista hasta que la revise (el cartelito que avisa dura unos segundos)
  function avisoDepHTML(depId) {
    const n = deDep(depId).filter((f) => f.lectura).length;
    return n ? `<a class="card aviso-fotos" href="#/ergo"><span class="amber">${ICON.camera}</span><div class="grow"><b>La IA ya leyó ${n === 1 ? 'tu foto' : `${n} fotos tuyas`}</b><div class="xs muted">Revisá los datos y envial${n === 1 ? 'a' : 'as'} para que cuente${n === 1 ? '' : 'n'}.</div></div><span class="dim">${ICON.right}</span></a>` : '';
  }
  // Lista de sus fotos guardadas (en Anotar)
  function listaDepHTML(depId) {
    const l = deDep(depId);
    if (!l.length) return '';
    return `<div class="card"><h3>Tus fotos</h3><div class="list">${l.map((f) => {
        const e = f.entrenoId ? DB.get('entrenos', f.entrenoId) : null;
        const estado = f.lectura ? '<span class="green">la IA ya la leyó</span>' : ocupada(f) ? 'la IA la está leyendo' : f.cola && enEspera(f) ? `la IA no pudo: prueba de nuevo a las ${horaDe(f.esperaIA)}` : f.cola ? 'en la fila de la IA (sale en 15 min o antes)' : 'el entrenador la puede cargar';
        return `<div class="list-item" data-foto-id="${f.id}"><img class="li-foto" src="${f.fotos[0]}" alt="" data-ver-foto="0"><div class="grow" style="min-width:0"><b class="ellipsis" style="display:block">${esc(e ? e.titulo : f.titulo || 'Trabajo')}</b><div class="xs muted ellipsis">${esc(U.cuando(f.fecha))} · ${estado}</div></div>
          ${f.lectura ? '<button class="btn sm primary" data-revisar-foto>Revisar</button>' : f.cola || ocupada(f) ? '' : '<button class="btn sm" data-reintentar>Reintentar</button>'}<button class="icon-btn sm" data-borrar-foto title="Borrar">${ICON.trash}</button></div>`;
      }).join('')}</div></div>`;
  }

  /* ---------------- Administrador: cómo está la fila ahora ---------------- */
  function adminHTML() {
    const l = todas(), gs = grupos();
    firmaVista = firma(l);
    return `<div data-panel-ia>${panelHTML(l, gs)}</div>${l.length ? `<div class="list mt">${l.map((f) => {
      const e = f.entrenoId ? DB.get('entrenos', f.entrenoId) : null;
      return `<div class="list-item" style="align-items:flex-start"><img class="li-foto" src="${f.fotos[0]}" alt=""><div class="grow" style="min-width:0"><b>${esc(Logic.nombreDep(f.deportistaId))}</b><div class="xs muted">${esc(e ? e.titulo : f.titulo || 'Sesión libre')} · ${esc(cuandoTxt(f))}</div><div class="mt-s" data-vivo-foto="${f.id}">${estadoHTML(f, gs)}</div></div></div>`;
    }).join('')}</div>` : '<div class="small muted mt-s">No hay fotos esperando.</div>'}`;
  }

  return { adminHTML, procesarFila, ocupada, armarPDF, promptLote, leerLote, prepararChicas, aFiles, guardar, todas, deDep, resolver, verGrande, avisoCoachHTML, avisoDepHTML, vistaCoach, listaDepHTML, MAX_GUARDAR };
})();
