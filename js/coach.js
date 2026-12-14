/* ============================================================
   REMO · Panel del entrenador (parte 1)
   Shell, panel general, calendario, plantillas, programar
   entrenos y detalle de un entreno.
   ============================================================ */
const Coach = (() => {
  const { esc, $, $$ } = U;
  const st = {
    semana: U.lunes(U.hoy()),
    calMes: U.hoy().slice(0, 7),
    calSel: U.hoy(),
    calEquipo: '',
    tplFiltro: 'todas', tplTipo: '', tplBusca: '',
    abiertos: new Set(),
  };
  const VIEWS = {};

  /* ---------------- Shell ---------------- */
  function navItem(href, icon, txt, actual, extra = '') {
    const on = actual === href || (href !== '#/panel' && actual.startsWith(href + '/'));
    return `<a href="${href}" class="${on ? 'on' : ''}">${icon}<span>${txt}</span>${extra}</a>`;
  }
  function sidebar(path) {
    const sol = DB.all('solicitudes').length;
    const eqs = Logic.equipos();
    const actualEq = (path.match(/^#\/equipo\/([^/]+)/) || [])[1];
    return `
      <div class="club">
        <div class="logo">${ICON.oar} REMO</div>
        <div class="n">${esc(DB.club.nombre || 'Mi club')}</div>
      </div>
      <nav class="nav">
        ${navItem('#/panel', ICON.cal, 'Programar entrenos', path)}
        ${navItem('#/calendario', ICON.grid, 'Calendario', path)}
        ${navItem('#/plantillas', ICON.layers, 'Crear plantillas', path)}
        ${navItem('#/hangar', ICON.boat, 'Hangar', path)}
        ${navItem('#/eventos', ICON.flag, 'Eventos', path)}
        ${navItem('#/rankings', ICON.chart, 'Rankings', path)}
        ${navItem('#/tecnico', ICON.whistle, 'Cuerpo técnico', path)}
        ${navItem('#/solicitudes', ICON.inbox, 'Solicitudes', path, sol ? `<span class="badge">${sol}</span>` : '')}
        ${navItem('#/club', ICON.shield, 'Club', path)}
        <div class="nav-sec">Herramientas</div>
        ${navItem('#/calculadora', ICON.calc, 'Calculadora /500 y vatios', path)}
        <div class="nav-sec">Mis equipos</div>
        ${eqs.map((e) => {
          const open = actualEq === e.id || st.abiertos.has(e.id);
          const n = Logic.deportistasDe(e.id).length;
          const sub = [['deportistas', 'Deportistas'], ['tripulaciones', 'Tripulaciones'], ['graficas', 'Gráficas'], ['tests', 'Tests'], ['asistencia', 'Asistencia']];
          return `
            <button class="nav-a" data-team="${e.id}" style="${actualEq === e.id ? 'color:var(--text)' : ''}">
              <span class="dot round" style="background:${e.color}"></span>
              <span class="col"><span>${esc(e.nombre)}</span><span class="sub xs muted">${n} deportistas</span></span>
              <span style="margin-left:auto;color:var(--dim)">${open ? ICON.up : ICON.down}</span>
            </button>
            <div class="subnav ${open ? 'open' : ''}">
              ${sub.map(([k, t]) => `<a href="#/equipo/${e.id}/${k}" class="${path === `#/equipo/${e.id}/${k}` ? 'on' : ''}">${t}</a>`).join('')}
            </div>`;
        }).join('')}
        ${!eqs.length ? '<div class="small dim" style="padding:6px 10px">Creá tu primer equipo en <a href="#/club">Club</a>.</div>' : ''}
      </nav>
      <div class="side-foot">
        <div class="row gap" style="padding:8px 10px">
          <span class="avatar">${U.iniciales(DB.session.nombre)}</span>
          <div class="grow"><div class="small ellipsis">${esc(DB.session.nombre)}</div><div class="xs muted">Entrenador</div></div>
          <button class="icon-btn sm" data-logout title="Cerrar sesión">${ICON.logout}</button>
        </div>
      </div>`;
  }

  function montar(root, path) {
    if (!$('.coach', root)) {
      root.innerHTML = `<div class="coach">
        <aside class="side"></aside>
        <div>
          <div class="topbar-m"><div class="logo">${ICON.oar} REMO</div><span class="small muted ellipsis" data-club-m></span><span class="avatar" data-av-m></span></div>
          <main class="main"></main>
        </div>
        <nav class="tabbar coach-tabbar">
          <a href="#/panel" data-ctab="panel">${ICON.cal}<span>Hoy</span></a>
          <a href="#/calendario" data-ctab="calendario">${ICON.grid}<span>Calendario</span></a>
          <a href="javascript:void 0" data-ctab="programar" class="center"><span class="ic">${ICON.plus}</span><span>Programar</span></a>
          <a href="#/equipo" data-ctab="asistencia">${ICON.check}<span>Asistencia</span></a>
          <a href="javascript:void 0" data-ctab="mas" data-menu>${ICON.menu}<span>Más</span></a>
        </nav></div>`;
      const shell = $('.coach', root);
      U.on(shell, 'click', '[data-menu]', () => shell.classList.toggle('menu-open'));
      shell.addEventListener('click', (e) => { if (e.target === shell && shell.classList.contains('menu-open')) shell.classList.remove('menu-open'); });
      U.on(shell, 'click', '.side a', () => shell.classList.remove('menu-open'));
      U.on(shell, 'click', '[data-team]', (e, b) => {
        const id = b.dataset.team;
        if (st.abiertos.has(id)) st.abiertos.delete(id); else st.abiertos.add(id);
        $('.side', shell).innerHTML = sidebar(location.hash || '#/panel');
      });
      U.on(shell, 'click', '[data-logout]', () => App.logout());
      U.on(shell, 'click', '[data-ctab=programar]', (e) => { e.preventDefault(); programarModal({ fecha: U.hoy() }); });
    }
    const shell = $('.coach', root);
    shell.classList.remove('menu-open');
    $('.side', root).innerHTML = sidebar(path);
    // Barra inferior (celular)
    const eqAsis = st.ultimoEquipo && DB.get('equipos', st.ultimoEquipo) ? st.ultimoEquipo : (Logic.equipos()[0] || {}).id;
    $('[data-ctab=asistencia]', shell).setAttribute('href', eqAsis ? `#/equipo/${eqAsis}/asistencia` : '#/club');
    const tab = path.startsWith('#/calendario') ? 'calendario' : /^#\/equipo\/[^/]+\/asistencia/.test(path) ? 'asistencia' : path.startsWith('#/panel') ? 'panel' : 'mas';
    U.$$('[data-ctab]', shell).forEach((a) => a.classList.toggle('on', a.dataset.ctab === tab));
    $('[data-club-m]', shell).textContent = DB.club.nombre || '';
    $('[data-av-m]', shell).textContent = U.iniciales(DB.session.nombre);
    return $('.main', root);
  }

  function render(root, path) {
    const main = montar(root, path);
    const parts = path.replace(/^#\//, '').split('/');
    const [v, a, b] = parts;
    window.scrollTo(0, 0);
    if (v === 'equipo' && a) {
      st.ultimoEquipo = a;
      const eq = DB.get('equipos', a);
      if (!eq) { main.innerHTML = '<div class="empty">Ese equipo no existe.</div>'; return; }
      const fn = VIEWS['equipo_' + (b || 'deportistas')];
      return fn ? fn(main, eq) : (main.innerHTML = '<div class="empty">Sección no encontrada.</div>');
    }
    if (v === 'deportista' && a) return VIEWS.deportista(main, a);
    const fn = VIEWS[v || 'panel'] || VIEWS.panel;
    fn(main, a);
  }
  function rerender() { App.route(); }
  // Cada render usa un contenedor nuevo: así no se acumulan listeners
  function vista(host) { const v = document.createElement('div'); v.className = 'view'; host.replaceChildren(v); return v; }

  /* ---------------- Panel general ---------------- */
  function tarjetaSesion(e, conFecha = false) {
    const eq = Logic.equipo(e.equipoId);
    const ra = Logic.resumenAsistencia(e);
    const tipo = Logic.TIPOS[e.tipo] || Logic.TIPOS.otro;
    const anotan = e.anota && e.anota.length;
    const num = ra.pasada ? ra.vinieron : ra.van;
    const pie = ra.pasada
      ? (ra.faltan.length ? `<span class="red">Faltan ${esc(ra.faltan.slice(0, 3).join(', '))}${ra.faltan.length > 3 ? '…' : ''}</span>` : '<span class="green">Lista pasada</span>') + (ra.sin && !ra.pasada ? ` · ${ra.sin} sin contestar` : '')
      : `${ra.sin} sin contestar`;
    return `
      <div class="card sess" style="--c:${eq ? eq.color : '#888'}">
        <div class="row between"><div class="row gap-s"><span class="dot" style="background:${eq ? eq.color : '#888'}"></span><b>${esc(eq ? eq.nombre : '—')}</b>${conFecha ? `<span class="muted small">· ${U.fechaCorta(e.fecha)}</span>` : ''}</div><span class="mono muted">${esc(e.hora || '')}</span></div>
        <div class="title click" data-entreno="${e.id}" style="cursor:pointer">${esc(e.titulo)}</div>
        <div class="wk"><b class="mono xs" style="color:${tipo.color}">${tipo.corto}</b> ${esc(U.descBloques(e.bloques) || e.notas || '')}${anotan ? ' · anotan datos' : ''}${e.esTest ? ' · <span class="amber">test</span>' : ''}</div>
        ${e.tipo === 'agua' ? (() => { const bs = Logic.botesArmados(e); const lug = bs.reduce((a, b) => a + b.asientos.length, 0); const ocu = bs.reduce((a, b) => a + b.asientos.filter(Boolean).length, 0); return `<div class="row gap xs mt-s"><span class="muted grow ellipsis">${ICON.boat} ${bs.length ? esc(Logic.botesTxt(e)) : 'Sin botes'}</span><button class="link" data-botes="${e.id}">Armar botes ${lug ? `${ocu}/${lug}` : ''}</button></div>`; })() : ''}
        <div class="row gap mt-s"><span class="small muted" style="width:80px">Asistencia</span><div class="progress"><i style="width:${ra.total ? (num / ra.total) * 100 : 0}%"></i></div><span class="mono small">${num}/${ra.total}</span></div>
        <div class="meta">
          <span>${pie} <button class="link" data-lista="${e.id}">Pasar lista</button></span>
          ${anotan ? `<button class="link muted" data-entreno="${e.id}">Anotaciones ${ra.anot}/${ra.total}</button>` : ''}
        </div>
      </div>`;
  }

  function pendientes() {
    const out = [];
    const hoy = U.hoy();
    Logic.entrenosRango(U.addDias(hoy, -7), hoy).sort((a, b) => b.fecha.localeCompare(a.fecha)).forEach((e) => {
      if (e.fecha === hoy && Logic.puedeContestar(e)) return;
      const ra = Logic.resumenAsistencia(e);
      if (!ra.pasada && ra.total) out.push({ c: 'amber', t: 'Lista sin pasar', s: `${Logic.equipo(e.equipoId)?.nombre || ''} · ${U.DIAS_3[U.diaSemana(e.fecha)].toLowerCase()} ${U.parse(e.fecha).getDate()}`, act: `data-lista="${e.id}"` });
    });
    const sinEq = DB.where('deportistas', (d) => !d.equipoId).length;
    if (sinEq) out.push({ c: 'cyan', t: `${sinEq} deportista${sinEq > 1 ? 's' : ''} sin equipo`, s: 'Asignales un equipo', act: 'data-integrantes' });
    const sol = DB.all('solicitudes').length;
    if (sol) out.push({ c: 'green', t: `${sol} solicitud${sol > 1 ? 'es' : ''} de alta`, s: 'Por revisar', act: 'data-go="#/solicitudes"' });
    const inc = DB.where('incidencias', (i) => !i.resuelta).length;
    if (inc) out.push({ c: 'red', t: `${inc} incidencia${inc > 1 ? 's' : ''} en el hangar`, s: 'Sin resolver', act: 'data-go="#/hangar/incidencias"' });
    return out;
  }

  VIEWS.panel = (host) => {
    const main = vista(host);
    const hoy = U.hoy();
    const semana = U.semanaDe(st.semana);
    const enSemana = semana.includes(hoy);
    const dia = enSemana ? hoy : semana[0];
    const entHoy = Logic.entrenosDia(dia);
    const entSem = Logic.entrenosRango(semana[0], semana[6]);
    const eqs = Logic.equipos();
    const pend = pendientes();
    const prox = Logic.eventosOrden().find((e) => (e.fechaFin || e.fecha) >= hoy);
    // carga: media del "coste" (1-10) de la semana por equipo
    const carga = eqs.map((eq) => {
      const ids = new Set(Logic.deportistasDe(eq.id).map((d) => d.id));
      const cs = DB.where('resultados', (r) => ids.has(r.deportistaId) && r.fecha >= semana[0] && r.fecha <= semana[6] && r.coste).map((r) => r.coste);
      return { eq, v: U.promedio(cs), n: cs.length };
    });

    main.innerHTML = `
      <div class="page-head">
        <div><div class="eyebrow">${esc(DB.club.nombre)}</div><h1>Panel general</h1></div>
      </div>
      <div class="row gap wrap mb">
        <div class="week-nav">
          <button data-sem="-1" title="Semana anterior">${ICON.left}</button>
          <span class="lbl2">Semana ${U.numSemana(semana[0])} <span class="muted small" style="font-weight:500">${U.rangoSemana(semana[0])}</span></span>
          <button data-sem="1" title="Semana siguiente">${ICON.right}</button>
        </div>
        <button class="btn" data-sem="0">Hoy</button>
        <button class="btn" data-copiar>Copiar semana a la siguiente</button>
        <button class="btn primary upper" data-programar>${ICON.plus} Programar entreno</button>
      </div>
      <div class="dash">
        <div>
          <div class="row between mb-s"><div><span class="eyebrow cyan">${enSemana ? 'Hoy' : U.DIAS[U.diaSemana(dia)]}</span> <span class="muted">${U.fechaLarga(dia)}</span></div><a href="#/equipo/${eqs[0] ? eqs[0].id : ''}/asistencia" class="small">Asistencia de la semana ›</a></div>
          <div class="col gap">${entHoy.map((e) => tarjetaSesion(e)).join('') || `<div class="empty">No hay entrenos programados ${enSemana ? 'hoy' : 'ese día'}. <button class="link" data-programar>Programar uno</button></div>`}</div>
          <div class="row between mt-l mb-s"><div><span class="eyebrow">Semana ${U.numSemana(semana[0])}</span> <span class="muted small">${eqs.length} equipos · ${entSem.length} entrenos</span></div><a href="#/calendario" class="small">Ver mes completo ›</a></div>
          <div class="week-grid">
            ${semana.map((d) => `
              <div class="d">
                <div class="dh ${d === hoy ? 'today' : ''}"><span>${U.DIAS_3[U.diaSemana(d)]}</span><b>${U.parse(d).getDate()}</b></div>
                ${Logic.entrenosDia(d).map((e) => `<div class="ev" style="--c:${Logic.colorEquipo(e.equipoId)}" data-entreno="${e.id}"><span class="mono muted">${esc(e.hora || '')}</span><b class="ellipsis">${esc(e.titulo)}</b><span class="muted xs ellipsis" style="display:block">${esc(Logic.equipo(e.equipoId)?.nombre || '')}</span></div>`).join('')}
                ${Logic.eventosOrden().filter((ev) => d >= ev.fecha && d <= (ev.fechaFin || ev.fecha)).map((ev) => `<div class="ev" style="--c:${ev.tipo === 'competicion' ? 'var(--red)' : 'var(--purple)'}" data-go="#/eventos">${ICON.flag}<b class="ellipsis">${esc(ev.nombre)}</b></div>`).join('')}
                <div style="padding:4px 6px"><button class="link muted xs" data-programar="${d}">+ programar</button></div>
              </div>`).join('')}
          </div>
        </div>
        <div class="col gap">
          ${tarjetaAlerta()}
          <div class="card">
            <div class="card-head"><span class="eyebrow">Pendiente</span>${pend.length ? `<span class="badge red">${pend.length}</span>` : ''}</div>
            ${pend.length ? `<div class="list">${pend.map((p) => `<div class="list-item click" ${p.act} style="padding:10px 2px"><span class="dot round" style="background:var(--${p.c})"></span><div class="grow"><b class="small">${esc(p.t)}</b><div class="xs muted">${esc(p.s)}</div></div><span class="dim">${ICON.right}</span></div>`).join('')}</div>` : '<div class="small muted">Todo al día. 👌</div>'}
          </div>
          ${prox ? `<div class="card hl click" data-go="#/eventos">
            <div class="eyebrow">Próximo</div>
            <h3 class="mt-s">${esc(prox.nombre)}</h3>
            <div class="small muted">${prox.tipo === 'competicion' ? 'Competición' : 'Evento del club'} · ${prox.equipos && prox.equipos.length ? prox.equipos.map((id) => Logic.equipo(id)?.nombre).join(', ') : 'todo el club'}</div>
            <div class="mt" style="border-top:1px solid var(--line);padding-top:12px"><span class="mono green" style="font-size:20px;font-weight:700">${U.cuando(prox.fecha)}</span> <span class="muted small">${U.fechaCorta(prox.fecha)}</span></div>
          </div>` : ''}
          <div class="card">
            <div class="eyebrow">Carga de la semana</div>
            <div class="xs muted mb-s mt-s">Media de "cuánto te ha costado" (1–10) que anotan los deportistas.</div>
            ${carga.map((c) => `<div class="row gap mt-s"><span class="dot round" style="background:${c.eq.color}"></span><span class="small grow ellipsis">${esc(c.eq.nombre)}</span><div class="progress" style="max-width:90px"><i style="width:${(c.v || 0) * 10}%;background:${c.v >= 8 ? 'var(--red)' : c.v >= 6 ? 'var(--amber)' : 'var(--green)'}"></i></div><span class="mono small" style="width:28px;text-align:right">${c.v ? c.v.toFixed(1) : '—'}</span></div>`).join('')}
          </div>
        </div>
      </div>`;

    U.on(main, 'click', '[data-sem]', (e, b) => {
      const n = Number(b.dataset.sem);
      st.semana = n === 0 ? U.lunes(U.hoy()) : U.addDias(st.semana, 7 * n);
      VIEWS.panel(host);
    });
    U.on(main, 'click', '[data-copiar]', () => copiarSemana(semana, () => VIEWS.panel(host)));
    U.on(main, 'click', '[data-integrantes]', () => Coach.integrantesModal('', () => VIEWS.panel(host)));
    U.on(main, 'click', '[data-alerta]', (e, b) => alertaModal({ fecha: b.dataset.alerta }, () => VIEWS.panel(host)));
    U.on(main, 'click', '[data-ver-asis]', (e, b) => { st.asModo = 'dia'; st.asDia = U.addDias(U.hoy(), 1); location.hash = `#/equipo/${b.dataset.verAsis}/asistencia`; });
    bindComunes(main, () => VIEWS.panel(host));
  }

  // Eventos de clic que se repiten en varias vistas
  function bindComunes(main, refrescar) {
    U.on(main, 'click', '[data-botes]', (ev, b) => botesModal(b.dataset.botes, refrescar));
    if (main._bound) main._bound.abort();
    const ctrl = new AbortController();
    main._bound = ctrl;
    main.addEventListener('click', (e) => {
      const t = e.target.closest('[data-programar],[data-entreno],[data-lista],[data-go]');
      if (!t || !main.contains(t)) return;
      if (t.dataset.programar !== undefined) programarModal({ fecha: t.dataset.programar || undefined, onOk: refrescar });
      else if (t.dataset.entreno) entrenoModal(t.dataset.entreno, refrescar);
      else if (t.dataset.lista) pasarListaModal(t.dataset.lista, refrescar);
      else if (t.dataset.go) location.hash = t.dataset.go;
    }, { signal: ctrl.signal });
  }

  async function copiarSemana(semana, ok) {
    const ents = Logic.entrenosRango(semana[0], semana[6]);
    if (!ents.length) { U.toast('No hay entrenos esta semana para copiar.'); return; }
    const sig = U.semanaDe(U.addDias(semana[0], 7));
    const ya = Logic.entrenosRango(sig[0], sig[6]).length;
    if (!(await U.confirmar(`¿Copiar ${ents.length} entrenos a la semana del ${U.rangoSemana(sig[0])}?${ya ? ` Esa semana ya tiene ${ya}.` : ''}`, { ok: 'Copiar' }))) return;
    ents.forEach(({ id, actualizado, ...e }) => DB.put('entrenos', { ...e, fecha: U.addDias(e.fecha, 7) }));
    U.toast(`${ents.length} entrenos copiados`, 'ok');
    st.semana = sig[0];
    ok();
  }

  /* ---------------- Editor de bloques ---------------- */
  function bloqueFila(b = { reps: 1, tipo: 'dist', valor: 2000, descanso: 0 }) {
    const val = b.tipo === 'tiempo' ? (b.valor % 60 ? U.fmtTiempo(b.valor, 0) : b.valor / 60) : b.valor;
    const desc = b.descanso ? (b.descanso % 60 ? U.fmtTiempo(b.descanso, 0) : b.descanso / 60) : '';
    return `<div class="row gap-s bloque mb-s">
      <input class="input" name="reps" style="width:64px" inputmode="numeric" value="${b.reps}" title="Repeticiones">
      <span class="muted">×</span>
      <input class="input" name="valor" style="width:90px" inputmode="decimal" value="${val}" title="Distancia o duración">
      <select class="input" name="btipo" style="width:96px"><option value="dist" ${b.tipo === 'dist' ? 'selected' : ''}>metros</option><option value="tiempo" ${b.tipo === 'tiempo' ? 'selected' : ''}>minutos</option></select>
      <span class="muted small">r</span>
      <input class="input" name="descanso" style="width:70px" inputmode="decimal" value="${desc}" placeholder="min" title="Descanso (minutos)">
      <button type="button" class="icon-btn sm" data-del-bloque>${ICON.x}</button>
    </div>`;
  }
  const minutosASeg = (v) => { if (!v) return 0; const s = String(v); return s.includes(':') ? U.parseTiempo(s) : Math.round(Number(s.replace(',', '.')) * 60); };
  function leerBloques(el) {
    return $$('.bloque', el).map((r) => {
      const tipo = $('[name=btipo]', r).value;
      const vRaw = $('[name=valor]', r).value;
      const valor = tipo === 'tiempo' ? minutosASeg(vRaw) : Number(vRaw);
      return { reps: Math.max(1, Number($('[name=reps]', r).value) || 1), tipo, valor, descanso: minutosASeg($('[name=descanso]', r).value) };
    }).filter((b) => b.valor > 0);
  }
  function bloquesHTML(bloques) {
    return `<div class="field"><label>Series</label>
      <div data-bloques>${(bloques && bloques.length ? bloques : []).map(bloqueFila).join('')}</div>
      <div class="row gap"><button type="button" class="btn sm" data-add-bloque>${ICON.plus} Añadir bloque</button><span class="small muted" data-desc></span></div>
      <div class="hint">Ej: 8 × 500 metros r 2 · 4 × 10 minutos r 3. Para gimnasio podés dejarlo vacío.</div></div>`;
  }
  function bindBloques(el) {
    const cont = $('[data-bloques]', el);
    const desc = () => { const b = leerBloques(el); $('[data-desc]', el).textContent = b.length ? `${U.descBloques(b)} · ~${U.fmtMetros(U.metrosEstimados(b))} m` : ''; };
    $('[data-add-bloque]', el).onclick = () => { cont.insertAdjacentHTML('beforeend', bloqueFila()); desc(); };
    U.on(el, 'click', '[data-del-bloque]', (e, b) => { b.closest('.bloque').remove(); desc(); });
    cont.addEventListener('input', desc);
    cont.addEventListener('change', desc);
    desc();
  }
  function anotaHTML(anota = ['m', 't', '/500', 'spm', 'ppm']) {
    return `<div class="field"><label>Qué anotan los deportistas</label><div class="row gap-l wrap">
      ${Object.entries(Logic.ANOTA).map(([k, t]) => `<label class="check"><input type="checkbox" name="anota" data-multi value="${k}" ${anota.includes(k) ? 'checked' : ''}> ${t}</label>`).join('')}
    </div></div>`;
  }

  /* ---------------- Programar entreno ---------------- */
  // opts: { fecha, equipoId, plantillaId, entreno (para editar), onOk }
  function programarModal(opts = {}) {
    const e = opts.entreno;
    const pls = DB.all('plantillas').sort((a, b) => a.nombre.localeCompare(b.nombre));
    const pl = opts.plantillaId ? DB.get('plantillas', opts.plantillaId) : null;
    const base = e || opts.base || (pl ? { ...pl, titulo: pl.nombre, plantillaId: pl.id } : { tipo: 'ergo', bloques: [{ reps: 1, tipo: 'dist', valor: 2000, descanso: 0 }], anota: ['m', 't', '/500', 'spm', 'ppm'] });
    const eqs = Logic.equipos();
    const eqSel = e ? [e.equipoId] : opts.equipoId ? [opts.equipoId] : [];
    const html = `<form>
      ${e ? '' : `<div class="field"><label>Equipos</label><div class="row gap-l wrap">${eqs.map((q) => `<label class="check"><input type="checkbox" name="equipos" data-multi value="${q.id}" ${eqSel.includes(q.id) || (!eqSel.length && eqs.length === 1) ? 'checked' : ''}><span class="dot round" style="background:${q.color}"></span>${esc(q.nombre)}</label>`).join('')}</div></div>`}
      <div class="form-grid">
        <div class="field"><label>Fecha</label><input type="date" name="fecha" required value="${esc((e && e.fecha) || opts.fecha || U.hoy())}"></div>
        <div class="row gap"><div class="field grow"><label>Empieza</label><input type="time" name="hora" value="${esc(base.hora || '16:00')}"></div><div class="field grow"><label>Termina</label><input type="time" name="horaFin" value="${esc(base.horaFin || '18:00')}"></div></div>
        <div class="field full"><label>Plantilla</label><select name="plantillaId"><option value="">— Sin plantilla (personalizado) —</option>${pls.map((p) => `<option value="${p.id}" ${base.plantillaId === p.id ? 'selected' : ''}>${esc(p.nombre)}</option>`).join('')}</select></div>
        <div class="field"><label>Título</label><input name="titulo" required value="${esc(base.titulo || '')}" placeholder="8 × 500 m r 2'"></div>
        <div class="field"><label>Tipo</label><select name="tipo">${Object.entries(Logic.TIPOS).map(([k, t]) => `<option value="${k}" ${base.tipo === k ? 'selected' : ''}>${t.nombre}</option>`).join('')}</select></div>
      </div>
      <div class="field ${base.tipo === 'agua' ? '' : 'hidden'}" data-botes-wrap><label>${ICON.boat} Tripulaciones y botes <span class="red">*</span></label><div class="xs muted mb-s">Tildá las tripulaciones que salen y elegí el bote de cada una, o creá una improvisada.</div><div data-botes></div></div>
      ${bloquesHTML(base.bloques)}
      <div class="field"><label>Indicaciones</label><textarea name="notas" placeholder="Calentamiento, ritmo, pulso objetivo…">${esc(base.notas || '')}</textarea></div>
      ${anotaHTML(base.anota || [])}
      <div class="row gap-l wrap mb">
        <label class="check"><input type="checkbox" name="esTest" ${base.esTest ? 'checked' : ''}> Es un test</label>
        <label class="check"><input type="checkbox" name="conComentario" ${base.conComentario ? 'checked' : ''}> Piden comentario</label>
      </div>
      ${e ? '' : `<div class="field"><label>Repetir cada semana hasta (opcional)</label><input type="date" name="repetir"></div>`}
      <div class="row gap end"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary">${e ? 'Guardar cambios' : 'Programar'}</button></div>
    </form>`;
    U.modal({
      titulo: e ? 'Editar entreno' : 'Programar entreno', sub: e ? Logic.equipo(e.equipoId)?.nombre : 'Nuevo entreno', ancho: 640, html,
      onMount: (el, close) => {
        bindBloques(el);
        // Agua: tabla de tripulaciones guardadas del equipo (cada una con su bote) + improvisadas
        const previos = ((e && e.botes) || base.botes || []).filter((x) => x.barcoId);
        const sueltos = ((e && e.barcos) || base.barcos || []).filter((id) => !previos.some((x) => x.barcoId === id)).map((id) => ({ barcoId: id, asientos: [] }));
        const selTrip = {};
        previos.filter((x) => x.tripulacionId).forEach((x) => { selTrip[x.tripulacionId] = x.barcoId; });
        let improvisadas = [...previos.filter((x) => !x.tripulacionId), ...sueltos].map((x) => ({ barcoId: x.barcoId, asientos: x.asientos || [], equipoId: e ? e.equipoId : null }));
        const equiposSel = () => (e ? [e.equipoId] : $$('[name=equipos]', el).filter((c) => c.checked).map((c) => c.value));
        const nombreCorto = (id) => Logic.nombreDep(id).split(' ')[0];
        const pintarBotes = () => {
          const caja = $('[data-botes]', el);
          const eqs = equiposSel();
          const fecha = $('[name=fecha]', el).value;
          const orden = (c) => Logic.CLASES.indexOf(c);
          const botesOk = DB.all('barcos').filter((x) => Logic.esShell(x) && !x.retirado && x.estado !== 'fuera').sort((x, y) => orden(x.clase) - orden(y.clase) || x.nombre.localeCompare(y.nombre));
          const ocupados = {};
          DB.where('entrenos', (x) => x.fecha === fecha && (!e || x.id !== e.id) && x.barcos && x.barcos.length).forEach((x) => x.barcos.forEach((id) => { (ocupados[id] = ocupados[id] || []).push(`${Logic.equipo(x.equipoId)?.nombre || ''} ${x.hora || ''}`.trim()); }));
          const opcBote = (clase, sel) => `<option value="">Elegí bote…</option>${botesOk.filter((x) => !clase || x.clase === clase).map((x) => `<option value="${x.id}" ${sel === x.id ? 'selected' : ''}>${esc(x.nombre)}${clase ? '' : ` (${esc(x.clase)})`}${ocupados[x.id] ? ` · ocupado ${esc(ocupados[x.id].join(', '))}` : ''}</option>`).join('')}`;
          const trips = DB.where('tripulaciones', (t) => !t.archivada && eqs.includes(t.equipoId))
            .sort((x, y) => (y.titular ? 1 : 0) - (x.titular ? 1 : 0) || orden(x.clase) - orden(y.clase) || (x.nombre || '').localeCompare(y.nombre || ''));
          const varios = eqs.length > 1;
          const filasTrip = trips.map((t) => {
            const on = t.id in selTrip;
            const remeros = (t.asientos || []).filter(Boolean).map(nombreCorto).join(', ') || '<span class="dim">sin remeros</span>';
            return `<tr><td><input type="checkbox" data-trip-sel="${t.id}" ${on ? 'checked' : ''}></td>
              <td><b>${esc(t.nombre)}</b> <span class="xs muted">${esc(t.clase)}${varios ? ' · ' + esc(Logic.equipo(t.equipoId)?.nombre || '') : ''}${t.titular ? ' · titular' : ''}</span><div class="xs muted mt-s">${remeros}</div></td>
              <td><select class="input" data-trip-bote="${t.id}" ${on ? '' : 'disabled'} style="min-width:130px">${opcBote(t.clase, on ? selTrip[t.id] : '')}</select></td></tr>`;
          }).join('');
          const filasImp = improvisadas.map((im, i) => `<tr><td><button type="button" class="icon-btn sm" data-imp-quitar="${i}" title="Quitar">${ICON.x}</button></td>
              <td><b>Improvisada</b><div class="xs muted mt-s">${im.asientos.filter(Boolean).length ? im.asientos.filter(Boolean).map(nombreCorto).join(', ') : 'La gente se elige después'}</div>${varios ? `<div class="mt-s"><select class="input" data-imp-eq="${i}" style="min-width:110px">${eqs.map((q) => `<option value="${q}" ${(im.equipoId || eqs[0]) === q ? 'selected' : ''}>${esc(Logic.equipo(q)?.nombre || '')}</option>`).join('')}</select></div>` : ''}</td>
              <td><select class="input" data-imp-bote="${i}" style="min-width:130px">${opcBote(null, im.barcoId)}</select></td></tr>`).join('');
          caja.innerHTML = `${filasTrip || filasImp ? `<div class="table-wrap"><table class="t trip-t"><thead><tr><th style="width:36px"></th><th>Tripulación</th><th style="width:42%">Bote</th></tr></thead><tbody>${filasTrip}${filasImp}</tbody></table></div>` : ''}
            ${!trips.length ? `<div class="small muted mt-s">${eqs.length ? 'Este equipo no tiene tripulaciones guardadas. Creá una improvisada o guardalas en Tripulaciones.' : 'Elegí el equipo para ver sus tripulaciones.'}</div>` : ''}
            <button type="button" class="btn sm mt-s" data-imp-nueva>${ICON.plus} Tripulación improvisada</button>`;
        };
        const verBotes = () => { $('[data-botes-wrap]', el).classList.toggle('hidden', $('[name=tipo]', el).value !== 'agua'); };
        pintarBotes();
        el.addEventListener('change', (ev) => {
          const t = ev.target, d = t.dataset;
          if (d.tripSel) {
            if (t.checked) { const tr = DB.get('tripulaciones', d.tripSel); const bt = tr && DB.get('barcos', tr.barcoId); selTrip[d.tripSel] = bt && bt.clase === tr.clase && !bt.retirado && bt.estado !== 'fuera' ? bt.id : ''; }
            else delete selTrip[d.tripSel];
            pintarBotes();
          } else if (d.tripBote) selTrip[d.tripBote] = t.value;
          else if (d.impBote) improvisadas[Number(d.impBote)].barcoId = t.value;
          else if (d.impEq) improvisadas[Number(d.impEq)].equipoId = t.value;
          else if (t.name === 'equipos') pintarBotes();
        });
        U.on(el, 'click', '[data-imp-nueva]', () => { improvisadas.push({ barcoId: '', asientos: [], equipoId: equiposSel()[0] || null }); pintarBotes(); });
        U.on(el, 'click', '[data-imp-quitar]', (ev, x) => { improvisadas.splice(Number(x.dataset.impQuitar), 1); pintarBotes(); });
        $('[name=tipo]', el).addEventListener('change', verBotes);
        $('[name=fecha]', el).addEventListener('change', pintarBotes);
        $('[name=plantillaId]', el).addEventListener('change', () => setTimeout(verBotes));
        $('[name=plantillaId]', el).onchange = (ev) => {
          const p = DB.get('plantillas', ev.target.value);
          if (!p) return;
          $('[name=titulo]', el).value = p.nombre;
          $('[name=tipo]', el).value = p.tipo;
          $('[name=notas]', el).value = p.notas || '';
          $('[name=esTest]', el).checked = !!p.esTest;
          $('[name=conComentario]', el).checked = !!p.conComentario;
          $$('[name=anota]', el).forEach((c) => { c.checked = (p.anota || []).includes(c.value); });
          $('[data-bloques]', el).innerHTML = (p.bloques || []).map(bloqueFila).join('');
          $('[data-bloques]', el).dispatchEvent(new Event('input'));
        };
        $('form', el).onsubmit = (ev) => {
          ev.preventDefault();
          const f = U.formData(ev.target);
          const bloques = leerBloques(el);
          // Botes del entreno a partir de las tripulaciones elegidas y las improvisadas
          let botes = [];
          if (f.tipo === 'agua') {
            const eqs = e ? [e.equipoId] : (f.equipos || []);
            const err = (msg) => { U.toast(msg, 'error'); $('[data-botes-wrap]', el).scrollIntoView({ block: 'center' }); };
            const deTrip = Object.entries(selTrip).map(([tid, bid]) => { const t = DB.get('tripulaciones', tid); const ya = previos.find((x) => x.tripulacionId === tid); return t && eqs.includes(t.equipoId) ? { barcoId: bid, asientos: [...((ya ? ya.asientos : t.asientos) || [])], tripulacionId: tid, equipoId: t.equipoId, nombre: t.nombre } : null; }).filter(Boolean);
            const imps = improvisadas.map((im) => ({ barcoId: im.barcoId, asientos: [...(im.asientos || [])], equipoId: e ? e.equipoId : (eqs.includes(im.equipoId) ? im.equipoId : eqs[0]), nombre: 'improvisada' }));
            botes = [...deTrip, ...imps];
            if (!botes.length) return err('Elegí una tripulación o creá una improvisada.');
            const sinBote = botes.find((x) => !x.barcoId);
            if (sinBote) return err(`Falta elegir el bote de la tripulación ${sinBote.nombre}.`);
            const ids = botes.map((x) => x.barcoId);
            const repe = ids.find((id, i) => ids.indexOf(id) !== i);
            if (repe) return err(`El bote ${DB.get('barcos', repe)?.nombre || ''} está elegido dos veces.`);
            const gente = botes.flatMap((x) => x.asientos).filter(Boolean);
            const dos = gente.find((id, i) => gente.indexOf(id) !== i);
            if (dos) return err(`${Logic.nombreDep(dos)} está en dos tripulaciones.`);
            botes = botes.map((x) => { const n = Logic.PLAZAS[(DB.get('barcos', x.barcoId) || {}).clase] || x.asientos.length || 1; return { ...x, asientos: Array.from({ length: n }, (_, i) => x.asientos[i] || null) }; });
          }
          const botesDe = (eqId) => botes.filter((x) => x.equipoId === eqId).map(({ equipoId, nombre, ...r }) => r);
          const datos = { fecha: f.fecha, hora: f.hora, horaFin: f.horaFin, plantillaId: f.plantillaId || null, titulo: f.titulo.trim() || U.descBloques(bloques), tipo: f.tipo, bloques, notas: f.notas, anota: f.anota || [], esTest: f.esTest, conComentario: f.conComentario };
          const conBotes = (eqId) => { const bs = botesDe(eqId); return { ...datos, botes: bs, barcos: bs.map((x) => x.barcoId) }; };
          if (e) {
            DB.put('entrenos', { ...e, ...conBotes(e.equipoId) });
            U.toast('Entreno actualizado', 'ok');
          } else {
            if (!f.equipos || !f.equipos.length) { U.toast('Elegí al menos un equipo.', 'error'); return; }
            const fechas = [f.fecha];
            if (f.repetir && f.repetir > f.fecha) for (let d = U.addDias(f.fecha, 7); d <= f.repetir; d = U.addDias(d, 7)) fechas.push(d);
            let n = 0, ultimo = null;
            fechas.forEach((fe) => f.equipos.forEach((eqId) => { ultimo = DB.put('entrenos', { ...conBotes(eqId), fecha: fe, equipoId: eqId }); n++; }));
            U.toast(n === 1 ? 'Entreno programado' : `${n} entrenos programados`, 'ok');
            // Uno solo de agua: seguir directo a elegir quién va en cada bote
            if (n === 1 && f.tipo === 'agua' && ultimo.botes.some((x) => x.asientos.some((a) => !a))) { close(); botesModal(ultimo.id, opts.onOk || rerender); return; }
          }
          close();
          if (opts.onOk) opts.onOk(); else rerender();
        };
      },
    });
  }

  /* ---------------- Armar botes de un entreno de agua ---------------- */
  function botesModal(id, refrescar = () => {}) {
    const e = DB.get('entrenos', id);
    if (!e) return;
    const deps = Logic.deportistasDe(e.equipoId);
    const otros = DB.where('deportistas', (d) => d.equipoId && d.equipoId !== e.equipoId).sort((a, b) => a.nombre.localeCompare(b.nombre));
    // Estado de trabajo: [{ barcoId, asientos }]
    let botes = Logic.botesArmados(e).map((x) => ({ barcoId: x.barco.id, asientos: x.asientos, tripulacionId: ((e.botes || []).find((y) => y.barcoId === x.barco.id) || {}).tripulacionId }));
    const respuesta = (d) => { const a = Logic.asist(e.id, d.id); return a && a.respuesta; };
    const etiqueta = (d) => `${esc(d.nombre)}${respuesta(d) === 'voy' ? ' ✓' : respuesta(d) === 'no' ? ' (no va)' : ''}`;
    const ordenDeps = [...deps].sort((a, b) => ({ voy: 0, null: 1, undefined: 1, no: 2 }[respuesta(a)] - { voy: 0, null: 1, undefined: 1, no: 2 }[respuesta(b)]) || a.nombre.localeCompare(b.nombre));
    U.modal({
      titulo: 'Armar botes', sub: `${Logic.equipo(e.equipoId)?.nombre || ''} · ${U.fechaCorta(e.fecha)} ${e.hora || ''}`, ancho: 620,
      html: `<div data-cuerpo></div>
        <div class="row gap end mt"><button type="button" class="btn ghost" data-close>Cancelar</button><button type="button" class="btn primary" data-guardar>Guardar</button></div>`,
      onMount: (el, close) => {
        let modo = 'persona';
        const dondeVa = (depId) => { for (let k = 0; k < botes.length; k++) { const i = botes[k].asientos.indexOf(depId); if (i >= 0) return { k, i }; } return null; };
        const pintar = () => {
          const usados = new Set(botes.flatMap((b) => b.asientos).filter(Boolean));
          const libres = DB.all('barcos').filter((b) => Logic.esShell(b) && !b.retirado && b.estado !== 'fuera' && !botes.some((x) => x.barcoId === b.id))
            .sort((a, b) => Logic.CLASES.indexOf(a.clase) - Logic.CLASES.indexOf(b.clase) || a.nombre.localeCompare(b.nombre));
          const sinBote = deps.filter((d) => respuesta(d) === 'voy' && !usados.has(d.id));
          const sinContestar = deps.filter((d) => !respuesta(d) && !usados.has(d.id));
          const opcion = (d, sel) => `<option value="${d.id}" ${sel === d.id ? 'selected' : ''} ${usados.has(d.id) && sel !== d.id ? 'disabled' : ''}>${etiqueta(d)}</option>`;
          const tabs = `<div class="seg mb" style="display:flex">${[['persona', 'Por persona'], ['asiento', 'Por asiento']].map(([m, t]) => `<button type="button" style="flex:1" class="${modo === m ? 'on' : ''}" data-modo="${m}">${t}</button>`).join('')}</div>`;
          const agregar = libres.length ? `<div class="row gap mt-s"><select class="input" data-nuevo-bote><option value="">+ Agregar bote…</option>${libres.map((b) => `<option value="${b.id}">${esc(b.nombre)} · ${esc(b.clase)}</option>`).join('')}</select></div>` : '';
          if (modo === 'persona') {
            // A cada deportista se le elige el bote; se sienta en el primer lugar libre
            const resumen = botes.map((bt) => { const b = DB.get('barcos', bt.barcoId) || {}; return `<span class="tag">${esc(b.nombre || '—')} ${bt.asientos.filter(Boolean).length}/${bt.asientos.length}</span>`; }).join(' ');
            $('[data-cuerpo]', el).innerHTML = `${tabs}
              <div class="small muted mb">Elegí en qué bote va cada persona. Primero aparecen los que dijeron que van.</div>
              ${botes.length ? `<div class="row gap wrap mb">${resumen}</div>` : '<div class="small amber mb">Agregá un bote abajo para empezar.</div>'}
              ${ordenDeps.map((d) => {
                const r = respuesta(d); const pos = dondeVa(d.id);
                const tag = r === 'voy' ? '<span class="tag green">Va</span>' : r === 'no' ? '<span class="tag red">No va</span>' : '<span class="tag">Sin contestar</span>';
                return `<div class="row gap" style="padding:8px 0;border-bottom:1px solid var(--line)">
                  <div class="grow" style="min-width:0"><b class="small ellipsis" style="display:block">${esc(d.nombre)}</b><div class="xs mt-s">${tag}${pos ? ` <span class="muted">· ${Logic.nombreAsiento((DB.get('barcos', botes[pos.k].barcoId) || {}).clase, pos.i)}</span>` : ''}</div></div>
                  <select class="input" data-persona="${d.id}" style="width:auto;max-width:55%"><option value="">— Sin bote —</option>${botes.map((bt, k) => {
                    const b = DB.get('barcos', bt.barcoId) || { nombre: '—', clase: '' };
                    const libresB = bt.asientos.filter((x) => !x).length;
                    const aca = pos && pos.k === k;
                    return `<option value="${k}" ${aca ? 'selected' : ''} ${!aca && !libresB ? 'disabled' : ''}>${esc(b.nombre)} (${esc(b.clase)})${aca ? '' : libresB ? ` · ${libresB} libre${libresB > 1 ? 's' : ''}` : ' · lleno'}</option>`;
                  }).join('')}</select></div>`;
              }).join('') || '<div class="small muted">Este equipo no tiene deportistas.</div>'}
              ${agregar}`;
            return;
          }
          $('[data-cuerpo]', el).innerHTML = `${tabs}
            <div class="small muted mb">Elegí quién va en cada asiento. ✓ = dijo que va. Los que ya están en un bote aparecen deshabilitados.</div>
            ${botes.map((bt, k) => {
              const barco = DB.get('barcos', bt.barcoId) || { nombre: '—', clase: '1x' };
              const trips = DB.where('tripulaciones', (t) => t.equipoId === e.equipoId && !t.archivada && t.clase === barco.clase);
              return `<div class="card tight mb-s">
                <div class="row gap mb-s"><span class="cyan">${ICON.boat}</span><b class="grow">${esc(barco.nombre)} <span class="xs muted">${esc(barco.clase)}</span></b>
                  ${trips.length ? `<select class="input" data-trip="${k}" style="width:auto;max-width:45%"><option value="">Cargar tripulación…</option>${trips.map((t) => `<option value="${t.id}">${esc(t.nombre)}</option>`).join('')}</select>` : ''}
                  <button type="button" class="icon-btn sm" data-quitar="${k}" title="Quitar bote">${ICON.x}</button></div>
                ${bt.asientos.map((sel, i) => `<div class="row gap mb-s"><span class="small ${Logic.nombreAsiento(barco.clase, i) === 'Timonel' ? 'green' : 'muted'}" style="width:92px;flex:none">${Logic.nombreAsiento(barco.clase, i)}</span>
                  <select class="input" data-asiento="${k}:${i}"><option value="">— vacío —</option><optgroup label="${esc(Logic.equipo(e.equipoId)?.nombre || 'Equipo')}">${ordenDeps.map((d) => opcion(d, sel)).join('')}</optgroup>${otros.length ? `<optgroup label="Otros equipos">${otros.map((d) => opcion(d, sel)).join('')}</optgroup>` : ''}</select></div>`).join('')}
              </div>`;
            }).join('') || '<div class="empty small">Todavía no hay botes en este entreno.</div>'}
            ${agregar}
            ${sinBote.length ? `<div class="small amber mt">${ICON.alert} Dijeron que van y no tienen bote: ${sinBote.map((d) => esc(d.nombre.split(' ')[0])).join(', ')}</div>` : ''}
            ${sinContestar.length ? `<div class="xs muted mt-s">Sin contestar y sin bote: ${sinContestar.map((d) => esc(d.nombre.split(' ')[0])).join(', ')}</div>` : ''}`;
        };
        pintar();
        el.addEventListener('change', (ev) => {
          const t = ev.target;
          if (t.dataset.persona) {
            const depId = t.dataset.persona; const pos = dondeVa(depId);
            if (pos) botes[pos.k].asientos[pos.i] = null;
            if (t.value !== '') { const bt = botes[Number(t.value)]; const libre = bt.asientos.indexOf(null); if (libre >= 0) bt.asientos[libre] = depId; }
            pintar();
          } else if (t.dataset.asiento) { const [k, i] = t.dataset.asiento.split(':').map(Number); botes[k].asientos[i] = t.value || null; pintar(); }
          else if (t.dataset.nuevoBote !== undefined && t.value) { const b = DB.get('barcos', t.value); botes.push({ barcoId: b.id, asientos: Array(Logic.PLAZAS[b.clase] || 1).fill(null) }); pintar(); }
          else if (t.dataset.trip && t.value) {
            const k = Number(t.dataset.trip); const trip = DB.get('tripulaciones', t.value);
            const otrosBotes = new Set(botes.filter((_, j) => j !== k).flatMap((b) => b.asientos).filter(Boolean));
            botes[k].asientos = botes[k].asientos.map((_, i) => { const d = (trip.asientos || [])[i]; return d && !otrosBotes.has(d) ? d : null; });
            pintar();
          }
        });
        U.on(el, 'click', '[data-quitar]', (ev, b) => { botes.splice(Number(b.dataset.quitar), 1); pintar(); });
        U.on(el, 'click', '[data-modo]', (ev, b) => { modo = b.dataset.modo; pintar(); });
        $('[data-guardar]', el).onclick = () => {
          if (!botes.length) { U.toast('Un entreno de agua necesita al menos un bote.', 'error'); return; }
          DB.put('entrenos', { ...DB.get('entrenos', id), barcos: botes.map((b) => b.barcoId), botes });
          close(); U.toast('Botes guardados', 'ok'); refrescar();
        };
      },
    });
  }

  /* ---------------- Detalle de entreno ---------------- */
  function entrenoModal(id, refrescar) {
    const e = DB.get('entrenos', id);
    if (!e) return;
    const eq = Logic.equipo(e.equipoId);
    const deps = Logic.deportistasDe(e.equipoId);
    const filas = deps.map((d) => ({ d, r: Logic.resultadoDe(e.id, d.id), a: Logic.asist(e.id, d.id) }));
    const nSeries = Math.min(10, Math.max(0, ...filas.map((f) => (f.r ? f.r.series.length : 0))));
    const conR = filas.filter((f) => f.r && f.r.parcial).sort((a, b) => a.r.parcial - b.r.parcial);
    const sinR = filas.filter((f) => !(f.r && f.r.parcial));
    const ra = Logic.resumenAsistencia(e);
    const html = `
      <div class="row gap wrap mb">
        <span class="tag" style="color:${eq?.color};border-color:${eq?.color}">${esc(eq?.nombre || '')}</span>
        <span class="tag">${esc(U.fechaLarga(e.fecha))}</span>
        <span class="tag">${esc(e.hora || '')}${e.horaFin ? '–' + esc(e.horaFin) : ''}</span>
        <span class="tag green">${(Logic.TIPOS[e.tipo] || Logic.TIPOS.otro).corto}</span>
        ${e.esTest ? '<span class="tag amber">Test</span>' : ''}
        ${Logic.botesDe(e).length ? `<span class="tag cyan">${ICON.boat} ${esc(Logic.botesTxt(e))}</span>` : ''}
      </div>
      <div class="muted small mb">${esc(U.descBloques(e.bloques))}${e.notas ? ' · ' + esc(e.notas) : ''}</div>
      ${e.tipo === 'agua' && Logic.botesDe(e).length ? `<div class="grid2 mb" style="gap:8px">${Logic.botesArmados(e).map(({ barco, asientos }) => `<div class="card tight"><b class="small">${ICON.boat} ${esc(barco.nombre)} <span class="xs muted">${esc(barco.clase)}</span></b><div class="xs mt-s">${asientos.map((d, i) => `<div><span class="muted">${Logic.nombreAsiento(barco.clase, i)}:</span> ${d ? esc(Logic.nombreDep(d)) : '<span class="dim">vacío</span>'}</div>`).join('')}</div></div>`).join('')}</div>` : ''}
      <div class="row gap wrap mb">
        <span class="small">Asistencia: <b class="mono">${ra.pasada ? ra.vinieron : ra.van}/${ra.total}</b></span>
        <span class="small">Anotaciones: <b class="mono">${ra.anot}/${ra.total}</b></span>
        <span class="grow"></span>
        <button class="btn sm" data-a="lista">${ICON.check} Pasar lista</button>
        ${e.tipo === 'agua' ? `<button class="btn sm" data-a="botes">${ICON.boat} Armar botes</button>` : ''}
        <button class="btn sm" data-a="editar">${ICON.edit} Editar</button>
        <button class="btn sm" data-a="duplicar">Duplicar</button>
        <button class="btn sm danger" data-a="borrar">${ICON.trash}</button>
      </div>
      <div class="table-wrap"><table class="t series-t">
        <thead><tr><th>Deportista</th>${Array.from({ length: nSeries }, (_, i) => `<th class="r">${i + 1}</th>`).join('')}<th class="r">/500</th><th class="r">W</th><th class="r">Spm</th><th class="r">Ppm</th><th class="r" title="Energía 1-5 · Coste 1-10">E · C</th><th></th></tr></thead>
        <tbody>
          ${conR.concat(sinR).map(({ d, r, a }) => `<tr>
            <td><b>${esc(d.nombre)}</b>${r && r.comentario ? `<div class="xs muted">“${esc(r.comentario)}”</div>` : ''}${!r ? `<div class="xs ${a && a.presente === false ? 'red' : 'dim'}">${a && a.presente === false ? 'no vino' : 'sin anotar'}</div>` : ''}</td>
            ${Array.from({ length: nSeries }, (_, i) => `<td class="r num small">${r && r.series[i] ? U.fmtTiempo(r.series[i].parcial) : ''}</td>`).join('')}
            <td class="r num green">${r ? U.fmtTiempo(r.parcial) : ''}</td>
            <td class="r num">${r && r.vatios ? r.vatios : ''}</td>
            <td class="r num">${r && r.spm ? r.spm : ''}</td>
            <td class="r num">${r && r.ppm ? r.ppm : ''}</td>
            <td class="r num small">${r ? `${r.energia ?? '–'} · <span class="${r.coste >= 8 ? 'red' : ''}">${r.coste ?? '–'}</span>` : ''}</td>
            <td class="r"><button class="btn sm" data-anotar="${d.id}">${r ? 'Ver' : 'Anotar'}</button></td>
          </tr>`).join('')}
        </tbody></table></div>
      ${nSeries ? '<div class="xs dim mt-s">Columnas 1, 2, 3…: parcial /500 de cada serie. Ordenado del mejor al peor parcial medio.</div>' : ''}`;
    U.modal({
      titulo: e.titulo, sub: 'Entreno', ancho: 920, html,
      onMount: (el, close) => {
        const reabrir = () => { close(); entrenoModal(id, refrescar); if (refrescar) refrescar(); };
        U.on(el, 'click', '[data-a]', async (ev, b) => {
          const a = b.dataset.a;
          if (a === 'lista') { close(); pasarListaModal(id, refrescar); }
          if (a === 'botes') { close(); botesModal(id, refrescar); }
          if (a === 'editar') { close(); programarModal({ entreno: e, onOk: refrescar }); }
          if (a === 'duplicar') { close(); const { id: _i, actualizado, fecha, ...resto } = e; programarModal({ base: resto, fecha: U.addDias(fecha, 7), equipoId: e.equipoId, onOk: refrescar }); }
          if (a === 'borrar') {
            if (!(await U.confirmar('¿Borrar este entreno? Los resultados ya anotados se conservan como sesiones libres.', { ok: 'Borrar', peligro: true }))) return;
            DB.del('entrenos', id);
            DB.where('asistencia', (x) => x.entrenoId === id).forEach((x) => DB.del('asistencia', x.id));
            DB.where('resultados', (x) => x.entrenoId === id).forEach((x) => DB.put('resultados', { ...x, entrenoId: null }));
            close(); U.toast('Entreno borrado'); if (refrescar) refrescar();
          }
        });
        U.on(el, 'click', '[data-anotar]', (ev, b) => {
          const r = Logic.resultadoDe(id, b.dataset.anotar);
          Registro.editorModal({ deportistaId: b.dataset.anotar, entreno: e, resultado: r, onGuardado: reabrir });
        });
      },
    });
  }

  /* ---------------- Pasar lista ---------------- */
  function pasarListaModal(id, refrescar) {
    const e = DB.get('entrenos', id);
    if (!e) return;
    const deps = Logic.deportistasDe(e.equipoId);
    const fila = (d) => {
      const a = Logic.asist(e.id, d.id);
      const resp = a && a.respuesta === 'voy' ? '<span class="tag green">Dijo que va</span>' : a && a.respuesta === 'no' ? `<span class="tag red">No va${a.motivo ? ': ' + esc(a.motivo) : ''}</span>` : '<span class="tag">Sin contestar</span>';
      return `<div class="att-row" data-dep="${d.id}"><div class="grow"><b>${esc(d.nombre)}</b><div class="mt-s">${resp}</div></div>
        <div class="toggle2"><button data-p="1" class="${a && a.presente === true ? 'si' : ''}">Vino</button><button data-p="0" class="${a && a.presente === false ? 'no' : ''}">No vino</button></div></div>`;
    };
    U.modal({
      titulo: 'Pasar lista', sub: `${Logic.equipo(e.equipoId)?.nombre} · ${U.fechaCorta(e.fecha)} · ${e.titulo}`, ancho: 560,
      html: `<div class="row gap mb"><button class="btn sm" data-todos-conf>${ICON.check} Marcar los que confirmaron</button><button class="btn sm" data-todos>Todos vinieron</button></div>
        <div class="card flush" data-lista>${deps.map(fila).join('')}</div>
        <div class="row end mt"><button class="btn primary" data-close>Listo</button></div>`,
      onMount: (el) => {
        const marcar = (depId, v) => { Logic.setAsist(e.id, depId, { presente: v, porEntrenador: true }); const r = $(`[data-dep="${depId}"]`, el); r.outerHTML = fila(DB.get('deportistas', depId)); };
        U.on(el, 'click', '[data-p]', (ev, b) => {
          const depId = b.closest('[data-dep]').dataset.dep;
          const a = Logic.asist(e.id, depId);
          const v = b.dataset.p === '1';
          marcar(depId, a && a.presente === v ? null : v);
        });
        $('[data-todos-conf]', el).onclick = () => deps.forEach((d) => { const a = Logic.asist(e.id, d.id); if (a && a.respuesta === 'voy') marcar(d.id, true); });
        $('[data-todos]', el).onclick = () => deps.forEach((d) => marcar(d.id, true));
      },
      onClose: () => { if (refrescar) refrescar(); },
    });
  }

  /* ---------------- Calendario ---------------- */
  VIEWS.calendario = (host) => {
    const main = vista(host);
    const [y, m] = st.calMes.split('-').map(Number);
    const primero = `${y}-${U.pad(m)}-01`;
    const inicio = U.lunes(primero);
    const dias = Array.from({ length: 42 }, (_, i) => U.addDias(inicio, i));
    const ultimaFila = dias.slice(35).every((d) => !d.startsWith(st.calMes)) ? 35 : 42;
    const eqs = Logic.equipos();
    const filtro = st.calEquipo;
    const ents = Logic.entrenosRango(dias[0], dias[41], filtro);
    const evs = Logic.eventosDe(filtro || null);
    const delMes = ents.filter((e) => e.fecha.startsWith(st.calMes));
    const hoy = U.hoy();
    const sel = st.calSel;

    main.innerHTML = `
      <div class="page-head">
        <div><div class="eyebrow">Calendario del club · ${filtro ? esc(Logic.equipo(filtro)?.nombre) : 'todos los equipos'}</div><h1>${U.mesTitulo(y, m - 1)}</h1><div class="sub">${delMes.length} entrenos · ${filtro ? 1 : eqs.length} equipos</div></div>
        <div class="row gap"><button class="icon-btn" data-mes="-1">${ICON.left}</button><button class="btn sm" data-mes="0">Hoy</button><button class="icon-btn" data-mes="1">${ICON.right}</button><button class="btn primary upper" data-programar="${sel}">${ICON.plus} Programar</button></div>
      </div>
      <div class="cal-legend">
        <span><button class="pill ${!filtro ? 'on' : ''}" data-eqf="">Todos</button></span>
        ${eqs.map((e) => `<span><button class="pill ${filtro === e.id ? 'on' : ''}" data-eqf="${e.id}"><span class="dot" style="background:${e.color}"></span> ${esc(e.nombre)} · ${Logic.deportistasDe(e.id).length}</button></span>`).join('')}
        <span>${ICON.flag} Competición o evento</span>
      </div>
      <div class="cal-layout">
        <div class="cal">
          ${['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'].map((d) => `<div class="wh">${d}</div>`).join('')}
          ${dias.slice(0, ultimaFila).map((d) => {
            const out = !d.startsWith(st.calMes);
            const es = ents.filter((e) => e.fecha === d).sort((a, b) => (a.hora || '').localeCompare(b.hora || ''));
            const ev = evs.filter((x) => d >= x.fecha && d <= (x.fechaFin || x.fecha));
            return `<div class="c ${out ? 'out' : ''} ${d === sel ? 'sel' : ''} ${ev.some((x) => x.tipo === 'competicion') ? 'comp' : ''}" data-dia="${d}">
              <span class="n">${U.parse(d).getDate()}</span>${d === hoy ? '<span class="tag cyan today-b">hoy</span>' : ''}
              ${out ? '' : es.slice(0, 4).map((e) => `<div class="it"><i style="background:${Logic.colorEquipo(e.equipoId)}"></i><span class="ellipsis">${esc((Logic.equipo(e.equipoId)?.nombre || '').slice(0, 10))}</span><span class="h">${esc(e.hora || '')}</span></div>`).join('')}
              ${!out && es.length > 4 ? `<div class="it dim">+${es.length - 4} más</div>` : ''}
              ${out ? '' : ev.map((x) => `<div class="it" style="color:var(--green)">${ICON.flag}<span class="ellipsis">${esc(x.nombre)}</span></div>`).join('')}
            </div>`;
          }).join('')}
        </div>
        <div class="card" data-panel-dia></div>
      </div>`;

    const panelDia = () => {
      const p = $('[data-panel-dia]', main);
      const es = ents.filter((e) => e.fecha === st.calSel).sort((a, b) => (a.hora || '').localeCompare(b.hora || ''));
      const ev = evs.filter((x) => st.calSel >= x.fecha && st.calSel <= (x.fechaFin || x.fecha));
      p.innerHTML = `<div class="eyebrow cyan">${st.calSel === hoy ? 'Hoy' : U.cuando(st.calSel)}</div><h3 class="mt-s mb">${U.fechaLarga(st.calSel)}</h3>
        ${ev.map((x) => `<div class="card tight mb-s click" data-go="#/eventos" style="border-color:rgba(255,107,94,.5)"><div class="eyebrow red">${x.tipo === 'competicion' ? 'Competición' : 'Evento del club'}</div><b>${esc(x.nombre)}</b><div class="xs muted">${esc(x.lugar || '')}</div></div>`).join('')}
        ${es.map((e) => `<div class="card tight mb-s click accent-l" style="--c:${Logic.colorEquipo(e.equipoId)}" data-entreno="${e.id}"><div class="row between"><b class="small">${esc(Logic.equipo(e.equipoId)?.nombre || '')}</b><span class="mono xs muted">${esc(e.hora || '')}</span></div><div>${esc(e.titulo)}</div><div class="xs muted">${(Logic.TIPOS[e.tipo] || {}).nombre || ''}</div></div>`).join('')}
        ${!es.length && !ev.length ? '<div class="small muted mb">Nada programado.</div>' : ''}
        <button class="btn block mt-s" data-programar="${st.calSel}">${ICON.plus} Programar este día</button>`;
    };
    panelDia();

    U.on(main, 'click', '[data-mes]', (e, b) => {
      const n = Number(b.dataset.mes);
      if (n === 0) { st.calMes = hoy.slice(0, 7); st.calSel = hoy; } else { const d = new Date(y, m - 1 + n, 1); st.calMes = U.iso(d).slice(0, 7); }
      VIEWS.calendario(host);
    });
    U.on(main, 'click', '[data-eqf]', (e, b) => { st.calEquipo = b.dataset.eqf; VIEWS.calendario(host); });
    U.on(main, 'click', '[data-dia]', (e, c) => {
      if (c.classList.contains('out')) return;
      st.calSel = c.dataset.dia;
      $$('.cal .c', main).forEach((x) => x.classList.toggle('sel', x === c));
      panelDia();
    });
    bindComunes(main, () => VIEWS.calendario(host));
  };

  /* ---------------- Plantillas ---------------- */
  VIEWS.plantillas = (host) => {
    const main = vista(host);
    const usos = {};
    DB.all('entrenos').forEach((e) => { if (e.plantillaId) usos[e.plantillaId] = (usos[e.plantillaId] || 0) + 1; });
    let pls = DB.all('plantillas');
    const q = st.tplBusca.toLowerCase();
    if (q) pls = pls.filter((p) => (p.nombre + ' ' + U.descBloques(p.bloques) + ' ' + (p.notas || '')).toLowerCase().includes(q));
    if (st.tplTipo) pls = pls.filter((p) => p.tipo === st.tplTipo);
    if (st.tplFiltro === 'tests') pls = pls.filter((p) => p.esTest);
    if (st.tplFiltro === 'datos') pls = pls.filter((p) => p.anota && p.anota.length);
    if (st.tplFiltro === 'comentario') pls = pls.filter((p) => p.conComentario);
    const grupos = Object.keys(Logic.TIPOS).map((t) => ({ t, items: pls.filter((p) => p.tipo === t).sort((a, b) => (usos[b.id] || 0) - (usos[a.id] || 0)) })).filter((g) => g.items.length);

    main.innerHTML = `
      <div class="page-head">
        <div><div class="eyebrow">Crear plantillas</div><h1>Plantillas</h1><div class="sub">${DB.all('plantillas').length} plantillas · ${new Set(DB.all('plantillas').map((p) => p.tipo)).size} tipos</div></div>
        <button class="btn primary upper" data-nueva>${ICON.plus} Nueva plantilla</button>
      </div>
      <div class="row gap wrap mb">
        <div class="search grow" style="min-width:220px">${ICON.menu}<input class="input" data-busca placeholder="Buscar por nombre o por series…" value="${esc(st.tplBusca)}"></div>
        <select class="input" data-tipo style="width:auto"><option value="">Todos los tipos</option>${Object.entries(Logic.TIPOS).map(([k, t]) => `<option value="${k}" ${st.tplTipo === k ? 'selected' : ''}>${t.nombre}</option>`).join('')}</select>
      </div>
      <div class="row end mb"><div class="pills">${[['todas', 'Todas'], ['tests', 'Solo tests'], ['datos', 'Piden datos'], ['comentario', 'Con comentario']].map(([k, t]) => `<button class="pill ${st.tplFiltro === k ? 'on' : ''}" data-f="${k}">${t}</button>`).join('')}</div></div>
      ${grupos.map((g) => {
        const tipo = Logic.TIPOS[g.t];
        return `<div class="group-h"><span class="dot" style="background:${tipo.color}"></span><span class="eyebrow" style="color:var(--text)">${tipo.nombre}</span><span class="mono small muted">${g.items.length}</span></div>
        <div class="tpl-grid">${g.items.map((p) => `
          <div class="card tpl" style="--c:${tipo.color}">
            <div class="row between"><span class="eyebrow" style="color:${tipo.color}">${tipo.nombre}</span><span class="mono xs muted">${usos[p.id] || 0} usos</span></div>
            <h3>${esc(p.nombre)}</h3>
            <div class="small muted">${esc(p.notas || U.descBloques(p.bloques) || '—')}</div>
            ${p.anota && p.anota.length ? `<div class="anota">ANOTA ${p.anota.map((a) => `<b>${esc(a)}</b>`).join('')}</div>` : '<div class="anota">NO PIDE DATOS</div>'}
            <div class="row gap-s">${p.esTest ? '<span class="tag amber">Test</span>' : ''}${p.conComentario ? '<span class="tag green">Con comentario</span>' : ''}</div>
            <div class="row gap-s mt-s"><button class="btn primary upper grow" data-prog="${p.id}">Programar</button><button class="btn" data-edit="${p.id}">Editar</button><button class="icon-btn" data-menu-tpl="${p.id}" title="Más">${ICON.dots}</button></div>
          </div>`).join('')}</div>`;
      }).join('') || '<div class="empty">No hay plantillas con ese filtro.</div>'}`;

    const busca = $('[data-busca]', main);
    busca.oninput = () => { st.tplBusca = busca.value; const pos = busca.selectionStart; VIEWS.plantillas(host); const nb = $('[data-busca]', host); nb.focus(); nb.setSelectionRange(pos, pos); };
    $('[data-tipo]', main).onchange = (e) => { st.tplTipo = e.target.value; VIEWS.plantillas(host); };
    U.on(main, 'click', '[data-f]', (e, b) => { st.tplFiltro = b.dataset.f; VIEWS.plantillas(host); });
    U.on(main, 'click', '[data-nueva]', () => plantillaModal(null, () => VIEWS.plantillas(host)));
    U.on(main, 'click', '[data-edit]', (e, b) => plantillaModal(DB.get('plantillas', b.dataset.edit), () => VIEWS.plantillas(host)));
    U.on(main, 'click', '[data-prog]', (e, b) => programarModal({ plantillaId: b.dataset.prog, onOk: () => VIEWS.plantillas(host) }));
    U.on(main, 'click', '[data-menu-tpl]', async (e, b) => {
      const p = DB.get('plantillas', b.dataset.menuTpl);
      U.modal({
        titulo: p.nombre, sub: 'Plantilla', ancho: 380,
        html: `<div class="col gap"><button class="btn block" data-x="dup">Duplicar</button><button class="btn block danger" data-x="del">${ICON.trash} Borrar plantilla</button></div>`,
        onMount: (el, close) => {
          U.on(el, 'click', '[data-x]', async (ev, bb) => {
            close();
            if (bb.dataset.x === 'dup') { const { id, actualizado, ...r } = p; DB.put('plantillas', { ...r, nombre: p.nombre + ' (copia)' }); }
            if (bb.dataset.x === 'del' && (await U.confirmar(`¿Borrar la plantilla "${p.nombre}"? Los entrenos ya programados no se tocan.`, { ok: 'Borrar', peligro: true }))) DB.del('plantillas', p.id);
            VIEWS.plantillas(host);
          });
        },
      });
    });
  };

  function plantillaModal(p, ok) {
    const base = p || { tipo: 'ergo', bloques: [{ reps: 4, tipo: 'tiempo', valor: 600, descanso: 180 }], anota: ['m', 't', '/500', 'spm', 'ppm'] };
    U.modal({
      titulo: p ? 'Editar plantilla' : 'Nueva plantilla', sub: 'Plantillas', ancho: 620,
      html: `<form>
        <div class="form-grid">
          <div class="field"><label>Nombre</label><input name="nombre" required value="${esc(base.nombre || '')}" placeholder="4 × 10' r 3'"></div>
          <div class="field"><label>Tipo</label><select name="tipo">${Object.entries(Logic.TIPOS).map(([k, t]) => `<option value="${k}" ${base.tipo === k ? 'selected' : ''}>${t.nombre}</option>`).join('')}</select></div>
        </div>
        ${bloquesHTML(base.bloques)}
        <div class="field"><label>Indicaciones</label><textarea name="notas" placeholder="Cal. 10' + 4 × 10' + Enf. 8'">${esc(base.notas || '')}</textarea></div>
        ${anotaHTML(base.anota || [])}
        <div class="row gap-l wrap mb"><label class="check"><input type="checkbox" name="esTest" ${base.esTest ? 'checked' : ''}> Es un test</label><label class="check"><input type="checkbox" name="conComentario" ${base.conComentario ? 'checked' : ''}> Piden comentario</label></div>
        <div class="row gap end"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary">Guardar</button></div>
      </form>`,
      onMount: (el, close) => {
        bindBloques(el);
        $('form', el).onsubmit = (ev) => {
          ev.preventDefault();
          const f = U.formData(ev.target);
          const bloques = leerBloques(el);
          DB.put('plantillas', { ...(p || {}), nombre: f.nombre.trim() || U.descBloques(bloques), tipo: f.tipo, bloques, notas: f.notas, anota: f.anota || [], esTest: f.esTest, conComentario: f.conComentario });
          close(); U.toast('Plantilla guardada', 'ok'); ok();
        };
      },
    });
  }

  /* ---------- Alerta de asistencia ---------- */
  function diaTexto(f) {
    const hoy = U.hoy();
    return f === hoy ? 'hoy' : f === U.addDias(hoy, 1) ? 'mañana' : `el ${U.DIAS[U.diaSemana(f)].toLowerCase()} ${U.parse(f).getDate()}`;
  }
  function alertaModal(opts = {}, refrescar = () => {}) {
    const hoy = U.hoy();
    const fecha0 = opts.fecha || U.addDias(hoy, 1);
    const cfg = Logic.alertaConfig();
    const eqs = Logic.equipos();
    U.modal({
      titulo: 'Alerta de asistencia', sub: 'Preguntar quién va', ancho: 480,
      html: `<form data-enviar>
          <div class="small muted mb">A los deportistas les aparece un aviso al abrir la app para que contesten <b>Voy</b> o <b>No voy</b>. Se les sigue preguntando hasta que contesten o empiece el entreno.</div>
          <div class="grid2"><div class="field"><label>Día del entreno</label><input class="input" type="date" name="fecha" value="${fecha0}" min="${hoy}" required></div>
          <div class="field"><label>Equipo</label><select class="input" name="equipoId"><option value="">Todos los equipos</option>${eqs.map((q) => `<option value="${q.id}" ${q.id === opts.equipoId ? 'selected' : ''}>${esc(q.nombre)}</option>`).join('')}</select></div></div>
          <div class="small mb" data-prev></div>
          <button class="btn primary block">${ICON.bell} Enviar alerta</button>
        </form>
        <div data-activas></div>
        <div class="card tight mt">
          <label class="row gap" style="cursor:pointer"><input type="checkbox" data-auto ${cfg.auto ? 'checked' : ''}><b class="grow">Automática todos los días</b></label>
          <div class="small muted mt-s">Desde esta hora se pregunta por el entreno del día siguiente, a todos los equipos.</div>
          <div class="row gap mt-s"><span class="small">Hora</span><input class="input" type="time" data-hora value="${esc(cfg.hora || '19:00')}" style="width:auto"></div>
        </div>`,
      onMount: (el, close) => {
        const f = $('[data-enviar]', el);
        const prev = () => {
          const { fecha, equipoId } = U.formData(f);
          const ents = fecha ? Logic.entrenosDia(fecha, equipoId || null) : [];
          $('[data-prev]', el).innerHTML = ents.length
            ? `<span class="green">${ICON.check}</span> ${ents.length === 1 ? 'Hay 1 entreno' : `Hay ${ents.length} entrenos`} ${diaTexto(fecha)}: ${ents.map((e) => `${esc(Logic.equipo(e.equipoId)?.nombre || '')} ${esc(e.hora || '')}`).join(', ')}`
            : `<span class="amber">${ICON.alert} No hay entrenos programados ${fecha ? diaTexto(fecha) : ''}${equipoId ? ' para ese equipo' : ''}.</span>`;
        };
        const activas = () => {
          const al = Logic.alertasActivas();
          $('[data-activas]', el).innerHTML = al.length ? `<div class="eyebrow mt mb-s">Alertas enviadas</div>${al.map((a) => `<div class="row gap" style="padding:6px 0;border-bottom:1px solid var(--line)"><span class="cyan">${ICON.bell}</span><span class="grow small">${esc(U.fechaLarga(a.fecha))} · ${a.equipoId ? esc(Logic.equipo(a.equipoId)?.nombre || '') : 'Todos'}</span><button class="link red small" type="button" data-quitar="${a.id}">Quitar</button></div>`).join('')}` : '';
        };
        prev(); activas();
        f.addEventListener('input', prev);
        f.addEventListener('change', prev);
        U.on(el, 'click', '[data-quitar]', (e, b) => { DB.del('alertas', b.dataset.quitar); activas(); refrescar(); });
        f.onsubmit = (ev) => {
          ev.preventDefault();
          const { fecha, equipoId } = U.formData(f);
          if (!fecha || fecha < hoy) return U.toast('Elegí un día desde hoy en adelante', 'error');
          DB.where('alertas', (a) => a.tipo === 'asistencia' && a.fecha < hoy).forEach((a) => DB.del('alertas', a.id));
          DB.put('alertas', { id: `asis_${fecha}_${equipoId || 'todos'}`, tipo: 'asistencia', fecha, equipoId: equipoId || null, creado: new Date().toISOString(), por: DB.session.nombre || '' });
          close(); refrescar();
          U.toast(`Alerta enviada: les va a aparecer al abrir la app`, 'ok');
        };
        const guardarAuto = () => {
          const auto = $('[data-auto]', el).checked;
          const hora = $('[data-hora]', el).value || '19:00';
          DB.put('alertas', { ...Logic.alertaConfig(), auto, hora });
          U.toast(auto ? `Alerta automática: todos los días a las ${hora}` : 'Alerta automática desactivada', auto ? 'ok' : undefined);
          refrescar();
        };
        $('[data-auto]', el).onchange = guardarAuto;
        $('[data-hora]', el).onchange = () => { if ($('[data-auto]', el).checked) guardarAuto(); };
      },
    });
  }

  function tarjetaAlerta() {
    const man = U.addDias(U.hoy(), 1);
    const ents = Logic.entrenosDia(man);
    const cfg = Logic.alertaConfig();
    const enviada = Logic.alertasActivas().filter((a) => a.fecha === man);
    const estado = cfg.auto ? `<span class="tag cyan">Automática ${esc(cfg.hora)}</span>` : enviada.length ? '<span class="tag green">Enviada</span>' : '';
    return `<div class="card">
      <div class="card-head"><span class="eyebrow">Asistencia de mañana</span>${estado}</div>
      ${ents.length ? ents.map((e) => {
        const r = Logic.resumenAsistencia(e);
        return `<div class="list-item click" data-ver-asis="${e.equipoId}" style="padding:8px 2px"><span class="dot round" style="background:${Logic.colorEquipo(e.equipoId)}"></span><div class="grow"><b class="small">${esc(Logic.equipo(e.equipoId)?.nombre || '')}</b> <span class="mono xs muted">${esc(e.hora || '')}</span><div class="xs"><span class="green">${r.van} van</span> · <span class="red">${r.noVan} no</span> · <span class="muted">${r.sin} sin contestar</span></div></div><span class="dim">${ICON.right}</span></div>`;
      }).join('') : '<div class="small muted">Mañana no hay entrenos.</div>'}
      <button class="btn block mt" data-alerta="${man}">${ICON.bell} ${enviada.length || cfg.auto ? 'Ajustar alerta' : 'Preguntar quién va'}</button>
    </div>`;
  }

  return { render, VIEWS, st, vista, programarModal, entrenoModal, pasarListaModal, bindComunes, rerender, alertaModal, botesModal };
})();
