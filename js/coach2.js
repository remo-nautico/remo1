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
    testSel: '',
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
          <div class="grow"><div class="row gap-s"><b>${esc(b ? b.nombre : r ? r.nombre : 'General')}</b>${i.resuelta ? '<span class="tag green">Resuelta</span>' : '<span class="tag red">Abierta</span>'}${i.pideFuera && !i.resuelta ? ' <span class="tag amber">Pide dejarlo fuera de servicio</span>' : ''}</div>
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
        <label class="check mb"><input type="checkbox" name="fuera"> ${DB.session.rol === 'entrenador' ? 'Dejarlo fuera de servicio hasta que se arregle' : 'Pedir que quede fuera de servicio hasta que se arregle'}</label>
        <div class="row gap end"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn solid-danger">Reportar</button></div></form>`,
      onMount: (el, close) => {
        $('form', el).onsubmit = (ev) => {
          ev.preventDefault();
          const f = U.formData(ev.target);
          const [k, id] = (f.obj || ':').split(':');
          DB.put('incidencias', { barcoId: k === 'b' ? id : null, remoId: k === 'r' ? id : null, texto: f.texto, fecha: U.hoy(), autorId: DB.session.userId, autorNombre: DB.session.nombre, resuelta: false, pideFuera: !!f.fuera && DB.session.rol !== 'entrenador' });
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
          st.evTemporada = f.fecha.slice(0, 4); // si es del año que viene, que se vea al guardar
          close(); U.toast('Evento guardado', 'ok'); ok();
        };
      },
    });
  }
  function convocatoriaModal(ev, ok) {
    const eqs = Logic.equipos().filter((q) => !ev.equipos || !ev.equipos.length || ev.equipos.includes(q.id));
    const sel = new Set(ev.convocados || []);
    const grupos = eqs.map((q) => ({ id: q.id, nombre: q.nombre, color: q.color, deps: Logic.deportistasDe(q.id) }));
    // Los que no están en esos equipos: sin equipo (si es de todo el club) o ya convocados de otro equipo
    const vistos = new Set(grupos.flatMap((g) => g.deps.map((d) => d.id)));
    const resto = Logic.activos().filter((d) => !vistos.has(d.id) && (sel.has(d.id) || !ev.equipos || !ev.equipos.length)).sort((a, b) => a.nombre.localeCompare(b.nombre));
    if (resto.length) grupos.push({ id: 'otros', nombre: ev.equipos && ev.equipos.length ? 'De otros equipos' : 'Sin equipo', color: 'var(--muted)', deps: resto });
    U.modal({
      titulo: 'Convocatoria', sub: ev.nombre, ancho: 560,
      html: `<form>${grupos.map((q) => `<div class="row between mt mb-s"><span class="row gap-s"><span class="dot round" style="background:${q.color}"></span><b>${esc(q.nombre)}</b></span><button type="button" class="link small" data-todos="${q.id}">Marcar todos</button></div>
        <div class="card tight">${q.deps.map((d) => `<label class="check" style="padding:5px 0"><input type="checkbox" name="c" data-multi value="${d.id}" data-eq="${q.id}" ${sel.has(d.id) ? 'checked' : ''}> ${esc(d.nombre)}</label>`).join('') || '<span class="small muted">Sin deportistas</span>'}</div>`).join('')}
        <div class="row gap end mt"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary">Guardar convocatoria</button></div></form>`,
      onMount: (el, close) => {
        // Quien está en dos equipos aparece dos veces: las dos marcas van juntas
        const igualar = (c) => $$('[name=c]', el).forEach((x) => { if (x.value === c.value) x.checked = c.checked; });
        U.on(el, 'click', '[data-todos]', (e, b) => $$(`[data-eq="${b.dataset.todos}"]`, el).forEach((c) => { c.checked = true; igualar(c); }));
        el.addEventListener('change', (e) => { if (e.target.name === 'c') igualar(e.target); });
        $('form', el).onsubmit = (e) => { e.preventDefault(); const cs = [...new Set(U.formData(e.target).c || [])]; DB.put('eventos', { ...ev, convocados: cs }); close(); U.toast(`${cs.length} convocado${cs.length === 1 ? '' : 's'}`, 'ok'); ok(); };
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
  // Administración: todos los usuarios con su rol, y los accesos a la configuración (solo el usuario admin)
  const ROLES = { deportista: 'Atleta', entrenador: 'Entrenador', jefe: 'Jefe' };
  V.admin = (host) => {
    const main = vista(host);
    const f = st.adm = st.adm || { q: '', rol: 'todos' };
    const rolDe = (m) => (Logic.esAdmin(m.id) ? 'admin' : m.rol === 'entrenador' && Logic.esJefe(m.id) ? 'jefe' : m.rol);
    const cuentas = DB.miembros().map((m) => ({ ...m, r: rolDe(m), dep: DB.get('deportistas', m.id) }));
    const con = new Set(cuentas.map((m) => m.id));
    const todos = [...cuentas, ...Logic.activos().filter((d) => !con.has(d.id)).map((d) => ({ id: d.id, nombre: d.nombre, r: 'deportista', dep: d, sin: true }))];
    const PESO = { pendiente: 0, admin: 1, jefe: 2, entrenador: 3, deportista: 4 };
    todos.sort((x, y) => PESO[x.r] - PESO[y.r] || x.nombre.localeCompare(y.nombre));
    const n = (r) => todos.filter((x) => x.r === r).length;
    const filtros = [['todos', 'Todos', todos.length], ['deportista', 'Atletas', n('deportista')], ['entrenador', 'Entrenadores', n('entrenador')], ['jefe', 'Jefes', n('jefe')], ['pendiente', 'Esperando', n('pendiente')]];
    const fila = (x) => {
      const eqs = x.dep && x.r === 'deportista' ? Logic.nombresEquipos(x.dep) || 'Sin equipo' : '';
      const c = x.sin ? 'sin cuenta' : cuentaDe(x.id).txt;
      return `<div class="list-item wrap adm-fila" data-adm="${esc(x.id)}"><span class="avatar ${x.r === 'jefe' ? 'jefe' : ''}">${U.iniciales(x.nombre)}</span>
        <div class="grow" style="min-width:0;flex-basis:170px"><b>${x.r === 'deportista' ? `<a href="#/deportista/${esc(x.id)}">${esc(x.nombre)}</a>` : esc(x.nombre)}</b>${x.id === DB.session.userId ? ' <span class="tag green">Vos</span>' : ''}${x.r === 'pendiente' ? ' <span class="tag amber">Espera tu OK</span>' : ''}${x.r === 'deportista' && x.dep && x.dep.retirado ? ' <span class="tag">Antiguo</span>' : ''}
          <div class="xs muted" style="overflow-wrap:anywhere">${esc([c, eqs].filter(Boolean).join(' · '))}</div></div>
        ${x.r === 'admin' ? '<span class="tag cyan">Administrador</span>' : x.sin ? '<span class="tag">Atleta</span>' : `<select class="input adm-rol" data-rol="${esc(x.id)}" aria-label="Rol de ${esc(x.nombre)}">${x.r === 'pendiente' ? '<option value="" selected disabled>Elegir rol…</option>' : ''}${Object.entries(ROLES).map(([v, t]) => `<option value="${v}" ${x.r === v ? 'selected' : ''}>${t}</option>`).join('')}</select>
        ${x.r !== 'deportista' ? `<button class="btn sm danger" data-sacar="${esc(x.id)}">${x.r === 'pendiente' ? 'Rechazar' : 'Quitar'}</button>` : ''}`}</div>`;
    };
    const cfg = (href, ic, t, d) => `<a class="list-item adm-cfg" href="${href}">${ic}<div class="grow"><b>${t}</b><div class="xs muted">${d}</div></div><span class="dim">›</span></a>`;
    main.innerHTML = `<div class="page-head"><div><div class="eyebrow">${esc(DB.club.nombre)}</div><h1>Administración</h1><div class="sub">${n('deportista')} atletas · ${n('entrenador') + n('jefe')} en el cuerpo técnico</div></div></div>
      <div class="eyebrow mb-s">Usuarios y roles</div>
      <input class="input mb-s" data-q type="search" placeholder="Buscar por nombre, usuario o equipo…" value="${esc(f.q)}" autocomplete="off">
      <div class="chips-scroll mb"><div class="pills sueltas">${filtros.map(([v, t, c]) => `<button class="pill ${f.rol === v ? 'on solid' : ''}" data-fr="${v}">${t} ${c}</button>`).join('')}</div></div>
      <div class="card flush list" data-lista></div>
      <div class="xs muted mt-s">El jefe puede hacer lo mismo que un entrenador. Si un atleta pasa a entrenador no se borra nada: su ficha queda en Antiguos remeros y vuelve si lo pasás de nuevo a atleta.</div>
      <div class="eyebrow mb-s mt-l">Configuración</div>
      <div class="card flush list">
        ${cfg('#/club', ICON.shield, 'Club', 'Equipos, zonas, récords, funciones, inteligencia artificial y copia de seguridad')}
        ${cfg('#/solicitudes', ICON.inbox, 'Solicitudes', 'Usuarios nuevos y equipo de cada uno')}
        ${cfg('#/remeros', ICON.users, 'Remeros del club', 'Fichas, equipos y antiguos remeros')}
      </div>`;
    const lista = $('[data-lista]', main);
    const pintar = () => {
      const q = limpio(f.q.trim());
      const l = todos.filter((x) => (f.rol === 'todos' || x.r === f.rol) && (!q || limpio(`${x.nombre} ${x.email || ''} ${x.dep ? Logic.nombresEquipos(x.dep) : ''}`).includes(q)));
      lista.innerHTML = l.map(fila).join('') || '<div class="list-item muted">No hay nadie con ese filtro.</div>';
    };
    pintar();
    $('[data-q]', main).oninput = (e) => { f.q = e.target.value; pintar(); };
    U.on(main, 'click', '[data-fr]', (e, b) => { f.rol = b.dataset.fr; U.$$('[data-fr]', main).forEach((x) => { x.classList.toggle('on', x === b); x.classList.toggle('solid', x === b); }); pintar(); });
    U.on(main, 'change', '[data-rol]', async (e, sel) => {
      const x = todos.find((y) => y.id === sel.dataset.rol), v = sel.value;
      const aviso = v === 'deportista' ? 'Va a ver solo la app de atletas.' : 'Va a poder ver y cambiar los datos de todo el club.';
      if (!(await U.confirmar(`¿${x.nombre} pasa a ser ${ROLES[v].toLowerCase()}? ${aviso}`, { ok: 'Cambiar rol' }))) return pintar();
      sel.disabled = true;
      try {
        await DB.cambiarRol(x.id, v === 'deportista' ? 'deportista' : 'entrenador');
        if (Logic.esJefe(x.id) !== (v === 'jefe')) Logic.ponerJefe(x.id, v === 'jefe');
        U.toast(`${x.nombre}: ${ROLES[v].toLowerCase()}`, 'ok');
      } catch (err) { U.toast(err.message, 'error'); }
      if ((location.hash || '') === '#/admin') Coach.rerender();
    });
    U.on(main, 'click', '[data-sacar]', async (e, b) => {
      const x = todos.find((y) => y.id === b.dataset.sacar);
      if (!(await U.confirmar(`¿${x.r === 'pendiente' ? 'Rechazar a' : 'Quitar del club a'} ${x.nombre}? Deja de poder entrar.`, { ok: x.r === 'pendiente' ? 'Rechazar' : 'Quitar', peligro: true }))) return;
      try {
        if (x.r === 'pendiente') await DB.rechazarSolicitud(x.id); else await DB.quitarMiembro(x.id);
        if (Logic.esJefe(x.id)) Logic.ponerJefe(x.id, false);
      } catch (err) { U.toast(err.message, 'error'); }
      Coach.rerender();
    });
  };
  const limpio = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  V.tecnico = (host) => {
    const main = vista(host);
    const manda = Logic.manejaRoles();
    const esJ = (x) => Logic.esJefe(x.id);
    const ents = DB.all('entrenadores').sort((a, b) => esJ(b) - esJ(a) || a.nombre.localeCompare(b.nombre)); // los jefes primero
    main.innerHTML = `<div class="page-head"><div><div class="eyebrow">${esc(DB.club.nombre)}</div><h1>Cuerpo técnico</h1><div class="sub">${ents.length} entrenador${ents.length !== 1 ? 'es' : ''}</div></div></div>
      <div class="card flush list">${ents.map((x) => `<div class="list-item wrap ${esJ(x) ? 'fila-jefe' : ''}"><span class="avatar ${esJ(x) ? 'jefe' : ''}">${U.iniciales(x.nombre)}</span><div class="grow" style="min-width:0;flex-basis:150px"><b>${esc(x.nombre)}</b>${esJ(x) ? ' <span class="tag jefe">Jefe</span>' : ''}${Logic.esAdmin(x.id) ? ' <span class="tag cyan">Administrador</span>' : ''}${x.id === DB.session.userId ? ' <span class="tag green">Vos</span>' : ''}<div class="xs muted">${esc(x.email || '')}</div></div>
        ${manda && !Logic.esAdmin(x.id) ? `<button class="btn sm" data-jefe="${x.id}">${esJ(x) ? 'Pasar a entrenador' : 'Hacer jefe'}</button>` : ''}
        ${manda && !Logic.esAdmin(x.id) && x.id !== DB.session.userId ? `<button class="btn sm danger" data-quitar="${x.id}">Quitar</button>` : ''}</div>`).join('')}</div>
      <div class="card mt"><div class="eyebrow">Sumar un entrenador</div><p class="small muted">Pasale el código del club <b class="mono green">${esc(DB.club.codigo || '—')}</b>. Al registrarse elige "Soy entrenador/a" y te aparece en <a href="#/solicitudes">Solicitudes</a> para aprobarlo.</p>${manda ? '' : '<p class="small muted">Los roles los maneja el administrador del club.</p>'}</div>`;
    U.on(main, 'click', '[data-jefe]', (e, b) => {
      const x = DB.get('entrenadores', b.dataset.jefe); if (!x) return;
      const si = !esJ(x);
      Logic.ponerJefe(x.id, si);
      U.toast(`${x.nombre} ${si ? 'ahora es jefe' : 'vuelve a ser entrenador/a'}`, 'ok');
      Coach.rerender();
    });
    U.on(main, 'click', '[data-quitar]', async (e, b) => {
      if (!(await U.confirmar('¿Quitar a este entrenador del club?', { ok: 'Quitar', peligro: true }))) return;
      try { await DB.quitarMiembro(b.dataset.quitar); if (Logic.esJefe(b.dataset.quitar)) Logic.ponerJefe(b.dataset.quitar, false); V.tecnico(host); } catch (err) { U.toast(err.message, 'error'); }
    });
  };

  V.solicitudes = (host) => {
    const main = vista(host);
    const sols = DB.all('solicitudes');
    const manda = Logic.manejaRoles();
    const nuevos = DB.nuevosUsuarios();
    const eqs = Logic.equipos();
    const optsEq = (sel) => `<option value="">Sin equipo</option>${eqs.map((q) => `<option value="${q.id}" ${sel === q.id ? 'selected' : ''}>${esc(q.nombre)}</option>`).join('')}`;
    main.innerHTML = `<div class="page-head"><div><div class="eyebrow">${esc(DB.club.nombre)}</div><h1>Solicitudes</h1><div class="sub">Usuarios nuevos que se crearon su cuenta y entrenadores que esperan tu OK.</div></div></div>
      <div class="eyebrow mb">Usuarios nuevos · últimos 30 días${nuevos.length ? ` (${nuevos.length})` : ''}</div>
      ${nuevos.length ? `<div class="col gap">${nuevos.map((n) => { const nr = Logic.resultadosDep(n.id).length; return `<div class="card"><div class="row gap wrap">
        <span class="avatar lg">${U.iniciales(n.nombre)}</span>
        <div class="grow" style="min-width:0;flex:1 1 220px"><b>${esc(n.nombre)}</b><div class="xs muted ellipsis">✉ ${esc(n.email || '—')} · se registró ${esc(U.cuando(n.fecha.slice(0, 10)))}</div>
          <div class="mt-s"><span class="tag green">Ya entra como deportista</span>${nr ? ` <span class="tag">${nr} entrenamiento${nr === 1 ? '' : 's'}</span>` : ''}</div></div>
        <select class="input" data-neq="${n.id}" style="width:auto" aria-label="Equipo">${optsEq(Logic.equiposDe(n.ficha)[0] || '')}</select>
        <button class="btn primary" data-nok="${n.id}">Listo</button>
        <button class="btn" data-nvinc="${n.id}">${ICON.users} Vincular con su cuenta vieja</button>
        <button class="btn danger" data-nquitar="${n.id}">Quitar</button>
      </div></div>`; }).join('')}</div>
      <div class="xs muted mt-s">«Listo» le asigna el equipo elegido y lo saca de esta lista. Si ya tenía una cuenta armada por vos, «Vincular» le pasa todos sus datos.</div>` : '<div class="empty">No hay usuarios nuevos para revisar.</div>'}
      <div class="eyebrow mb mt">Entrenadores por aprobar</div>
      ${sols.length ? `<div class="col gap">${sols.map((s) => { const ent = s.rolPedido === 'entrenador'; return `<div class="card"><div class="row gap wrap">
        <span class="avatar lg">${U.iniciales(s.nombre)}</span>
        <div class="grow"><b>${esc(s.nombre)}</b><div class="xs muted">${esc(s.email || '')} · ${s.fecha ? U.fechaMedia(s.fecha) : ''}</div><div class="mt-s"><span class="tag ${ent ? 'amber' : 'green'}">Pide entrar como ${(s.email || '').toLowerCase() === DB.emailAdmin() ? 'administrador' : ent ? 'entrenador/a' : 'deportista'}</span></div></div>
        ${!manda && ent ? '<span class="small muted">Lo aprueba el administrador</span>' : `<select class="input" data-eq="${s.id}" style="width:auto">${eqs.map((q) => `<option value="${q.id}">${esc(q.nombre)}</option>`).join('')}</select>
        <button class="btn primary" data-ok="${s.id}" data-rol="${ent ? 'entrenador' : 'deportista'}">Aprobar como ${ent ? 'entrenador/a' : 'deportista'}</button>
        ${manda ? `<button class="btn" data-ok="${s.id}" data-rol="${ent ? 'deportista' : 'entrenador'}">Como ${ent ? 'deportista' : 'entrenador/a'}</button>` : ''}
        <button class="btn danger" data-no="${s.id}">Rechazar</button>`}
      </div></div>`; }).join('')}</div>` : `<div class="empty">No hay entrenadores esperando.<div class="small mt-s">Código del club para registrarse: <b class="mono green">${esc(DB.club.codigo || '—')}</b></div></div>`}`;
    const re = () => Coach.rerender();
    U.on(main, 'click', '[data-nok]', (e, b) => {
      const id = b.dataset.nok, d = DB.get('deportistas', id); if (!d) return;
      const eq = $(`[data-neq="${id}"]`, main).value;
      DB.put('deportistas', { ...Logic.conEquipos(d, eq ? [...new Set([eq, ...Logic.equiposDe(d)])] : Logic.equiposDe(d)), revisado: true });
      U.toast(eq ? `${d.nombre} quedó en ${Logic.equipo(eq).nombre}` : 'Listo', 'ok'); re();
    });
    U.on(main, 'click', '[data-nvinc]', (e, b) => vincularModal({ destino: b.dataset.nvinc }, (nueva) => {
      const d = DB.get('deportistas', nueva); if (d) DB.put('deportistas', { ...d, revisado: true });
      location.hash = '#/deportista/' + nueva;
    }));
    U.on(main, 'click', '[data-nquitar]', async (e, b) => {
      const d = DB.get('deportistas', b.dataset.nquitar);
      if (!(await U.confirmar(`¿Quitar a ${d ? d.nombre : 'este usuario'} del club? Deja de poder entrar.`, { ok: 'Quitar', peligro: true }))) return;
      try { await DB.quitarMiembro(b.dataset.nquitar); re(); } catch (err) { U.toast(err.message, 'error'); }
    });
    U.on(main, 'click', '[data-ok]', async (e, b) => {
      try { await DB.aprobarSolicitud(b.dataset.ok, b.dataset.rol, $(`[data-eq="${b.dataset.ok}"]`, main).value); U.toast('Aprobado', 'ok'); re(); } catch (err) { U.toast(err.message, 'error'); }
    });
    U.on(main, 'click', '[data-no]', async (e, b) => {
      if (!(await U.confirmar('¿Rechazar la solicitud?', { ok: 'Rechazar', peligro: true }))) return;
      try { await DB.rechazarSolicitud(b.dataset.no); re(); } catch (err) { U.toast(err.message, 'error'); }
    });
  };

  V.club = (host) => {
    const main = vista(host);
    U.on(main, 'click', '[data-funcion]', (e, b) => {
      const k = b.dataset.funcion;
      const on = !Logic.funcion(k);
      DB.put('ajustes', { ...(DB.get('ajustes', 'funciones') || {}), id: 'funciones', [k]: on });
      U.toast(`${Logic.FUNCIONES[k].nombre}: ${on ? 'activada' : 'apagada'}`, 'ok');
      V.club(host);
    });
    const eqs = Logic.equipos();
    main.innerHTML = `<div class="page-head"><div><div class="eyebrow">Ajustes</div><h1>Club</h1></div></div>
      <div class="grid2">
        <div class="card"><div class="eyebrow mb">Datos del club</div>
          <div class="field"><label>Nombre</label><b>${esc(DB.club.nombre || '')}</b></div>
          <div class="field"><label>Código para unirse</label><div class="row gap"><input class="input mono" readonly value="${esc(DB.club.codigo || '')}" style="font-size:18px;letter-spacing:.2em;color:var(--green)"><button type="button" class="btn" data-copiar>Copiar</button></div><div class="hint">Deportistas y entrenadores lo usan al registrarse. Después los aprobás en Solicitudes.</div></div></div>
        <div class="card"><div class="row gap-s mb"><span class="green">${ICON.sparkle}</span><span class="eyebrow">Inteligencia artificial · Gemini</span></div>
          <p class="small muted" style="margin-top:0">Los deportistas cargan entrenamientos <b>sacándole una foto</b> a la pantalla del ergómetro o del cuenta remadas. La clave de Gemini se guarda en Supabase como secreto (<span class="mono">GEMINI_API_KEY</span>): ningún usuario la puede ver, ni siquiera desde la app. Cómo configurarla: README → <i>Foto + IA</i>.</p>
          <div class="row gap wrap"><button type="button" class="btn" data-ia-probar>Comprobar</button><button type="button" class="btn ghost" data-ia-clave>${Gemini.tieneClave() ? 'Cambiar clave temporal' : 'Usar clave temporal'}</button><span data-ia-estado class="small muted">Tocá Comprobar para ver si está lista.</span></div>
          <div class="mt mb">${UsoIA.html()}</div>
          <div class="xs muted mt-s">¿Todavía no podés entrar a Supabase? Con <b>clave temporal</b> pegás una clave de Gemini que queda guardada solo en este dispositivo. Cada deportista que quiera usar fotos antes de que esté la función la carga en su celular la primera vez.</div></div>
      </div>
      <div class="card mt"><div class="eyebrow mb">Funciones para los deportistas</div>
        <p class="small muted" style="margin-top:0">Lo que está apagado no les aparece (o les aparece como “todavía no disponible”). Prendelo cuando quieras que lo usen.</p>
        <div class="col gap-s">${Object.entries(Logic.FUNCIONES).map(([k, f]) => `<div class="row gap wrap func-fila"><div class="grow" style="min-width:0"><b>${f.nombre}</b><div class="xs muted">${f.txt}</div></div><button type="button" class="btn sm ${Logic.funcion(k) ? 'primary' : ''}" data-funcion="${k}" aria-pressed="${Logic.funcion(k)}">${Logic.funcion(k) ? 'Activada' : 'Apagada'}</button></div>`).join('')}</div></div>
      <div class="card mt"><div class="eyebrow mb">Zonas de entrenamiento · paladas por minuto</div>
        <p class="small muted" style="margin-top:0">La zona de cada trabajo (Z1 a Z6) la elegís vos <b>al programar el entreno</b> o en la plantilla. Si un trabajo no tiene zona elegida (por ejemplo, una sesión libre), la app la detecta sola con estos rangos de paladas (spm), el título ("a 20", "UT1", "Z3") o la distancia. Cambiar los rangos no toca las zonas que elegiste a mano.</p>
        <form data-f="zonas"><div class="zonas-grid">${Logic.ZONAS.map((k) => { const c = Logic.CATEGORIAS[k], z = Logic.zonasConfig()[k]; return `<div class="zona-fila"><span class="cat-tag" style="--c:${c.color}">${c.nombre}</span><span class="small muted grow">${c.desc}</span>
          <input class="input mono" type="number" inputmode="numeric" min="10" max="60" name="${k}_min" value="${z.min}" aria-label="${c.nombre} desde"><span class="muted">a</span><input class="input mono" type="number" inputmode="numeric" min="10" max="60" name="${k}_max" value="${z.max}" aria-label="${c.nombre} hasta"><span class="xs muted">spm</span></div>`; }).join('')}</div>
        <div class="row gap mt"><button class="btn primary">Guardar zonas</button><button type="button" class="btn ghost" data-zonas-def>Volver a los valores de fábrica</button></div></form>
        <div class="xs muted mt-s" data-zonas-estado></div></div>
      ${Prono.tablaHTML()}
      <div class="card flush list mt">${App.temaHTML()}${Metas.instalarHTML()}</div>
      <div class="card mt"><div class="eyebrow mb">Copia de seguridad</div>
        <p class="small muted" style="margin-top:0">Baja un archivo con <b>todo lo del club</b>: deportistas, equipos, entrenos, resultados, barcos, eventos y miembros. Guardalo en la compu o en Drive de vez en cuando.</p>
        <button type="button" class="btn" data-copia>${ICON.download || ''} Descargar copia</button></div>
      ${Ejemplos.html()}
      <div class="card mt"><div class="eyebrow mb">Recalcular datos</div>
        <p class="small muted" style="margin-top:0">Vuelve a calcular <b>todos los trabajos del club</b>: los totales (metros, tiempo, /500, vatios, paladas y pulso) desde sus series, y la zona automática de cada uno (Z1 a Z6) con los rangos de paladas de arriba. Antes de guardar te muestra qué va a cambiar.</p>
        <div class="row gap wrap"><button type="button" class="btn primary" data-recalcular>${ICON.calc} Recalcular todo</button></div>
        <div class="xs muted mt-s" data-recalc-estado></div></div>
      <div class="sect-title"><div><span class="eyebrow">Equipos</span> <span class="muted small">${eqs.length}</span></div><button class="btn sm" data-eq-nuevo>${ICON.plus} Nuevo equipo</button></div>
      <div class="card flush list">${eqs.map((q) => `<div class="list-item"><span class="dot round" style="background:${q.color};width:12px;height:12px"></span><div class="grow"><b>${esc(q.nombre)}</b><div class="xs muted">${Logic.deportistasDe(q.id).length} deportistas</div></div><button class="btn sm" data-eq="${q.id}">Editar</button></div>`).join('') || '<div class="list-item muted">Todavía no hay equipos.</div>'}</div>`;
    $('[data-copia]', main).onclick = () => {
      const c = DB.copia();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(c)], { type: 'application/json' }));
      a.download = `remo-copia-${U.hoy()}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      U.toast(`Copia descargada: ${c.registros.length} registros`, 'ok');
    };
    Prono.montarTabla(main);
    Ejemplos.montar(main);
    $('[data-ia-probar]', main).onclick = async (e) => {
      const b = e.currentTarget, out = $('[data-ia-estado]', main);
      b.disabled = true; out.className = 'small muted'; out.textContent = 'Comprobando…';
      const r = await Gemini.estado();
      b.disabled = false;
      out.innerHTML = r.ok
        ? (r.configurada ? (r.temporal ? '<span class="tag amber">Lista con clave temporal</span> <span class="xs muted">Solo en este dispositivo.</span>' : '<span class="tag green">Lista</span>') : '<span class="tag amber">Falta la clave</span> <span class="xs muted">Cargá el secreto GEMINI_API_KEY en Supabase.</span>')
        : `<span class="tag amber">No disponible</span> <span class="xs muted">${esc(r.motivo)}${r.sinFuncion ? ' Mientras tanto podés usar una clave temporal.' : ''}</span>`;
    };
    $('[data-ia-clave]', main).onclick = async () => { const ok = await Gemini.pedirClave(); Coach.rerender(); if (ok) setTimeout(() => { const b = document.querySelector('[data-ia-probar]'); if (b) b.click(); }, 50); };
    $('[data-f=zonas]', main).onsubmit = (e) => {
      e.preventDefault();
      const f = U.formData(e.target);
      const rangos = {};
      for (const k of Logic.ZONAS) {
        const min = Number(f[k + '_min']), max = Number(f[k + '_max']);
        if (!min || !max || min > max) { U.toast(`Revisá el rango de ${Logic.CATEGORIAS[k].nombre}: "desde" tiene que ser menor o igual que "hasta".`, 'error'); return; }
        rangos[k] = { min, max };
      }
      const orden = Logic.ZONAS;
      for (let i = 1; i < orden.length; i++) {
        if (rangos[orden[i]].min <= rangos[orden[i - 1]].max) { U.toast(`Los rangos de ${Logic.CATEGORIAS[orden[i - 1]].nombre} y ${Logic.CATEGORIAS[orden[i]].nombre} se pisan.`, 'error'); return; }
      }
      aplicarZonas(rangos, e.target.querySelector('button.primary'));
    };
    U.on(main, 'click', '[data-zonas-def]', (e, boton) => {
      const form = $('[data-f=zonas]', main);
      for (const k of Logic.ZONAS) { form[k + '_min'].value = Logic.ZONAS_DEF[k].min; form[k + '_max'].value = Logic.ZONAS_DEF[k].max; }
      aplicarZonas(Logic.ZONAS_DEF, boton);
    });
    const estadoRec = $('[data-recalc-estado]', main);
    const estadoZonas = $('[data-zonas-estado]', main);
    const conteoZonas = () => {
      const c = { ...Object.fromEntries(Logic.ZONAS.map((k) => [k, 0])), sin: 0 };
      DB.all('resultados').forEach((r) => { c[Logic.categoriaDe(r) || 'sin']++; });
      return c;
    };
    const nombreZona = (k) => (k === 'sin' ? 'Sin zona (gimnasio, etc.)' : `${Logic.CATEGORIAS[k].nombre} · ${Logic.CATEGORIAS[k].desc}`);
    // Zonas antes → después, con lo que sumó o restó cada una
    const tablaZonas = (antes, despues) => `<div class="small mt-s" style="max-width:420px">${Object.keys(antes).filter((k) => antes[k] || despues[k]).map((k) => {
      const d = despues[k] - antes[k];
      return `<div class="row between" style="padding:3px 0"><span>${nombreZona(k)}</span><span class="mono">${antes[k]} → <b>${despues[k]}</b>${d ? ` <span class="${d > 0 ? 'green' : 'red'}">(${d > 0 ? '+' : ''}${d})</span>` : ''}</span></div>`;
    }).join('')}</div>`;
    // Guarda los rangos nuevos: cambian solo los trabajos que no tienen la zona elegida a mano
    const aplicarZonas = async (rangos, boton) => {
      if (boton) boton.disabled = true;
      const antes = conteoZonas();
      const porZona = new Map(DB.all('resultados').map((r) => [r.id, Logic.categoriaDe(r)]));
      try {
        DB.put('ajustes', { id: 'zonas', version: 6, rangos });
        const despues = conteoZonas();
        const cambiaron = DB.all('resultados').filter((r) => porZona.get(r.id) !== Logic.categoriaDe(r)).length;
        estadoZonas.innerHTML = `<div class="small mt-s"><b>Zonas guardadas.</b> ${cambiaron ? `${cambiaron} de ${porZona.size} trabajos cambiaron de zona.` : `Ningún trabajo cambió de zona (${porZona.size} revisados).`}</div>${tablaZonas(antes, despues)}`;
        U.toast('Zonas guardadas', 'ok');
      } catch (err) { estadoZonas.textContent = ''; U.toast('No se pudo guardar: ' + err.message, 'error'); }
      if (boton) boton.disabled = false;
    };
    U.on(main, 'click', '[data-recalcular]', (e, boton) => {
      const total = DB.all('resultados').length;
      const cambios = Logic.recalcularTodos();
      const manuales = Logic.conCategoriaManual();
      const ents = DB.where('entrenos', (x) => x.categoria);
      const pls = DB.where('plantillas', (x) => x.categoria);
      const z = Logic.zonasConfig();
      U.modal({
        titulo: 'Recalcular todo', sub: `${total} trabajos del club`, ancho: 520,
        html: `<form>
          <div class="list mb">
            <div class="list-item"><div class="grow"><b>Totales</b><div class="xs muted">${cambios.length ? `${cambios.length} trabajos tienen totales distintos a lo que dan sus series y se van a corregir.` : 'Todos los totales están bien.'}</div></div><span class="tag ${cambios.length ? 'amber' : 'green'}">${cambios.length || 'OK'}</span></div>
            <div class="list-item"><div class="grow"><b>Zonas</b><div class="xs muted">Los que no tienen zona elegida se clasifican con: ${Logic.ZONAS.map((k) => `${Logic.CATEGORIAS[k].nombre} ${z[k].min}–${z[k].max}`).join(' · ')} spm.</div></div></div>
          </div>
          ${manuales.length ? `<label class="check mb"><input type="checkbox" name="manuales"> Volver a automática los <b>${manuales.length}</b> trabajos con la zona elegida a mano</label>` : ''}
          ${ents.length || pls.length ? `<label class="check mb"><input type="checkbox" name="fijas"> Quitar la zona elegida de ${[ents.length ? `<b>${ents.length}</b> entrenos programados` : '', pls.length ? `<b>${pls.length}</b> plantillas` : ''].filter(Boolean).join(' y ')}</label>` : ''}
          <div class="xs muted mb">Si dejás algo sin marcar, esos trabajos mantienen la zona que se eligió a mano.</div>
          <div class="row gap end"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary">Recalcular</button></div></form>`,
        onMount: (el, close) => {
          U.$('form', el).onsubmit = async (ev) => {
            ev.preventDefault();
            const f = U.formData(ev.target);
            close();
            boton.disabled = true;
            const antes = conteoZonas();
            try {
              // Totales y zonas elegidas a mano de los resultados, en una sola pasada
              const porId = new Map(cambios.map((r) => [r.id, r]));
              if (f.manuales) manuales.forEach((r) => porId.set(r.id, { ...(porId.get(r.id) || r), categoria: null }));
              const lista = [...porId.values()];
              if (lista.length) await DB.guardarLote('resultados', lista, (n, t) => { estadoRec.textContent = `Guardando trabajos ${n} de ${t}…`; });
              if (f.fijas) {
                if (ents.length) await DB.guardarLote('entrenos', ents.map((x) => ({ ...x, categoria: null })));
                if (pls.length) await DB.guardarLote('plantillas', pls.map((x) => ({ ...x, categoria: null })));
              }
              estadoRec.innerHTML = `<div class="small mt-s"><b>Listo.</b> ${cambios.length ? `Se corrigieron los totales de ${cambios.length} trabajos.` : 'Los totales ya estaban bien.'}</div>${tablaZonas(antes, conteoZonas())}`;
              U.toast('Recalculado', 'ok');
            } catch (err) { estadoRec.textContent = ''; U.toast('No se pudo guardar: ' + err.message, 'error'); }
            boton.disabled = false;
          };
        },
      });
    });
    U.on(main, 'click', '[data-copiar]', () => { const cod = DB.club.codigo || ''; (navigator.clipboard ? navigator.clipboard.writeText(cod) : Promise.reject()).then(() => U.toast('Código copiado', 'ok'), () => U.toast(`No se pudo copiar. El código es ${cod}`, 'error')); });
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
      const p = U.leerTiempo(g('parcial'));
      o('w1', p ? U.vatiosDeParcial(p) : '—'); o('t2k', p ? U.fmtTiempo(p * 4) : '—'); o('km', p ? U.fmtTiempo(p * 2) : '—');
      const w = Number(g('vatios')); const pe = Number(String(g('peso')).replace(',', '.'));
      const p2 = w ? U.parcialDeVatios(w) : null;
      o('p2', p2 ? U.fmtTiempo(p2) : '—'); o('t2k2', p2 ? U.fmtTiempo(p2 * 4) : '—'); o('wkg', w && pe ? (w / pe).toFixed(2) : '—');
      const dm = U.leerMetros(g('dm')), dt = U.leerTiempo(g('dt'));
      const p3 = dm && dt ? U.parcialDe(dm, dt) : null;
      o('p3', p3 ? U.fmtTiempo(p3) : '—'); o('w3', p3 ? U.vatiosDeParcial(p3) : '—'); o('kmh', dm && dt ? ((dm / dt) * 3.6).toFixed(1) : '—');
      const op = U.leerTiempo(g('op')), om = U.leerMetros(g('om'));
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
  // Cantidad de trabajos anotados en los últimos días
  const sesionesDias = (depId, dias = 30) => { const desde = U.addDias(U.hoy(), -dias); return Logic.resultadosDep(depId).filter((r) => r.fecha >= desde).length; };
  function edad(n) { if (!n) return null; const d = U.parse(n), h = new Date(); let e = h.getFullYear() - d.getFullYear(); if (h < new Date(h.getFullYear(), d.getMonth(), d.getDate())) e--; return e; }

  V.equipo_deportistas = (host, eq) => {
    const main = vista(host);
    const deps = Logic.deportistasDe(eq.id);
    main.innerHTML = cabeceraEquipo(eq, 'Deportistas', `${deps.length} deportistas`, `<button class="btn" data-csv>${ICON.download} Excel</button><button class="btn" data-integrantes>${ICON.users} Cambiar integrantes</button><button class="btn primary upper" data-nuevo>${ICON.plus} Añadir</button>`) +
      (deps.length ? `<div class="table-wrap"><table class="t"><thead><tr><th>Nombre</th><th>Edad</th><th class="r">Peso</th><th class="r">Sesiones 30 d</th><th class="r">Mejor 2000 m</th><th class="r">Mejor /500</th><th class="r">Metros mes</th><th class="r">Últ. sesión</th></tr></thead><tbody>
      ${deps.map((d) => {
        const m = Logic.mejores(d.id); const n30 = sesionesDias(d.id); const ult = Logic.resultadosDep(d.id).slice(-1)[0];
        return `<tr class="click" data-dep="${d.id}"><td><div class="row gap"><span class="avatar">${U.iniciales(d.nombre)}</span><div style="min-width:0"><b>${esc(d.nombre)}</b>${cuentaHTML(d.id)}</div></div></td><td>${edad(d.nacimiento) ?? '—'}</td><td class="r num">${d.peso ? d.peso + ' kg' : '—'}</td>
          <td class="r num ${n30 ? '' : 'dim'}">${n30 || '—'}</td>
          <td class="r num">${m.mejor2000 ? U.fmtTiempo(m.mejor2000) : '—'}</td><td class="r num">${m.mejorParcial ? U.fmtTiempo(m.mejorParcial) : '—'}</td><td class="r num">${U.fmtKm(Logic.metrosMes(d.id))}</td><td class="r small muted">${ult ? U.cuando(ult.fecha) : '—'}</td></tr>`;
      }).join('')}</tbody></table></div>` : '<div class="empty">Este equipo todavía no tiene deportistas. Aprobalos desde Solicitudes o añadilos a mano.</div>');
    U.on(main, 'click', '[data-dep]', (e, r) => { location.hash = '#/deportista/' + r.dataset.dep; });
    U.on(main, 'click', '[data-nuevo]', () => deportistaModal(null, eq.id, () => V.equipo_deportistas(host, eq)));
    U.on(main, 'click', '[data-integrantes]', () => integrantesModal(eq.id, () => V.equipo_deportistas(host, eq)));
    U.on(main, 'click', '[data-csv]', () => {
      U.descargarCSV(`deportistas-${eq.nombre}`, [['Nombre', 'Sexo', 'Nacimiento', 'Peso', 'Altura', 'Sesiones 30 d', 'Mejor 2000', 'Mejor /500', 'Metros mes'],
        ...deps.map((d) => { const m = Logic.mejores(d.id); return [d.nombre, d.sexo, d.nacimiento, d.peso, d.altura, sesionesDias(d.id), m.mejor2000 ? U.fmtTiempo(m.mejor2000) : '', m.mejorParcial ? U.fmtTiempo(m.mejorParcial) : '', Logic.metrosMes(d.id)]; })]);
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
          const todos = Logic.activos().sort((a, b) => a.nombre.localeCompare(b.nombre));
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
      </div><div class="row gap end">${d ? `<button type="button" class="btn danger" data-del>${ICON.trash} Quitar del club</button>${d.retirado ? '' : '<button type="button" class="btn ghost" data-retiro-m>Dejó el remo</button>'}<span class="grow"></span>` : ''}<button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary">Guardar</button></div></form>`,
      onMount: (el, close) => {
        const rm = $('[data-retiro-m]', el);
        if (rm) rm.onclick = () => { close(); retiroModal(d, ok); };
        const del = $('[data-del]', el);
        if (del) del.onclick = async () => {
          if (!(await U.confirmar(`¿Quitar a ${d.nombre}? Sus resultados se conservan pero deja de aparecer en el equipo.`, { ok: 'Quitar', peligro: true }))) return;
          try { await DB.quitarMiembro(d.id); } catch (err) {
            // Con cuenta propia hay que quitarlo en el servidor: si falló, sigue en el club
            if (DB.tieneCuenta(d.id)) { U.toast(err.message, 'error'); return; }
            DB.del('deportistas', d.id);
          }
          close(); location.hash = Logic.equipo(d.equipoId) ? '#/equipo/' + d.equipoId + '/deportistas' : '#/remeros';
        };
        $('form', el).onsubmit = (e) => {
          e.preventDefault();
          const f = U.formData(e.target);
          DB.put('deportistas', { ...Logic.conEquipos({ alta: U.hoy(), ...x, ...f }, f.equipos), peso: U.leerNum(f.peso) || null, altura: U.leerAltura(f.altura) });
          close(); U.toast('Guardado', 'ok'); ok();
        };
      },
    });
  }

  /* ---------- Dejó el remo: pasa a Antiguos remeros ---------- */
  const MOTIVOS_RETIRO = ['Estudio o trabajo', 'Se mudó', 'Lesión', 'Cambió de deporte', 'Cambió de club', 'Otro motivo'];
  const txtRetiro = (d) => `Dejó el remo${d.retiroFecha ? ' · ' + U.fechaMedia(d.retiroFecha) : ''}${d.retiroMotivo ? ' · ' + d.retiroMotivo : ''}`;
  function retiroModal(d, ok = () => {}) {
    if (d.retirado) {
      U.confirmar(`¿${d.nombre} vuelve a remar? Vuelve a la lista de remeros y a sus equipos (${Logic.nombresEquipos(d) || 'sin equipo'}).`, { ok: 'Volver a activo' }).then((si) => {
        if (!si) return;
        const { retirado, retiroFecha, retiroMotivo, retiroNota, retiroPorRol, ...resto } = d;
        DB.put('deportistas', { ...resto, retirado: false });
        U.toast(`${d.nombre} vuelve a estar activo`, 'ok'); ok();
      });
      return;
    }
    U.modal({
      titulo: `${d.nombre} dejó el remo`, sub: 'Pasa a la lista de Antiguos remeros', ancho: 480,
      html: `<form class="col gap">
        <div class="small muted">Deja de aparecer en los equipos, los entrenos, los pendientes y los rankings. <b>Su ficha y todos sus entrenamientos se conservan</b>, y lo podés volver a activar cuando quieras.</div>
        <div class="field"><label>Desde cuándo</label><input type="date" name="fecha" value="${U.hoy()}" max="${U.hoy()}"></div>
        <div class="field"><label>Motivo <span class="muted">(opcional)</span></label><select name="motivo"><option value="">—</option>${MOTIVOS_RETIRO.map((m) => `<option>${m}</option>`).join('')}</select></div>
        <div class="field"><label>Nota <span class="muted">(opcional)</span></label><input name="nota" maxlength="200" placeholder="Ej.: se fue a estudiar a Córdoba"></div>
        <div class="row gap end"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary">Pasar a antiguos</button></div>
      </form>`,
      onMount: (el, close) => {
        $('form', el).onsubmit = (e) => {
          e.preventDefault();
          const f = U.formData(e.target);
          DB.put('deportistas', { ...d, retirado: true, retiroFecha: f.fecha || U.hoy(), retiroMotivo: f.motivo || '', retiroNota: (f.nota || '').trim() });
          close(); U.toast(`${d.nombre} pasó a Antiguos remeros`, 'ok'); ok();
        };
      },
    });
  }
  Coach.retiroModal = retiroModal;

  /* ---------- Vincular cuentas: pasar los datos de una cuenta a otra ----------
     Sirve cuando un deportista se creó su propia cuenta y ya tenía una (la que armó el entrenador).
     Todo lo que apunta a la cuenta vieja (entrenamientos, ausencias, fotos, botes, convocatorias,
     avisos…) pasa a la nueva; la ficha se completa con los datos que le falten y la vieja se quita del club. */
  const COLS_VINCULO = ['resultados', 'asistencia', 'fotos', 'entrenos', 'tripulaciones', 'eventos', 'avisos', 'incidencias', 'ajustes', 'rankings', 'equipos', 'barcos', 'remos', 'plantillas'];
  const cambiarId = (v, a, b) => (typeof v === 'string' ? (v === a ? b : v)
    : Array.isArray(v) ? v.map((x) => cambiarId(x, a, b))
    : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, cambiarId(x, a, b)])) : v);
  function resumenVinculo(a) {
    const n = (col, f) => DB.where(col, f).length;
    return {
      res: n('resultados', (r) => r.deportistaId === a),
      aus: n('asistencia', (x) => x.deportistaId === a && x.tipo === 'ausente'),
      fotos: n('fotos', (x) => x.deportistaId === a),
      botes: n('entrenos', (e) => JSON.stringify(e.botes || []).includes(a)),
    };
  }
  async function transferirCuenta(a, b, nombre) {
    const viejo = DB.get('deportistas', a), nuevo = DB.get('deportistas', b) || { id: b };
    if (!viejo || a === b) return null;
    const cuenta = { movidos: 0, libres: 0 };
    COLS_VINCULO.forEach((col) => {
      DB.all(col).forEach((o) => {
        if (!JSON.stringify(o).includes(a)) return;
        const n = cambiarId(o, a, b);
        n.id = String(o.id).split(a).join(b);
        if (n.id !== o.id) {
          if (DB.get(col, n.id)) {
            // La cuenta nueva ya tiene lo mismo (ej. ya anotó ese entreno): el de la vieja queda como sesión libre
            if (col !== 'resultados') { DB.del(col, o.id); return; }
            n.id = U.uid('res_'); n.entrenoId = null; cuenta.libres++;
          }
          DB.del(col, o.id);
        }
        const { actualizado, ...limpio } = n;
        DB.put(col, limpio);
        cuenta.movidos++;
      });
    });
    // La ficha nueva se completa con lo que le falte de la vieja
    const vacio = (v) => v == null || v === '' || (Array.isArray(v) && !v.length);
    const ficha = { ...nuevo };
    ['sexo', 'nacimiento', 'peso', 'altura', 'objetivos'].forEach((k) => { if (vacio(ficha[k]) && !vacio(viejo[k])) ficha[k] = viejo[k]; });
    if (viejo.objetivos && viejo.objetivos.length && nuevo.objetivos && nuevo.objetivos.length) ficha.objetivos = [...nuevo.objetivos, ...viejo.objetivos];
    if (viejo.alta && (!ficha.alta || viejo.alta < ficha.alta)) ficha.alta = viejo.alta;
    // Los pesos de cada máquina: se juntan los dos historiales (si coincide el día, queda el de la cuenta nueva)
    if (viejo.pesos) {
      ficha.pesos = { ...(nuevo.pesos || {}) };
      Object.entries(viejo.pesos).forEach(([maq, h]) => {
        const suyos = ficha.pesos[maq] || [], dias = new Set(suyos.map((x) => x.f));
        ficha.pesos[maq] = [...(h || []).filter((x) => !dias.has(x.f)), ...suyos].sort((x, y) => x.f.localeCompare(y.f));
      });
    }
    ficha.tutorial = Math.max(viejo.tutorial || 0, nuevo.tutorial || 0) || undefined;
    const eqs = [...new Set([...Logic.equiposDe(nuevo), ...Logic.equiposDe(viejo)])];
    const { retirado, retiroFecha, retiroMotivo, retiroNota, ...sinRetiro } = ficha;
    DB.put('deportistas', { ...Logic.conEquipos({ ...sinRetiro, nombre: (nombre || '').trim() || viejo.nombre || nuevo.nombre }, eqs), vinculadoDe: a });
    // La cuenta vieja se quita del club (si tenía usuario, deja de poder entrar a este club)
    try { await DB.quitarMiembro(a); } catch (err) { DB.del('deportistas', a); }
    if (DB.get('deportistas', a)) DB.del('deportistas', a);
    return cuenta;
  }
  // opts: { origen, destino, alAprobar } → si falta uno, se elige en el modal
  function vincularModal(opts, ok = () => {}) {
    const deps = DB.all('deportistas').sort((x, y) => x.nombre.localeCompare(y.nombre));
    const sol = opts.destino && DB.get('solicitudes', opts.destino);
    const nombreDe = (id) => (DB.get('deportistas', id) || DB.get('solicitudes', id) || {}).nombre || '—';
    const opcion = (d) => `<option value="${d.id}">${esc(d.nombre)}${cuentaDe(d.id).txt ? ' — ' + esc(cuentaDe(d.id).sin ? 'sin cuenta' : cuentaDe(d.id).txt) : ''}${d.retirado ? ' (antiguo)' : ''}${Logic.nombresEquipos(d) ? ' · ' + esc(Logic.nombresEquipos(d)) : ''}</option>`;
    U.modal({
      titulo: 'Vincular cuentas', sub: 'Pasar todos los datos de una cuenta vieja a la nueva', ancho: 540,
      html: `<form class="col gap">
        <div class="small muted">Usalo cuando alguien <b>se creó su propia cuenta</b> y ya tenía una armada por vos. Sus entrenamientos, ausencias, fotos, botes y datos pasan a la cuenta nueva, y la vieja se quita del club.</div>
        <div class="field"><label>Cuenta vieja <span class="muted">(la que tiene los datos)</span></label>
          ${opts.origen ? `<div class="card tight"><b>${esc(nombreDe(opts.origen))}</b>${cuentaHTML(opts.origen)}</div>` : `<select name="origen" required><option value="">Elegí…</option>${deps.filter((d) => d.id !== opts.destino).map(opcion).join('')}</select>`}</div>
        <div class="muted" style="text-align:center">↓</div>
        <div class="field"><label>Cuenta nueva <span class="muted">(con la que entra ahora)</span></label>
          ${opts.destino ? `<div class="card tight"><b>${esc(nombreDe(opts.destino))}</b>${sol && sol.email ? `<div class="xs muted">${esc(sol.email)}</div>` : ''}</div>` : `<select name="destino" required><option value="">Elegí…</option>${deps.filter((d) => d.id !== opts.origen).map(opcion).join('')}</select>`}</div>
        <div class="field"><label>Nombre que queda</label><input name="nombre" maxlength="80"></div>
        <div class="card tight small" data-resumen></div>
        <div class="row gap end"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary">Pasar los datos</button></div>
      </form>`,
      onMount: (el, close) => {
        const f = $('form', el);
        const origen = () => opts.origen || f.origen.value, destino = () => opts.destino || f.destino.value;
        const pintar = () => {
          const a = origen();
          if (a && (!f.nombre.dataset.tocado)) f.nombre.value = nombreDe(a);
          if (!a) { $('[data-resumen]', el).innerHTML = '<span class="muted">Elegí las dos cuentas para ver qué se pasa.</span>'; return; }
          const r = resumenVinculo(a);
          $('[data-resumen]', el).innerHTML = `Se pasan: <b>${r.res}</b> entrenamiento${r.res === 1 ? '' : 's'}${r.aus ? `, <b>${r.aus}</b> ausencia${r.aus === 1 ? '' : 's'}` : ''}${r.fotos ? `, <b>${r.fotos}</b> foto${r.fotos === 1 ? '' : 's'}` : ''}${r.botes ? `, sus lugares en <b>${r.botes}</b> salida${r.botes === 1 ? '' : 's'} al agua` : ''}, equipos, datos personales y objetivos.<div class="xs muted mt-s">La cuenta vieja (${esc(nombreDe(a))}) se quita del club. Si la cuenta nueva ya anotó alguno de esos entrenos, el de la vieja queda como sesión libre.</div>`;
        };
        f.addEventListener('change', pintar);
        f.nombre.addEventListener('input', () => { f.nombre.dataset.tocado = '1'; });
        pintar();
        f.onsubmit = async (e) => {
          e.preventDefault();
          const a = origen(), b = destino();
          if (!a || !b || a === b) { U.toast('Elegí dos cuentas distintas', 'error'); return; }
          if (!(await U.confirmar(`¿Pasar todos los datos de ${nombreDe(a)} a la cuenta nueva? La cuenta vieja se quita del club.`, { ok: 'Pasar los datos' }))) return;
          const btn = f.querySelector('button.primary'); btn.disabled = true; btn.textContent = 'Pasando…';
          try {
            if (opts.alAprobar) await opts.alAprobar(a, b);
            const r = await transferirCuenta(a, b, f.nombre.value);
            close();
            U.toast(r ? `Listo: se pasaron ${r.movidos} registros a la cuenta nueva${r.libres ? ` (${r.libres} como sesión libre)` : ''}` : 'No había nada para pasar', 'ok');
            ok(b);
          } catch (err) { btn.disabled = false; btn.textContent = 'Pasar los datos'; U.toast(err.message, 'error'); }
        };
      },
    });
  }
  Coach.vincularModal = vincularModal;

  /* ============================================================
     Remeros del club: todos los deportistas, con buscador y filtros
     ============================================================ */
  // Cómo entra a la app: su mail, o su usuario si la cuenta la creó el entrenador (usuario@remo.local)
  const cuentaDe = (id) => {
    const m = (DB.email(id) || '').toLowerCase();
    if (!m) return DB.tieneCuenta(id) ? { txt: '', mail: '' } : { txt: 'sin cuenta (lo cargaste vos)', mail: '', sin: true };
    if (m.endsWith('@remo.local')) return { txt: 'usuario: ' + m.slice(0, -11), mail: '', usuario: m.slice(0, -11) };
    return { txt: m, mail: m };
  };
  const cuentaHTML = (id, cls = 'xs muted') => { const c = cuentaDe(id); return c.txt ? `<div class="${cls} ellipsis${c.sin ? ' dim' : ''}" title="${esc(c.txt)}">${c.mail ? '✉ ' : ''}${esc(c.txt)}</div>` : ''; };
  Coach.cuentaDe = cuentaDe;

  V.remeros = (host) => {
    const main = vista(host);
    st.rem = st.rem || { q: '', eq: '', orden: 'nombre' };
    const R = st.rem;
    const nAnt = Logic.antiguos().length;
    if (!nAnt) R.ant = false;
    const todos = (R.ant ? Logic.antiguos() : Logic.activos().sort((a, b) => a.nombre.localeCompare(b.nombre)));
    const eqs = Logic.equipos();
    const mesAct = U.hoy().slice(0, 7);
    const datos = todos.map((d) => {
      const rs = Logic.resultadosDep(d.id);
      const m = Logic.mejores(d.id);
      return {
        d, m, n30: sesionesDias(d.id), total: rs.length, ult: rs[rs.length - 1] || null,
        ergo: rs.filter((r) => r.tipo === 'ergo').length, agua: rs.filter((r) => r.tipo === 'agua').length,
        mes: rs.filter((r) => r.fecha.startsWith(mesAct)).reduce((a, r) => a + (r.metros || 0), 0),
      };
    });
    main.innerHTML = `
      <div class="page-head"><div><div class="eyebrow">${esc(DB.club.nombre)}</div><h1>${R.ant ? 'Antiguos remeros' : 'Remeros del club'}</h1><div class="sub">${R.ant ? `${todos.length} que dejaron el remo · sus datos se conservan` : `${todos.length} remeros · ${eqs.length} equipos`}</div></div>
        <div class="row gap wrap"><button class="btn" data-csv>${ICON.download} Excel</button><button class="btn" data-integrantes>${ICON.users} Equipos de cada uno</button><button class="btn primary upper" data-nuevo>${ICON.plus} Añadir</button></div></div>
      ${nAnt ? `<div class="pills mb"><button class="pill ${R.ant ? '' : 'on solid'}" data-rant="0">Activos (${Logic.activos().length})</button><button class="pill ${R.ant ? 'on solid' : ''}" data-rant="1">Antiguos remeros (${nAnt})</button></div>` : ''}
      <div class="filtros-ses mb">
        <div class="buscador">${ICON.search}<input class="input" type="search" data-rq placeholder="Buscar remero o mail…" value="${esc(R.q)}"></div>
        <select class="input" data-req><option value="">Todos los equipos</option>${eqs.map((q) => `<option value="${q.id}" ${R.eq === q.id ? 'selected' : ''}>${esc(q.nombre)}</option>`).join('')}<option value="sin" ${R.eq === 'sin' ? 'selected' : ''}>Sin equipo</option></select>
        <select class="input" data-rorden>${[['nombre', 'Nombre A-Z'], ['ult', 'Última sesión'], ['n30', 'Más sesiones (30 d)'], ['mes', 'Más metros del mes'], ['t2000', 'Mejor 2000 m'], ['parcial', 'Mejor /500']].map(([k, t]) => `<option value="${k}" ${R.orden === k ? 'selected' : ''}>${t}</option>`).join('')}</select>
      </div>
      <div data-rlista></div>`;
    const sinAc = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const pintar = () => {
      const q = sinAc(R.q).trim();
      let l = datos.filter((x) => (!q || sinAc(x.d.nombre).includes(q) || sinAc(DB.email(x.d.id)).includes(q)) && (!R.eq || (R.eq === 'sin' ? !Logic.equiposDe(x.d).length : Logic.enEquipo(x.d, R.eq))));
      const ord = {
        nombre: (a, b) => a.d.nombre.localeCompare(b.d.nombre),
        ult: (a, b) => ((b.ult && b.ult.fecha) || '').localeCompare((a.ult && a.ult.fecha) || ''),
        n30: (a, b) => b.n30 - a.n30,
        mes: (a, b) => b.mes - a.mes,
        t2000: (a, b) => (a.m.mejor2000 || 1e9) - (b.m.mejor2000 || 1e9),
        parcial: (a, b) => (a.m.mejorParcial || 1e9) - (b.m.mejorParcial || 1e9),
      }[R.orden];
      l = [...l].sort(ord);
      $('[data-rlista]', main).innerHTML = l.length ? `<div class="xs muted mb-s">${l.length === datos.length ? `${l.length} remeros` : `${l.length} de ${datos.length} remeros`}</div>
        <div class="table-wrap rem-tabla"><table class="t"><thead><tr><th>Remero</th><th>Equipos</th><th class="r">Sesiones 30 d</th><th class="r">Ergo · Agua</th><th class="r">Metros mes</th><th class="r">Mejor 2000 m</th><th class="r">Mejor /500</th><th class="r">Últ. sesión</th></tr></thead><tbody>
        ${l.map((x) => `<tr class="click" data-dep="${x.d.id}"><td><div class="row gap"><span class="avatar">${U.iniciales(x.d.nombre)}</span><div style="min-width:0"><b>${esc(x.d.nombre)}</b>${x.d.retirado ? `<div class="xs amber">${esc(txtRetiro(x.d))}</div>` : ''}${cuentaHTML(x.d.id)}</div></div></td>
          <td>${Logic.equiposDe(x.d).map((id) => { const q = Logic.equipo(id); return q ? `<span class="tag" style="color:${q.color};border-color:${q.color}">${esc(q.nombre)}</span>` : ''; }).join(' ') || '<span class="xs dim">Sin equipo</span>'}</td>
          <td class="r num ${x.n30 ? '' : 'dim'}">${x.n30 || '—'}</td><td class="r num small">${x.ergo} · ${x.agua}</td><td class="r num">${x.mes ? U.fmtKm(x.mes) : '—'}</td>
          <td class="r num">${x.m.mejor2000 ? U.fmtTiempo(x.m.mejor2000) : '—'}</td><td class="r num green">${x.m.mejorParcial ? U.fmtTiempo(x.m.mejorParcial) : '—'}</td><td class="r small muted">${x.ult ? U.cuando(x.ult.fecha) : '—'}</td></tr>`).join('')}
        </tbody></table></div>
        <div class="rem-lista">${l.map((x) => `<div class="sess-row" data-dep="${x.d.id}"><span class="avatar">${U.iniciales(x.d.nombre)}</span><div class="grow" style="min-width:0"><b>${esc(x.d.nombre)}</b>${x.d.retirado ? `<div class="xs amber ellipsis">${esc(txtRetiro(x.d))}</div>` : ''}${cuentaHTML(x.d.id)}<div class="xs muted ellipsis">${esc(Logic.nombresEquipos(x.d) || 'Sin equipo')}${edad(x.d.nacimiento) ? ' · ' + edad(x.d.nacimiento) + ' años' : ''}</div><div class="xs muted">${x.n30} sesiones 30 d · ${x.ergo} ergo · ${x.agua} agua${x.ult ? ' · ' + esc(U.cuando(x.ult.fecha)) : ''}</div></div>
          <div style="text-align:right"><div class="mono green">${x.m.mejorParcial ? U.fmtTiempo(x.m.mejorParcial) : '—'}</div><div class="xs muted">${x.m.mejor2000 ? '2k ' + U.fmtTiempo(x.m.mejor2000) : ''}</div></div></div>`).join('')}</div>` : `<div class="empty">${datos.length ? 'Ningún remero coincide con la búsqueda.' : R.ant ? 'No hay antiguos remeros.' : 'Todavía no hay remeros en el club.'}</div>`;
    };
    pintar();
    $('[data-rq]', main).addEventListener('input', (e) => { R.q = e.target.value; pintar(); });
    $('[data-req]', main).onchange = (e) => { R.eq = e.target.value; pintar(); };
    $('[data-rorden]', main).onchange = (e) => { R.orden = e.target.value; pintar(); };
    const re = () => V.remeros(host);
    U.on(main, 'click', '[data-rant]', (e, b) => { R.ant = b.dataset.rant === '1'; R.eq = ''; re(); });
    U.on(main, 'click', '[data-dep]', (e, r) => { location.hash = '#/deportista/' + r.dataset.dep; });
    U.on(main, 'click', '[data-nuevo]', () => deportistaModal(null, R.eq && R.eq !== 'sin' ? R.eq : '', re));
    U.on(main, 'click', '[data-integrantes]', () => integrantesModal('todos', re));
    U.on(main, 'click', '[data-csv]', () => {
      U.descargarCSV(R.ant ? 'antiguos-remeros' : 'remeros-del-club', [['Nombre', 'Mail', 'Usuario', 'Equipos', 'Sexo', 'Nacimiento', 'Peso', 'Altura', 'Sesiones 30 d', 'Sesiones ergo', 'Sesiones agua', 'Metros mes', 'Mejor 2000', 'Mejor /500'],
        ...datos.map((x) => [x.d.nombre, cuentaDe(x.d.id).mail, cuentaDe(x.d.id).usuario || '', Logic.nombresEquipos(x.d), x.d.sexo, x.d.nacimiento, x.d.peso, x.d.altura, x.n30, x.ergo, x.agua, x.mes, x.m.mejor2000 ? U.fmtTiempo(x.m.mejor2000) : '', x.m.mejorParcial ? U.fmtTiempo(x.m.mejorParcial) : ''])]);
    });
  };

  /* ============================================================
     Entrenamientos: todo lo que anotaron los remeros (club o equipo),
     separado en ergómetro y agua, con buscador y filtros
     ============================================================ */
  function vistaEntrenamientos(host, eq) {
    const main = vista(host);
    st.ent = st.ent || { medio: 'ergo', eq: '', dep: '' };
    const E = st.ent;
    const eqId = eq ? eq.id : E.eq;
    if (st.entCtx !== (eq ? eq.id : 'club')) { E.dep = ''; E.q = ''; st.entCtx = eq ? eq.id : 'club'; }
    let deps = Logic.activos();
    if (eqId) deps = deps.filter((d) => (eqId === 'sin' ? !Logic.equiposDe(d).length : Logic.enEquipo(d, eqId)));
    deps.sort((a, b) => a.nombre.localeCompare(b.nombre));
    if (E.dep && !deps.some((d) => d.id === E.dep)) E.dep = '';
    const ids = new Set(E.dep ? [E.dep] : deps.map((d) => d.id));
    const rs = DB.where('resultados', (r) => ids.has(r.deportistaId));
    const delMedio = Registro.delCat(Registro.delMedio(rs, E), E);
    const enAgua = E.medio === 'agua';
    const nomMedio = enAgua ? 'agua' : E.medio === 'ergo' ? 'ergómetro' : 'otros';
    const d30 = U.addDias(U.hoy(), -30);
    const ult = delMedio.filter((r) => r.fecha >= d30);
    const mejor = ult.filter((r) => r.parcial).sort((a, b) => a.parcial - b.parcial)[0];
    const titulo = 'Entrenamientos';
    const sub = `${deps.length} remeros · ${rs.length} entrenamientos anotados`;
    const acciones = `<button class="btn" data-csv>${ICON.download} Excel</button>`;
    main.innerHTML = (eq ? cabeceraEquipo(eq, titulo, sub, acciones)
      : `<div class="page-head"><div><div class="eyebrow">${esc(DB.club.nombre)}</div><h1>${titulo}</h1><div class="sub">${sub}</div></div><div class="row gap wrap">${acciones}</div></div>`) + `
      ${Registro.toggleMedio(rs, E)}
      <div class="mt-s">${Registro.chipsCategoria(rs, E)}</div>
      <div class="filtros-ses mt" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr))">
        ${eq ? '' : `<select class="input" data-eeq><option value="">Todos los equipos</option>${Logic.equipos().map((q) => `<option value="${q.id}" ${E.eq === q.id ? 'selected' : ''}>${esc(q.nombre)}</option>`).join('')}<option value="sin" ${E.eq === 'sin' ? 'selected' : ''}>Sin equipo</option></select>`}
        <select class="input" data-edep><option value="">Todos los remeros</option>${deps.map((d) => `<option value="${d.id}" ${E.dep === d.id ? 'selected' : ''}>${esc(d.nombre)}</option>`).join('')}</select>
      </div>
      <div class="grid3 mt" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">
        <div class="kpi"><div class="lbl">Sesiones 30 d</div><div class="v">${ult.length}</div><div class="s">${nomMedio}</div></div>
        <div class="kpi p"><div class="lbl">Metros 30 d</div><div class="v">${U.fmtKm(ult.reduce((a, r) => a + (r.metros || 0), 0))}</div><div class="s">${nomMedio}</div></div>
        <div class="kpi"><div class="lbl">Remeros que anotaron</div><div class="v">${new Set(ult.map((r) => r.deportistaId)).size}<span class="small muted"> / ${E.dep ? 1 : deps.length}</span></div><div class="s">últimos 30 días</div></div>
        <div class="kpi ${enAgua ? 'c' : 'g'}"><div class="lbl">Mejor ${Logic.etqLista(ult)} 30 d</div><div class="v">${mejor ? U.fmtTiempo(mejor.parcial) : '—'}</div><div class="s ellipsis">${mejor ? esc(Logic.nombreDep(mejor.deportistaId)) : ''}</div></div>
      </div>
      <div class="sect-title"><span class="eyebrow">Entrenamientos · ${nomMedio}</span></div>
      <div class="card" data-sesiones></div>`;
    const re = () => (eq ? V.equipo_entrenamientos(host, eq) : V.entrenamientos(host));
    U.on(main, 'click', '[data-medio]', (e, b) => { E.medio = b.dataset.medio; re(); });
    U.on(main, 'click', '[data-cat]', (e, b) => { E.cat = b.dataset.cat; re(); });
    U.on(main, 'click', '[data-clase]', (e, b) => { E.clase = b.dataset.clase; re(); });
    U.on(main, 'click', '[data-viento]', (e, b) => { E.viento = b.dataset.viento; re(); });
    U.on(main, 'click', '[data-inc]', () => { E.inc = !E.inc; re(); });
    const selEq = $('[data-eeq]', main);
    if (selEq) selEq.onchange = (e) => { E.eq = e.target.value; re(); };
    $('[data-edep]', main).onchange = (e) => { E.dep = e.target.value; re(); };
    Registro.montarSesiones($('[data-sesiones]', main), rs, E, (rid) => Registro.detalleModal(DB.get('resultados', rid), { conNombre: true, onGuardado: re }), { conNombre: !E.dep });
    U.on(main, 'click', '[data-csv]', () => {
      U.descargarCSV(`entrenamientos-${eq ? eq.nombre : 'club'}-${E.medio}`, [['Remero', 'Fecha', 'Sesión', 'Zona', 'Metros', 'Tiempo', E.medio === 'otro' ? 'Ritmo (/km en trote)' : 'Parcial /500', 'Vatios', 'Paladas', 'Pulso', 'Comentario'],
        ...[...delMedio].sort((a, b) => b.fecha.localeCompare(a.fecha)).map((r) => [Logic.nombreDep(r.deportistaId), r.fecha, r.titulo, Logic.infoCategoria(Logic.categoriaDe(r)).nombre, r.metros || '', r.tiempo ? U.fmtTiempo(r.tiempo) : '', r.parcial ? U.fmtTiempo(r.parcial) : '', enAgua ? '' : r.vatios || '', r.spm || '', r.ppm || '', r.comentario || ''])]);
    });
  }
  V.entrenamientos = (host) => vistaEntrenamientos(host, null);
  V.equipo_entrenamientos = (host, eq) => vistaEntrenamientos(host, eq);

  /* ---------- Ficha de deportista ---------- */
  V.deportista = (host, id) => {
    const main = vista(host);
    const d = DB.get('deportistas', id);
    if (!d) { main.innerHTML = '<div class="empty">No se encontró el deportista.</div>'; return; }
    const eq = Logic.equipo(d.equipoId) || { nombre: 'Sin equipo', color: '#888', id: '' };
    const rs = Logic.resultadosDep(id);
    const m = Logic.mejores(id);
    st.depSes = st.depSes || { medio: 'ergo' };
    if (st.depSesId !== id) { st.depSes.q = ''; st.depSesId = id; }
    const delMedio = Registro.delMedio(rs, st.depSes);
    const enAgua = st.depSes.medio === 'agua';
    const conParcial = Registro.delCat(delMedio, st.depSes).filter((r) => r.parcial);
    const costes = rs.filter((r) => r.fecha >= U.addDias(U.hoy(), -7) && r.coste).map((r) => r.coste);
    main.innerHTML = `
      <div class="page-head"><div class="row gap-l">
        <span class="avatar lg">${U.iniciales(d.nombre)}</span>
        <div><a href="${eq.id && !d.retirado ? `#/equipo/${eq.id}/deportistas` : '#/remeros'}" class="eyebrow" style="color:${d.retirado ? 'var(--amber)' : eq.color}" ${d.retirado ? 'data-ir-antiguos' : ''}>‹ ${esc(d.retirado ? 'Antiguos remeros' : eq.id ? eq.nombre : 'Remeros del club')}</a><h1>${esc(d.nombre)}</h1>${cuentaHTML(d.id, 'small muted mb-s')}<div class="sub">${[Logic.equiposDe(d).length > 1 ? esc(Logic.nombresEquipos(d)) : '', edad(d.nacimiento) ? edad(d.nacimiento) + ' años' : '', d.peso ? d.peso + ' kg' : '', d.altura ? d.altura + ' cm' : ''].filter(Boolean).join(' · ') || '—'}</div></div></div>
        <div class="row gap wrap">${Wrapped.anioPorDefecto(id) ? `<button class="btn" data-wrapped="${Wrapped.anioPorDefecto(id)}" data-dep="${id}">${ICON.sparkle} Temporada ${Wrapped.anioPorDefecto(id)}</button>` : ''}<button class="btn" data-edit>${ICON.edit} Editar</button><button class="btn ghost" data-vincular title="Pasar sus datos a otra cuenta">${ICON.users} Vincular cuenta</button>${d.retirado ? '' : `<button class="btn ghost" data-retiro>${ICON.logout} Dejó el remo</button><button class="btn primary upper" data-anotar>${ICON.plus} Anotar sesión</button>`}</div></div>
      ${d.retirado ? `<div class="card tight mb row gap wrap" style="border-color:rgba(255,213,74,.45);background:rgba(255,213,74,.07)"><span class="amber">${ICON.logout}</span><div class="grow"><b>Antiguo remero</b><div class="small muted">${esc(txtRetiro(d))}${d.retiroNota ? ' · ' + esc(d.retiroNota) : ''}</div></div><button class="btn sm" data-retiro>Volver a activo</button></div>` : ''}
      <div class="grid3" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">
        <div class="kpi g"><div class="lbl">Mejor 2000 m</div><div class="v">${m.mejor2000 ? U.fmtTiempo(m.mejor2000) : '—'}</div><div class="s">${m.mejor2000Res ? U.fechaMedia(m.mejor2000Res.fecha) : ''}</div></div>
        <div class="kpi c"><div class="lbl">Mejor /500 ergo</div><div class="v">${m.mejorParcial ? U.fmtTiempo(m.mejorParcial) : '—'}</div><div class="s">${m.mejorParcialRes ? 'sesión ' + U.fechaCorta(m.mejorParcialRes.fecha) : ''}</div></div>
        <div class="kpi p"><div class="lbl">Metros mes</div><div class="v">${U.fmtKm(Logic.metrosMes(id))}</div><div class="s">${U.MESES[new Date().getMonth()]}</div></div>
        <div class="kpi"><div class="lbl">Sesiones 30 d</div><div class="v">${sesionesDias(id)}</div><div class="s">${rs.length} en total</div></div>
        <div class="kpi"><div class="lbl">Coste medio 7 d</div><div class="v ${U.promedio(costes) >= 8 ? 'red' : ''}">${costes.length ? U.promedio(costes).toFixed(1) : '—'}</div><div class="s">sobre 10</div></div>
      </div>
      <div class="mt">${Registro.toggleMedio(rs, st.depSes)}</div>
      <div class="mt-s">${Registro.chipsCategoria(rs, st.depSes)}</div>
      <div class="card mt"><div class="card-head"><span><b>Evolución · ${Logic.nombreRitmo(conParcial)}</b> <span class="muted small">${enAgua ? 'agua' : st.depSes.medio === 'ergo' ? 'ergómetro' : 'otros'}, media de cada sesión · tocá un punto para ver el trabajo</span></span></div>
        ${Charts.linea(Registro.seriesCategoria(conParcial, (r) => r.parcial, (r) => `${r.titulo} · ${U.fmtTiempo(r.parcial)}`), { invertir: true, fmt: (v) => U.fmtTiempo(v), area: true, mejor: true, puntos: true })}</div>
      <div class="sect-title"><span class="eyebrow">Entrenamientos · ${enAgua ? 'agua' : st.depSes.medio === 'ergo' ? 'ergómetro' : 'otros'}</span></div>
      <div class="card" data-sesiones></div>
      ${Pesas.fichaHTML(d)}`;
    const re = () => V.deportista(host, id);
    U.on(main, 'click', '[data-pesa-ver]', (e, b) => Pesas.detalle(id, b.dataset.pesaVer, re));
    Charts.interactivo(main);
    Charts.alTocar(main, (rid) => Registro.detalleModal(DB.get('resultados', rid), { onGuardado: re }));
    U.on(main, 'click', '[data-edit]', () => deportistaModal(d, d.equipoId, re));
    U.on(main, 'click', '[data-retiro]', () => retiroModal(DB.get('deportistas', id), re));
    U.on(main, 'click', '[data-vincular]', () => vincularModal({ origen: id }, (b) => { location.hash = '#/deportista/' + b; }));
    U.on(main, 'click', '[data-ir-antiguos]', () => { st.rem = { ...(st.rem || { q: '', eq: '', orden: 'nombre' }), ant: true }; });
    U.on(main, 'click', '[data-anotar]', () => Registro.editorModal({ deportistaId: id, onGuardado: re }));
    U.on(main, 'click', '[data-medio]', (e, b) => { st.depSes.medio = b.dataset.medio; re(); });
    U.on(main, 'click', '[data-cat]', (e, b) => { st.depSes.cat = b.dataset.cat; re(); });
    U.on(main, 'click', '[data-clase]', (e, b) => { st.depSes.clase = b.dataset.clase; re(); });
    U.on(main, 'click', '[data-viento]', (e, b) => { st.depSes.viento = b.dataset.viento; re(); });
    U.on(main, 'click', '[data-inc]', () => { st.depSes.inc = !st.depSes.inc; re(); });
    Registro.montarSesiones($('[data-sesiones]', main), rs, st.depSes, (rid) => Registro.detalleModal(DB.get('resultados', rid), { onGuardado: re }));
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
        const mejor = (t.tiempos || []).reduce((a, x) => (!a || x.tiempo / (x.distancia || 500) < a.tiempo / (a.distancia || 500) ? x : a), null); // por ritmo: un 500 no le gana a un 2000 por ser más corto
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
    const otros = Logic.activos().filter((d) => !Logic.enEquipo(d, eq.id)).sort((a, b) => a.nombre.localeCompare(b.nombre));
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
          e.preventDefault(); const f = U.formData(e.target); const tt = U.leerTiempo(f.tiempo);
          if (!tt) { U.toast('Tiempo no válido', 'error'); return; }
          DB.put('tripulaciones', { ...t, tiempos: [...(t.tiempos || []), { fecha: f.fecha, distancia: U.leerMetros(f.distancia) || 500, tiempo: tt }].sort((a, b) => a.fecha.localeCompare(b.fecha)) });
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
    st.grMed = st.grMed || { medio: 'ergo' };
    const medio = st.grMed.medio;
    const metricas = Object.entries(Logic.METRICAS).filter(([k]) => medio === 'ergo' || !k.startsWith('vatios'));
    if (!metricas.some(([k]) => k === st.grMetrica)) st.grMetrica = 'parcial';
    const met = Logic.METRICAS[st.grMetrica];
    let deps = Logic.deportistasDe(eq.id);
    if (st.grSexo) deps = deps.filter((d) => d.sexo === st.grSexo);
    const trips = DB.where('tripulaciones', (t) => t.equipoId === eq.id && !t.archivada);
    if (st.grTrip) { const t = DB.get('tripulaciones', st.grTrip); if (t) deps = deps.filter((d) => t.asientos.includes(d.id)); }
    const hoy = U.hoy();
    const desde = st.grPeriodo === 'mes' ? hoy.slice(0, 7) + '-01' : st.grPeriodo === '3m' ? U.addDias(hoy, -91) : '0000';
    const entsEq = DB.where('entrenos', (e) => Logic.entrenoDeEquipo(e, eq.id) && e.fecha <= hoy);
    const ids = new Set(deps.map((d) => d.id));
    const clasesUsadas = [...new Set(DB.where('resultados', (r) => ids.has(r.deportistaId) && Registro.medioDe(r) === medio).map((r) => r.titulo).filter(Boolean))].sort();
    if (st.grClase && !clasesUsadas.includes(st.grClase)) { st.grClase = ''; st.grEntreno = ''; }
    const rsPer = DB.where('resultados', (r) => ids.has(r.deportistaId) && r.fecha >= desde);
    let rs = Registro.delCat(Registro.delMedio(rsPer, st.grMed), st.grMed);
    if (!st.grMed.inc) rs = rs.filter((r) => !r.incompleto); // los no terminados no van al gráfico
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
    main.innerHTML = cabeceraEquipo(eq, met.nombre, `${st.grClase || (medio === 'agua' ? 'Todo el agua' : medio === 'ergo' ? 'Todo el ergómetro' : 'Otros entrenamientos')} · ${deps.length} deportistas · ${new Set(rs.map((r) => r.entrenoId || r.id)).size} entrenos`, `<button class="btn" data-csv>${ICON.download} Exportar a Excel</button>`) + `
      <div class="mb">${Registro.toggleMedio(rsPer, st.grMed)}</div>
      <div class="mb">${Registro.chipsCategoria(rsPer, st.grMed)}</div>
      <div class="filters">
        <div class="seg">${metricas.map(([k, m]) => `<button class="${st.grMetrica === k ? 'on' : ''}" data-met="${k}">${m.corto}</button>`).join('')}</div>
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
    U.on(main, 'click', '[data-medio]', (e, b) => { st.grMed.medio = b.dataset.medio; st.grClase = ''; st.grEntreno = ''; re(); });
    U.on(main, 'click', '[data-cat]', (e, b) => { st.grMed.cat = b.dataset.cat; re(); });
    U.on(main, 'click', '[data-clase]', (e, b) => { st.grMed.clase = b.dataset.clase; re(); });
    U.on(main, 'click', '[data-viento]', (e, b) => { st.grMed.viento = b.dataset.viento; re(); });
    U.on(main, 'click', '[data-inc]', () => { st.grMed.inc = !st.grMed.inc; re(); });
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
     Rankings: el entrenador los crea y decide cuáles ven los deportistas
     ============================================================ */
  const medalla = (i) => ['🥇', '🥈', '🥉'][i] || String(i + 1);
  // La misma tabla "Por entreno" que ven los deportistas, para el entrenador (todos los equipos)
  function tablaEntrenoHTML() {
    const hoy = U.hoy();
    const eqs = Logic.equipos();
    if (st.tbEq && !eqs.find((q) => q.id === st.tbEq)) st.tbEq = '';
    const ents = DB.where('entrenos', (e) => e.fecha <= hoy && (!st.tbEq || Logic.entrenoDeEquipo(e, st.tbEq)))
      .filter((e) => DB.where('resultados', (r) => r.entrenoId === e.id).length)
      .sort((a, b) => b.fecha.localeCompare(a.fecha) || (b.hora || '').localeCompare(a.hora || '')).slice(0, 60);
    if (!ents.find((e) => e.id === st.tbEnt)) st.tbEnt = (ents[0] || {}).id || '';
    const e = DB.get('entrenos', st.tbEnt);
    let lista = '<div class="small muted" style="padding:10px 0">Todavía nadie anotó un entreno' + (st.tbEq ? ' de este equipo' : '') + '.</div>';
    let resumen = '';
    if (e) {
      const rs = DB.where('resultados', (r) => r.entrenoId === e.id);
      const conParcial = rs.some((r) => r.parcial);
      rs.sort((a, b) => (conParcial ? (a.parcial || 1e9) - (b.parcial || 1e9) : (b.metros || 0) - (a.metros || 0)));
      const ra = Logic.anotaronEntreno(e);
      const varios = Logic.equiposEntreno(e).length !== 1;
      resumen = `<div class="row between gap wrap mb-s"><span class="eyebrow">${conParcial ? 'Ordenado por parcial /500' : 'Ordenado por metros'}</span><span class="xs muted">${ra.anot}/${ra.total} anotaron${ra.aus ? ` · ${ra.aus} no ${ra.aus > 1 ? 'fueron' : 'fue'}` : ''}</span></div>`;
      lista = rs.map((r, i) => {
        const d = DB.get('deportistas', r.deportistaId) || { id: r.deportistaId, nombre: '—' };
        const sub = [varios ? esc(Logic.nombresEquipos(d) || '') : '', r.metros ? U.fmtM(r.metros) : '', r.tiempo ? U.fmtTiempo(r.tiempo) : '', r.vatios ? r.vatios + ' W' : '', r.spm ? r.spm + ' spm' : '', r.ppm ? r.ppm + ' ppm' : ''].filter(Boolean).join(' · ');
        const val = conParcial ? (r.parcial ? U.fmtTiempo(r.parcial) : '—') : (r.metros ? U.fmtM(r.metros) : '—');
        return `<div class="rank click" data-tb-dep="${d.id}"><span class="pos">${medalla(i)}</span><span class="avatar">${U.iniciales(d.nombre)}</span><div class="grow" style="min-width:0"><b class="small ellipsis" style="display:block">${esc(d.nombre)}${r.incompleto ? ' <span class="tag amber">incompleto</span>' : ''}</b>${sub ? `<div class="xs muted ellipsis">${sub}</div>` : ''}</div><span class="mono v">${val}</span></div>`;
      }).join('');
    }
    return `<div class="card mb">
      <div class="row between gap wrap mb-s"><div><h3>Tabla de cada entreno</h3><div class="xs muted">Elegí cualquier entreno. Los deportistas ven solo la del último.</div></div>${e ? `<button class="btn sm" data-tb-abrir="${e.id}">Ver entreno</button>` : ''}</div>
      ${eqs.length > 1 ? `<div class="pills sueltas mb-s"><button class="pill ${!st.tbEq ? 'on solid' : ''}" data-tb-eq="">Todos</button>${eqs.map((q) => `<button class="pill ${st.tbEq === q.id ? 'on solid' : ''}" data-tb-eq="${q.id}">${esc(q.nombre)}</button>`).join('')}</div>` : ''}
      ${ents.length ? `<div class="field"><select class="input" data-tb-ent>${ents.map((x) => `<option value="${x.id}" ${x.id === st.tbEnt ? 'selected' : ''}>${U.fechaCorta(x.fecha)} · ${esc(x.titulo)}${eqs.length > 1 && !st.tbEq ? ' · ' + esc(Logic.equiposEntreno(x).map((id) => Logic.equipo(id)?.nombre).filter(Boolean).join(', ') || 'Todos') : ''}</option>`).join('')}</select></div>` : ''}
      ${resumen}<div style="max-height:460px;overflow:auto">${lista}</div></div>`;
  }
  V.rankings = (host) => {
    const main = vista(host);
    const cfg = Logic.rankingsConfig();
    const rks = Logic.rankingsLista();
    const tarjeta = (rk) => {
      const met = Logic.RANK_METRICAS[rk.metrica] || Logic.RANK_METRICAS.metros;
      const filas = Logic.tablaRanking(rk);
      return `<div class="card">
        <div class="row between top gap"><div style="min-width:0"><h3 class="ellipsis">${esc(rk.nombre)}</h3><div class="xs muted">${esc(Logic.descRanking(rk))}</div></div>
          </div>
        <div class="mt-s" style="max-height:330px;overflow:auto">${filas.map((x, i) => `<div class="rank"><span class="pos">${medalla(i)}</span><div class="grow" style="min-width:0"><b class="small ellipsis" style="display:block">${esc(x.d.nombre)}</b>${rk.equipoId ? '' : `<div class="xs muted">${esc(Logic.nombresEquipos(x.d))}</div>`}</div><span class="mono small v">${met.fmt(x.v)}</span></div>`).join('') || '<div class="small muted" style="padding:10px 0">Todavía nadie tiene datos en este período.</div>'}</div>
        <div class="row gap mt">
          <span class="grow"></span>
          <button class="btn sm" data-rk="${rk.id}">${ICON.edit} Editar</button>
        </div>
      </div>`;
    };
    main.innerHTML = `
      <div class="page-head"><div><div class="eyebrow">${esc(DB.club.nombre)}</div><h1>Rankings</h1><div class="sub">Los rankings de acá son para vos. Los deportistas, en su pestaña Tabla, ven solo los parciales del último entreno.</div></div>
        <div class="row gap wrap"><button class="btn primary upper" data-nuevo>${ICON.plus} Nuevo ranking</button></div></div>
      <div class="card tight mb"><label class="row gap" style="cursor:pointer"><input type="checkbox" data-comparar ${cfg.compararEntrenos ? 'checked' : ''}><div class="grow"><b class="small">Tabla del último entreno</b><div class="xs muted">Los deportistas ven el ranking de parciales /500 del último entreno de su equipo, chicas y chicos por separado.</div></div></label></div>
      ${tablaEntrenoHTML()}
      ${rks.length ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:16px">${rks.map(tarjeta).join('')}</div>`
        : `<div class="empty">Todavía no creaste rankings.<div class="row gap center mt wrap"><button class="btn" data-sugeridos>Crear rankings sugeridos</button><button class="btn primary" data-nuevo>${ICON.plus} Nuevo ranking</button></div></div>`}`;
    const re = () => V.rankings(host);
    U.on(main, 'click', '[data-nuevo]', () => rankingModal(null, re));
    U.on(main, 'click', '[data-tb-eq]', (e, b) => { st.tbEq = b.dataset.tbEq; st.tbEnt = ''; re(); });
    U.on(main, 'click', '[data-tb-abrir]', (e, b) => Coach.entrenoModal(b.dataset.tbAbrir, re));
    U.on(main, 'click', '[data-tb-dep]', (e, b) => { location.hash = '#/deportista/' + b.dataset.tbDep; });
    { const sel = $('[data-tb-ent]', main); if (sel) sel.onchange = () => { st.tbEnt = sel.value; re(); }; }
    U.on(main, 'click', '[data-rk]', (e, b) => rankingModal(DB.get('rankings', b.dataset.rk), re));
    U.on(main, 'click', '[data-vis]', (e, b) => {
      const rk = DB.get('rankings', b.dataset.vis);
      DB.put('rankings', { ...rk, visible: !rk.visible });
      U.toast(rk.visible ? 'Ranking oculto' : 'Ranking publicado: ya lo ven los deportistas', rk.visible ? undefined : 'ok');
      re();
    });
    $('[data-comparar]', main).onchange = (e) => { DB.put('rankings', { ...cfg, compararEntrenos: e.target.checked }); U.toast(e.target.checked ? 'Los deportistas ven la tabla del último entreno' : 'Tabla desactivada para los deportistas'); };
    U.on(main, 'click', '[data-sugeridos]', () => {
      [['Metros del mes', 'metros', 'mes'], ['Mejor /500 de la temporada', 'parcial', 'temp']]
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
