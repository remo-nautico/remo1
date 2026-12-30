/* ============================================================
   REMO · Para el deportista: avisos, notificaciones y objetivos
   ------------------------------------------------------------
   - Avisos del entrenador (colección "avisos"): por ejemplo
     "te falta anotar el entreno del martes".
   - Notificación del entreno del día con el bote y el asiento.
     Sin servidor de notificaciones, aparece al abrir la app o al
     volver a ella (no llega con la app cerrada del todo).
   - Objetivos personales con barra de progreso (se guardan en la
     ficha del deportista: los puede editar él mismo).
   ============================================================ */
const Metas = (() => {
  const { esc, $ } = U;
  const LS_VISTOS = 'remo-avisos-vistos';
  const LS_NOTIF = 'remo-notif';

  /* ---------------- Avisos del entrenador ---------------- */
  const vistos = () => { try { return new Set(JSON.parse(localStorage.getItem(LS_VISTOS) || '[]')); } catch (e) { return new Set(); } };
  // Avisos del administrador para todo el club, un equipo, los atletas o los entrenadores (ver js/admin.js)
  function generales(tecnico) {
    const v = vistos(), me = tecnico ? null : DB.get('deportistas', DB.session.userId);
    return DB.where('avisos', (a) => a.tipo === 'general' && a.hasta >= U.hoy() && !v.has(a.id)
      && (a.a === 'todos' || a.a === (tecnico ? 'entrenadores' : 'deportistas') || (!!me && Logic.enEquipo(me, a.a))));
  }
  const avisosCoachHTML = () => tarjetas(generales(true).sort((a, b) => (b.creado || '').localeCompare(a.creado || '')));
  function avisosPara(depId) {
    const v = vistos();
    const desde = U.addDias(U.hoy(), -7);
    return [...generales(false), ...DB.where('avisos', (a) => a.tipo !== 'general' && (a.para || []).includes(depId) && !v.has(a.id) && (a.creado || '').slice(0, 10) >= desde)]
      // Si ya anotó ese entreno, el aviso de "te falta anotar" no hace falta
      .filter((a) => !(a.tipo === 'anotar' && a.entrenoId && (Logic.resultadoDe(a.entrenoId, depId) || Logic.ausenciaDe(a.entrenoId, depId))))
      .sort((a, b) => (b.creado || '').localeCompare(a.creado || ''));
  }
  const avisosHTML = (depId) => tarjetas(avisosPara(depId));
  function tarjetas(l) {
    return l.map((a) => `<div class="card tight mb-s aviso" data-aviso="${esc(a.id)}">
      <div class="row gap"><span class="amber">${ICON.alert}</span><div class="grow"><div class="small">${esc(a.texto || '')}</div><div class="xs muted">${esc(a.autor || (a.tipo === 'general' ? 'Administración' : 'Tu entrenador'))} · ${esc(U.fechaCorta((a.creado || U.hoy()).slice(0, 10)))}</div></div></div>
      <div class="row gap end mt-s">${a.tipo === 'anotar' && a.entrenoId ? `<a class="btn sm primary" href="#/ergo/${esc(a.entrenoId)}">Anotar</a>` : ''}<button type="button" class="btn sm" data-aviso-ok="${esc(a.id)}">Listo</button></div></div>`).join('');
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-aviso-ok]');
    if (!b) return;
    const v = vistos(); v.add(b.dataset.avisoOk);
    localStorage.setItem(LS_VISTOS, JSON.stringify([...v].slice(-200)));
    const card = b.closest('[data-aviso]'); if (card) card.remove();
  });

  /* ---------------- Notificaciones ---------------- */
  const soportadas = () => 'Notification' in window;
  const activas = () => soportadas() && Notification.permission === 'granted' && localStorage.getItem(LS_NOTIF) === 'si';
  async function activar() {
    if (!soportadas()) { U.toast('Este navegador no permite notificaciones. En iPhone, primero agregá la app a la pantalla de inicio.', 'error'); return false; }
    const p = await Notification.requestPermission();
    if (p !== 'granted') { U.toast('No diste permiso para las notificaciones.', 'error'); return false; }
    localStorage.setItem(LS_NOTIF, 'si');
    notificar();
    return true;
  }
  function desactivar() { localStorage.setItem(LS_NOTIF, 'no'); }
  async function mostrar(titulo, cuerpo, tag) {
    try {
      const reg = navigator.serviceWorker && (await navigator.serviceWorker.getRegistration());
      if (reg) await reg.showNotification(titulo, { body: cuerpo, tag, icon: 'icon.svg' });
      else new Notification(titulo, { body: cuerpo, tag });
    } catch (e) { console.warn('Notificación', e); }
  }
  // Una vez por entreno y por aviso: el entreno de hoy (con bote y asiento) y los avisos nuevos
  function notificar() {
    const s = DB.session;
    if (!activas() || !s || s.rol !== 'deportista') return;
    const me = DB.get('deportistas', s.userId);
    if (!me) return;
    const ya = new Set(JSON.parse(localStorage.getItem('remo-notif-hechas') || '[]'));
    const hoy = U.hoy();
    const eqs = Logic.equiposDe(me);
    Logic.entrenosDia(hoy, eqs.length ? eqs : null).forEach((e) => {
      const k = 'e:' + e.id;
      if (ya.has(k) || Logic.resultadoDe(e.id, me.id) || Logic.ausenciaDe(e.id, me.id)) return;
      const mb = e.tipo === 'agua' ? Logic.miBote(e, me.id) : null;
      mostrar(`Hoy ${e.hora || ''} · ${e.titulo || 'Entreno'}`.trim(), mb ? `Vas en ${mb.barco.nombre} (${mb.barco.clase}) · ${mb.asiento}` : ([U.descBloques(e.bloques), e.notas].find((x) => x && x !== e.titulo) || 'Tocá para ver el detalle.'), k);
      ya.add(k);
    });
    avisosPara(me.id).forEach((a) => { const k = 'a:' + a.id; if (!ya.has(k)) { mostrar(a.tipo === 'general' ? 'Aviso del club' : 'Aviso de tu entrenador', a.texto || '', k); ya.add(k); } });
    localStorage.setItem('remo-notif-hechas', JSON.stringify([...ya].slice(-300)));
  }
  function notifHTML() {
    const on = activas();
    return `<div class="list-item"><span>${ICON.campana}</span><div class="grow"><div><b>Notificaciones</b></div><div class="xs muted">El entreno del día, con tu bote. Aparece al abrir la app.</div></div>
      <label class="check sw"><input type="checkbox" data-notif aria-label="Notificaciones" ${on ? 'checked' : ''}></label></div>`;
  }
  document.addEventListener('change', async (e) => {
    const c = e.target.closest('[data-notif]');
    if (!c) return;
    if (c.checked) c.checked = await activar(); else desactivar();
  });

  /* ---------------- Objetivos ---------------- */
  const z2Actual = (depId) => {
    const desde = U.addDias(U.hoy(), -28);
    const l = Logic.resultadosDep(depId).filter((r) => r.tipo === 'ergo' && !r.incompleto && r.parcial && r.fecha >= desde && Logic.categoriaDe(r) === 'z2').map((r) => r.parcial);
    return l.length ? l.reduce((a, b) => a + b, 0) / l.length : null;
  };
  const TIPOS = {
    '2000': { nombre: 'Bajar mi 2000 m', unidad: 'tiempo', ej: '7:00.0', menor: true, actual: (id) => Logic.mejores(id).mejor2000 || null },
    z2: { nombre: 'Parcial /500 en Z2 (ergo)', unidad: 'tiempo', ej: '2:00.0', menor: true, actual: z2Actual },
    metros_mes: { nombre: 'Metros en el mes', unidad: 'metros', ej: '150000', menor: false, actual: (id) => Logic.metrosMes(id) },
    sesiones_semana: { nombre: 'Entrenos por semana', unidad: 'n', ej: '6', menor: false, actual: (id) => { const l = U.lunes(U.hoy()); return new Set(Logic.resultadosDep(id).filter((r) => r.fecha >= l).map((r) => r.fecha + (r.entrenoId || r.id))).size; } },
  };
  const fmt = (t, v) => (v == null ? '—' : t.unidad === 'tiempo' ? U.fmtTiempo(v) : t.unidad === 'metros' ? U.fmtKm(v) : String(v));
  function progreso(o, depId) {
    const t = TIPOS[o.tipo];
    if (!t) return null;
    const actual = t.actual(depId);
    let p = 0;
    if (actual != null) {
      if (t.menor) {
        if (actual <= o.meta) p = 1;
        else if (o.base && o.base > o.meta) p = Math.max(0, (o.base - actual) / (o.base - o.meta));
      } else p = Math.min(1, actual / o.meta);
    }
    return { t, actual, p, logrado: p >= 1 };
  }
  // Un objetivo con su barra. compacto: sin el botón de borrar
  function objetivoHTML(o, x, compacto) {
    const falta = x.actual == null || x.logrado ? '' : x.t.unidad === 'tiempo' ? `Te faltan ${(x.actual - o.meta).toFixed(1).replace('.', ',')} s` : x.t.unidad === 'metros' ? `Te faltan ${U.fmtKm(o.meta - x.actual)}m` : `Te faltan ${o.meta - x.actual}`;
    return `<div class="${compacto ? '' : 'mt'}"><div class="row gap"><b class="grow">${compacto === true ? 'Objetivo: ' : ''}${esc(compacto === true ? x.t.nombre.toLowerCase() : x.t.nombre)}</b>${x.logrado ? '<span class="tag green">Logrado</span>' : ''}${compacto ? '' : `<button type="button" class="icon-btn sm" data-obj-del="${esc(o.id)}" aria-label="Borrar objetivo">${ICON.trash}</button>`}</div>
      <div class="row between small mt-s"><span>Hoy <b>${fmt(x.t, x.actual)}</b></span><span>Meta <b>${fmt(x.t, o.meta)}</b></span></div>
      <div class="progress mt-s"><i style="width:${Math.round(x.p * 100)}%"></i></div>
      <div class="small muted mt-s">${[falta, o.hasta ? (o.hasta < U.hoy() && !x.logrado ? `la fecha era el ${U.fechaCorta(o.hasta)}` : `hasta el ${U.fechaCorta(o.hasta)}`) : ''].filter(Boolean).map(esc).join(', ')}</div></div>`;
  }
  function objetivosHTML(me) {
    const l = (me.objetivos || []).map((o) => ({ o, x: progreso(o, me.id) })).filter((y) => y.x);
    return `<div class="row between"><h3>Objetivos</h3><button type="button" class="btn sm" data-obj-nuevo>${ICON.plus} Nuevo</button></div>
      ${l.map((y) => objetivoHTML(y.o, y.x)).join('') || '<div class="muted mt-s">Poné una meta, por ejemplo bajar tu 2000 o sumar metros en el mes, y seguí cuánto te falta.</div>'}`;
  }
  function nuevoObjetivo(me, alGuardar) {
    U.modal({
      titulo: 'Nuevo objetivo', ancho: 420,
      html: `<form><div class="field"><label>Qué querés lograr</label><select name="tipo">${Object.entries(TIPOS).map(([k, t]) => `<option value="${k}">${esc(t.nombre)}</option>`).join('')}</select></div>
        <div class="field"><label>Meta</label><input name="meta" required class="mono" placeholder="${esc(TIPOS['2000'].ej)}"><div class="hint" data-hint></div></div>
        <div class="field"><label>Hasta (opcional)</label><input type="date" name="hasta"></div>
        <div class="row gap end"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary">Guardar</button></div></form>`,
      onMount: (el, close) => {
        const sel = $('[name=tipo]', el), inp = $('[name=meta]', el), hint = $('[data-hint]', el);
        const pintar = () => { const t = TIPOS[sel.value]; inp.placeholder = t.ej; const a = t.actual(me.id); hint.textContent = `Ahora: ${fmt(t, a)}`; };
        sel.onchange = pintar; pintar();
        $('form', el).onsubmit = (e) => {
          e.preventDefault();
          const t = TIPOS[sel.value];
          const meta = t.unidad === 'tiempo' ? U.leerTiempo(inp.value) : Number(String(inp.value).replace(/\./g, '').replace(',', '.'));
          if (!meta || meta <= 0) { U.toast(t.unidad === 'tiempo' ? 'Escribí la meta como 7:00.0' : 'Escribí un número', 'error'); return; }
          const o = { id: U.uid('obj_'), tipo: sel.value, meta, base: t.actual(me.id), hasta: $('[name=hasta]', el).value || null, creado: U.hoy() };
          const yo = DB.get('deportistas', me.id) || me;
          DB.put('deportistas', { ...yo, objetivos: [...(yo.objetivos || []), o] });
          close(); alGuardar();
        };
      },
    });
  }
  function bindObjetivos(main, me, alCambiar) {
    U.on(main, 'click', '[data-obj-nuevo]', () => nuevoObjetivo(me, alCambiar));
    U.on(main, 'click', '[data-obj-del]', async (e, b) => {
      if (!(await U.confirmar('¿Borrar este objetivo?', { ok: 'Borrar', peligro: true }))) return;
      const yo = DB.get('deportistas', me.id) || me;
      DB.put('deportistas', { ...yo, objetivos: (yo.objetivos || []).filter((o) => o.id !== b.dataset.objDel) });
      alCambiar();
    });
  }

  /* ---------------- Racha y logros ---------------- */
  // Semanas seguidas con al menos un trabajo anotado (la actual cuenta si ya hay algo)
  function racha(depId) {
    const semanas = new Set(Logic.resultadosDep(depId).map((r) => U.lunes(r.fecha)));
    let l = U.lunes(U.hoy());
    if (!semanas.has(l)) l = U.addDias(l, -7);
    let n = 0;
    while (semanas.has(l)) { n++; l = U.addDias(l, -7); }
    return n;
  }
  function rachaHTML(depId) {
    const n = racha(depId);
    return n >= 2 ? `<span class="tag amber" title="Semanas seguidas entrenando">${ICON.flame} ${n} semanas</span>` : '';
  }
  // Cada logro: { id, nombre, desc, hecho, avance 0..1 }
  function logros(depId) {
    const rs = Logic.resultadosDep(depId);
    const metros = rs.reduce((a, r) => a + (r.metros || 0), 0);
    const m2k = Logic.mejores(depId).mejor2000;
    const rc = racha(depId);
    const out = [];
    [[10, 'Primeros 10'], [50, '50 trabajos'], [100, '100 trabajos'], [250, '250 trabajos']].forEach(([n, t]) => out.push({ id: 'n' + n, nombre: t, desc: `${n} trabajos anotados`, hecho: rs.length >= n, avance: Math.min(1, rs.length / n) }));
    [[100000, '100 k'], [500000, 'Medio millón'], [1000000, 'Un millón']].forEach(([n, t]) => out.push({ id: 'm' + n, nombre: t, desc: `${U.fmtKm(n)} remados en total`, hecho: metros >= n, avance: Math.min(1, metros / n) }));
    [[4, 'Un mes sin parar'], [8, 'Dos meses sin parar'], [12, 'Tres meses sin parar']].forEach(([n, t]) => out.push({ id: 'r' + n, nombre: t, desc: `${n} semanas seguidas entrenando`, hecho: rc >= n, avance: Math.min(1, rc / n) }));
    [[480, '2000 bajo 8:00'], [450, '2000 bajo 7:30'], [420, '2000 bajo 7:00'], [390, '2000 bajo 6:30']].forEach(([t, n]) => out.push({ id: 't' + t, nombre: n, desc: 'Marca en un 2000 m de ergómetro', hecho: !!m2k && m2k < t, avance: m2k ? Math.min(1, t / m2k) : 0 }));
    return out;
  }
  const logroHTML = (x) => `<div class="logro ${x.hecho ? 'on' : ''}" title="${esc(x.desc)}"><span style="--p:${Math.round(x.avance * 100)}%">${{ n: ICON.check, m: ICON.boat, r: ICON.flame, t: ICON.copa }[x.id[0]] || ICON.flag}</span><b>${esc(x.nombre)}</b><small>${x.hecho ? 'Conseguido' : `${Math.round(x.avance * 100)} %`}</small></div>`;
  function logrosHTML(depId) {
    const l = logros(depId), hechos = l.filter((x) => x.hecho), faltan = l.filter((x) => !x.hecho).sort((a, b) => b.avance - a.avance);
    return `<div class="row between"><h3>Logros</h3><span class="muted">${hechos.length} de ${l.length}</span></div>
      <div class="logros mt">${hechos.slice().reverse().map(logroHTML).join('') || '<div class="muted" style="grid-column:1/-1">Todavía no conseguiste ninguno. Abajo están los que tenés más cerca.</div>'}</div>
      ${faltan.length ? `<div class="corte"></div><h3 class="mb">Los que siguen</h3><div class="logros">${faltan.map(logroHTML).join('')}</div>` : ''}`;
  }
  // Avisa una vez cada logro nuevo
  function avisarLogros() {
    const s = DB.session;
    if (!s || s.rol !== 'deportista') return;
    const k = 'remo-logros-' + s.userId;
    const hechos = logros(s.userId).filter((x) => x.hecho);
    const previo = localStorage.getItem(k);
    const vistos = new Set(previo ? JSON.parse(previo) : hechos.map((x) => x.id)); // la primera vez no avisa los viejos
    const nuevos = hechos.filter((x) => !vistos.has(x.id));
    if (nuevos.length) U.toast(`¡Nuevo logro! ${nuevos.map((x) => x.nombre).join(' · ')}`, 'ok');
    localStorage.setItem(k, JSON.stringify(hechos.map((x) => x.id)));
  }

  /* ---------------- Instalar la app ---------------- */
  let promptInstalar = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); promptInstalar = e; document.querySelectorAll('[data-instalar-wrap]').forEach((x) => { x.hidden = false; }); });
  const instalada = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  const esIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  function instalarHTML() {
    if (instalada()) return '';
    if (esIOS()) return `<div class="list-item" data-instalar-wrap><span>${ICON.download}</span><div class="grow">Instalar la app<div class="xs muted">En Safari tocá <b>Compartir</b> y después <b>Agregar a inicio</b>. Así abre como app y te llegan los avisos.</div></div></div>`;
    return `<div class="list-item click" data-instalar-wrap ${promptInstalar ? '' : 'hidden'} data-instalar><span>${ICON.download}</span><div class="grow">Instalar la app<div class="xs muted">Queda en la pantalla de inicio y abre sin el navegador.</div></div><span class="dim">${ICON.right}</span></div>`;
  }
  const esAndroid = () => /android/i.test(navigator.userAgent);
  const puedeInstalar = () => !!promptInstalar;
  // Abre el cartel de instalación del navegador (Chrome, Edge, Android). Devuelve true si la instaló
  async function pedirInstalar() {
    if (!promptInstalar) return false;
    promptInstalar.prompt();
    const r = await promptInstalar.userChoice.catch(() => null);
    promptInstalar = null;
    const ok = !!(r && r.outcome === 'accepted');
    if (ok) document.querySelectorAll('[data-instalar-wrap]').forEach((x) => x.remove());
    return ok;
  }
  document.addEventListener('click', async (e) => {
    if (!e.target.closest('[data-instalar]') || !promptInstalar) return;
    promptInstalar.prompt();
    const r = await promptInstalar.userChoice.catch(() => null);
    promptInstalar = null;
    if (r && r.outcome === 'accepted') document.querySelectorAll('[data-instalar-wrap]').forEach((x) => x.remove());
  });

  return { avisosHTML, avisosCoachHTML, avisosPara, notificar, notifHTML, objetivosHTML, objetivoHTML, logroHTML, bindObjetivos, progreso, TIPOS, racha, rachaHTML, logros, logrosHTML, avisarLogros, instalarHTML, instalada, esIOS, esAndroid, puedeInstalar, pedirInstalar };
})();
