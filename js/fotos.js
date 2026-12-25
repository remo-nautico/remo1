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

  /* ---------------- Entrenador ---------------- */
  function avisoCoachHTML() {
    const n = todas().length;
    if (!n) return '';
    return `<a class="card aviso-fotos mb" href="#/fotos"><span class="amber">${ICON.camera}</span><div class="grow"><b>${n} foto${n > 1 ? 's' : ''} para revisar</b><div class="xs muted">La IA no las pudo leer. Cargá los datos para que cuenten.</div></div><span class="dim">${ICON.right}</span></a>`;
  }

  function vistaCoach(main) {
    const l = todas();
    main.innerHTML = `<div class="page-head"><div><div class="eyebrow">Foto + IA</div><h1>Fotos para revisar</h1></div></div>
      <p class="small muted" style="margin-top:0">Fotos que los deportistas subieron y la IA no pudo leer (sin conexión, la IA caída o muy lenta). Leelas con IA desde acá o cargá los datos a mano: al guardar, el trabajo queda anotado y la foto se borra.</p>
      ${l.length ? `<div class="fotos-grid">${l.map((f) => {
        const e = f.entrenoId ? DB.get('entrenos', f.entrenoId) : null;
        return `<div class="card foto-card" data-foto-id="${f.id}">
          ${miniaturas(f)}
          <div class="mt-s"><b>${esc(Logic.nombreDep(f.deportistaId))}</b></div>
          <div class="small">${esc(e ? e.titulo : f.titulo || 'Sesión libre')}</div>
          <div class="xs muted">${esc(cuandoTxt(f))}${f.intentos > 1 ? ` · ${f.intentos} intentos` : ''}</div>
          ${f.motivo ? `<div class="xs muted mt-s">Motivo: ${esc(f.motivo)}</div>` : ''}
          <div class="row gap wrap mt"><button class="btn sm primary" data-ia>${ICON.sparkle} Leer con IA</button><button class="btn sm" data-mano>${ICON.edit} Cargar a mano</button><span class="grow"></span><button class="icon-btn sm" data-borrar title="Borrar foto">${ICON.trash}</button></div>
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
        ...extra,
        onGuardado: (res) => { resolver(f.deportistaId, res.entrenoId, f.id); U.toast('Trabajo anotado y foto borrada', 'ok'); vistaCoach(main); },
      });
    };
    U.on(main, 'click', '[data-mano]', (ev, b) => { const f = de(b); if (f) abrirEditor(f); });
    U.on(main, 'click', '[data-ia]', async (ev, b) => {
      const f = de(b);
      if (!f) return;
      const out = $('[data-estado]', b.closest('[data-foto-id]'));
      b.disabled = true;
      try {
        const { sesiones } = await conTiempo(Gemini.analizar(aFiles(f), (t) => { out.textContent = t; }));
        out.textContent = '';
        const s = sesiones[0];
        if (!s || !s.series.length) throw new Error('no se encontraron datos en la foto.');
        abrirEditor(f, { series: s.series, tipo: f.entrenoId ? f.tipo : s.medio, titulo: f.entrenoId ? f.titulo : s.descripcion || f.titulo, fecha: f.entrenoId ? f.fecha : s.fecha || f.fecha });
      } catch (err) {
        if (err.sinFuncion && !Gemini.tieneClave()) {
          out.innerHTML = `<span class="red">La IA no está disponible.</span> <button class="link-btn xs" data-clave>Usar clave temporal</button> o cargalo a mano.`;
          const c = $('[data-clave]', out);
          if (c) c.onclick = async () => { if (await Gemini.pedirClave()) b.click(); };
        } else out.innerHTML = `<span class="red">No se pudo leer: ${esc(err.message)}</span> Probá de nuevo o cargalo a mano.`;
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

  return { prepararChicas, aFiles, conTiempo, guardar, todas, deDep, resolver, verGrande, avisoCoachHTML, vistaCoach, listaDepHTML, ESPERA_IA_MS };
})();
