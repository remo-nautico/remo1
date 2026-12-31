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
  // Las secciones, agrupadas. La usan la barra de la compu y la pantalla "Más" del celular
  function secciones() {
    const sol = DB.all('solicitudes').length + DB.nuevosUsuarios().length, fotos = Fotos.todas().length;
    return [
      ['Planificar', [['#/panel', ICON.grid, 'Panel'], ['#/calendario', ICON.cal, 'Calendario'], ['#/plantillas', ICON.layers, 'Plantillas']]],
      ['Controlar', [['#/seguimiento', ICON.ojo, 'Seguimiento'], ['#/asistencia', ICON.check, 'Asistencia'], ['#/fotos', ICON.camera, 'Fotos', fotos]]],
      ['Analizar', [['#/entrenamientos', ICON.ergo, 'Entrenamientos'], ['#/agua', ICON.boat, 'Botes en el agua'], ['#/rankings', ICON.copa, 'Rankings'], ['#/comparar', ICON.chart, 'Comparar'], ['#/calculadora', ICON.calc, 'Calculadora']]],
      ['Personas', [['#/remeros', ICON.users, 'Remeros'], ['#/pesas', ICON.pesa, 'Pesas'], ['#/solicitudes', ICON.inbox, 'Solicitudes', sol], ['#/tecnico', ICON.whistle, 'Cuerpo técnico']]],
      ['Club', [['#/hangar', ICON.boat, 'Botes y hangar'], ['#/eventos', ICON.flag, 'Eventos'], ['#/club', ICON.filtros, 'Ajustes del club'], ...(Logic.soyAdmin() ? [['#/admin', ICON.shield, 'Administración']] : [])]],
    ];
  }
  const rolTxt = () => (Logic.esJefe(DB.session.userId) ? 'Jefe' : Logic.soyAdmin() ? 'Administrador' : 'Entrenador');
  const usuarioHTML = () => `<button class="usuario ${Logic.esJefe(DB.session.userId) ? 'jefe' : ''}" data-cuenta><span class="avatar">${U.iniciales(DB.session.nombre)}</span><span class="grow" style="min-width:0"><b class="ellipsis" style="display:block">${esc(DB.session.nombre)}</b><span class="small muted">${rolTxt()}</span></span>${ICON.puntos}</button>`;
  const SUB_EQ = [['deportistas', 'Deportistas'], ['entrenamientos', 'Entrenamientos'], ['tripulaciones', 'Tripulaciones'], ['graficas', 'Gráficas'], ['tests', 'Tests']];
  function sidebar(path) {
    const eqs = Logic.equipos();
    const actualEq = (path.match(/^#\/equipo\/([^/]+)/) || [])[1];
    return `
      <div class="club"><div class="logo">REMO</div><div class="n">${esc(DB.club.nombre || 'Mi club')}</div></div>
      <nav class="nav">
        ${secciones().map(([t, l]) => `<div class="nav-sec">${t}</div>${l.map(([h, ic, n, b]) => navItem(h, ic, n, path, b ? `<span class="badge">${b}</span>` : '')).join('')}`).join('')}
        <div class="nav-sec">Por equipo</div>
        ${eqs.map((e) => {
          const open = actualEq === e.id || st.abiertos.has(e.id);
          return `<button class="nav-a" data-team="${e.id}"><span class="punto" style="--c:${e.color};margin:0 4px"></span><span class="grow ellipsis" style="text-align:left">${esc(e.nombre)}</span><span class="muted small">${Logic.deportistasDe(e.id).length}</span>${open ? ICON.up : ICON.down}</button>
            <div class="subnav ${open ? 'open' : ''}">${SUB_EQ.map(([k, t]) => `<a href="#/equipo/${e.id}/${k}" class="${path === `#/equipo/${e.id}/${k}` ? 'on' : ''}">${t}</a>`).join('')}</div>`;
        }).join('')}
        ${!eqs.length ? '<div class="small muted" style="padding:6px 12px">Creá tu primer equipo en <a href="#/club">Ajustes del club</a>.</div>' : ''}
      </nav>
      <div class="side-foot">${usuarioHTML()}</div>`;
  }
  function cuentaModal() {
    U.modal({ titulo: DB.session.nombre, sub: `${rolTxt()}, ${DB.club.nombre || ''}`, ancho: 420,
      html: `<div class="card flush list">${App.temaHTML()}${Metas.instalarHTML()}</div><button class="btn block mt" data-logout>${ICON.logout} Cerrar sesión</button>`,
      onMount: (el, close) => { $('[data-logout]', el).onclick = () => { close(); App.logout(); }; } });
  }
  // Celular: todo lo que no entra en la barra de abajo
  VIEWS.mas = (host) => {
    const main = vista(host);
    main.innerHTML = `<div class="page-head"><h1>Más</h1></div><div class="pila">
      ${secciones().map(([t, l]) => `<div class="card"><h3>${t}</h3><div class="tiles tiles-mas mt-s">${l.map(([h, ic, n, b]) => `<a class="tile con-badge" href="${h}">${ic}${n}${b ? `<span class="badge">${b}</span>` : ''}</a>`).join('')}</div></div>`).join('')}
      ${Logic.equipos().length ? `<div class="card"><h3>Por equipo</h3><div class="filas mt-s">${Logic.equipos().map((e) => `<div class="fila"><span class="punto" style="--c:${e.color}"></span><b class="grow">${esc(e.nombre)}</b><select class="input" style="width:auto;max-width:170px" data-ir-eq="${e.id}" aria-label="Ver ${esc(e.nombre)}"><option value="">Ver…</option>${SUB_EQ.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></div>`).join('')}</div></div>` : ''}
      ${usuarioHTML()}</div>`;
    $$('[data-ir-eq]', main).forEach((x) => { x.onchange = () => { if (x.value) location.hash = `#/equipo/${x.dataset.irEq}/${x.value}`; }; });
  };

  function montar(root, path) {
    if (!$('.coach', root)) {
      root.innerHTML = `<div class="coach">
        <aside class="side"></aside>
        <div>
          <main class="main"></main>
        </div>
        <nav class="tabbar coach-tabbar">
          <a href="#/panel" data-ctab="panel">${ICON.grid}<span>Hoy</span></a>
          <a href="#/calendario" data-ctab="calendario">${ICON.cal}<span>Calendario</span></a>
          <a href="#" role="button" data-ctab="programar" class="center"><span class="ic">${ICON.plus}</span><span>Programar</span></a>
          <a href="#/remeros" data-ctab="remeros">${ICON.users}<span>Remeros</span></a>
          <a href="#/mas" data-ctab="mas">${ICON.menu}<span>Más</span></a>
        </nav></div>`;
      const shell = $('.coach', root);
      U.on(shell, 'click', '[data-team]', (e, b) => {
        const id = b.dataset.team;
        if (st.abiertos.has(id)) st.abiertos.delete(id); else st.abiertos.add(id);
        $('.side', shell).innerHTML = sidebar(location.hash || '#/panel');
      });
      U.on(shell, 'click', '[data-cuenta]', cuentaModal);
      U.on(shell, 'click', '[data-ctab=programar]', (e) => { e.preventDefault(); programarModal({ fecha: U.hoy() }); });
    }
    const shell = $('.coach', root);
    $('.side', root).innerHTML = sidebar(path);
    // Barra inferior (celular)
    const tab = path.startsWith('#/calendario') ? 'calendario' : path.startsWith('#/remeros') ? 'remeros' : path.startsWith('#/panel') ? 'panel' : 'mas';
    U.$$('[data-ctab]', shell).forEach((a) => a.classList.toggle('on', a.dataset.ctab === tab));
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
  function vista(host) { const v = document.createElement('div'); v.className = 'view'; host.replaceChildren(v); queueMicrotask(() => ponerBuscar(v)); return v; }
  // "Buscar" va arriba a la derecha en todas las pantallas
  function ponerBuscar(v) {
    const h = $('.page-head', v);
    if (!h || $('[data-buscar]', h)) return;
    let r = h.children.length > 1 ? h.lastElementChild : null;
    if (!r || !r.classList.contains('row')) { const n = document.createElement('div'); n.className = 'row gap wrap'; if (r) n.append(r); h.append(n); r = n; }
    r.insertAdjacentHTML('afterbegin', `<button class="buscar-btn" data-buscar aria-label="Buscar">${ICON.search}<span>Buscar</span><kbd>Ctrl K</kbd></button>`);
  }

  /* ---------------- Panel general ---------------- */
  // "en 4 h", "terminó hace 2 h"… para los entrenos de hoy
  function cuandoHoy(e) {
    if (e.fecha !== U.hoy() || !e.hora) return e.fecha < U.hoy() ? 'terminó' : '';
    const m = (h) => { const [a, b] = h.split(':').map(Number); return a * 60 + b; }, n = new Date(), ya = n.getHours() * 60 + n.getMinutes();
    const ini = m(e.hora), fin = e.horaFin ? m(e.horaFin) : ini + 90, f = ini - ya;
    return f > 60 ? `en ${Math.round(f / 60)} h` : f > 0 ? `en ${f} min` : ya < fin ? 'ahora' : 'terminó';
  }
  const horaCorta = (h) => (h || '').replace(/^0/, '');
  function filaHoy(e) {
    const ra = Logic.anotaronEntreno(e), pide = e.anota && e.anota.length;
    const bs = e.tipo === 'agua' ? Logic.botesArmados(e) : [], lug = bs.reduce((a, b) => a + b.asientos.length, 0), ocu = bs.reduce((a, b) => a + b.asientos.filter(Boolean).length, 0);
    return `<div class="hoy-item"><div class="hoy-f sess-row" data-entreno="${e.id}" role="button" tabindex="0"><div class="h"><b>${esc(horaCorta(e.hora)) || '—'}</b><span>${cuandoHoy(e)}</span></div>
        <div style="min-width:0"><div class="t">${esc(e.titulo || (Logic.TIPOS[e.tipo] || {}).nombre)}</div><div class="muted">${esc(Logic.eqDeEntreno(e).nombre)}${e.esTest ? ', test' : ''}${ra.aus ? `, ${ra.aus} no ${ra.aus > 1 ? 'fueron' : 'fue'}` : ''}</div></div>
        ${Charts.trabajo(e, { mini: true }) || '<span></span>'}${pide ? Charts.anillo(ra.anot, ra.total) : '<span></span>'}${ICON.right}</div>
      ${e.tipo === 'agua' ? `<div class="hoy-pie"><button class="btn sm" data-botes="${e.id}">${ICON.boat} ${bs.length ? `Botes armados, ${ocu} de ${lug} lugares` : 'Armar botes'}</button></div>` : ''}</div>`;
  }

  function pendientes() {
    const out = [];
    const nf = Fotos.todas().length;
    if (nf) out.push({ i: 'camera', t: `${nf} foto${nf > 1 ? 's' : ''} para revisar`, s: 'La IA lee los datos y vos los confirmás', act: 'data-go="#/fotos"', b: 'Revisar' });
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
    const evsDia = (d) => Logic.eventosOrden().filter((ev) => d >= ev.fecha && d <= (ev.fechaFin || ev.fecha));
    const eqs = Logic.equipos();
    const pend = pendientes();
    const prox = Logic.eventosOrden().find((e) => (e.fechaFin || e.fecha) >= hoy);
    // carga: media del "coste" (1-10) de la semana por equipo
    const carga = eqs.map((eq) => {
      const ids = new Set(Logic.deportistasDe(eq.id).map((d) => d.id));
      const cs = DB.where('resultados', (r) => ids.has(r.deportistaId) && r.fecha >= semana[0] && r.fecha <= semana[6] && r.coste).map((r) => r.coste);
      return { eq, v: U.promedio(cs), n: cs.length };
    });

    // Resumen de la semana, contra los mismos días de la semana anterior
    const hasta = enSemana ? hoy : semana[6], tramo = (d0, d1) => DB.where('resultados', (r) => r.fecha >= d0 && r.fecha <= d1);
    const esta = tramo(semana[0], hasta), antes = tramo(U.addDias(semana[0], -7), U.addDias(hasta, -7));
    const km = (l) => l.reduce((n, r) => n + (r.metros || 0), 0), activos = Logic.deportistasDe();
    const gente = (l) => { const ids = new Set(l.map((r) => r.deportistaId)); return activos.filter((d) => ids.has(d.id)).length; };
    const esf = (l) => U.promedio(l.map((r) => r.coste).filter(Boolean));
    const dif = (a, b) => { if (!b) return '<small>sin datos de la semana anterior</small>'; const p = Math.round(((a - b) / b) * 100); return `<small title="Comparado con los mismos días de la semana anterior"><b>${p > 0 ? '+' : p < 0 ? '−' : ''}${Math.abs(p)} %</b> contra la semana anterior</small>`; };
    const cifraSem = (ic, t, v, pie) => `<div class="dato"><span class="dato-t">${ICON[ic]} ${t}</span><b class="dato-v">${v}</b>${pie}</div>`;
    const resumenHTML = `<div class="datos-sem">${[
      cifraSem('users', 'Anotaron', `${gente(esta)}<i>de ${activos.length}</i>`, `<small title="Comparado con los mismos días de la semana anterior">${antes.length ? `<b>${gente(antes)}</b> la semana anterior` : 'atletas esta semana'}</small>`),
      cifraSem('ergo', 'Distancia', U.fmtKm(km(esta)).replace(/ (k?m)$/, '<i>$1</i>'), dif(km(esta), km(antes))),
      cifraSem('edit', 'Trabajos', esta.length, dif(esta.length, antes.length)),
      cifraSem('flame', 'Esfuerzo', esf(esta) ? `${esf(esta).toFixed(1).replace('.', ',')}<i>de 10</i>` : '—', `<small>${esf(antes) ? `<b>${esf(antes).toFixed(1).replace('.', ',')}</b> la semana anterior` : 'promedio que anotan'}</small>`),
    ].join('')}</div>`;
    const maxCarga = Math.max(0, ...carga.map((c) => c.v || 0));
    const conv = prox ? Logic.confirmaciones(prox) : null;
    const largo = U.fechaLarga(dia), icoPend = { 'sin equipo': 'users', usuario: 'inbox', solicitud: 'inbox', 'sin anotar': 'edit', empeorando: 'chart', carga: 'flame', agua: 'boat', hangar: 'alert' };
    const ico = (p) => ICON[p.i || icoPend[Object.keys(icoPend).find((k) => p.t.includes(k))] || 'alert'];
    const semT = `${U.parse(semana[0]).getDate()}${U.parse(semana[0]).getMonth() === U.parse(semana[6]).getMonth() ? '' : ' ' + U.MESES_CORTO[U.parse(semana[0]).getMonth()]} al ${U.fechaCorta(semana[6])}`;
    const verEnt = (d) => Logic.entrenosDia(d).filter((e) => !st.pnEq || Logic.entrenoDeEquipo(e, st.pnEq));
    main.innerHTML = `
      <div class="page-head"><h1>${largo[0].toUpperCase()}${largo.slice(1)}</h1>
        <div class="row gap wrap"><button class="btn primary solo-pc" data-programar>${ICON.plus} Programar entreno</button></div></div>
      ${Metas.avisosCoachHTML()}
      ${resumenHTML}
      <div class="grilla-panel">
        <div class="card"><div class="row between"><h2>${enSemana ? 'Hoy' : U.DIAS[U.diaSemana(dia)]}</h2><span class="muted">${entHoy.length ? `${entHoy.length} entreno${entHoy.length > 1 ? 's' : ''}` : ''}</span></div>
          ${entHoy.map(filaHoy).join('') || `<div class="empty mt">${ICON.cal}<b>No hay nada programado</b>Armá el entreno y les aparece a todos en la app.<div class="mt"><button class="btn navy" data-programar="${dia}">Programar uno</button></div></div>`}</div>
        <div class="pila">
          <div class="card grow carga-sem"><h2>Carga de la semana</h2><div class="small muted mt-s">El esfuerzo promedio, de 1 a 10, que anotan los atletas.</div>
            ${carga.map((c) => `<div class="row gap mt"><span class="ellipsis" style="width:94px;flex:none">${esc(c.eq.nombre)}</span><div class="grow"><div style="height:16px;border-radius:8px;min-width:4px;width:${(c.v || 0) * 10}%;background:${c.v && c.v === maxCarga && c.v >= 7 ? 'var(--accion)' : 'var(--barra2)'}"></div></div><b style="width:30px;text-align:right">${c.v ? c.v.toFixed(1).replace('.', ',') : '—'}</b></div>`).join('') || '<div class="muted mt">Todavía no hay equipos.</div>'}</div>
          ${WrappedCoach.bannerHTML()}
        </div>
        <div class="card ancha"><div class="row between gap wrap mb"><div class="row gap wrap"><h2>Semana del ${semT}</h2></div>
            <div class="row gap-s wrap">${eqs.length > 1 ? `<select class="input" data-pn-eq style="width:auto" aria-label="Equipo"><option value="">Todos los equipos</option>${eqs.map((q) => `<option value="${q.id}" ${st.pnEq === q.id ? 'selected' : ''}>${esc(q.nombre)}</option>`).join('')}</select>` : ''}
              <button class="btn" data-copiar>Copiar a la semana siguiente</button>${enSemana ? '' : '<button class="btn" data-sem="0">Hoy</button>'}<button class="icon-btn" data-sem="-1" aria-label="Semana anterior">${ICON.left}</button><button class="icon-btn" data-sem="1" aria-label="Semana siguiente">${ICON.right}</button></div></div>
          <div class="tablero">${semana.map((d) => `<div class="d ${d === hoy ? 'hoy' : ''}" data-soltar="${d}"><div class="dh"><span>${U.DIAS[U.diaSemana(d)].slice(0, 3)}</span><b>${U.parse(d).getDate()}</b></div>
              ${evsDia(d).map((ev) => `<button class="ficha ev" data-go="#/eventos"><b>${esc(ev.nombre)}</b></button>`).join('')}
              ${verEnt(d).map((e) => { const z = Logic.infoCategoria(e.categoria); return `<div class="ficha ev-ent" data-entreno="${e.id}" role="button" tabindex="0" draggable="true" data-arrastrar="${e.id}" title="Arrastralo a otro día para moverlo"><span class="r"><span>${esc(horaCorta(e.hora))}</span><span class="${e.esTest ? 'rombo' : 'punto'}" style="${e.esTest ? 'background:var(--accion)' : `--c:${z.color}`}" title="${e.esTest ? 'Test' : z.nombre}"></span></span><b>${esc(e.titulo || (Logic.TIPOS[e.tipo] || {}).nombre)}</b>${Charts.trabajo(e, { mini: true, alto: 20 })}<small>${esc(Logic.eqDeEntreno(e).nombre)}</small></div>`; }).join('')}
              <button class="mas-dia" data-programar="${d}" aria-label="Programar el ${U.fechaLarga(d)}">${ICON.plus}</button></div>`).join('')}</div></div>
        <div class="card"><div class="row between"><h2>Para resolver</h2>${pend.length ? `<span class="badge">${pend.length}</span>` : ''}</div>
          ${pend.length ? `<div class="filas mt-s">${pend.map((x) => `<div class="fila">${ico(x)}<div class="grow" style="min-width:0"><b>${esc(x.t)}</b><div class="sub">${esc(x.s)}</div></div><button class="btn sm" ${x.act}>${x.b || 'Ver'}</button></div>`).join('')}</div>` : `<div class="empty mt">${ICON.check}<b>Todo al día</b>No hay nada pendiente.</div>`}</div>
        <div class="card"><h2>Próximo evento</h2>${prox ? `<div class="titulo-xl mt" style="font-size:30px">${esc(prox.nombre)}</div><div class="muted mt-s">${prox.fechaFin && prox.fechaFin !== prox.fecha ? `${U.parse(prox.fecha).getDate()} al ${U.fechaCorta(prox.fechaFin)}` : U.fechaCorta(prox.fecha)}${U.cuando(prox.fecha) !== U.fechaCorta(prox.fecha) ? `, ${esc(U.cuando(prox.fecha))}` : ''}${prox.lugar ? `, ${esc(prox.lugar)}` : ''}</div>
          ${conv.total ? `<div class="cifras mt"><div><b>${conv.total}</b><span>convocados</span></div><div><b>${conv.van}</b><span>confirmaron</span></div><div><b>${conv.no}</b><span>no pueden</span></div></div>` : '<div class="mt muted">Todavía no hay convocados.</div>'}
          <button class="btn block mt" data-go="#/eventos">${conv.total ? 'Ver convocatoria' : 'Ver evento'}</button>` : `<div class="empty mt">${ICON.flag}<b>Sin eventos</b>Cargá la próxima regata y convocá a tu equipo.<div class="mt"><button class="btn" data-go="#/eventos">Ir a Eventos</button></div></div>`}</div>
      </div>`;
    { const q = $('[data-pn-eq]', main); if (q) q.onchange = () => { st.pnEq = q.value; VIEWS.panel(host); }; }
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
      if (!t || !main.contains(t) || e.target.closest('[data-botes]')) return;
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
    return `<div class="row gap-s bloque mb-s wrap">
      <input class="input" name="reps" style="width:64px" inputmode="numeric" value="${b.reps}" title="Repeticiones">
      <span class="muted">×</span>
      <input class="input" name="valor" style="width:90px" inputmode="decimal" value="${val}" title="Distancia o duración">
      <select class="input" name="btipo" style="width:96px"><option value="dist" ${b.tipo === 'dist' ? 'selected' : ''}>metros</option><option value="tiempo" ${b.tipo === 'tiempo' ? 'selected' : ''}>minutos</option></select>
      <span class="muted small">pausa</span>
      <input class="input" name="descanso" style="width:70px" inputmode="decimal" value="${desc}" placeholder="min" title="Descanso (minutos)" aria-label="Pausa en minutos">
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
    return `<div class="field"><label>El trabajo</label><div data-barras class="mb"></div>
      <div data-bloques>${(bloques && bloques.length ? bloques : []).map(bloqueFila).join('')}</div>
      <div class="row gap"><button type="button" class="btn sm" data-add-bloque>${ICON.plus} Añadir bloque</button><span class="small muted" data-desc></span></div>
      <div class="hint">Por ejemplo 8 × 500 metros con 2 minutos de pausa. Para gimnasio podés dejarlo vacío.</div></div>`;
  }
  function bindBloques(el) {
    const cont = $('[data-bloques]', el);
    const desc = () => { const b = leerBloques(el); $('[data-desc]', el).textContent = b.length ? `Unos ${U.fmtM(U.metrosEstimados(b))}` : '';
      const z = $('[name=categoria]:checked', el), t = $('[name=esTest]', el); $('[data-barras]', el).innerHTML = Charts.trabajo({ bloques: b, categoria: z && z.value, esTest: t && t.checked }, { alto: 58 }); };
    el.addEventListener('change', (e) => { if (['categoria', 'esTest', 'plantillaId'].includes(e.target.name)) setTimeout(desc); });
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
    const rit = (v) => (v ? U.fmtTiempo(v, v % 1 ? 1 : 0) : '');
    const html = `<form class="prog-form"><div class="prog-cols"><div>
      <div class="field"><label>Plantilla</label><select name="plantillaId"><option value="">Sin plantilla</option>${pls.map((p) => `<option value="${p.id}" ${base.plantillaId === p.id ? 'selected' : ''}>${esc(p.nombre)}</option>`).join('')}</select></div>
      <div class="prog-fecha"><div class="field"><label>Fecha</label><input type="date" name="fecha" required value="${esc((e && e.fecha) || opts.fecha || U.hoy())}"></div><div class="field"><label>Empieza</label><input type="time" name="hora" value="${esc(base.hora || '16:00')}"></div><div class="field"><label>Termina</label><input type="time" name="horaFin" value="${esc(base.horaFin || '18:00')}"></div></div>
      <div class="form-grid"><div class="field"><label>Título</label><input name="titulo" required value="${esc(base.titulo || '')}" placeholder="8 × 500 m"></div>
        <div class="field"><label>Tipo</label><select name="tipo">${Object.entries(Logic.TIPOS).map(([k, t]) => `<option value="${k}" ${base.tipo === k ? 'selected' : ''}>${t.nombre}</option>`).join('')}</select></div></div>
      <div class="field"><label>Para quién</label><div class="row gap-s wrap chips-eq">${eqs.length > 1 ? `<label class="check chip"><input type="checkbox" data-todos-eq ${todosSel ? 'checked' : ''}>Todos</label>` : ''}${eqs.map((q) => `<label class="check chip"><input type="checkbox" name="equipos" data-multi value="${q.id}" ${todosSel || eqSel.includes(q.id) ? 'checked' : ''}>${esc(q.nombre)}</label>`).join('')}</div><div class="hint">Es solo para ordenar: puede ir cualquiera del club.</div></div>
      ${bloquesHTML(base.bloques)}
      <div class="small muted mb ${base.tipo === 'agua' ? '' : 'hidden'}" data-botes-wrap>Quién va en cada bote se elige después, en <b>Armar botes</b>.</div>
      <div class="field" data-ritmo-wrap><label>Ritmo objetivo, <span data-ritmo-u>por 500 m</span> (opcional)</label><div class="row gap-s"><input class="input" name="rit_de" inputmode="decimal" style="max-width:110px" placeholder="2:02" aria-label="Ritmo desde" value="${rit(base.ritmo && base.ritmo.de)}"><span class="muted">a</span><input class="input" name="rit_a" inputmode="decimal" style="max-width:110px" placeholder="2:04" aria-label="Ritmo hasta" value="${rit(base.ritmo && base.ritmo.a)}"></div><div class="hint">Lo ven en el entreno y después se compara con lo que hicieron.</div></div>
      <div class="field"><label>Indicaciones</label><textarea name="notas" placeholder="Entrada en calor, técnica, pulso…">${esc(base.notas || '')}</textarea></div>
      </div><div>
      <div class="field"><label>Zona</label>${Registro.zonaPicker(base.categoria)}<div class="hint">Con <b>Auto</b> la app la detecta por las paladas y el título.</div></div>
      <div class="card filas" style="padding:4px 16px;margin-bottom:16px"><label class="check sw fila"><span class="grow">Es un test</span><input type="checkbox" name="esTest" ${base.esTest ? 'checked' : ''}></label><label class="check sw fila"><span class="grow">Pedir un comentario</span><input type="checkbox" name="conComentario" ${base.conComentario ? 'checked' : ''}></label></div>
      ${e ? '' : `<div class="field"><label>Repetir cada semana hasta (opcional)</label><input type="date" name="repetir"></div>`}
      ${anotaHTML(base.anota || [])}
      <div class="lbl mb-s">Así lo ve el atleta</div><div class="card" data-previa></div>
      </div></div>
      <div class="row gap end mt wrap"><button type="button" class="btn ghost" data-close>Cancelar</button><button type="button" class="btn" data-como-pl>Guardar como plantilla</button><button class="btn primary">${e ? 'Guardar cambios' : 'Programar'}</button></div>
    </form>`;
    U.modal({
      titulo: e ? 'Editar entreno' : 'Programar entreno', ancho: 1020, html,
      onMount: (el, close) => {
        bindBloques(el);
        const form = $('form', el);
        // Ritmo escrito al revés (2:04 a 2:02) se da vuelta
        const leerRitmo = (f) => { const l = [U.leerTiempo(f.rit_de), U.leerTiempo(f.rit_a)].filter((x) => x > 0).sort((a, b) => a - b); return l.length && f.tipo !== 'gimnasio' ? { de: l[0], a: l[1] || l[0] } : null; };
        const previa = () => {
          const f = U.formData(form), x = { titulo: f.titulo, tipo: f.tipo, bloques: leerBloques(el), categoria: f.categoria, esTest: f.esTest, ritmo: leerRitmo(f) }, z = Logic.normZona(f.categoria);
          $('[data-previa]', el).innerHTML = `<div class="row between"><span class="small">${f.fecha ? esc(U.cuando(f.fecha)) : ''}, ${esc(f.hora || '')}</span>${z ? `<span class="cat-tag" style="--c:${Logic.CATEGORIAS[z].color}">${Logic.CATEGORIAS[z].nombre}</span>` : ''}</div><h2 class="mt-s">${esc(f.titulo || U.descBloques(x.bloques) || 'Sin título')}</h2><div class="mt-s">${Charts.trabajo(x, { alto: 44 })}</div><div class="cifras mt-s">${Logic.cifrasEntreno(x).map((c) => `<div><b style="font-size:16px">${esc(c.v)}</b><span>${esc(c.t)}</span></div>`).join('')}</div>${f.notas ? `<div class="small muted mt-s">${esc(f.notas)}</div>` : ''}`;
        };
        form.addEventListener('input', previa); form.addEventListener('change', () => setTimeout(previa)); el.addEventListener('click', () => setTimeout(previa));
        $('[data-como-pl]', el).onclick = () => {
          const f = U.formData(form), bloques = leerBloques(el);
          DB.put('plantillas', { nombre: (f.titulo || '').trim() || U.descBloques(bloques) || 'Sin nombre', tipo: f.tipo, bloques, notas: f.notas, anota: f.anota || [], esTest: f.esTest, conComentario: f.conComentario, categoria: f.categoria || null, ritmo: leerRitmo(f) });
          U.toast('Guardado en Plantillas', 'ok');
        };
        const verBotes = () => { const t = $('[name=tipo]', el).value; $('[data-botes-wrap]', el).classList.toggle('hidden', t !== 'agua'); $('[data-ritmo-wrap]', el).classList.toggle('hidden', t === 'gimnasio' || t === 'otro'); $('[data-ritmo-u]', el).textContent = Logic.porKm(t) ? 'por km' : 'por 500 m'; };
        verBotes(); previa();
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
          $('[name=rit_de]', el).value = rit(p.ritmo && p.ritmo.de); $('[name=rit_a]', el).value = rit(p.ritmo && p.ritmo.a);
          $('[name=conComentario]', el).checked = !!p.conComentario;
          $$('[name=anota]', el).forEach((c) => { c.checked = (p.anota || []).includes(c.value); });
          $('[data-bloques]', el).innerHTML = (p.bloques || []).map(bloqueFila).join('');
          $('[data-bloques]', el).dispatchEvent(new Event('input'));
        };
        $('form', el).onsubmit = (ev) => {
          ev.preventDefault();
          const f = U.formData(ev.target);
          const bloques = leerBloques(el);
          const datos = { fecha: f.fecha, hora: f.hora, horaFin: f.horaFin, plantillaId: f.plantillaId || null, titulo: f.titulo.trim() || U.descBloques(bloques), tipo: f.tipo, bloques, notas: f.notas, anota: f.anota || [], esTest: f.esTest, conComentario: f.conComentario, categoria: f.categoria || null, ritmo: leerRitmo(f) };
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
    const km = Logic.porKm(e.tipo), agua = e.tipo === 'agua', edita = Logic.puede('put', 'entrenos', e);
    const media = (k) => U.promedio(conR.map((f) => f.r[k]).filter(Boolean));
    const coste = U.promedio(filas.map((f) => f.r && f.r.coste).filter(Boolean)), prom = media('parcial');
    // Los que faltan: solo los del equipo del entreno (los demás pueden ir, pero no se los espera)
    const eqIds = Logic.equiposEntreno(e), esperados = new Set(Logic.deportistasDe(eqIds.length ? eqIds : null).map((d) => d.id));
    const faltan = sinR.filter((f) => !f.r && esperados.has(f.d.id)), otros = sinR.filter((f) => !f.r && !esperados.has(f.d.id)), raros = sinR.filter((f) => f.r);
    const fotoDe = (d) => Fotos.todas().find((x) => x.deportistaId === d.id && x.entrenoId === e.id);
    const s1 = (n) => n.toFixed(1).replace('.', ',');
    const fila = ({ d, r }, i) => {
      // Cada serie contra el promedio de esa persona: la mejor en verde, 2 s o más por encima en naranja
      const ps = r.series.map((x) => x.parcial), hay = ps.filter(Boolean), pm = U.promedio(hay), mj = hay.length ? Math.min(...hay) : null, caida = hay.length > 1 ? hay[hay.length - 1] - hay[0] : null;
      return `<tr><td class="num"><b>${i == null ? '' : i + 1}</b></td><td><b>${esc(d.nombre)}</b> ${Registro.botonZona(r)}${r.comentario ? `<div class="xs muted">“${esc(r.comentario)}”</div>` : ''}<div class="xs muted">${esc(Logic.quienAnoto(r))}${r.incompleto ? ', no lo terminó' : ''}</div></td>
        ${agua ? `<td class="small">${esc(Logic.boteTxt(r) || '—')}</td>` : ''}
        ${Array.from({ length: nSeries }, (_, k) => { const p = ps[k]; return `<td class="r num ${p && hay.length > 1 && p === mj ? 'green' : p && pm && p - pm >= 2 ? 'red' : ''}">${p ? U.fmtTiempo(p) : ''}</td>`; }).join('')}
        <td class="r num ${caida >= 2 ? 'red' : caida != null && caida <= -1 ? 'green' : ''}">${caida == null ? '' : `${caida > 0 ? '+' : caida < 0 ? '−' : ''}${s1(Math.abs(caida))}`}</td>
        <td class="r num"><b>${U.fmtTiempo(r.parcial)}</b></td><td class="r num">${agua ? (r.parcial ? Prono.pctTxt((Prono.de(r) || {}).pct) : '') : r.vatios || ''}</td><td class="r num">${r.spm ? Math.round(r.spm) : ''}</td><td class="r num">${r.ppm || ''}</td>
        <td class="r num ${r.coste >= 8 ? 'red' : ''}">${r.coste ?? ''}</td><td class="r"><button class="btn sm" data-anotar="${d.id}">Ver</button></td></tr>`;
    };
    const tabla = (l, conPos) => `<div class="table-wrap"><table class="t series-t"><thead><tr><th></th><th>Atleta</th>${agua ? '<th>Bote</th>' : ''}${Array.from({ length: nSeries }, (_, i) => `<th class="r">Serie ${i + 1}</th>`).join('')}<th class="r" title="La última serie menos la primera">Caída</th><th class="r">${Logic.etqRitmo(e.tipo)}</th><th class="r">${agua ? 'Prono' : 'Vatios'}</th><th class="r">Paladas</th><th class="r">Pulso</th><th class="r" title="Esfuerzo, de 1 a 10">Esf.</th><th></th></tr></thead><tbody>${l.map((f, i) => fila(f, conPos ? i : null)).join('')}</tbody></table></div>`;
    const grupos = Logic.porSexo(conR.filter((f) => !f.r.incompleto)), noTerm = [...conR.filter((f) => f.r.incompleto), ...raros];
    const faltaFila = (d) => { const a = ausDe(d), ft = !a && fotoDe(d); return `<div class="fila"><span class="avatar">${U.iniciales(d.nombre)}</span><div class="grow" style="min-width:0"><b>${esc(d.nombre)}</b><div class="sub">${a ? `No fue${Logic.txtAusencia(a) ? `: ${esc(Logic.txtAusencia(a))}` : ''}` : ft ? 'Mandó una foto, falta revisarla' : 'Todavía no anotó'}</div></div><button class="btn sm ghost" data-ausente="${d.id}">${a ? 'Cambiar' : 'No fue'}</button>${ft ? '<button class="btn sm" data-a="fotos">Ver foto</button>' : a ? '' : `<button class="btn sm" data-anotar="${d.id}">Anotar</button>`}</div>`; };
    // Dónde quedó cada uno respecto del ritmo que se pidió
    const objetivo = () => {
      const l = conR.filter((f) => !f.r.incompleto); if (!e.ritmo || !e.ritmo.de || !l.length) return '';
      const vs = [e.ritmo.de, e.ritmo.a, ...l.map((f) => f.r.parcial)], a = Math.min(...vs) - 1, b = Math.max(...vs) + 1, x = (v) => ((v - a) / (b - a)) * 100;
      return `<div class="card mt"><h3>Ritmo contra el objetivo</h3><div class="small muted mb">La franja es lo que pediste, ${esc(Logic.ritmoTxt(e.ritmo))}. Más a la izquierda, más rápido.</div>${l.map((f) => { const v = f.r.parcial, d = v > e.ritmo.a ? v - e.ritmo.a : v < e.ritmo.de ? v - e.ritmo.de : 0; return `<div class="dotp"><span class="ellipsis">${esc(f.d.nombre)}</span><div><i style="left:${x(e.ritmo.de)}%;width:${Math.max(1.5, x(e.ritmo.a) - x(e.ritmo.de))}%"></i><b style="left:${x(v)}%;${d > 0 ? 'background:var(--accion)' : ''}"></b></div><span class="small">${d ? `${d > 0 ? '+' : '−'}${s1(Math.abs(d))} s` : 'cumplió'}</span></div>`; }).join('')}</div>`;
    };
    const z = Logic.normZona(e.categoria);
    const html = `
      <div class="row gap-s wrap mb">${edita ? `<button class="btn sm" data-a="editar">${ICON.edit} Editar</button>` : ''}<button class="btn sm" data-a="duplicar">Duplicar</button>${agua ? `<button class="btn sm" data-a="botes">${ICON.boat} Armar botes</button>` : ''}${Graficos.hayEntreno(e) ? `<button class="btn sm" data-a="graficos">${ICON.chart} Gráficos y datos</button>` : ''}${Logic.puede('del', 'entrenos', e) ? `<button class="btn sm danger" data-a="borrar">${ICON.trash} Borrar</button>` : ''}</div>
      <div class="card resumen">${Charts.trabajo(e, { alto: 48 })}<div class="cifras"><div><b>${ra.anot} de ${ra.total}</b><span>anotaron</span></div>${prom ? `<div><b>${U.fmtTiempo(prom)}</b><span>promedio</span></div>` : ''}${coste ? `<div><b>${s1(coste)}</b><span>esfuerzo</span></div>` : ''}${e.ritmo && e.ritmo.de ? `<div><b>${esc(Logic.ritmoTxt(e.ritmo))}</b><span>objetivo</span></div>` : ''}</div>
        ${edita ? `<button class="btn sm" data-a="zona">${z ? `<span class="punto" style="--c:${Logic.CATEGORIAS[z].color}"></span> ${Logic.CATEGORIAS[z].nombre}, ${esc(Logic.CATEGORIAS[z].desc.toLowerCase())}` : 'Elegir zona'} ${ICON.down}</button>` : z ? Registro.tagCategoria({ categoria: z, tipo: e.tipo, catEntrenador: true }) : ''}</div>
      ${e.notas || U.descBloques(e.bloques) !== e.titulo ? `<div class="muted small mt" style="padding:0 6px">${esc([U.descBloques(e.bloques) === e.titulo ? '' : U.descBloques(e.bloques), e.notas].filter(Boolean).join('. '))}</div>` : ''}
      ${agua && Logic.botesArmados(e).length ? `<div class="grid2 mt" style="gap:10px">${Logic.botesArmados(e).map((x) => `<div class="card"><div class="row between"><b>${esc(x.barco ? x.barco.nombre : x.nombre)}</b><span class="tag">${esc(x.clase)}${x.barco ? '' : ', sin bote'}</span></div>${Charts.casco(x.clase, x.asientos.map((d) => (d ? Logic.nombreDep(d) : null)))}<div class="small muted">${x.asientos.map((d, i) => `${Logic.nombreAsiento(x.clase, i)}: ${d ? esc(Logic.nombreDep(d)) : 'vacío'}`).join(', ')}</div></div>`).join('')}</div>` : ''}
      ${grupos.map((g) => `<div class="card mt"><div class="row between mb-s"><h3>${g.t}</h3><span class="muted">${g.l.length}</span></div>${tabla(g.l, true)}</div>`).join('')}
      ${noTerm.length ? `<div class="card mt"><h3 class="mb-s">Sin terminar o sin ritmo</h3>${tabla(noTerm, false)}</div>` : ''}
      ${nSeries > 1 ? `<div class="small muted mt-s" style="padding:0 6px">En verde, la mejor serie de cada uno. En naranja, las que quedaron 2 segundos o más por encima de su promedio.</div>` : ''}
      ${objetivo()}
      ${faltan.length ? `<div class="card mt"><div class="row between gap"><h3>Faltan ${faltan.length}</h3>${e.fecha <= U.hoy() && faltan.some((f) => !ausDe(f.d)) ? '<button class="btn sm navy" data-a="recordar">Recordar</button>' : ''}</div><div class="filas mt-s">${faltan.map((f) => faltaFila(f.d)).join('')}</div></div>` : ''}
      ${otros.length ? `<details class="plegable card mt"><summary><span class="grow">Anotar a alguien de otro equipo</span><span class="muted">${otros.length}</span></summary><div class="filas mt-s">${otros.map((f) => faltaFila(f.d)).join('')}</div></details>` : ''}`;
    U.modal({
      titulo: e.titulo || 'Entreno', sub: `${U.fechaLarga(e.fecha)}${e.hora ? `, ${e.hora}` : ''}, ${eq.nombre}${e.esTest ? ', test' : ''}`, ancho: 1080, html,
      onMount: (el, close) => {
        const reabrir = () => { close(); entrenoModal(id, refrescar); if (refrescar) refrescar(); };
        U.on(el, 'click', '[data-a]', async (ev, b) => {
          const a = b.dataset.a;
          if (a === 'graficos') Graficos.entreno(e);
          if (a === 'fotos') { close(); location.hash = '#/fotos'; }
          if (a === 'recordar') {
            const para = faltan.filter((f) => !ausDe(f.d)).map((f) => f.d.id);
            DB.put('avisos', { tipo: 'anotar', entrenoId: e.id, fecha: e.fecha, para, texto: `Te falta anotar «${e.titulo || 'el entreno'}» del ${U.fechaCorta(e.fecha)}.`, creado: new Date().toISOString(), autor: DB.session.nombre });
            b.disabled = true; U.toast(`Recordatorio enviado a ${para.length}`, 'ok');
          }
          if (a === 'zona') Registro.zonaModal({ entreno: e, onOk: reabrir });
          if (a === 'botes') { close(); botesModal(id, refrescar); }
          if (a === 'editar') { close(); programarModal({ entreno: e, onOk: refrescar }); }
          if (a === 'duplicar') { close(); const { id: _i, actualizado, fecha, ...resto } = e; programarModal({ base: resto, fecha: U.addDias(fecha, 7), equipos: Logic.equiposEntreno(e), onOk: refrescar }); }
          if (a === 'borrar') {
            if (!(await U.confirmar('¿Borrar este entreno? Los resultados ya anotados se conservan como sesiones libres.', { ok: 'Borrar', peligro: true }))) return;
            const suyos = DB.where('resultados', (x) => x.entrenoId === id && Logic.puede('put', 'resultados', x));
            DB.del('entrenos', id);
            suyos.forEach((x) => DB.put('resultados', { ...x, entrenoId: null }));
            close(); if (refrescar) refrescar();
            U.toast('Entreno borrado', 'ok', { txt: 'Deshacer', fn: () => { const { actualizado, ...x } = e; DB.put('entrenos', x); suyos.forEach((r) => { const y = DB.get('resultados', r.id); if (y) DB.put('resultados', { ...y, entrenoId: id }); }); (refrescar || rerender)(); } });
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
    const hoy = U.hoy();
    const sel = st.calSel;

    main.innerHTML = `
      <div class="page-head"><h1>${U.mesTitulo(y, m - 1)}</h1>
        <div class="row gap wrap"><button class="btn primary solo-pc" data-programar="${sel}">${ICON.plus} Programar</button></div></div>
      <div class="row between gap wrap mb"><div class="pills">${[{ id: '', nombre: 'Todos' }, ...eqs].map((e) => `<button class="pill ${filtro === e.id ? 'on' : ''}" data-eqf="${e.id}">${esc(e.nombre)}</button>`).join('')}</div>
        <div class="week-nav"><button data-mes="-1" aria-label="Mes anterior">${ICON.left}</button><button data-mes="0">Hoy</button><button data-mes="1" aria-label="Mes siguiente">${ICON.right}</button></div></div>
      <div class="cal-layout">
        <div class="cal">
          ${['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((d) => `<div class="wh">${d}</div>`).join('')}
          ${dias.slice(0, ultimaFila).map((d) => {
            const out = !d.startsWith(st.calMes);
            const es = ents.filter((e) => e.fecha === d).sort((a, b) => (a.hora || '').localeCompare(b.hora || ''));
            const ev = evs.filter((x) => d >= x.fecha && d <= (x.fechaFin || x.fecha));
            return `<div class="c ${out ? 'out' : ''} ${d === sel ? 'sel' : ''} ${d === hoy ? 'hoy' : ''}" data-dia="${d}" data-soltar="${d}">
              <span class="n">${U.parse(d).getDate()}</span>
              ${out ? '' : ev.map((x) => `<div class="it evt">${ICON.flag}<span class="ellipsis">${esc(x.nombre)}</span></div>`).join('')}
              ${out ? '' : es.slice(0, 3).map((e) => `<div class="it" draggable="true" data-arrastrar="${e.id}" title="${esc(Logic.eqDeEntreno(e).nombre)}"><i class="${e.esTest ? 'test' : ''}" style="background:${e.esTest ? 'var(--accion)' : Logic.infoCategoria(e.categoria).color}"></i><span class="ellipsis">${esc(e.titulo || (Logic.TIPOS[e.tipo] || {}).nombre)}</span></div>`).join('')}
              ${!out && es.length > 3 ? `<div class="it mas">${es.length - 3} más</div>` : ''}
            </div>`;
          }).join('')}
        </div>
        <div class="card" data-panel-dia></div>
      </div>
      <div class="leyenda card tight mt" style="justify-content:flex-start">${Logic.ZONAS.map((k) => `<span><i class="punto" style="--c:${Logic.CATEGORIAS[k].color}"></i>${Logic.CATEGORIAS[k].nombre}</span>`).join('')}<span><i class="rombo" style="background:var(--accion)"></i>Test</span><span>${ICON.flag}Evento</span></div>`;

    const panelDia = () => {
      const p = $('[data-panel-dia]', main), t = U.fechaLarga(st.calSel);
      const es = ents.filter((e) => e.fecha === st.calSel).sort((a, b) => (a.hora || '').localeCompare(b.hora || ''));
      const ev = evs.filter((x) => st.calSel >= x.fecha && st.calSel <= (x.fechaFin || x.fecha));
      p.innerHTML = `<div class="muted">${st.calSel === hoy ? 'Hoy' : esc(U.cuando(st.calSel))}</div><h2 class="mt-s mb">${t[0].toUpperCase()}${t.slice(1)}</h2>
        ${ev.map((x) => `<button class="ficha ev" data-go="#/eventos"><b>${esc(x.nombre)}</b><small style="color:inherit">${x.tipo === 'competicion' ? 'Competición' : 'Evento del club'}${x.lugar ? ', ' + esc(x.lugar) : ''}</small></button>`).join('')}
        ${es.map((e) => { const a = Logic.anotaronEntreno(e); return `<button class="ficha" data-entreno="${e.id}"><span class="r"><span>${esc(horaCorta(e.hora))}</span><span class="muted">${e.anota && e.anota.length && e.fecha <= hoy ? `${a.anot} de ${a.total}` : ''}</span></span><b style="font-size:17px">${esc(e.titulo || (Logic.TIPOS[e.tipo] || {}).nombre)}</b>${Charts.trabajo(e, { mini: true })}<small>${esc(Logic.eqDeEntreno(e).nombre)}, ${(Logic.TIPOS[e.tipo] || Logic.TIPOS.otro).nombre.toLowerCase()}</small></button>`; }).join('')}
        ${!es.length && !ev.length ? '<div class="muted mb">No hay nada programado.</div>' : ''}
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
      <div class="page-head"><h1>Plantillas</h1><div class="row gap wrap"><button class="btn primary" data-nueva>${ICON.plus} Nueva plantilla</button></div></div>
      <div class="row gap wrap mb">
        <div class="search grow" style="min-width:220px">${ICON.search}<input class="input" data-busca placeholder="Buscar por nombre o por series" value="${esc(st.tplBusca)}"></div>
        <select class="input" data-tipo style="width:auto" aria-label="Tipo"><option value="">Todos los tipos</option>${Object.entries(Logic.TIPOS).map(([k, t]) => `<option value="${k}" ${st.tplTipo === k ? 'selected' : ''}>${t.nombre}</option>`).join('')}</select>
        <div class="pills">${[['todas', 'Todas'], ['tests', 'Solo tests'], ['datos', 'Piden datos'], ['comentario', 'Piden comentario']].map(([k, t]) => `<button class="pill ${st.tplFiltro === k ? 'on' : ''}" data-f="${k}">${t}</button>`).join('')}</div>
      </div>
      ${grupos.map((g) => `<h3 class="mt mb-s" style="padding:0 6px">${Logic.TIPOS[g.t].nombre}</h3>
        <div class="tpl-grid">${g.items.map((p) => { const z = Logic.normZona(p.categoria); return `
          <div class="card tpl">
            <div class="row between"><span class="muted">${usos[p.id] ? `${usos[p.id]} uso${usos[p.id] > 1 ? 's' : ''}` : 'Sin usar'}</span><span class="row gap-s">${p.esTest ? '<span class="tag amber">Test</span>' : ''}${z ? `<span class="cat-tag" style="--c:${Logic.CATEGORIAS[z].color}">${Logic.CATEGORIAS[z].nombre}</span>` : ''}</span></div>
            <h3>${esc(p.nombre)}</h3>${Charts.trabajo(p, { alto: 44 })}
            <div class="small muted">${esc([U.descBloques(p.bloques) === p.nombre ? '' : U.descBloques(p.bloques), p.notas].filter(Boolean).join('. '))}</div>
            <div class="small muted">${p.anota && p.anota.length ? `Se anota ${p.anota.map((a) => esc(Logic.ANOTA[a] || a)).join(', ')}` : 'No pide datos'}${p.conComentario ? ' y un comentario' : ''}</div>
            <div class="row gap-s mt-s" style="margin-top:auto"><button class="btn navy grow" data-prog="${p.id}">Programar</button><button class="btn" data-edit="${p.id}">Editar</button><button class="icon-btn" data-menu-tpl="${p.id}" aria-label="Más opciones">${ICON.puntos}</button></div>
          </div>`; }).join('')}</div>`).join('') || `<div class="empty">${ICON.layers}<b>${DB.all('plantillas').length ? 'Nada con ese filtro' : 'Todavía no hay plantillas'}</b>${DB.all('plantillas').length ? 'Probá con otra búsqueda.' : 'Guardá los trabajos que repetís y programalos con dos toques.'}</div>`}`;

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
