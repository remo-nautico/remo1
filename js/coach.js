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
    const sol = DB.all('solicitudes').length + DB.nuevosUsuarios().length;
    const nFotos = Fotos.todas().length;
    const eqs = Logic.equipos();
    const actualEq = (path.match(/^#\/equipo\/([^/]+)/) || [])[1];
    return `
      <div class="club">
        <div class="logo">${ICON.oar} REMO</div>
        <div class="n">${esc(DB.club.nombre || 'Mi club')}</div>
      </div>
      <button class="buscar-btn" data-buscar>${ICON.search}<span class="grow">Buscar…</span><kbd>Ctrl K</kbd></button>
      <nav class="nav">
        ${Logic.soyAdmin() ? navItem('#/admin', ICON.shield, 'Administración', path) : ''}
        ${navItem('#/panel', ICON.cal, 'Programar entrenos', path)}
        ${navItem('#/calendario', ICON.grid, 'Calendario', path)}
        ${navItem('#/plantillas', ICON.layers, 'Crear plantillas', path)}
        ${navItem('#/remeros', ICON.users, 'Remeros del club', path)}
        ${navItem('#/entrenamientos', ICON.ergo, 'Entrenamientos', path)}
        ${navItem('#/asistencia', ICON.check, 'Asistencia', path)}
        ${navItem('#/seguimiento', ICON.chart, 'Seguimiento', path)}
        ${navItem('#/comparar', ICON.users, 'Comparar deportistas', path)}
        ${navItem('#/agua', ICON.boat, 'Botes en el agua', path)}
        ${navItem('#/pesas', ICON.pesa, 'Pesas', path)}
        ${navItem('#/hangar', ICON.boat, 'Hangar', path)}
        ${navItem('#/eventos', ICON.flag, 'Eventos', path)}
        ${navItem('#/rankings', ICON.chart, 'Rankings', path)}
        ${navItem('#/tecnico', ICON.whistle, 'Cuerpo técnico', path)}
        ${navItem('#/solicitudes', ICON.inbox, 'Solicitudes', path, sol ? `<span class="badge">${sol}</span>` : '')}
        ${navItem('#/fotos', ICON.camera, 'Fotos para revisar', path, nFotos ? `<span class="badge">${nFotos}</span>` : '')}
        ${navItem('#/club', ICON.shield, 'Club', path)}
        <div class="nav-sec">Herramientas</div>
        ${navItem('#/calculadora', ICON.calc, 'Calculadora /500 y vatios', path)}
        <div class="nav-sec">Mis equipos</div>
        ${eqs.map((e) => {
          const open = actualEq === e.id || st.abiertos.has(e.id);
          const n = Logic.deportistasDe(e.id).length;
          const sub = [['deportistas', 'Deportistas'], ['entrenamientos', 'Entrenamientos'], ['tripulaciones', 'Tripulaciones'], ['graficas', 'Gráficas'], ['tests', 'Tests']];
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
          <span class="avatar ${Logic.esJefe(DB.session.userId) ? 'jefe' : ''}">${U.iniciales(DB.session.nombre)}</span>
          <div class="grow"><div class="small ellipsis">${esc(DB.session.nombre)}</div><div class="xs muted">${Logic.esJefe(DB.session.userId) ? '<span class="txt-jefe">Jefe</span>' : Logic.soyAdmin() ? 'Administrador' : 'Entrenador'}</div></div>
          <button class="icon-btn sm" data-logout title="Cerrar sesión">${ICON.logout}</button>
        </div>
      </div>`;
  }

  function montar(root, path) {
    if (!$('.coach', root)) {
      root.innerHTML = `<div class="coach">
        <aside class="side"></aside>
        <div>
          <div class="topbar-m"><div class="logo">${ICON.oar} REMO</div><span class="small muted ellipsis" data-club-m></span><button class="icon-btn sm" data-buscar aria-label="Buscar">${ICON.search}</button><span class="avatar" data-av-m></span></div>
          <main class="main"></main>
        </div>
        <nav class="tabbar coach-tabbar">
          <a href="#/panel" data-ctab="panel">${ICON.cal}<span>Hoy</span></a>
          <a href="#/calendario" data-ctab="calendario">${ICON.grid}<span>Calendario</span></a>
          <a href="#" role="button" data-ctab="programar" class="center"><span class="ic">${ICON.plus}</span><span>Programar</span></a>
          <a href="#/remeros" data-ctab="remeros">${ICON.users}<span>Remeros</span></a>
          <a href="#" role="button" data-ctab="mas" data-menu>${ICON.menu}<span>Más</span></a>
        </nav></div>`;
      const shell = $('.coach', root);
      U.on(shell, 'click', '[data-menu]', (e) => { e.preventDefault(); shell.classList.toggle('menu-open'); });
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
    const tab = path.startsWith('#/calendario') ? 'calendario' : path.startsWith('#/remeros') ? 'remeros' : path.startsWith('#/panel') ? 'panel' : 'mas';
    U.$$('[data-ctab]', shell).forEach((a) => a.classList.toggle('on', a.dataset.ctab === tab));
    $('[data-club-m]', shell).textContent = DB.club.nombre || '';
    $('[data-av-m]', shell).textContent = U.iniciales(DB.session.nombre);
    $('[data-av-m]', shell).classList.toggle('jefe', Logic.esJefe(DB.session.userId));
    return $('.main', root);
  }

  // Los deportistas entran sin aprobación: si alguno quedó esperando (porque la base todavía
  // no tiene supabase/sin_aprobacion.sql), se lo aprueba solo cuando un entrenador abre la app
  let aprobando = false;
  function aprobarDeportistas() {
    const sols = DB.all('solicitudes').filter((s) => s.rolPedido !== 'entrenador');
    if (aprobando || !sols.length) return;
    aprobando = true;
    Promise.all(sols.map((s) => DB.aprobarSolicitud(s.id, 'deportista', '').then(() => s, () => null)))
      .then((ok) => { const n = ok.filter(Boolean).length; if (n) { U.toast(`${n} deportista${n > 1 ? 's' : ''} nuevo${n > 1 ? 's' : ''} en el club: asignales equipo`, 'ok'); rerender(); } })
      .finally(() => { aprobando = false; });
  }

  // Trote: los trabajos viejos tenían el ritmo por 500 m; se pasan una vez a ritmo por km
  let troteMigrado = false;
  function migrarTrote() {
    if (troteMigrado) return; troteMigrado = true;
    DB.where('resultados', (r) => r.tipo === 'carrera' && r.metros && r.tiempo && Logic.puede('put', 'resultados', r)).forEach((r) => {
      const n = Logic.armarResultado(r);
      if (n.parcial && Math.abs((r.parcial || 0) - n.parcial) > 0.5) DB.put('resultados', n);
    });
  }

  function render(root, path) {
    aprobarDeportistas();
    migrarTrote();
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
    const eq = Logic.eqDeEntreno(e);
    const ra = Logic.anotaronEntreno(e);
    const tipo = Logic.TIPOS[e.tipo] || Logic.TIPOS.otro;
    const anotan = e.anota && e.anota.length;
    return `
      <div class="card sess" style="--c:${eq ? eq.color : '#888'}">
        <div class="row between"><div class="row gap-s"><span class="dot" style="background:${eq ? eq.color : '#888'}"></span><b>${esc(eq ? eq.nombre : '—')}</b>${conFecha ? `<span class="muted small">· ${U.fechaCorta(e.fecha)}</span>` : ''}</div><span class="mono muted">${esc(e.hora || '')}</span></div>
        <div class="title click" data-entreno="${e.id}" style="cursor:pointer">${esc(e.titulo)}</div>
        <div class="wk"><b class="mono xs" style="color:${tipo.color}">${tipo.corto}</b> ${esc([U.descBloques(e.bloques), e.notas].find((x) => x && x.trim() !== (e.titulo || '').trim()) || '')}${anotan ? ' · anotan datos' : ''}${e.esTest ? ' · <span class="amber">test</span>' : ''}</div>
        ${e.tipo === 'agua' ? (() => { const bs = Logic.botesArmados(e); const lug = bs.reduce((a, b) => a + b.asientos.length, 0); const ocu = bs.reduce((a, b) => a + b.asientos.filter(Boolean).length, 0); return `<div class="row gap xs mt-s"><span class="muted grow ellipsis">${ICON.boat} ${bs.length ? esc(bs.map(Logic.nombreBote).join(', ')) : 'Sin armar'}</span><button class="link" data-botes="${e.id}">Armar botes ${lug ? `${ocu}/${lug}` : ''}</button></div>`; })() : ''}
        ${anotan ? `<div class="row gap mt-s"><span class="small muted" style="width:80px">Anotaron</span><div class="progress"><i style="width:${ra.total ? (ra.anot / ra.total) * 100 : 0}%"></i></div><span class="mono small">${ra.anot}/${ra.total}</span></div>${ra.aus ? `<div class="xs amber mt-s" style="padding-left:88px">${ra.aus} no ${ra.aus > 1 ? 'fueron' : 'fue'}</div>` : ''}` : ''}
        ${(() => { const tp = Logic.topEntreno(e); return tp.grupos.map((g) => `<div class="top-mini mt-s click" data-entreno="${e.id}"><span class="xs muted">${g.k ? g.t : 'Top'}</span>${g.l.map((x, i) => `<span class="xs"><b>${['🥇', '🥈', '🥉'][i]}</b> ${esc(x.d.nombre.split(' ')[0])} <span class="mono muted">${esc(x.v.replace(/ \/(500|km)/, ''))}</span></span>`).join('')}</div>`).join(''); })()}
        <div class="meta">
          <span></span>
          <button class="link muted" data-entreno="${e.id}">${anotan ? `Ver resultados ${ra.anot}/${ra.total}` : 'Ver entreno'}</button>
        </div>
      </div>`;
  }

  function pendientes() {
    const out = [];
    const sinEq = Logic.activos().filter((d) => !Logic.equiposDe(d).length).length;
    if (sinEq) out.push({ c: 'cyan', t: `${sinEq} deportista${sinEq > 1 ? 's' : ''} sin equipo`, s: 'Asignales un equipo (si ya tenían una cuenta vieja, vinculala desde su ficha)', act: 'data-integrantes' });
    const sol = DB.all('solicitudes').length;
    const nuevos = DB.nuevosUsuarios().length;
    if (nuevos) out.push({ c: 'green', t: `${nuevos} usuario${nuevos > 1 ? 's' : ''} nuevo${nuevos > 1 ? 's' : ''}`, s: 'Se crearon su cuenta: revisalos en Solicitudes', act: 'data-go="#/solicitudes"' });
    if (sol) out.push({ c: 'green', t: `${sol} solicitud${sol > 1 ? 'es' : ''} de alta`, s: 'Por revisar', act: 'data-go="#/solicitudes"' });
    // De Seguimiento y Botes en el agua (coach3.js)
    if (Coach.extra) {
      const x = Coach.extra.resumen();
      if (x.faltan) out.push({ c: 'amber', t: `${x.faltan} sin anotar en los últimos 3 días`, s: 'Mandales un recordatorio', act: 'data-go="#/seguimiento/hoy"' });
      if (x.empeoran) out.push({ c: 'red', t: `${x.empeoran} deportista${x.empeoran > 1 ? 's' : ''} empeorando o sin entrenar`, s: 'Mirá las tendencias', act: 'data-go="#/seguimiento/tendencia"' });
      if (x.cargaAlta) out.push({ c: 'amber', t: `${x.cargaAlta} con la carga muy alta esta semana`, s: 'Más de 30 % sobre su promedio', act: 'data-go="#/seguimiento/carga"' });
      if (x.botes) out.push({ c: 'cyan', t: `${x.botes} salida${x.botes > 1 ? 's' : ''} al agua sin bote o asiento`, s: 'Completalas', act: 'data-go="#/agua"' });
    }
    const inc = DB.where('incidencias', (i) => !i.resuelta).length;
    if (inc) out.push({ c: 'red', t: `${inc} incidencia${inc > 1 ? 's' : ''} en el hangar`, s: 'Sin resolver', act: 'data-go="#/hangar/incidencias"' });
    return out;
  }

  VIEWS.fotos = (host) => Fotos.vistaCoach(vista(host));
  VIEWS.pesas = (host) => Pesas.vistaCoach(vista(host), rerender);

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
      ${Metas.avisosCoachHTML()}
      ${Fotos.avisoCoachHTML()}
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
          <div class="row between mb-s"><div><span class="eyebrow cyan">${enSemana ? 'Hoy' : U.DIAS[U.diaSemana(dia)]}</span> <span class="muted">${U.fechaLarga(dia)}</span></div><a href="#/remeros" class="small">Remeros del club ›</a></div>
          <div class="col gap">${entHoy.map((e) => tarjetaSesion(e)).join('') || `<div class="empty">No hay entrenos programados ${enSemana ? 'hoy' : 'ese día'}. <button class="link" data-programar>Programar uno</button></div>`}</div>
          <div class="row between mt-l mb-s"><div><span class="eyebrow">Semana ${U.numSemana(semana[0])}</span> <span class="muted small">${eqs.length} equipos · ${entSem.length} entrenos</span></div><a href="#/calendario" class="small">Ver mes completo ›</a></div>
          <div class="week-grid">
            ${semana.map((d) => `
              <div class="d" data-soltar="${d}">
                <div class="dh ${d === hoy ? 'today' : ''}"><span>${U.DIAS_3[U.diaSemana(d)]}</span><b>${U.parse(d).getDate()}</b></div>
                ${Logic.entrenosDia(d).map((e) => `<div class="ev" style="--c:${Logic.colorEquipo(e.equipoId)}" data-entreno="${e.id}" draggable="true" data-arrastrar="${e.id}" title="Arrastralo a otro día para moverlo"><span class="mono muted">${esc(e.hora || '')}</span><b class="ellipsis">${esc(e.titulo)}</b><span class="muted xs ellipsis" style="display:block">${esc(Logic.eqDeEntreno(e)?.nombre || '')}</span></div>`).join('')}
                ${Logic.eventosOrden().filter((ev) => d >= ev.fecha && d <= (ev.fechaFin || ev.fecha)).map((ev) => `<div class="ev" style="--c:${ev.tipo === 'competicion' ? 'var(--red)' : 'var(--purple)'}" data-go="#/eventos">${ICON.flag}<b class="ellipsis">${esc(ev.nombre)}</b></div>`).join('')}
                <div style="padding:4px 6px"><button class="link muted xs" data-programar="${d}">+ programar</button></div>
              </div>`).join('')}
          </div>
        </div>
        <div class="col gap">
          ${WrappedCoach.bannerHTML()}
          <div class="card">
            <div class="card-head"><span class="eyebrow">Pendiente</span>${pend.length ? `<span class="badge red">${pend.length}</span>` : ''}</div>
            ${pend.length ? `<div class="list">${pend.map((p) => `<div class="list-item click" ${p.act} style="padding:10px 2px"><span class="dot round" style="background:var(--${p.c})"></span><div class="grow"><b class="small">${esc(p.t)}</b><div class="xs muted">${esc(p.s)}</div></div><span class="dim">${ICON.right}</span></div>`).join('')}</div>` : '<div class="small muted">Todo al día. 👌</div>'}
          </div>
          ${prox ? `<div class="card hl click" data-go="#/eventos">
            <div class="eyebrow">Próximo</div>
            <h3 class="mt-s">${esc(prox.nombre)}</h3>
            <div class="small muted">${prox.tipo === 'competicion' ? 'Competición' : 'Evento del club'} · ${prox.equipos && prox.equipos.length ? esc(prox.equipos.map((id) => Logic.equipo(id)?.nombre).filter(Boolean).join(', ')) : 'todo el club'}</div>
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
    bindComunes(main, () => VIEWS.panel(host));
  }

  // Eventos de clic que se repiten en varias vistas
  function bindComunes(main, refrescar) {
    U.on(main, 'click', '[data-botes]', (ev, b) => botesModal(b.dataset.botes, refrescar));
    if (main._bound) main._bound.abort();
    const ctrl = new AbortController();
    main._bound = ctrl;
    main.addEventListener('click', (e) => {
      const t = e.target.closest('[data-programar],[data-entreno],[data-go]');
      if (!t || !main.contains(t)) return;
      if (t.dataset.programar !== undefined) programarModal({ fecha: t.dataset.programar || undefined, onOk: refrescar });
      else if (t.dataset.entreno) entrenoModal(t.dataset.entreno, refrescar);
      else if (t.dataset.go) location.hash = t.dataset.go;
    }, { signal: ctrl.signal });
  }

  async function copiarSemana(semana, ok) {
    const ents = Logic.entrenosRango(semana[0], semana[6]).filter((e) => Logic.puede('put', 'entrenos', e));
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
  // "2" → 2 min · "1:30" o "1.30" → 1 min 30 s (el teclado numérico no tiene ":") · "1,5" → minuto y medio
  const minutosASeg = (v) => { const s = String(v ?? '').trim(); return /[:'’]|[.,]\d\d$/.test(s) ? U.leerTiempo(s) || 0 : Math.round(U.leerNum(s) * 60); };
  function leerBloques(el) {
    return $$('.bloque', el).map((r) => {
      const tipo = $('[name=btipo]', r).value;
      const vRaw = $('[name=valor]', r).value;
      const valor = tipo === 'tiempo' ? minutosASeg(vRaw) : U.leerMetros(vRaw);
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
    const eqs = Logic.equiposMios(), todosLosEq = Logic.equipos().length;
    const eqSel = e ? Logic.equiposEntreno(e) : opts.equipos || (opts.equipoId ? [opts.equipoId] : []);
    const todosSel = !eqSel.length || eqSel.length === eqs.length;
    const html = `<form>
      ${`<div class="field"><label>Equipo <span class="muted">(solo categoría: puede ir cualquiera del club)</span></label><div class="row gap-l wrap">${eqs.length > 1 ? `<label class="check"><input type="checkbox" data-todos-eq ${todosSel ? 'checked' : ''}><b>Todos</b></label>` : ''}${eqs.map((q) => `<label class="check"><input type="checkbox" name="equipos" data-multi value="${q.id}" ${todosSel || eqSel.includes(q.id) ? 'checked' : ''}><span class="dot round" style="background:${q.color}"></span>${esc(q.nombre)}</label>`).join('')}</div></div>`}
      <div class="form-grid">
        <div class="field"><label>Fecha</label><input type="date" name="fecha" required value="${esc((e && e.fecha) || opts.fecha || U.hoy())}"></div>
        <div class="row gap"><div class="field grow"><label>Empieza</label><input type="time" name="hora" value="${esc(base.hora || '16:00')}"></div><div class="field grow"><label>Termina</label><input type="time" name="horaFin" value="${esc(base.horaFin || '18:00')}"></div></div>
        <div class="field full"><label>Plantilla</label><select name="plantillaId"><option value="">— Sin plantilla (personalizado) —</option>${pls.map((p) => `<option value="${p.id}" ${base.plantillaId === p.id ? 'selected' : ''}>${esc(p.nombre)}</option>`).join('')}</select></div>
        <div class="field"><label>Título</label><input name="titulo" required value="${esc(base.titulo || '')}" placeholder="8 × 500 m r 2'"></div>
        <div class="field"><label>Tipo</label><select name="tipo">${Object.entries(Logic.TIPOS).map(([k, t]) => `<option value="${k}" ${base.tipo === k ? 'selected' : ''}>${t.nombre}</option>`).join('')}</select></div>
      </div>
      <div class="small muted mb ${base.tipo === 'agua' ? '' : 'hidden'}" data-botes-wrap>${ICON.boat} Quién va en cada bote se elige después, en <b>Armar botes</b>.</div>
      ${bloquesHTML(base.bloques)}
      <div class="field"><label>Indicaciones</label><textarea name="notas" placeholder="Calentamiento, ritmo, pulso objetivo…">${esc(base.notas || '')}</textarea></div>
      ${anotaHTML(base.anota || [])}
      <div class="field"><label>Zona del trabajo</label>${Registro.zonaPicker(base.categoria)}<div class="hint">La ven los deportistas en el entreno. Con <b>Auto</b> la app la detecta por las paladas y el título.</div></div>
      <div class="row gap-l wrap mb">
        <label class="check"><input type="checkbox" name="esTest" ${base.esTest ? 'checked' : ''}> Es un test</label>
        <label class="check"><input type="checkbox" name="conComentario" ${base.conComentario ? 'checked' : ''}> Piden comentario</label>
      </div>
      ${e ? '' : `<div class="field"><label>Repetir cada semana hasta (opcional)</label><input type="date" name="repetir"></div>`}
      <div class="row gap end"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary">${e ? 'Guardar cambios' : 'Programar'}</button></div>
    </form>`;
    U.modal({
      titulo: e ? 'Editar entreno' : 'Programar entreno', sub: e ? Logic.eqDeEntreno(e)?.nombre : 'Nuevo entreno', ancho: 640, html,
      onMount: (el, close) => {
        bindBloques(el);
        const verBotes = () => { $('[data-botes-wrap]', el).classList.toggle('hidden', $('[name=tipo]', el).value !== 'agua'); };
        $('[name=tipo]', el).addEventListener('change', verBotes);
        $('[name=plantillaId]', el).addEventListener('change', () => setTimeout(verBotes));
        // "Todos" marca o desmarca todos los equipos, y se sincroniza con ellos
        const todosEq = $('[data-todos-eq]', el);
        if (todosEq) {
          const cajas = () => $$('[name=equipos]', el);
          todosEq.addEventListener('change', () => cajas().forEach((c) => { c.checked = todosEq.checked; }));
          cajas().forEach((c) => c.addEventListener('change', () => { todosEq.checked = cajas().every((x) => x.checked); }));
        }
        $('[name=plantillaId]', el).onchange = (ev) => {
          const p = DB.get('plantillas', ev.target.value);
          if (!p) return;
          $('[name=titulo]', el).value = p.nombre;
          $('[name=tipo]', el).value = p.tipo;
          $('[name=notas]', el).value = p.notas || '';
          $('[name=esTest]', el).checked = !!p.esTest;
          Registro.setZona(el, p.categoria);
          $('[name=conComentario]', el).checked = !!p.conComentario;
          $$('[name=anota]', el).forEach((c) => { c.checked = (p.anota || []).includes(c.value); });
          $('[data-bloques]', el).innerHTML = (p.bloques || []).map(bloqueFila).join('');
          $('[data-bloques]', el).dispatchEvent(new Event('input'));
        };
        $('form', el).onsubmit = (ev) => {
          ev.preventDefault();
          const f = U.formData(ev.target);
          const bloques = leerBloques(el);
          const datos = { fecha: f.fecha, hora: f.hora, horaFin: f.horaFin, plantillaId: f.plantillaId || null, titulo: f.titulo.trim() || U.descBloques(bloques), tipo: f.tipo, bloques, notas: f.notas, anota: f.anota || [], esTest: f.esTest, conComentario: f.conComentario, categoria: f.categoria || null };
          // Las tripulaciones se arman después; si deja de ser de agua se quitan
          const conBotes = () => (f.tipo === 'agua' ? { ...datos } : { ...datos, botes: [], barcos: [] });
          // Todos (o ninguno) = todo el club
          const ajenos = eqSel.filter((id) => !eqs.some((q) => q.id === id)); // equipos que este entrenador no maneja: se conservan
          const marcados = [...(f.equipos || []), ...ajenos];
          const cats = marcados.length === todosLosEq ? [] : marcados;
          const cat = { equipos: cats, equipoId: cats[0] || '' };
          if (e) {
            DB.put('entrenos', { ...e, ...conBotes(), ...cat });
            U.toast('Entreno actualizado', 'ok');
          } else {
            const fechas = [f.fecha];
            if (f.repetir && f.repetir > f.fecha) for (let d = U.addDias(f.fecha, 7); d <= f.repetir; d = U.addDias(d, 7)) fechas.push(d);
            let n = 0, ultimo = null;
            fechas.forEach((fe) => { ultimo = DB.put('entrenos', { ...conBotes(), botes: [], barcos: [], fecha: fe, ...cat }); n++; });
            U.toast(n === 1 ? 'Entreno programado' : `${n} entrenos programados`, 'ok');
            // Uno solo de agua: seguir directo a elegir quién va en cada bote
            if (n === 1 && f.tipo === 'agua') { close(); botesModal(ultimo.id, opts.onOk || rerender); return; }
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
    const deps = Logic.deportistasDe();
    const otros = [].filter(Boolean).sort((a, b) => a.nombre.localeCompare(b.nombre));
    // Estado de trabajo: [{ barcoId ('' = sin bote todavía), clase, tripulacionId, asientos }]
    let botes = Logic.botesArmados(e).map((x) => ({ barcoId: x.barco ? x.barco.id : '', clase: x.clase, tripulacionId: x.tripulacionId, asientos: x.asientos }));
    const etiqueta = (d) => esc(d.nombre);
    const ordenDeps = [...deps].sort((a, b) => a.nombre.localeCompare(b.nombre));
    // Botes que ya usa otro entreno ese día
    const ocupados = {};
    DB.where('entrenos', (x) => x.fecha === e.fecha && x.id !== e.id && x.barcos && x.barcos.length).forEach((x) => x.barcos.forEach((bid) => { (ocupados[bid] = ocupados[bid] || []).push(`${Logic.equipo(x.equipoId)?.nombre || ''} ${x.hora || ''}`.trim()); }));
    const barco = (bt) => (bt.barcoId ? DB.get('barcos', bt.barcoId) : null);
    const nombreB = (bt) => { const b = barco(bt); return b ? b.nombre : `${bt.tripulacionId ? DB.get('tripulaciones', bt.tripulacionId)?.nombre || 'Tripulación' : 'Improvisada'} (sin bote)`; };
    // La tabla arranca con todos los botes disponibles del club (los ya armados primero en su lugar)
    const enUso = new Set(botes.map((b) => b.barcoId).filter(Boolean));
    DB.all('barcos').filter((b) => Logic.esShell(b) && !b.retirado && b.estado !== 'fuera' && !enUso.has(b.id))
      .forEach((b) => botes.push({ barcoId: b.id, clase: b.clase, tripulacionId: null, asientos: Array(Logic.PLAZAS[b.clase] || 1).fill(null) }));
    const ordenClase = (c) => { const i = Logic.CLASES.indexOf(c); return i < 0 ? 99 : i; };
    botes.sort((x, y) => (ocupados[x.barcoId] ? 1 : 0) - (ocupados[y.barcoId] ? 1 : 0) || ordenClase(x.clase) - ordenClase(y.clase) || nombreB(x).localeCompare(nombreB(y)));
    const trips = DB.where('tripulaciones', (t) => !t.archivada)
      .sort((a, b) => (Logic.equiposEntreno(e).includes(b.equipoId) ? 1 : 0) - (Logic.equiposEntreno(e).includes(a.equipoId) ? 1 : 0) || (b.titular ? 1 : 0) - (a.titular ? 1 : 0) || ordenClase(a.clase) - ordenClase(b.clase) || a.nombre.localeCompare(b.nombre));
    U.modal({
      titulo: 'Armar botes', sub: `${Logic.eqDeEntreno(e)?.nombre || ''} · ${U.fechaCorta(e.fecha)} ${e.hora || ''}`, ancho: 760,
      html: `<div data-cuerpo></div>
        <div class="row gap end mt"><button type="button" class="btn ghost" data-close>Cancelar</button><button type="button" class="btn primary" data-guardar>Guardar</button></div>`,
      onMount: (el, close) => {
        let modo = 'tabla';
        const dondeVa = (depId) => { for (let k = 0; k < botes.length; k++) { const i = botes[k].asientos.indexOf(depId); if (i >= 0) return { k, i }; } return null; };
        const cargarTrip = (tid) => {
          const t = DB.get('tripulaciones', tid); if (!t) return;
          const vacio = (bt) => bt.asientos.every((x) => !x);
          let k = botes.findIndex((bt) => bt.barcoId && bt.barcoId === t.barcoId && bt.clase === t.clase);
          if (k < 0) k = botes.findIndex((bt) => bt.clase === t.clase && vacio(bt) && !ocupados[bt.barcoId]);
          if (k < 0) k = botes.findIndex((bt) => bt.clase === t.clase && vacio(bt));
          if (k < 0) { U.toast(`No hay un ${t.clase} libre para cargar ${t.nombre}`, 'error'); return; }
          const gente = (t.asientos || []).slice(0, botes[k].asientos.length);
          gente.filter(Boolean).forEach((d) => { const pos = dondeVa(d); if (pos) botes[pos.k].asientos[pos.i] = null; });
          botes[k].asientos = botes[k].asientos.map((_, i) => gente[i] || null);
          botes[k].tripulacionId = t.id;
          U.toast(`${t.nombre} cargada en ${nombreB(botes[k])}`, 'ok');
        };
        const pintar = () => {
          const usados = new Set(botes.flatMap((b) => b.asientos).filter(Boolean));
          const tabs = `<div class="seg mb" style="display:flex">${[['tabla', 'Tabla de botes'], ['persona', 'Por persona']].map(([m, t]) => `<button type="button" style="flex:1" class="${modo === m ? 'on' : ''}" data-modo="${m}">${t}</button>`).join('')}</div>`;
          const carga = trips.length ? `<select class="input mb" data-cargar-trip><option value="">Cargar tripulación guardada…</option>${trips.map((t) => `<option value="${t.id}">${esc(t.nombre)} · ${esc(t.clase)}${t.titular ? ' · titular' : ''}</option>`).join('')}</select>` : '';
          const avisos = '';
          let abajo;
          if (modo === 'persona') {
            abajo = `<div class="small muted mb">Elegí en qué bote va cada persona y, si hace falta, en qué posición.</div>
              ${ordenDeps.map((d) => {
                const pos = dondeVa(d.id);
                const tag = pos ? '<span class="tag green">En bote</span>' : '<span class="tag">Sin bote</span>';
                const ops = botes.map((bt, k) => {
                  const lib = bt.asientos.filter((x) => !x).length; const aca = pos && pos.k === k;
                  return `<option value="${k}" ${aca ? 'selected' : ''} ${!aca && !lib ? 'disabled' : ''}>${esc(nombreB(bt))} · ${esc(bt.clase)}${aca ? '' : !lib ? ' · lleno' : lib < bt.asientos.length ? ` · ${lib} libre${lib > 1 ? 's' : ''}` : ''}${ocupados[bt.barcoId] ? ' · ocupado' : ''}</option>`;
                }).join('');
                return `<div class="row gap" style="padding:8px 6px;border-bottom:1px solid var(--line)">
                  <div class="grow" style="min-width:0"><b class="small ellipsis" style="display:block">${esc(d.nombre)}</b><div class="xs mt-s">${tag}${pos ? ` <span class="muted">· ${Logic.nombreAsiento(botes[pos.k].clase, pos.i)}</span>` : ''}</div></div>
                  <div class="col-sel"><select class="input" data-persona="${d.id}"><option value="">— Sin bote —</option>${ops}</select>
                  ${pos && botes[pos.k].asientos.length > 1 ? `<select class="input mt-s" data-pos="${d.id}" title="Posición en el bote">${botes[pos.k].asientos.map((o, i) => `<option value="${i}" ${i === pos.i ? 'selected' : ''}>${Logic.nombreAsiento(botes[pos.k].clase, i)}${o && o !== d.id ? ` · cambia con ${esc(Logic.nombreDep(o).split(' ')[0])}` : ''}</option>`).join('')}</select>` : ''}</div></div>`;
              }).join('') || '<div class="small muted">Este equipo no tiene deportistas.</div>'}`;
          } else {
            const opcion = (d, sel) => `<option value="${d.id}" ${sel === d.id ? 'selected' : ''}>${etiqueta(d)}${usados.has(d.id) && sel !== d.id ? ' · ya ubicado' : ''}</option>`;
            abajo = `<div class="small muted mb">Completá los asientos de los botes que se usan; los que quedan vacíos no se guardan.</div>
              <div class="tabla-botes">${botes.map((bt, k) => {
                const ocu = bt.asientos.filter(Boolean).length; const trip = bt.tripulacionId && DB.get('tripulaciones', bt.tripulacionId);
                return `<div class="card tight ${ocu ? 'bote-on' : 'bote-off'}">
                <div class="row gap mb-s"><div class="grow" style="min-width:0"><b>${esc(nombreB(bt))}</b> <span class="xs muted">${esc(bt.clase)} · ${ocu}/${bt.asientos.length}${trip ? ' · ' + esc(trip.nombre) : ''}</span>${ocupados[bt.barcoId] ? `<div class="xs amber">Ocupado: ${esc(ocupados[bt.barcoId].join(', '))}</div>` : ''}</div>${ocu ? `<button type="button" class="icon-btn sm" data-vaciar="${k}" title="Vaciar bote">${ICON.x}</button>` : ''}</div>
                ${bt.asientos.map((sel, i) => `<div class="row gap mb-s"><span class="xs ${Logic.nombreAsiento(bt.clase, i) === 'Timonel' ? 'green' : 'muted'}" style="width:78px;flex:none">${Logic.nombreAsiento(bt.clase, i)}</span>
                  <select class="input" data-asiento="${k}:${i}"><option value="">— vacío —</option><optgroup label="${esc(Logic.eqDeEntreno(e)?.nombre || 'Equipo')}">${ordenDeps.map((d) => opcion(d, sel)).join('')}</optgroup>${otros.length ? `<optgroup label="Otros equipos">${otros.map((d) => opcion(d, sel)).join('')}</optgroup>` : ''}</select></div>`).join('')}
              </div>`;
              }).join('') || '<div class="small muted">No hay botes disponibles.</div>'}</div>`;
          }
          $('[data-cuerpo]', el).innerHTML = tabs + carga + avisos + abajo;
        };
        pintar();
        el.addEventListener('change', (ev) => {
          const t = ev.target, d = t.dataset;
          if (d.persona) {
            const pos = dondeVa(d.persona);
            if (pos) botes[pos.k].asientos[pos.i] = null;
            if (t.value !== '') { const bt = botes[Number(t.value)]; const libre = bt.asientos.findIndex((x) => !x); if (libre >= 0) bt.asientos[libre] = d.persona; }
          } else if (d.pos) {
            const pos = dondeVa(d.pos); if (!pos) return;
            const bt = botes[pos.k]; const j = Number(t.value);
            [bt.asientos[pos.i], bt.asientos[j]] = [bt.asientos[j] || null, d.pos];
          } else if (d.asiento) {
            const [k, i] = d.asiento.split(':').map(Number);
            const antes = botes[k].asientos[i];
            const desde = t.value ? dondeVa(t.value) : null;
            // Si la persona ya estaba en otro asiento, se intercambia con quien estaba acá
            if (desde) botes[desde.k].asientos[desde.i] = antes || null;
            botes[k].asientos[i] = t.value || null;
          } else if (d.cargarTrip !== undefined && t.value) cargarTrip(t.value);
          else return;
          botes.forEach((bt) => { if (bt.asientos.every((x) => !x)) bt.tripulacionId = null; });
          pintar();
        });
        U.on(el, 'click', '[data-vaciar]', (ev, b) => { const bt = botes[Number(b.dataset.vaciar)]; bt.asientos = bt.asientos.map(() => null); bt.tripulacionId = null; pintar(); });
        U.on(el, 'click', '[data-modo]', (ev, b) => { modo = b.dataset.modo; pintar(); });
        $('[data-guardar]', el).onclick = () => {
          const finales = botes.filter((b) => b.asientos.some(Boolean));
          const sinBote = finales.filter((b) => !b.barcoId);
          DB.put('entrenos', { ...DB.get('entrenos', id), barcos: finales.map((b) => b.barcoId).filter(Boolean), botes: finales.map((b) => ({ barcoId: b.barcoId || '', clase: b.clase, tripulacionId: b.tripulacionId || null, asientos: b.asientos })) });
          close(); refrescar();
          U.toast(sinBote.length ? `Guardado. Falta elegir bote para: ${sinBote.map(nombreB).join(', ')}` : 'Botes guardados', sinBote.length ? undefined : 'ok');
        };
      },
    });
  }

  /* ---------------- Detalle de entreno ---------------- */
  function entrenoModal(id, refrescar) {
    const e = DB.get('entrenos', id);
    if (!e) return;
    const eq = Logic.eqDeEntreno(e);
    const deps = Logic.deportistasDe();
    const filas = deps.map((d) => ({ d, r: Logic.resultadoDe(e.id, d.id) }));
    const nSeries = Math.min(10, Math.max(0, ...filas.map((f) => (f.r ? f.r.series.length : 0))));
    const conR = filas.filter((f) => f.r && f.r.parcial).sort((a, b) => a.r.parcial - b.r.parcial);
    const ausDe = (d) => Logic.ausenciaDe(e.id, d.id);
    const sinR = filas.filter((f) => !(f.r && f.r.parcial)).sort((a, b) => (!!a.r - !!b.r) * -1 || (!!ausDe(a.d) - !!ausDe(b.d)));
    const ra = Logic.anotaronEntreno(e);
    const html = `
      <div class="row gap wrap mb">
        <span class="tag" style="color:${eq?.color};border-color:${eq?.color}">${esc(eq?.nombre || '')}</span>
        <span class="tag">${esc(U.fechaLarga(e.fecha))}</span>
        <span class="tag">${esc(e.hora || '')}${e.horaFin ? '–' + esc(e.horaFin) : ''}</span>
        <span class="tag green">${(Logic.TIPOS[e.tipo] || Logic.TIPOS.otro).corto}</span>
        ${e.esTest ? '<span class="tag amber">Test</span>' : ''}
        ${((z) => (z ? `<span class="cat-tag" style="--c:${Logic.CATEGORIAS[z].color};font-size:12px;padding:2px 7px">${Logic.CATEGORIAS[z].nombre} · ${esc(Logic.CATEGORIAS[z].desc)}</span>` : ''))(Logic.normZona(e.categoria))}
        ${Logic.botesDe(e).length ? `<span class="tag cyan">${ICON.boat} ${esc(Logic.botesTxt(e))}</span>` : ''}
      </div>
      <div class="muted small mb">${esc(U.descBloques(e.bloques))}${e.notas ? ' · ' + esc(e.notas) : ''}</div>
      ${(() => { const tp = Logic.topEntreno(e, 5); return tp.grupos.length ? `<div class="card tight mb"><div class="row between mb-s"><span class="eyebrow">Top del entreno</span><span class="xs muted">${tp.porParcial ? (Logic.porKm(e.tipo) ? 'por ritmo /km' : 'por parcial /500') : 'por metros'} · ${tp.total} anotaron</span></div>
        ${tp.grupos.map((g) => `<div class="small muted mt-s mb-s">${g.t}</div><div class="podio">${g.l.slice(0, 3).map((x, i) => `<div class="p p${i + 1}"><div class="m">${['🥇', '🥈', '🥉'][i]}</div><b class="small ellipsis" style="display:block">${esc(x.d.nombre)}</b><div class="mono small">${esc(x.v)}</div></div>`).join('')}</div>
        ${g.l.slice(3).map((x, i) => `<div class="row gap small mt-s"><span class="mono muted" style="width:22px">${i + 4}º</span><span class="grow">${esc(x.d.nombre)}</span><span class="mono">${esc(x.v)}</span></div>`).join('')}`).join('')}</div>` : ''; })()}
      ${e.tipo === 'agua' && Logic.botesArmados(e).length ? `<div class="grid2 mb" style="gap:8px">${Logic.botesArmados(e).map((x) => `<div class="card tight"><b class="small">${ICON.boat} ${esc(x.barco ? x.barco.nombre : x.nombre)} <span class="xs muted">${esc(x.clase)}${x.barco ? '' : ' · sin bote'}</span></b><div class="xs mt-s">${x.asientos.map((d, i) => `<div><span class="muted">${Logic.nombreAsiento(x.clase, i)}:</span> ${d ? `<span>${esc(Logic.nombreDep(d))}</span>` : '<span class="dim">vacío</span>'}</div>`).join('')}</div></div>`).join('')}</div>` : ''}
      <div class="row gap wrap mb">
        <span class="small">Anotaron: <b class="mono">${ra.anot}/${ra.total}</b>${ra.aus ? ` · <span class="amber">No fueron: <b class="mono">${ra.aus}</b></span>` : ''}${ra.total - ra.anot - ra.aus > 0 ? ` · <span class="muted">Sin anotar: <b class="mono">${ra.total - ra.anot - ra.aus}</b></span>` : ''}</span>
        <span class="grow"></span>
        ${Graficos.hayEntreno(e) ? `<button class="btn sm primary" data-a="graficos">${ICON.chart} Gráficos y datos</button>` : ''}
        ${e.tipo === 'agua' ? `<button class="btn sm" data-a="botes">${ICON.boat} Armar botes</button>` : ''}
        ${Logic.puede('put', 'entrenos', e) ? `<button class="btn sm" data-a="zona">${ICON.edit} Zona</button>` : ''}
        <button class="btn sm" data-a="editar">${ICON.edit} Editar</button>
        <button class="btn sm" data-a="duplicar">Duplicar</button>
        <button class="btn sm danger" data-a="borrar">${ICON.trash}</button>
      </div>
      <div class="table-wrap"><table class="t series-t">
        <thead><tr><th>Deportista</th>${e.tipo === 'agua' ? '<th>Bote</th>' : ''}${Array.from({ length: nSeries }, (_, i) => `<th class="r">${i + 1}</th>`).join('')}<th class="r" title="Última serie menos la primera">Caída</th><th class="r">${Logic.etqRitmo(e.tipo)}</th><th class="r">${e.tipo === 'agua' ? 'Prono' : 'W'}</th><th class="r">Spm</th><th class="r">Ppm</th><th class="r" title="Energía 1-5 · Coste 1-10">E · C</th><th></th></tr></thead>
        <tbody>
          ${conR.concat(sinR).map(({ d, r }) => `<tr>
            <td>${r ? Registro.botonZona(r) : ''}<b>${esc(d.nombre)}</b>${r && r.comentario ? `<div class="xs muted">“${esc(r.comentario)}”</div>` : ''}${r ? `<div class="xs dim">${esc(Logic.quienAnoto(r))}</div>` : ausDe(d) ? `<div class="xs amber">No fue${Logic.txtAusencia(ausDe(d)) ? ' · ' + esc(Logic.txtAusencia(ausDe(d))) : ''} <button class="link xs cyan" data-ausente="${d.id}">cambiar</button></div>` : `<div class="xs dim">sin anotar · <button class="link xs cyan" data-ausente="${d.id}">no fue</button></div>`}</td>
            ${e.tipo === 'agua' ? `<td class="xs">${r && Logic.boteTxt(r) ? esc(Logic.boteTxt(r)) : r ? '<span class="dim">—</span>' : ''}</td>` : ''}
            ${(() => {
              // Cada serie comparada con el promedio de esa persona: verde la mejor, rojo si se cae 2 s o más
              const ps = r ? r.series.map((x) => x.parcial).filter(Boolean) : [];
              const prom = ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : null, mejor = ps.length ? Math.min(...ps) : null;
              return Array.from({ length: nSeries }, (_, i) => { const p = r && r.series[i] ? r.series[i].parcial : null; return `<td class="r num small ${p && ps.length > 1 && p === mejor ? 'green' : p && prom && p - prom >= 2 ? 'red' : ''}">${p ? U.fmtTiempo(p) : ''}</td>`; }).join('');
            })()}
            <td class="r num small">${(() => { const ps = r ? r.series.map((x) => x.parcial).filter(Boolean) : []; if (ps.length < 2) return ''; const d = ps[ps.length - 1] - ps[0]; return `<span class="${d >= 2 ? 'red' : d <= -1 ? 'green' : 'muted'}">${d > 0 ? '+' : ''}${d.toFixed(1)}</span>`; })()}</td>
            <td class="r num green">${r ? U.fmtTiempo(r.parcial) : ''}</td>
            <td class="r num">${e.tipo === 'agua' ? (r && r.parcial ? Prono.pctTxt((Prono.de(r) || {}).pct) : '') : r && r.vatios ? r.vatios : ''}</td>
            <td class="r num">${r && r.spm ? r.spm : ''}</td>
            <td class="r num">${r && r.ppm ? r.ppm : ''}</td>
            <td class="r num small">${r ? `${r.energia ?? '–'} · <span class="${r.coste >= 8 ? 'red' : ''}">${r.coste ?? '–'}</span>` : ''}</td>
            <td class="r"><button class="btn sm" data-anotar="${d.id}">${r ? 'Ver' : 'Anotar'}</button></td>
          </tr>`).join('')}
        </tbody></table></div>
      ${nSeries ? '<div class="xs dim mt-s">Columnas 1, 2, 3…: ' + (Logic.porKm(e.tipo) ? 'ritmo por km' : 'parcial /500') + ' de cada serie (verde: su mejor serie; rojo: 2 s o más por encima de su promedio). Caída: la última serie menos la primera. Ordenado del mejor al peor ' + (Logic.porKm(e.tipo) ? 'ritmo' : 'parcial') + ' medio.</div>' : ''}`;
    U.modal({
      titulo: e.titulo, sub: 'Entreno', ancho: 920, html,
      onMount: (el, close) => {
        const reabrir = () => { close(); entrenoModal(id, refrescar); if (refrescar) refrescar(); };
        U.on(el, 'click', '[data-a]', async (ev, b) => {
          const a = b.dataset.a;
          if (a === 'graficos') Graficos.entreno(e);
          if (a === 'zona') Registro.zonaModal({ entreno: e, onOk: reabrir });
          if (a === 'botes') { close(); botesModal(id, refrescar); }
          if (a === 'editar') { close(); programarModal({ entreno: e, onOk: refrescar }); }
          if (a === 'duplicar') { close(); const { id: _i, actualizado, fecha, ...resto } = e; programarModal({ base: resto, fecha: U.addDias(fecha, 7), equipos: Logic.equiposEntreno(e), onOk: refrescar }); }
          if (a === 'borrar') {
            if (!(await U.confirmar('¿Borrar este entreno? Los resultados ya anotados se conservan como sesiones libres.', { ok: 'Borrar', peligro: true }))) return;
            DB.del('entrenos', id);
            DB.where('resultados', (x) => x.entrenoId === id && Logic.puede('put', 'resultados', x)).forEach((x) => DB.put('resultados', { ...x, entrenoId: null }));
            close(); U.toast('Entreno borrado'); if (refrescar) refrescar();
          }
        });
        U.on(el, 'click', '[data-ausente]', (ev, b) => { close(); Registro.ausenciaModal({ entreno: e, deportistaId: b.dataset.ausente, onOk: () => { entrenoModal(id, refrescar); if (refrescar) refrescar(); } }); });
        U.on(el, 'click', '[data-zona-de]', (ev, b) => Registro.zonaModal({ resultado: DB.get('resultados', b.dataset.zonaDe), onOk: reabrir }));
        U.on(el, 'click', '[data-anotar]', (ev, b) => {
          const r = Logic.resultadoDe(id, b.dataset.anotar);
          Registro.editorModal({ deportistaId: b.dataset.anotar, entreno: e, resultado: r, onGuardado: reabrir });
        });
      },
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
            return `<div class="c ${out ? 'out' : ''} ${d === sel ? 'sel' : ''} ${ev.some((x) => x.tipo === 'competicion') ? 'comp' : ''}" data-dia="${d}" data-soltar="${d}">
              <span class="n">${U.parse(d).getDate()}</span>${d === hoy ? '<span class="tag cyan today-b">hoy</span>' : ''}
              ${out ? '' : es.slice(0, 4).map((e) => `<div class="it" draggable="true" data-arrastrar="${e.id}"><i style="background:${Logic.colorEquipo(e.equipoId)}"></i><span class="ellipsis">${esc((Logic.eqDeEntreno(e)?.nombre || '').slice(0, 10))}</span><span class="h">${esc(e.hora || '')}</span></div>`).join('')}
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
        ${es.map((e) => `<div class="card tight mb-s click accent-l" style="--c:${Logic.colorEquipo(e.equipoId)}" data-entreno="${e.id}"><div class="row between"><b class="small">${esc(Logic.eqDeEntreno(e)?.nombre || '')}</b><span class="mono xs muted">${esc(e.hora || '')}</span></div><div>${esc(e.titulo)}</div><div class="xs muted">${(Logic.TIPOS[e.tipo] || {}).nombre || ''}</div></div>`).join('')}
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
        <div class="field"><label>Zona del trabajo</label>${Registro.zonaPicker(base.categoria)}</div>
        <div class="row gap-l wrap mb"><label class="check"><input type="checkbox" name="esTest" ${base.esTest ? 'checked' : ''}> Es un test</label><label class="check"><input type="checkbox" name="conComentario" ${base.conComentario ? 'checked' : ''}> Piden comentario</label></div>
        <div class="row gap end"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary">Guardar</button></div>
      </form>`,
      onMount: (el, close) => {
        bindBloques(el);
        $('form', el).onsubmit = (ev) => {
          ev.preventDefault();
          const f = U.formData(ev.target);
          const bloques = leerBloques(el);
          DB.put('plantillas', { ...(p || {}), nombre: f.nombre.trim() || U.descBloques(bloques), tipo: f.tipo, bloques, notas: f.notas, anota: f.anota || [], esTest: f.esTest, conComentario: f.conComentario, categoria: f.categoria || null });
          close(); U.toast('Plantilla guardada', 'ok'); ok();
        };
      },
    });
  }

  return { render, VIEWS, st, vista, programarModal, entrenoModal, bindComunes, rerender, botesModal };
})();
