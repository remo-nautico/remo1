/* ============================================================
   REMO · App del deportista (móvil)
   Semana · Mis datos · Ergo (anotar, con foto + IA) ·
   Calendario · Perfil
   ============================================================ */
const Athlete = (() => {
  const { esc, $, $$ } = U;
  const st = { semana: U.lunes(U.hoy()), dia: U.hoy(), metrica: 'parcial', periodo: 'temp', tbModo: 'entreno', tbEnt: '', tbRk: '', listaTipo: '' };
  let flow = null; // estado del registro en curso

  const yo = () => DB.get('deportistas', DB.session.userId) || { id: DB.session.userId, nombre: DB.session.nombre, equipoId: null };
  const vista = (host) => { const v = document.createElement('div'); v.className = 'ath-page'; host.replaceChildren(v); return v; };

  function montar(root, tab) {
    if (!$('.ath-app', root)) {
      root.innerHTML = `<div class="ath-app"><div class="ath-main"></div>
        <nav class="tabbar">
          <a href="#/semana" data-tab="semana">${ICON.cal}<span>Semana</span></a>
          <a href="#/datos" data-tab="datos">${ICON.chart}<span>Mis datos</span></a>
          <a href="#/ergo" data-tab="ergo" class="center"><span class="ic">${ICON.ergo}</span><span>Ergo</span></a>
          <a href="#/tabla" data-tab="tabla">${ICON.users}<span>Tabla</span></a>
          <a href="#/perfil" data-tab="perfil">${ICON.user}<span>Perfil</span></a>
        </nav></div>`;
    }
    $$('.tabbar a', root).forEach((a) => a.classList.toggle('on', a.dataset.tab === tab));
    return $('.ath-main', root);
  }

  function render(root, path) {
    const [v, a] = path.replace(/^#\//, '').split('/');
    const tab = ['semana', 'datos', 'ergo', 'tabla', 'perfil'].includes(v) ? v : 'semana';
    const host = montar(root, tab);
    window.scrollTo(0, 0);
    const me = yo();
    ({ semana: vSemana, datos: vDatos, ergo: vErgo, tabla: vTabla, perfil: vPerfil })[tab](host, a);
    revisarAlerta();
  }

  /* ---------------- Alerta de asistencia ---------------- */
  const LS_POSPUESTA = 'remo-alerta-pospuesta';
  let relojAlerta = null;
  function revisarAlerta() {
    if (!relojAlerta) relojAlerta = setInterval(() => { if (DB.session && DB.session.rol === 'deportista' && document.visibilityState === 'visible') revisarAlerta(); }, 5 * 60 * 1000);
    if (document.querySelector('.modal-bg') || (flow && location.hash.startsWith('#/ergo'))) return;
    const me = yo();
    const pend = Logic.pendientesAlerta(me);
    if (!pend.length) return;
    // "Más tarde" la pospone una hora, salvo que el entrenador mande una alerta nueva
    const pos = Number(localStorage.getItem(LS_POSPUESTA) || 0);
    const fechas = new Set(pend.map((e) => e.fecha));
    const nueva = Logic.alertasActivas().some((a) => fechas.has(a.fecha) && true && Date.parse(a.creado || 0) > pos);
    if (Date.now() - pos < 60 * 60 * 1000 && !nueva) return;
    alertaModal(pend, me);
  }
  function alertaModal(pend, me) {
    const hoy = U.hoy(), man = U.addDias(hoy, 1);
    const dia = (f) => (f === hoy ? 'Hoy' : f === man ? 'Mañana' : `${U.DIAS[U.diaSemana(f)]} ${U.parse(f).getDate()}`);
    const soloManana = pend.every((e) => e.fecha === man);
    const tarjeta = (e) => `<div class="card tight mb-s" data-al="${e.id}">
        <div><b>${dia(e.fecha)} · ${esc(e.hora || '')}</b><div class="small muted">${esc(e.titulo)}</div></div>
        <div data-preg><div class="att-btns" style="margin:12px 0 0"><button type="button" data-r="voy">${ICON.check} Voy</button><button type="button" data-r="no">✕ No voy</button></div>
        <div class="hidden mt-s" data-motivo><input class="input" placeholder="¿Por qué no venís? (opcional)"><button type="button" class="btn primary block mt-s" data-r="no2">Avisar que no voy</button></div></div>
      </div>`;
    let respondidos = 0;
    U.modal({
      titulo: soloManana ? '¿Venís mañana?' : '¿Venís a entrenar?', sub: 'Alerta de asistencia', ancho: 440,
      html: `<div class="small muted mb">Tu entrenador quiere saber quién va para organizar el entreno.</div>${pend.map(tarjeta).join('')}<button type="button" class="btn block mt-s" data-luego>Más tarde</button>`,
      onMount: (el, close) => {
        const listo = (card, txt, cls) => {
          $('[data-preg]', card).innerHTML = `<div class="mt-s ${cls}"><b>${txt}</b></div>`;
          if (++respondidos === pend.length) setTimeout(() => { close(); U.toast('¡Gracias por avisar!', 'ok'); }, 700);
        };
        U.on(el, 'click', '[data-r]', (ev, b) => {
          const card = b.closest('[data-al]');
          const e = pend.find((x) => x.id === card.dataset.al);
          if (b.dataset.r === 'voy') { Logic.setAsist(e.id, me.id, { respuesta: 'voy', motivo: '', porEntrenador: false }); listo(card, `${ICON.check} Vas · ¡te esperamos!`, 'green'); }
          else if (b.dataset.r === 'no') { $('[data-motivo]', card).classList.remove('hidden'); $('input', card).focus(); }
          else { Logic.setAsist(e.id, me.id, { respuesta: 'no', motivo: $('input', card).value.trim(), porEntrenador: false }); listo(card, '✕ Avisaste que no vas', 'red'); }
        });
        $('[data-luego]', el).onclick = close;
      },
      onClose: () => {
        if (respondidos < pend.length) localStorage.setItem(LS_POSPUESTA, String(Date.now()));
        if (location.hash.startsWith('#/semana')) App.route();
      },
    });
  }

  /* ---------------- Semana ---------------- */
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
    const ents = Logic.entrenosDia(st.dia);
    const e = ents[0];
    const proxEv = Logic.eventosDe().filter((x) => (x.fechaFin || x.fecha) >= hoy).slice(0, 2);
    const esEstaSemana = sem.includes(hoy);

    let asistHTML = '';
    if (e) {
      const a = Logic.asist(e.id, me.id);
      const puede = Logic.puedeContestar(e);
      const diaTxt = st.dia === hoy ? 'hoy' : U.DIAS[U.diaSemana(st.dia)].toLowerCase();
      if (puede) {
        asistHTML = `<div class="card att-card"><div class="eyebrow">Asistencia</div><h2>¿Venís ${diaTxt}?</h2><div class="small muted">${U.DIAS[U.diaSemana(e.fecha)]} ${U.parse(e.fecha).getDate()} · ${esc(e.hora)}${e.horaFin ? '–' + esc(e.horaFin) : ''}</div>
          <div class="att-btns"><button class="${a && a.respuesta === 'voy' ? 'si' : ''}" data-resp="voy">${ICON.check} Voy</button><button class="${a && a.respuesta === 'no' ? 'no' : ''}" data-resp="no">✕ No voy</button></div>
          ${a && a.respuesta === 'no' && a.motivo ? `<div class="small muted mb-s">Motivo: ${esc(a.motivo)}</div>` : ''}
          <div class="xs muted">Contestá hasta las ${esc(e.hora)}, que es cuando empieza, para que el entrenador cuente con vos.</div></div>`;
      } else {
        const p = Logic.vino(e, me.id);
        asistHTML = `<div class="card tight row gap"><span class="${p === true ? 'green' : p === false ? 'red' : 'muted'}">${p === true ? ICON.check : p === false ? ICON.x : ICON.clock}</span><div class="grow small">${p === true ? 'Mandaste el trabajo de este entreno' : p === false ? 'No mandaste el trabajo de este entreno' : a && a.respuesta === 'voy' ? 'Dijiste que ibas · lista sin pasar' : 'El plazo para contestar ya pasó'}</div></div>`;
      }
    }
    const res = e ? Logic.resultadoDe(e.id, me.id) : null;
    main.innerHTML = `
      <div class="hero-week">
        <div class="row between"><div class="eyebrow" style="color:#b9f5c9">${esc(DB.club.nombre)} · ${esc(Logic.nombresEquipos(me))}</div><span class="avatar" style="background:rgba(0,0,0,.25);border-color:rgba(106,242,143,.4)">${U.iniciales(me.nombre)}</span></div>
        <h1>Semana ${U.numSemana(sem[0])}</h1><div class="small" style="color:#b9d9c4">${U.parse(sem[0]).getDate()} de ${U.MESES[U.parse(sem[0]).getMonth()]} – ${U.parse(sem[6]).getDate()} de ${U.MESES[U.parse(sem[6]).getMonth()]}</div>
      </div>
      <div class="row between mt mb-s"><button class="icon-btn" data-sem="-1">${ICON.left}</button><button class="link muted xs mono" data-sem="0" style="letter-spacing:.14em">${esEstaSemana ? 'ESTA SEMANA' : 'VOLVER A ESTA SEMANA'}</button><button class="icon-btn" data-sem="1">${ICON.right}</button></div>
      ${e && st.dia === hoy ? `<div class="time-big mb"><span class="cyan">${ICON.clock}</span><div><div class="eyebrow cyan">Hoy</div><div class="t">${esc(e.hora)}${e.horaFin ? ' – ' + esc(e.horaFin) : ''}</div></div></div>` : ''}
      <div class="days7">${sem.map((d) => {
        const m = marcasDia(d);
        return `<div class="d ${d === st.dia ? 'on' : ''} ${m.comp ? 'comp' : ''}" data-dia="${d}"><div class="w">${U.DIAS_CORTO[U.diaSemana(d)]}</div><div class="n">${U.parse(d).getDate()}</div><div class="mk">${m.es.map((x) => `<i class="${x.esTest ? 't' : ''}"></i>`).join('')}${m.comp ? '<i class="c"></i>' : ''}</div></div>`;
      }).join('')}</div>
      <div class="row gap-l xs muted mt-s"><span>— Entreno</span><span class="amber">— Test</span><span class="red">■ Competición</span></div>
      <div class="col gap mt">
        ${asistHTML}
        ${e ? `<div class="work-card" data-detalle="${e.id}" style="cursor:pointer">
          <div class="row between"><span class="eyebrow">${st.dia === hoy ? 'Hoy' : U.DIAS[U.diaSemana(st.dia)]} · ${U.DIAS[U.diaSemana(e.fecha)]} ${U.parse(e.fecha).getDate()} · ${esc(Logic.eqDeEntreno(e).nombre)}</span><span class="tag">${(Logic.TIPOS[e.tipo] || {}).corto || ''}</span></div>
          <div class="row between"><div class="t">${esc(e.titulo)}</div>${e.bloques && e.bloques.length ? `<span class="mono small muted">${U.fmtMetros(U.metrosEstimados(e.bloques))} m</span>` : ''}</div>
          ${(() => { const mb = Logic.miBote(e, me.id); return mb ? `<div class="card tight mt-s" style="background:rgba(61,214,208,.08);border-color:rgba(61,214,208,.35)"><div class="small">${ICON.boat} Vas en <b>${esc(mb.barco.nombre)}</b> <span class="xs muted">${esc(mb.barco.clase)}${mb.sinBote ? ' · bote a confirmar' : ''}</span> · <b>${esc(mb.asiento)}</b></div>${mb.companeros.length ? `<div class="xs muted mt-s">Con ${esc(mb.companeros.join(', '))}</div>` : ''}</div>` : Logic.botesDe(e).length ? `<div class="small mt-s">${ICON.boat} Botes: <b>${esc(Logic.botesTxt(e))}</b>${e.tipo === 'agua' ? ' <span class="xs muted">· todavía no te asignaron bote</span>' : ''}</div>` : ''; })()}
          ${e.notas ? `<div class="small muted mt-s">${esc(e.notas)}</div>` : ''}
          <div class="xs cyan mt-s">Tocá para ver el entreno completo ›</div>
          ${res ? `<div class="row gap mt" style="border-top:1px solid var(--line);padding-top:10px"><span class="green">${ICON.check}</span><span class="small grow">Anotado · <b class="mono">${U.fmtTiempo(res.parcial)}</b> /500</span><span class="small green" data-go="#/ergo/${e.id}">Ver ›</span></div>`
          : e.anota && e.anota.length && e.fecha <= hoy ? `<button class="btn primary block upper mt" data-go="#/ergo/${e.id}">${ICON.plus} Anotar resultados</button>` : e.anota && e.anota.length ? '<div class="xs muted mt-s">Ese día vas a anotar tus datos acá.</div>' : ''}
        </div>` : `<div class="empty small">${U.DIAS[U.diaSemana(st.dia)]}: sin entreno programado.</div>`}
        ${ents.length > 1 ? ents.slice(1).map((x) => `<div class="card tight click" data-detalle="${x.id}"><b>${esc(x.titulo)}</b> <span class="xs muted">${esc(x.hora)} · ${esc(Logic.eqDeEntreno(x).nombre)}</span></div>`).join('') : ''}
      </div>
      ${proxEv.length ? `<div class="eyebrow mt-l mb-s">Próximos</div>${proxEv.map(evRow).join('')}` : ''}`;

    U.on(main, 'click', '[data-sem]', (ev, b) => { const n = Number(b.dataset.sem); st.semana = n === 0 ? U.lunes(hoy) : U.addDias(st.semana, 7 * n); st.dia = n === 0 ? hoy : U.semanaDe(st.semana)[0]; vSemana(host); });
    U.on(main, 'click', '[data-dia]', (ev, b) => { st.dia = b.dataset.dia; vSemana(host); });
    U.on(main, 'click', '[data-go]', (ev, b) => { location.hash = b.dataset.go; });
    U.on(main, 'click', '[data-detalle]', (ev, b) => { if (ev.target.closest('[data-go], button')) return; detalleEntreno(b.dataset.detalle, () => vSemana(host)); });
    U.on(main, 'click', '[data-resp]', (ev, b) => {
      const r = b.dataset.resp;
      if (r === 'no') {
        U.modal({
          titulo: '¿Por qué no venís?', sub: 'Opcional', ancho: 420,
          html: `<form><div class="field"><input name="motivo" placeholder="Examen, médico, viaje…"></div><div class="row gap end"><button class="btn primary">Enviar</button></div></form>`,
          onMount: (el, close) => { $('form', el).onsubmit = (x) => { x.preventDefault(); Logic.setAsist(e.id, me.id, { respuesta: 'no', motivo: U.formData(x.target).motivo, porEntrenador: false }); close(); U.toast('Avisado. ¡Gracias!'); vSemana(host); }; },
        });
      } else { Logic.setAsist(e.id, me.id, { respuesta: 'voy', motivo: '', porEntrenador: false }); U.toast('¡Te esperamos!', 'ok'); vSemana(host); }
    });
  }
  /* ---------- Panel con la info completa de un entreno ---------- */
  function detalleEntreno(id, refrescar = () => {}) {
    const e = DB.get('entrenos', id);
    if (!e) return;
    const me = yo();
    const hoy = U.hoy();
    const tipo = Logic.TIPOS[e.tipo] || Logic.TIPOS.otro;
    const eq = Logic.eqDeEntreno(e);
    const a = Logic.asist(e.id, me.id);
    const ra = Logic.resumenAsistencia(e);
    const res = Logic.resultadoDe(e.id, me.id);
    const mb = Logic.miBote(e, me.id);
    const botes = e.tipo === 'agua' ? Logic.botesArmados(e) : [];
    const bloques = e.bloques || [];
    const durMin = bloques.reduce((t, b) => t + (b.tipo === 'tiempo' ? b.reps * b.valor : 0) + (b.reps > 1 ? (b.reps - 1) * (b.descanso || 0) : 0), 0);
    const seccion = (t, html) => `<div class="eyebrow mt mb-s">${t}</div>${html}`;
    const v = Logic.vino(e, me.id);
    const estado = v === true ? '<span class="tag green">Mandaste el trabajo</span>'
      : v === false ? '<span class="tag red">No mandaste el trabajo</span>'
      : a && a.respuesta === 'voy' ? '<span class="tag green">Dijiste que vas</span>'
      : a && a.respuesta === 'no' ? `<span class="tag red">Dijiste que no vas</span>${a.motivo ? ` <span class="xs muted">${esc(a.motivo)}</span>` : ''}`
      : '<span class="tag">Sin contestar</span>';
    const html = `
      <div class="row gap wrap mb">
        <span class="tag" style="color:${tipo.color};border-color:${tipo.color}">${esc(tipo.nombre)}</span>
        <span class="tag">${esc(U.fechaLarga(e.fecha))}</span>
        <span class="tag">${ICON.clock} ${esc(e.hora || '')}${e.horaFin ? '–' + esc(e.horaFin) : ''}</span>
        <span class="tag" style="color:${eq.color};border-color:${eq.color}">${esc(eq.nombre)}</span>
        ${e.esTest ? '<span class="tag amber">Test</span>' : ''}
      </div>
      ${bloques.length ? seccion('Plan', `<div class="card tight">${bloques.map((b, i) => `<div class="row gap" style="padding:6px 0;${i ? 'border-top:1px solid var(--line)' : ''}"><span class="mono xs muted" style="width:18px">${i + 1}</span><b class="grow">${esc(U.descBloques([b]))}</b>${b.reps > 1 ? `<span class="xs muted">${b.reps} series</span>` : ''}</div>`).join('')}
        <div class="row gap wrap xs muted mt-s" style="border-top:1px solid var(--line);padding-top:8px"><span>Total ~<b class="mono">${U.fmtMetros(U.metrosEstimados(bloques))} m</b></span>${durMin && bloques.every((x) => x.tipo === 'tiempo') ? `<span>Duración con pausas ~<b class="mono">${esc(U.fmtDuracion(durMin))}</b></span>` : ''}</div></div>`) : ''}
      ${e.notas ? seccion('Notas del entrenador', `<div class="card tight small" style="white-space:pre-wrap">${esc(e.notas)}</div>`) : ''}
      ${e.anota && e.anota.length ? seccion('Qué anotás', `<div class="row gap-s wrap">${e.anota.map((k) => `<span class="tag">${esc(Logic.ANOTA[k] || k)}</span>`).join('')}${e.conComentario ? '<span class="tag">comentario</span>' : ''}</div>`) : ''}
      ${seccion('Asistencia', `<div class="row gap wrap">${estado}<span class="xs muted">${ra.pasada ? `Vinieron ${ra.vinieron}` : `Van ${ra.van}`} de ${ra.total}</span></div>`)}
      ${e.tipo === 'agua' ? seccion('Botes', `${mb ? `<div class="card tight mb-s" style="background:rgba(61,214,208,.08);border-color:rgba(61,214,208,.35)"><div class="small">${ICON.boat} Vas en <b>${esc(mb.barco.nombre)}</b> <span class="xs muted">${esc(mb.barco.clase)}${mb.sinBote ? ' · bote a confirmar' : ''}</span> · <b>${esc(mb.asiento)}</b></div></div>` : '<div class="small muted mb-s">Todavía no te asignaron bote.</div>'}
        ${botes.length ? `<div class="grid2" style="gap:8px">${botes.map((x) => `<div class="card tight"><b class="small">${esc(x.barco ? x.barco.nombre : x.nombre)} <span class="xs muted">${esc(x.clase)}</span></b><div class="xs mt-s">${x.asientos.map((d, i) => `<div><span class="muted">${Logic.nombreAsiento(x.clase, i)}:</span> ${d ? `<span class="${d === me.id ? 'cyan' : ''}">${esc(Logic.nombreDep(d))}${d === me.id ? ' (vos)' : ''}</span>` : '<span class="dim">vacío</span>'}</div>`).join('')}</div></div>`).join('')}</div>` : ''}`) : ''}
      ${res ? seccion('Tu resultado', `<div class="card tight row gap wrap"><span class="green">${ICON.check}</span>${res.metros ? `<span class="small"><b class="mono">${U.fmtMetros(res.metros)}</b> m</span>` : ''}${res.tiempo ? `<span class="small"><b class="mono">${esc(U.fmtDuracion(res.tiempo))}</b></span>` : ''}${res.parcial ? `<span class="small"><b class="mono">${U.fmtTiempo(res.parcial)}</b> /500</span>` : ''}</div>`) : ''}
      <div class="row gap end mt">
        <button type="button" class="btn ghost" data-close>Cerrar</button>
        ${res ? `<button type="button" class="btn" data-ir="#/ergo/${e.id}">Ver mi resultado</button>` : e.anota && e.anota.length && e.fecha <= hoy ? `<button type="button" class="btn primary" data-ir="#/ergo/${e.id}">${ICON.plus} Anotar resultados</button>` : ''}
      </div>`;
    U.modal({
      titulo: e.titulo || 'Entreno', sub: `${U.DIAS[U.diaSemana(e.fecha)]} ${U.parse(e.fecha).getDate()} · ${e.hora || ''}`, ancho: 560, html,
      onMount: (el, close) => { U.on(el, 'click', '[data-ir]', (ev, b) => { close(); location.hash = b.dataset.ir; }); },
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
    const met = Logic.METRICAS[st.metrica];
    const hoy = U.hoy();
    const desde = st.periodo === '4s' ? U.addDias(hoy, -28) : st.periodo === '3m' ? U.addDias(hoy, -91) : '0000';
    const todos = Logic.resultadosDep(me.id);
    const base = st.metrica === 'metros' ? todos : todos.filter((r) => r.tipo === 'ergo');
    const rs = base.filter((r) => r.fecha >= desde && met.de(r) != null);
    const ult = rs[rs.length - 1], prev = rs[rs.length - 2];
    const best = rs.reduce((a, r) => (!a || (met.menorEsMejor ? met.de(r) < met.de(a) : met.de(r) > met.de(a)) ? r : a), null);
    const delta = ult && prev ? met.de(ult) - met.de(prev) : null;
    const peor = delta !== null && (met.menorEsMejor ? delta > 0 : delta < 0);
    const m = Logic.mejores(me.id);
    // Todos mis entrenamientos, del más nuevo al más viejo, agrupados por mes
    const tiposUsados = [...new Set(todos.map((r) => r.tipo).filter(Boolean))];
    if (st.listaTipo && !tiposUsados.includes(st.listaTipo)) st.listaTipo = '';
    const lista = [...todos].reverse().filter((r) => !st.listaTipo || r.tipo === st.listaTipo);
    const porMes = [];
    lista.forEach((r) => { const k = r.fecha.slice(0, 7); const g = porMes[porMes.length - 1]; if (g && g.k === k) g.rs.push(r); else porMes.push({ k, rs: [r] }); });
    main.innerHTML = `
      <div class="eyebrow">${esc(me.nombre)} · ${esc(Logic.nombresEquipos(me))}</div><h1>Mis datos</h1>
      <div class="row gap-s wrap mb">${[['parcial', 'Parcial /500m'], ['vatios', 'Vatios'], ['ppm', 'Pulso'], ['metros', 'Metros']].map(([k, t]) => `<button class="pill ${st.metrica === k ? 'on' : ''}" style="border:1px solid var(--line2)" data-met="${k}">${t}</button>`).join('')}</div>
      <div class="card">
        <div class="row between"><b class="small">Evolución · ${met.corto}${st.metrica === 'parcial' ? ' /500m' : ''}</b></div>
        <div class="pills mt-s">${[['4s', '4 sem'], ['3m', '3 m'], ['temp', 'Temp.']].map(([k, t]) => `<button class="pill ${st.periodo === k ? 'on solid' : ''}" data-per="${k}">${t}</button>`).join('')}</div>
        ${ult ? `<div class="row between top mt"><div><span class="big-num">${met.fmt(met.de(ult))}</span> <span class="small muted">${U.fechaCorta(ult.fecha)}</span></div>
          <div style="text-align:right">${delta !== null ? `<div class="mono small ${peor ? 'red' : 'green'}">${delta > 0 ? '+' : '−'}${st.metrica === 'parcial' ? Math.abs(delta).toFixed(1) + ' s' : met.fmt(Math.abs(delta))} vs ${U.fechaCorta(prev.fecha)}</div>` : ''}${best ? `<div class="xs muted">mejor ${met.fmt(met.de(best))} · ${U.fechaCorta(best.fecha)}</div>` : ''}</div></div>` : ''}
        <div class="mt">${Charts.linea([{ nombre: 'Yo', color: '#3dd6d0', puntos: rs.map((r) => ({ fecha: r.fecha, y: met.de(r), txt: r.titulo, id: r.id })) }], { invertir: met.menorEsMejor, fmt: met.fmt, area: true, mejor: true, alto: 230, ancho: 380 })}</div>
        ${rs.length ? '<div class="xs muted mt-s">Tocá un punto del gráfico para ver el trabajo.</div>' : ''}
      </div>
      <div class="grid3 mt">
        <div class="kpi g"><div class="lbl" style="font-size:9.5px">2000 m</div><div class="v">${m.mejor2000 ? U.fmtTiempo(m.mejor2000) : '—'}</div><div class="s">${m.mejor2000Res ? U.fechaCorta(m.mejor2000Res.fecha) : 'sin test'}</div></div>
        <div class="kpi c"><div class="lbl" style="font-size:9.5px">Mejor /500</div><div class="v">${m.mejorParcial ? U.fmtTiempo(m.mejorParcial) : '—'}</div><div class="s">${m.mejorParcialRes ? 'sesión ' + U.fechaCorta(m.mejorParcialRes.fecha) : ''}</div></div>
        <div class="kpi p"><div class="lbl" style="font-size:9.5px">Metros mes</div><div class="v">${U.fmtKm(Logic.metrosMes(me.id))}</div><div class="s">${U.MESES[new Date().getMonth()]}</div></div>
      </div>
      <div class="row between mt-l"><h2>Mis entrenamientos</h2><span class="tag">${lista.length}</span></div><div class="xs muted">Todos tus trabajos. El número de color compara el /500 con la vez anterior que hiciste el mismo trabajo.</div>
      ${tiposUsados.length > 1 ? `<div class="pills mt-s">${[['', 'Todos'], ...tiposUsados.map((t) => [t, (Logic.TIPOS[t] || {}).nombre || t])].map(([k, t]) => `<button class="pill ${st.listaTipo === k ? 'on solid' : ''}" data-lt="${k}">${esc(t)}</button>`).join('')}</div>` : ''}
      <div class="mt-s">${porMes.map((g) => {
        const [y, m] = g.k.split('-').map(Number);
        const mts = g.rs.reduce((a, r) => a + (r.metros || 0), 0);
        return `<div class="row between mt mb-s"><span class="eyebrow">${U.mesTitulo(y, m - 1)}</span><span class="xs muted">${g.rs.length} ${g.rs.length === 1 ? 'sesión' : 'sesiones'}${mts ? ' · ' + U.fmtKm(mts) : ''}</span></div>` + g.rs.map((r) => {
          const ant = todos.filter((x) => x.titulo === r.titulo && x.id !== r.id && (x.fecha < r.fecha || (x.fecha === r.fecha && (x.creado || '') < (r.creado || ''))) && x.parcial).slice(-1)[0];
          const d = ant && r.parcial ? r.parcial - ant.parcial : null;
          const tp = Logic.TIPOS[r.tipo];
          return `<div class="sess-row" data-res="${r.id}"><span class="i" style="width:auto;min-width:22px">${U.parse(r.fecha).getDate()}</span><div class="grow"><b>${esc(r.titulo || 'Sesión')}</b><div class="xs muted">${tp ? tp.nombre + ' · ' : ''}${r.metros ? Math.round(r.metros).toLocaleString('es-AR') + ' m' : ''}${r.tiempo ? ' · ' + U.fmtTiempo(r.tiempo) : ''}${r.fuente === 'foto' ? ' · 📷' : r.fuente === 'ergo' ? ' · 📶' : ''}</div></div>
          <div style="text-align:right"><div class="mono">${U.fmtTiempo(r.parcial)}</div>${d !== null ? `<div class="xs mono ${d > 0 ? 'red' : 'green'}">${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(1)}</div>` : ''}</div></div>`;
        }).join('');
      }).join('') || `<div class="empty small">${st.listaTipo ? 'No hay entrenamientos de este tipo.' : 'Todavía no anotaste sesiones. Tocá <b>Ergo</b> abajo.'}</div>`}</div>`;
    U.on(main, 'click', '[data-met]', (e, b) => { st.metrica = b.dataset.met; vDatos(host); });
    U.on(main, 'click', '[data-per]', (e, b) => { st.periodo = b.dataset.per; vDatos(host); });
    U.on(main, 'click', '[data-lt]', (e, b) => { st.listaTipo = b.dataset.lt; vDatos(host); });
    U.on(main, 'click', '[data-res]', (e, b) => detalleResultado(DB.get('resultados', b.dataset.res), () => vDatos(host)));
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
      idx: 0, paso: 'modo', energia: null, coste: null, comentario: '', fuente: 'manual', fotos: [], ...extra,
    };
  }
  function vElegir(host) {
    const main = vista(host);
    const me = yo();
    const hoy = U.hoy();
    const pendientes = DB.where('entrenos', (e) => e.fecha <= hoy && e.fecha >= U.addDias(hoy, -4) && e.anota && e.anota.length && !Logic.resultadoDe(e.id, me.id)).sort((a, b) => b.fecha.localeCompare(a.fecha));
    main.innerHTML = `
      <div class="eyebrow">Anotar</div><h1>¿Qué entrenaste?</h1>
      <div class="card mt row gap click" data-vivo style="border-color:rgba(61,214,208,.45);background:rgba(61,214,208,.06)"><span class="cyan" style="font-size:22px">${ICON.bt || '📶'}</span><div class="grow"><b>Conectar al ergómetro</b><div class="small muted">Datos en vivo en el celular por Bluetooth (PM5 de Concept2)</div></div><span class="dim">${ICON.right}</span></div>
      <div class="photo-zone mt">
        <div class="ic">${ICON.camera}</div>
        <b>Sacale una foto a la pantalla</b>
        <div class="small muted mt-s">Del ergómetro o del cuenta remadas. La IA lee los datos y vos solo revisás.</div>
        <div class="row gap mt" style="justify-content:center"><button class="btn primary" data-foto="camara">${ICON.camera} Cámara</button><button class="btn" data-foto="galeria">${ICON.image} Galería</button></div>
        <div class="small mt-s" data-estado></div>
      </div>
      <div class="eyebrow mt-l mb-s">Del plan${pendientes.length ? ' · sin anotar' : ''}</div>
      ${pendientes.map((e) => `<div class="card tight click mb-s row gap" data-ent="${e.id}"><div class="grow"><div class="xs muted">${U.cuando(e.fecha)} · ${(Logic.TIPOS[e.tipo] || {}).nombre}</div><b>${esc(e.titulo)}</b></div><span class="green">${ICON.right}</span></div>`).join('') || '<div class="small muted mb">No tenés entrenos pendientes de anotar. 💪</div>'}
      <button class="btn block mt" data-libre>${ICON.plus} Sesión libre (no está en el plan)</button>
      <input type="file" accept="image/*" capture="environment" data-in="camara" hidden>
      <input type="file" accept="image/*" multiple data-in="galeria" hidden>`;
    U.on(main, 'click', '[data-ent]', (e, b) => { flow = null; location.hash = '#/ergo/' + b.dataset.ent; });
    U.on(main, 'click', '[data-libre]', () => { flow = nuevoFlow(null, { paso: 'libre' }); pintarFlow(host); });
    U.on(main, 'click', '[data-vivo]', () => { flow = nuevoFlow(pendientes.find((x) => x.fecha === hoy && x.tipo === 'ergo') || null, { paso: 'vivo', desde: 'elegir' }); pintarFlow(host); });
    U.on(main, 'click', '[data-foto]', (e, b) => {
      if (!Gemini.clave()) { U.toast('Tu entrenador todavía no configuró la IA (Club → Inteligencia artificial).', 'error'); return; }
      $(`[data-in="${b.dataset.foto}"]`, main).click();
    });
    $$('input[type=file]', main).forEach((inp) => {
      inp.onchange = async () => {
        const files = [...inp.files]; inp.value = '';
        if (!files.length) return;
        // Si hay un entreno de hoy sin anotar, la foto se asocia a ese
        const e = pendientes.find((x) => x.fecha === hoy) || null;
        flow = nuevoFlow(e, { paso: 'leyendo' });
        pintarFlow(host);
        await leerFotos(host, files);
      };
    });
  }

  async function leerFotos(host, files) {
    try {
      const { sesiones, fotos } = await Gemini.analizar(files, (t) => { const el = $('[data-estado]', host); if (el) el.textContent = t; });
      if (!sesiones.length || !sesiones[0].series.length) throw new Error('no se encontraron datos en la foto. Probá con más luz o más cerca de la pantalla.');
      const s = sesiones[0];
      flow.series = s.series;
      flow.fotos = fotos;
      flow.fuente = 'foto';
      if (!flow.entrenoId) { flow.tipo = s.medio; flow.titulo = s.descripcion || flow.titulo; if (s.fecha) flow.fecha = s.fecha; }
      flow.paso = 'revisar';
      if (sesiones.length > 1) U.toast(`La IA encontró ${sesiones.length} sesiones; se carga la primera.`);
    } catch (err) {
      console.error(err);
      U.toast('No se pudo leer la foto: ' + err.message, 'error');
      flow.paso = flow.plan.length ? 'modo' : 'libre';
    }
    pintarFlow(host);
  }

  function pasos() {
    const n = flow.series.length || 1;
    return { total: n + 2, actual: flow.paso === 'serie' ? flow.idx + 1 : flow.paso === 'bienestar' ? n + 1 : flow.paso === 'final' ? n + 2 : 0 };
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

    if (f.paso === 'libre') {
      main.innerHTML = cabFlow('Sesión libre', 'Nueva sesión') + `
        <form class="mt">
          <div class="field"><label>Fecha</label><input type="date" name="fecha" value="${f.fecha}"></div>
          <div class="field"><label>Tipo</label><select name="tipo">${Object.entries(Logic.TIPOS).filter(([k]) => k !== 'gimnasio').map(([k, t]) => `<option value="${k}" ${f.tipo === k ? 'selected' : ''}>${t.nombre}</option>`).join('')}</select></div>
          <div class="row gap"><div class="field" style="width:80px"><label>Series</label><input name="reps" inputmode="numeric" value="1"></div><div class="field grow"><label>De</label><input name="valor" inputmode="decimal" value="2000"></div>
          <div class="field" style="width:110px"><label>&nbsp;</label><select name="u"><option value="dist">metros</option><option value="tiempo">minutos</option></select></div></div>
          <div class="photo-zone mb" style="padding:14px"><div class="small">¿Tenés foto de la pantalla?</div><div class="row gap mt-s" style="justify-content:center"><button type="button" class="btn sm primary" data-foto="camara">${ICON.camera} Cámara</button><button type="button" class="btn sm" data-foto="galeria">${ICON.image} Galería</button></div></div>
          <button class="btn primary block lg upper">Anotar a mano ›</button>
        </form>
        <input type="file" accept="image/*" capture="environment" data-in="camara" hidden><input type="file" accept="image/*" multiple data-in="galeria" hidden>`;
      bindCab(main, host);
      bindFotos(main, host);
      $('form', main).onsubmit = (e) => {
        e.preventDefault();
        const d = U.formData(e.target);
        const reps = Math.max(1, Math.min(30, Number(d.reps) || 1));
        const valor = d.u === 'tiempo' ? Math.round(Number(String(d.valor).replace(',', '.')) * 60) : Number(d.valor);
        if (!valor) { U.toast('Indicá la distancia o el tiempo.', 'error'); return; }
        const bloques = [{ reps, tipo: d.u, valor, descanso: 0 }];
        Object.assign(f, { fecha: d.fecha, tipo: d.tipo, titulo: U.descBloques(bloques), plan: U.seriesPlanas(bloques) });
        f.series = f.plan.map((s) => ({ metros: s.tipo === 'dist' ? s.valor : null, tiempo: s.tipo === 'tiempo' ? s.valor : null }));
        f.paso = 'serie'; f.idx = 0;
        pintarFlow(host);
      };
      return;
    }

    if (f.paso === 'modo') {
      main.innerHTML = cabFlow(esc(f.titulo), U.cuando(f.fecha).toUpperCase()) + `
        <div class="small muted">${f.plan.length} serie${f.plan.length !== 1 ? 's' : ''} · anotás ${(f.anota || []).map((a) => Logic.ANOTA[a]).join(', ')}</div>
        <div class="photo-zone mt">
          <div class="ic">${ICON.camera}</div><b>Con foto (recomendado)</b>
          <div class="small muted mt-s">Foto a la pantalla de resumen o de intervalos. Podés subir varias.</div>
          <div class="row gap mt" style="justify-content:center"><button class="btn primary" data-foto="camara">${ICON.camera} Cámara</button><button class="btn" data-foto="galeria">${ICON.image} Galería</button></div>
        </div>
        <button class="btn block lg mt" data-vivo-ent style="border-color:rgba(61,214,208,.45);color:var(--cyan)">📶 Remar conectado al ergómetro</button>
        <button class="btn block lg mt-s" data-mano>${ICON.edit} Anotar serie por serie</button>
        <input type="file" accept="image/*" capture="environment" data-in="camara" hidden><input type="file" accept="image/*" multiple data-in="galeria" hidden>`;
      bindCab(main, host);
      bindFotos(main, host);
      $('[data-mano]', main).onclick = () => { f.paso = 'serie'; f.idx = 0; pintarFlow(host); };
      $('[data-vivo-ent]', main).onclick = () => { f.paso = 'vivo'; f.desde = 'modo'; pintarFlow(host); };
      return;
    }

    if (f.paso === 'vivo') { pintarVivo(main, host); return; }

    if (f.paso === 'revisar') {
      const res = Logic.armarResultado({ series: f.series });
      main.innerHTML = cabFlow('Revisá los datos', f.fuente === 'ergo' ? 'Del ergómetro' : 'Leído con IA') + `
        <div class="thumbs mb">${f.fotos.map((x) => `<img src="${x.url}" alt="">`).join('')}</div>
        <div class="field"><label>Sesión</label><input class="input" data-titulo value="${esc(f.titulo)}" ${f.entrenoId ? 'readonly' : ''}></div>
        <div class="col gap-s">${f.series.map((s, i) => `<div class="card tight" data-i="${i}"><div class="row between mb-s"><span class="eyebrow muted">Serie ${i + 1}</span><span class="mono small green" data-p>${s.metros && s.tiempo ? U.fmtTiempo(U.parcialDe(s.metros, s.tiempo)) + ' /500' : ''}</span></div>
          <div class="grid2" style="grid-template-columns:repeat(4,1fr);gap:6px">
            <input class="input sm-in" name="metros" inputmode="numeric" value="${s.metros ?? ''}" placeholder="m">
            <input class="input sm-in" name="tiempo" inputmode="decimal" value="${s.tiempo ? U.fmtTiempo(s.tiempo) : ''}" placeholder="tiempo">
            <input class="input sm-in" name="spm" inputmode="numeric" value="${s.spm ?? ''}" placeholder="spm">
            <input class="input sm-in" name="ppm" inputmode="numeric" value="${s.ppm ?? ''}" placeholder="ppm">
          </div></div>`).join('')}</div>
        <div class="card mt row between"><span class="small muted">Total</span><span class="mono" data-tot>${U.fmtMetros(res.metros)} m · ${U.fmtTiempo(res.parcial)} /500</span></div>
        ${f.plan.length && f.plan.length !== f.series.length ? `<div class="small amber mt">El plan tenía ${f.plan.length} series y la foto ${f.series.length}. Revisá que esté bien.</div>` : ''}
        <div class="sticky-foot"><button class="btn primary block lg upper" data-ok>Todo bien ›</button></div>`;
      bindCab(main, host);
      const leer = () => {
        f.series = $$('[data-i]', main).map((c) => {
          const g = (n) => $(`[name=${n}]`, c).value.trim();
          const s = { metros: g('metros') ? Number(g('metros')) : null, tiempo: U.parseTiempo(g('tiempo')), spm: g('spm') ? Number(g('spm')) : null, ppm: g('ppm') ? Number(g('ppm')) : null };
          $('[data-p]', c).textContent = s.metros && s.tiempo ? U.fmtTiempo(U.parcialDe(s.metros, s.tiempo)) + ' /500' : '';
          return s;
        });
        const r = Logic.armarResultado({ series: f.series.filter((s) => s.metros || s.tiempo) });
        $('[data-tot]', main).textContent = `${U.fmtMetros(r.metros)} m · ${U.fmtTiempo(r.parcial)} /500`;
        if (!f.entrenoId) f.titulo = $('[data-titulo]', main).value;
      };
      main.addEventListener('input', leer);
      $('[data-ok]', main).onclick = () => { leer(); f.series = f.series.filter((s) => s.metros || s.tiempo); f.paso = 'bienestar'; pintarFlow(host); };
      return;
    }

    if (f.paso === 'serie') {
      const plan = f.plan[f.idx] || { tipo: 'dist', valor: null };
      const s = f.series[f.idx] || (f.series[f.idx] = {});
      const objetivo = plan.tipo === 'dist' ? `${plan.valor} m` : U.fmtDuracion(plan.valor);
      const campo = (k, lbl, sub, val, ph, oblig) => `<div class="row-f" data-campo="${k}"><div><div class="lbl" style="color:var(--text)">${lbl} ${oblig ? '<span class="tag green" style="font-size:9px;padding:1px 5px">obligatorio</span>' : ''}</div><div class="xs muted">${sub}</div></div><input name="${k}" value="${val ?? ''}" placeholder="${ph}" inputmode="${k === 'tiempo' ? 'decimal' : 'numeric'}" autocomplete="off"></div>`;
      main.innerHTML = cabFlow('', `${esc(f.titulo)} · ${f.idx + 1}/${f.series.length}`) + `
        <div class="rep-card">
          <div class="row-f"><div><div class="eyebrow">Serie ${f.idx + 1}/${f.series.length} · ${objetivo}</div><div class="xs muted">${plan.descanso ? 'descanso ' + U.fmtDuracion(plan.descanso) : 'anotá lo que marca la pantalla'}</div></div></div>
          ${plan.tipo === 'dist' ? campo('tiempo', 'Tiempo', `en los ${plan.valor} m`, s.tiempo ? U.fmtTiempo(s.tiempo) : '', '0:00.0', true) : campo('metros', 'Metros', `en ${U.fmtDuracion(plan.valor)}`, s.metros, '0', true)}
          ${pide('spm') ? campo('spm', 'Paladas por minuto', 'media de la serie', s.spm, '—', false) : ''}
          ${pide('ppm') ? campo('ppm', 'Pulso medio', 'al terminar', s.ppm, '—', false) : ''}
          <div class="row-f"><div><div class="lbl">Parcial /500m <span class="tag" style="font-size:9px;padding:1px 5px">auto</span></div><div class="auto" data-parc>—</div></div><div style="text-align:right"><div class="lbl">Vatios <span class="tag" style="font-size:9px;padding:1px 5px">auto</span></div><div class="auto" data-w>—</div></div></div>
        </div>
        <div class="sticky-foot row gap"><button class="icon-btn" style="width:52px;height:52px" data-prev ${f.idx === 0 ? 'disabled' : ''}>${ICON.left}</button><button class="btn primary grow lg upper" data-next>${f.idx < f.series.length - 1 ? `Serie ${f.idx + 2} ›` : 'Siguiente ›'}</button></div>`;
      bindCab(main, host);
      const calc = () => {
        const t = plan.tipo === 'dist' ? U.parseTiempo($('[name=tiempo]', main).value) : plan.valor;
        const m = plan.tipo === 'dist' ? plan.valor : Number($('[name=metros]', main).value);
        const p = m && t ? U.parcialDe(m, t) : null;
        $('[data-parc]', main).textContent = p ? U.fmtTiempo(p) : '—';
        $('[data-w]', main).textContent = p ? U.vatiosDeParcial(p) + ' W' : '—';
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
        if (plan.tipo === 'dist') { s.metros = plan.valor; s.tiempo = U.parseTiempo(g('tiempo')); } else { s.tiempo = plan.valor; s.metros = g('metros') ? Number(g('metros')) : null; }
        if (pide('spm')) s.spm = g('spm') ? Number(g('spm')) : null;
        if (pide('ppm')) s.ppm = g('ppm') ? Number(g('ppm')) : null;
      };
      $('[data-prev]', main).onclick = () => { guardar(); f.idx--; pintarFlow(host); };
      $('[data-next]', main).onclick = () => {
        guardar();
        if (!(plan.tipo === 'dist' ? s.tiempo : s.metros)) { U.toast(plan.tipo === 'dist' ? 'Anotá el tiempo de la serie.' : 'Anotá los metros de la serie.', 'error'); return; }
        if (f.idx < f.series.length - 1) f.idx++; else f.paso = 'bienestar';
        pintarFlow(host);
      };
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
      const res = Logic.armarResultado({ series: f.series });
      main.innerHTML = cabFlow('Revisá y enviá', U.cuando(f.fecha).toUpperCase()) + `
        <div class="card hl"><div class="eyebrow">${esc(f.titulo || 'Sesión')}</div>
          <div class="grid3 mt"><div><div class="lbl">Metros</div><div class="mono" style="font-size:20px;font-weight:700">${U.fmtMetros(res.metros)}</div></div><div><div class="lbl">/500 medio</div><div class="mono green" style="font-size:20px;font-weight:700">${U.fmtTiempo(res.parcial)}</div></div><div><div class="lbl">Vatios</div><div class="mono" style="font-size:20px;font-weight:700">${res.vatios ?? '—'}</div></div></div></div>
        <div class="mt">${Registro.tablaSeries(res)}</div>
        <div class="small muted mt">${f.energia ? `Energía ${f.energia}/5 · ` : ''}${f.coste ? `Coste ${f.coste}/10` : ''}${f.comentario ? ` · “${esc(f.comentario)}”` : ''}</div>
        <div class="sticky-foot"><button class="btn primary block lg upper" data-guardar>${ICON.check} Enviar al entrenador</button></div>`;
      bindCab(main, host);
      $('[data-guardar]', main).onclick = () => {
        const me = yo();
        const r = DB.put('resultados', Logic.armarResultado({
          id: f.entrenoId ? `res_${f.entrenoId}_${me.id}` : undefined,
          deportistaId: me.id, entrenoId: f.entrenoId, fecha: f.fecha, tipo: f.tipo, titulo: f.titulo || 'Sesión libre',
          series: f.series, energia: f.energia, coste: f.coste, comentario: f.comentario, fuente: f.fuente, creado: new Date().toISOString(),
        }));
        if (f.entrenoId) { const a = Logic.asist(f.entrenoId, me.id); Logic.setAsist(f.entrenoId, me.id, { respuesta: (a && a.respuesta) || 'voy', presente: a && a.presente === false ? false : a ? a.presente ?? null : null }); }
        flow = null;
        const m = Logic.mejores(me.id);
        const record = r.series.some((s) => s.parcial && s.parcial === m.mejorParcial);
        U.toast(record ? '¡Enviado! 🔥 Nuevo mejor parcial' : '¡Enviado! Buen trabajo 💪', 'ok');
        location.hash = '#/datos';
      };
    }
  }
  function bindCab(main, host) {
    const atras = $('[data-atras]', main);
    if (atras) atras.onclick = () => {
      const f = flow;
      if (f.paso === 'serie' && f.idx > 0) { f.idx--; }
      else if (f.paso === 'vivo') { PM5.desconectar(); soltarPantalla(); if (f.desde === 'modo') f.paso = 'modo'; else { flow = null; location.hash = '#/ergo'; return vErgo(host); } }
      else if (f.paso === 'bienestar') { if (f.fuente === 'foto' || f.fuente === 'ergo') f.paso = 'revisar'; else { f.paso = 'serie'; f.idx = f.series.length - 1; } }
      else if (f.paso === 'final') f.paso = 'bienestar';
      else if (f.paso === 'serie' || f.paso === 'revisar') f.paso = f.entrenoId ? 'modo' : 'libre';
      else { flow = null; location.hash = '#/ergo'; return vErgo(host); }
      pintarFlow(host);
    };
    const salir = $('[data-salir]', main);
    if (salir) salir.onclick = async () => {
      if (await U.confirmar('¿Salir sin guardar?', { ok: 'Salir', peligro: true })) { flow = null; location.hash = '#/semana'; }
    };
  }
  /* ---------------- Ergómetro en vivo (PM5 por Bluetooth) ---------------- */
  let wakeLock = null;
  let soltarVivo = null;
  async function mantenerPantalla() { try { if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) { /* no disponible */ } }
  function soltarPantalla() { try { if (wakeLock) wakeLock.release(); } catch (e) { /* nada */ } wakeLock = null; if (soltarVivo) { soltarVivo(); soltarVivo = null; } }
  const fmtR = (s) => (s ? U.fmtTiempo(s) : '—');
  const fmtT = (s) => (s ? U.fmtTiempo(s, 0) : '0:00');
  function graficoRitmo(h) {
    const xs = h.slice(-80).filter((x) => x.ritmo && x.ritmo < 300);
    if (xs.length < 2) return '<div class="xs dim" style="padding:20px 0;text-align:center">El gráfico aparece cuando empezás a remar</div>';
    const W = 320, H = 90, min = Math.min(...xs.map((x) => x.ritmo)) - 2, max = Math.max(...xs.map((x) => x.ritmo)) + 2;
    const pts = xs.map((x, i) => `${((i / (xs.length - 1)) * W).toFixed(1)},${(((x.ritmo - min) / (max - min || 1)) * H).toFixed(1)}`).join(' ');
    return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="width:100%;height:90px"><polyline points="${pts}" fill="none" stroke="var(--cyan)" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>
      <div class="row between xs dim"><span>más rápido ${fmtR(min + 2)}</span><span>/500 por palada (arriba = más rápido)</span><span>${fmtR(max - 2)}</span></div>`;
  }
  function pintarVivo(main, host) {
    const f = flow;
    const d = PM5.estado();
    if (!d || !d.conectado) {
      const ios = PM5.esIOS();
      main.innerHTML = cabFlow('Conectar al ergómetro', f.titulo ? esc(f.titulo).toUpperCase() : 'EN VIVO') + `
        <div class="photo-zone mt"><div class="ic">📶</div><b>Ergómetro Concept2 con monitor PM5</b>
          <div class="small muted mt-s">1. En el monitor tocá <b>Conectar</b> (o el ícono de Bluetooth) para que se pueda encontrar.<br>2. Tocá el botón de abajo y elegí el <b>PM5</b> en la lista.</div>
          ${PM5.soportado() ? '<button class="btn primary lg mt" data-conectar>📶 Buscar el ergómetro</button>' : `<div class="small amber mt">${ios ? 'En iPhone, Safari no permite Bluetooth en páginas web. Abrí la app con el navegador <b>Bluefy</b> (gratis en el App Store) y conectá desde ahí.' : 'Este navegador no tiene Bluetooth. Abrí la app en <b>Chrome</b>.'}</div>`}
          <div class="small mt-s" data-estado></div>
        </div>
        <div class="xs dim mt">Los datos se ven en vivo en el celular. Al terminar los pasás a tu entreno con un toque.</div>`;
      bindCab(main, host);
      const b = $('[data-conectar]', main);
      if (b) b.onclick = async () => {
        b.disabled = true; $('[data-estado]', main).textContent = 'Buscando…';
        try { await PM5.conectar(); mantenerPantalla(); pintarFlow(host); }
        catch (err) { b.disabled = false; $('[data-estado]', main).textContent = err && err.name === 'NotFoundError' ? 'No elegiste ningún ergómetro.' : 'No se pudo conectar: ' + (err.message || err); }
      };
      return;
    }
    const plan = f.plan || [];
    main.innerHTML = cabFlow('', 'Ergómetro en vivo') + `
      <div class="row gap mb-s"><span class="dot round" data-k="punto" style="background:var(--green)"></span><b class="small grow" data-k="nombre"></b><span class="tag" data-k="estado"></span></div>
      ${plan.length ? '<div class="card tight mb-s small" data-k="objetivo"></div>' : ''}
      <div class="vivo-main card">
        <div class="vivo-ritmo"><span class="eyebrow muted">/500 ahora</span><b class="mono" data-k="ritmo">—</b></div>
        <div class="vivo-grid">
          <div><span class="eyebrow muted">Tiempo</span><b class="mono" data-k="tiempo">0:00</b></div>
          <div><span class="eyebrow muted">Metros</span><b class="mono" data-k="metros">0</b></div>
          <div><span class="eyebrow muted">Paladas/min</span><b class="mono" data-k="spm">—</b></div>
          <div><span class="eyebrow muted">Vatios</span><b class="mono" data-k="vatios">—</b></div>
          <div><span class="eyebrow muted">Pulso</span><b class="mono" data-k="ppm">—</b></div>
          <div><span class="eyebrow muted">Calorías</span><b class="mono" data-k="cal">—</b></div>
        </div>
      </div>
      <div class="card tight mt-s" data-k="grafico"></div>
      <div class="vivo-mas mt-s">
        <div><span>/500 promedio</span><b class="mono" data-k="ritmoProm">—</b></div>
        <div><span>Vatios promedio</span><b class="mono" data-k="vatiosProm">—</b></div>
        <div><span>Metros por palada</span><b class="mono" data-k="distPalada">—</b></div>
        <div><span>Paladas</span><b class="mono" data-k="paladas">0</b></div>
        <div><span>Fuerza pico</span><b class="mono" data-k="fuerzaPico">—</b></div>
        <div><span>Fuerza media</span><b class="mono" data-k="fuerzaProm">—</b></div>
        <div><span>Largo de palada</span><b class="mono" data-k="largo">—</b></div>
        <div><span>Ritmo drive : recup.</span><b class="mono" data-k="ratio">—</b></div>
        <div><span>Drag factor</span><b class="mono" data-k="drag">—</b></div>
        <div><span>Proyectado</span><b class="mono" data-k="proy">—</b></div>
      </div>
      <div data-k="parciales"></div>
      <div class="sticky-foot row gap"><button class="btn" data-desc>Desconectar</button><button class="btn primary grow upper" data-fin>Terminar y anotar ›</button></div>`;
    bindCab(main, host);
    const set = (k, v) => { const el = $(`[data-k="${k}"]`, main); if (el) el.textContent = v; };
    let ultGraf = 0;
    const pintar = (x) => {
      if (!main.isConnected) return;
      set('nombre', x.nombre + (x.conectado ? '' : ' · desconectado'));
      $('[data-k="punto"]', main).style.background = x.conectado ? 'var(--green)' : 'var(--red)';
      set('estado', x.porIntervalos && x.descanso ? 'Descanso' : x.estadoTxt);
      set('ritmo', fmtR(x.ritmo)); set('tiempo', fmtT(x.tiempo)); set('metros', U.fmtMetros(x.metros));
      set('spm', x.spm ?? '—'); set('vatios', x.vatios ?? '—'); set('ppm', x.ppm ?? '—'); set('cal', x.calorias ?? '—');
      set('ritmoProm', fmtR(x.ritmoProm)); set('vatiosProm', x.vatiosProm ? x.vatiosProm + ' W' : '—');
      set('distPalada', x.distPalada ? x.distPalada.toFixed(1) + ' m' : '—'); set('paladas', x.paladas || 0);
      set('fuerzaPico', x.fuerzaPico ? x.fuerzaPico + ' N' : '—'); set('fuerzaProm', x.fuerzaProm ? x.fuerzaProm + ' N' : '—');
      set('largo', x.largoPalada ? x.largoPalada.toFixed(2) + ' m' : '—');
      set('ratio', x.tiempoDrive && x.tiempoRecup ? `1 : ${(x.tiempoRecup / x.tiempoDrive).toFixed(1)}` : '—');
      set('drag', x.drag ?? '—');
      set('proy', x.proyectadoMetros ? `${U.fmtMetros(x.proyectadoMetros)} m` : x.proyectadoTiempo ? fmtT(x.proyectadoTiempo) : '—');
      if (plan.length) {
        const i = Math.min(plan.length - 1, x.porIntervalos ? x.intervalo : 0);
        const s = plan[i];
        set('objetivo', `Serie ${i + 1} de ${plan.length} · objetivo ${s.tipo === 'dist' ? s.valor + ' m' : U.fmtDuracion(s.valor)}`);
      }
      if (Date.now() - ultGraf > 900) { ultGraf = Date.now(); $('[data-k="grafico"]', main).innerHTML = graficoRitmo(x.historial); }
      const ps = x.parciales.filter((p) => p.metros && p.tiempo);
      $('[data-k="parciales"]', main).innerHTML = ps.length ? `<div class="eyebrow mt mb-s">${x.porIntervalos ? 'Intervalos' : 'Parciales'}</div><div class="table-wrap"><table class="t"><thead><tr><th>#</th><th class="r">Metros</th><th class="r">Tiempo</th><th class="r">/500</th><th class="r">Spm</th><th class="r">Ppm</th></tr></thead><tbody>${ps.map((p) => `<tr><td>${p.n}</td><td class="r num">${U.fmtMetros(p.metros)}</td><td class="r num">${fmtT(p.tiempo)}</td><td class="r num">${fmtR(U.parcialDe(p.metros, p.tiempo))}</td><td class="r num">${p.spm ?? ''}</td><td class="r num">${p.ppm ?? ''}</td></tr>`).join('')}</tbody></table></div>` : '';
      const fin = $('[data-fin]', main);
      if (fin) { fin.disabled = !PM5.aSeries().length; fin.classList.toggle('pulse', [10, 11, 12].includes(x.estado)); }
    };
    pintar(d);
    if (soltarVivo) soltarVivo();
    soltarVivo = PM5.escuchar(pintar);
    $('[data-desc]', main).onclick = () => { PM5.desconectar(); soltarPantalla(); pintarFlow(host); };
    $('[data-fin]', main).onclick = () => {
      const series = PM5.aSeries();
      if (!series.length) { U.toast('Todavía no hay datos para anotar.', 'error'); return; }
      PM5.desconectar(); soltarPantalla();
      f.series = series; f.fuente = 'ergo'; f.fotos = [];
      if (!f.entrenoId) { f.tipo = 'ergo'; f.titulo = series.length > 1 ? `${series.length} × ${U.fmtMetros(series[0].metros)} m` : `${U.fmtMetros(series[0].metros)} m`; }
      f.paso = 'revisar';
      pintarFlow(host);
    };
  }

  function bindFotos(main, host) {
    U.on(main, 'click', '[data-foto]', (e, b) => {
      if (!Gemini.clave()) { U.toast('Tu entrenador todavía no configuró la IA (Club → Inteligencia artificial).', 'error'); return; }
      $(`[data-in="${b.dataset.foto}"]`, main).click();
    });
    $$('input[type=file]', main).forEach((inp) => {
      inp.onchange = async () => {
        const files = [...inp.files]; inp.value = '';
        if (!files.length) return;
        flow.paso = 'leyendo'; pintarFlow(host);
        await leerFotos(host, files);
      };
    });
  }

  /* ---------------- Tabla: comparar con los demás ---------------- */
  const medalla = (i) => ['🥇', '🥈', '🥉'][i] || String(i + 1);
  function filaRank(i, d, me, valor, sub, conEquipo) {
    return `<div class="rank ${d.id === me.id ? 'yo' : ''}"><span class="pos">${medalla(i)}</span><span class="avatar">${U.iniciales(d.nombre)}</span>
      <div class="grow" style="min-width:0"><b class="ellipsis" style="display:block">${esc(d.nombre)}${d.id === me.id ? ' <span class="tag cyan">Vos</span>' : ''}</b>${sub || conEquipo ? `<div class="xs muted ellipsis">${conEquipo ? esc(Logic.nombresEquipos(d) || 'Sin equipo') : ''}${sub && conEquipo ? ' · ' : ''}${sub || ''}</div>` : ''}</div>
      <div class="mono v">${valor}</div></div>`;
  }
  function vTabla(host) {
    const main = vista(host);
    const me = yo();
    const hoy = U.hoy();
    // Lo que se ve acá lo decide el entrenador (página Rankings)
    const comparar = Logic.rankingsConfig().compararEntrenos;
    const rks = Logic.rankingsLista().filter((r) => r.visible && true);
    const modos = [comparar && ['entreno', 'Por entreno'], rks.length && ['ranking', 'Ranking']].filter(Boolean);
    if (!modos.find(([k]) => k === st.tbModo)) st.tbModo = modos.length ? modos[0][0] : '';
    let cuerpo = '';
    if (st.tbModo === 'entreno') {
      // Entrenos de mi equipo que ya tienen resultados anotados
      const ents = DB.where('entrenos', (e) => e.fecha <= hoy)
        .filter((e) => DB.where('resultados', (r) => r.entrenoId === e.id).length)
        .sort((a, b) => b.fecha.localeCompare(a.fecha) || (b.hora || '').localeCompare(a.hora || '')).slice(0, 40);
      if (!ents.find((e) => e.id === st.tbEnt)) st.tbEnt = (ents.find((e) => Logic.resultadoDe(e.id, me.id)) || ents[0] || {}).id || '';
      const e = DB.get('entrenos', st.tbEnt);
      if (!e) cuerpo = '<div class="empty">Todavía nadie de tu equipo anotó un entreno. Cuando anoten, vas a poder comparar acá.</div>';
      else {
        const rs = DB.where('resultados', (r) => r.entrenoId === e.id);
        const conParcial = rs.some((r) => r.parcial);
        rs.sort((a, b) => (conParcial ? (a.parcial || 1e9) - (b.parcial || 1e9) : (b.metros || 0) - (a.metros || 0)));
        const mio = rs.findIndex((r) => r.deportistaId === me.id);
        const primero = rs[0];
        const dif = mio > 0 && conParcial && rs[mio].parcial && primero.parcial ? rs[mio].parcial - primero.parcial : null;
        cuerpo = `<div class="field"><select class="input" data-ent>${ents.map((x) => `<option value="${x.id}" ${x.id === e.id ? 'selected' : ''}>${U.fechaCorta(x.fecha)} · ${esc(x.titulo)}${Logic.resultadoDe(x.id, me.id) ? '' : ' (no anotaste)'}</option>`).join('')}</select></div>
          <div class="card tight mb">${mio >= 0 ? `<div class="row gap"><span class="big-num" style="font-size:30px">${mio + 1}º</span><div class="grow small">de ${rs.length} que anotaron${dif !== null ? `<div class="xs muted">a <b class="mono">${dif.toFixed(1)} s</b> /500 del primero</div>` : mio === 0 ? '<div class="xs green">¡Sos el mejor de este entreno!</div>' : ''}</div></div>` : `<div class="small muted">No anotaste este entreno. ${rs.length} ${rs.length === 1 ? 'compañero lo anotó' : 'compañeros lo anotaron'}.</div>`}</div>
          <div class="eyebrow mb-s">${conParcial ? 'Ordenado por parcial /500' : 'Ordenado por metros'}</div>
          ${rs.map((r, i) => {
            const d = DB.get('deportistas', r.deportistaId) || { id: r.deportistaId, nombre: '—' };
            const sub = [r.metros ? U.fmtMetros(r.metros) + ' m' : '', r.tiempo ? U.fmtTiempo(r.tiempo) : '', r.vatios ? r.vatios + ' W' : '', r.spm ? r.spm + ' spm' : ''].filter(Boolean).join(' · ');
            return filaRank(i, d, me, conParcial ? (r.parcial ? U.fmtTiempo(r.parcial) : '—') : (r.metros ? U.fmtMetros(r.metros) + ' m' : '—'), sub, false);
          }).join('')}`;
      }
    } else if (st.tbModo === 'ranking') {
      if (!rks.find((r) => r.id === st.tbRk)) st.tbRk = rks[0].id;
      const rk = rks.find((r) => r.id === st.tbRk);
      const met = Logic.RANK_METRICAS[rk.metrica] || Logic.RANK_METRICAS.metros;
      const filas = Logic.tablaRanking(rk);
      const mio = filas.findIndex((x) => x.d.id === me.id);
      cuerpo = `${rks.length > 1 ? `<div class="pills sueltas mb-s">${rks.map((r) => `<button class="pill ${r.id === rk.id ? 'on solid' : ''}" data-rk="${r.id}">${esc(r.nombre)}</button>`).join('')}</div>` : `<h2 class="mb-s">${esc(rk.nombre)}</h2>`}
        <div class="xs muted mb">${esc(Logic.descRanking(rk))}</div>
        ${mio >= 0 ? `<div class="card tight mb"><div class="row gap"><span class="big-num" style="font-size:30px">${mio + 1}º</span><div class="grow small">de ${filas.length}<div class="xs muted">Tu marca: <b class="mono">${met.fmt(filas[mio].v)}</b></div></div></div></div>` : '<div class="card tight mb small muted">Todavía no tenés datos en este ranking.</div>'}
        ${filas.map((x, i) => filaRank(i, x.d, me, met.fmt(x.v), '', !rk.equipoId)).join('') || '<div class="empty small">Nadie tiene datos todavía.</div>'}`;
    } else {
      cuerpo = '<div class="empty">Tu entrenador todavía no publicó rankings. Cuando lo haga, los vas a ver acá.</div>';
    }
    main.innerHTML = `<div class="eyebrow">${esc(Logic.nombresEquipos(me))}</div><h1>Tabla</h1>
      ${modos.length > 1 ? `<div class="seg mb" style="display:flex">${modos.map(([k, t]) => `<button style="flex:1" class="${st.tbModo === k ? 'on' : ''}" data-modo="${k}">${t}</button>`).join('')}</div>` : ''}
      ${cuerpo}`;
    U.on(main, 'click', '[data-modo]', (e, b) => { st.tbModo = b.dataset.modo; vTabla(host); });
    U.on(main, 'click', '[data-rk]', (e, b) => { st.tbRk = b.dataset.rk; vTabla(host); });
    const sel = $('[data-ent]', main);
    if (sel) sel.onchange = () => { st.tbEnt = sel.value; vTabla(host); };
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
    const pct = Logic.pctAsistencia(me.id, U.addDias(U.hoy(), -365));
    const total = Logic.resultadosDep(me.id).reduce((a, r) => a + (r.metros || 0), 0);
    main.innerHTML = `
      <div class="row gap-l mt"><span class="avatar lg" style="width:60px;height:60px;font-size:20px">${U.iniciales(me.nombre)}</span><div><h2>${esc(me.nombre)}</h2><div class="small muted">${esc(Logic.nombresEquipos(me) || 'Sin equipo')} · ${esc(DB.club.nombre)}</div></div></div>
      <div class="grid3 mt"><div class="kpi"><div class="lbl" style="font-size:9.5px">Asistencia</div><div class="v">${pct === null ? '—' : pct + '%'}</div></div><div class="kpi"><div class="lbl" style="font-size:9.5px">Sesiones</div><div class="v">${Logic.resultadosDep(me.id).length}</div></div><div class="kpi"><div class="lbl" style="font-size:9.5px">Metros total</div><div class="v">${U.fmtKm(total)}</div></div></div>
      <div class="card flush list mt">
        <a class="list-item click" href="#/perfil/barcos" style="color:var(--text)">${ICON.boat}<span class="grow">Barcos del club</span><span class="dim">${ICON.right}</span></a>
        <div class="list-item click" data-inc>${ICON.alert}<span class="grow">Reportar una incidencia</span><span class="dim">${ICON.right}</span></div>
        <a class="list-item click" href="#/perfil/calculadora" style="color:var(--text)">${ICON.calc}<span class="grow">Calculadora de parcial y vatios</span><span class="dim">${ICON.right}</span></a>
      </div>
      <div class="eyebrow mt-l mb-s">Mis datos personales</div>
      <form class="card" data-f><div class="form-grid">
        <div class="field"><label>Nacimiento</label><input type="date" name="nacimiento" value="${esc(me.nacimiento || '')}"></div>
        <div class="field"><label>Sexo</label><select name="sexo"><option value="">—</option><option value="F" ${me.sexo === 'F' ? 'selected' : ''}>Femenino</option><option value="M" ${me.sexo === 'M' ? 'selected' : ''}>Masculino</option></select></div>
        <div class="field"><label>Peso (kg)</label><input name="peso" inputmode="decimal" value="${esc(me.peso || '')}"></div>
        <div class="field"><label>Altura (cm)</label><input name="altura" inputmode="numeric" value="${esc(me.altura || '')}"></div>
      </div><button class="btn primary">Guardar</button><div class="xs muted mt-s">El peso se usa para calcular tus vatios por kilo.</div></form>
      <button class="btn block mt-l" data-logout>${ICON.logout} Cerrar sesión</button>`;
    $('[data-f]', main).onsubmit = (e) => {
      e.preventDefault();
      const f = U.formData(e.target);
      DB.put('deportistas', { ...me, ...f, peso: f.peso ? Number(String(f.peso).replace(',', '.')) : null, altura: f.altura ? Number(f.altura) : null });
      U.toast('Guardado', 'ok');
    };
    U.on(main, 'click', '[data-inc]', () => Coach.incidenciaModal({}, null));
    U.on(main, 'click', '[data-logout]', () => App.logout());
  }

  return { render };
})();
