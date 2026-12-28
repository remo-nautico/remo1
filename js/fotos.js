/* ============================================================
   REMO · Fotos que la IA no pudo leer
   ------------------------------------------------------------
   Si la IA falla o tarda demasiado, la foto se guarda en Supabase
   (colección "fotos", ver js/store.js). Si no hay señal, queda en
   la cola del celular y se sube sola cuando vuelve.
   Después:
   - el deportista la puede reintentar desde Anotar;
   - el entrenador la ve en "Fotos para revisar", la lee con IA o
     carga los datos a mano, y la foto se borra.
   ============================================================ */
const Fotos = (() => {
  const { esc, $ } = U;
  const MAX_GUARDAR = 3;     // fotos por trabajo que se guardan
  const LADO = 1024;         // más chicas que las que van a la IA: ocupan menos en la base
  const ESPERA_IA_MS = 45000; // si la IA tarda más que esto, se guarda la foto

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

  // Corre la promesa, pero si tarda más de ms la da por fallida
  function conTiempo(p, ms = ESPERA_IA_MS) {
    let t;
    return Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => { const e = new Error('la IA tardó demasiado en responder.'); e.lento = true; rej(e); }, ms); })])
      .finally(() => clearTimeout(t));
  }

  // Lee las fotos con Gemini y, si Gemini no anda (caído, sin cuota, sin clave o muy lento),
  // con el lector propio del celular. Devuelve { sesiones, fotos, local }.
  async function leer(files, onEstado = () => {}) {
    try {
      return await conTiempo(Gemini.analizar(files, onEstado));
    } catch (err) {
      // Sesión vencida o cuenta fuera del club: no es problema de la IA
      if (/sesión|iniciar sesión|no fue aprobada|no está en el club/i.test(err.message || '')) throw err;
      try {
        const r = await conTiempo(Lector.leer(files, onEstado), 90000);
        if (r.sesiones.length && r.sesiones[0].series.length) {
          const fotos = await Promise.all([...files].slice(0, Gemini.MAX_FOTOS).map(Gemini.fotoABase64));
          return { sesiones: r.sesiones, fotos, local: true };
        }
      } catch (e2) { console.warn('Lector del celular:', e2); }
      throw err;
    }
  }

  // Guarda (o actualiza) la foto pendiente de un deportista
  function guardar({ id, deportistaId, entrenoId, fecha, tipo, titulo, fotos, motivo }) {
    const viejo = id ? DB.get('fotos', id) : null;
    return DB.put('fotos', {
      ...(viejo || {}),
      ...(id ? { id } : {}),
      deportistaId, entrenoId: entrenoId || null, fecha: fecha || U.hoy(), tipo: tipo || 'ergo', titulo: titulo || '',
      fotos: fotos || (viejo && viejo.fotos) || [],
      motivo: motivo || '', intentos: ((viejo && viejo.intentos) || 0) + 1,
      creado: (viejo && viejo.creado) || new Date().toISOString(),
    });
  }
  const todas = () => DB.all('fotos').filter((f) => f.fotos && f.fotos.length).sort((a, b) => (b.creado || '').localeCompare(a.creado || ''));
  const deDep = (depId) => todas().filter((f) => f.deportistaId === depId);
  // Al anotar el trabajo (de cualquier forma), la foto pendiente de ese entreno ya no hace falta
  function resolver(depId, entrenoId, fotoId) {
    DB.all('fotos').filter((f) => f.id === fotoId || (entrenoId && f.deportistaId === depId && f.entrenoId === entrenoId)).forEach((f) => DB.del('fotos', f.id));
  }

  const cuandoTxt = (f) => `${U.cuando(f.fecha)}${f.creado ? ` · subida ${U.fechaCorta(f.creado.slice(0, 10))} ${f.creado.slice(11, 16)}` : ''}`;
  const miniaturas = (f, clase = '') => `<div class="thumbs ${clase}">${(f.fotos || []).map((u, i) => `<img src="${u}" alt="Foto ${i + 1}" data-ver-foto="${i}">`).join('')}</div>`;

  // Foto en grande (para leer los números a mano)
  function verGrande(url) {
    U.modal({ titulo: 'Foto', ancho: 900, html: `<img src="${url}" alt="" style="width:100%;border-radius:10px;display:block">` });
  }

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
      titulo: 'Leer con otra IA', sub: esc(Logic.nombreDep(f.deportistaId)), ancho: 620,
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

  /* ---------------- Entrenador ---------------- */
  function avisoCoachHTML() {
    const n = todas().length;
    if (!n) return '';
    return `<a class="card aviso-fotos mb" href="#/fotos"><span class="amber">${ICON.camera}</span><div class="grow"><b>${n} foto${n > 1 ? 's' : ''} para revisar</b><div class="xs muted">La IA no las pudo leer. Cargá los datos para que cuenten.</div></div><span class="dim">${ICON.right}</span></a>`;
  }

  function vistaCoach(main) {
    const l = todas();
    main.innerHTML = `<div class="page-head"><div><div class="eyebrow">Foto + IA</div><h1>Fotos para revisar</h1></div></div>
      <p class="small muted" style="margin-top:0">Fotos que los deportistas subieron y la IA no pudo leer (sin conexión, la IA caída o muy lenta). Leelas con IA desde acá, pasalas a <b>otra IA</b> (ChatGPT, Gemini, Claude) con las instrucciones listas para pegar, o cargá los datos a mano: al guardar, el trabajo queda anotado y la foto se borra.</p>
      ${l.length ? `<div class="fotos-grid">${l.map((f) => {
        const e = f.entrenoId ? DB.get('entrenos', f.entrenoId) : null;
        return `<div class="card foto-card" data-foto-id="${f.id}">
          ${miniaturas(f)}
          <div class="mt-s"><b>${esc(Logic.nombreDep(f.deportistaId))}</b></div>
          <div class="small">${esc(e ? e.titulo : f.titulo || 'Sesión libre')}</div>
          <div class="xs muted">${esc(cuandoTxt(f))}${f.intentos > 1 ? ` · ${f.intentos} intentos` : ''}</div>
          ${f.motivo ? `<div class="xs muted mt-s">Motivo: ${esc(f.motivo)}</div>` : ''}
          <div class="row gap wrap mt"><button class="btn sm primary" data-ia>${ICON.sparkle} Leer con IA</button><button class="btn sm" data-otra-ia title="Copiar instrucciones y fotos para ChatGPT, Gemini o Claude">${ICON.sparkle} Otra IA</button><button class="btn sm" data-mano>${ICON.edit} Cargar a mano</button><span class="grow"></span><button class="icon-btn sm" data-borrar title="Borrar foto">${ICON.trash}</button></div>
          <div class="xs" data-estado></div>
        </div>`;
      }).join('')}</div>` : '<div class="empty">No hay fotos pendientes. 👌</div>'}`;
    const de = (b) => DB.get('fotos', b.closest('[data-foto-id]').dataset.fotoId);
    U.on(main, 'click', '[data-ver-foto]', (ev, img) => verGrande(img.src));
    U.on(main, 'click', '[data-borrar]', async (ev, b) => {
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
        onGuardado: (res) => { resolver(f.deportistaId, res.entrenoId, f.id); U.toast('Trabajo anotado y foto borrada', 'ok'); vistaCoach(main); },
      });
    };
    U.on(main, 'click', '[data-mano]', (ev, b) => { const f = de(b); if (f) abrirEditor(f); });
    U.on(main, 'click', '[data-otra-ia]', (ev, b) => {
      const f = de(b); if (!f) return;
      otraIAModal(f, (s) => abrirEditor(f, { series: s.series, tipo: f.entrenoId ? f.tipo : s.medio, titulo: f.entrenoId ? f.titulo : s.descripcion || f.titulo, fecha: f.entrenoId ? f.fecha : s.fecha || f.fecha }));
    });
    U.on(main, 'click', '[data-ia]', async (ev, b) => {
      const f = de(b);
      if (!f) return;
      const out = $('[data-estado]', b.closest('[data-foto-id]'));
      b.disabled = true;
      try {
        const { sesiones, local } = await leer(aFiles(f), (t) => { out.textContent = t; });
        if (local) U.toast('Gemini no respondió: lo leyó el lector del celular. Revisá bien los números.');
        out.textContent = '';
        const s = sesiones[0];
        if (!s || !s.series.length) throw new Error('no se encontraron datos en la foto.');
        abrirEditor(f, { series: s.series, tipo: f.entrenoId ? f.tipo : s.medio, titulo: f.entrenoId ? f.titulo : s.descripcion || f.titulo, fecha: f.entrenoId ? f.fecha : s.fecha || f.fecha });
      } catch (err) {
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
  // Lista de sus fotos guardadas (en Anotar)
  function listaDepHTML(depId) {
    const l = deDep(depId);
    if (!l.length) return '';
    return `<div class="eyebrow mt-l mb-s">Fotos guardadas sin leer</div>
      <div class="card flush list">${l.map((f) => {
        const e = f.entrenoId ? DB.get('entrenos', f.entrenoId) : null;
        return `<div class="list-item" data-foto-id="${f.id}"><img class="li-foto" src="${f.fotos[0]}" alt="" data-ver-foto="0"><div class="grow" style="min-width:0"><b class="ellipsis" style="display:block">${esc(e ? e.titulo : f.titulo || 'Trabajo')}</b><div class="xs muted ellipsis">${esc(U.cuando(f.fecha))} · el entrenador la puede cargar</div></div>
          <button class="btn sm" data-reintentar>Reintentar</button><button class="icon-btn sm" data-borrar-foto title="Borrar">${ICON.trash}</button></div>`;
      }).join('')}</div>`;
  }

  return { prepararChicas, aFiles, conTiempo, leer, guardar, todas, deDep, resolver, verGrande, avisoCoachHTML, vistaCoach, listaDepHTML, ESPERA_IA_MS };
})();
