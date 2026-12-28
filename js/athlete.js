/* ============================================================
   REMO · App del deportista (móvil)
   Semana · Mis datos · Ergo (anotar, con foto + IA) ·
   Calendario · Perfil
   ============================================================ */
const Athlete = (() => {
  const { esc, $, $$ } = U;
  const st = { semana: U.lunes(U.hoy()), dia: U.hoy(), metrica: 'parcial', periodo: 'temp', tbModo: 'entreno', tbEnt: '', tbRk: '', ses: { medio: 'ergo' } };
  let flow = null; // estado del registro en curso

  const yo = () => DB.get('deportistas', DB.session.userId) || { id: DB.session.userId, nombre: DB.session.nombre, equipoId: null };
  const vista = (host) => { document.body.classList.remove('vivo-on'); const v = document.createElement('div'); v.className = 'ath-page'; host.replaceChildren(v); return v; };

  function montar(root, tab) {
    if (!$('.ath-app', root)) {
      root.innerHTML = `<div class="ath-app"><div class="ath-main"></div>
        <nav class="tabbar">
          <a href="#/semana" data-tab="semana">${ICON.cal}<span>Semana</span></a>
          <a href="#/datos" data-tab="datos">${ICON.chart}<span>Mis datos</span></a>
          <a href="#/ergo" data-tab="ergo" class="center"><span class="ic">${ICON.plus}</span><span>Anotar</span></a>
          <a href="#/pesas" data-tab="pesas">${ICON.pesa}<span>Pesas</span></a>
          <a href="#/perfil" data-tab="perfil">${ICON.user}<span>Perfil</span></a>
        </nav></div>`;
      // Al tocar una pestaña se marca y se cambia de pantalla en el acto,
      // sin esperar el "click" (que en el celular llega un poco después)
      $('.tabbar', root).addEventListener('pointerdown', (e) => {
        const a = e.target.closest('a[data-tab]');
        if (!a || e.button > 0) return;
        $$('.tabbar a', root).forEach((x) => x.classList.toggle('on', x === a));
        if (location.hash !== a.getAttribute('href')) location.hash = a.getAttribute('href');
      });
    }
    $$('.tabbar a', root).forEach((a) => a.classList.toggle('on', a.dataset.tab === tab));
    return $('.ath-main', root);
  }

  function render(root, path) {
    const [v, a] = path.replace(/^#\//, '').split('/');
    const tab = ['semana', 'datos', 'ergo', 'tabla', 'pesas', 'perfil'].includes(v) ? v : 'semana';
    // La tabla ya no tiene pestaña propia: se abre desde Mis datos
    const host = montar(root, tab === 'tabla' ? 'datos' : tab);
    window.scrollTo(0, 0);
    ({ semana: vSemana, datos: vDatos, ergo: vErgo, tabla: vTabla, pesas: vPesas, perfil: vPerfil })[tab](host, a);
  }

  /* ---------------- Semana ---------------- */
  // Equipos del deportista (null = sin equipo: ve lo de todo el club)
  const misEquipos = (me) => { const l = Logic.equiposDe(me); return l.length ? l : null; };
  function marcasDia(d, eqId) {
    const es = Logic.entrenosDia(d, eqId);
    const evs = Logic.eventosDe(eqId).filter((e) => d >= e.fecha && d <= (e.fechaFin || e.fecha));
    return { es, evs, comp: evs.some((e) => e.tipo === 'competicion') };
  }
  function vSemana(host) {
    const main = vista(host);
    const me = yo();
    const hoy = U.hoy();
    const sem = U.semanaDe(st.semana);
    if (!sem.includes(st.dia)) st.dia = sem.includes(hoy) ? hoy : sem[0];
    // Solo los entrenos y eventos de sus equipos
    const eqF = misEquipos(me);
    const ents = Logic.entrenosDia(st.dia, eqF);
    const e = ents[0];
    const proxEv = Logic.eventosDe(eqF).filter((x) => (x.fechaFin || x.fecha) >= hoy).slice(0, 2);
    const esEstaSemana = sem.includes(hoy);

    // El próximo entreno después de hoy (aunque sea de la semana que viene)
    let prox = null;
    for (let k = 1; k <= 30 && !prox; k++) prox = Logic.entrenosDia(U.addDias(hoy, k), eqF)[0] || null;
    const tarjeta = (e, etiqueta, extra = '') => {
      const res = Logic.resultadoDe(e.id, me.id);
      const aus = res ? null : Logic.ausenciaDe(e.id, me.id);
      return `<div class="work-card ${extra}" data-detalle="${e.id}" style="cursor:pointer">
          <div class="row between"><span class="eyebrow">${etiqueta}${e.hora ? ` · <span class="mono cyan" style="font-size:15px">${esc(e.hora)}${e.horaFin ? '–' + esc(e.horaFin) : ''}</span>` : ''}</span><span class="row gap-s">${((z) => (z ? `<span class="cat-tag" style="--c:${Logic.CATEGORIAS[z].color};margin:0">${Logic.CATEGORIAS[z].nombre}</span>` : ''))(Logic.normZona(e.categoria))}<span class="tag">${(Logic.TIPOS[e.tipo] || {}).corto || ''}</span></span></div>
          <div class="row between"><div class="t">${esc(e.titulo)}</div>${e.bloques && e.bloques.length ? `<span class="mono small muted">${U.fmtM(U.metrosEstimados(e.bloques))}</span>` : ''}</div>
          ${(() => { const mb = Logic.miBote(e, me.id); return mb ? `<div class="card tight mt-s" style="background:rgba(61,214,208,.08);border-color:rgba(61,214,208,.35)"><div class="small">${ICON.boat} Vas en <b>${esc(mb.barco.nombre)}</b> <span class="xs muted">${esc(mb.barco.clase)}${mb.sinBote ? ' · bote a confirmar' : ''}</span> · <b>${esc(mb.asiento)}</b></div>${mb.companeros.length ? `<div class="xs muted mt-s">Con ${esc(mb.companeros.join(', '))}</div>` : ''}</div>` : Logic.botesDe(e).length ? `<div class="small mt-s">${ICON.boat} Botes: <b>${esc(Logic.botesTxt(e))}</b>${e.tipo === 'agua' ? ' <span class="xs muted">· todavía no te asignaron bote</span>' : ''}</div>` : ''; })()}
          ${e.bloques && (e.bloques.length > 1 || (e.bloques[0] && e.bloques[0].reps > 1)) && U.descBloques(e.bloques) !== e.titulo ? `<div class="small mt-s">${esc(U.descBloques(e.bloques))}</div>` : ''}
          ${e.notas ? `<div class="small muted mt-s">${esc(e.notas)}</div>` : ''}
          <div class="xs cyan mt-s">Tocá para ver el entreno completo ›</div>
          ${res ? `<div class="row gap mt" style="border-top:1px solid var(--line);padding-top:10px"><span class="green">${ICON.check}</span><span class="small grow">Anotado · <b class="mono">${U.fmtTiempo(res.parcial)}</b> ${Logic.etqRitmo(res.tipo)}</span><span class="small green" data-go="#/ergo/${e.id}">Ver ›</span></div>`
          : aus ? `<div class="row gap mt" style="border-top:1px solid var(--line);padding-top:10px"><span class="amber">${ICON.x}</span><span class="small grow">${e.fecha < hoy ? 'No fuiste' : e.fecha === hoy ? 'Hoy no vas' : 'Avisaste que no vas'}${Logic.txtAusencia(aus) ? ` · <span class="muted">${esc(Logic.txtAusencia(aus))}</span>` : ''}</span><button class="link small cyan" data-no-fui="${e.id}">${e.fecha < hoy ? 'Sí fui' : 'Sí voy'}</button></div>`
          : `${e.anota && e.anota.length && e.fecha <= hoy ? `<button class="btn primary block upper mt" data-go="#/ergo/${e.id}">${ICON.plus} Anotar resultados</button>` : e.anota && e.anota.length ? '<div class="xs muted mt-s">Ese día vas a anotar tus datos acá.</div>' : ''}
            <button class="link-btn xs mt-s" data-no-fui="${e.id}">${e.fecha < hoy ? 'No fui a este entreno' : 'Aviso que no voy'}</button>`}
        </div>`;
    };
    main.innerHTML = `
      <div class="row between"><div class="eyebrow">${esc(Logic.nombresEquipos(me) || DB.club.nombre)}</div>${Metas.rachaHTML(me.id)}</div>
      <div class="sem-nav mt-s"><button class="icon-btn" data-sem="-1" aria-label="Semana anterior">${ICON.left}</button>
        <div class="grow center"><b>Semana ${U.numSemana(sem[0])}</b> <span class="small muted">${U.parse(sem[0]).getDate()} ${U.MESES_CORTO[U.parse(sem[0]).getMonth()]} – ${U.parse(sem[6]).getDate()} ${U.MESES_CORTO[U.parse(sem[6]).getMonth()]}</span>${esEstaSemana && st.dia === hoy ? '' : '<div><button class="link xs cyan" data-sem="0">Volver a hoy</button></div>'}</div>
        <button class="icon-btn" data-sem="1" aria-label="Semana siguiente">${ICON.right}</button></div>
      ${(() => { const h = Metas.avisosHTML(me.id); return h ? `<div class="mt">${h}</div>` : ''; })()}
      <div class="days7 mt-s">${sem.map((d) => {
        const m = marcasDia(d, eqF);
        return `<div class="d ${d === st.dia ? 'on' : ''} ${m.comp ? 'comp' : ''}" data-dia="${d}"><div class="w">${U.DIAS_CORTO[U.diaSemana(d)]}</div><div class="n">${U.parse(d).getDate()}</div><div class="mk">${m.es.map((x) => `<i class="${x.esTest ? 't' : ''}"></i>`).join('')}${m.comp ? '<i class="c"></i>' : ''}</div></div>`;
      }).join('')}</div>
      <div class="row gap-l xs muted mt-s"><span>— Entreno</span><span class="amber">— Test</span><span class="red">■ Competición</span></div>
      <div class="col gap mt">
        ${st.dia === hoy ? `
          ${e ? tarjeta(e, 'Hoy') : ''}
          ${prox ? `${e ? '' : '<div class="small muted">Hoy no tenés entreno.</div>'}${tarjeta(prox, `Próximo entreno · ${prox.fecha === U.addDias(hoy, 1) ? 'mañana' : U.DIAS[U.diaSemana(prox.fecha)].toLowerCase() + ' ' + U.parse(prox.fecha).getDate()}`, 'prox')}` : e ? '' : '<div class="empty small">No hay entrenos programados por ahora.</div>'}`
        : e ? tarjeta(e, `${U.DIAS[U.diaSemana(e.fecha)]} ${U.parse(e.fecha).getDate()}`) : `<div class="empty small">${U.DIAS[U.diaSemana(st.dia)]}: sin entreno programado.</div>`}
        ${ents.length > 1 ? ents.slice(1).map((x) => `<div class="card tight click" data-detalle="${x.id}"><b>${esc(x.titulo)}</b> <span class="xs muted">${esc(x.hora)} · ${esc(Logic.eqDeEntreno(x).nombre)}</span></div>`).join('') : ''}
      </div>
      ${proxEv.length ? `<div class="eyebrow mt-l mb-s">Próximos</div>${proxEv.map(evRow).join('')}` : ''}`;

    U.on(main, 'click', '[data-sem]', (ev, b) => { const n = Number(b.dataset.sem); st.semana = n === 0 ? U.lunes(hoy) : U.addDias(st.semana, 7 * n); st.dia = n === 0 ? hoy : U.semanaDe(st.semana)[0]; vSemana(host); });
    U.on(main, 'click', '[data-dia]', (ev, b) => { st.dia = b.dataset.dia; vSemana(host); });
    U.on(main, 'click', '[data-go]', (ev, b) => { location.hash = b.dataset.go; });
    U.on(main, 'click', '[data-no-fui]', (ev, b) => { ev.stopPropagation(); Registro.marcarNoFui(DB.get('entrenos', b.dataset.noFui), me.id, () => vSemana(host)); });
    U.on(main, 'click', '[data-detalle]', (ev, b) => { if (ev.target.closest('[data-go], button')) return; detalleEntreno(b.dataset.detalle, () => vSemana(host)); });
  }

  /* ---------- Panel con la info completa de un entreno ---------- */
  function detalleEntreno(id, refrescar = () => {}) {
    const e = DB.get('entrenos', id);
    if (!e) return;
    const me = yo();
    const hoy = U.hoy();
    const tipo = Logic.TIPOS[e.tipo] || Logic.TIPOS.otro;
    const eq = Logic.eqDeEntreno(e);
    const res = Logic.resultadoDe(e.id, me.id);
    const mb = Logic.miBote(e, me.id);
    const botes = e.tipo === 'agua' ? Logic.botesArmados(e) : [];
    const bloques = e.bloques || [];
    const durMin = bloques.reduce((t, b) => t + (b.tipo === 'tiempo' ? b.reps * b.valor : 0) + (b.reps > 1 ? (b.reps - 1) * (b.descanso || 0) : 0), 0);
    const seccion = (t, html) => `<div class="eyebrow mt mb-s">${t}</div>${html}`;
    const html = `
      <div class="row gap wrap mb">
        <span class="tag" style="color:${tipo.color};border-color:${tipo.color}">${esc(tipo.nombre)}</span>
        <span class="tag">${esc(U.fechaLarga(e.fecha))}</span>
        <span class="tag">${ICON.clock} ${esc(e.hora || '')}${e.horaFin ? '–' + esc(e.horaFin) : ''}</span>
        <span class="tag" style="color:${eq.color};border-color:${eq.color}">${esc(eq.nombre)}</span>
        ${e.esTest ? '<span class="tag amber">Test</span>' : ''}
        ${((z) => (z ? `<span class="cat-tag" style="--c:${Logic.CATEGORIAS[z].color};font-size:12px;padding:2px 7px">${Logic.CATEGORIAS[z].nombre} · ${esc(Logic.CATEGORIAS[z].desc)}</span>` : ''))(Logic.normZona(e.categoria))}
      </div>
      ${bloques.length ? seccion('Plan', `<div class="card tight">${bloques.map((b, i) => `<div class="row gap" style="padding:6px 0;${i ? 'border-top:1px solid var(--line)' : ''}"><span class="mono xs muted" style="width:18px">${i + 1}</span><b class="grow">${esc(U.descBloques([b]))}</b>${b.reps > 1 ? `<span class="xs muted">${b.reps} series</span>` : ''}</div>`).join('')}
        <div class="row gap wrap xs muted mt-s" style="border-top:1px solid var(--line);padding-top:8px"><span>Total ~<b class="mono">${U.fmtM(U.metrosEstimados(bloques))}</b></span>${durMin && bloques.every((x) => x.tipo === 'tiempo') ? `<span>Duración con pausas ~<b class="mono">${esc(U.fmtDuracion(durMin))}</b></span>` : ''}</div></div>`) : ''}
      ${e.notas ? seccion('Notas del entrenador', `<div class="card tight small" style="white-space:pre-wrap">${esc(e.notas)}</div>`) : ''}
      ${e.anota && e.anota.length ? seccion('Qué anotás', `<div class="row gap-s wrap">${e.anota.map((k) => `<span class="tag">${esc(Logic.ANOTA[k] || k)}</span>`).join('')}${e.conComentario ? '<span class="tag">comentario</span>' : ''}</div>`) : ''}
      ${e.tipo === 'agua' ? seccion('Botes', `${mb ? `<div class="card tight mb-s" style="background:rgba(61,214,208,.08);border-color:rgba(61,214,208,.35)"><div class="small">${ICON.boat} Vas en <b>${esc(mb.barco.nombre)}</b> <span class="xs muted">${esc(mb.barco.clase)}${mb.sinBote ? ' · bote a confirmar' : ''}</span> · <b>${esc(mb.asiento)}</b></div></div>` : '<div class="small muted mb-s">Todavía no te asignaron bote.</div>'}
        ${botes.length ? `<div class="grid2" style="gap:8px">${botes.map((x) => `<div class="card tight"><b class="small">${esc(x.barco ? x.barco.nombre : x.nombre)} <span class="xs muted">${esc(x.clase)}</span></b><div class="xs mt-s">${x.asientos.map((d, i) => `<div><span class="muted">${Logic.nombreAsiento(x.clase, i)}:</span> ${d ? `<span class="${d === me.id ? 'cyan' : ''}">${esc(Logic.nombreDep(d))}${d === me.id ? ' (vos)' : ''}</span>` : '<span class="dim">vacío</span>'}</div>`).join('')}</div></div>`).join('')}</div>` : ''}`) : ''}
      ${!res && Logic.ausenciaDe(e.id, me.id) ? seccion('Asistencia', `<div class="card tight small"><span class="amber">${ICON.x}</span> ${e.fecha < hoy ? 'No fuiste' : 'Avisaste que no vas'}${Logic.txtAusencia(Logic.ausenciaDe(e.id, me.id)) ? ' · ' + esc(Logic.txtAusencia(Logic.ausenciaDe(e.id, me.id))) : ''}</div>`) : ''}
      ${res ? seccion('Tu resultado', `<div class="card tight row gap wrap"><span class="green">${ICON.check}</span>${res.metros ? `<span class="small"><b class="mono">${U.fmtM(res.metros)}</b></span>` : ''}${res.tiempo ? `<span class="small"><b class="mono">${esc(U.fmtDuracion(res.tiempo))}</b></span>` : ''}${res.parcial ? `<span class="small"><b class="mono">${U.fmtTiempo(res.parcial)}</b> ${Logic.etqRitmo(res.tipo)}</span>` : ''}</div>`) : ''}
      <div class="row gap end mt">
        ${res ? '' : `<button type="button" class="btn ghost" data-no-fui>${Logic.ausenciaDe(e.id, me.id) ? (e.fecha < hoy ? 'Sí fui' : 'Sí voy') : e.fecha < hoy ? 'No fui' : 'No voy'}</button>`}
        <span class="grow"></span>
        <button type="button" class="btn ghost" data-close>Cerrar</button>
        ${res ? `<button type="button" class="btn" data-ir="#/ergo/${e.id}">Ver mi resultado</button>` : e.anota && e.anota.length && e.fecha <= hoy ? `<button type="button" class="btn primary" data-ir="#/ergo/${e.id}">${ICON.plus} Anotar resultados</button>` : ''}
      </div>`;
    U.modal({
      titulo: e.titulo || 'Entreno', sub: `${U.DIAS[U.diaSemana(e.fecha)]} ${U.parse(e.fecha).getDate()} · ${e.hora || ''}`, ancho: 560, html,
      onMount: (el, close) => {
        U.on(el, 'click', '[data-ir]', (ev, b) => { close(); location.hash = b.dataset.ir; });
        U.on(el, 'click', '[data-no-fui]', () => { close(); Registro.marcarNoFui(e, me.id, refrescar); });
      },
      onClose: refrescar,
    });
  }
  function evRow(x) {
    const d = U.parse(x.fecha);
    return `<div class="row gap" style="padding:12px 0;border-bottom:1px solid var(--line)">
      <div style="width:44px;text-align:center"><div class="mono" style="font-size:22px;font-weight:700">${U.pad(d.getDate())}</div><div class="xs muted mono">${U.MESES_CORTO[d.getMonth()].toUpperCase()}</div></div>
      <span class="dot" style="background:${x.tipo === 'competicion' ? 'var(--red)' : 'var(--purple)'}"></span>
      <div class="grow"><div class="eyebrow ${x.tipo === 'competicion' ? 'red' : ''}" style="${x.tipo === 'competicion' ? '' : 'color:var(--purple)'}">${x.tipo === 'competicion' ? 'Competición' : 'Evento del club'}</div><b>${esc(x.nombre)}</b><div class="xs muted">${esc(x.lugar || '')}${x.notas ? ' · ' + esc(x.notas) : ''}</div>
      ${(x.convocados || []).includes(DB.session.userId) ? '<span class="tag green mt-s">Estás convocado/a</span>' : ''}</div></div>`;
  }

  /* ---------------- Mis datos ---------------- */
  function vDatos(host) {
    const main = vista(host);
    const me = yo();
    const hoy = U.hoy();
    const todos = Logic.resultadosDep(me.id);
    st.ses = st.ses || {};
    const delMedio = Registro.delMedio(todos, st.ses);
    const enAgua = st.ses.medio === 'agua';
    // En el agua no hay vatios (la fórmula es del ergómetro)
    const metricas = [['parcial', Logic.nombreRitmo(Registro.delCat(delMedio, st.ses))], ...(st.ses.medio === 'ergo' ? [['vatios', 'Vatios']] : []), ['ppm', 'Pulso'], ['metros', 'Metros']];
    if (!metricas.some(([k]) => k === st.metrica)) st.metrica = 'parcial';
    const met = Logic.METRICAS[st.metrica];
    const desde = st.periodo === '4s' ? U.addDias(hoy, -28) : st.periodo === '3m' ? U.addDias(hoy, -91) : '0000';
    const delCat = Registro.delCat(delMedio, st.ses);
    const rs = delCat.filter((r) => r.fecha >= desde && met.de(r) != null);
    const ult = rs[rs.length - 1], prev = rs[rs.length - 2];
    const best = rs.reduce((a, r) => (!a || (met.menorEsMejor ? met.de(r) < met.de(a) : met.de(r) > met.de(a)) ? r : a), null);
    const delta = ult && prev ? met.de(ult) - met.de(prev) : null;
    const peor = delta !== null && (met.menorEsMejor ? delta > 0 : delta < 0);
    const m = Logic.mejores(me.id);
    // En el agua, el mejor /500 respeta el filtro de bote (un 4x va más rápido que un 1x)
    const mejorAgua = delCat.filter((r) => r.parcial && !r.incompleto).reduce((a, r) => (!a || r.parcial < a.parcial ? r : a), null);
    const mesAct = hoy.slice(0, 7);
    const metrosMes = delMedio.filter((r) => r.fecha.startsWith(mesAct)).reduce((a, r) => a + (r.metros || 0), 0);
    main.innerHTML = `
      <div class="row between gap"><div style="min-width:0"><div class="eyebrow ellipsis">${esc(me.nombre)} · ${esc(Logic.nombresEquipos(me))}</div><h1>Mis datos</h1></div><a href="#/tabla" class="btn sm" data-ir-tabla>${ICON.users} Tabla del equipo</a></div>
      <div class="mb">${Registro.toggleMedio(todos, st.ses)}</div>
      <div class="grid3 mb">
        ${st.ses.medio === 'ergo' ? `<div class="kpi g"><div class="lbl" style="font-size:9.5px">2000 m</div><div class="v">${m.mejor2000 ? U.fmtTiempo(m.mejor2000) : '—'}</div><div class="s">${m.mejor2000Res ? U.fechaCorta(m.mejor2000Res.fecha) : 'sin test'}</div></div>
        <div class="kpi c"><div class="lbl" style="font-size:9.5px">Mejor /500</div><div class="v">${m.mejorParcial ? U.fmtTiempo(m.mejorParcial) : '—'}</div><div class="s">${m.mejorParcialRes ? 'sesión ' + U.fechaCorta(m.mejorParcialRes.fecha) : ''}</div></div>`
        : `<div class="kpi g"><div class="lbl" style="font-size:9.5px">Sesiones</div><div class="v">${delMedio.length}</div><div class="s">${enAgua ? 'en el agua' : 'otros'}</div></div>
        <div class="kpi c"><div class="lbl" style="font-size:9.5px">Mejor ${Logic.etqLista(delCat)}${mejorAgua && Logic.claseDe(mejorAgua) ? ` · ${Logic.claseDe(mejorAgua)}` : ''}</div><div class="v">${mejorAgua ? U.fmtTiempo(mejorAgua.parcial) : '—'}</div><div class="s">${mejorAgua ? U.fechaCorta(mejorAgua.fecha) : ''}</div></div>`}
        <div class="kpi p"><div class="lbl" style="font-size:9.5px">Metros mes</div><div class="v">${U.fmtKm(metrosMes)}</div><div class="s">${U.MESES[new Date().getMonth()]}</div></div>
      </div>
      <div class="chips-scroll mb-s">${Registro.chipsCategoria(todos, st.ses)}</div>
      <div class="card">
        <div class="row between gap"><b class="small">Evolución <span class="muted">· ${enAgua ? 'agua' : st.ses.medio === 'ergo' ? 'ergómetro' : 'otros'}</span></b><select class="input sel-met" data-met-sel aria-label="Qué ver en el gráfico">${metricas.map(([k, t]) => `<option value="${k}" ${st.metrica === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
        <div class="pills mt-s">${[['4s', '4 sem'], ['3m', '3 m'], ['temp', 'Temp.']].map(([k, t]) => `<button class="pill ${st.periodo === k ? 'on solid' : ''}" data-per="${k}">${t}</button>`).join('')}</div>
        ${ult ? `<div class="row between top mt"><div><span class="big-num">${met.fmt(met.de(ult))}</span> <span class="small muted">${U.fechaCorta(ult.fecha)}</span></div>
          <div style="text-align:right">${delta !== null ? `<div class="mono small ${peor ? 'red' : 'green'}">${delta > 0 ? '+' : '−'}${st.metrica === 'parcial' ? Math.abs(delta).toFixed(1) + ' s' : met.fmt(Math.abs(delta))} vs ${U.fechaCorta(prev.fecha)}</div>` : ''}${best ? `<div class="xs muted">mejor ${met.fmt(met.de(best))} · ${U.fechaCorta(best.fecha)}</div>` : ''}</div></div>` : ''}
        <div class="mt">${Charts.linea(Registro.seriesCategoria(rs, met.de, (r) => r.titulo), { invertir: met.menorEsMejor, fmt: met.fmt, area: true, mejor: true, puntos: true, alto: 230, ancho: 380 })}</div>
        ${rs.length ? '<div class="xs muted mt-s">Tocá un punto del gráfico para ver el trabajo.</div>' : ''}
      </div>
      <div class="row between mt-l mb-s"><h2>Mis entrenamientos</h2><span class="tag">${enAgua ? 'Agua' : st.ses.medio === 'ergo' ? 'Ergómetro' : 'Otros'}</span></div>
      <div data-sesiones></div>
      <div class="xs muted mt">El número de color compara el ${st.ses.medio === 'ergo' || enAgua ? '/500' : 'ritmo'} con la vez anterior que hiciste el mismo trabajo.</div>`;
    U.on(main, 'click', '[data-medio]', (e, b) => { st.ses.medio = b.dataset.medio; st.ses.verTodo = false; vDatos(host); });
    { const sm = $('[data-met-sel]', main); if (sm) sm.onchange = () => { st.metrica = sm.value; vDatos(host); }; }
    U.on(main, 'click', '[data-cat]', (e, b) => { st.ses.cat = b.dataset.cat; vDatos(host); });
    U.on(main, 'click', '[data-clase]', (e, b) => { st.ses.clase = b.dataset.clase; vDatos(host); });
    U.on(main, 'click', '[data-viento]', (e, b) => { st.ses.viento = b.dataset.viento; vDatos(host); });
    U.on(main, 'click', '[data-inc]', () => { st.ses.inc = !st.ses.inc; vDatos(host); });
    U.on(main, 'click', '[data-per]', (e, b) => { st.periodo = b.dataset.per; vDatos(host); });
    Registro.montarSesiones($('[data-sesiones]', main), todos, st.ses, (id) => detalleResultado(DB.get('resultados', id), () => vDatos(host)), { limite: 8 });
    Charts.alTocar(main, (id) => { const r = DB.get('resultados', id); if (r) detalleResultado(r, () => vDatos(host)); });
  }
  function detalleResultado(r, ok) { Registro.detalleModal(r, { onGuardado: ok }); }

  /* ---------------- Ergo: anotar sesión ---------------- */
  function vErgo(host, entrenoId) {
    const me = yo();
    if (entrenoId) {
      const e = DB.get('entrenos', entrenoId);
      if (!e) { location.hash = '#/ergo'; return; }
      const r = Logic.resultadoDe(e.id, me.id);
      if (r && (!flow || flow.entrenoId !== e.id)) { const main = vista(host); main.innerHTML = ''; detalleResultado(r, () => vSemana(host)); location.hash = '#/semana'; return; }
      if (!flow || flow.entrenoId !== e.id) flow = nuevoFlow(e);
    }
    if (!flow) return vElegir(host);
    pintarFlow(host);
  }
  function nuevoFlow(e, extra = {}) {
    const plan = e ? U.seriesPlanas(e.bloques) : [];
    return {
      entrenoId: e ? e.id : null, tipo: e ? e.tipo : 'ergo', titulo: e ? e.titulo : '', anota: e ? e.anota : ['m', 't', '/500', 'spm', 'ppm'],
      conComentario: e ? e.conComentario : false, fecha: e ? e.fecha : U.hoy(),
      plan, series: plan.map((s) => ({ metros: s.tipo === 'dist' ? s.valor : null, tiempo: s.tipo === 'tiempo' ? s.valor : null, spm: null, ppm: null })),
      idx: 0, paso: 'modo', energia: null, coste: null, comentario: '', fuente: 'manual', fotos: [], bote: null, condiciones: null, grupo: null, ...extra,
    };
  }
  // Entrenos de ergo de los últimos días que todavía no anotó (para el modo en vivo)
  function ergoPendientes() {
    const me = yo(), hoy = U.hoy();
    return DB.where('entrenos', (e) => e.tipo === 'ergo' && e.fecha <= hoy && e.fecha >= U.addDias(hoy, -4) && Logic.entrenoDeEquipo(e, misEquipos(me)) && !Logic.resultadoDe(e.id, me.id) && !Logic.ausenciaDe(e.id, me.id))
      .sort((a, b) => b.fecha.localeCompare(a.fecha) || (a.hora || '').localeCompare(b.hora || ''));
  }
  function vElegir(host) {
    const main = vista(host);
    const me = yo();
    const hoy = U.hoy();
    const pendientes = DB.where('entrenos', (e) => e.fecha <= hoy && e.fecha >= U.addDias(hoy, -4) && e.anota && e.anota.length && Logic.entrenoDeEquipo(e, misEquipos(me)) && !Logic.resultadoDe(e.id, me.id) && !Logic.ausenciaDe(e.id, me.id)).sort((a, b) => b.fecha.localeCompare(a.fecha));
    // El entreno del día (o el último sin anotar) va arriba, con las tres formas de anotarlo
    const principal = pendientes.find((x) => x.fecha === hoy) || pendientes[0] || null;
    const otros = pendientes.filter((x) => x !== principal);
    let fotoDe = null; // a qué entreno se asocia la foto que se elija
    const item = (attr, icono, titulo, sub, extra = '') => `<div class="list-item click" ${attr}><span class="li-ic">${icono}</span><div class="grow" style="min-width:0"><b class="ellipsis" style="display:block">${titulo}</b>${sub ? `<div class="xs muted ellipsis">${sub}</div>` : ''}</div>${extra}<span class="dim">${ICON.right}</span></div>`;
    main.innerHTML = `
      <div class="eyebrow">Anotar</div><h1>¿Qué entrenaste?</h1>
      ${principal ? `<div class="card anotar-hoy mt">
          <div class="row between gap"><span class="eyebrow">${principal.fecha === hoy ? 'Hoy' : esc(U.cuando(principal.fecha))}${principal.hora ? ' · ' + esc(principal.hora) : ''}</span><span class="tag">${esc((Logic.TIPOS[principal.tipo] || Logic.TIPOS.otro).corto)}</span></div>
          <h2 class="mt-s">${esc(principal.titulo)}</h2>
          <div class="small muted">${esc(U.descBloques(principal.bloques))}</div>
          <div class="anotar-modos mt">
            ${Logic.conFoto(principal.tipo) ? `<button class="modo primary" data-p-foto>${ICON.camera}<b>Foto</b><small>La IA lee la pantalla</small></button>` : ''}
            ${principal.tipo === 'ergo' && Logic.funcion('vivo') ? `<button class="modo vivo" data-p-vivo>${ICON.bt || '📶'}<b>En vivo</b><small>Conectado al PM5</small></button>` : ''}
            <button class="modo ${Logic.conFoto(principal.tipo) ? '' : 'primary'}" data-p-mano>${ICON.edit}<b>${Logic.porKm(principal.tipo) ? 'Anotar el trote' : 'A mano'}</b><small>${Logic.porKm(principal.tipo) ? 'Distancia y tiempo' : 'Serie por serie'}</small></button>
          </div>
          <div class="row between gap wrap mt-s">${Logic.conFoto(principal.tipo) ? `<button class="link-btn xs" data-p-galeria>${ICON.image} Elegir una foto de la galería</button>` : '<span></span>'}<button class="link-btn xs" data-p-nofui>${ICON.x} No fui a este entreno</button></div>
        </div>`
      : `<div class="photo-zone mt">
          <div class="ic">${ICON.camera}</div>
          <b>Sacale una foto a la pantalla</b>
          <div class="small muted mt-s">Del ergómetro o del cuenta remadas. La IA lee los datos y vos solo revisás.</div>
          <div class="row gap mt" style="justify-content:center"><button class="btn primary" data-foto="camara">${ICON.camera} Cámara</button><button class="btn" data-foto="galeria">${ICON.image} Galería</button></div>
        </div>
        <div class="small muted mt-s">No tenés entrenos del plan sin anotar. 💪</div>`}
      <div class="small" data-estado></div>
      ${otros.length ? `<div class="eyebrow mt-l mb-s">También sin anotar</div>
        <div class="card flush list">${otros.map((e) => item(`data-ent="${e.id}"`, ICON.cal, esc(e.titulo), `${esc(U.cuando(e.fecha))} · ${esc((Logic.TIPOS[e.tipo] || {}).nombre || '')}`)).join('')}</div>` : ''}
      ${Fotos.listaDepHTML(me.id)}
      <div class="eyebrow mt-l mb-s">Otro trabajo</div>
      <div class="card flush list">
        ${item('data-libre', ICON.plus, 'Remo fuera del plan', 'Ergómetro o agua: con foto o a mano')}
        ${item('data-trote', `<span class="amber">${ICON.clock}</span>`, 'Trote', 'Distancia y tiempo')}
        ${item('data-ir-pesas', `<span style="color:#b48cff">${ICON.pesa}</span>`, 'Pesas', 'Subí o bajá el peso de cada máquina')}
        ${Logic.funcion('vivo') ? item('data-vivo', `<span class="cyan">${ICON.bt || '📶'}</span>`, 'Conectar al ergómetro', 'Datos en vivo por Bluetooth (PM5)') : ''}
      </div>
      <input type="file" accept="image/*" capture="environment" data-in="camara" hidden>
      <input type="file" accept="image/*" multiple data-in="galeria" hidden>`;
    if (principal) {
      U.on(main, 'click', '[data-p-foto]', () => { fotoDe = principal; $('[data-in="camara"]', main).click(); });
      U.on(main, 'click', '[data-p-galeria]', () => { fotoDe = principal; $('[data-in="galeria"]', main).click(); });
      U.on(main, 'click', '[data-p-nofui]', () => Registro.marcarNoFui(principal, me.id, () => vElegir(host)));
      U.on(main, 'click', '[data-p-vivo]', () => { flow = nuevoFlow(principal, { paso: 'vivo', desde: 'elegir' }); pintarFlow(host); });
      U.on(main, 'click', '[data-p-mano]', () => {
        // En el agua pasa por la pantalla del entreno (puede usar las series de su bote)
        if (principal.tipo === 'agua') { flow = null; location.hash = '#/ergo/' + principal.id; return; }
        flow = nuevoFlow(principal, { paso: 'serie', idx: 0 }); pintarFlow(host);
      });
    }
    U.on(main, 'click', '[data-ent]', (e, b) => { flow = null; location.hash = '#/ergo/' + b.dataset.ent; });
    U.on(main, 'click', '[data-ver-foto]', (e, img) => Fotos.verGrande(img.src));
    U.on(main, 'click', '[data-reintentar]', async (e, b) => {
      const foto = DB.get('fotos', b.closest('[data-foto-id]').dataset.fotoId);
      if (!foto) return;
      // Vuelve a la fila de la IA, salvo que ya la estén leyendo o ya esté leída
      b.disabled = true;
      const r = await DB.cambiar('fotos', foto.id, (x) => (Fotos.ocupada(x) || x.lectura ? null : { ...x, cola: true, intentosIA: 0, motivo: '' }));
      if (r.motivo === 'red') DB.put('fotos', { ...foto, cola: true, intentosIA: 0, motivo: '' });
      U.toast(r.motivo === 'no' ? (r.obj.lectura ? 'La IA ya la leyó: tocá Revisar' : 'La IA ya la está leyendo') : 'Volvió a la fila de la IA', 'ok');
      Fotos.procesarFila().catch(() => {});
      vElegir(host);
    });
    U.on(main, 'click', '[data-revisar-foto]', (e, b) => {
      const foto = DB.get('fotos', b.closest('[data-foto-id]').dataset.fotoId);
      if (!foto || !foto.lectura) return;
      const ent = foto.entrenoId ? DB.get('entrenos', foto.entrenoId) : null;
      const s = foto.lectura;
      flow = nuevoFlow(ent, { paso: 'revisar', fotoId: foto.id, fuente: 'foto', series: s.series, fotos: (foto.fotos || []).map((url) => ({ url })),
        energia: foto.energia ?? null, coste: foto.coste ?? null, comentario: foto.comentario || '',
        ...(ent ? {} : { tipo: s.medio || foto.tipo, titulo: s.descripcion || foto.titulo, fecha: s.fecha || foto.fecha }) });
      pintarFlow(host);
    });
    U.on(main, 'click', '[data-borrar-foto]', async (e, b) => {
      if (!(await U.confirmar('¿Borrar esta foto? El entrenador ya no la va a ver.', { ok: 'Borrar', peligro: true }))) return;
      DB.del('fotos', b.closest('[data-foto-id]').dataset.fotoId); vElegir(host);
    });
    U.on(main, 'click', '[data-libre]', () => { flow = nuevoFlow(null, { paso: 'libre' }); pintarFlow(host); });
    U.on(main, 'click', '[data-trote]', () => { flow = nuevoFlow(null, { paso: 'trote', tipo: 'carrera', anota: ['m', 't', 'ppm'] }); pintarFlow(host); });
    U.on(main, 'click', '[data-ir-pesas]', () => { location.hash = '#/pesas'; });
    U.on(main, 'click', '[data-vivo]', () => { flow = nuevoFlow(ergoPendientes()[0] || null, { paso: 'vivo', desde: 'elegir' }); pintarFlow(host); });
    U.on(main, 'click', '[data-foto]', (e, b) => {
      fotoDe = principal ? null : pendientes.find((x) => x.fecha === hoy) || null;
      $(`[data-in="${b.dataset.foto}"]`, main).click();
    });
    $$('input[type=file]', main).forEach((inp) => {
      inp.onchange = async () => {
        const files = [...inp.files]; inp.value = '';
        if (!files.length) return;
        flow = nuevoFlow(fotoDe, { paso: 'leyendo' });
        pintarFlow(host);
        await leerFotos(host, files);
      };
    });
  }

  // La foto va a la fila de la IA: se lee junto con otras (de a 3) o a los 15 minutos
  async function leerFotos(host, files) {
    const me = yo();
    const chicas = await Fotos.prepararChicas(files).catch(() => null);
    if (!chicas || !chicas.length) {
      U.toast('No se pudo abrir la foto. Probá de nuevo.', 'error');
      flow.paso = flow.plan.length ? 'modo' : 'libre';
    } else {
      const f = Fotos.guardar({ id: flow.fotoId, deportistaId: me.id, entrenoId: flow.entrenoId, fecha: flow.fecha, tipo: flow.tipo, titulo: flow.titulo, fotos: chicas, cola: true });
      flow.fotoId = f.id;
      flow.paso = 'foto-guardada';
      Fotos.procesarFila().catch(() => {}); // si ya hay 3 esperando, sale ahora
    }
    pintarFlow(host);
  }

  function pasos() {
    if (Logic.porKm(flow.tipo)) return { total: 3, actual: { trote: 1, bienestar: 2, final: 3 }[flow.paso] || 0 };
    const n = flow.series.length || 1;
    const b = flow.tipo === 'agua' ? 1 : 0; // en el agua hay un paso más: el bote
    return { total: n + 2 + b, actual: flow.paso === 'serie' ? flow.idx + 1 : flow.paso === 'bote' ? n + 1 : flow.paso === 'bienestar' ? n + 1 + b : flow.paso === 'final' ? n + 2 + b : 0 };
  }
  function cabFlow(titulo, sub) {
    const p = pasos();
    return `<div class="row between"><button class="icon-btn" data-atras>${ICON.left}</button><span class="eyebrow muted">${esc(sub)}</span><button class="icon-btn" data-salir>${ICON.x}</button></div>
      ${p.actual ? `<div class="steps">${Array.from({ length: p.total }, (_, i) => `<i class="${i + 1 === p.actual ? 'on' : i + 1 < p.actual ? 'done' : ''}"></i>`).join('')}</div>` : '<div class="mt"></div>'}
      ${titulo ? `<h1>${titulo}</h1>` : ''}`;
  }

  function pintarFlow(host) {
    const main = vista(host);
    const f = flow;
    const pide = (k) => !f.anota || !f.anota.length || f.anota.includes(k);

    if (f.paso === 'leyendo') {
      main.innerHTML = cabFlow('', 'Leyendo foto') + `<div class="photo-zone mt-l"><div class="spinner" style="width:36px;height:36px"></div><h3 class="mt">Leyendo la pantalla…</h3><div class="small muted mt-s" data-estado>Preparando fotos…</div></div>`;
      bindCab(main, host);
      return;
    }

    if (f.paso === 'foto-guardada') {
      // La foto quedó en la fila de la IA. Mientras, se pregunta cómo se sintió.
      const foto = f.fotoId ? DB.get('fotos', f.fotoId) : null;
      if (foto && f.energia == null && foto.energia != null) { f.energia = foto.energia; f.coste = foto.coste ?? null; f.comentario = foto.comentario || f.comentario; }
      main.innerHTML = cabFlow('', 'Foto enviada') + `
        <div class="photo-zone mt-l"><div class="ic green">${ICON.check}</div>
          <h3 class="mt-s">Foto enviada</h3>
          <div class="small muted mt-s">La IA lee las fotos de a 3. Como mucho en 15 minutos vas a poder revisarla en <b>Anotar</b>.</div>
          <div class="xs muted mt-s">Al enviarla, el club guarda la foto y sus datos, sin tu nombre, para mejorar la lectura automática.</div>
          ${foto ? `<div class="thumbs mt" style="justify-content:center">${foto.fotos.map((u) => `<img src="${u}" alt="">`).join('')}</div>` : ''}
        </div>
        <div class="eyebrow mt-l">Antes de empezar</div><h3 class="mt-s">¿Con cuánta energía llegabas?</h3><div class="xs muted mb-s">1 agotado/a, arrastrándote · 5 fresco/a y con ganas</div>
        <div class="scale s5">${[1, 2, 3, 4, 5].map((n) => `<button class="${f.energia === n ? 'on' : ''}" data-en="${n}">${n}</button>`).join('')}</div>
        <div class="eyebrow mt-l">Al terminar</div><h3 class="mt-s">¿Cuánto te costó?</h3><div class="xs muted mb-s">1 muy suave, podrías seguir · 10 al límite, no daba más</div>
        <div class="scale s5">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `<button class="${f.coste === n ? 'on' : ''}" data-co="${n}">${n}</button>`).join('')}</div>
        <div class="field mt-l"><label>Comentario (opcional)</label><textarea data-com placeholder="Sensaciones, molestias, técnica…">${esc(f.comentario || '')}</textarea></div>
        <div class="sticky-foot"><button class="btn primary block lg upper" data-listo>Listo</button></div>`;
      bindCab(main, host);
      const guardarSens = () => {
        f.comentario = $('[data-com]', main).value;
        const ft = f.fotoId ? DB.get('fotos', f.fotoId) : null;
        if (ft) DB.parchar('fotos', ft.id, { energia: f.energia ?? null, coste: f.coste ?? null, comentario: (f.comentario || '').trim() }); // sin pisar la lectura de la IA
      };
      U.on(main, 'click', '[data-en]', (e, b) => { f.energia = Number(b.dataset.en); guardarSens(); pintarFlow(host); });
      U.on(main, 'click', '[data-co]', (e, b) => { f.coste = Number(b.dataset.co); guardarSens(); pintarFlow(host); });
      $('[data-listo]', main).onclick = () => { guardarSens(); flow = null; U.toast('Listo: te avisamos cuando la IA la lea', 'ok'); location.hash = '#/semana'; };
      return;
    }

    if (f.paso === 'libre') {
      main.innerHTML = cabFlow('Sesión libre', 'Nueva sesión') + `
        <form class="mt">
          <div class="field"><label>Fecha</label><input type="date" name="fecha" value="${f.fecha}"></div>
          <div class="field"><label>Tipo</label><select name="tipo">${Object.entries(Logic.TIPOS).filter(([k]) => k !== 'gimnasio').map(([k, t]) => `<option value="${k}" ${f.tipo === k ? 'selected' : ''}>${t.nombre}</option>`).join('')}</select></div>
          <div class="row gap"><div class="field" style="width:80px"><label>Series</label><input name="reps" inputmode="numeric" value="1"></div><div class="field grow"><label>De</label><input name="valor" inputmode="decimal" value="2000"></div>
          <div class="field" style="width:110px"><label>&nbsp;</label><select name="u"><option value="dist">metros</option><option value="km">km</option><option value="tiempo">minutos</option></select></div></div>
          <div class="photo-zone mb" data-zona-foto style="padding:14px" ${Logic.conFoto(f.tipo) ? '' : 'hidden'}><div class="small">¿Tenés foto de la pantalla?</div><div class="row gap mt-s" style="justify-content:center"><button type="button" class="btn sm primary" data-foto="camara">${ICON.camera} Cámara</button><button type="button" class="btn sm" data-foto="galeria">${ICON.image} Galería</button></div></div>
          <button class="btn primary block lg upper">Anotar a mano ›</button>
        </form>
        <input type="file" accept="image/*" capture="environment" data-in="camara" hidden><input type="file" accept="image/*" multiple data-in="galeria" hidden>`;
      bindCab(main, host);
      bindFotos(main, host);
      const selT = $('[name=tipo]', main);
      selT.onchange = () => {
        f.tipo = selT.value; f.fecha = $('[name=fecha]', main).value || f.fecha;
        if (Logic.porKm(f.tipo)) { f.paso = 'trote'; pintarFlow(host); return; } // el trote tiene su propia pantalla
        $('[data-zona-foto]', main).hidden = !Logic.conFoto(f.tipo);
      };
      $('form', main).onsubmit = (e) => {
        e.preventDefault();
        const d = U.formData(e.target);
        const reps = Math.max(1, Math.min(30, Number(d.reps) || 1));
        const num = Number(String(d.valor).replace(',', '.'));
        const valor = d.u === 'tiempo' ? Math.round(num * 60) : d.u === 'km' ? Math.round(num * 1000) : num;
        if (d.u === 'km') d.u = 'dist';
        if (!valor) { U.toast('Indicá la distancia o el tiempo.', 'error'); return; }
        const bloques = [{ reps, tipo: d.u, valor, descanso: 0 }];
        Object.assign(f, { fecha: d.fecha, tipo: d.tipo, titulo: U.descBloques(bloques), plan: U.seriesPlanas(bloques) });
        f.series = f.plan.map((s) => ({ metros: s.tipo === 'dist' ? s.valor : null, tiempo: s.tipo === 'tiempo' ? s.valor : null }));
        f.paso = 'serie'; f.idx = 0;
        pintarFlow(host);
      };
      return;
    }

    // Trote: sin foto ni IA, todo en una pantalla (del plan o libre)
    if (Logic.porKm(f.tipo) && (f.paso === 'modo' || f.paso === 'serie')) f.paso = 'trote';
    if (f.paso === 'trote') { pintarTrote(main, host); return; }
    if (f.paso === 'modo') {
      // ¿Ya lo anotó alguien de mi bote? Las series son las mismas para toda la tripulación
      const deTrip = f.tipo === 'agua' ? Logic.anotadoPorTripulacion(f.entrenoId, yo().id) : null;
      main.innerHTML = cabFlow(esc(f.titulo), U.cuando(f.fecha).toUpperCase()) + `
        <div class="small muted">${f.plan.length} serie${f.plan.length !== 1 ? 's' : ''} · anotás ${(f.anota || []).map((a) => Logic.ANOTA[a]).join(', ')}</div>
        ${deTrip ? `<div class="card mt" style="border-color:rgba(61,214,208,.45);background:rgba(61,214,208,.06)"><div class="row gap"><span class="cyan">${ICON.boat}</span><div class="grow"><b>${esc(Logic.nombreDep(deTrip.deportistaId))} ya anotó este trabajo</b><div class="xs muted">${esc(Logic.boteTxt(deTrip))} · ${U.fmtM(deTrip.metros)} · ${U.fmtTiempo(deTrip.parcial)} /500</div></div></div>
          <button class="btn primary block mt-s" data-trip="${deTrip.id}">Usar sus series</button><div class="xs muted mt-s">Vas a poder revisarlas y agregar tu pulso.</div></div>` : ''}
        <div class="photo-zone mt">
          <div class="ic">${ICON.camera}</div><b>Con foto (recomendado)</b>
          <div class="small muted mt-s">Foto a la pantalla de resumen o de intervalos. Podés subir varias.</div>
          <div class="row gap mt" style="justify-content:center"><button class="btn primary" data-foto="camara">${ICON.camera} Cámara</button><button class="btn" data-foto="galeria">${ICON.image} Galería</button></div>
        </div>
        ${f.tipo === 'ergo' && Logic.funcion('vivo') ? '<button class="btn block lg mt" data-vivo-ent style="border-color:rgba(61,214,208,.45);color:var(--cyan)">📶 Remar conectado al ergómetro</button>' : ''}
        <button class="btn block lg mt-s" data-mano>${ICON.edit} Anotar serie por serie</button>
        <input type="file" accept="image/*" capture="environment" data-in="camara" hidden><input type="file" accept="image/*" multiple data-in="galeria" hidden>`;
      bindCab(main, host);
      bindFotos(main, host);
      $('[data-mano]', main).onclick = () => { f.paso = 'serie'; f.idx = 0; pintarFlow(host); };
      const btnTrip = $('[data-trip]', main);
      if (btnTrip) btnTrip.onclick = () => {
        const x = DB.get('resultados', btnTrip.dataset.trip);
        const b = Logic.boteDe(x);
        f.series = x.series.map((s) => ({ metros: s.metros, tiempo: s.tiempo, spm: s.spm, ppm: null }));
        f.bote = b ? { ...b, asiento: Math.max(0, b.tripulacion.indexOf(yo().id)) } : null;
        f.condiciones = x.condiciones || null;
        f.grupo = x.grupo || null;
        f.fuente = 'tripulacion';
        f.paso = 'revisar';
        pintarFlow(host);
      };
      if ($('[data-vivo-ent]', main)) $('[data-vivo-ent]', main).onclick = () => { f.paso = 'vivo'; f.desde = 'modo'; pintarFlow(host); };
      return;
    }

    if (f.paso === 'vivo') { pintarVivo(main, host); return; }

    if (f.paso === 'revisar') {
      const res = Logic.armarResultado({ tipo: f.tipo, series: f.series });
      main.innerHTML = cabFlow('Revisá los datos', f.fuente === 'ergo' ? 'Del ergómetro' : f.fuente === 'tripulacion' ? 'De tu tripulación' : 'Leído con IA') + `
        <div class="thumbs mb">${f.fotos.map((x) => `<img src="${x.url}" alt="">`).join('')}</div>
        <div class="field"><label>Sesión</label><input class="input" data-titulo value="${esc(f.titulo)}" ${f.entrenoId ? 'readonly' : ''}></div>
        <div class="col gap-s">${f.series.map((s, i) => `<div class="card tight" data-i="${i}"><div class="row between mb-s"><span class="eyebrow muted">Serie ${i + 1}</span><span class="mono small green" data-p>${s.metros && s.tiempo ? U.fmtTiempo(Logic.ritmoTipo(f.tipo, s.metros, s.tiempo)) + ' ' + Logic.etqRitmo(f.tipo) : ''}</span></div>
          <div class="grid2" style="grid-template-columns:repeat(4,1fr);gap:6px">
            <input class="input sm-in" name="metros" inputmode="numeric" value="${s.metros ?? ''}" placeholder="m">
            <input class="input sm-in" name="tiempo" inputmode="decimal" value="${s.tiempo ? U.fmtTiempo(s.tiempo) : ''}" placeholder="tiempo">
            <input class="input sm-in" name="spm" inputmode="numeric" value="${s.spm ?? ''}" placeholder="spm">
            <input class="input sm-in" name="ppm" inputmode="numeric" value="${s.ppm ?? ''}" placeholder="ppm">
          </div></div>`).join('')}</div>
        <div class="card mt row between"><span class="small muted">Total</span><span class="mono" data-tot>${U.fmtM(res.metros)} · ${U.fmtTiempo(res.parcial)} ${Logic.etqRitmo(f.tipo)}</span></div>
        ${f.plan.length && f.plan.length !== f.series.length ? `<div class="small amber mt">El plan tenía ${f.plan.length} series y la foto ${f.series.length}. Revisá que esté bien.</div>` : ''}
        <div class="sticky-foot"><button class="btn primary block lg upper" data-ok>Todo bien ›</button></div>`;
      bindCab(main, host);
      const leer = () => {
        f.series = $$('[data-i]', main).map((c) => {
          const g = (n) => $(`[name=${n}]`, c).value.trim();
          const s = { metros: g('metros') ? Number(g('metros')) : null, tiempo: U.leerTiempo(g('tiempo')), spm: g('spm') ? Number(g('spm')) : null, ppm: g('ppm') ? Number(g('ppm')) : null };
          $('[data-p]', c).textContent = s.metros && s.tiempo ? U.fmtTiempo(Logic.ritmoTipo(f.tipo, s.metros, s.tiempo)) + ' ' + Logic.etqRitmo(f.tipo) : '';
          return s;
        });
        const r = Logic.armarResultado({ tipo: f.tipo, series: f.series.filter((s) => s.metros || s.tiempo) });
        $('[data-tot]', main).textContent = `${U.fmtM(r.metros)} · ${U.fmtTiempo(r.parcial)} ${Logic.etqRitmo(f.tipo)}`;
        if (!f.entrenoId) f.titulo = $('[data-titulo]', main).value;
      };
      main.addEventListener('input', leer);
      $('[data-ok]', main).onclick = () => { leer(); f.series = f.series.filter((s) => s.metros || s.tiempo); f.paso = f.tipo === 'agua' ? 'bote' : 'bienestar'; pintarFlow(host); };
      return;
    }

    if (f.paso === 'serie') {
      const plan = f.plan[f.idx] || { tipo: 'dist', valor: null };
      const s = f.series[f.idx] || (f.series[f.idx] = {});
      const objetivo = plan.tipo === 'dist' ? (Logic.porKm(f.tipo) && plan.valor >= 1000 ? `${+(plan.valor / 1000).toFixed(2)} km` : `${plan.valor} m`) : U.fmtDuracion(plan.valor);
      const campo = (k, lbl, sub, val, ph, oblig) => `<div class="row-f" data-campo="${k}"><div><div class="lbl" style="color:var(--text)">${lbl} ${oblig ? '<span class="tag green" style="font-size:9px;padding:1px 5px">obligatorio</span>' : ''}</div><div class="xs muted">${sub}</div></div><input name="${k}" value="${val ?? ''}" placeholder="${ph}" inputmode="${k === 'tiempo' ? 'decimal' : 'numeric'}" autocomplete="off"></div>`;
      main.innerHTML = cabFlow('', `${f.titulo} · ${f.idx + 1}/${f.series.length}`) + `
        <div class="rep-card">
          <div class="row-f"><div><div class="eyebrow">Serie ${f.idx + 1}/${f.series.length} · ${objetivo}</div><div class="xs muted">${plan.descanso ? 'descanso ' + U.fmtDuracion(plan.descanso) : 'anotá lo que marca la pantalla'}</div></div></div>
          ${plan.tipo === 'dist' ? campo('tiempo', 'Tiempo', `en los ${plan.valor} m · podés escribir 1.47.6`, s.tiempo ? U.fmtTiempo(s.tiempo) : '', '0:00.0', true) : campo('metros', 'Metros', `en ${U.fmtDuracion(plan.valor)}`, s.metros, '0', true)}
          ${pide('spm') && !Logic.porKm(f.tipo) ? campo('spm', 'Paladas por minuto', 'media de la serie', s.spm, '—', false) : ''}
          ${pide('ppm') ? campo('ppm', 'Pulso medio', 'al terminar', s.ppm, '—', false) : ''}
          <div class="row-f"><div><div class="lbl">${Logic.porKm(f.tipo) ? 'Ritmo por km' : 'Parcial /500m'} <span class="tag" style="font-size:9px;padding:1px 5px">auto</span></div><div class="auto" data-parc>—</div></div>${f.tipo !== 'ergo' ? '' : `<div style="text-align:right"><div class="lbl">Vatios <span class="tag" style="font-size:9px;padding:1px 5px">auto</span></div><div class="auto" data-w>—</div></div>`}</div>
        </div>
        <div class="sticky-foot row gap"><button class="icon-btn" style="width:52px;height:52px" data-prev ${f.idx === 0 ? 'disabled' : ''}>${ICON.left}</button><button class="btn primary grow lg upper" data-next>${f.idx < f.series.length - 1 ? `Serie ${f.idx + 2} ›` : 'Siguiente ›'}</button></div>`;
      bindCab(main, host);
      const calc = () => {
        const t = plan.tipo === 'dist' ? U.leerTiempo($('[name=tiempo]', main).value) : plan.valor;
        const m = plan.tipo === 'dist' ? plan.valor : Number($('[name=metros]', main).value);
        const p = m && t ? Logic.ritmoTipo(f.tipo, m, t) : null;
        $('[data-parc]', main).textContent = p ? U.fmtTiempo(p) + (Logic.porKm(f.tipo) ? ' /km' : '') : '—';
        if ($('[data-w]', main)) $('[data-w]', main).textContent = p ? U.vatiosDeParcial(p) + ' W' : '—';
        $$('.row-f[data-campo]', main).forEach((r) => r.classList.toggle('focus', r.contains(document.activeElement)));
      };
      main.addEventListener('input', calc);
      main.addEventListener('focusin', calc);
      calc();
      const first = $('.row-f[data-campo] input', main);
      if (first && !first.value) setTimeout(() => first.focus(), 50);
      $$('.row-f[data-campo] input', main).forEach((inp, i, arr) => inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (arr[i + 1]) arr[i + 1].focus(); else $('[data-next]', main).click(); } }));
      const guardar = () => {
        const g = (n) => { const el = $(`[name=${n}]`, main); return el ? el.value.trim() : ''; };
        if (plan.tipo === 'dist') { s.metros = plan.valor; s.tiempo = U.leerTiempo(g('tiempo')); } else { s.tiempo = plan.valor; s.metros = g('metros') ? Number(g('metros')) : null; }
        if (pide('spm') && !Logic.porKm(f.tipo)) s.spm = g('spm') ? Number(g('spm')) : null;
        if (pide('ppm')) s.ppm = g('ppm') ? Number(g('ppm')) : null;
      };
      $('[data-prev]', main).onclick = () => { guardar(); f.idx--; pintarFlow(host); };
      $('[data-next]', main).onclick = () => {
        guardar();
        if (!(plan.tipo === 'dist' ? s.tiempo : s.metros)) { U.toast(plan.tipo === 'dist' ? 'Anotá el tiempo de la serie.' : 'Anotá los metros de la serie.', 'error'); return; }
        if (f.idx < f.series.length - 1) f.idx++; else f.paso = f.tipo === 'agua' ? 'bote' : 'bienestar';
        pintarFlow(host);
      };
      return;
    }

    if (f.paso === 'bote') {
      const me = yo();
      const delPlan = f.entrenoId ? Logic.miBote(DB.get('entrenos', f.entrenoId), me.id) : null;
      main.innerHTML = cabFlow('¿En qué bote?', 'Bote') + `
        <div class="small muted mb">${delPlan ? `Tu entrenador te puso en <b>${esc(delPlan.barco.nombre)}</b> (${esc(delPlan.barco.clase)}). Si cambió algo, corregilo acá.` : 'Elegí el tipo de bote, tu asiento y con quién remaste. Así tus parciales se comparan con los del mismo bote.'}</div>
        <div class="card" data-bote></div>
        <div class="sticky-foot"><button class="btn primary block lg upper" data-sig>Siguiente ›</button></div>`;
      bindCab(main, host);
      const ctl = Registro.montarBote($('[data-bote]', main), me.id, f.bote || Registro.botePropuesto(me.id, null, f.entrenoId), f.condiciones);
      f._leerBote = () => { const x = ctl.leer(); f.bote = x.bote; f.condiciones = x.condiciones.viento || x.condiciones.agua ? x.condiciones : null; };
      $('[data-sig]', main).onclick = () => { f._leerBote(); f.paso = 'bienestar'; pintarFlow(host); };
      return;
    }

    if (f.paso === 'bienestar') {
      main.innerHTML = cabFlow('¿Cómo te fue?', 'Antes de enviar') + `
        <div class="small muted">Dos toques. Podés saltártelo, pero le dice a tu entrenador cosas que los metros no cuentan.</div>
        <div class="eyebrow mt-l">Antes de empezar</div><h3 class="mt-s">¿Con cuánta energía llegabas?</h3><div class="xs muted mb-s">1 agotado/a, arrastrándote · 5 fresco/a y con ganas</div>
        <div class="scale s5">${[1, 2, 3, 4, 5].map((n) => `<button class="${f.energia === n ? 'on' : ''}" data-en="${n}">${n}</button>`).join('')}</div>
        <div class="eyebrow mt-l">Al terminar</div><h3 class="mt-s">¿Cuánto te costó?</h3><div class="xs muted mb-s">1 muy suave, podrías seguir · 10 al límite, no daba más</div>
        <div class="scale s5">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `<button class="${f.coste === n ? 'on' : ''}" data-co="${n}">${n}</button>`).join('')}</div>
        <div class="field mt-l"><label>Comentario ${f.conComentario ? '<span class="green">· lo pide tu entrenador</span>' : '(opcional)'}</label><textarea data-com placeholder="Sensaciones, molestias, técnica…">${esc(f.comentario)}</textarea></div>
        <div class="sticky-foot"><div class="xs muted mb-s">energía ${f.energia || '–'}/5 · coste ${f.coste || '–'}/10</div><button class="btn primary block lg upper" data-env>Revisar y enviar</button></div>`;
      bindCab(main, host);
      U.on(main, 'click', '[data-en]', (e, b) => { f.energia = Number(b.dataset.en); f.comentario = $('[data-com]', main).value; pintarFlow(host); });
      U.on(main, 'click', '[data-co]', (e, b) => { f.coste = Number(b.dataset.co); f.comentario = $('[data-com]', main).value; pintarFlow(host); });
      $('[data-env]', main).onclick = () => { f.comentario = $('[data-com]', main).value; f.paso = 'final'; pintarFlow(host); };
      return;
    }

    if (f.paso === 'final') {
      const res = Logic.armarResultado({ series: f.series, tipo: f.tipo, ppm: f.ppmMedio, bote: f.bote, condiciones: f.condiciones, deportistaId: yo().id });
      main.innerHTML = cabFlow('Revisá y enviá', U.cuando(f.fecha).toUpperCase()) + `
        <div class="card hl"><div class="eyebrow">${esc(f.titulo || 'Sesión')}</div>
          <div class="grid3 mt"><div><div class="lbl">${Logic.porKm(f.tipo) ? 'Distancia' : 'Metros'}</div><div class="mono" style="font-size:20px;font-weight:700">${Logic.porKm(f.tipo) ? (res.metros ? kmTxt(res.metros) : '—') : U.fmtMetros(res.metros)}</div></div><div><div class="lbl">${Logic.porKm(f.tipo) ? 'Ritmo /km' : '/500 medio'}</div><div class="mono green" style="font-size:20px;font-weight:700">${U.fmtTiempo(res.parcial)}</div></div><div><div class="lbl">${f.tipo === 'agua' ? 'Spm' : f.tipo === 'ergo' ? 'Vatios' : 'Pulso'}</div><div class="mono" style="font-size:20px;font-weight:700">${(f.tipo === 'agua' ? res.spm : f.tipo === 'ergo' ? res.vatios : res.ppm) ?? '—'}</div></div></div></div>
        ${f.tipo === 'agua' ? `<div class="mt">${Registro.boteDetalle(res)}</div>` : ''}
        <div class="mt">${Registro.tablaSeries(res)}</div>
        <div class="small muted mt">${f.energia ? `Energía ${f.energia}/5 · ` : ''}${f.coste ? `Coste ${f.coste}/10` : ''}${f.comentario ? ` · “${esc(f.comentario)}”` : ''}</div>
        <div class="sticky-foot"><button class="btn primary block lg upper" data-guardar>${ICON.check} Enviar al entrenador</button></div>`;
      bindCab(main, host);
      $('[data-guardar]', main).onclick = () => {
        const me = yo();
        const r = DB.put('resultados', Logic.armarResultado({
          id: f.entrenoId ? `res_${f.entrenoId}_${me.id}` : undefined,
          deportistaId: me.id, entrenoId: f.entrenoId, fecha: f.fecha, tipo: f.tipo, titulo: f.titulo || 'Sesión libre',
          series: f.series, ...(f.ppmMedio ? { ppm: f.ppmMedio } : {}), energia: f.energia, coste: f.coste, comentario: f.comentario, fuente: f.fuente, creado: new Date().toISOString(), ...Logic.firma(),
          ...(f.tipo === 'agua' ? { bote: f.bote, condiciones: f.condiciones, grupo: f.grupo || (f.bote && f.bote.tripulacion.filter(Boolean).length > 1 ? U.uid() : null) } : {}),
        }));
        Fotos.resolver(me.id, f.entrenoId, f.fotoId, r);
        Registro.quitarAusencia(f.entrenoId, me.id);
        flow = null;
        const m = Logic.mejores(me.id);
        const record = r.series.some((s) => s.parcial && s.parcial === m.mejorParcial);
        U.toast(record ? '¡Enviado! 🔥 Nuevo mejor parcial' : '¡Enviado! Buen trabajo 💪', 'ok');
        location.hash = '#/datos';
      };
    }
  }
  /* ---------------- Trote a mano: de corrido o por series ---------------- */
  const kmTxt = (m) => `${String(+(m / 1000).toFixed(2)).replace('.', ',')} km`;
  const aNum = (v) => { const n = Number(String(v || '').trim().replace(',', '.')); return isFinite(n) && n > 0 ? n : 0; };
  // Lo que se escribe queda como texto en f.trote, así no se pierde al ir y volver
  function troteInicial(f) {
    // El trote es de corrido. Solo va por series si el plan tiene descansos (pasadas)
    const pasadas = f.plan.length > 1 && f.plan.some((p) => p.descanso);
    const t = { modo: pasadas ? 'series' : 'corrido', unidad: f.plan.some((p) => p.tipo === 'dist' && p.valor % 1000 && p.valor < 5000) ? 'm' : 'km', ppm: '' };
    const deSeg = (seg) => ({ min: String(Math.floor(seg / 60)), seg: seg % 60 ? U.pad(seg % 60) : '' });
    const fila = (p, unidad) => ({ dist: p.tipo === 'dist' && p.valor ? String(unidad === 'm' ? p.valor : +(p.valor / 1000).toFixed(3)) : '', ...(p.tipo === 'tiempo' && p.valor ? deSeg(p.valor) : { min: '', seg: '' }) });
    // Bloques seguidos (5 × 1 km sin descanso) son un solo trote de 5 km
    const tipoPlan = f.plan.length && f.plan.every((p) => p.tipo === f.plan[0].tipo) ? f.plan[0].tipo : null;
    t.uno = tipoPlan && !pasadas ? fila({ tipo: tipoPlan, valor: f.plan.reduce((a, p) => a + p.valor, 0) }, 'km') : { dist: '', min: '', seg: '' };
    t.filas = f.plan.length > 1 ? f.plan.map((p) => fila(p, t.unidad)) : [{ dist: '', min: '', seg: '' }];
    return t;
  }
  function pintarTrote(main, host) {
    const f = flow;
    const t = f.trote = f.trote || troteInicial(f);
    const corrido = t.modo === 'corrido';
    const filas = () => (t.modo === 'corrido' ? [t.uno] : t.filas);
    const datos = (x) => ({ metros: Math.round(aNum(x.dist) * (t.modo === 'corrido' || t.unidad === 'km' ? 1000 : 1)) || null, tiempo: aNum(x.min) * 60 + aNum(x.seg) || null });
    const ritmo = (d) => Logic.ritmoTipo(f.tipo, d.metros, d.tiempo);
    const raro = (p) => p && (p < 120 || p > 1200); // fuera de 2:00–20:00 por km: casi seguro un error al escribir
    const tiempoHTML = (x) => `<div class="trote-tiempo"><input class="input" data-k="min" inputmode="numeric" autocomplete="off" placeholder="min" aria-label="Minutos" value="${esc(x.min)}"><b>:</b><input class="input" data-k="seg" inputmode="numeric" autocomplete="off" placeholder="seg" aria-label="Segundos" value="${esc(x.seg)}"></div>`;
    const plan = f.entrenoId ? DB.get('entrenos', f.entrenoId) : null;
    main.innerHTML = cabFlow(f.entrenoId ? esc(f.titulo) : 'Trote', f.entrenoId ? U.cuando(f.fecha).toUpperCase() : 'Nueva sesión') + `
      ${plan && plan.bloques && plan.bloques.length ? `<div class="small muted mb">Plan: ${esc(U.descBloques(plan.bloques))}</div>` : ''}
      ${f.entrenoId ? '' : `<div class="field mt"><label>Fecha</label><input class="input" type="date" data-fecha max="${U.hoy()}" value="${f.fecha}"></div>`}
      ${corrido ? `<div class="card trote-uno" data-fila="0">
          <div class="field"><label>Distancia (km)</label><input class="input" data-k="dist" inputmode="decimal" autocomplete="off" placeholder="Ej: 5,3" value="${esc(t.uno.dist)}"></div>
          <div class="lbl mb-s">Tiempo</div>${tiempoHTML(t.uno)}
          <div class="xs muted mt-s">Si pasó de una hora, poné todo en minutos: 1 h 10 min son 70.</div></div>`
      : `<div class="card tight"><div class="row between gap mb"><span class="small muted">Distancia en</span><div class="seg"><button type="button" class="${t.unidad === 'km' ? 'on' : ''}" data-unidad="km">km</button><button type="button" class="${t.unidad === 'm' ? 'on' : ''}" data-unidad="m">metros</button></div></div>
          <div class="col gap">${t.filas.map((x, i) => `<div class="trote-fila" data-fila="${i}"><span class="mono dim">${i + 1}</span><input class="input" data-k="dist" inputmode="decimal" autocomplete="off" placeholder="${t.unidad === 'km' ? 'km' : 'm'}" aria-label="Distancia de la serie ${i + 1}" value="${esc(x.dist)}">${tiempoHTML(x)}<button type="button" class="icon-btn sm" data-quitar title="Quitar serie" ${t.filas.length === 1 ? 'disabled' : ''}>${ICON.x}</button><div class="xs muted trote-ritmo" data-ritmo></div></div>`).join('')}</div>
          <button type="button" class="btn block mt" data-mas>${ICON.plus} Agregar serie</button></div>`}
      <div class="card tight mt"><div class="row between mb-s" ${corrido ? 'hidden style="display:none"' : ''}><span class="small muted">Total</span><b class="mono" data-total></b></div><div class="row between"><span class="small muted">Ritmo por km</span><b class="mono green" data-ritmo-total></b></div><div class="xs amber mt-s" data-aviso hidden></div></div>
      <div class="field mt"><label>Pulso medio (opcional)</label><input class="input mono" data-ppm inputmode="numeric" autocomplete="off" placeholder="—" value="${esc(t.ppm)}"></div>
      <button type="button" class="link-btn small" data-modo-t="${corrido ? 'series' : 'corrido'}">${corrido ? '¿Hiciste pasadas con descanso? Anotar por series' : 'Fue todo de corrido'}</button>
      <div class="sticky-foot"><button class="btn primary block lg upper" data-sig>Siguiente ›</button></div>`;
    bindCab(main, host);
    const pintarTotales = () => {
      const ds = filas().map(datos), ok = ds.filter((d) => d.metros && d.tiempo);
      $$('[data-ritmo]', main).forEach((el, i) => { const p = ritmo(ds[i]); el.textContent = p ? `${U.fmtTiempo(p, 0)} /km` : ''; el.classList.toggle('amber', !!raro(p)); });
      const usar = corrido ? ds : ok, m = usar.reduce((a, d) => a + (d.metros || 0), 0), s = usar.reduce((a, d) => a + (d.tiempo || 0), 0), p = ritmo({ metros: m, tiempo: s });
      $('[data-total]', main).textContent = [m ? kmTxt(m) : '', s ? U.fmtTiempo(s, 0) : ''].filter(Boolean).join(' · ') || '—';
      $('[data-ritmo-total]', main).textContent = p ? `${U.fmtTiempo(p, 0)} /km` : '—';
      const malo = ds.some((d) => raro(ritmo(d))), av = $('[data-aviso]', main);
      av.hidden = !malo; av.textContent = malo ? 'Ese ritmo no parece posible: revisá la distancia y el tiempo.' : '';
      return { ds, ok, malo };
    };
    main.addEventListener('input', (e) => {
      const el = e.target, fila = el.closest('[data-fila]');
      if (fila && el.dataset.k) filas()[Number(fila.dataset.fila)][el.dataset.k] = el.value;
      if (el.matches('[data-ppm]')) t.ppm = el.value;
      if (el.matches('[data-fecha]') && el.value) f.fecha = el.value;
      pintarTotales();
    });
    // Enter (o "siguiente" del teclado) pasa al campo que sigue
    main.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || !e.target.dataset.k) return;
      e.preventDefault();
      const l = $$('[data-k], [data-ppm]', main); (l[l.indexOf(e.target) + 1] || e.target).focus();
    });
    U.on(main, 'click', '[data-modo-t]', (e, b) => { t.modo = b.dataset.modoT; pintarFlow(host); });
    U.on(main, 'click', '[data-unidad]', (e, b) => {
      if (b.dataset.unidad === t.unidad) return;
      t.filas.forEach((x) => { const n = aNum(x.dist); if (n) x.dist = String(b.dataset.unidad === 'm' ? Math.round(n * 1000) : +(n / 1000).toFixed(3)); });
      t.unidad = b.dataset.unidad; pintarFlow(host);
    });
    U.on(main, 'click', '[data-quitar]', (e, b) => { t.filas.splice(Number(b.closest('[data-fila]').dataset.fila), 1); pintarFlow(host); });
    U.on(main, 'click', '[data-mas]', () => {
      // La serie nueva copia la distancia de la anterior: casi siempre son iguales
      t.filas.push({ dist: t.filas[t.filas.length - 1].dist, min: '', seg: '' });
      pintarFlow(host);
      const u = $$('[data-fila]', host).pop(); if (u) $(t.filas[t.filas.length - 1].dist ? '[data-k=min]' : '[data-k=dist]', u).focus();
    });
    pintarTotales();
    $('[data-sig]', main).onclick = async () => {
      const { ds, ok, malo } = pintarTotales();
      const conAlgo = ds.filter((d) => d.metros || d.tiempo);
      if (!conAlgo.length || (!corrido && !ok.length)) { U.toast(corrido ? 'Anotá la distancia y el tiempo.' : 'Anotá la distancia y el tiempo de al menos una serie.', 'error'); return; }
      if (malo && !(await U.confirmar('Ese ritmo no parece posible. ¿Seguir igual?', { ok: 'Seguir igual' }))) return;
      if (corrido && !ok.length && !(await U.confirmar(`Falta ${ds[0].metros ? 'el tiempo' : 'la distancia'}: no se va a calcular el ritmo. ¿Seguir igual?`, { ok: 'Seguir igual' }))) return;
      const faltan = ds.length - ok.length;
      if (!corrido && faltan && !(await U.confirmar(`${faltan === 1 ? 'Hay 1 serie incompleta que no se va a guardar' : `Hay ${faltan} series incompletas que no se van a guardar`}. ¿Seguir igual?`, { ok: 'Seguir igual' }))) return;
      const ppm = Math.round(aNum(t.ppm)) || null;
      f.series = (corrido ? conAlgo : ok).map((d) => ({ ...d, spm: null, ppm: corrido ? ppm : null }));
      f.ppmMedio = ppm;
      if (!f.entrenoId) {
        const s0 = f.series[0], n = f.series.length, dist = (m) => (m >= 1000 ? kmTxt(m) : `${m} m`);
        f.titulo = n > 1 ? `Trote ${f.series.every((x) => x.metros === s0.metros) ? `${n} × ${dist(s0.metros)}` : `${n} series`}` : `Trote ${s0.metros ? dist(s0.metros) : `${Math.round(s0.tiempo / 60)} min`}`;
      }
      f.paso = 'bienestar'; pintarFlow(host);
    };
  }
  function bindCab(main, host) {
    const atras = $('[data-atras]', main);
    if (atras) atras.onclick = () => {
      const f = flow;
      if (f.paso === 'serie' && f.idx > 0) { f.idx--; }
      else if (f.paso === 'vivo') { PM5.desconectar(); soltarPantalla(); if (f.desde === 'modo') f.paso = 'modo'; else { flow = null; location.hash = '#/ergo'; return vErgo(host); } }
      else if (f.paso === 'bienestar' && f.tipo === 'agua') f.paso = 'bote';
      else if (f.paso === 'bienestar' && Logic.porKm(f.tipo)) f.paso = 'trote';
      else if (f.paso === 'bienestar' || f.paso === 'bote') { if (f._leerBote && f.paso === 'bote') f._leerBote(); if (f.fuente === 'foto' || f.fuente === 'ergo' || f.fuente === 'tripulacion') f.paso = 'revisar'; else { f.paso = 'serie'; f.idx = f.series.length - 1; } }
      else if (f.paso === 'final') f.paso = 'bienestar';
      else if (f.paso === 'serie' || f.paso === 'revisar') f.paso = f.entrenoId ? 'modo' : 'libre';
      else { flow = null; location.hash = '#/ergo'; return vErgo(host); }
      pintarFlow(host);
    };
    const salir = $('[data-salir]', main);
    if (salir) salir.onclick = async () => {
      if (await U.confirmar('¿Salir sin guardar?', { ok: 'Salir', peligro: true })) { if (flow && flow.paso === 'vivo') { PM5.desconectar(); soltarPantalla(); } document.body.classList.remove('vivo-on'); flow = null; location.hash = '#/semana'; }
    };
  }
  /* ---------------- Ergómetro en vivo (PM5 por Bluetooth) ---------------- */
  let wakeLock = null;
  let soltarVivo = null;
  async function mantenerPantalla() { try { if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) { /* no disponible */ } }
  // Pantalla horizontal: pantalla completa + giro forzado (Android Chrome). En iPhone no se puede
  // forzar: basta con girar el celular y el diseño se acomoda solo (CSS por orientación).
  const esHorizontal = () => !!document.fullscreenElement;
  async function ponerHorizontal() {
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
      if (screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape');
      return true;
    } catch (e) {
      if (document.fullscreenElement) { try { await document.exitFullscreen(); } catch (x) { /* nada */ } }
      return false;
    }
  }
  async function salirHorizontal() {
    try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) { /* nada */ }
    try { if (document.fullscreenElement) await document.exitFullscreen(); } catch (e) { /* nada */ }
  }
  function soltarPantalla() {
    salirHorizontal(); try { if (wakeLock) wakeLock.release(); } catch (e) { /* nada */ } wakeLock = null; if (soltarVivo) { soltarVivo(); soltarVivo = null; } }
  const fmtR = (s) => (s ? U.fmtTiempo(s) : '—');
  const fmtT = (s) => (s ? U.fmtTiempo(s, 0) : '0:00');
  function graficoRitmo(h) {
    const xs = h.slice(-80).filter((x) => x.ritmo && x.ritmo < 300);
    if (xs.length < 2) return '<div class="xs dim" style="margin:auto;text-align:center">El gráfico aparece cuando empezás a remar</div>';
    const W = 320, H = 90, min = Math.min(...xs.map((x) => x.ritmo)) - 2, max = Math.max(...xs.map((x) => x.ritmo)) + 2;
    const pts = xs.map((x, i) => `${((i / (xs.length - 1)) * W).toFixed(1)},${(((x.ritmo - min) / (max - min || 1)) * H).toFixed(1)}`).join(' ');
    return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" class="vg-svg"><polyline points="${pts}" fill="none" stroke="var(--cyan)" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>
      <div class="vg-pie"><span>${fmtR(min + 2)}</span><span>/500 por palada · arriba = más rápido</span><span>${fmtR(max - 2)}</span></div>`;
  }
  function pintarVivo(main, host) {
    const f = flow;
    const d = PM5.estado();
    if (!d || !d.conectado) {
      const ios = PM5.esIOS();
      // Si entró desde "Anotar", puede elegir qué entreno del plan va a remar
      const opciones = f.desde === 'elegir' ? ergoPendientes() : [];
      main.innerHTML = cabFlow('Conectar al ergómetro', f.titulo ? f.titulo.toUpperCase() : 'EN VIVO') + `
        ${opciones.length ? `<div class="field mt"><label>¿Qué entreno vas a remar?</label><select data-vivo-plan>
          ${opciones.map((e) => `<option value="${esc(e.id)}" ${e.id === f.entrenoId ? 'selected' : ''}>${esc(U.cuando(e.fecha))} · ${esc(e.titulo)}</option>`).join('')}
          <option value="" ${!f.entrenoId ? 'selected' : ''}>Remo libre (sin plan)</option></select>
          <div class="hint">Con un entreno elegido, la app te va marcando la serie y el objetivo.</div></div>` : ''}
        <div class="photo-zone mt"><div class="ic">📶</div><b>Ergómetro Concept2 con monitor PM5</b>
          <div class="small muted mt-s">1. En el monitor tocá <b>Conectar</b> (o el ícono de Bluetooth) para que se pueda encontrar.<br>2. Tocá el botón de abajo y elegí el <b>PM5</b> en la lista.</div>
          ${PM5.soportado() ? '<button class="btn primary lg mt" data-conectar>📶 Buscar el ergómetro</button>' : `<div class="small amber mt">${ios ? 'En iPhone, Safari no permite Bluetooth en páginas web. Abrí la app con el navegador <b>Bluefy</b> (gratis en el App Store) y conectá desde ahí.' : 'Este navegador no tiene Bluetooth. Abrí la app en <b>Chrome</b>.'}</div>`}
          <div class="small mt-s" data-estado></div>
        </div>
        <button class="btn block mt" data-demo>▶ Probar sin ergómetro</button>
        <div class="xs dim mt-s">Simula un PM5 remando${f.plan && f.plan.length ? ' el entreno elegido' : ''} para que veas la pantalla y elijas con ⚙ qué datos ver. No se guarda nada.</div>
        <div class="xs dim mt">Los datos se ven en vivo en el celular. Al terminar los pasás a tu entreno con un toque.</div>`;
      bindCab(main, host);
      const sel = $('[data-vivo-plan]', main);
      if (sel) sel.onchange = () => { flow = nuevoFlow(DB.get('entrenos', sel.value) || null, { paso: 'vivo', desde: 'elegir' }); pintarFlow(host); };
      $('[data-demo]', main).onclick = () => { PM5.demo(f.plan || []); mantenerPantalla(); pintarFlow(host); };
      const b = $('[data-conectar]', main);
      if (b) b.onclick = async () => {
        b.disabled = true; $('[data-estado]', main).textContent = 'Buscando…';
        try { await PM5.conectar(); mantenerPantalla(); pintarFlow(host); }
        catch (err) { b.disabled = false; $('[data-estado]', main).textContent = err && err.name === 'NotFoundError' ? 'No elegiste ningún ergómetro.' : 'No se pudo conectar: ' + (err.message || err); }
      };
      return;
    }
    const plan = f.plan || [];
    document.body.classList.add('vivo-on');
    main.innerHTML = cabFlow('', f.titulo ? f.titulo.toUpperCase() : 'Ergómetro en vivo') + `
      <div class="row gap mb-s"><span class="dot round" data-k="punto" style="background:var(--green)"></span><b class="small grow" data-k="nombre"></b><span class="tag" data-k="estado"></span><button type="button" class="btn sm" data-horizontal>${esHorizontal() ? 'Vertical' : '⟲ Horizontal'}</button><button type="button" class="btn sm" data-vivo-ajustes title="Elegir qué datos ver y de qué tamaño" aria-label="Elegir qué datos ver">⚙</button></div>
      ${d.demo ? '<div class="vivo-demo mb-s"><b>Modo prueba</b> · datos inventados, 3× más rápido · ⚙ para elegir qué ver</div>' : ''}
      ${plan.length ? '<div class="vivo-plan mb-s"><div class="row between"><b data-k="serieTxt"></b><span class="mono small" data-k="objTxt"></span></div><div class="vivo-pasos" data-k="pasos"></div></div>' : ''}
      ${vivoCuerpo()}
      <div class="vivo-foot"><button class="btn" data-desc>Desconectar</button><button class="btn primary grow upper" data-fin>${d.demo ? 'Terminar prueba' : 'Terminar y anotar ›'}</button></div>`;
    bindCab(main, host);
    const set = (k, v) => { const el = $(`[data-k="${k}"]`, main); if (el) el.textContent = v; };
    let ultGraf = 0;
    const pintar = (x) => {
      if (!main.isConnected) return;
      set('nombre', x.nombre + (x.conectado ? '' : ' · desconectado'));
      $('[data-k="punto"]', main).style.background = x.conectado ? 'var(--green)' : 'var(--red)';
      const enDescanso = !!(x.porIntervalos && x.descanso);
      set('estado', enDescanso ? 'Descanso' : x.estadoTxt);
      const ps0 = x.parciales.filter((p) => p.metros && p.tiempo);
      const ult = ps0[ps0.length - 1];
      const caja = $('[data-k="ritmo"]', main); const cajaT = caja && caja.closest('.vt'); if (cajaT) cajaT.classList.toggle('descanso', enDescanso);
      if (enDescanso) {
        // En el descanso: el tiempo de descanso grande, cómo salió la serie y cuál sigue
        set('ritmoLbl', 'Descanso');
        set('ritmo', x.restoDescanso ? fmtT(x.restoDescanso) : '—');
        const sig = plan.length ? Math.min(plan.length, ps0.length + 1) : null;
        const ps = sig ? plan[sig - 1] : null;
        set('ritmoSub', [ult ? `Última serie: ${U.fmtTiempo(U.parcialDe(ult.metros, ult.tiempo))} /500` : '', ps && ps0.length < plan.length ? `Sigue la ${sig} de ${plan.length}: ${ps.tipo === 'dist' ? U.fmtMetros(ps.valor) + ' m' : U.fmtDuracion(ps.valor)}` : ''].filter(Boolean).join(' · '));
      } else {
        set('ritmoLbl', '/500 ahora'); set('ritmo', fmtR(x.ritmo)); set('ritmoSub', '');
      }
      set('tiempo', fmtT(x.tiempo)); set('metros', U.fmtMetros(x.metros));
      set('spm', x.spm ?? '—'); set('vatios', x.vatios ?? '—'); set('ppm', x.ppm ?? '—'); set('cal', x.calorias ?? '—');
      set('ritmoProm', fmtR(x.ritmoProm)); set('vatiosProm', x.vatiosProm ? x.vatiosProm + ' W' : '—');
      set('distPalada', x.distPalada ? x.distPalada.toFixed(1) + ' m' : '—'); set('paladas', x.paladas || 0);
      set('fuerzaPico', x.fuerzaPico ? x.fuerzaPico + ' N' : '—'); set('fuerzaProm', x.fuerzaProm ? x.fuerzaProm + ' N' : '—');
      set('largo', x.largoPalada ? x.largoPalada.toFixed(2) + ' m' : '—');
      set('ratio', x.tiempoDrive && x.tiempoRecup ? `1 : ${(x.tiempoRecup / x.tiempoDrive).toFixed(1)}` : '—');
      set('drag', x.drag ?? '—');
      set('proy', x.proyectadoMetros ? `${U.fmtM(x.proyectadoMetros)}` : x.proyectadoTiempo ? fmtT(x.proyectadoTiempo) : '—');
      if (plan.length) {
        // Serie actual: la siguiente a las que ya cerró el monitor
        const hechas = x.porIntervalos ? ps0.length : (x.estado >= 10 ? 1 : 0);
        const i = Math.min(plan.length - 1, enDescanso ? hechas : x.porIntervalos ? hechas : 0);
        const s = plan[i];
        set('serieTxt', hechas >= plan.length ? `¡Listo! ${plan.length} de ${plan.length}` : `Serie ${i + 1} de ${plan.length}`);
        set('objTxt', `objetivo ${s.tipo === 'dist' ? U.fmtMetros(s.valor) + ' m' : U.fmtDuracion(s.valor)}`);
        $('[data-k="pasos"]', main).innerHTML = plan.map((_, k) => `<i class="${k < hechas ? 'done' : k === i ? 'on' : ''}"></i>`).join('');
      }
      const graf = $('[data-k="grafico"]', main);
      if (graf && Date.now() - ultGraf > 900) { ultGraf = Date.now(); graf.innerHTML = graficoRitmo(x.historial); }
      const ps = x.parciales.filter((p) => p.metros && p.tiempo);
      const tablaPar = $('[data-k="parciales"]', main);
      if (tablaPar) tablaPar.innerHTML = `<span class="vt-l">${x.porIntervalos ? 'Intervalos' : 'Parciales'}</span><div class="vp-lista">${ps.length ? ps.slice(-4).map((p) => `<div><span>${p.n}</span><b class="mono">${fmtR(U.parcialDe(p.metros, p.tiempo))}</b></div>`).join('') : '<div class="dim">—</div>'}</div>`;
      const fin = $('[data-fin]', main);
      if (fin) { fin.disabled = !x.demo && !PM5.aSeries().length; fin.classList.toggle('pulse', [10, 11, 12].includes(x.estado)); }
    };
    pintar(d);
    if (soltarVivo) soltarVivo();
    soltarVivo = PM5.escuchar(pintar);
    $('[data-horizontal]', main).onclick = async (ev) => {
      const b = ev.currentTarget;
      if (esHorizontal()) { await salirHorizontal(); b.textContent = '⟲ Horizontal'; return; }
      const ok = await ponerHorizontal();
      b.textContent = ok ? 'Vertical' : '⟲ Horizontal';
      if (!ok) U.toast('Girá el celular: la pantalla se acomoda sola en horizontal.', 'ok');
    };
    $('[data-vivo-ajustes]', main).onclick = () => ajustesVivo(host);
    $('[data-desc]', main).onclick = () => { const eraDemo = PM5.estado() && PM5.estado().demo; PM5.desconectar(); if (eraDemo) PM5.reiniciar(); soltarPantalla(); pintarFlow(host); };
    $('[data-fin]', main).onclick = () => {
      if (PM5.estado() && PM5.estado().demo) { PM5.desconectar(); PM5.reiniciar(); soltarPantalla(); pintarFlow(host); return; }
      const series = PM5.aSeries();
      if (!series.length) { U.toast('Todavía no hay datos para anotar.', 'error'); return; }
      PM5.desconectar(); soltarPantalla();
      f.series = series; f.fuente = 'ergo'; f.fotos = [];
      if (!f.entrenoId) { f.tipo = 'ergo'; f.titulo = series.length > 1 ? `${series.length} × ${U.fmtM(series[0].metros)}` : `${U.fmtM(series[0].metros)}`; }
      f.paso = 'revisar';
      pintarFlow(host);
    };
  }

  /* Qué datos se ven en la pantalla en vivo y de qué tamaño (se guarda en este celular) */
  const VIVO_DATOS = [
    ['ritmo', '/500 ahora', 'g'], ['tiempo', 'Tiempo', 'm'], ['metros', 'Metros', 'm'], ['spm', 'Paladas/min', 'm'],
    ['vatios', 'Vatios', 'm'], ['ppm', 'Pulso', 'm'], ['cal', 'Calorías', 'm'], ['grafico', 'Gráfico del /500', 'g'],
    ['ritmoProm', '/500 promedio', 'c'], ['vatiosProm', 'Vatios promedio', 'x'], ['distPalada', 'Metros por palada', 'x'],
    ['paladas', 'Paladas', 'x'], ['fuerzaPico', 'Fuerza pico', 'x'], ['fuerzaProm', 'Fuerza media', 'x'], ['largo', 'Largo de palada', 'x'],
    ['ratio', 'Ritmo drive : recup.', 'x'], ['drag', 'Drag factor', 'x'], ['proy', 'Proyectado', 'c'], ['parciales', 'Tabla de parciales', 'g'],
  ];
  const VIVO_BLOQUES = ['grafico', 'parciales']; // solo se muestran u ocultan
  const VIVO_CLAVE = 'remo-vivo-vista';
  const nombreDato = (k) => (VIVO_DATOS.find((x) => x[0] === k) || [k, k])[1];
  function vivoConfig() {
    let guardada = [];
    try { guardada = JSON.parse(localStorage.getItem(VIVO_CLAVE)) || []; } catch (e) { guardada = []; }
    const validos = new Set(VIVO_DATOS.map((x) => x[0]));
    const cfg = guardada.filter((x) => x && validos.has(x.k) && ['g', 'm', 'c', 'x'].includes(x.t));
    VIVO_DATOS.forEach(([k, , t]) => { if (!cfg.some((x) => x.k === k)) cfg.push({ k, t }); }); // datos nuevos al final
    return cfg;
  }
  const guardarVivoConfig = (cfg) => { try { localStorage.setItem(VIVO_CLAVE, JSON.stringify(cfg)); } catch (e) { /* nada */ } };

  // Arma el cuerpo fijo de la pantalla: filas que reparten todo el alto disponible.
  // Cada fila tiene un peso (los grandes pesan más) y los números se agrandan solos según su recuadro.
  // En vertical va todo en una columna en el orden elegido; en horizontal, los grandes a la izquierda.
  function vivoCuerpo() {
    const cfg = vivoConfig().filter((x) => x.t !== 'x');
    const tile = (k, t) => `<div class="vt vt-${t}${k === 'ritmo' ? ' vivo-ritmo' : ''}"><span class="vt-l" data-k="${k}Lbl">${esc(nombreDato(k))}</span><b class="mono vt-v" data-k="${k}">—</b>${k === 'ritmo' && t !== 'c' ? '<span class="vt-s" data-k="ritmoSub"></span>' : ''}</div>`;
    const filas = []; // { col, peso, n, inner }
    let grupo = null;
    const cerrar = () => {
      if (!grupo) return;
      const n = grupo.t === 'm' ? 3 : 2;
      for (let i = 0; i < grupo.ks.length; i += n) {
        const ks = grupo.ks.slice(i, i + n);
        filas.push({ col: 'der', peso: grupo.t === 'm' ? 1.6 : 0.75, n: ks.length, inner: ks.map((k) => tile(k, grupo.t)).join('') });
      }
      grupo = null;
    };
    cfg.forEach(({ k, t }) => {
      if (k === 'grafico') { cerrar(); filas.push({ col: 'der', peso: 1.5, n: 1, inner: '<div class="vt vt-graf" data-k="grafico"></div>' }); return; }
      if (k === 'parciales') { cerrar(); filas.push({ col: 'der', peso: 1.1, n: 1, inner: '<div class="vt vt-par" data-k="parciales"></div>' }); return; }
      if (t === 'g') { cerrar(); filas.push({ col: 'izq', peso: k === 'ritmo' ? 3 : 2.3, n: 1, inner: tile(k, 'g') }); return; }
      if (!grupo || grupo.t !== t) { cerrar(); grupo = { t, ks: [] }; }
      grupo.ks.push(k);
    });
    cerrar();
    if (!filas.length) return '<div class="vivo-cuerpo"><div class="empty" style="margin:auto">No elegiste ningún dato. Tocá ⚙ para elegir qué ver.</div></div>';
    const col = (c) => filas.map((f, i) => f.col !== c ? '' : `<div class="vr" style="order:${i};flex-grow:${f.peso};grid-template-columns:repeat(${f.n},minmax(0,1fr))">${f.inner}</div>`).join('');
    return `<div class="vivo-cuerpo"><div class="vc-col vc-izq">${col('izq')}</div><div class="vc-col vc-der">${col('der')}</div></div>`;
  }

  function ajustesVivo(host) {
    let cfg = vivoConfig();
    const aplicar = () => { guardarVivoConfig(cfg); if (flow && flow.paso === 'vivo') pintarFlow(host); };
    U.modal({
      titulo: 'Qué ver mientras remás', sub: 'Pantalla en vivo', ancho: 460,
      html: '<div class="small muted mb-s">Elegí el tamaño de cada dato o ocultalo. Con las flechas cambiás el orden. Se guarda en este celular.</div><div data-lista></div><div class="row gap end mt"><button class="btn ghost" data-reset>Restablecer</button><button class="btn primary" data-close>Listo</button></div>',
      onMount: (wrap) => {
        const lista = $('[data-lista]', wrap);
        const pintarLista = () => {
          lista.innerHTML = cfg.map((x, i) => {
            const bloque = VIVO_BLOQUES.includes(x.k);
            const ops = bloque ? [['g', 'Mostrar'], ['x', 'Oculto']] : [['g', 'Grande'], ['m', 'Mediano'], ['c', 'Chico'], ['x', 'Oculto']];
            return `<div class="vivo-cfg${x.t === 'x' ? ' off' : ''}"><span class="grow">${esc(nombreDato(x.k))}</span>
              <button class="icon-btn sm" data-mover="${i}" data-dir="-1" ${i === 0 ? 'disabled' : ''} aria-label="Subir">↑</button>
              <button class="icon-btn sm" data-mover="${i}" data-dir="1" ${i === cfg.length - 1 ? 'disabled' : ''} aria-label="Bajar">↓</button>
              <select class="input" data-tam="${i}" aria-label="Tamaño de ${esc(nombreDato(x.k))}">${ops.map(([v, t]) => `<option value="${v}" ${x.t === v || (bloque && v === 'g' && x.t !== 'x') ? 'selected' : ''}>${t}</option>`).join('')}</select></div>`;
          }).join('');
        };
        pintarLista();
        lista.addEventListener('change', (e) => { const sel = e.target.closest('[data-tam]'); if (!sel) return; cfg[+sel.dataset.tam].t = sel.value; pintarLista(); aplicar(); });
        lista.addEventListener('click', (e) => {
          const b = e.target.closest('[data-mover]'); if (!b) return;
          const i = +b.dataset.mover, j = i + +b.dataset.dir;
          if (j < 0 || j >= cfg.length) return;
          [cfg[i], cfg[j]] = [cfg[j], cfg[i]]; pintarLista(); aplicar();
        });
        $('[data-reset]', wrap).onclick = () => { try { localStorage.removeItem(VIVO_CLAVE); } catch (e) { /* nada */ } cfg = vivoConfig(); pintarLista(); aplicar(); };
      },
    });
  }

  function bindFotos(main, host) {
    U.on(main, 'click', '[data-foto]', (e, b) => { $(`[data-in="${b.dataset.foto}"]`, main).click(); });
    $$('input[type=file]', main).forEach((inp) => {
      inp.onchange = async () => {
        const files = [...inp.files]; inp.value = '';
        if (!files.length) return;
        flow.paso = 'leyendo'; pintarFlow(host);
        await leerFotos(host, files);
      };
    });
  }

  /* ---------------- Pesas ---------------- */
  function vPesas(host) {
    const main = vista(host);
    Pesas.vistaDeportista(main, yo(), () => vPesas(host));
  }

  /* ---------------- Tabla: comparar con los demás ---------------- */
  const medalla = (i) => ['🥇', '🥈', '🥉'][i] || String(i + 1);
  function vTabla(host) {
    const main = vista(host);
    const me = yo();
    const hoy = U.hoy();
    const eqs = misEquipos(me);
    // El último entreno de mi equipo que tiene parciales anotados
    const ult = DB.where('entrenos', (e) => e.fecha <= hoy && (e.tipo === 'ergo' || e.tipo === 'agua') && Logic.entrenoDeEquipo(e, eqs))
      .sort((a, b) => b.fecha.localeCompare(a.fecha) || (b.hora || '').localeCompare(a.hora || ''))
      .find((e) => DB.where('resultados', (r) => r.entrenoId === e.id && r.parcial).length);
    let cuerpo;
    if (!Logic.rankingsConfig().compararEntrenos) cuerpo = '<div class="empty">Tu entrenador desactivó la tabla por ahora.</div>';
    else if (!ult) cuerpo = '<div class="empty">Cuando tu equipo anote un entreno de ergómetro o de agua, acá vas a ver la tabla de parciales.</div>';
    else {
      const rs = DB.where('resultados', (r) => r.entrenoId === ult.id && r.parcial && !r.incompleto)
        .map((r) => ({ r, d: DB.get('deportistas', r.deportistaId) || { id: r.deportistaId, nombre: '—' } }))
        .sort((a, b) => a.r.parcial - b.r.parcial);
      const grupos = [['F', 'Chicas'], ['M', 'Chicos'], ['', 'Sin dato de sexo']]
        .map(([k, t]) => ({ k, t, l: rs.filter((x) => (x.d.sexo || '') === k) }))
        .filter((g) => g.l.length);
      // Mi grupo primero
      grupos.sort((a, b) => (b.k === (me.sexo || '') ? 1 : 0) - (a.k === (me.sexo || '') ? 1 : 0));
      const fila = (x, i, l) => {
        const yoMismo = x.d.id === me.id;
        const dif = i ? x.r.parcial - l[0].r.parcial : 0;
        const sub = [x.r.metros ? U.fmtM(x.r.metros) : '', x.r.tiempo ? U.fmtTiempo(x.r.tiempo) : '', x.r.spm ? Math.round(x.r.spm) + ' spm' : '', x.r.vatios ? x.r.vatios + ' W' : ''].filter(Boolean).join(' · ');
        return `<div class="rank ${yoMismo ? 'yo' : ''}"><span class="pos">${medalla(i)}</span><span class="avatar">${U.iniciales(x.d.nombre)}</span>
          <div class="grow" style="min-width:0"><b class="ellipsis" style="display:block">${esc(x.d.nombre)}${yoMismo ? ' <span class="tag cyan">Vos</span>' : ''}</b>${sub ? `<div class="xs muted ellipsis">${sub}</div>` : ''}</div>
          <div style="text-align:right"><div class="mono v">${U.fmtTiempo(x.r.parcial)}</div>${i ? `<div class="xs mono muted">+${dif.toFixed(1)} s</div>` : '<div class="xs green">mejor</div>'}</div></div>`;
      };
      const mio = rs.find((x) => x.d.id === me.id);
      const miGrupo = mio ? grupos.find((g) => g.l.includes(mio)) : null;
      const pos = miGrupo ? miGrupo.l.indexOf(mio) : -1;
      cuerpo = `<div class="card tight mb">
          <div class="xs muted">${esc(U.cuando(ult.fecha))} · ${esc(U.fechaCorta(ult.fecha))}</div>
          <h2 style="margin:2px 0">${esc(ult.titulo)}</h2>
          ${mio ? `<div class="row gap mt-s"><span class="big-num" style="font-size:30px">${pos + 1}º</span><div class="grow small">${miGrupo.l.length === 1 ? (miGrupo.k === 'M' ? 'Único en anotar' : 'Única en anotar') : `de ${miGrupo.l.length} ${esc(miGrupo.t.toLowerCase())}`} · tu parcial <b class="mono">${U.fmtTiempo(mio.r.parcial)}</b>${pos > 0 ? `<div class="xs muted">a <b class="mono">${(mio.r.parcial - miGrupo.l[0].r.parcial).toFixed(1)} s</b> /500 del primero</div>` : miGrupo.l.length > 1 ? '<div class="xs green">¡Tenés el mejor parcial!</div>' : ''}</div></div>` : '<div class="small muted mt-s">No anotaste este entreno.</div>'}
        </div>
        <div class="xs muted mb">Ordenado por parcial /500 promedio: cuanto más bajo, más rápido.</div>
        ${grupos.map((g) => `<div class="row between mt mb-s"><span class="eyebrow">${g.t}</span><span class="xs muted">${g.l.length}</span></div>${g.l.map((x, i) => fila(x, i, g.l)).join('')}`).join('')}`;
    }
    main.innerHTML = `<a href="#/datos" class="eyebrow">‹ Mis datos</a><h1>Tabla</h1><div class="small muted mb">Parciales del último entreno</div>${cuerpo}`;
  }

  /* ---------------- Perfil ---------------- */
  function vPerfil(host, sub) {
    const main = vista(host);
    const me = yo();
    if (sub === 'barcos') {
      const bs = DB.all('barcos').filter((b) => Logic.esShell(b) && !b.retirado).sort((a, b) => a.nombre.localeCompare(b.nombre));
      main.innerHTML = `<a href="#/perfil" class="eyebrow">‹ Perfil</a><h1>Barcos del club</h1><div class="small muted mb">Tocá un barco para ver su estado y reportar una incidencia.</div>
        <div class="col gap-s">${bs.map((b) => `<div class="card tight click ${b.estado === 'fuera' ? 'hl-red' : ''}" data-b="${b.id}"><div class="row between"><b>${esc(b.nombre)}</b>${b.estado === 'fuera' ? '<span class="tag red">Fuera de servicio</span>' : ''}</div><div class="xs muted">${esc(b.clase)} · shell</div></div>`).join('')}</div>`;
      U.on(main, 'click', '[data-b]', (e, c) => {
        const b = DB.get('barcos', c.dataset.b);
        const incs = DB.where('incidencias', (i) => i.barcoId === b.id && !i.resuelta);
        U.modal({
          titulo: b.nombre, sub: `${b.clase} · shell`, ancho: 440,
          html: `${b.estado === 'fuera' ? '<div class="tag red mb">Fuera de servicio</div>' : '<div class="tag green mb">Operativo</div>'}${b.notas ? `<div class="small muted mb">${esc(b.notas)}</div>` : ''}
            ${incs.length ? `<div class="lbl mb-s">Incidencias abiertas</div>${incs.map((i) => `<div class="small mb-s">• ${esc(i.texto)} <span class="xs muted">(${U.fechaCorta(i.fecha)})</span></div>`).join('')}` : '<div class="small muted mb">Sin incidencias abiertas.</div>'}
            <button class="btn danger block mt" data-rep>${ICON.alert} Reportar incidencia</button>`,
          onMount: (el, close) => { $('[data-rep]', el).onclick = () => { close(); Coach.incidenciaModal({ barcoId: b.id }, () => vPerfil(host, 'barcos')); }; },
        });
      });
      return;
    }
    if (sub === 'calculadora') {
      main.innerHTML = `<a href="#/perfil" class="eyebrow">‹ Perfil</a><h1>Calculadora</h1><div class="small muted mb">Parcial /500 ↔ vatios (fórmula Concept2).</div>${Coach.calculadoraHTML()}`;
      $$('.grid2', main).forEach((g) => { g.style.gridTemplateColumns = '1fr'; });
      Coach.bindCalculadora(main);
      return;
    }
    const total = Logic.resultadosDep(me.id).reduce((a, r) => a + (r.metros || 0), 0);
    main.innerHTML = `
      <div class="row gap-l mt"><span class="avatar lg" style="width:60px;height:60px;font-size:20px">${U.iniciales(me.nombre)}</span><div><h2>${esc(me.nombre)}</h2><div class="small muted">${esc(Logic.nombresEquipos(me) || 'Sin equipo')} · ${esc(DB.club.nombre)}</div></div></div>
      <div class="grid3 mt"><div class="kpi"><div class="lbl" style="font-size:9.5px">Mejor /500</div><div class="v">${(() => { const m = Logic.mejores(me.id); return m.mejorParcial ? U.fmtTiempo(m.mejorParcial) : '—'; })()}</div></div><div class="kpi"><div class="lbl" style="font-size:9.5px">Sesiones</div><div class="v">${Logic.resultadosDep(me.id).length}</div></div><div class="kpi"><div class="lbl" style="font-size:9.5px">Metros total</div><div class="v">${U.fmtKm(total)}</div></div></div>
      ${Wrapped.bannerHTML(me.id) ? `<div class="mt">${Wrapped.bannerHTML(me.id)}</div>` : ''}
      <div class="eyebrow mt-l mb-s">Ajustes</div>
      <div class="card flush list">
        ${Metas.instalarHTML()}
        ${Metas.notifHTML()}
        ${App.temaHTML()}
        ${Gemini.tieneClave() ? `<div class="list-item click" data-clave-ia>${ICON.sparkle}<span class="grow">Clave temporal de Gemini<div class="xs muted">Guardada solo en este celular</div></span><span class="dim">${ICON.right}</span></div>` : ''}
      </div>
      <details class="plegable card mt-l"><summary><span class="grow">Mis datos personales</span><span class="xs muted">${[me.peso ? me.peso + ' kg' : '', me.altura ? me.altura + ' cm' : ''].filter(Boolean).join(' · ') || 'Completalos'}</span></summary>
      <form class="mt" data-f><div class="form-grid">
        <div class="field"><label>Nacimiento</label><input type="date" name="nacimiento" value="${esc(me.nacimiento || '')}"></div>
        <div class="field"><label>Sexo</label><select name="sexo"><option value="">—</option><option value="F" ${me.sexo === 'F' ? 'selected' : ''}>Femenino</option><option value="M" ${me.sexo === 'M' ? 'selected' : ''}>Masculino</option></select></div>
        <div class="field"><label>Peso (kg)</label><input name="peso" inputmode="decimal" value="${esc(me.peso || '')}"></div>
        <div class="field"><label>Altura (cm)</label><input name="altura" inputmode="numeric" value="${esc(me.altura || '')}"></div>
      </div><button class="btn primary">Guardar</button><div class="xs muted mt-s">El peso se usa para calcular tus vatios por kilo.</div></form></details>
      <button class="btn block mt-l" data-logout>${ICON.logout} Cerrar sesión</button>`;
    $('[data-f]', main).onsubmit = (e) => {
      e.preventDefault();
      const f = U.formData(e.target);
      DB.put('deportistas', { ...me, ...f, peso: f.peso ? Number(String(f.peso).replace(',', '.')) : null, altura: f.altura ? Number(f.altura) : null });
      U.toast('Guardado', 'ok');
    };
    U.on(main, 'click', '[data-clave-ia]', async () => { await Gemini.pedirClave(); vPerfil(host); });
    U.on(main, 'click', '[data-logout]', () => App.logout());
  }

  return { render };
})();
