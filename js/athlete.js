/* ============================================================
   REMO · App del deportista (móvil)
   Semana · Mis datos · Ergo (anotar, con foto + IA) ·
   Calendario · Perfil
   ============================================================ */
const Athlete = (() => {
  const { esc, $, $$ } = U;
  const st = { semana: U.lunes(U.hoy()), dia: U.hoy(), metrica: 'parcial', periodo: 'temp', tbModo: 'entreno', tbEnt: '', tbRk: '', ses: { medio: 'ergo' } };
  let flow = null; // estado del registro en curso
  let enviado = null; // resultado recién enviado (para la pantalla de «Enviado»)

  const yo = () => DB.get('deportistas', DB.session.userId) || { id: DB.session.userId, nombre: DB.session.nombre, equipoId: null };
  const vista = (host) => { document.body.classList.remove('vivo-on', 'anotando'); const v = document.createElement('div'); v.className = 'ath-page'; host.replaceChildren(v); return v; };

  function montar(root, tab) {
    if (!$('.ath-app', root)) {
      root.innerHTML = `<div class="ath-app"><div class="ath-main"></div>
        <nav class="tabbar">
          <a href="#/semana" data-tab="semana">${ICON.cal}<span>Semana</span></a>
          <a href="#/datos" data-tab="datos">${ICON.chart}<span>Mis datos</span></a>
          <a href="#/ergo" data-tab="ergo" class="center" data-anotar><span class="ic">${ICON.plus}</span><span>Anotar</span></a>
          <a href="#/pesas" data-tab="pesas">${ICON.pesa}<span>Pesas</span></a>
          <a href="#/perfil" data-tab="perfil">${ICON.user}<span>Perfil</span></a>
        </nav></div>`;
      // Al tocar una pestaña se marca y se cambia de pantalla en el acto,
      // sin esperar el "click" (que en el celular llega un poco después)
      $('.tabbar', root).addEventListener('pointerdown', (e) => {
        const a = e.target.closest('a[data-tab]');
        if (!a || e.button > 0) return;
        if (enviado && a.dataset.tab === 'ergo') { enviado = null; if (location.hash === '#/ergo') return App.route(); }
        $$('.tabbar a', root).forEach((x) => x.classList.toggle('on', x === a));
        if (location.hash !== a.getAttribute('href')) location.hash = a.getAttribute('href');
      });
    }
    $$('.tabbar a', root).forEach((a) => a.classList.toggle('on', a.dataset.tab === tab));
    return $('.ath-main', root);
  }

  function render(root, path) {
    const [v, a] = path.replace(/^#\//, '').split('/');
    const vistas = { semana: vSemana, entreno: vEntreno, calendario: vCalendario, datos: vDatos, ergo: vErgo, tabla: vTabla, pesas: vPesas, perfil: vPerfil, logros: vLogros };
    const tab = vistas[v] ? v : 'semana';
    if (tab !== 'ergo') enviado = null;
    // Las pantallas sin pestaña propia marcan la pestaña desde la que se abren
    const host = montar(root, { tabla: 'datos', entreno: 'semana', calendario: 'semana', logros: 'perfil' }[tab] || tab);
    window.scrollTo(0, 0);
    vistas[tab](host, a);
  }

  /* ---------------- Semana ---------------- */
  // Equipos del deportista (null = sin equipo: ve lo de todo el club)
  const misEquipos = (me) => { const l = Logic.equiposDe(me); return l.length ? l : null; };
  const zonaTag = (e) => { const z = Logic.normZona(e.categoria); return z ? `<span class="cat-tag" style="--c:${Logic.CATEGORIAS[z].color}" title="${esc(Logic.CATEGORIAS[z].desc)}">${Logic.CATEGORIAS[z].nombre}</span>` : ''; };
  const tipoTxt = (e) => (Logic.TIPOS[e.tipo] || Logic.TIPOS.otro).nombre;
  const evComp = (x) => x.tipo === 'competicion';
  const cifrasHTML = (e, id) => { const l = Logic.cifrasEntreno(e, id); return l.length ? `<div class="cifras mt">${l.map((x) => `<div><b>${esc(x.v)}</b><span>${esc(x.t)}</span></div>`).join('')}</div>` : ''; };
  // ¿Se puede anotar este entreno?
  const seAnota = (e) => !!(e.anota && e.anota.length);
  // Las marcas de un día: ● anotado · ○ falta · ◆ test · bandera de competición
  function marcasDia(d, eqId, depId) {
    const es = Logic.entrenosDia(d, eqId);
    const comp = Logic.eventosDe(eqId).some((e) => evComp(e) && d >= e.fecha && d <= (e.fechaFin || e.fecha));
    return es.slice(0, 3).map((x) => `<i class="${x.esTest ? 'test' : Logic.resultadoDe(x.id, depId) ? 'lleno' : Logic.ausenciaDe(x.id, depId) ? 'falto' : ''}"></i>`).join('') + (comp ? ICON.flag : '');
  }
  const LEYENDA = `<div class="leyenda marcas-l"><span class="marcas"><i class="lleno"></i>Anotado</span><span class="marcas"><i></i>Pendiente</span><span class="marcas"><i class="test"></i>Test</span><span class="marcas">${ICON.flag}Competición</span></div>`;
  function boteHTML(e, me) {
    const mb = Logic.miBote(e, me.id);
    if (mb) return `<div class="row gap mt" style="align-items:flex-start">${ICON.boat}<div class="grow">Vas en <b>${esc(mb.barco.nombre)}</b> (${esc(mb.barco.clase)}), ${esc(mb.asiento.toLowerCase())}${mb.sinBote ? ', bote a confirmar' : ''}${mb.companeros.length ? `<div class="small muted">Con ${esc(mb.companeros.join(', '))}</div>` : ''}</div></div>`;
    return e.tipo === 'agua' && Logic.botesDe(e).length ? `<div class="small muted mt-s">Botes: ${esc(Logic.botesTxt(e))}. Todavía no te asignaron bote.</div>` : '';
  }
  // Lo que ya pasó con el entreno (anotado, no fue) o los botones para anotarlo
  function accionesEnt(e, me, conDetalle = true) {
    const hoy = U.hoy(), res = Logic.resultadoDe(e.id, me.id), aus = res ? null : Logic.ausenciaDe(e.id, me.id);
    const det = conDetalle ? `<button class="btn" data-detalle="${e.id}">Detalle</button>` : '';
    if (res) return `<div class="corte"></div><div class="row gap"><span class="green">${ICON.check}</span><span class="grow">Anotado${res.parcial ? `: <b>${U.fmtTiempo(res.parcial)}</b> ${Logic.etqRitmo(res.tipo)}` : ''}</span><button class="btn sm" data-detalle="${e.id}">Ver</button></div>`;
    if (aus) return `<div class="corte"></div><div class="row gap"><span class="grow">${e.fecha < hoy ? 'No fuiste' : e.fecha === hoy ? 'Hoy no vas' : 'Avisaste que no vas'}${Logic.txtAusencia(aus) ? `<div class="small muted">${esc(Logic.txtAusencia(aus))}</div>` : ''}</span><button class="btn sm" data-no-fui="${e.id}">${e.fecha < hoy ? 'Sí fui' : 'Sí voy'}</button>${conDetalle ? `<button class="btn sm" data-detalle="${e.id}">Detalle</button>` : ''}</div>`;
    return `<div class="acciones mt">${seAnota(e) && e.fecha <= hoy ? `<button class="btn primary" data-go="#/ergo/${e.id}">Anotar</button>` : ''}<button class="btn" data-no-fui="${e.id}">${e.fecha <= hoy ? 'No fui' : 'No voy'}</button>${det}</div>`;
  }
  function tarjetaEnt(e, me, etiqueta) {
    const desc = U.descBloques(e.bloques), pausa = (e.bloques || []).length === 1 && e.bloques[0].reps > 1 && e.bloques[0].descanso;
    return `<div class="card work-card" data-abrir="${e.id}">
        <div class="row between"><span>${etiqueta}${e.hora ? `, ${esc(e.hora)}` : ''}</span><span class="row gap-s">${e.esTest ? '<span class="tag amber">Test</span>' : ''}${zonaTag(e)}</span></div>
        <div class="titulo-xl mt-s">${esc(e.titulo || tipoTxt(e))}</div>
        <div class="muted mt-s">${esc(tipoTxt(e))}${pausa ? `, ${esc(U.fmtDuracion(pausa).replace("'", ' min'))} de pausa` : desc && desc !== e.titulo ? `, ${esc(desc)}` : ''}</div>
        ${e.bloques && e.bloques.length ? `<div class="mt">${Charts.trabajo(e)}</div>` : ''}
        ${cifrasHTML(e, me.id)}
        ${boteHTML(e, me)}
        ${e.notas ? `<div class="small muted mt" style="white-space:pre-wrap">${esc(e.notas)}</div>` : ''}
        ${accionesEnt(e, me)}</div>`;
  }
  const filaProx = (e, hoy) => `<button class="fila" data-detalle="${e.id}"><span class="prox-f"><span>${e.fecha === U.addDias(hoy, 1) ? 'Mañana' : `${U.DIAS[U.diaSemana(e.fecha)].slice(0, 3)} ${U.parse(e.fecha).getDate()}`}</span><b>${esc(e.hora || '')}</b></span><span class="grow" style="min-width:0"><b>${esc(e.titulo || tipoTxt(e))}</b><span class="sub" style="display:block">${esc(tipoTxt(e))}</span></span>${zonaTag(e)}${ICON.right}</button>`;
  function vSemana(host) {
    const main = vista(host);
    const me = yo(), hoy = U.hoy(), sem = U.semanaDe(st.semana);
    if (!sem.includes(st.dia)) st.dia = sem.includes(hoy) ? hoy : sem[0];
    const eqF = misEquipos(me);
    const ents = Logic.entrenosDia(st.dia, eqF);
    const nAvisos = Metas.avisosPara(me.id).length, racha = Metas.racha(me.id);
    const prox = DB.where('entrenos', (e) => e.fecha > (st.dia > hoy ? st.dia : hoy) && Logic.entrenoDeEquipo(e, eqF)).sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.hora || '').localeCompare(b.hora || '')).slice(0, 4);
    const ev = Logic.eventosDe(eqF).find((x) => (x.fechaFin || x.fecha) >= hoy);
    const corto = (d) => `${U.parse(d).getDate()} ${U.MESES_CORTO[U.parse(d).getMonth()]}`;
    const dia = `${U.DIAS[U.diaSemana(st.dia)]} ${U.parse(st.dia).getDate()}`;
    main.innerHTML = `
      <div class="cab"><h1>Semana</h1>${racha >= 2 ? `<a class="chapa" href="#/logros" title="Semanas seguidas entrenando">${racha} semanas</a>` : ''}<button class="icon-btn ${nAvisos ? 'con-punto' : ''}" data-avisos aria-label="Avisos${nAvisos ? `: ${nAvisos} sin leer` : ''}">${ICON.campana}</button></div>
      <div class="en-dos pila">
      <div class="pila">
        <div class="vidrio sem">
          <div class="sem-cab"><button class="icon-btn" data-sem="-1" aria-label="Semana anterior">${ICON.left}</button><button class="link" style="color:inherit;background:none;border:0" data-sem="0" title="Volver a hoy"><b>${corto(sem[0]).replace(U.MESES_CORTO[U.parse(sem[6]).getMonth()], '').trim()} al ${corto(sem[6])}</b></button><button class="icon-btn" data-sem="1" aria-label="Semana siguiente">${ICON.right}</button></div>
          <div class="days7">${sem.map((d) => `<button class="d ${d === st.dia ? 'on' : ''} ${d === hoy ? 'hoy' : ''}" data-dia="${d}" aria-label="${U.DIAS[U.diaSemana(d)]} ${U.parse(d).getDate()}"><div class="w">${U.DIAS[U.diaSemana(d)].slice(0, 2)}</div><div class="n">${U.parse(d).getDate()}</div><div class="marcas">${marcasDia(d, eqF, me.id)}</div></button>`).join('')}</div>
          ${LEYENDA}
        </div>
        ${st.dia === hoy ? '' : `<button class="btn sm navy" data-sem="0" style="align-self:center">Volver a hoy</button>`}
        ${ents.length ? ents.map((e) => tarjetaEnt(e, me, st.dia === hoy ? 'Hoy' : dia)).join('') : `<div class="empty">${ICON.cal}<b>${st.dia === hoy ? 'Hoy no hay entreno' : `${dia}: sin entreno`}</b>${st.dia <= hoy ? 'Si entrenaste por tu cuenta, anotalo igual.<div class="mt"><a class="btn navy" href="#/ergo">Anotar un trabajo</a></div>' : 'Todavía no hay nada programado para este día.'}</div>`}
      </div>
      <div class="pila">
        ${Metas.avisosHTML(me.id)}
        ${Admin.avisoDepHTML()}
        ${Fotos.avisoDepHTML(me.id)}
        ${prox.length || ev ? `<div class="card"><h3 class="mb-s">Lo que viene</h3><div class="filas">${prox.map((e) => filaProx(e, hoy)).join('')}${ev ? evRow(ev) : ''}</div></div>` : ''}
        <a class="btn block vidrio" href="#/calendario">Ver calendario completo</a>
      </div></div>`;
    U.on(main, 'click', '[data-sem]', (x, b) => { const n = Number(b.dataset.sem); st.semana = n === 0 ? U.lunes(hoy) : U.addDias(st.semana, 7 * n); st.dia = n === 0 ? hoy : U.semanaDe(st.semana)[0]; vSemana(host); });
    U.on(main, 'click', '[data-dia]', (x, b) => { st.dia = b.dataset.dia; vSemana(host); });
    $('[data-avisos]', main).onclick = () => U.modal({ titulo: 'Avisos', ancho: 460, html: Metas.avisosHTML(me.id) || `<div class="empty">${ICON.campana}<b>Estás al día</b>Acá aparecen los avisos de tu entrenador y del club.</div>`, onClose: () => vSemana(host) });
    bindEnt(main, me, () => vSemana(host));
  }
  // Los botones que tienen todas las tarjetas de entrenos y eventos
  function bindEnt(main, me, re) {
    U.on(main, 'click', '[data-go]', (ev, b) => { location.hash = b.dataset.go; });
    U.on(main, 'click', '[data-no-fui]', (ev, b) => { const e = DB.get('entrenos', b.dataset.noFui), estaba = Logic.ausenciaDe(e.id, me.id); Registro.marcarNoFui(e, me.id, re); if (!estaba) motivoModal(e, me, re); });
    U.on(main, 'click', '[data-detalle]', (ev, b) => { location.hash = '#/entreno/' + b.dataset.detalle; });
    U.on(main, 'click', '[data-abrir]', (ev, b) => { if (!ev.target.closest('button, a')) location.hash = '#/entreno/' + b.dataset.abrir; });
    U.on(main, 'click', '[data-ev-va]', (ev, b) => { const [id, va] = b.dataset.evVa.split('|'); Logic.confirmarEvento(DB.get('eventos', id), me.id, va === '1'); U.toast(va === '1' ? 'Confirmaste que vas' : 'Avisaste que no podés ir', 'ok'); re(); });
  }
  // Ya quedó marcado: el motivo es opcional, con un toque
  function motivoModal(e, me, re) {
    U.modal({ titulo: e.fecha <= U.hoy() ? '¿Por qué no fuiste?' : '¿Por qué no vas?', sub: 'Ya le avisamos a tu entrenador. El motivo es opcional.', ancho: 420,
      html: `<div class="row gap-s wrap">${Object.entries(Logic.MOTIVOS_AUS).map(([k, t]) => `<button type="button" class="btn" data-motivo="${k}">${t}</button>`).join('')}</div><button type="button" class="btn ghost block mt" data-close>Prefiero no decir</button>`,
      onMount: (el, close) => U.on(el, 'click', '[data-motivo]', (ev, b) => { const a = Logic.ausenciaDe(e.id, me.id); if (a) DB.put('asistencia', { ...a, motivo: b.dataset.motivo }); close(); re(); }) });
  }

  /* ---------------- Detalle del entreno (pantalla completa) ---------------- */
  function vEntreno(host, id) {
    const e = DB.get('entrenos', id);
    if (!e) { location.hash = '#/semana'; return; }
    const main = vista(host), me = yo(), hoy = U.hoy(), re = () => vEntreno(host, id);
    const res = Logic.resultadoDe(e.id, me.id), bl = e.bloques || [];
    const botes = e.tipo === 'agua' ? Logic.botesArmados(e) : [];
    const fecha = U.fechaLarga(e.fecha);
    main.innerHTML = `
      <div class="cab"><button class="icon-btn" data-volver aria-label="Volver">${ICON.left}</button><span class="grow"></span><button class="icon-btn" data-compartir aria-label="Compartir">${ICON.compartir}</button></div>
      <div class="en-dos pila">
      <div class="pila">
        <div class="card"><div class="row between"><span class="muted">${esc(fecha[0].toUpperCase() + fecha.slice(1))}${e.hora ? `, ${esc(e.hora)}${e.horaFin ? ` a ${esc(e.horaFin)}` : ''}` : ''}</span><span class="row gap-s">${e.esTest ? '<span class="tag amber">Test</span>' : ''}${zonaTag(e)}</span></div>
          <div class="titulo-xl mt-s">${esc(e.titulo || tipoTxt(e))}</div>
          <div class="muted mt-s">${esc(tipoTxt(e))}, ${esc(Logic.eqDeEntreno(e).nombre)}</div>
          ${bl.length ? `<div class="mt">${Charts.trabajo(e, { alto: 84 })}</div>` : ''}${cifrasHTML(e, me.id)}
          ${bl.length ? `<div class="corte"></div><div class="filas">${bl.map((b) => `<div class="fila" style="padding:9px 0"><b class="grow">${esc(U.descBloques([{ ...b, descanso: 0 }]))}</b>${b.reps > 1 && b.descanso ? `<span class="muted">pausa ${esc(U.fmtDuracion(b.descanso))}</span>` : ''}</div>`).join('')}</div>` : ''}
          ${boteHTML(e, me)}
          ${res ? '' : accionesEnt(e, me, false)}</div>
        ${e.notas ? `<div class="card"><h3>Indicaciones</h3><div class="mt-s" style="white-space:pre-wrap">${esc(e.notas)}</div></div>` : ''}
        ${seAnota(e) && !res ? `<div class="card tight small"><span class="muted">Se anota:</span> ${e.anota.map((k) => esc(Logic.ANOTA[k] || k)).join(', ')}${e.conComentario ? ' y un comentario' : ''}</div>` : ''}
        ${botes.map((x) => `<div class="card"><div class="row between"><b>${esc(x.barco ? x.barco.nombre : x.nombre)}</b><span class="tag">${esc(x.clase)}</span></div>${Charts.casco(x.clase, x.asientos.map((d) => (d ? Logic.nombreDep(d) : null)), x.asientos.indexOf(me.id))}<div class="small muted">${x.asientos.map((d, i) => `${Logic.nombreAsiento(x.clase, i)}: ${d ? esc(Logic.nombreDep(d)) : 'vacío'}`).join(', ')}</div></div>`).join('')}
      </div>
      <div class="pila">
        ${res ? `<div class="card"><div class="row between"><h3>Tu resultado</h3><button class="btn sm" data-editar>Editar</button></div>
          <div class="cifras mt">${[[U.fmtTiempo(res.parcial), Logic.porKm(res.tipo) ? 'promedio por km' : 'promedio por 500 m', res.parcial], [U.fmtM(res.metros), 'en total', res.metros], [res.spm && Math.round(res.spm), 'paladas', res.spm], [`${res.coste} de 10`, 'esfuerzo', res.coste]].filter((x) => x[2]).map((x) => `<div><b>${x[0]}</b><span>${x[1]}</span></div>`).join('')}</div>
          ${Charts.porSerie(res, e.ritmo)}
          ${res.comentario ? `<div class="small muted mt">“${esc(res.comentario)}”</div>` : ''}
          <button class="btn block mt" data-ver-res>${Graficos.hay(res) ? 'Ver gráficos y todos los datos' : 'Ver todos los datos'}</button></div>` : ''}
        ${Logic.rankingsConfig().compararEntrenos ? tablaEnt(e, me) : ''}
      </div></div>`;
    $('[data-volver]', main).onclick = () => { if (history.length > 1) history.back(); else location.hash = '#/semana'; };
    $('[data-compartir]', main).onclick = async () => {
      const t = [e.titulo, `${fecha}${e.hora ? ', ' + e.hora : ''}`, U.descBloques(bl), e.notas, res && res.parcial ? `Mi resultado: ${U.fmtTiempo(res.parcial)} ${Logic.etqRitmo(res.tipo)}` : ''].filter(Boolean).join('\n');
      try { if (navigator.share) await navigator.share({ title: e.titulo, text: t }); else { await navigator.clipboard.writeText(t); U.toast('Copiado: pegalo donde quieras', 'ok'); } } catch (x) { if (x.name !== 'AbortError') U.toast('No se pudo compartir', 'error'); }
    };
    if (res) { $('[data-editar]', main).onclick = () => Registro.editorModal({ deportistaId: me.id, resultado: res, entreno: e, onGuardado: re }); $('[data-ver-res]', main).onclick = () => detalleResultado(res, re); }
    U.on(main, 'click', '[data-tb-sexo]', (x, b) => { st.tbSexo = b.dataset.tbSexo; re(); });
    bindEnt(main, me, re);
  }
  // Tabla de un entreno: chicos y chicas por separado, con el propio marcado
  const segSexo = (grupos, k) => (grupos.length > 1 ? `<div class="seg">${grupos.map((g) => `<button type="button" class="${g.k === k ? 'on' : ''}" data-tb-sexo="${g.k}">${g.k ? g.t : 'Sin dato'}</button>`).join('')}</div>` : '');
  const grupoVisto = (grupos, me) => grupos.find((g) => g.k === st.tbSexo) || grupos.find((g) => g.k === Logic.sexoDe(me)) || grupos[0];
  const filaRank = (d, i, v, sub, me) => `<div class="rank ${d.id === me.id ? 'yo' : ''}"><span class="pos">${i + 1}</span><span class="avatar">${U.iniciales(d.nombre)}</span><div class="grow" style="min-width:0"><b class="ellipsis" style="display:block">${d.id === me.id ? 'Vos' : esc(d.nombre)}</b>${sub ? `<div class="xs muted ellipsis">${sub}</div>` : ''}</div><span class="v">${v}</span></div>`;
  function tablaEnt(e, me, titulo = 'Tabla del entreno') {
    const rs = DB.where('resultados', (r) => r.entrenoId === e.id && r.parcial && !r.incompleto).map((r) => ({ r, d: DB.get('deportistas', r.deportistaId) || { id: r.deportistaId, nombre: '—' } })).sort((a, b) => a.r.parcial - b.r.parcial);
    if (!rs.length) return '';
    const grupos = Logic.porSexo(rs, Logic.sexoDe(me)), g = grupoVisto(grupos, me), pos = g.l.findIndex((x) => x.d.id === me.id);
    return `<div class="card"><div class="row between gap wrap"><h3>${titulo}</h3>${segSexo(grupos, g.k)}</div>
      ${pos >= 0 ? `<div class="mt-s">Quedaste <b>${pos + 1}º de ${g.l.length}</b>${pos ? `, a ${(g.l[pos].r.parcial - g.l[0].r.parcial).toFixed(1).replace('.', ',')} s por 500 m ${g.k === 'F' ? 'de la primera' : 'del primero'}` : g.l.length > 1 ? ', con el mejor parcial' : ''}.</div>` : ''}
      <div class="mt-s">${g.l.map((x, i) => filaRank(x.d, i, U.fmtTiempo(x.r.parcial), [x.r.metros ? U.fmtM(x.r.metros) : '', x.r.spm ? Math.round(x.r.spm) + ' paladas' : '', i ? `+${(x.r.parcial - g.l[0].r.parcial).toFixed(1).replace('.', ',')} s` : ''].filter(Boolean).join(', '), me)).join('')}</div></div>`;
  }

  /* ---------------- Eventos y calendario completo ---------------- */
  const evFechas = (x) => { const a = U.parse(x.fecha), b = U.parse(x.fechaFin || x.fecha); return x.fechaFin && x.fechaFin !== x.fecha ? `${a.getDate()}${a.getMonth() === b.getMonth() ? '' : ' ' + U.MESES_CORTO[a.getMonth()]} al ${b.getDate()} ${U.MESES_CORTO[b.getMonth()]}` : `${a.getDate()} ${U.MESES_CORTO[a.getMonth()]}`; };
  function evRow(x) {
    return `<div class="fila"><span class="prox-f"><span>${U.DIAS[U.diaSemana(x.fecha)].slice(0, 3)}</span><b>${evFechas(x).replace(/ al .*/, '')}</b></span><div class="grow" style="min-width:0"><b>${esc(x.nombre)}</b><div class="sub">${evComp(x) ? 'Competición' : 'Evento del club'}${x.lugar ? ', ' + esc(x.lugar) : ''}</div></div>${evComp(x) ? ICON.flag : ''}</div>`;
  }
  function evCard(x, me) {
    const conv = (x.convocados || []).includes(me.id), c = Logic.confirmacionDe(x.id, me.id), paso = (x.fechaFin || x.fecha) < U.hoy();
    return `<div class="card"><div class="row between gap"><span class="muted">${esc(evFechas(x))}${x.lugar ? ', ' + esc(x.lugar) : ''}</span>${conv ? `<span class="tag ${c ? (c.va ? 'green' : 'red') : 'cyan'}">${c ? (c.va ? 'Vas' : 'No vas') : g(me, 'Convocado', 'Convocada')}</span>` : ''}</div>
      <h2 class="mt-s">${esc(x.nombre)}</h2>${x.notas ? `<div class="small muted mt-s" style="white-space:pre-wrap">${esc(x.notas)}</div>` : ''}
      ${conv && !paso ? `<div class="row gap mt wrap"><button class="btn ${c && c.va ? 'navy' : 'primary'} grow" data-ev-va="${x.id}|1">${c && c.va ? 'Confirmado' : 'Confirmar que voy'}</button><button class="btn" data-ev-va="${x.id}|0">No puedo ir</button></div>` : ''}</div>`;
  }
  const g = (me, m, f) => (Logic.sexoDe(me) === 'F' ? f : Logic.sexoDe(me) === 'M' ? m : `${m}/a`);
  function vCalendario(host) {
    const main = vista(host), me = yo(), hoy = U.hoy(), eqF = misEquipos(me), re = () => vCalendario(host);
    st.mes = st.mes || hoy.slice(0, 7); st.calF = st.calF || 'todo';
    if (!st.calDia || !st.calDia.startsWith(st.mes)) st.calDia = hoy.startsWith(st.mes) ? hoy : st.mes + '-01';
    const [y, m] = st.mes.split('-').map(Number), ini = U.lunes(st.mes + '-01'), fin = U.iso(new Date(y, m, 0));
    const deDia = (d) => Logic.entrenosDia(d, eqF).filter((e) => st.calF === 'todo' || (st.calF === 'test' && e.esTest));
    const evDia = (d) => (st.calF === 'test' ? [] : Logic.eventosDe(eqF).filter((x) => d >= x.fecha && d <= (x.fechaFin || x.fecha) && (st.calF === 'todo' || evComp(x))));
    const dias = []; for (let d = ini; d <= fin || U.diaSemana(d) !== 1; d = U.addDias(d, 1)) dias.push(d);
    const mk = (d) => deDia(d).slice(0, 3).map((x) => `<i class="${x.esTest ? 'test' : Logic.resultadoDe(x.id, me.id) ? 'lleno' : ''}"></i>`).join('') + (evDia(d).some(evComp) ? ICON.flag : evDia(d).length ? '<i class="lleno"></i>' : '');
    const es = deDia(st.calDia), evs = evDia(st.calDia);
    const prox = Logic.eventosDe(eqF).filter((x) => x.fecha > hoy && !evs.includes(x)).slice(0, 5);
    const t = `${U.DIAS[U.diaSemana(st.calDia)]} ${U.parse(st.calDia).getDate()}`;
    main.innerHTML = `<div class="cab"><a class="icon-btn" href="#/semana" aria-label="Volver">${ICON.left}</a><h1 class="chico">Calendario</h1></div>
      <div class="en-dos pila"><div class="pila">
        <div class="seg" style="align-self:flex-start">${[['todo', 'Todo'], ['test', 'Tests'], ['comp', 'Competiciones']].map(([k, n]) => `<button class="${st.calF === k ? 'on' : ''}" data-cal-f="${k}">${n}</button>`).join('')}</div>
        <div class="card" style="padding:12px 12px 16px"><div class="sem-cab"><button class="icon-btn" data-mes="-1" aria-label="Mes anterior">${ICON.left}</button><b>${U.mesTitulo(y, m - 1)}</b><button class="icon-btn" data-mes="1" aria-label="Mes siguiente">${ICON.right}</button></div>
          <div class="mes mt-s">${['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'].map((x) => `<span class="wh">${x}</span>`).join('')}${dias.map((d) => (d.startsWith(st.mes) ? `<button class="${d === st.calDia ? 'on' : ''} ${d === hoy ? 'hoy' : ''} ${d < hoy ? 'pasado' : ''}" data-cal-dia="${d}">${U.parse(d).getDate()}<span class="marcas">${mk(d)}</span></button>` : '<span></span>')).join('')}</div>${LEYENDA}</div>
      </div><div class="pila">
        ${evs.map((x) => evCard(x, me)).join('')}
        ${es.map((e) => tarjetaEnt(e, me, t)).join('')}
        ${evs.length || es.length ? '' : `<div class="empty">${ICON.cal}<b>${t}</b>No hay nada para este día.</div>`}
        ${prox.length ? `<h3 style="margin:6px 4px 0">Próximos eventos</h3>${prox.map((x) => evCard(x, me)).join('')}` : ''}
      </div></div>`;
    U.on(main, 'click', '[data-cal-f]', (x, b) => { st.calF = b.dataset.calF; re(); });
    U.on(main, 'click', '[data-mes]', (x, b) => { const d = new Date(y, m - 1 + Number(b.dataset.mes), 1); st.mes = U.iso(d).slice(0, 7); re(); });
    U.on(main, 'click', '[data-cal-dia]', (x, b) => { st.calDia = b.dataset.calDia; re(); });
    bindEnt(main, me, re);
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
    const metricas = [['parcial', Logic.nombreRitmo(Registro.delCat(delMedio, st.ses))], ...(st.ses.medio === 'ergo' ? [['t2000', '2000 m'], ['vatios', 'Vatios']] : []), ['ppm', 'Pulso'], ['metros', 'Metros']];
    if (!metricas.some(([k]) => k === st.metrica)) st.metrica = 'parcial';
    const met = Logic.METRICAS[st.metrica];
    const desde = st.periodo === '1m' ? U.addDias(hoy, -31) : st.periodo === '3m' ? U.addDias(hoy, -91) : st.periodo === '6m' ? U.addDias(hoy, -183) : '0000';
    const delCat = Registro.delCat(delMedio, st.ses);
    const rs = delCat.filter((r) => r.fecha >= desde && met.de(r) != null);
    const ult = rs[rs.length - 1], prev = ult && rs.slice(0, -1).filter((r) => Logic.categoriaDe(r) === Logic.categoriaDe(ult)).pop(); // contra el anterior de la misma zona
    const best = rs.reduce((a, r) => (!a || (met.menorEsMejor ? met.de(r) < met.de(a) : met.de(r) > met.de(a)) ? r : a), null);
    const delta = ult && prev ? met.de(ult) - met.de(prev) : null;
    const peor = delta !== null && (met.menorEsMejor ? delta > 0 : delta < 0);
    const m = Logic.mejores(me.id);
    // En el agua, el mejor /500 respeta el filtro de bote (un 4x va más rápido que un 1x)
    const mejorAgua = delCat.filter((r) => r.parcial && !r.incompleto).reduce((a, r) => (!a || r.parcial < a.parcial ? r : a), null);
    const mesAct = hoy.slice(0, 7);
    const metrosMes = delMedio.filter((r) => r.fecha.startsWith(mesAct)).reduce((a, r) => a + (r.metros || 0), 0);
    const objDe = (t) => (me.objetivos || []).find((o) => o.tipo === t);
    const meta = st.metrica === 't2000' ? (objDe('2000') || {}).meta : st.metrica === 'parcial' && st.ses.cat === 'z2' ? (objDe('z2') || {}).meta : null;
    const obj2k = st.ses.medio === 'ergo' && objDe('2000'), px = obj2k && Metas.progreso(obj2k, me.id);
    const cifra = (v, t) => `<div><b>${v}</b><span>${t}</span></div>`;
    const difTxt = delta === null ? '' : `${['parcial', 't2000'].includes(st.metrica) ? Math.abs(delta).toFixed(1).replace('.', ',') + ' s' : met.fmt(Math.abs(delta))} ${met.menorEsMejor ? (delta > 0 ? 'más lento' : 'más rápido') : delta > 0 ? 'más' : 'menos'} que el ${U.fechaCorta(prev.fecha)}`;
    main.innerHTML = `
      <div class="cab"><h1>Mis datos</h1></div>
      <div class="mb">${Registro.toggleMedio(todos, st.ses)}</div>
      <div class="en-dos pila"><div class="pila">
      <div class="card">
        <div class="row between top gap"><div>${st.ses.medio === 'ergo' ? `<div class="muted">Mejor 2000</div><div class="titulo-xl">${m.mejor2000 ? U.fmtTiempo(m.mejor2000) : '—'}</div><div class="small muted">${m.mejor2000Res ? U.fechaMedia(m.mejor2000Res.fecha) : 'Todavía no hiciste un 2000'}</div>`
          : `<div class="muted">Mejor ${Logic.porKm((delCat[0] || {}).tipo) ? 'por km' : 'por 500 m'}${mejorAgua && Logic.claseDe(mejorAgua) ? `, ${Logic.claseDe(mejorAgua)}` : ''}</div><div class="titulo-xl">${mejorAgua ? U.fmtTiempo(mejorAgua.parcial) : '—'}</div><div class="small muted">${mejorAgua ? U.fechaMedia(mejorAgua.fecha) : 'Sin datos todavía'}</div>`}</div>
          <div class="cifras" style="flex-direction:column;gap:10px;text-align:right">${st.ses.medio === 'ergo' ? cifra(m.mejorParcial ? U.fmtTiempo(m.mejorParcial) : '—', 'mejor 500 m') : cifra(delMedio.length, delMedio.length === 1 ? 'trabajo' : 'trabajos')}${cifra(U.fmtKm(metrosMes).replace(' k', ' km'), 'este mes')}</div></div>
        <div class="corte"></div>
        <div class="row between gap wrap"><select class="input sel-met" data-met-sel aria-label="Qué ver en el gráfico">${metricas.map(([k, t]) => `<option value="${k}" ${st.metrica === k ? 'selected' : ''}>${t}</option>`).join('')}</select>${ult ? `<div class="small" style="text-align:right"><b>${met.fmt(met.de(ult))}</b> <span class="muted">el ${U.fechaCorta(ult.fecha)}</span>${difTxt ? `<div class="${peor ? 'muted' : 'green'}">${difTxt}</div>` : ''}</div>` : ''}</div>
        <div class="mt">${Charts.linea(Registro.seriesCategoria(rs, met.de, (r) => r.titulo), { invertir: met.menorEsMejor, fmt: met.fmt, area: true, mejor: true, puntos: true, alto: 230, ancho: 380, meta })}</div>
        <div class="seg seg-medio mt" style="width:100%">${[['1m', '1 mes'], ['3m', '3 meses'], ['6m', '6 meses'], ['temp', 'Todo']].map(([k, t]) => `<button class="${st.periodo === k ? 'on' : ''}" data-per="${k}" style="padding:8px 4px">${t}</button>`).join('')}</div>
        ${rs.length ? '<div class="small muted mt-s">Tocá un punto para ver el trabajo.</div>' : ''}
      </div>
      <div class="chips-scroll">${Registro.chipsCategoria(todos, st.ses)}</div>
      ${px ? `<div class="card">${Metas.objetivoHTML(obj2k, px, true)}</div>` : ''}
      </div><div class="pila">
      <div class="card"><h3 class="mb">Entrenamientos</h3><div data-sesiones></div></div>
      <a class="card tight fila" style="padding:16px 18px" href="#/tabla" data-ir-tabla>${ICON.users}<b class="grow">Compararte con tus compañeros</b>${ICON.right}</a>
      </div></div>`;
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
    const env = enviado && DB.get('resultados', enviado);
    if (env && (!entrenoId || env.entrenoId === entrenoId)) return pintarEnviado(host, env);
    enviado = null; // abrió otro entreno para anotar
    if (entrenoId) {
      const e = DB.get('entrenos', entrenoId);
      if (!e) { location.hash = '#/ergo'; return; }
      const r = Logic.resultadoDe(e.id, me.id);
      if (r && (!flow || flow.entrenoId !== e.id)) { location.replace('#/entreno/' + e.id); return; }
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
      paso: 'modo', energia: null, coste: null, comentario: '', fuente: 'manual', fotos: [], bote: null, condiciones: null, grupo: null, ...extra,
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
    const vivo = Logic.funcion('vivo'), tile = (attr, ic, t) => `<button class="tile" ${attr}>${ic}${t}</button>`;
    // Los últimos trabajos distintos que hizo por su cuenta o del plan, para repetirlos
    const vistos = new Set();
    const recientes = Logic.resultadosDep(me.id).slice().reverse().filter((r) => (r.series || []).length && !r.incompleto && ['ergo', 'agua', 'carrera'].includes(r.tipo) && r.titulo && !vistos.has(r.titulo) && vistos.add(r.titulo)).slice(0, 3);
    main.innerHTML = `
      <div class="cab"><h1>Anotar</h1><span class="paso">1 de 4</span></div>
      <div class="en-dos pila"><div class="pila">
      ${principal ? `<div class="card anotar-hoy">
          <div class="row between gap"><span>${principal.fecha === hoy ? 'Hoy' : esc(U.cuando(principal.fecha)[0].toUpperCase() + U.cuando(principal.fecha).slice(1))}${principal.hora ? ', ' + esc(principal.hora) : ''}</span>${zonaTag(principal)}</div>
          <h2 class="mt-s" style="font-size:28px">${esc(principal.titulo)}</h2>
          <div class="muted mt-s">${esc(tipoTxt(principal))}${U.descBloques(principal.bloques) && U.descBloques(principal.bloques) !== principal.titulo ? ', ' + esc(U.descBloques(principal.bloques)) : ''}</div>
          <div class="mt">${Charts.trabajo(principal, { alto: 46 })}</div>
          <h3 class="mt">¿Cómo lo anotás?</h3>
          <div class="anotar-modos mt-s">
            ${Logic.conFoto(principal.tipo) ? `<button class="modo primary" data-p-foto>${ICON.camera}<span><b>Foto de la pantalla</b><small>La IA lee los datos y vos revisás</small></span></button>` : ''}
            <button class="modo ${Logic.conFoto(principal.tipo) ? '' : 'primary'}" data-p-mano>${ICON.edit}<b>A mano</b><small>Distancia y tiempo</small></button>
            ${principal.tipo === 'ergo' && vivo ? `<button class="modo vivo" data-p-vivo>${ICON.bt || ICON.ergo}<b>En vivo</b><small>Conectado al PM5</small></button>` : ''}
            ${Logic.conFoto(principal.tipo) ? `<button class="modo" data-p-galeria>${ICON.image}<b>Galería</b><small>Una foto que ya sacaste</small></button>` : ''}
          </div>
          <button class="btn ghost block mt-s" data-p-nofui>No fui a este entreno</button>
        </div>`
      : `<div class="card"><h3>Sacale una foto a la pantalla</h3><div class="muted mt-s">Del ergómetro o del cuenta remadas. La IA lee los datos y vos revisás.</div>
          <div class="row gap mt wrap"><button class="btn primary grow" data-foto="camara">${ICON.camera} Sacar foto</button><button class="btn" data-foto="galeria">Galería</button></div>
          <div class="small muted mt">No te queda ningún entreno del plan sin anotar.</div></div>`}
      <div class="small" data-estado></div>
      </div><div class="pila">
      ${Fotos.listaDepHTML(me.id)}
      ${otros.length ? `<div class="card"><h3 class="mb-s">También sin anotar</h3><div class="filas">${otros.map((e) => `<button class="fila" data-ent="${e.id}"><span class="grow" style="min-width:0"><b>${esc(e.titulo)}</b><span class="sub" style="display:block">${esc(U.cuando(e.fecha))}, ${esc(tipoTxt(e).toLowerCase())}</span></span>${zonaTag(e)}${ICON.right}</button>`).join('')}</div></div>` : ''}
      <div class="card"><h3>¿Hiciste otra cosa?</h3><div class="tiles mt-s">${tile('data-libre', ICON.ergo, 'Ergo')}${tile('data-libre="agua"', ICON.boat, 'Agua')}${tile('data-ir-pesas', ICON.pesa, 'Gimnasio')}${tile('data-trote', ICON.pasos, 'Trote')}${tile('data-libre="otro"', ICON.puntos, 'Otro')}</div>
        ${vivo ? `<button class="btn block mt" data-vivo>${ICON.bt || ''} Conectar al ergómetro</button>` : ''}</div>
      ${recientes.length ? `<div class="card"><h3 class="mb-s">Repetir un trabajo reciente</h3><div class="filas">${recientes.map((r) => `<button class="fila" data-repetir="${r.id}"><span class="grow" style="min-width:0"><b>${esc(r.titulo)}</b><span class="sub" style="display:block">${esc(U.cuando(r.fecha))}${r.parcial ? `, ${U.fmtTiempo(r.parcial)} ${Logic.etqRitmo(r.tipo)}` : ''}</span></span>${ICON.right}</button>`).join('')}</div></div>` : ''}
      </div></div>
      <input type="file" accept="image/*" capture="environment" data-in="camara" hidden>
      <input type="file" accept="image/*" multiple data-in="galeria" hidden>`;
    U.on(main, 'click', '[data-repetir]', (e, b) => {
      const r = DB.get('resultados', b.dataset.repetir);
      const plan = r.series.map((x) => (x.metros ? { tipo: 'dist', valor: x.metros } : { tipo: 'tiempo', valor: x.tiempo }));
      flow = nuevoFlow(null, { paso: 'mano', tipo: r.tipo, plan, corrido: !!r.corrido, repite: r.titulo, ...(r.tipo === 'carrera' ? { anota: ['m', 't', 'ppm'] } : {}) });
      pintarFlow(host);
    });
    if (principal) {
      U.on(main, 'click', '[data-p-foto]', () => { fotoDe = principal; $('[data-in="camara"]', main).click(); });
      U.on(main, 'click', '[data-p-galeria]', () => { fotoDe = principal; $('[data-in="galeria"]', main).click(); });
      U.on(main, 'click', '[data-p-nofui]', () => Registro.marcarNoFui(principal, me.id, () => vElegir(host)));
      U.on(main, 'click', '[data-p-vivo]', () => { flow = nuevoFlow(principal, { paso: 'vivo', desde: 'elegir' }); pintarFlow(host); });
      U.on(main, 'click', '[data-p-mano]', () => {
        // En el agua pasa por la pantalla del entreno (puede usar las series de su bote)
        if (principal.tipo === 'agua') { flow = null; location.hash = '#/ergo/' + principal.id; return; }
        flow = nuevoFlow(principal, { paso: 'mano' }); pintarFlow(host);
      });
    }
    U.on(main, 'click', '[data-ent]', (e, b) => { flow = null; location.hash = '#/ergo/' + b.dataset.ent; });
    U.on(main, 'click', '[data-ver-foto]', (e, img) => Fotos.verGrande(img.src));
    U.on(main, 'click', '[data-reintentar]', async (e, b) => {
      const foto = DB.get('fotos', b.closest('[data-foto-id]').dataset.fotoId);
      if (!foto) return;
      // Vuelve a la fila de la IA, salvo que ya la estén leyendo o ya esté leída
      b.disabled = true;
      const r = await DB.cambiar('fotos', foto.id, (x) => (Fotos.ocupada(x) || x.lectura ? null : { ...x, cola: true, intentosIA: 0, esperaIA: null, motivo: '' }));
      if (r.motivo === 'red') DB.put('fotos', { ...foto, cola: true, intentosIA: 0, esperaIA: null, motivo: '' });
      U.toast(r.motivo === 'no' ? (r.obj.lectura ? 'La IA ya la leyó: tocá Revisar' : 'La IA ya la está leyendo') : 'Volvió a la fila de la IA', 'ok');
      Fotos.procesarFila().catch(() => {});
      vElegir(host);
    });
    U.on(main, 'click', '[data-revisar-foto]', (e, b) => {
      const foto = DB.get('fotos', b.closest('[data-foto-id]').dataset.fotoId);
      if (!foto || !foto.lectura) return;
      const ent = foto.entrenoId ? DB.get('entrenos', foto.entrenoId) : null;
      const s = foto.lectura;
      flow = nuevoFlow(ent, { paso: 'mano', fotoId: foto.id, fuente: 'foto', series: s.series, fotos: (foto.fotos || []).map((url) => ({ url })),
        energia: foto.energia ?? null, coste: foto.coste ?? null, comentario: foto.comentario || '',
        ...(ent ? {} : { tipo: s.medio || foto.tipo, titulo: s.descripcion || foto.titulo, fecha: s.fecha || foto.fecha }) });
      pintarFlow(host);
    });
    U.on(main, 'click', '[data-borrar-foto]', async (e, b) => {
      if (!(await U.confirmar('¿Borrar esta foto? El entrenador ya no la va a ver.', { ok: 'Borrar', peligro: true }))) return;
      DB.del('fotos', b.closest('[data-foto-id]').dataset.fotoId); vElegir(host);
    });
    U.on(main, 'click', '[data-libre]', (e, b) => { flow = nuevoFlow(null, { paso: 'mano', tipo: b.dataset.libre || 'ergo' }); pintarFlow(host); });
    U.on(main, 'click', '[data-trote]', () => { flow = nuevoFlow(null, { paso: 'mano', tipo: 'carrera', anota: ['m', 't', 'ppm'] }); pintarFlow(host); });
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
    const f0 = flow;
    const chicas = await Fotos.prepararChicas(files).catch(() => null);
    if (flow !== f0) return; // salió mientras se preparaba la foto
    if (!chicas || !chicas.length) {
      U.toast('No se pudo abrir la foto. Probá de nuevo.', 'error');
      flow.paso = flow.plan.length ? 'modo' : 'mano';
    } else {
      const f = Fotos.guardar({ id: flow.fotoId, deportistaId: me.id, entrenoId: flow.entrenoId, fecha: flow.fecha, tipo: flow.tipo, titulo: flow.titulo, fotos: chicas, cola: true });
      flow.fotoId = f.id;
      flow.paso = 'foto-guardada';
      if (files.length > Fotos.MAX_GUARDAR) U.toast(`Van ${Fotos.MAX_GUARDAR} fotos por trabajo: se mandaron las primeras ${Fotos.MAX_GUARDAR} de ${files.length}`, 'error');
      Fotos.procesarFila().catch(() => {}); // si ya hay 3 esperando, sale ahora
    }
    if (/^#\/ergo/.test(location.hash)) pintarFlow(host); // si cambió de pestaña, no se le tapa la pantalla
  }

  // "2 de 4": elegir, los datos, (el bote), cómo te fue y revisar
  function pasos() {
    const l = flow.tipo === 'agua' ? ['modo', 'mano', 'bote', 'bienestar', 'final'] : ['modo', 'mano', 'bienestar', 'final'];
    return { total: l.length, actual: l.indexOf(flow.paso) + 1 };
  }
  function cabFlow(titulo, sub) {
    const p = pasos();
    return `<div class="cab"><button class="icon-btn" data-atras aria-label="Volver">${ICON.left}</button><div class="grow" style="min-width:0">${titulo ? `<h1 class="chico">${titulo}</h1>` : ''}${sub ? `<div class="small muted ellipsis">${esc(sub)}</div>` : ''}</div>${p.actual ? `<span class="paso">${p.actual} de ${p.total}</span>` : ''}<button class="icon-btn" data-salir aria-label="Salir">${ICON.x}</button></div>`;
  }
  // Esfuerzo y energía: los usan la pantalla de «Cómo te fue» y la de la foto enviada
  const ESF = { 1: 'Muy suave', 2: 'Suave', 3: 'Cómodo', 4: 'Moderado', 5: 'Se sintió', 6: 'Exigente', 7: 'Duro', 8: 'Muy duro', 9: 'Casi al límite', 10: 'Al límite' };
  const sensHTML = (f, pide) => `<div class="card"><div class="row between"><h3>¿Cuánto te costó?</h3><b>${f.coste ? `${f.coste}, ${ESF[f.coste].toLowerCase()}` : ''}</b></div>
      <div class="esf mt">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `<button type="button" style="--n:${n}" class="${f.coste === n ? 'on' : n < f.coste ? 'lleno' : ''}" data-co="${n}" aria-label="${n}: ${ESF[n]}">${n}</button>`).join('')}</div><div class="row between small muted mt-s"><span>Muy suave</span><span>Al límite</span></div></div>
    <div class="card"><h3>¿Con cuánta energía llegaste?</h3><div class="seg seg-medio mt" style="width:100%">${[[1, 'Baja'], [3, 'Normal'], [5, 'Alta']].map(([n, t]) => `<button type="button" class="${f.energia && (f.energia <= 2 ? 1 : f.energia === 3 ? 3 : 5) === n ? 'on' : ''}" data-en="${n}">${t}</button>`).join('')}</div></div>
    <div class="card"><h3>Comentario</h3><div class="small muted">${pide ? 'Lo pide tu entrenador' : 'Opcional, lo lee tu entrenador'}</div><textarea class="input mt-s" style="width:100%" rows="3" data-com placeholder="Sensaciones, molestias, técnica…">${esc(f.comentario || '')}</textarea></div>`;

  const ORDEN = ['modo', 'leyendo', 'mano', 'vivo', 'bote', 'bienestar', 'final', 'foto-guardada'];
  function pintarFlow(host) {
    const main = vista(host);
    document.body.classList.add('anotando');
    const f = flow;
    // Al cambiar de paso se desliza (la primera vez entra como cualquier pantalla)
    if (f.pasoVisto && f.pasoVisto !== f.paso) { const dir = ORDEN.indexOf(f.paso) < ORDEN.indexOf(f.pasoVisto) ? -1 : 1; queueMicrotask(() => Animar.paso(main, dir)); }
    f.pasoVisto = f.paso;
    const pide = (k) => !f.anota || !f.anota.length || f.anota.includes(k);

    if (f.paso === 'leyendo') {
      main.innerHTML = cabFlow('Foto', '') + `<div class="photo-zone"><div class="spinner" style="width:36px;height:36px"></div><h3 class="mt">Leyendo la pantalla…</h3><div class="small muted mt-s" data-estado>Preparando fotos…</div></div>`;
      bindCab(main, host);
      return;
    }

    if (f.paso === 'foto-guardada') {
      // La foto quedó en la fila de la IA. Mientras, se pregunta cómo se sintió.
      const foto = f.fotoId ? DB.get('fotos', f.fotoId) : null;
      if (foto && f.energia == null && foto.energia != null) { f.energia = foto.energia; f.coste = foto.coste ?? null; f.comentario = foto.comentario || f.comentario; }
      main.innerHTML = cabFlow('Foto enviada', f.titulo) + `<div class="en-dos pila">
        <div class="photo-zone"><div class="ic">${ICON.check}</div>
          <h3 class="mt-s">Ya la tenemos</h3>
          <div class="small muted mt-s">La IA lee las fotos de a 3. Sale en 15 minutos o antes; cuando termine, la revisás en <b>Anotar</b>.</div>
          <div class="xs muted mt-s">Al enviarla, el club guarda la foto y sus datos, sin tu nombre, para mejorar la lectura automática.</div>
          ${foto ? `<div class="thumbs mt" style="justify-content:center">${foto.fotos.map((u) => `<img src="${u}" alt="">`).join('')}</div>` : ''}
        </div>
        <div class="pila">${sensHTML(f, f.conComentario)}</div></div>
        <div class="sticky-foot"><button class="btn primary block lg" data-listo>Listo</button></div>`;
      bindCab(main, host);
      $('[data-com]', main).oninput = (e) => { f.comentario = e.target.value; }; // no se pierde si la pantalla se vuelve a pintar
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

    if (f.paso === 'modo' && !Logic.conFoto(f.tipo)) f.paso = 'mano'; // el trote no tiene foto
    if (f.paso === 'mano') { pintarMano(main, host); return; }
    if (f.paso === 'modo') {
      // ¿Ya lo anotó alguien de mi bote? Las series son las mismas para toda la tripulación
      const deTrip = f.tipo === 'agua' ? Logic.anotadoPorTripulacion(f.entrenoId, yo().id) : null;
      main.innerHTML = cabFlow(esc(f.titulo), U.cuando(f.fecha)) + `
        <div class="small muted" style="padding:0 6px">${f.plan.length} serie${f.plan.length !== 1 ? 's' : ''}, anotás ${(f.anota || []).map((a) => Logic.ANOTA[a]).join(', ')}</div>
        ${deTrip ? `<div class="card mt" style="border-color:color-mix(in srgb,var(--acc) 45%,transparent);background:color-mix(in srgb,var(--acc) 6%,transparent)"><div class="row gap"><span class="cyan">${ICON.boat}</span><div class="grow"><b>${esc(Logic.nombreDep(deTrip.deportistaId))} ya anotó este trabajo</b><div class="xs muted">${esc(Logic.boteTxt(deTrip))} · ${U.fmtM(deTrip.metros)} · ${U.fmtTiempo(deTrip.parcial)} /500</div></div></div>
          <button class="btn primary block mt-s" data-trip="${deTrip.id}">Usar sus series</button><div class="xs muted mt-s">Vas a poder revisarlas y agregar tu pulso.</div></div>` : ''}
        <div class="photo-zone mt">
          <div class="ic">${ICON.camera}</div><b>Foto de la pantalla</b>
          <div class="small muted mt-s">Foto a la pantalla de resumen o de intervalos. Podés subir varias.</div>
          <div class="row gap mt" style="justify-content:center"><button class="btn primary" data-foto="camara">${ICON.camera} Cámara</button><button class="btn" data-foto="galeria">${ICON.image} Galería</button></div>
        </div>
        ${f.tipo === 'ergo' && Logic.funcion('vivo') ? '<button class="btn block lg mt vidrio" data-vivo-ent>Remar conectado al ergómetro</button>' : ''}
        <button class="btn block lg mt vidrio" data-mano>${ICON.edit} Anotar a mano</button>
        <input type="file" accept="image/*" capture="environment" data-in="camara" hidden><input type="file" accept="image/*" multiple data-in="galeria" hidden>`;
      bindCab(main, host);
      bindFotos(main, host);
      $('[data-mano]', main).onclick = () => {
        if (f.fuente !== 'manual') { f.fuente = 'manual'; f.mano = null; } // había elegido las series de otro
        f.paso = 'mano'; pintarFlow(host);
      };
      const btnTrip = $('[data-trip]', main);
      if (btnTrip) btnTrip.onclick = () => {
        const x = DB.get('resultados', btnTrip.dataset.trip);
        const b = Logic.boteDe(x);
        f.series = x.series.map((s) => ({ metros: s.metros, tiempo: s.tiempo, spm: s.spm, ppm: null }));
        f.bote = b ? { ...b, asiento: Math.max(0, b.tripulacion.indexOf(yo().id)) } : null;
        f.condiciones = x.condiciones || null;
        f.grupo = x.grupo || null;
        f.fuente = 'tripulacion';
        f.paso = 'mano';
        pintarFlow(host);
      };
      if ($('[data-vivo-ent]', main)) $('[data-vivo-ent]', main).onclick = () => { f.paso = 'vivo'; f.desde = 'modo'; pintarFlow(host); };
      return;
    }

    if (f.paso === 'vivo') { pintarVivo(main, host); return; }

    if (f.paso === 'bote') {
      const me = yo();
      const delPlan = f.entrenoId ? Logic.miBote(DB.get('entrenos', f.entrenoId), me.id) : null;
      main.innerHTML = cabFlow('¿En qué bote?', 'Bote') + `
        <div class="small muted mb">${delPlan ? `Tu entrenador te puso en <b>${esc(delPlan.barco.nombre)}</b> (${esc(delPlan.barco.clase)}). Si cambió algo, corregilo acá.` : 'Elegí el tipo de bote, tu asiento y con quién remaste. Así tus parciales se comparan con los del mismo bote.'}</div>
        <div class="card" data-bote></div>
        <div class="sticky-foot"><button class="btn primary block lg" data-sig>Siguiente</button></div>`;
      bindCab(main, host);
      const parcial = Logic.armarResultado({ series: f.series, tipo: 'agua', fuente: f.fuente }).parcial;
      const ctl = Registro.montarBote($('[data-bote]', main), me.id, f.bote || Registro.botePropuesto(me.id, null, f.entrenoId), f.condiciones, null, () => ({ parcial, fecha: f.fecha }));
      f._leerBote = () => { const x = ctl.leer(); f.bote = x.bote; f.condiciones = x.condiciones.viento || x.condiciones.agua ? x.condiciones : null; };
      $('[data-sig]', main).onclick = () => { f._leerBote(); f.paso = 'bienestar'; pintarFlow(host); };
      return;
    }

    if (f.paso === 'bienestar') {
      main.innerHTML = cabFlow('¿Cómo te fue?', '') + `<div class="pila">${sensHTML(f, f.conComentario)}</div>
        <div class="sticky-foot mt"><button class="btn primary block lg" data-env>Revisar y enviar</button></div>`;
      bindCab(main, host);
      U.on(main, 'click', '[data-en]', (e, b) => { f.energia = Number(b.dataset.en); f.comentario = $('[data-com]', main).value; pintarFlow(host); });
      U.on(main, 'click', '[data-co]', (e, b) => { f.coste = Number(b.dataset.co); f.comentario = $('[data-com]', main).value; pintarFlow(host); });
      $('[data-com]', main).oninput = (e) => { f.comentario = e.target.value; }; // no se pierde si la pantalla se vuelve a pintar
      $('[data-env]', main).onclick = () => { f.comentario = $('[data-com]', main).value; f.paso = 'final'; pintarFlow(host); };
      return;
    }

    if (f.paso === 'final') {
      const res = Logic.armarResultado({ series: f.series, corrido: !!f.corrido, tipo: f.tipo, fuente: f.fuente, bote: f.bote, condiciones: f.condiciones, deportistaId: yo().id, fecha: f.fecha, entrenoId: f.entrenoId });
      const km = Logic.porKm(f.tipo), ter = f.tipo === 'agua' ? [res.spm && Math.round(res.spm), 'paladas'] : f.tipo === 'ergo' ? [res.vatios, 'vatios'] : [res.ppm, 'pulso'];
      main.innerHTML = cabFlow('Revisar', `${f.titulo || 'Sesión'}, ${U.cuando(f.fecha)}`) + `
        <div class="card"><div class="muted">Promedio ${km ? 'por km' : 'por 500 m'}</div><div class="titulo-xl" style="font-size:54px">${U.fmtTiempo(res.parcial)}</div>
          <div class="cifras mt"><div><b>${km ? (res.metros ? Registro.kmTxt(res.metros) : '—') : U.fmtM(res.metros)}</b><span>en total</span></div><div><b>${U.fmtTiempo(res.tiempo)}</b><span>tiempo</span></div><div><b>${ter[0] ?? '—'}</b><span>${ter[1]}</span></div></div></div>
        ${f.tipo === 'agua' ? `<div class="mt">${Registro.boteDetalle(res)}</div>` : ''}
        <div class="mt">${Registro.tablaSeries(res)}</div>
        ${f.energia || f.coste || f.comentario ? `<div class="card tight small mt">${[f.coste ? `Esfuerzo ${f.coste} de 10` : '', f.energia ? `energía ${f.energia <= 2 ? 'baja' : f.energia === 3 ? 'normal' : 'alta'}` : ''].filter(Boolean).join(', ')}${f.comentario ? `<div class="muted mt-s">“${esc(f.comentario)}”</div>` : ''}</div>` : ''}
        <div class="sticky-foot"><button class="btn primary block lg" data-guardar>${ICON.check} Enviar al entrenador</button></div>`;
      bindCab(main, host);
      $('[data-guardar]', main).onclick = () => {
        if (flow !== f) return; // ya se envió (doble toque)
        const me = yo();
        const r = DB.put('resultados', Logic.armarResultado({
          id: Logic.idResultado(f.entrenoId, me.id),
          deportistaId: me.id, entrenoId: f.entrenoId, fecha: f.fecha, tipo: f.tipo, titulo: f.titulo || 'Sesión libre',
          series: f.series, corrido: !!f.corrido, energia: f.energia, coste: f.coste, comentario: f.comentario, fuente: f.fuente, creado: new Date().toISOString(), ...Logic.firma(),
          ...(f.curva && f.fuente === 'ergo' ? { curva: f.curva } : {}), // palada por palada, para los gráficos
          ...(f.tipo === 'agua' ? { bote: f.bote, condiciones: f.condiciones, grupo: f.grupo || (f.bote && f.bote.tripulacion.filter(Boolean).length > 1 ? U.uid() : null) } : {}),
        }));
        Fotos.resolver(me.id, f.entrenoId, f.fotoId, r);
        Registro.quitarAusencia(f.entrenoId, me.id);
        flow = null;
        const m = Logic.mejores(me.id);
        const record = r.series.some((s) => s.parcial && s.parcial === m.mejorParcial);
        enviado = r.id;
        pintarEnviado(host, r, record);
      };
    }
  }
  /* Enviado: cómo salió contra la última vez que hizo el mismo trabajo */
  function pintarEnviado(host, r, record) {
    const main = vista(host), me = yo();
    const ant = r.parcial && Logic.resultadosDep(me.id).filter((x) => x.id !== r.id && x.titulo === r.titulo && x.tipo === r.tipo && x.parcial && !x.incompleto && x.fecha <= r.fecha && Logic.claseDe(x) === Logic.claseDe(r)).pop();
    const d = ant ? r.parcial - ant.parcial : 0, s1 = (n) => Math.abs(n).toFixed(1).replace('.', ',');
    // Más largo = más rápido (metros por segundo)
    const barra = (t, x, y) => `<div class="comp-b ${y}"><span>${t}</span><div><i style="width:${Math.max(12, 100 - ((x / Math.min(r.parcial, ant.parcial)) - 1) * 600).toFixed(0)}%"></i></div><b>${U.fmtTiempo(x)}</b></div>`;
    main.innerHTML = `<div class="en-dos pila mt-l">
      <div class="card center"><div class="enviado-ok">${ICON.check}</div><h1 style="font-size:28px">Enviado</h1><div class="muted mt-s">Tu entrenador ya lo ve.</div>${record ? '<div class="tag cyan mt">Tu mejor parcial hasta ahora</div>' : ''}
        ${r.parcial ? `<div class="corte"></div><div class="cifras" style="justify-content:space-around"><div><b>${U.fmtTiempo(r.parcial)}</b><span>${Logic.porKm(r.tipo) ? 'por km' : 'por 500 m'}</span></div><div><b>${U.fmtM(r.metros)}</b><span>en total</span></div></div>` : ''}</div>
      <div class="pila">${ant ? `<div class="card"><h3>${Math.abs(d) < 0.05 ? 'Igual que la última vez' : `${s1(d)} s ${d < 0 ? 'más rápido' : 'más lento'} que la última vez`}</h3><div class="small muted">Mismo trabajo, el ${U.fechaLarga(ant.fecha)}</div>${barra('Hoy', r.parcial, 'yo')}${barra(U.fechaCorta(ant.fecha), ant.parcial, '')}</div>` : ''}
      <button class="btn block lg vidrio" data-graf>Ver gráficos y datos</button><a class="btn primary block lg" href="#/semana">Volver a la semana</a></div></div>`;
    $('[data-graf]', main).onclick = () => (Graficos.hay(r) ? Graficos.abrir(r) : detalleResultado(r, () => {}));
  }

  /* ---------------- Anotar a mano: una sola pantalla para todo ----------------
     Remo libre o del plan, agua, trote, y también para revisar lo que leyó la IA, lo que
     vino del ergómetro o lo de la tripulación. Las series: Registro.montarSeries */
  function manoInicial(f) {
    // El trote es de corrido. Solo va por series si el plan tiene descansos (pasadas)
    const pasadas = f.plan.length > 1 && f.plan.some((p) => p.descanso);
    const corrido = Logic.porKm(f.tipo) && !pasadas && f.fuente === 'manual';
    const nuevo = (series, plan) => Registro.estadoSeries({ series, plan, tipo: f.tipo, corrido: series ? f.corrido : undefined, titulo: f.titulo, corregir: f.fuente !== 'manual' });
    const uno = nuevo(null, corrido && f.entrenoId ? Registro.planAnotar(DB.get('entrenos', f.entrenoId)) : []);
    uno.filas.length = 1;
    return { corrido, uno, series: nuevo(f.fuente === 'manual' ? null : f.series, f.plan) };
  }
  function pintarMano(main, host) {
    const f = flow;
    // Si llegaron series nuevas (otra foto, el ergómetro), se arma de nuevo; si no, queda lo escrito
    if (!f.mano || f.manoDe !== f.series) { f.mano = manoInicial(f); f.manoDe = f.series; }
    const km = Logic.porKm(f.tipo), manual = f.fuente === 'manual', corrido = km && f.mano.corrido;
    const plan = f.entrenoId ? DB.get('entrenos', f.entrenoId) : null;
    const pide = (k) => !f.anota || !f.anota.length || f.anota.includes(k);
    const sub = { foto: 'Leído con IA', ergo: 'Del ergómetro', tripulacion: 'De tu tripulación' }[f.fuente] || (f.entrenoId ? U.cuando(f.fecha) : f.repite ? 'Los metros y tiempos del plan vienen de la última vez' : '');
    main.innerHTML = cabFlow(!manual ? 'Revisá los datos' : f.entrenoId ? esc(f.titulo) : f.repite ? esc(f.repite) : km ? 'Trote' : (Logic.TIPOS[f.tipo] || {}).nombre || 'Remo', sub) + `
      ${f.fotos.length ? `<div class="thumbs mb">${f.fotos.map((x, i) => `<img src="${x.url}" alt="Foto ${i + 1}" data-ver-foto>`).join('')}</div>` : ''}
      <div class="card mano-c">${plan && plan.bloques && plan.bloques.length ? `<div class="muted mb">Plan: ${esc(U.descBloques(plan.bloques))}</div>` : ''}
      ${f.entrenoId ? '' : `<div class="grid2 mano-datos"><div class="field"><label>Fecha</label><input class="input" type="date" data-fecha max="${U.hoy()}" value="${f.fecha}"></div>
        <div class="field"><label>Tipo</label><select class="input" data-tipo>${Object.entries(Logic.TIPOS).filter(([k]) => k !== 'gimnasio').map(([k, t]) => `<option value="${k}" ${f.tipo === k ? 'selected' : ''}>${t.nombre}</option>`).join('')}</select></div></div>`}
      ${!manual && !f.entrenoId ? `<div class="field"><label>Nombre</label><input class="input" data-titulo value="${esc(f.titulo)}"></div>` : ''}
      ${manual && !f.entrenoId && Logic.conFoto(f.tipo) ? `<div class="row gap-s wrap mb small"><span class="muted grow">¿Tenés foto de la pantalla?</span><button type="button" class="btn sm" data-foto="camara">${ICON.camera} Cámara</button><button type="button" class="btn sm" data-foto="galeria">${ICON.image} Galería</button></div>` : ''}
      <div data-series-ed></div>
      ${!manual && !f.mano.series.corrido && f.plan.length && f.plan.length !== f.series.length ? `<div class="small amber mt">El plan tenía ${f.plan.length} series y acá hay ${f.series.length}. Revisá que esté bien.</div>` : ''}
      ${km && manual ? `<button type="button" class="link-btn small mt" data-modo-t="${corrido ? 'series' : 'corrido'}">${corrido ? '¿Hiciste pasadas con descanso? Anotar por series' : 'Fue todo de corrido'}</button>` : ''}</div>
      <input type="file" accept="image/*" capture="environment" data-in="camara" hidden><input type="file" accept="image/*" multiple data-in="galeria" hidden>
      <div class="sticky-foot"><button class="btn primary block lg" data-sig>${manual ? 'Siguiente' : 'Está todo bien'}</button></div>`;
    bindCab(main, host);
    bindFotos(main, host);
    const ctl = Registro.montarSeries($('[data-series-ed]', main), corrido ? f.mano.uno : f.mano.series, { tipo: f.tipo, fuente: f.fuente, uno: corrido, spm: pide('spm') || !manual, ppm: pide('ppm') || !manual, alCambiar: () => { f.tocado = true; } });
    U.on(main, 'click', '[data-ver-foto]', (e, img) => Fotos.verGrande(img.src));
    U.on(main, 'click', '[data-modo-t]', () => {
      // Lo ya escrito pasa de una forma a la otra
      if (corrido && !f.plan.length && f.mano.series.filas.length < 2) f.mano.series = f.mano.uno;
      else if (!corrido && f.mano.series.filas.length < 2) f.mano.uno = f.mano.series;
      f.mano.corrido = !corrido; pintarFlow(host);
    });
    const fecha = $('[data-fecha]', main), tipo = $('[data-tipo]', main), titulo = $('[data-titulo]', main);
    if (fecha) fecha.onchange = () => { if (fecha.value) f.fecha = fecha.value; };
    if (titulo) titulo.oninput = () => { f.titulo = titulo.value; };
    if (tipo) tipo.onchange = () => {
      const era = Logic.porKm(f.tipo); f.tipo = tipo.value; f.anota = null;
      if (era !== Logic.porKm(f.tipo) && !f.tocado) f.mano = null;
      else { ctl.setTipo(f.tipo); if (corrido) { f.mano.series = f.mano.uno; f.mano.corrido = false; } }
      pintarFlow(host);
    };
    let ocupado = false;
    $('[data-sig]', main).onclick = async () => {
      if (ocupado) return; ocupado = true;
      const ss = await ctl.confirmar({ conservar: !manual, vacio: f.tipo === 'gimnasio' }).finally(() => { ocupado = false; });
      if (!ss || flow !== f) return;
      f.series = f.manoDe = ss; f.corrido = ctl.corrido();
      if (!f.entrenoId) f.titulo = manual ? Registro.tituloSeries(ss, f.tipo, f.corrido) : Registro.tituloFinal(f.titulo, ss, f.tipo, f.corrido);
      f.paso = f.tipo === 'agua' ? 'bote' : 'bienestar'; pintarFlow(host);
    };
  }
  function bindCab(main, host) {
    const atras = $('[data-atras]', main);
    if (atras) atras.onclick = async () => {
      const f = flow;
      if (f.paso === 'mano' && f.tocado && !(f.entrenoId && Logic.conFoto(f.tipo)) && !(await U.confirmar('¿Salir sin guardar lo que anotaste?', { ok: 'Salir', peligro: true }))) return;
      if (f.paso === 'vivo') { PM5.desconectar(); soltarPantalla(); if (f.desde === 'modo') f.paso = 'modo'; else { flow = null; location.hash = '#/ergo'; return vErgo(host); } }
      else if (f.paso === 'bienestar' && f.tipo === 'agua') f.paso = 'bote';
      else if (f.paso === 'bienestar' || f.paso === 'bote') { if (f._leerBote && f.paso === 'bote') f._leerBote(); f.paso = 'mano'; }
      else if (f.paso === 'final') f.paso = 'bienestar';
      else if (f.paso === 'mano' && f.entrenoId && Logic.conFoto(f.tipo)) f.paso = 'modo';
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
      main.innerHTML = cabFlow('En vivo', f.titulo || 'Conectar al ergómetro') + `
        ${opciones.length ? `<div class="field mt"><label>¿Qué entreno vas a remar?</label><select data-vivo-plan>
          ${opciones.map((e) => `<option value="${esc(e.id)}" ${e.id === f.entrenoId ? 'selected' : ''}>${esc(U.cuando(e.fecha))} · ${esc(e.titulo)}</option>`).join('')}
          <option value="" ${!f.entrenoId ? 'selected' : ''}>Remo libre (sin plan)</option></select>
          <div class="hint">Con un entreno elegido, la app te va marcando la serie y el objetivo.</div></div>` : ''}
        <div class="photo-zone mt"><div class="ic">${ICON.bt || ICON.ergo}</div><b>Ergómetro Concept2 con monitor PM5</b>
          <div class="small muted mt-s">1. En el monitor tocá <b>Conectar</b> (o el ícono de Bluetooth) para que se pueda encontrar.<br>2. Tocá el botón de abajo y elegí el <b>PM5</b> en la lista.</div>
          ${PM5.soportado() ? '<button class="btn primary lg mt" data-conectar>Buscar el ergómetro</button>' : `<div class="small amber mt">${ios ? 'En iPhone, Safari no permite Bluetooth en páginas web. Abrí la app con el navegador <b>Bluefy</b> (gratis en el App Store) y conectá desde ahí.' : 'Este navegador no tiene Bluetooth. Abrí la app en <b>Chrome</b>.'}</div>`}
          <div class="small mt-s" data-estado></div>
        </div>
        <button class="btn block mt vidrio" data-demo>Probar sin ergómetro</button>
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
    main.innerHTML = cabFlow('', f.titulo || 'Ergómetro en vivo') + `
      <div class="row gap mb-s"><span class="dot round" data-k="punto" style="background:var(--green)"></span><b class="small grow" data-k="nombre"></b><span class="tag" data-k="estado"></span><button type="button" class="btn sm" data-horizontal>${esHorizontal() ? 'Vertical' : '⟲ Horizontal'}</button><button type="button" class="btn sm" data-vivo-ajustes title="Elegir qué datos ver y de qué tamaño" aria-label="Elegir qué datos ver">⚙</button></div>
      ${d.demo ? '<div class="vivo-demo mb-s"><b>Modo prueba</b> · datos inventados, 3× más rápido · ⚙ para elegir qué ver</div>' : ''}
      ${plan.length ? '<div class="vivo-plan mb-s"><div class="row between"><b data-k="serieTxt"></b><span class="mono small" data-k="objTxt"></span></div><div class="vivo-pasos" data-k="pasos"></div></div>' : ''}
      ${vivoCuerpo()}
      <div class="vivo-foot"><button class="btn" data-desc>Desconectar</button><button class="btn primary grow upper" data-fin>${d.demo ? 'Terminar prueba' : 'Terminar y anotar'}</button></div>`;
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
      const series = PM5.aSeries(), curva = Graficos.achicarCurva(PM5.estado().historial);
      if (!series.length) { U.toast('Todavía no hay datos para anotar.', 'error'); return; }
      PM5.desconectar(); soltarPantalla();
      f.series = series; f.curva = curva; f.fuente = 'ergo'; f.fotos = [];
      if (!f.entrenoId) { f.tipo = 'ergo'; f.titulo = series.length > 1 ? `${series.length} × ${U.fmtM(series[0].metros)}` : `${U.fmtM(series[0].metros)}`; }
      f.paso = 'mano';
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
  function vTabla(host) {
    const main = vista(host), me = yo(), hoy = U.hoy(), eqs = misEquipos(me), re = () => vTabla(host);
    const rks = Logic.rankingsLista().filter((r) => r.visible && (!r.equipoId || Logic.enEquipo(me, r.equipoId)));
    const compara = Logic.rankingsConfig().compararEntrenos;
    const modos = [...(compara ? [['entreno', 'Por entreno'], ['semana', 'Semana']] : []), ...(rks.length ? [['ranking', 'Ranking']] : [])];
    if (!modos.some(([k]) => k === st.tbModo)) st.tbModo = modos[0] ? modos[0][0] : '';
    let cuerpo = `<div class="empty">${ICON.users}<b>La tabla está apagada</b>Tu entrenador la desactivó por ahora.</div>`;
    const lista = (filas, titulo, fmt) => {
      if (!filas.length) return `<div class="card"><h3>${titulo}</h3><div class="muted mt-s">Todavía no hay datos.</div></div>`;
      const grupos = Logic.porSexo(filas, Logic.sexoDe(me)), gr = grupoVisto(grupos, me);
      return `<div class="card"><div class="row between gap wrap"><h3>${titulo}</h3>${segSexo(grupos, gr.k)}</div><div class="mt-s">${gr.l.map((x, i) => filaRank(x.d, i, fmt(x.v), '', me)).join('')}</div></div>`;
    };
    if (st.tbModo === 'entreno') {
      const conDatos = DB.where('entrenos', (e) => e.fecha <= hoy && e.fecha >= U.addDias(hoy, -60) && Logic.entrenoDeEquipo(e, eqs) && DB.where('resultados', (r) => r.entrenoId === e.id && r.parcial && !r.incompleto).length)
        .sort((a, b) => b.fecha.localeCompare(a.fecha) || (b.hora || '').localeCompare(a.hora || '')).slice(0, 20);
      const e = conDatos.find((x) => x.id === st.tbEnt) || conDatos[0];
      cuerpo = e ? `<select class="input" data-tb-ent aria-label="Entreno">${conDatos.map((x) => `<option value="${x.id}" ${x === e ? 'selected' : ''}>${esc(U.cuando(x.fecha))}: ${esc(x.titulo)}</option>`).join('')}</select>${tablaEnt(e, me, esc(e.titulo || 'Entreno'))}`
        : `<div class="empty">${ICON.users}<b>Todavía no hay tabla</b>Cuando tu equipo anote un entreno, acá vas a ver los parciales de todos.</div>`;
    } else if (st.tbModo === 'semana') cuerpo = lista(Logic.tablaRanking({ metrica: 'metros', periodo: 'semana', equipoId: eqs ? eqs[0] : '' }), 'Metros de esta semana', Logic.RANK_METRICAS.metros.fmt);
    else if (st.tbModo === 'ranking') {
      const rk = rks.find((r) => r.id === st.tbRk) || rks[0], met = Logic.RANK_METRICAS[rk.metrica] || Logic.RANK_METRICAS.metros;
      cuerpo = `${rks.length > 1 ? `<select class="input" data-tb-rk aria-label="Ranking">${rks.map((r) => `<option value="${r.id}" ${r === rk ? 'selected' : ''}>${esc(r.nombre)}</option>`).join('')}</select>` : ''}${lista(Logic.tablaRanking(rk), esc(rk.nombre), met.fmt)}<div class="small muted" style="padding:0 6px">${esc(Logic.descRanking(rk))}</div>`;
    }
    if (!Logic.sexoDe(me)) cuerpo = `<a href="#/perfil" class="card tight fila" style="padding:14px 18px">${ICON.alert}<span class="grow">Completá tu sexo en Perfil para entrar en la tabla de chicas o de chicos</span>${ICON.right}</a>${cuerpo}`;
    main.innerHTML = `<div class="cab"><a class="icon-btn" href="#/datos" aria-label="Volver">${ICON.left}</a><h1 class="chico">Tabla</h1></div>
      <div class="pila">${modos.length > 1 ? `<div class="seg" style="align-self:flex-start">${modos.map(([k, t]) => `<button class="${st.tbModo === k ? 'on' : ''}" data-tb-modo="${k}">${t}</button>`).join('')}</div>` : ''}${cuerpo}</div>`;
    U.on(main, 'click', '[data-tb-modo]', (x, b) => { st.tbModo = b.dataset.tbModo; re(); });
    U.on(main, 'click', '[data-tb-sexo]', (x, b) => { st.tbSexo = b.dataset.tbSexo; re(); });
    const s1 = $('[data-tb-ent]', main), s2 = $('[data-tb-rk]', main);
    if (s1) s1.onchange = () => { st.tbEnt = s1.value; re(); };
    if (s2) s2.onchange = () => { st.tbRk = s2.value; re(); };
  }

  /* ---------------- Logros y objetivos ---------------- */
  function vLogros(host) {
    const main = vista(host), me = yo();
    main.innerHTML = `<div class="cab"><a class="icon-btn" href="#/perfil" aria-label="Volver">${ICON.left}</a><h1 class="chico">Logros y objetivos</h1></div>
      <div class="en-dos pila"><div class="card">${Metas.objetivosHTML(me)}</div><div class="card">${Metas.logrosHTML(me.id, true)}</div></div>`;
    Metas.bindObjetivos(main, me, () => vLogros(host));
  }

  /* ---------------- Perfil ---------------- */
  function vPerfil(host, sub) {
    const main = vista(host);
    const me = yo();
    const volver = (t) => `<div class="cab"><a class="icon-btn" href="#/perfil" aria-label="Volver">${ICON.left}</a><h1 class="chico">${t}</h1></div>`;
    if (sub === 'barcos') {
      const bs = DB.all('barcos').filter((b) => Logic.esShell(b) && !b.retirado).sort((a, b) => a.nombre.localeCompare(b.nombre));
      const re = () => vPerfil(host, 'barcos');
      const incs = DB.where('incidencias', (i) => !i.resuelta);
      main.innerHTML = `${volver('Botes del club')}<div class="en-dos pila">
        <div class="card">${bs.length ? `<div class="filas">${bs.map((b) => { const n = incs.filter((i) => i.barcoId === b.id); return `<button class="fila" data-b="${b.id}"><span class="tag" style="min-width:48px;justify-content:center">${esc(b.clase)}</span><span class="grow" style="min-width:0"><b>${esc(b.nombre)}</b><span class="sub" style="display:block">${b.estado === 'fuera' ? 'Fuera de servicio' : 'Se puede usar'}${n.length ? `, ${n.length} rotura${n.length > 1 ? 's' : ''} sin arreglar` : ''}</span></span>${b.estado === 'fuera' ? `<span class="red">${ICON.alert}</span>` : ''}${ICON.right}</button>`; }).join('')}</div>` : `<div class="empty">${ICON.boat}<b>No hay botes cargados</b></div>`}</div>
        <button class="btn primary block lg" data-rep>Avisar una rotura</button></div>`;
      U.on(main, 'click', '[data-rep]', () => Coach.incidenciaModal({}, re));
      U.on(main, 'click', '[data-b]', (e, c) => {
        const b = DB.get('barcos', c.dataset.b), l = incs.filter((i) => i.barcoId === b.id);
        U.modal({
          titulo: b.nombre, sub: `${b.clase}, ${(Logic.NOMBRE_CLASE[b.clase] || '').toLowerCase()}`, ancho: 440,
          html: `${Charts.casco(b.clase, [])}<div class="tag ${b.estado === 'fuera' ? 'red' : 'green'} mb">${b.estado === 'fuera' ? 'Fuera de servicio' : 'Se puede usar'}</div>${b.notas ? `<div class="muted mb">${esc(b.notas)}</div>` : ''}
            ${l.length ? `<h3 class="mb-s">Sin arreglar</h3>${l.map((i) => `<div class="mb-s">${esc(i.texto)} <span class="small muted">(${U.fechaCorta(i.fecha)})</span></div>`).join('')}` : '<div class="muted">No tiene roturas avisadas.</div>'}
            <button class="btn primary block mt" data-rep1>Avisar una rotura</button>`,
          onMount: (el, close) => { $('[data-rep1]', el).onclick = () => { close(); Coach.incidenciaModal({ barcoId: b.id }, re); }; },
        });
      });
      return;
    }
    if (sub === 'calculadora') {
      main.innerHTML = `${volver('Calculadora')}${Coach.calculadoraHTML()}`;
      Coach.bindCalculadora(main);
      return;
    }
    const rs = Logic.resultadosDep(me.id), total = rs.reduce((a, r) => a + (r.metros || 0), 0), m = Logic.mejores(me.id);
    const objs = (me.objetivos || []).map((o) => ({ o, x: Metas.progreso(o, me.id) })).filter((x) => x.x).slice(0, 2);
    const lg = Metas.logros(me.id), hechos = lg.filter((x) => x.hecho);
    const enlace = (h, ic, t) => `<a class="fila" href="${h}">${ic}<b class="grow">${t}</b>${ICON.right}</a>`;
    main.innerHTML = `
      <div class="cab"><h1>Perfil</h1><button class="icon-btn" data-editar aria-label="Editar mis datos">${ICON.edit}</button></div>
      <div class="en-dos pila"><div class="pila">
        <div class="card"><div class="row gap-l"><span class="avatar lg">${U.iniciales(me.nombre)}</span><div class="grow" style="min-width:0"><h2>${esc(me.nombre)}</h2><div class="muted">${esc(Logic.nombresEquipos(me) || 'Sin equipo')}, ${esc(DB.club.nombre)}</div></div></div>
          <div class="corte"></div><div class="cifras"><div><b>${m.mejor2000 ? U.fmtTiempo(m.mejor2000) : '—'}</b><span>mejor 2000</span></div><div><b>${rs.length}</b><span>trabajos</span></div><div><b>${U.fmtKm(total).replace(' k', ' km')}</b><span>en total</span></div></div>
          ${me.sexo && me.nacimiento && me.peso ? '' : '<button class="btn block mt" data-editar>Completar mis datos</button>'}</div>
        ${Wrapped.bannerHTML(me.id)}
        <div class="card"><div class="row between"><h3>Objetivos</h3><button type="button" class="btn sm" data-obj-nuevo>${ICON.plus} Nuevo</button></div>${objs.length ? objs.map(({ o, x }) => `<div class="mt">${Metas.objetivoHTML(o, x, 'fijo')}</div>`).join('') : '<div class="muted mt-s">Poné una meta, por ejemplo bajar tu 2000, y seguí cuánto te falta.</div>'}</div>
        <div class="card"><div class="row between mb"><h3>Logros</h3><a class="btn sm" href="#/logros">Ver los ${lg.length}</a></div><div class="logros">${(hechos.length ? hechos.slice(-4).reverse() : lg.slice().sort((a, b) => b.avance - a.avance).slice(0, 4)).map(Metas.logroHTML).join('')}</div></div>
      </div><div class="pila">
        <div class="card" style="padding-top:8px;padding-bottom:8px"><div class="filas">${enlace('#/tabla', ICON.podio || ICON.users, 'Tabla y rankings')}${enlace('#/perfil/barcos', ICON.boat, 'Botes del club')}${enlace('#/perfil/calculadora', ICON.calc, 'Calculadora')}</div></div>
        <div class="card flush list">
          ${Metas.notifHTML()}
          ${App.temaHTML()}
          ${Metas.instalarHTML()}
          ${Gemini.tieneClave() ? `<div class="list-item click" data-clave-ia>${ICON.sparkle}<span class="grow">Clave temporal de Gemini<div class="xs muted">Guardada solo en este celular</div></span>${ICON.right}</div>` : ''}
        </div>
        <button class="btn block vidrio" data-logout>Cerrar sesión</button>
      </div></div>`;
    Metas.bindObjetivos(main, me, () => vPerfil(host));
    U.on(main, 'click', '[data-editar]', () => misDatosModal(() => vPerfil(host)));
    U.on(main, 'click', '[data-clave-ia]', async () => { await Gemini.pedirClave(); vPerfil(host); });
    U.on(main, 'click', '[data-logout]', () => App.logout());
  }
  function misDatosModal(ok) {
    const me = yo();
    U.modal({ titulo: 'Mis datos', ancho: 440,
      html: `<form data-f><div class="form-grid">
        <div class="field"><label>Nacimiento</label><input type="date" name="nacimiento" value="${esc(me.nacimiento || '')}"></div>
        <div class="field"><label>Sexo</label><select name="sexo"><option value="">—</option><option value="F" ${me.sexo === 'F' ? 'selected' : ''}>Femenino</option><option value="M" ${me.sexo === 'M' ? 'selected' : ''}>Masculino</option></select></div>
        <div class="field"><label>Peso (kg)</label><input name="peso" inputmode="decimal" value="${esc(me.peso || '')}"></div>
        <div class="field"><label>Altura (cm)</label><input name="altura" inputmode="numeric" value="${esc(me.altura || '')}"></div>
      </div><div class="small muted mb">El sexo te ubica en la tabla de chicas o de chicos. El peso se usa para calcular tus vatios por kilo.</div>
      <div class="row gap end"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary">Guardar</button></div></form>`,
      onMount: (el, close) => {
        $('[data-f]', el).onsubmit = (e) => {
          e.preventDefault();
          const f = U.formData(e.target);
          DB.put('deportistas', { ...yo(), ...f, peso: U.leerNum(f.peso) || null, altura: U.leerAltura(f.altura) });
          close(); U.toast('Guardado', 'ok'); ok();
        };
      } });
  }

  // ¿Está anotando algo o conectado al ergómetro? (para no recargar la app en el medio)
  return { render, ocupado: () => !!flow };
})();
