/* ============================================================
   REMO · Panel del entrenador (parte 2)
   Hangar, eventos, cuerpo técnico, solicitudes, club,
   calculadora y las páginas de cada equipo y deportista.
   ============================================================ */
(() => {
  const { esc, $, $$ } = U;
  const V = Coach.VIEWS;
  const vista = Coach.vista;
  const st = Coach.st;
  Object.assign(st, {
    hangarTab: 'barcos', hangarRetirados: false, hangarAbiertos: new Set(['movil']),
    evTemporada: String(new Date().getFullYear()),
    trTab: 'titulares', trClase: '',
    grMetrica: 'parcial', grPeriodo: 'todo', grClase: '', grSexo: '', grTrip: '', grEntreno: '',
    asModo: 'dia', asDia: U.hoy(), testSel: '',
  });

  /* ============================================================
     Hangar
     ============================================================ */
  V.hangar = (host, tab) => {
    if (tab) st.hangarTab = tab;
    const main = vista(host);
    const t = st.hangarTab;
    const barcos = DB.all('barcos').filter((b) => Logic.esShell(b) && (st.hangarRetirados || !b.retirado));
    const abiertas = DB.where('incidencias', (i) => !i.resuelta).length;
    let cuerpo = '';
    if (t === 'barcos') {
      cuerpo = [['movil', 'Botes shell']].map(([mk, mn]) => {
        const bs = barcos;
        const orden = (c) => { const i = Logic.CLASES.indexOf(c); return i < 0 ? 99 : i; };
        const clases = [...new Set(bs.map((b) => b.clase))].sort((a, b) => orden(a) - orden(b));
        const open = st.hangarAbiertos.has(mk);
        const cols = ['#4c8dff', '#ff6b5e', '#5fd37a', '#b48cff', '#ffb547', '#3dd6d0'];
        return `<div class="acc ${open ? 'open' : ''}">
          <div class="h" data-acc="${mk}"><span class="t green">${mn}</span><span class="small muted">${bs.length} embarcaciones</span><span class="grow"></span><span class="muted">${open ? '−' : '+'}</span></div>
          <div class="b">${clases.map((c, i) => {
            const k = mk + ':' + c; const o = st.hangarAbiertos.has(k);
            const bc = bs.filter((b) => b.clase === c);
            return `<div class="acc sub ${o ? 'open' : ''}" style="--c:${cols[i % cols.length]}">
              <div class="h" data-acc="${esc(k)}"><span class="t" style="color:${cols[i % cols.length]}">${esc(c)}</span><span class="small muted">${bc.length} ${bc.length > 1 ? 'embarcaciones' : 'embarcación'}</span><span class="grow"></span><span class="muted">${o ? '−' : '+'}</span></div>
              <div class="b">${bc.map(filaBarco).join('')}</div></div>`;
          }).join('') || '<div class="small muted" style="padding:6px">Sin embarcaciones.</div>'}</div></div>`;
      }).join('') + `<button class="link muted small mt-s" data-retirados>${st.hangarRetirados ? 'Ocultar los retirados' : 'Ver también los retirados'}</button>`;
    } else if (t === 'remos') {
      const remos = DB.all('remos');
      cuerpo = remos.length ? `<div class="table-wrap"><table class="t"><thead><tr><th>Juego</th><th>Tipo</th><th class="r">Unidades</th><th>Estado</th><th></th></tr></thead><tbody>
        ${remos.map((r) => `<tr><td><b>${esc(r.nombre)}</b></td><td>${esc(r.tipo)}</td><td class="r num">${r.cantidad || ''}</td><td>${r.estado === 'fuera' ? '<span class="tag red">Fuera de servicio</span>' : '<span class="tag green">OK</span>'}</td>
          <td class="r"><button class="btn sm" data-remo="${r.id}">Editar</button></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">No hay remos cargados.</div>';
    } else {
      const incs = DB.all('incidencias').sort((a, b) => (a.resuelta - b.resuelta) || b.fecha.localeCompare(a.fecha));
      cuerpo = incs.length ? `<div class="col gap">${incs.map((i) => {
        const b = i.barcoId ? DB.get('barcos', i.barcoId) : null; const r = i.remoId ? DB.get('remos', i.remoId) : null;
        return `<div class="card tight ${i.resuelta ? '' : 'hl-red'}"><div class="row gap top">
          <div class="grow"><div class="row gap-s"><b>${esc(b ? b.nombre : r ? r.nombre : 'General')}</b>${i.resuelta ? '<span class="tag green">Resuelta</span>' : '<span class="tag red">Abierta</span>'}</div>
          <div class="mt-s">${esc(i.texto)}</div><div class="xs muted mt-s">${U.fechaMedia(i.fecha)} · ${esc(i.autorNombre || '')}</div></div>
          <button class="btn sm" data-resolver="${i.id}">${i.resuelta ? 'Reabrir' : `${ICON.check} Resolver`}</button>
          <button class="icon-btn sm" data-del-inc="${i.id}">${ICON.trash}</button></div></div>`;
      }).join('')}</div>` : '<div class="empty">No hay incidencias. 🛶</div>';
    }
    main.innerHTML = `
      <div class="page-head">
        <div><div class="eyebrow">Hangar</div>
          <div class="tabs-big mt-s">${[['barcos', 'Barcos'], ['remos', 'Remos'], ['incidencias', `Incidencias${abiertas ? ` <span class="badge red" style="vertical-align:middle">${abiertas}</span>` : ''}`]].map(([k, n]) => `<button class="${t === k ? 'on' : ''}" data-tab="${k}">${n}</button>`).join('')}</div>
          <div class="sub">${DB.all('barcos').filter((b) => Logic.esShell(b) && !b.retirado).length} embarcaciones</div></div>
        <div class="row gap"><button class="btn danger upper" data-reportar>${ICON.alert} Reportar incidencia</button><button class="btn primary upper" data-alta>${ICON.plus} Dar de alta</button></div>
      </div>${cuerpo}`;

    const re = () => V.hangar(host);
    U.on(main, 'click', '[data-tab]', (e, b) => { st.hangarTab = b.dataset.tab; location.hash = '#/hangar/' + b.dataset.tab; });
    U.on(main, 'click', '[data-acc]', (e, b) => { const k = b.dataset.acc; st.hangarAbiertos.has(k) ? st.hangarAbiertos.delete(k) : st.hangarAbiertos.add(k); re(); });
    U.on(main, 'click', '[data-retirados]', () => { st.hangarRetirados = !st.hangarRetirados; re(); });
    U.on(main, 'click', '[data-alta]', () => (t === 'remos' ? remoModal(null, re) : barcoModal(null, re)));
    U.on(main, 'click', '[data-reportar]', () => incidenciaModal({}, re));
    U.on(main, 'click', '[data-barco]', (e, b) => barcoModal(DB.get('barcos', b.dataset.barco), re));
    U.on(main, 'click', '[data-remo]', (e, b) => remoModal(DB.get('remos', b.dataset.remo), re));
    U.on(main, 'click', '[data-estado]', (e, b) => { const x = DB.get('barcos', b.dataset.estado); DB.put('barcos', { ...x, estado: x.estado === 'fuera' ? 'ok' : 'fuera' }); re(); });
    U.on(main, 'click', '[data-resolver]', (e, b) => { const x = DB.get('incidencias', b.dataset.resolver); DB.put('incidencias', { ...x, resuelta: !x.resuelta }); re(); });
    U.on(main, 'click', '[data-del-inc]', async (e, b) => { if (await U.confirmar('¿Borrar la incidencia?', { ok: 'Borrar', peligro: true })) { DB.del('incidencias', b.dataset.delInc); re(); } });
  };
  function filaBarco(b) {
    const inc = DB.where('incidencias', (i) => i.barcoId === b.id && !i.resuelta).length;
    return `<div class="boat-row ${b.estado === 'fuera' ? 'fuera' : ''}">
      <div class="grow"><b>${esc(b.nombre)}</b> ${b.retirado ? '<span class="tag">Retirado</span>' : ''}<div class="xs muted">${esc(b.clase)}${b.notas ? ' · ' + esc(b.notas) : ''}${inc ? ` · <span class="red">${inc} incidencia${inc > 1 ? 's' : ''}</span>` : ''}</div></div>
      <button class="tag ${b.estado === 'fuera' ? 'red' : 'green'}" style="cursor:pointer;background:none" data-estado="${b.id}" title="Cambiar estado">${b.estado === 'fuera' ? 'Fuera de servicio' : 'Operativo'}</button>
      <button class="btn sm" data-barco="${b.id}">Editar</button></div>`;
  }
  function barcoModal(b, ok) {
    const x = b || { modalidad: 'movil', clase: '1x', estado: 'ok' };
    U.modal({
      titulo: b ? 'Editar embarcación' : 'Dar de alta una embarcación', sub: 'Hangar', ancho: 520,
      html: `<form><div class="form-grid">
        <div class="field full"><label>Nombre</label><input name="nombre" required value="${esc(x.nombre || '')}"></div>
        <div class="field"><label>Clase</label><select name="clase">${Logic.CLASES.map((c) => `<option ${x.clase === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
        <div class="field"><label>Estado</label><select name="estado"><option value="ok">Operativo</option><option value="fuera" ${x.estado === 'fuera' ? 'selected' : ''}>Fuera de servicio</option></select></div>
        <div class="field"><label>&nbsp;</label><label class="check"><input type="checkbox" name="retirado" ${x.retirado ? 'checked' : ''}> Retirado</label></div>
        <div class="field full"><label>Notas</label><input name="notas" value="${esc(x.notas || '')}" placeholder="Marca, año, peso de la tripulación…"></div>
      </div><div class="row gap end">${b ? `<button type="button" class="btn danger" data-del>${ICON.trash}</button><span class="grow"></span>` : ''}<button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary">Guardar</button></div></form>`,
      onMount: (el, close) => {
        const d = $('[data-del]', el);
        if (d) d.onclick = async () => { if (await U.confirmar(`¿Borrar "${b.nombre}"? Si sólo dejó de usarse, mejor marcalo como retirado.`, { ok: 'Borrar', peligro: true })) { DB.del('barcos', b.id); close(); ok(); } };
        $('form', el).onsubmit = (ev) => { ev.preventDefault(); DB.put('barcos', { ...x, ...U.formData(ev.target), modalidad: 'movil' }); close(); U.toast('Embarcación guardada', 'ok'); ok(); };
      },
    });
  }
  function remoModal(r, ok) {
    const x = r || { tipo: 'scull', estado: 'ok', cantidad: 2 };
    U.modal({
      titulo: r ? 'Editar remos' : 'Dar de alta remos', sub: 'Hangar', ancho: 480,
      html: `<form><div class="form-grid">
        <div class="field full"><label>Nombre del juego</label><input name="nombre" required value="${esc(x.nombre || '')}"></div>
        <div class="field"><label>Tipo</label><select name="tipo"><option value="scull">Scull (cuple)</option><option value="punta" ${x.tipo === 'punta' ? 'selected' : ''}>Punta</option></select></div>
        <div class="field"><label>Unidades</label><input name="cantidad" type="number" min="1" value="${x.cantidad || ''}"></div>
        <div class="field"><label>Estado</label><select name="estado"><option value="ok">OK</option><option value="fuera" ${x.estado === 'fuera' ? 'selected' : ''}>Fuera de servicio</option></select></div>
      </div><div class="row gap end">${r ? `<button type="button" class="btn danger" data-del>${ICON.trash}</button><span class="grow"></span>` : ''}<button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary">Guardar</button></div></form>`,
      onMount: (el, close) => {
        const d = $('[data-del]', el);
        if (d) d.onclick = async () => { if (await U.confirmar('¿Borrar este juego de remos?', { ok: 'Borrar', peligro: true })) { DB.del('remos', r.id); close(); ok(); } };
        $('form', el).onsubmit = (ev) => { ev.preventDefault(); const f = U.formData(ev.target); DB.put('remos', { ...x, ...f, cantidad: Number(f.cantidad) || null }); close(); ok(); };
      },
    });
  }
  // Lo usa también el deportista
  function incidenciaModal({ barcoId }, ok) {
    const bs = DB.all('barcos').filter((b) => Logic.esShell(b) && !b.retirado).sort((a, b) => a.nombre.localeCompare(b.nombre));
    const rs = DB.all('remos');
    U.modal({
      titulo: 'Reportar incidencia', sub: 'Hangar', ancho: 480,
      html: `<form>
        <div class="field"><label>¿Qué tiene el problema?</label><select name="obj">
          <option value="">General / otro</option>
          <optgroup label="Barcos">${bs.map((b) => `<option value="b:${b.id}" ${barcoId === b.id ? 'selected' : ''}>${esc(b.nombre)} · ${esc(b.clase)}</option>`).join('')}</optgroup>
          ${rs.length ? `<optgroup label="Remos">${rs.map((r) => `<option value="r:${r.id}">${esc(r.nombre)}</option>`).join('')}</optgroup>` : ''}
        </select></div>
        <div class="field"><label>Qué pasó</label><textarea name="texto" required placeholder="Ej: el carro del asiento 3 se traba"></textarea></div>
        <label class="check mb"><input type="checkbox" name="fuera"> Dejarlo fuera de servicio hasta que se arregle</label>
        <div class="row gap end"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn solid-danger">Reportar</button></div></form>`,
      onMount: (el, close) => {
        $('form', el).onsubmit = (ev) => {
          ev.preventDefault();
          const f = U.formData(ev.target);
          const [k, id] = (f.obj || ':').split(':');
          DB.put('incidencias', { barcoId: k === 'b' ? id : null, remoId: k === 'r' ? id : null, texto: f.texto, fecha: U.hoy(), autorId: DB.session.userId, autorNombre: DB.session.nombre, resuelta: false });
          if (f.fuera && k === 'b' && DB.session.rol === 'entrenador') DB.put('barcos', { ...DB.get('barcos', id), estado: 'fuera' });
          if (f.fuera && k === 'r' && DB.session.rol === 'entrenador') DB.put('remos', { ...DB.get('remos', id), estado: 'fuera' });
          close(); U.toast('Incidencia reportada. ¡Gracias!', 'ok'); if (ok) ok();
        };
      },
    });
  }
  Coach.incidenciaModal = incidenciaModal;

  /* ============================================================
     Eventos y convocatorias
     ============================================================ */
  V.eventos = (host) => {
    const main = vista(host);
    const hoy = U.hoy();
    const todos = Logic.eventosOrden();
    const anios = [...new Set(todos.map((e) => e.fecha.slice(0, 4)).concat([String(new Date().getFullYear())]))].sort();
    const delAnio = todos.filter((e) => e.fecha.startsWith(st.evTemporada));
    const futuros = delAnio.filter((e) => (e.fechaFin || e.fecha) >= hoy);
    const pasados = delAnio.filter((e) => (e.fechaFin || e.fecha) < hoy).reverse();
    const equiposTxt = (e) => (e.equipos && e.equipos.length ? e.equipos.map((id) => Logic.equipo(id)?.nombre).filter(Boolean).join(', ') : 'Todo el club');
    main.innerHTML = `
      <div class="page-head">
        <div><div class="eyebrow">${esc(DB.club.nombre)} · Eventos</div><h1>Eventos y convocatorias</h1><div class="sub">${delAnio.length} eventos en ${st.evTemporada} · ${futuros.length} por delante</div></div>
        <button class="btn primary upper" data-nuevo>${ICON.plus} Nuevo evento</button>
      </div>
      <div class="row gap mb"><span class="lbl">Temporada</span><div class="pills">${anios.map((a) => `<button class="pill ${a === st.evTemporada ? 'on' : ''}" data-anio="${a}">${a}</button>`).join('')}</div></div>
      <div class="lbl mt mb-s">Por delante · ${futuros.length}</div>
      <div class="col gap">${futuros.map((e) => {
        const comp = e.tipo === 'competicion';
        const n = (e.convocados || []).length;
        return `<div class="card" style="border-left:3px solid ${comp ? 'var(--red)' : 'var(--purple)'}">
          <div class="row between"><span class="eyebrow ${comp ? 'red' : ''}" style="${comp ? '' : 'color:var(--purple)'}">${comp ? 'Competición' : 'Evento del club'}</span><span class="tag green round">${U.cuando(e.fecha)}</span></div>
          <h2 class="mt-s">${esc(e.nombre)}</h2>
          <div class="small muted mt-s">${U.fechaMedia(e.fecha)}${e.fechaFin && e.fechaFin !== e.fecha ? ' – ' + U.fechaMedia(e.fechaFin) : ''}${e.hora ? ' · ' + esc(e.hora) : ''} · ${esc(e.lugar || 'Sin lugar')} · ${esc(equiposTxt(e))}</div>
          ${e.notas ? `<div class="small mt-s">${esc(e.notas)}</div>` : ''}
          <div class="row gap-s mt">${comp ? (n ? `<span class="tag green">${ICON.check} Convocatoria · ${n}</span>` : '<span class="tag red">✕ Convocatoria · falta</span>') : ''}</div>
          <div class="row gap mt"><button class="btn primary upper" data-edit="${e.id}">Ver y editar</button>${comp ? `<button class="btn" data-conv="${e.id}">${ICON.users} Convocatoria</button>` : ''}<span class="grow"></span>
            ${comp ? `<button class="icon-btn" data-print-conv="${e.id}" title="Descargar convocatoria (PDF)">${ICON.download}</button><button class="icon-btn" data-just="${e.id}" title="Justificantes para el colegio o el trabajo (PDF)">${ICON.file}</button>` : ''}
            <button class="icon-btn" data-del="${e.id}" title="Borrar">${ICON.trash}</button></div>
        </div>`;
      }).join('') || '<div class="empty">No hay eventos por delante.</div>'}</div>
      <div class="lbl mt-l mb-s">Ya pasados · ${pasados.length}</div>
      ${pasados.length ? `<div class="table-wrap"><table class="t"><thead><tr><th>Fecha</th><th>Evento</th><th>Lugar</th><th>Convocatoria</th><th></th></tr></thead><tbody>
        ${pasados.map((e) => `<tr><td class="mono small">${U.fechaMedia(e.fecha)}</td><td><b>${esc(e.nombre)}</b><div class="xs" style="color:${e.tipo === 'competicion' ? 'var(--red)' : 'var(--purple)'}">● ${e.tipo === 'competicion' ? 'Competición' : 'Evento del club'}</div></td><td>${esc(e.lugar || '')}</td><td class="mono">${(e.convocados || []).length || '—'}</td>
          <td class="r"><div class="row gap-s end">${e.tipo === 'competicion' ? `<button class="icon-btn sm" data-print-conv="${e.id}">${ICON.download}</button><button class="icon-btn sm" data-just="${e.id}">${ICON.file}</button>` : ''}<button class="icon-btn sm" data-edit="${e.id}">${ICON.edit}</button></div></td></tr>`).join('')}
      </tbody></table></div>` : '<div class="empty small">Nada todavía.</div>'}`;
    const re = () => V.eventos(host);
    U.on(main, 'click', '[data-anio]', (e, b) => { st.evTemporada = b.dataset.anio; re(); });
    U.on(main, 'click', '[data-nuevo]', () => eventoModal(null, re));
    U.on(main, 'click', '[data-edit]', (e, b) => eventoModal(DB.get('eventos', b.dataset.edit), re));
    U.on(main, 'click', '[data-conv]', (e, b) => convocatoriaModal(DB.get('eventos', b.dataset.conv), re));
    U.on(main, 'click', '[data-print-conv]', (e, b) => imprimirConvocatoria(DB.get('eventos', b.dataset.printConv)));
    U.on(main, 'click', '[data-just]', (e, b) => imprimirJustificantes(DB.get('eventos', b.dataset.just)));
    U.on(main, 'click', '[data-del]', async (e, b) => { if (await U.confirmar('¿Borrar este evento?', { ok: 'Borrar', peligro: true })) { DB.del('eventos', b.dataset.del); re(); } });
  };
  function eventoModal(ev, ok) {
    const x = ev || { tipo: 'competicion', fecha: U.addDias(U.hoy(), 14), equipos: [] };
    const eqs = Logic.equipos();
    U.modal({
      titulo: ev ? 'Editar evento' : 'Nuevo evento', sub: 'Eventos', ancho: 580,
      html: `<form><div class="form-grid">
        <div class="field"><label>Tipo</label><select name="tipo"><option value="competicion">Competición / regata</option><option value="club" ${x.tipo === 'club' ? 'selected' : ''}>Evento del club</option></select></div>
        <div class="field"><label>Hora</label><input type="time" name="hora" value="${esc(x.hora || '')}"></div>
        <div class="field full"><label>Nombre</label><input name="nombre" required value="${esc(x.nombre || '')}" placeholder="Campeonato Nacional Sub-16"></div>
        <div class="field"><label>Desde</label><input type="date" name="fecha" required value="${esc(x.fecha)}"></div>
        <div class="field"><label>Hasta (opcional)</label><input type="date" name="fechaFin" value="${esc(x.fechaFin || '')}"></div>
        <div class="field full"><label>Lugar</label><input name="lugar" value="${esc(x.lugar || '')}"></div>
        <div class="field full"><label>Equipos (ninguno = todo el club)</label><div class="row gap-l wrap">${eqs.map((q) => `<label class="check"><input type="checkbox" name="equipos" data-multi value="${q.id}" ${(x.equipos || []).includes(q.id) ? 'checked' : ''}>${esc(q.nombre)}</label>`).join('')}</div></div>
        <div class="field full"><label>Notas para las familias</label><textarea name="notas" placeholder="Horario del viaje, qué llevar…">${esc(x.notas || '')}</textarea></div>
      </div><div class="row gap end"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary">Guardar</button></div></form>`,
      onMount: (el, close) => {
        $('form', el).onsubmit = (e) => {
          e.preventDefault();
          const f = U.formData(e.target);
          if (f.fechaFin && f.fechaFin < f.fecha) { U.toast('La fecha "hasta" es anterior a "desde".', 'error'); return; }
          DB.put('eventos', { ...x, ...f, equipos: f.equipos || [], convocados: x.convocados || [] });
          close(); U.toast('Evento guardado', 'ok'); ok();
        };
      },
    });
  }
  function convocatoriaModal(ev, ok) {
    const eqs = Logic.equipos().filter((q) => !ev.equipos || !ev.equipos.length || ev.equipos.includes(q.id));
    const sel = new Set(ev.convocados || []);
    U.modal({
      titulo: 'Convocatoria', sub: ev.nombre, ancho: 560,
      html: `<form>${eqs.map((q) => `<div class="row between mt mb-s"><span class="row gap-s"><span class="dot round" style="background:${q.color}"></span><b>${esc(q.nombre)}</b></span><button type="button" class="link small" data-todos="${q.id}">Marcar todos</button></div>
        <div class="card tight">${Logic.deportistasDe(q.id).map((d) => `<label class="check" style="padding:5px 0"><input type="checkbox" name="c" data-multi value="${d.id}" data-eq="${q.id}" ${sel.has(d.id) ? 'checked' : ''}> ${esc(d.nombre)}</label>`).join('') || '<span class="small muted">Sin deportistas</span>'}</div>`).join('')}
        <div class="row gap end mt"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary">Guardar convocatoria</button></div></form>`,
      onMount: (el, close) => {
        U.on(el, 'click', '[data-todos]', (e, b) => $$(`[data-eq="${b.dataset.todos}"]`, el).forEach((c) => { c.checked = true; }));
        $('form', el).onsubmit = (e) => { e.preventDefault(); const f = U.formData(e.target); DB.put('eventos', { ...ev, convocados: f.c || [] }); close(); U.toast(`${(f.c || []).length} convocados`, 'ok'); ok(); };
      },
    });
  }
  function fechasEv(e) { return U.fechaMedia(e.fecha) + (e.fechaFin && e.fechaFin !== e.fecha ? ' al ' + U.fechaMedia(e.fechaFin) : ''); }
  function imprimirConvocatoria(e) {
    const deps = (e.convocados || []).map((id) => DB.get('deportistas', id)).filter(Boolean).sort((a, b) => a.nombre.localeCompare(b.nombre));
    U.imprimir(`Convocatoria · ${e.nombre}`, `
      <div class="head"><b>${esc(DB.club.nombre)}</b><span>Convocatoria</span></div>
      <h1>${esc(e.nombre)}</h1><div class="muted">${fechasEv(e)}${e.hora ? ' · ' + esc(e.hora) : ''} · ${esc(e.lugar || '')}</div>
      ${e.notas ? `<h2>Indicaciones</h2><p>${esc(e.notas)}</p>` : ''}
      <h2>Deportistas convocados (${deps.length})</h2>
      <table><thead><tr><th>#</th><th>Nombre</th><th>Equipo</th></tr></thead><tbody>${deps.map((d, i) => `<tr><td>${i + 1}</td><td>${esc(d.nombre)}</td><td>${esc(Logic.nombresEquipos(d))}</td></tr>`).join('') || '<tr><td colspan="3">Sin convocados todavía.</td></tr>'}</tbody></table>
      <div class="firma">${esc(DB.session.nombre)}<br>Entrenador/a · ${esc(DB.club.nombre)}</div>`);
  }
  function imprimirJustificantes(e) {
    const deps = (e.convocados || []).map((id) => DB.get('deportistas', id)).filter(Boolean);
    if (!deps.length) { U.toast('Primero armá la convocatoria: los justificantes salen para cada convocado.', 'error'); return; }
    U.imprimir(`Justificantes · ${e.nombre}`, deps.map((d) => `
      <div class="page"><div class="head"><b>${esc(DB.club.nombre)}</b><span>${U.fechaMedia(U.hoy())}</span></div>
      <h1>Justificante de asistencia a competición</h1>
      <p style="margin-top:28px">A quien corresponda:</p>
      <p>Por la presente se hace constar que <b>${esc(d.nombre)}</b>, deportista federado/a del ${esc(DB.club.nombre)} en el equipo <b>${esc(Logic.nombresEquipos(d))}</b>, ha sido convocado/a para participar en <b>${esc(e.nombre)}</b>, que se celebra el ${fechasEv(e)}${e.lugar ? ' en ' + esc(e.lugar) : ''}.</p>
      <p>Se extiende el presente justificante a petición del interesado/a para que conste ante el centro educativo o laboral que corresponda.</p>
      <div class="firma">${esc(DB.session.nombre)}<br>Entrenador/a · ${esc(DB.club.nombre)}</div></div>`).join(''));
  }

  /* ============================================================
     Cuerpo técnico, solicitudes y club
     ============================================================ */
  V.tecnico = (host) => {
    const main = vista(host);
    const ents = DB.all('entrenadores').sort((a, b) => a.nombre.localeCompare(b.nombre));
    main.innerHTML = `<div class="page-head"><div><div class="eyebrow">${esc(DB.club.nombre)}</div><h1>Cuerpo técnico</h1><div class="sub">${ents.length} entrenador${ents.length !== 1 ? 'es' : ''}</div></div></div>
      <div class="card flush list">${ents.map((x) => `<div class="list-item"><span class="avatar">${U.iniciales(x.nombre)}</span><div class="grow"><b>${esc(x.nombre)}</b>${x.id === DB.session.userId ? ' <span class="tag green">Vos</span>' : ''}<div class="xs muted">${esc(x.email || '')}</div></div>
        ${x.id !== DB.session.userId ? `<button class="btn sm danger" data-quitar="${x.id}">Quitar</button>` : ''}</div>`).join('')}</div>
      <div class="card mt"><div class="eyebrow">Sumar un entrenador</div><p class="small muted">Pasale el código del club <b class="mono green">${esc(DB.club.codigo || '—')}</b>. Al registrarse elige "Soy entrenador/a" y te aparece en <a href="#/solicitudes">Solicitudes</a> para aprobarlo.</p></div>`;
    U.on(main, 'click', '[data-quitar]', async (e, b) => {
      if (!(await U.confirmar('¿Quitar a este entrenador del club?', { ok: 'Quitar', peligro: true }))) return;
      try { await DB.quitarMiembro(b.dataset.quitar); V.tecnico(host); } catch (err) { U.toast(err.message, 'error'); }
    });
  };

  V.solicitudes = (host) => {
    const main = vista(host);
    const sols = DB.all('solicitudes');
    const eqs = Logic.equipos();
    main.innerHTML = `<div class="page-head"><div><div class="eyebrow">${esc(DB.club.nombre)}</div><h1>Solicitudes</h1><div class="sub">Personas que se registraron con el código del club y esperan tu OK.</div></div></div>
      ${sols.length ? `<div class="col gap">${sols.map((s) => `<div class="card"><div class="row gap wrap">
        <span class="avatar lg">${U.iniciales(s.nombre)}</span>
        <div class="grow"><b>${esc(s.nombre)}</b><div class="xs muted">${esc(s.email || '')} · ${s.fecha ? U.fechaMedia(s.fecha) : ''}</div><div class="mt-s"><span class="tag ${s.rolPedido === 'entrenador' ? 'amber' : 'green'}">Pide entrar como ${s.rolPedido === 'entrenador' ? 'entrenador/a' : 'deportista'}</span></div></div>
        <select class="input" data-eq="${s.id}" style="width:auto">${eqs.map((q) => `<option value="${q.id}">${esc(q.nombre)}</option>`).join('')}</select>
        <button class="btn primary" data-ok="${s.id}" data-rol="deportista">Aprobar como deportista</button>
        <button class="btn" data-ok="${s.id}" data-rol="entrenador">Como entrenador/a</button>
        <button class="btn danger" data-no="${s.id}">Rechazar</button>
      </div></div>`).join('')}</div>` : `<div class="empty">No hay solicitudes pendientes.<div class="small mt-s">Código del club para registrarse: <b class="mono green">${esc(DB.club.codigo || '—')}</b></div></div>`}`;
    U.on(main, 'click', '[data-ok]', async (e, b) => {
      try { await DB.aprobarSolicitud(b.dataset.ok, b.dataset.rol, $(`[data-eq="${b.dataset.ok}"]`, main).value); U.toast('Aprobado', 'ok'); Coach.rerender(); } catch (err) { U.toast(err.message, 'error'); }
    });
    U.on(main, 'click', '[data-no]', async (e, b) => {
      if (!(await U.confirmar('¿Rechazar la solicitud?', { ok: 'Rechazar', peligro: true }))) return;
      try { await DB.rechazarSolicitud(b.dataset.no); Coach.rerender(); } catch (err) { U.toast(err.message, 'error'); }
    });
  };

  V.club = (host) => {
    const main = vista(host);
    const eqs = Logic.equipos();
    const key = DB.club.gemini_key || '';
    main.innerHTML = `<div class="page-head"><div><div class="eyebrow">Ajustes</div><h1>Club</h1></div></div>
      <div class="grid2">
        <div class="card"><div class="eyebrow mb">Datos del club</div>
          <form data-f="club"><div class="field"><label>Nombre</label><input name="nombre" value="${esc(DB.club.nombre || '')}"></div>
          <div class="field"><label>Código para unirse</label><div class="row gap"><input class="input mono" readonly value="${esc(DB.club.codigo || '')}" style="font-size:18px;letter-spacing:.2em;color:var(--green)"><button type="button" class="btn" data-copiar>Copiar</button></div><div class="hint">Deportistas y entrenadores lo usan al registrarse. Después los aprobás en Solicitudes.</div></div>
          <button class="btn primary">Guardar</button></form></div>
        <div class="card"><div class="row gap-s mb"><span class="green">${ICON.sparkle}</span><span class="eyebrow">Inteligencia artificial · Gemini</span></div>
          <form data-f="ia"><p class="small muted" style="margin-top:0">Con esta clave los deportistas cargan entrenamientos <b>sacándole una foto</b> a la pantalla del ergómetro o del cuenta remadas. Es gratis: creala en <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a> y pegala acá. Queda guardada en el club, solo la ven sus miembros.</p>
          <div class="field"><label>Clave de API de Gemini</label><input name="gemini_key" type="password" autocomplete="off" value="${esc(key)}" placeholder="AIza…"></div>
          <div class="row gap"><button class="btn primary">Guardar clave</button>${key ? '<span class="tag green">Configurada</span>' : '<span class="tag amber">Sin configurar</span>'}</div></form></div>
      </div>
      <div class="sect-title"><div><span class="eyebrow">Equipos</span> <span class="muted small">${eqs.length}</span></div><button class="btn sm" data-eq-nuevo>${ICON.plus} Nuevo equipo</button></div>
      <div class="card flush list">${eqs.map((q) => `<div class="list-item"><span class="dot round" style="background:${q.color};width:12px;height:12px"></span><div class="grow"><b>${esc(q.nombre)}</b><div class="xs muted">${Logic.deportistasDe(q.id).length} deportistas</div></div><button class="btn sm" data-eq="${q.id}">Editar</button></div>`).join('') || '<div class="list-item muted">Todavía no hay equipos.</div>'}</div>`;
    const guardar = async (patch, msg) => { try { await DB.guardarClub(patch); U.toast(msg, 'ok'); Coach.rerender(); } catch (err) { U.toast(err.message, 'error'); } };
    $('[data-f=club]', main).onsubmit = (e) => { e.preventDefault(); guardar({ nombre: U.formData(e.target).nombre.trim() }, 'Club actualizado'); };
    $('[data-f=ia]', main).onsubmit = (e) => { e.preventDefault(); guardar({ gemini_key: U.formData(e.target).gemini_key.trim() }, 'Clave guardada'); };
    U.on(main, 'click', '[data-copiar]', () => { navigator.clipboard?.writeText(DB.club.codigo || ''); U.toast('Código copiado'); });
    U.on(main, 'click', '[data-eq-nuevo]', () => equipoModal(null));
    U.on(main, 'click', '[data-eq]', (e, b) => equipoModal(DB.get('equipos', b.dataset.eq)));
  };
  function equipoModal(q) {
    const x = q || { color: Charts.PALETA[DB.all('equipos').length % Charts.PALETA.length] };
    U.modal({
      titulo: q ? 'Editar equipo' : 'Nuevo equipo', ancho: 420,
      html: `<form><div class="field"><label>Nombre</label><input name="nombre" required value="${esc(x.nombre || '')}" placeholder="Sub-16"></div>
        <div class="field"><label>Color</label><input type="color" name="color" value="${esc(x.color)}" style="height:42px;padding:4px"></div>
        <div class="row gap end">${q ? `<button type="button" class="btn danger" data-del>${ICON.trash}</button><span class="grow"></span>` : ''}<button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary">Guardar</button></div></form>`,
      onMount: (el, close) => {
        const d = $('[data-del]', el);
        if (d) d.onclick = async () => {
          if (Logic.deportistasDe(q.id).length) { U.toast('Primero mové a sus deportistas a otro equipo.', 'error'); return; }
          if (await U.confirmar(`¿Borrar el equipo ${q.nombre}?`, { ok: 'Borrar', peligro: true })) { DB.del('equipos', q.id); close(); Coach.rerender(); }
        };
        $('form', el).onsubmit = (e) => { e.preventDefault(); const f = U.formData(e.target); DB.put('equipos', { orden: DB.all('equipos').length + 1, ...x, ...f }); close(); Coach.rerender(); };
      },
    });
  }

  /* ============================================================
     Calculadora /500 ↔ vatios (también la usa el deportista)
     ============================================================ */
  function calculadoraHTML() {
    return `<div class="grid2">
      <div class="card"><div class="eyebrow mb">Parcial → vatios</div>
        <div class="field"><label>Parcial /500 m</label><input class="input mono" data-c="parcial" placeholder="1:50.0" inputmode="decimal"></div>
        <div class="grid3"><div class="kpi g"><div class="lbl">Vatios</div><div class="v" data-o="w1">—</div></div><div class="kpi"><div class="lbl">2000 m</div><div class="v" data-o="t2k">—</div></div><div class="kpi"><div class="lbl">Ritmo /km</div><div class="v" data-o="km">—</div></div></div></div>
      <div class="card"><div class="eyebrow mb">Vatios → parcial</div>
        <div class="field"><label>Vatios</label><input class="input mono" data-c="vatios" placeholder="250" inputmode="numeric"></div>
        <div class="grid3"><div class="kpi c"><div class="lbl">Parcial</div><div class="v" data-o="p2">—</div></div><div class="kpi"><div class="lbl">2000 m</div><div class="v" data-o="t2k2">—</div></div><div class="kpi"><div class="lbl">W/kg</div><div class="v" data-o="wkg">—</div></div></div>
        <div class="field mt"><label>Peso (kg, opcional)</label><input class="input mono" data-c="peso" placeholder="70" inputmode="decimal"></div></div>
      <div class="card"><div class="eyebrow mb">Distancia + tiempo → parcial</div>
        <div class="form-grid"><div class="field"><label>Metros</label><input class="input mono" data-c="dm" placeholder="2000" inputmode="numeric"></div><div class="field"><label>Tiempo</label><input class="input mono" data-c="dt" placeholder="7:30.0" inputmode="decimal"></div></div>
        <div class="grid3"><div class="kpi p"><div class="lbl">Parcial</div><div class="v" data-o="p3">—</div></div><div class="kpi"><div class="lbl">Vatios</div><div class="v" data-o="w3">—</div></div><div class="kpi"><div class="lbl">Km/h</div><div class="v" data-o="kmh">—</div></div></div></div>
      <div class="card"><div class="eyebrow mb">Objetivo de tiempo</div>
        <div class="form-grid"><div class="field"><label>Parcial objetivo</label><input class="input mono" data-c="op" placeholder="1:45.0" inputmode="decimal"></div><div class="field"><label>Metros</label><input class="input mono" data-c="om" placeholder="6000" inputmode="numeric"></div></div>
        <div class="kpi g"><div class="lbl">Tiempo final</div><div class="v" data-o="ot">—</div></div></div>
    </div>`;
  }
  function bindCalculadora(el) {
    const g = (k) => $(`[data-c="${k}"]`, el).value;
    const o = (k, v) => { $(`[data-o="${k}"]`, el).textContent = v; };
    el.addEventListener('input', () => {
      const p = U.parseTiempo(g('parcial'));
      o('w1', p ? U.vatiosDeParcial(p) : '—'); o('t2k', p ? U.fmtTiempo(p * 4) : '—'); o('km', p ? U.fmtTiempo(p * 2) : '—');
      const w = Number(g('vatios')); const pe = Number(String(g('peso')).replace(',', '.'));
      const p2 = w ? U.parcialDeVatios(w) : null;
      o('p2', p2 ? U.fmtTiempo(p2) : '—'); o('t2k2', p2 ? U.fmtTiempo(p2 * 4) : '—'); o('wkg', w && pe ? (w / pe).toFixed(2) : '—');
      const dm = Number(g('dm')), dt = U.parseTiempo(g('dt'));
      const p3 = dm && dt ? U.parcialDe(dm, dt) : null;
      o('p3', p3 ? U.fmtTiempo(p3) : '—'); o('w3', p3 ? U.vatiosDeParcial(p3) : '—'); o('kmh', dm && dt ? ((dm / dt) * 3.6).toFixed(1) : '—');
      const op = U.parseTiempo(g('op')), om = Number(g('om'));
      o('ot', op && om ? U.fmtTiempo((op * om) / 500) : '—');
    });
  }
  Coach.calculadoraHTML = calculadoraHTML;
  Coach.bindCalculadora = bindCalculadora;
  V.calculadora = (host) => {
    const main = vista(host);
    main.innerHTML = `<div class="page-head"><div><div class="eyebrow">Herramientas</div><h1>Calculadora de parcial y vatios</h1><div class="sub">Fórmula de Concept2: vatios = 2,80 / (segundos por metro)³</div></div></div>${calculadoraHTML()}`;
    bindCalculadora(main);
  };

  /* ============================================================
     Equipo · Deportistas
     ============================================================ */
  function cabeceraEquipo(eq, titulo, sub, acciones = '') {
    return `<div class="page-head"><div><div class="eyebrow" style="color:${eq.color}">${esc(eq.nombre)}</div><h1>${titulo}</h1>${sub ? `<div class="sub">${sub}</div>` : ''}</div><div class="row gap wrap">${acciones}</div></div>`;
  }
  function pctAsistencia(depId, dias = 30) {
    return Logic.pctAsistencia(depId, U.addDias(U.hoy(), -dias));
  }
  function edad(n) { if (!n) return null; const d = U.parse(n), h = new Date(); let e = h.getFullYear() - d.getFullYear(); if (h < new Date(h.getFullYear(), d.getMonth(), d.getDate())) e--; return e; }

  V.equipo_deportistas = (host, eq) => {
    const main = vista(host);
    const deps = Logic.deportistasDe(eq.id);
    main.innerHTML = cabeceraEquipo(eq, 'Deportistas', `${deps.length} deportistas`, `<button class="btn" data-csv>${ICON.download} Excel</button><button class="btn" data-integrantes>${ICON.users} Cambiar integrantes</button><button class="btn primary upper" data-nuevo>${ICON.plus} Añadir</button>`) +
      (deps.length ? `<div class="table-wrap"><table class="t"><thead><tr><th>Nombre</th><th>Edad</th><th class="r">Peso</th><th class="r">Asistencia 30 d</th><th class="r">Mejor 2000 m</th><th class="r">Mejor /500</th><th class="r">Metros mes</th><th class="r">Últ. sesión</th></tr></thead><tbody>
      ${deps.map((d) => {
        const m = Logic.mejores(d.id); const pa = pctAsistencia(d.id); const ult = Logic.resultadosDep(d.id).slice(-1)[0];
        return `<tr class="click" data-dep="${d.id}"><td><div class="row gap"><span class="avatar">${U.iniciales(d.nombre)}</span><b>${esc(d.nombre)}</b></div></td><td>${edad(d.nacimiento) ?? '—'}</td><td class="r num">${d.peso ? d.peso + ' kg' : '—'}</td>
          <td class="r"><span class="num ${pa === null ? 'dim' : pa < 70 ? 'red' : pa < 85 ? 'amber' : 'green'}">${pa === null ? '—' : pa + '%'}</span></td>
          <td class="r num">${m.mejor2000 ? U.fmtTiempo(m.mejor2000) : '—'}</td><td class="r num">${m.mejorParcial ? U.fmtTiempo(m.mejorParcial) : '—'}</td><td class="r num">${U.fmtKm(Logic.metrosMes(d.id))}</td><td class="r small muted">${ult ? U.cuando(ult.fecha) : '—'}</td></tr>`;
      }).join('')}</tbody></table></div>` : '<div class="empty">Este equipo todavía no tiene deportistas. Aprobalos desde Solicitudes o añadilos a mano.</div>');
    U.on(main, 'click', '[data-dep]', (e, r) => { location.hash = '#/deportista/' + r.dataset.dep; });
    U.on(main, 'click', '[data-nuevo]', () => deportistaModal(null, eq.id, () => V.equipo_deportistas(host, eq)));
    U.on(main, 'click', '[data-integrantes]', () => integrantesModal(eq.id, () => V.equipo_deportistas(host, eq)));
    U.on(main, 'click', '[data-csv]', () => {
      U.descargarCSV(`deportistas-${eq.nombre}`, [['Nombre', 'Sexo', 'Nacimiento', 'Peso', 'Altura', 'Asistencia 30d %', 'Mejor 2000', 'Mejor /500', 'Metros mes'],
        ...deps.map((d) => { const m = Logic.mejores(d.id); return [d.nombre, d.sexo, d.nacimiento, d.peso, d.altura, pctAsistencia(d.id), m.mejor2000 ? U.fmtTiempo(m.mejor2000) : '', m.mejorParcial ? U.fmtTiempo(m.mejorParcial) : '', Logic.metrosMes(d.id)]; })]);
    });
  };
  // Quién está en cada equipo: todos los deportistas del club con su equipo, editable
  function integrantesModal(eqId, ok = () => {}) {
    let filtro = eqId ?? 'todos';
    let busca = '';
    let cambios = 0;
    U.modal({
      titulo: 'Integrantes de los equipos', sub: 'Tocá los equipos de cada deportista: puede estar en más de uno', ancho: 600,
      html: `<input class="input mb-s" type="search" placeholder="Buscar deportista…" data-busca>
        <div class="pills sueltas mb" data-filtros></div>
        <div data-lista></div>`,
      onMount: (el) => {
        const pintar = () => {
          const todos = DB.all('deportistas').sort((a, b) => a.nombre.localeCompare(b.nombre));
          const eqs = Logic.equipos();
          const cuenta = (id) => todos.filter((d) => (id ? Logic.enEquipo(d, id) : !Logic.equiposDe(d).length)).length;
          const filtros = [['todos', `Todos (${todos.length})`], ...eqs.map((q) => [q.id, `${q.nombre} (${cuenta(q.id)})`]), ['', `Sin equipo (${cuenta('')})`]];
          $('[data-filtros]', el).innerHTML = filtros.map(([k, t]) => `<button class="pill ${filtro === k ? 'on solid' : ''}" data-f="${k}">${esc(t)}</button>`).join('');
          const q = busca.trim().toLowerCase();
          const ds = todos.filter((d) => (filtro === 'todos' || (filtro ? Logic.enEquipo(d, filtro) : !Logic.equiposDe(d).length)) && (!q || d.nombre.toLowerCase().includes(q)));
          $('[data-lista]', el).innerHTML = ds.map((d) => `<div style="padding:8px 0;border-bottom:1px solid var(--line)">
              <b class="small ellipsis" style="display:block">${esc(d.nombre)}</b>
              <div class="row gap-s wrap mt-s">${eqs.map((q) => { const on = Logic.enEquipo(d, q.id); return `<button type="button" class="pill eq-chip ${on ? 'on' : ''}" style="${on ? `border-color:${q.color};color:${q.color}` : ''}" data-dep="${d.id}" data-eq="${q.id}"><span class="dot round" style="background:${on ? q.color : 'var(--dim)'}"></span> ${esc(q.nombre)}</button>`; }).join('')}</div></div>`).join('') || '<div class="small muted">No hay deportistas acá.</div>';
        };
        pintar();
        $('[data-busca]', el).addEventListener('input', (e) => { busca = e.target.value; pintar(); });
        U.on(el, 'click', '[data-f]', (e, b) => { filtro = b.dataset.f; pintar(); });
        U.on(el, 'click', '[data-dep][data-eq]', (e, b) => {
          const d = DB.get('deportistas', b.dataset.dep);
          const actual = Logic.equiposDe(d);
          const sale = actual.includes(b.dataset.eq);
          DB.put('deportistas', Logic.conEquipos(d, sale ? actual.filter((x) => x !== b.dataset.eq) : [...actual, b.dataset.eq]));
          cambios++;
          U.toast(`${d.nombre.split(' ')[0]} ${sale ? 'sale de' : 'entra a'} ${Logic.equipo(b.dataset.eq).nombre}`, 'ok');
          pintar();
        });
      },
      onClose: () => { if (cambios) ok(); },
    });
  }
  Coach.integrantesModal = integrantesModal;

  function deportistaModal(d, equipoId, ok) {
    const x = d || { equipoId, equipos: equipoId ? [equipoId] : [], sexo: '' };
    U.modal({
      titulo: d ? 'Editar deportista' : 'Añadir deportista', sub: d ? '' : 'Sin cuenta: vos anotás sus datos. Si después se registra con el código del club, aprobalo desde Solicitudes.', ancho: 520,
      html: `<form><div class="form-grid">
        <div class="field full"><label>Nombre y apellido</label><input name="nombre" required value="${esc(x.nombre || '')}"></div>
        <div class="field full"><label>Equipos <span class="muted">(puede estar en más de uno)</span></label><div class="row gap-l wrap">${Logic.equipos().map((q) => `<label class="check"><input type="checkbox" name="equipos" data-multi value="${q.id}" ${Logic.equiposDe(x).includes(q.id) ? 'checked' : ''}><span class="dot round" style="background:${q.color}"></span>${esc(q.nombre)}</label>`).join('')}</div></div>
        <div class="field"><label>Sexo</label><select name="sexo"><option value="">—</option><option value="F" ${x.sexo === 'F' ? 'selected' : ''}>Femenino</option><option value="M" ${x.sexo === 'M' ? 'selected' : ''}>Masculino</option></select></div>
        <div class="field"><label>Nacimiento</label><input type="date" name="nacimiento" value="${esc(x.nacimiento || '')}"></div>
        <div class="field"><label>Peso (kg)</label><input name="peso" inputmode="decimal" value="${esc(x.peso || '')}"></div>
        <div class="field"><label>Altura (cm)</label><input name="altura" inputmode="numeric" value="${esc(x.altura || '')}"></div>
      </div><div class="row gap end">${d ? `<button type="button" class="btn danger" data-del>${ICON.trash} Quitar del club</button><span class="grow"></span>` : ''}<button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary">Guardar</button></div></form>`,
      onMount: (el, close) => {
        const del = $('[data-del]', el);
        if (del) del.onclick = async () => {
          if (!(await U.confirmar(`¿Quitar a ${d.nombre}? Sus resultados se conservan pero deja de aparecer en el equipo.`, { ok: 'Quitar', peligro: true }))) return;
          try { await DB.quitarMiembro(d.id); } catch (err) { DB.del('deportistas', d.id); }
          close(); location.hash = '#/equipo/' + d.equipoId + '/deportistas';
        };
        $('form', el).onsubmit = (e) => {
          e.preventDefault();
          const f = U.formData(e.target);
          DB.put('deportistas', { ...Logic.conEquipos({ alta: U.hoy(), ...x, ...f }, f.equipos), peso: f.peso ? Number(String(f.peso).replace(',', '.')) : null, altura: f.altura ? Number(f.altura) : null });
          close(); U.toast('Guardado', 'ok'); ok();
        };
      },
    });
  }

  /* ---------- Ficha de deportista ---------- */
  V.deportista = (host, id) => {
    const main = vista(host);
    const d = DB.get('deportistas', id);
    if (!d) { main.innerHTML = '<div class="empty">No se encontró el deportista.</div>'; return; }
    const eq = Logic.equipo(d.equipoId) || { nombre: 'Sin equipo', color: '#888', id: '' };
    const rs = Logic.resultadosDep(id);
    const m = Logic.mejores(id);
    const pa = pctAsistencia(id);
    const ergo = rs.filter((r) => r.tipo === 'ergo' && r.parcial);
    const costes = rs.filter((r) => r.fecha >= U.addDias(U.hoy(), -7) && r.coste).map((r) => r.coste);
    main.innerHTML = `
      <div class="page-head"><div class="row gap-l">
        <span class="avatar lg">${U.iniciales(d.nombre)}</span>
        <div><a href="#/equipo/${eq.id}/deportistas" class="eyebrow" style="color:${eq.color}">‹ ${esc(eq.nombre)}</a><h1>${esc(d.nombre)}</h1><div class="sub">${[Logic.equiposDe(d).length > 1 ? esc(Logic.nombresEquipos(d)) : '', edad(d.nacimiento) ? edad(d.nacimiento) + ' años' : '', d.peso ? d.peso + ' kg' : '', d.altura ? d.altura + ' cm' : ''].filter(Boolean).join(' · ') || '—'}</div></div></div>
        <div class="row gap"><button class="btn" data-edit>${ICON.edit} Editar</button><button class="btn primary upper" data-anotar>${ICON.plus} Anotar sesión</button></div></div>
      <div class="grid3" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">
        <div class="kpi g"><div class="lbl">Mejor 2000 m</div><div class="v">${m.mejor2000 ? U.fmtTiempo(m.mejor2000) : '—'}</div><div class="s">${m.mejor2000Res ? U.fechaMedia(m.mejor2000Res.fecha) : ''}</div></div>
        <div class="kpi c"><div class="lbl">Mejor /500</div><div class="v">${m.mejorParcial ? U.fmtTiempo(m.mejorParcial) : '—'}</div><div class="s">${m.mejorParcialRes ? 'sesión ' + U.fechaCorta(m.mejorParcialRes.fecha) : ''}</div></div>
        <div class="kpi p"><div class="lbl">Metros mes</div><div class="v">${U.fmtKm(Logic.metrosMes(id))}</div><div class="s">${U.MESES[new Date().getMonth()]}</div></div>
        <div class="kpi"><div class="lbl">Asistencia 30 d</div><div class="v">${pa === null ? '—' : pa + '%'}</div></div>
        <div class="kpi"><div class="lbl">Coste medio 7 d</div><div class="v ${U.promedio(costes) >= 8 ? 'red' : ''}">${costes.length ? U.promedio(costes).toFixed(1) : '—'}</div><div class="s">sobre 10</div></div>
      </div>
      <div class="card mt"><div class="card-head"><span><b>Evolución · Parcial /500m</b> <span class="muted small">ergómetro, media de cada sesión · tocá un punto para ver el trabajo</span></span></div>
        ${Charts.linea([{ nombre: d.nombre, color: '#3dd6d0', puntos: ergo.map((r) => ({ fecha: r.fecha, y: r.parcial, txt: `${r.titulo} · ${U.fmtTiempo(r.parcial)}`, id: r.id })) }], { invertir: true, fmt: (v) => U.fmtTiempo(v), area: true, mejor: true })}</div>
      <div class="sect-title"><span class="eyebrow">Sesiones · ${rs.length}</span></div>
      ${rs.length ? `<div class="table-wrap"><table class="t"><thead><tr><th>Fecha</th><th>Sesión</th><th class="r">Metros</th><th class="r">Tiempo</th><th class="r">/500</th><th class="r">W</th><th class="r">Spm</th><th class="r">Ppm</th><th class="r">E · C</th><th></th></tr></thead><tbody>
        ${[...rs].reverse().slice(0, 60).map((r) => `<tr class="click" data-res="${r.id}"><td class="mono small">${U.fechaCorta(r.fecha)}</td><td><b>${esc(r.titulo || '')}</b><div class="xs muted">${(Logic.TIPOS[r.tipo] || {}).nombre || ''}${r.comentario ? ' · “' + esc(r.comentario) + '”' : ''}</div></td>
          <td class="r num">${r.metros ?? '—'}</td><td class="r num">${U.fmtTiempo(r.tiempo)}</td><td class="r num green">${U.fmtTiempo(r.parcial)}</td><td class="r num">${r.vatios ?? '—'}</td><td class="r num">${r.spm ?? '—'}</td><td class="r num">${r.ppm ?? '—'}</td><td class="r num small">${r.energia ?? '–'} · ${r.coste ?? '–'}</td><td>${r.fuente === 'foto' ? `<span class="green" title="Cargado con foto">${ICON.camera}</span>` : ''}</td></tr>`).join('')}
      </tbody></table></div>` : '<div class="empty">Todavía no anotó sesiones.</div>'}`;
    const re = () => V.deportista(host, id);
    Charts.interactivo(main);
    Charts.alTocar(main, (rid) => Registro.detalleModal(DB.get('resultados', rid), { onGuardado: re }));
    U.on(main, 'click', '[data-edit]', () => deportistaModal(d, d.equipoId, re));
    U.on(main, 'click', '[data-anotar]', () => Registro.editorModal({ deportistaId: id, onGuardado: re }));
    U.on(main, 'click', '[data-res]', (e, r) => { const x = DB.get('resultados', r.dataset.res); Registro.editorModal({ deportistaId: id, resultado: x, entreno: x.entrenoId ? DB.get('entrenos', x.entrenoId) : null, onGuardado: re }); });
  };

  /* ============================================================
     Equipo · Tripulaciones
     ============================================================ */
  function casco(clase, asientos) {
    const plazas = Logic.PLAZAS[clase] || asientos.length || 1;
    const timonel = ['4+', '8+'].includes(clase);
    const remeros = timonel ? plazas - 1 : plazas;
    const W = 400, H = 110, cy = 55;
    const x0 = 40, x1 = 360;
    let s = `<svg viewBox="0 0 ${W} ${H}" class="hull"><ellipse cx="200" cy="${cy}" rx="170" ry="9" fill="#2a3441" stroke="#3a4655"/>
      <text x="${x1 + 10}" y="26" class="ch-lbl" text-anchor="end">PROA</text><text x="${x0 - 8}" y="${H - 14}" class="ch-lbl">POPA</text>`;
    for (let i = 0; i < remeros; i++) {
      const x = remeros === 1 ? 200 : x1 - 30 - (i * (x1 - x0 - 60)) / (remeros - 1);
      s += `<line x1="${x}" y1="${cy - 38}" x2="${x}" y2="${cy + 38}" stroke="#3a4655" stroke-width="2"/>`;
      s += `<circle cx="${x}" cy="${cy}" r="11" fill="${asientos[i] ? '#10151c' : '#1a222c'}" stroke="${asientos[i] ? '#e9eef4' : '#3a4655'}" stroke-width="1.5"/><text x="${x}" y="${cy + 4}" text-anchor="middle" style="fill:${asientos[i] ? '#e9eef4' : '#5d6876'};font:700 11px var(--mono)">${i + 1}</text>`;
    }
    if (timonel) s += `<circle cx="${x0 + 6}" cy="${cy}" r="9" fill="#10151c" stroke="#6af28f" stroke-width="1.5"/><text x="${x0 + 6}" y="${cy + 4}" text-anchor="middle" style="fill:#6af28f;font:700 10px var(--mono)">T</text>`;
    return s + '</svg>';
  }
  V.equipo_tripulaciones = (host, eq) => {
    const main = vista(host);
    let trs = DB.where('tripulaciones', (t) => t.equipoId === eq.id && !t.archivada);
    const titulares = trs.filter((t) => t.titular).length;
    trs = trs.filter((t) => (st.trTab === 'titulares' ? t.titular : !t.titular));
    if (st.trClase) trs = trs.filter((t) => t.clase === st.trClase);
    const clases = [...new Set(DB.where('tripulaciones', (t) => t.equipoId === eq.id).map((t) => t.clase))];
    main.innerHTML = cabeceraEquipo(eq, 'Tripulaciones', `${titulares} titulares`, `<button class="btn" data-arch>Ver archivadas</button><button class="btn primary upper" data-nueva>${ICON.plus} Nueva tripulación</button>`) + `
      <div class="row between wrap gap mb"><div class="seg">${[['titulares', 'Titulares'], ['improvisadas', 'Improvisadas']].map(([k, t]) => `<button class="${st.trTab === k ? 'on' : ''}" data-tab="${k}">${t}</button>`).join('')}</div>
        <div class="pills"><button class="pill ${!st.trClase ? 'on' : ''}" data-cl="">Todo</button>${clases.map((c) => `<button class="pill ${st.trClase === c ? 'on' : ''}" data-cl="${esc(c)}">${esc(c)}</button>`).join('')}</div></div>
      ${trs.length ? `<div class="crew-grid">${trs.map((t) => {
        const b = DB.get('barcos', t.barcoId);
        const mejor = (t.tiempos || []).reduce((a, x) => (!a || x.tiempo < a.tiempo ? x : a), null);
        const ult = (t.tiempos || []).slice(-1)[0];
        const plazas = Logic.PLAZAS[t.clase] || t.asientos.length;
        const timonel = ['4+', '8+'].includes(t.clase);
        return `<div class="card">
          <div class="row between"><div class="row gap-s"><h3>${esc(t.nombre)}</h3><span class="tag green">${esc(t.clase)}</span></div><span class="tag ${t.titular ? 'green' : ''} round">${t.titular ? 'Titular' : 'Improvisada'}</span></div>
          <div class="xs muted mt-s">Casco <b style="color:var(--text)">${esc(b ? b.nombre : 'sin asignar')}</b>${b && b.estado === 'fuera' ? ' · <span class="red">fuera de servicio</span>' : ''}</div>
          ${casco(t.clase, t.asientos)}
          <div class="list">${Array.from({ length: plazas }, (_, i) => `<div class="row gap" style="padding:6px 0"><span class="mono small ${timonel && i === plazas - 1 ? 'green' : 'dim'}" style="width:18px">${timonel && i === plazas - 1 ? 'T' : i + 1}</span><span class="${t.asientos[i] ? '' : 'dim'}">${t.asientos[i] ? esc(Logic.nombreDep(t.asientos[i])) : 'vacío'}</span></div>`).join('')}</div>
          <div class="row between mt"><span class="xs muted">${(t.tiempos || []).length} tiempos${ult ? ' · último ' + U.fechaCorta(ult.fecha) : ''}</span>${mejor ? `<span><b class="mono" style="font-size:18px">${U.fmtTiempo(mejor.tiempo)}</b> <span class="xs muted">mejor ${mejor.distancia} m</span></span>` : ''}</div>
          <div class="row gap-s mt"><button class="btn primary upper grow" data-alin="${t.id}">Editar alineación</button><button class="btn" data-tiempo="${t.id}" title="Anotar un tiempo">${ICON.clock}</button><button class="icon-btn" data-mas="${t.id}">${ICON.dots}</button></div>
        </div>`;
      }).join('')}</div>` : '<div class="empty">No hay tripulaciones acá todavía.</div>'}`;
    const re = () => V.equipo_tripulaciones(host, eq);
    U.on(main, 'click', '[data-tab]', (e, b) => { st.trTab = b.dataset.tab; re(); });
    U.on(main, 'click', '[data-cl]', (e, b) => { st.trClase = b.dataset.cl; re(); });
    U.on(main, 'click', '[data-nueva]', () => tripulacionModal(null, eq, re));
    U.on(main, 'click', '[data-alin]', (e, b) => tripulacionModal(DB.get('tripulaciones', b.dataset.alin), eq, re));
    U.on(main, 'click', '[data-tiempo]', (e, b) => tiempoTripModal(DB.get('tripulaciones', b.dataset.tiempo), re));
    U.on(main, 'click', '[data-arch]', () => {
      const arch = DB.where('tripulaciones', (t) => t.equipoId === eq.id && t.archivada);
      U.modal({
        titulo: 'Tripulaciones archivadas', ancho: 480,
        html: arch.length ? `<div class="card flush list">${arch.map((t) => `<div class="list-item"><div class="grow"><b>${esc(t.nombre)}</b> <span class="tag">${esc(t.clase)}</span></div><button class="btn sm" data-rest="${t.id}">Restaurar</button></div>`).join('')}</div>` : '<div class="empty small">No hay archivadas.</div>',
        onMount: (el, close) => U.on(el, 'click', '[data-rest]', (ev, b) => { DB.put('tripulaciones', { ...DB.get('tripulaciones', b.dataset.rest), archivada: false }); close(); re(); }),
      });
    });
    U.on(main, 'click', '[data-mas]', (e, b) => {
      const t = DB.get('tripulaciones', b.dataset.mas);
      U.modal({
        titulo: `${t.nombre} · ${t.clase}`, ancho: 380,
        html: `<div class="col gap"><button class="btn block" data-x="tit">${t.titular ? 'Pasar a improvisada' : 'Marcar como titular'}</button><button class="btn block" data-x="arch">Archivar</button><button class="btn block danger" data-x="del">${ICON.trash} Borrar</button></div>`,
        onMount: (el, close) => U.on(el, 'click', '[data-x]', async (ev, bb) => {
          close();
          const x = bb.dataset.x;
          if (x === 'tit') DB.put('tripulaciones', { ...t, titular: !t.titular });
          if (x === 'arch') DB.put('tripulaciones', { ...t, archivada: true });
          if (x === 'del' && (await U.confirmar('¿Borrar la tripulación?', { ok: 'Borrar', peligro: true }))) DB.del('tripulaciones', t.id);
          re();
        }),
      });
    });
  };
  function tripulacionModal(t, eq, ok) {
    const x = t || { equipoId: eq.id, clase: '4x', asientos: [], titular: true, tiempos: [] };
    const deps = Logic.deportistasDe(eq.id);
    const otros = DB.where('deportistas', (d) => !Logic.enEquipo(d, eq.id)).sort((a, b) => a.nombre.localeCompare(b.nombre));
    const asientosHTML = (clase, asientos) => {
      const n = Logic.PLAZAS[clase] || 4;
      const tim = ['4+', '8+'].includes(clase);
      return Array.from({ length: n }, (_, i) => `<div class="row gap mb-s"><span class="mono small ${tim && i === n - 1 ? 'green' : 'muted'}" style="width:70px">${tim && i === n - 1 ? 'Timonel' : 'Asiento ' + (i + 1)}</span>
        <select class="input" name="a${i}"><option value="">— vacío —</option><optgroup label="${esc(eq.nombre)}">${deps.map((d) => `<option value="${d.id}" ${asientos[i] === d.id ? 'selected' : ''}>${esc(d.nombre)}</option>`).join('')}</optgroup>${otros.length ? `<optgroup label="Otros equipos">${otros.map((d) => `<option value="${d.id}" ${asientos[i] === d.id ? 'selected' : ''}>${esc(d.nombre)}</option>`).join('')}</optgroup>` : ''}</select></div>`).join('');
    };
    U.modal({
      titulo: t ? 'Editar alineación' : 'Nueva tripulación', sub: eq.nombre, ancho: 540,
      html: `<form><div class="form-grid">
        <div class="field"><label>Nombre</label><input name="nombre" required value="${esc(x.nombre || '')}" placeholder="A, B, Colomer…"></div>
        <div class="field"><label>Clase</label><select name="clase">${Logic.CLASES.map((c) => `<option ${x.clase === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
        <div class="field full"><label>Casco</label><select name="barcoId"><option value="">— Sin asignar —</option>${DB.all('barcos').filter((b) => Logic.esShell(b) && !b.retirado).map((b) => `<option value="${b.id}" ${x.barcoId === b.id ? 'selected' : ''}>${esc(b.nombre)} · ${esc(b.clase)}${b.estado === 'fuera' ? ' (fuera de servicio)' : ''}</option>`).join('')}</select></div>
      </div>
      <div class="lbl mb-s">Asientos <span class="dim">· 1 = proa</span></div><div data-asientos>${asientosHTML(x.clase, x.asientos)}</div>
      <label class="check mt mb"><input type="checkbox" name="titular" ${x.titular ? 'checked' : ''}> Tripulación titular</label>
      <div class="row gap end"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary">Guardar</button></div></form>`,
      onMount: (el, close) => {
        $('[name=clase]', el).onchange = (e) => {
          const actuales = $$('[data-asientos] select', el).map((s) => s.value);
          $('[data-asientos]', el).innerHTML = asientosHTML(e.target.value, actuales);
        };
        $('form', el).onsubmit = (e) => {
          e.preventDefault();
          const f = U.formData(e.target);
          const n = Logic.PLAZAS[f.clase] || 4;
          const asientos = Array.from({ length: n }, (_, i) => f['a' + i] || null);
          const dup = asientos.filter(Boolean).find((a, i, arr) => arr.indexOf(a) !== i);
          if (dup) { U.toast(`${Logic.nombreDep(dup)} está en dos asientos.`, 'error'); return; }
          DB.put('tripulaciones', { ...x, nombre: f.nombre, clase: f.clase, barcoId: f.barcoId || null, asientos, titular: f.titular });
          close(); U.toast('Alineación guardada', 'ok'); ok();
        };
      },
    });
  }
  function tiempoTripModal(t, ok) {
    U.modal({
      titulo: 'Anotar tiempo', sub: `${t.nombre} · ${t.clase}`, ancho: 440,
      html: `<form><div class="form-grid"><div class="field"><label>Fecha</label><input type="date" name="fecha" value="${U.hoy()}"></div><div class="field"><label>Distancia (m)</label><input name="distancia" inputmode="numeric" value="500"></div>
        <div class="field full"><label>Tiempo</label><input name="tiempo" required placeholder="2:15.6" inputmode="decimal" class="mono"></div></div>
        ${(t.tiempos || []).length ? `<div class="lbl mb-s">Últimos</div><div class="small muted mb">${t.tiempos.slice(-5).reverse().map((x) => `${U.fechaCorta(x.fecha)} · ${x.distancia} m · <b class="mono" style="color:var(--text)">${U.fmtTiempo(x.tiempo)}</b>`).join('<br>')}</div>` : ''}
        <div class="row gap end"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary">Guardar</button></div></form>`,
      onMount: (el, close) => {
        $('form', el).onsubmit = (e) => {
          e.preventDefault(); const f = U.formData(e.target); const tt = U.parseTiempo(f.tiempo);
          if (!tt) { U.toast('Tiempo no válido', 'error'); return; }
          DB.put('tripulaciones', { ...t, tiempos: [...(t.tiempos || []), { fecha: f.fecha, distancia: Number(f.distancia) || 500, tiempo: tt }].sort((a, b) => a.fecha.localeCompare(b.fecha)) });
          close(); ok();
        };
      },
    });
  }

  /* ============================================================
     Equipo · Gráficas (comparar deportistas)
     ============================================================ */
  V.equipo_graficas = (host, eq) => {
    const main = vista(host);
    const met = Logic.METRICAS[st.grMetrica];
    let deps = Logic.deportistasDe(eq.id);
    if (st.grSexo) deps = deps.filter((d) => d.sexo === st.grSexo);
    const trips = DB.where('tripulaciones', (t) => t.equipoId === eq.id && !t.archivada);
    if (st.grTrip) { const t = DB.get('tripulaciones', st.grTrip); if (t) deps = deps.filter((d) => t.asientos.includes(d.id)); }
    const hoy = U.hoy();
    const desde = st.grPeriodo === 'mes' ? hoy.slice(0, 7) + '-01' : st.grPeriodo === '3m' ? U.addDias(hoy, -91) : '0000';
    const entsEq = DB.where('entrenos', (e) => Logic.entrenoDeEquipo(e, eq.id) && e.fecha <= hoy);
    const clasesUsadas = [...new Set(entsEq.filter((e) => e.anota && e.anota.length).map((e) => e.titulo))].sort();
    const ids = new Set(deps.map((d) => d.id));
    let rs = DB.where('resultados', (r) => ids.has(r.deportistaId) && r.fecha >= desde && r.tipo === 'ergo');
    if (st.grClase) rs = rs.filter((r) => r.titulo === st.grClase);
    const entrenoSel = st.grEntreno ? DB.get('entrenos', st.grEntreno) : null;
    const entrenosClase = st.grClase ? entsEq.filter((e) => e.titulo === st.grClase).sort((a, b) => b.fecha.localeCompare(a.fecha)) : [];

    let grafico;
    if (entrenoSel) {
      const filas = deps.map((d) => ({ d, r: Logic.resultadoDe(entrenoSel.id, d.id) })).filter((x) => x.r && met.de(x.r) != null).sort((a, b) => (met.menorEsMejor ? met.de(a.r) - met.de(b.r) : met.de(b.r) - met.de(a.r)));
      grafico = filas.length ? `<div class="list">${filas.map((x, i) => { const v = met.de(x.r); const best = met.de(filas[0].r); const ratio = met.menorEsMejor ? best / v : v / best; return `<div class="row gap" style="padding:8px 0"><span class="mono dim" style="width:20px">${i + 1}</span><span style="width:160px" class="ellipsis">${esc(x.d.nombre)}</span><div class="progress"><i style="width:${Math.max(5, Math.pow(ratio, 6) * 100)}%;background:${Charts.PALETA[i % Charts.PALETA.length]}"></i></div><b class="mono" style="width:80px;text-align:right">${met.fmt(v)}</b></div>`; }).join('')}</div>` : '<div class="empty small">Nadie anotó este entreno.</div>';
    } else {
      const series = deps.map((d, i) => ({ nombre: d.nombre, color: Charts.PALETA[i % Charts.PALETA.length], puntos: rs.filter((r) => r.deportistaId === d.id && met.de(r) != null).map((r) => ({ fecha: r.fecha, y: met.de(r), txt: `${r.titulo} · ${met.fmt(met.de(r))}`, id: r.id })) })).filter((s) => s.puntos.length);
      grafico = Charts.linea(series, { invertir: met.menorEsMejor, fmt: met.fmt, alto: 320 });
    }
    main.innerHTML = cabeceraEquipo(eq, met.nombre, `${st.grClase || 'Todo el ergómetro'} · ${deps.length} deportistas · ${new Set(rs.map((r) => r.entrenoId || r.id)).size} entrenos`, `<button class="btn" data-csv>${ICON.download} Exportar a Excel</button>`) + `
      <div class="filters">
        <div class="seg">${Object.entries(Logic.METRICAS).map(([k, m]) => `<button class="${st.grMetrica === k ? 'on' : ''}" data-met="${k}">${m.corto}</button>`).join('')}</div>
        <div class="pills">${[['mes', 'Este mes'], ['3m', '3 meses'], ['todo', 'Todo']].map(([k, t]) => `<button class="pill ${st.grPeriodo === k ? 'on' : ''}" data-per="${k}">${t}</button>`).join('')}</div>
        <select class="input" data-f="grClase"><option value="">Clase · todas</option>${clasesUsadas.map((c) => `<option ${st.grClase === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
        <select class="input" data-f="grSexo"><option value="">Sexo · todos</option><option value="F" ${st.grSexo === 'F' ? 'selected' : ''}>Femenino</option><option value="M" ${st.grSexo === 'M' ? 'selected' : ''}>Masculino</option></select>
        <select class="input" data-f="grTrip"><option value="">Tripulación · todas</option>${trips.map((t) => `<option value="${t.id}" ${st.grTrip === t.id ? 'selected' : ''}>${esc(t.nombre)} ${esc(t.clase)}</option>`).join('')}</select>
        ${st.grClase ? `<select class="input" data-f="grEntreno"><option value="">Entreno · ver evolución</option>${entrenosClase.map((e) => `<option value="${e.id}" ${st.grEntreno === e.id ? 'selected' : ''}>${U.fechaMedia(e.fecha)}</option>`).join('')}</select>` : ''}
      </div>
      <div class="card"><div class="card-head"><div><b>${entrenoSel ? `Ranking · ${U.fechaMedia(entrenoSel.fecha)}` : 'Evolución por deportista'}</b><div class="xs muted">${met.menorEsMejor ? 'menor es mejor · ' : ''}${entrenoSel ? 'media de la sesión' : 'tocá un punto para ver el trabajo'}</div></div></div>${grafico}</div>`;
    Charts.interactivo(main);
    const re = () => V.equipo_graficas(host, eq);
    Charts.alTocar(main, (rid) => Registro.detalleModal(DB.get('resultados', rid), { conNombre: true, onGuardado: re }));
    U.on(main, 'click', '[data-met]', (e, b) => { st.grMetrica = b.dataset.met; re(); });
    U.on(main, 'click', '[data-per]', (e, b) => { st.grPeriodo = b.dataset.per; re(); });
    $$('[data-f]', main).forEach((s) => { s.onchange = () => { st[s.dataset.f] = s.value; if (s.dataset.f === 'grClase') st.grEntreno = ''; re(); }; });
    U.on(main, 'click', '[data-csv]', () => {
      U.descargarCSV(`graficas-${eq.nombre}-${st.grMetrica}`, [['Deportista', 'Fecha', 'Sesión', met.nombre], ...rs.filter((r) => met.de(r) != null).sort((a, b) => a.fecha.localeCompare(b.fecha)).map((r) => [Logic.nombreDep(r.deportistaId), r.fecha, r.titulo, st.grMetrica === 'parcial' ? U.fmtTiempo(r.parcial) : met.de(r)])]);
    });
  };

  /* ============================================================
     Equipo · Tests
     ============================================================ */
  V.equipo_tests = (host, eq) => {
    const main = vista(host);
    const tests = DB.where('entrenos', (e) => Logic.entrenoDeEquipo(e, eq.id) && e.esTest && e.fecha <= U.hoy()).sort((a, b) => b.fecha.localeCompare(a.fecha));
    const tipos = [...new Set(tests.map((e) => e.titulo))];
    if (!tipos.includes(st.testSel)) st.testSel = tipos[0] || '';
    const sesiones = tests.filter((e) => e.titulo === st.testSel).slice(0, 5);
    const deps = Logic.deportistasDe(eq.id);
    const filas = deps.map((d) => ({ d, rs: sesiones.map((e) => Logic.resultadoDe(e.id, d.id)) }))
      .sort((a, b) => ((a.rs[0] && a.rs[0].tiempo) || 1e9) - ((b.rs[0] && b.rs[0].tiempo) || 1e9));
    main.innerHTML = cabeceraEquipo(eq, 'Tests', `${tests.length} tests realizados`) + (tipos.length ? `
      <div class="pills mb">${tipos.map((t) => `<button class="pill ${t === st.testSel ? 'on' : ''}" data-t="${esc(t)}">${esc(t)}</button>`).join('')}</div>
      <div class="table-wrap"><table class="t"><thead><tr><th>#</th><th>Deportista</th>${sesiones.map((e, i) => `<th class="r">${U.fechaMedia(e.fecha)}${i === 0 ? ' · último' : ''}</th>`).join('')}<th class="r">Δ</th><th class="r">W/kg</th></tr></thead><tbody>
        ${filas.map((f, i) => {
          const a = f.rs[0], b = f.rs.slice(1).find(Boolean);
          const delta = a && b && a.tiempo && b.tiempo ? a.tiempo - b.tiempo : null;
          const wkg = a && a.vatios && f.d.peso ? (a.vatios / f.d.peso).toFixed(2) : '—';
          return `<tr class="click" data-dep="${f.d.id}"><td class="mono dim">${a ? i + 1 : ''}</td><td><b>${esc(f.d.nombre)}</b></td>
            ${f.rs.map((r, j) => `<td class="r num ${j === 0 ? '' : 'muted'}">${r ? `${U.fmtTiempo(r.tiempo)} <span class="xs dim">${U.fmtTiempo(r.parcial)}</span>` : '<span class="dim">—</span>'}</td>`).join('')}
            <td class="r num ${delta === null ? '' : delta < 0 ? 'green' : 'red'}">${delta === null ? '' : (delta < 0 ? '−' : '+') + Math.abs(delta).toFixed(1) + ' s'}</td><td class="r num">${wkg}</td></tr>`;
        }).join('')}
      </tbody></table></div><div class="xs dim mt-s">Tiempo total y, en gris, el parcial /500 medio. Δ = comparado con el test anterior.</div>` : '<div class="empty">Todavía no hay tests. Marcá "Es un test" al programar un entreno (ej. 2000 m o 6000 m).</div>');
    U.on(main, 'click', '[data-t]', (e, b) => { st.testSel = b.dataset.t; V.equipo_tests(host, eq); });
    U.on(main, 'click', '[data-dep]', (e, r) => { location.hash = '#/deportista/' + r.dataset.dep; });
  };

  /* ============================================================
     Equipo · Asistencia
     ============================================================ */
  V.equipo_asistencia = (host, eq) => {
    const main = vista(host);
    const deps = Logic.deportistasDe(eq.id);
    const semana = U.semanaDe(st.asDia);
    const hoy = U.hoy();
    const entsSem = Logic.entrenosRango(semana[0], semana[6], eq.id);
    const head = cabeceraEquipo(eq, 'Asistencia', `${deps.length} deportistas · ${entsSem.length} días de entreno`, `
      ${Logic.equipos().length > 1 ? `<select class="input" data-eq-sw style="width:auto">${Logic.equipos().map((q) => `<option value="${q.id}" ${q.id === eq.id ? 'selected' : ''}>${esc(q.nombre)}</option>`).join('')}</select>` : ''}
      <div class="seg">${[['dia', 'Día'], ['semana', 'Semana'], ['mes', 'Mes']].map(([k, t]) => `<button class="${st.asModo === k ? 'on' : ''}" data-modo="${k}">${t}</button>`).join('')}</div>
      <div class="week-nav"><button data-nav="-1">${ICON.left}</button><span class="lbl2">${st.asModo === 'mes' ? U.mesTitulo(...[U.parse(st.asDia).getFullYear(), U.parse(st.asDia).getMonth()]) : U.rangoSemana(st.asDia)}</span><button data-nav="1">${ICON.right}</button></div>
      <button class="btn" data-csv>${ICON.download} Excel</button>`);
    let cuerpo = '';
    if (st.asModo === 'dia') {
      const strip = semana.map((d) => {
        const es = entsSem.filter((e) => e.fecha === d);
        const r = es.length ? Logic.resumenAsistencia(es[0]) : null;
        const v = r ? (r.pasada ? r.vinieron : r.van) : 0;
        return `<div class="day-card ${d === st.asDia ? 'on' : ''} ${es.length ? '' : 'off'}" ${es.length ? `data-dia="${d}"` : ''}><div class="w">${U.DIAS_3[U.diaSemana(d)]}</div><div class="n">${U.parse(d).getDate()}</div>${r ? `<div class="progress split" style="height:4px"><i style="width:${(v / r.total) * 100}%"></i><i style="width:${((r.pasada ? r.faltaron : r.noVan) / r.total) * 100}%;background:var(--red)"></i></div>` : ''}</div>`;
      }).join('');
      const ents = entsSem.filter((e) => e.fecha === st.asDia);
      const e = ents[0];
      if (!e) cuerpo = `<div class="days-strip">${strip}</div><div class="empty">No hay entreno ese día.</div>`;
      else {
        const r = Logic.resumenAsistencia(e);
        const sinC = deps.filter((d) => { const a = Logic.asist(e.id, d.id); return !a || !a.respuesta; });
        cuerpo = `<div class="days-strip">${strip}</div>
        <div class="asis-layout"><div class="l">
          <div class="row gap"><h2>${U.DIAS[U.diaSemana(e.fecha)]} ${U.parse(e.fecha).getDate()} ${U.MESES_CORTO[U.parse(e.fecha).getMonth()]}</h2>${e.fecha === hoy ? '<span class="tag cyan round">Hoy</span>' : ''}</div>
          <div class="small muted mt-s">${esc(e.titulo)} · ${esc(e.hora || '')}</div>
          <div class="progress split mt" style="height:8px"><i style="width:${(r.van / r.total) * 100}%"></i><i style="width:${(r.noVan / r.total) * 100}%;background:var(--red)"></i></div>
          <div class="row gap wrap mt-s small"><span><span class="dot round" style="background:var(--green)"></span> ${r.van} van</span><span><span class="dot round" style="background:var(--red)"></span> ${r.noVan} no van</span><span class="muted">● ${r.sin} sin contestar</span></div>
          ${Logic.puedeContestar(e) ? `<div class="small amber mt">${ICON.clock} Pueden contestar hasta las ${esc(e.hora)}, que es cuando empieza.</div>` : `<div class="small muted mt">Vinieron <b class="mono" style="color:var(--text)">${r.vinieron}</b> · faltaron <b class="mono red">${r.faltaron}</b></div>`}
          <button class="btn block mt" data-conf="${e.id}" style="border-color:rgba(106,242,143,.4);color:var(--green)">${ICON.check} Marcar los que confirmaron</button>
          ${Logic.puedeContestar(e) ? `<button class="btn block mt-s" data-alerta-ent="${e.fecha}">${ICON.bell} ${Logic.alertasActivas().some((a) => a.fecha === e.fecha && (!a.equipoId || a.equipoId === eq.id)) ? 'Alerta enviada · ajustar' : 'Enviar alerta en la app'}</button>` : ''}
          ${sinC.length ? `<button class="btn block mt-s" data-recordar="${e.id}">${ICON.alert} Recordar a ${sinC.length} por WhatsApp</button>` : ''}
          ${ents.length > 1 ? `<div class="xs muted mt">Hay ${ents.length} entrenos este día; se muestra el primero.</div>` : ''}
        </div><div>${deps.map((d) => {
          const a = Logic.asist(e.id, d.id);
          const tag = a && a.respuesta === 'voy' ? `<span class="tag green">${a.porEntrenador ? 'Lo puso el entrenador: va' : 'Dijo que va'}</span>` : a && a.respuesta === 'no' ? `<span class="tag red">No va${a.motivo ? ' · ' + esc(a.motivo) : ''}</span>` : '<span class="tag">Sin contestar</span>';
          return `<div class="att-row" data-dep="${d.id}"><div class="grow"><b>${esc(d.nombre)}</b><div class="mt-s">${tag}</div></div><div class="toggle2"><button data-p="1" class="${Logic.vino(e, d.id) === true ? 'si' : ''}">${Logic.resultadoDe(e.id, d.id) ? 'Mandó' : 'Vino'}</button><button data-p="0" class="${Logic.vino(e, d.id) === false ? 'no' : ''}">No vino</button></div></div>`;
        }).join('')}</div></div>`;
        main._entreno = e;
      }
    } else if (st.asModo === 'semana') {
      cuerpo = `<div class="table-wrap"><table class="t matrix"><thead><tr><th>Deportista</th>${semana.map((d) => `<th class="r" style="text-align:center">${U.DIAS_3[U.diaSemana(d)]} ${U.parse(d).getDate()}</th>`).join('')}<th class="r">%</th></tr></thead><tbody>
        ${deps.map((d) => {
          let si = 0, tot = 0;
          const celdas = semana.map((f) => {
            const e = entsSem.find((x) => x.fecha === f);
            if (!e) return '<td class="m dim">·</td>';
            const a = Logic.asist(e.id, d.id); const v = Logic.vino(e, d.id);
            if (v !== null) { tot++; if (v) si++; }
            const cls = v === true ? 'si' : v === false ? 'no' : a && a.respuesta === 'voy' ? 'voy' : '';
            const txt = v === true ? '✓' : v === false ? '✕' : a && a.respuesta === 'voy' ? '?' : a && a.respuesta === 'no' ? '–' : '';
            return `<td class="m"><span class="mcell ${cls}" data-cell="${e.id}|${d.id}" title="${a && a.respuesta ? 'Respondió: ' + a.respuesta : 'Sin respuesta'}">${txt}</span></td>`;
          }).join('');
          return `<tr><td><b>${esc(d.nombre)}</b></td>${celdas}<td class="r num ${tot && si / tot < 0.7 ? 'red' : ''}">${tot ? Math.round((si / tot) * 100) + '%' : '—'}</td></tr>`;
        }).join('')}</tbody></table></div><div class="xs dim mt-s">✓ = mandó el trabajo (o lo marcaste vos), ✕ = dijo que iba y no lo mandó. "?" = dijo que va, todavía sin trabajo. Tocá una celda para corregirla a mano.</div>`;
    } else {
      const ym = st.asDia.slice(0, 7);
      const entsMes = DB.where('entrenos', (e) => Logic.entrenoDeEquipo(e, eq.id) && e.fecha.startsWith(ym) && e.fecha <= hoy);
      cuerpo = `<div class="table-wrap"><table class="t"><thead><tr><th>Deportista</th><th class="r">Entrenos</th><th class="r">Vino</th><th class="r">Faltó</th><th class="r">Sin dato</th><th style="width:30%">Asistencia</th></tr></thead><tbody>
        ${deps.map((d) => {
          let si = 0, no = 0, sp = 0;
          entsMes.forEach((e) => { const v = Logic.vino(e, d.id); if (v === true) si++; else if (v === false) no++; else sp++; });
          const pct = si + no ? Math.round((si / (si + no)) * 100) : null;
          return `<tr><td><b>${esc(d.nombre)}</b></td><td class="r num">${entsMes.length}</td><td class="r num green">${si}</td><td class="r num red">${no}</td><td class="r num muted">${sp}</td><td><div class="row gap"><div class="progress"><i style="width:${pct || 0}%;background:${pct < 70 ? 'var(--red)' : pct < 85 ? 'var(--amber)' : 'var(--green)'}"></i></div><span class="mono small" style="width:40px;text-align:right">${pct === null ? '—' : pct + '%'}</span></div></td></tr>`;
        }).join('')}</tbody></table></div>`;
    }
    main.innerHTML = head + cuerpo;
    const re = () => V.equipo_asistencia(host, eq);
    U.on(main, 'click', '[data-modo]', (e, b) => { st.asModo = b.dataset.modo; re(); });
    const sw = $('[data-eq-sw]', main);
    if (sw) sw.onchange = () => { location.hash = `#/equipo/${sw.value}/asistencia`; };
    U.on(main, 'click', '[data-nav]', (e, b) => {
      const n = Number(b.dataset.nav);
      if (st.asModo === 'mes') { const d = U.parse(st.asDia); st.asDia = U.iso(new Date(d.getFullYear(), d.getMonth() + n, 1)); } else st.asDia = U.addDias(st.asDia, 7 * n);
      re();
    });
    U.on(main, 'click', '[data-dia]', (e, b) => { st.asDia = b.dataset.dia; re(); });
    U.on(main, 'click', '[data-p]', (e, b) => {
      const ent = main._entreno; const depId = b.closest('[data-dep]').dataset.dep;
      const a = Logic.asist(ent.id, depId); const v = b.dataset.p === '1';
      Logic.setAsist(ent.id, depId, { presente: a && a.presente === v ? null : v, porEntrenador: true });
      re();
    });
    U.on(main, 'click', '[data-conf]', (e, b) => { deps.forEach((d) => { const a = Logic.asist(b.dataset.conf, d.id); if (a && a.respuesta === 'voy') Logic.setAsist(b.dataset.conf, d.id, { presente: true }); }); re(); });
    U.on(main, 'click', '[data-alerta-ent]', (e, b) => Coach.alertaModal({ fecha: b.dataset.alertaEnt, equipoId: eq.id }, re));
    U.on(main, 'click', '[data-recordar]', (e, b) => {
      const ent = DB.get('entrenos', b.dataset.recordar);
      const sinC = deps.filter((d) => { const a = Logic.asist(ent.id, d.id); return !a || !a.respuesta; });
      const txt = `🚣 ${eq.nombre}: entreno ${U.fechaLarga(ent.fecha)} a las ${ent.hora} (${ent.titulo}). Falta que contesten en la app: ${sinC.map((d) => d.nombre.split(' ')[0]).join(', ')}. ¡Gracias!`;
      U.modal({
        titulo: 'Recordatorio', sub: `${sinC.length} sin contestar`, ancho: 480,
        html: `<div class="field"><label>Mensaje</label><textarea class="input" readonly style="min-height:110px">${esc(txt)}</textarea></div><div class="row gap end"><button class="btn" data-copy>Copiar</button><a class="btn primary" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(txt)}">Enviar por WhatsApp</a></div>`,
        onMount: (el) => { $('[data-copy]', el).onclick = () => { navigator.clipboard?.writeText(txt); U.toast('Mensaje copiado'); }; },
      });
    });
    U.on(main, 'click', '[data-cell]', (e, c) => {
      const [eid, did] = c.dataset.cell.split('|');
      const a = Logic.asist(eid, did);
      const next = !a || a.presente === null || a.presente === undefined ? true : a.presente === true ? false : null;
      Logic.setAsist(eid, did, { presente: next, porEntrenador: true });
      re();
    });
    U.on(main, 'click', '[data-csv]', () => {
      const ents = Logic.entrenosRango(semana[0], semana[6], eq.id).sort((a, b) => a.fecha.localeCompare(b.fecha));
      U.descargarCSV(`asistencia-${eq.nombre}-${semana[0]}`, [['Deportista', ...ents.map((e) => `${e.fecha} ${e.hora || ''}`)],
        ...deps.map((d) => [d.nombre, ...ents.map((e) => { const a = Logic.asist(e.id, d.id); const v = Logic.vino(e, d.id); return v === true ? 'Vino' : v === false ? 'No vino' : a && a.respuesta === 'voy' ? 'Dijo que va' : a && a.respuesta === 'no' ? 'Dijo que no' : ''; })])]);
    });
  };

  /* ============================================================
     Rankings: el entrenador los crea y decide cuáles ven los deportistas
     ============================================================ */
  const medalla = (i) => ['🥇', '🥈', '🥉'][i] || String(i + 1);
  V.rankings = (host) => {
    const main = vista(host);
    const cfg = Logic.rankingsConfig();
    const rks = Logic.rankingsLista();
    const tarjeta = (rk) => {
      const met = Logic.RANK_METRICAS[rk.metrica] || Logic.RANK_METRICAS.metros;
      const filas = Logic.tablaRanking(rk);
      return `<div class="card">
        <div class="row between top gap"><div style="min-width:0"><h3 class="ellipsis">${esc(rk.nombre)}</h3><div class="xs muted">${esc(Logic.descRanking(rk))}</div></div>
          ${rk.visible ? '<span class="tag green">Visible</span>' : '<span class="tag">Oculto</span>'}</div>
        <div class="mt-s" style="max-height:330px;overflow:auto">${filas.map((x, i) => `<div class="rank"><span class="pos">${medalla(i)}</span><div class="grow" style="min-width:0"><b class="small ellipsis" style="display:block">${esc(x.d.nombre)}</b>${rk.equipoId ? '' : `<div class="xs muted">${esc(Logic.nombresEquipos(x.d))}</div>`}</div><span class="mono small v">${met.fmt(x.v)}</span></div>`).join('') || '<div class="small muted" style="padding:10px 0">Todavía nadie tiene datos en este período.</div>'}</div>
        <div class="row gap mt">
          <button class="btn sm ${rk.visible ? '' : 'primary'}" data-vis="${rk.id}">${rk.visible ? 'Ocultar a los deportistas' : 'Publicar'}</button>
          <span class="grow"></span>
          <button class="btn sm" data-rk="${rk.id}">${ICON.edit} Editar</button>
        </div>
      </div>`;
    };
    main.innerHTML = `
      <div class="page-head"><div><div class="eyebrow">${esc(DB.club.nombre)}</div><h1>Rankings</h1><div class="sub">Vos armás los rankings y decidís cuáles ven los deportistas en su pestaña Tabla.</div></div>
        <div class="row gap wrap"><button class="btn primary upper" data-nuevo>${ICON.plus} Nuevo ranking</button></div></div>
      <div class="card tight mb"><label class="row gap" style="cursor:pointer"><input type="checkbox" data-comparar ${cfg.compararEntrenos ? 'checked' : ''}><div class="grow"><b class="small">Comparar cada entreno</b><div class="xs muted">Los deportistas ven cómo les fue en cada entreno al lado de sus compañeros de equipo.</div></div></label></div>
      ${rks.length ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:16px">${rks.map(tarjeta).join('')}</div>`
        : `<div class="empty">Todavía no creaste rankings, así que los deportistas no ven ninguno.<div class="row gap center mt wrap"><button class="btn" data-sugeridos>Crear rankings sugeridos</button><button class="btn primary" data-nuevo>${ICON.plus} Nuevo ranking</button></div></div>`}`;
    const re = () => V.rankings(host);
    U.on(main, 'click', '[data-nuevo]', () => rankingModal(null, re));
    U.on(main, 'click', '[data-rk]', (e, b) => rankingModal(DB.get('rankings', b.dataset.rk), re));
    U.on(main, 'click', '[data-vis]', (e, b) => {
      const rk = DB.get('rankings', b.dataset.vis);
      DB.put('rankings', { ...rk, visible: !rk.visible });
      U.toast(rk.visible ? 'Ranking oculto' : 'Ranking publicado: ya lo ven los deportistas', rk.visible ? undefined : 'ok');
      re();
    });
    $('[data-comparar]', main).onchange = (e) => { DB.put('rankings', { ...cfg, compararEntrenos: e.target.checked }); U.toast(e.target.checked ? 'Pueden comparar cada entreno' : 'Comparar entrenos desactivado'); };
    U.on(main, 'click', '[data-sugeridos]', () => {
      [['Metros del mes', 'metros', 'mes'], ['Mejor /500 de la temporada', 'parcial', 'temp'], ['Asistencia del mes', 'asistencia', 'mes']]
        .forEach(([nombre, metrica, periodo], i) => DB.put('rankings', { nombre, metrica, periodo, equipoId: '', visible: false, orden: i + 1 }));
      U.toast('Rankings creados. Publicá los que quieras que vean.', 'ok');
      re();
    });
  };
  function rankingModal(rk, ok) {
    const x = rk || { metrica: 'metros', periodo: 'mes', equipoId: '', visible: true };
    U.modal({
      titulo: rk ? 'Editar ranking' : 'Nuevo ranking', sub: 'Rankings', ancho: 480,
      html: `<form><div class="form-grid">
        <div class="field full"><label>Nombre</label><input name="nombre" value="${esc(x.nombre || '')}" placeholder="Se completa solo si lo dejás vacío"></div>
        <div class="field"><label>Qué se mide</label><select name="metrica">${Object.entries(Logic.RANK_METRICAS).map(([k, m]) => `<option value="${k}" ${x.metrica === k ? 'selected' : ''}>${m.t}</option>`).join('')}</select></div>
        <div class="field"><label>Período</label><select name="periodo">${Object.entries(Logic.RANK_PERIODOS).map(([k, t]) => `<option value="${k}" ${x.periodo === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
        <div class="field full"><label>Quiénes entran</label><select name="equipoId"><option value="">Todo el club</option>${Logic.equipos().map((q) => `<option value="${q.id}" ${x.equipoId === q.id ? 'selected' : ''}>${esc(q.nombre)}</option>`).join('')}</select></div>
        <div class="field full"><label class="check"><input type="checkbox" name="visible" ${x.visible ? 'checked' : ''}> Visible para los deportistas</label></div>
      </div><div class="row gap end">${rk ? `<button type="button" class="btn danger" data-del>${ICON.trash}</button><span class="grow"></span>` : ''}<button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary">Guardar</button></div></form>`,
      onMount: (el, close) => {
        const del = $('[data-del]', el);
        if (del) del.onclick = async () => { if (await U.confirmar(`¿Borrar el ranking "${rk.nombre}"?`, { ok: 'Borrar', peligro: true })) { DB.del('rankings', rk.id); close(); ok(); } };
        $('form', el).onsubmit = (ev) => {
          ev.preventDefault();
          const f = U.formData(ev.target);
          const nombre = f.nombre.trim() || `${Logic.RANK_METRICAS[f.metrica].t} · ${Logic.RANK_PERIODOS[f.periodo].toLowerCase()}`;
          DB.put('rankings', { orden: Logic.rankingsLista().length + 1, ...x, ...f, nombre });
          close(); U.toast('Ranking guardado', 'ok'); ok();
        };
      },
    });
  }
})();
