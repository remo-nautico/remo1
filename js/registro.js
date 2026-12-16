/* ============================================================
   REMO · Editor de resultados (compartido)
   Tabla de series editable + datos de la sesión. Lo usa el
   entrenador para anotar por un deportista y el deportista para
   revisar lo que leyó la IA antes de enviar.
   ============================================================ */
const Registro = (() => {
  const { esc } = U;

  function filaSerie(s, i) {
    return `<tr data-i="${i}">
      <td class="mono dim">${i + 1}</td>
      <td><input class="input sm-in" name="metros" inputmode="numeric" value="${s.metros ?? ''}" placeholder="m"></td>
      <td><input class="input sm-in" name="tiempo" inputmode="decimal" value="${s.tiempo ? U.fmtTiempo(s.tiempo) : ''}" placeholder="m:ss.d"></td>
      <td class="mono parc">${s.metros && s.tiempo ? U.fmtTiempo(U.parcialDe(s.metros, s.tiempo)) : '—'}</td>
      <td><input class="input sm-in" name="spm" inputmode="numeric" value="${s.spm ?? ''}" placeholder="spm"></td>
      <td><input class="input sm-in" name="ppm" inputmode="numeric" value="${s.ppm ?? ''}" placeholder="ppm"></td>
      <td><button type="button" class="icon-btn sm" data-del-serie title="Quitar">${ICON.x}</button></td>
    </tr>`;
  }

  function leerSeries(el) {
    return U.$$('tbody[data-series] tr', el).map((tr) => {
      const g = (n) => U.$(`[name=${n}]`, tr).value.trim();
      return { metros: g('metros') ? Number(g('metros')) : null, tiempo: U.parseTiempo(g('tiempo')), spm: g('spm') ? Number(g('spm')) : null, ppm: g('ppm') ? Number(g('ppm')) : null };
    }).filter((s) => s.metros || s.tiempo);
  }

  // opts: { deportistaId, entreno, resultado, series, fuente, titulo, onGuardado, fotos }
  function editorModal(opts) {
    const r = opts.resultado || {};
    const e = opts.entreno || null;
    const series = opts.series || r.series || (e ? U.seriesPlanas(e.bloques).map((s) => ({ metros: s.tipo === 'dist' ? s.valor : null, tiempo: s.tipo === 'tiempo' ? s.valor : null })) : [{}]);
    const dep = DB.get('deportistas', opts.deportistaId);
    const tipo = r.tipo || (e && e.tipo) || opts.tipo || 'ergo';
    const entrenosDep = dep ? DB.where('entrenos', (x) => x.fecha <= U.hoy() && x.fecha >= U.addDias(U.hoy(), -21)).sort((a, b) => b.fecha.localeCompare(a.fecha)) : [];
    const html = `
      <form class="reg-form">
        ${opts.fotos && opts.fotos.length ? `<div class="thumbs mb">${opts.fotos.map((f) => `<img src="${f.url}" alt="">`).join('')}</div>` : ''}
        <div class="form-grid">
          <div class="field"><label>Fecha</label><input type="date" name="fecha" value="${esc(r.fecha || (e && e.fecha) || opts.fecha || U.hoy())}"></div>
          <div class="field"><label>Tipo</label><select name="tipo">${Object.entries(Logic.TIPOS).map(([k, t]) => `<option value="${k}" ${k === tipo ? 'selected' : ''}>${t.nombre}</option>`).join('')}</select></div>
          <div class="field full"><label>Entreno del plan</label>
            <select name="entrenoId"><option value="">— Sesión libre (no está en el plan) —</option>
              ${entrenosDep.map((x) => `<option value="${x.id}" ${(r.entrenoId || (e && e.id)) === x.id ? 'selected' : ''}>${U.fechaCorta(x.fecha)} · ${esc(x.titulo)}</option>`).join('')}
            </select></div>
          <div class="field full"><label>Descripción</label><input name="titulo" value="${esc(r.titulo || (e && e.titulo) || opts.titulo || '')}" placeholder="Ej: 8 × 500 m r 2'"></div>
          <label class="check full mb-s"><input type="checkbox" name="incompleto" ${r.incompleto ? 'checked' : ''}> No lo terminé <span class="xs muted">(queda anotado pero no cuenta para marcas ni rankings)</span></label>
          <div class="field full"><label>Categoría</label><select name="categoria">${selectCategoria(r.categoria, r.id ? Logic.categoriaDe({ ...r, categoria: null }) : null)}</select></div>
        </div>
        <div class="lbl mb-s">Series</div>
        <div class="table-wrap"><table class="t series-t">
          <thead><tr><th>#</th><th>Metros</th><th>Tiempo</th><th>/500</th><th>Spm</th><th>Ppm</th><th></th></tr></thead>
          <tbody data-series>${series.map(filaSerie).join('')}</tbody>
        </table></div>
        <div class="row between mt-s"><button type="button" class="btn sm" data-add-serie>${ICON.plus} Serie</button><span class="small muted" data-total></span></div>
        <div class="form-grid mt">
          <div class="field"><label>Energía al empezar (1–5)</label><select name="energia"><option value="">—</option>${[1, 2, 3, 4, 5].map((n) => `<option ${Number(r.energia) === n ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
          <div class="field"><label>Cuánto costó (1–10)</label><select name="coste"><option value="">—</option>${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `<option ${Number(r.coste) === n ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
          <div class="field full"><label>Comentario</label><textarea name="comentario" placeholder="Opcional">${esc(r.comentario || '')}</textarea></div>
        </div>
        <div class="row gap end">
          ${r.id ? `<button type="button" class="btn danger" data-borrar>${ICON.trash} Borrar</button><span class="grow"></span>` : ''}
          <button type="button" class="btn ghost" data-close>Cancelar</button>
          <button class="btn primary">Guardar</button>
        </div>
      </form>`;
    U.modal({
      titulo: r.id ? 'Editar resultado' : 'Anotar resultado',
      sub: dep ? dep.nombre : '',
      ancho: 680,
      html,
      onMount: (el, close) => {
        const tb = U.$('tbody[data-series]', el);
        const total = () => {
          const ss = leerSeries(el);
          const res = Logic.armarResultado({ series: ss });
          U.$('[data-total]', el).textContent = res.metros ? `${U.fmtMetros(res.metros)} m · ${U.fmtTiempo(res.tiempo)} · ${U.fmtTiempo(res.parcial)} /500 · ${res.vatios || '—'} W` : '';
          U.$$('tr', tb).forEach((tr) => {
            const m = Number(U.$('[name=metros]', tr).value), t = U.parseTiempo(U.$('[name=tiempo]', tr).value);
            U.$('.parc', tr).textContent = m && t ? U.fmtTiempo(U.parcialDe(m, t)) : '—';
          });
        };
        total();
        tb.addEventListener('input', total);
        U.on(el, 'click', '[data-del-serie]', (ev, b) => { b.closest('tr').remove(); U.$$('tr', tb).forEach((tr, i) => { tr.firstElementChild.textContent = i + 1; }); total(); });
        U.$('[data-add-serie]', el).onclick = () => { tb.insertAdjacentHTML('beforeend', filaSerie({}, tb.children.length)); total(); };
        const ent = U.$('[name=entrenoId]', el);
        ent.onchange = () => {
          const x = DB.get('entrenos', ent.value);
          if (x) { U.$('[name=titulo]', el).value = x.titulo; U.$('[name=fecha]', el).value = x.fecha; U.$('[name=tipo]', el).value = x.tipo; }
        };
        const borrar = U.$('[data-borrar]', el);
        if (borrar) borrar.onclick = async () => {
          if (!(await U.confirmar('¿Borrar este resultado?', { ok: 'Borrar', peligro: true }))) return;
          DB.del('resultados', r.id); close(); U.toast('Resultado borrado'); if (opts.onGuardado) opts.onGuardado(null);
        };
        U.$('form', el).onsubmit = (ev) => {
          ev.preventDefault();
          const f = U.formData(ev.target);
          const ss = leerSeries(el);
          if (!ss.length && f.tipo !== 'gimnasio') { U.toast('Anotá al menos una serie con metros o tiempo.', 'error'); return; }
          const res = DB.put('resultados', Logic.armarResultado({
            ...r,
            id: r.id || (f.entrenoId ? `res_${f.entrenoId}_${opts.deportistaId}` : undefined),
            deportistaId: opts.deportistaId,
            entrenoId: f.entrenoId || null,
            fecha: f.fecha, tipo: f.tipo, titulo: f.titulo || U.descBloques([]) || 'Sesión',
            categoria: f.categoria === 'prueba' && !Logic.esPieza2000({ tipo: f.tipo, titulo: f.titulo, series: ss }) ? null : f.categoria || null,
            incompleto: !!f.incompleto,
            series: ss,
            energia: f.energia ? Number(f.energia) : null,
            coste: f.coste ? Number(f.coste) : null,
            comentario: f.comentario,
            fuente: r.fuente || opts.fuente || 'manual',
            creado: r.creado || new Date().toISOString(),
            anotadoPor: DB.session.rol === 'entrenador' ? DB.session.nombre : undefined,
          }));
          close();
          U.toast(f.categoria === 'prueba' && !res.categoria ? 'Guardado. Prueba es solo para un 2000 m: quedó en automática' : 'Resultado guardado', 'ok');
          if (opts.onGuardado) opts.onGuardado(res);
        };
      },
    });
  }

  // Tabla de solo lectura de un resultado
  function tablaSeries(r) {
    if (!r || !r.series || !r.series.length) return '<div class="small muted">Sin series anotadas.</div>';
    return `<div class="table-wrap"><table class="t series-t">
      <thead><tr><th>#</th><th class="r">Metros</th><th class="r">Tiempo</th><th class="r">/500</th><th class="r">Vatios</th><th class="r">Spm</th><th class="r">Ppm</th></tr></thead>
      <tbody>${r.series.map((s, i) => `<tr><td class="mono dim">${i + 1}</td><td class="r num">${s.metros ?? '—'}</td><td class="r num">${U.fmtTiempo(s.tiempo)}</td><td class="r num">${U.fmtTiempo(s.parcial)}</td><td class="r num">${s.vatios ?? '—'}</td><td class="r num">${s.spm ?? '—'}</td><td class="r num">${s.ppm ?? '—'}</td></tr>`).join('')}
      <tr><td class="mono green">Σ</td><td class="r num">${r.metros ?? '—'}</td><td class="r num">${U.fmtTiempo(r.tiempo)}</td><td class="r num green">${U.fmtTiempo(r.parcial)}</td><td class="r num">${r.vatios ?? '—'}</td><td class="r num">${r.spm ?? '—'}</td><td class="r num">${r.ppm ?? '—'}</td></tr>
      </tbody></table></div>`;
  }

  // Detalle de un trabajo (solo lectura) con botón para editarlo
  function detalleModal(r, opts = {}) {
    if (!r) return;
    const e = U.esc;
    const dep = opts.conNombre ? Logic.nombreDep(r.deportistaId) : '';
    const tipo = (Logic.TIPOS[r.tipo] || {}).nombre || '';
    const kpi = (l, v, c = '') => `<div class="kpi"><div class="lbl">${l}</div><div class="v ${c}" style="font-size:18px">${v}</div></div>`;
    U.modal({
      titulo: r.titulo || 'Sesión', sub: [dep, U.fechaLarga(r.fecha), tipo].filter(Boolean).join(' · '), ancho: 560,
      html: `<div class="row gap wrap mb-s">${tagCategoria(r, true)}${r.incompleto ? '<span class="tag red">No terminado</span>' : ''}<label class="row gap-s xs muted" style="margin-left:auto;max-width:100%;min-width:0">Categoría <select class="input sm" data-cat-rapida style="width:auto;max-width:100%;min-width:0;flex:1;padding:4px 8px">${selectCategoria(r.categoria, Logic.categoriaDe({ ...r, categoria: null }), Logic.esPieza2000(r))}</select></label></div><div class="grid3 mb">${kpi('Metros', r.metros ?? '—')}${kpi('Tiempo', U.fmtTiempo(r.tiempo))}${kpi('/500', U.fmtTiempo(r.parcial), 'green')}${kpi('Vatios', r.vatios ?? '—')}${kpi('Spm', r.spm ?? '—')}${kpi('Pulso', r.ppm ?? '—')}</div>
        ${r.series && r.series.length ? tablaSeries(r) : ''}
        <div class="small muted mt">${[r.energia ? `Energía ${r.energia}/5` : '', r.coste ? `Coste ${r.coste}/10` : ''].filter(Boolean).join(' · ')}${r.comentario ? `<br>“${e(r.comentario)}”` : ''}</div>
        <div class="row gap end mt wrap"><button class="btn ${r.incompleto ? '' : 'ghost'}" data-incompleto>${r.incompleto ? `${ICON.check} Marcar como terminado` : `${ICON.x} No terminado`}</button><span class="grow"></span><button class="btn" data-edit>${ICON.edit} Editar</button><button class="btn primary" data-close>Cerrar</button></div>`,
      onMount: (el, close) => {
        el.querySelector('[data-incompleto]').onclick = () => {
          const nuevo = DB.put('resultados', { ...r, incompleto: !r.incompleto });
          close(); U.toast(nuevo.incompleto ? 'Marcado como no terminado' : 'Marcado como terminado', 'ok');
          if (opts.onGuardado) opts.onGuardado(nuevo); else App.route();
        };
        el.querySelector('[data-cat-rapida]').onchange = (ev) => {
          const nuevo = DB.put('resultados', { ...r, categoria: ev.target.value || null });
          close(); U.toast('Categoría guardada', 'ok');
          if (opts.onGuardado) opts.onGuardado(nuevo); else App.route();
        };
        el.querySelector('[data-edit]').onclick = () => { close(); editorModal({ deportistaId: r.deportistaId, resultado: r, entreno: r.entrenoId ? DB.get('entrenos', r.entrenoId) : null, onGuardado: opts.onGuardado }); }; },
    });
  }

  /* ---------- Lista de entrenamientos: agua / ergo, buscador y filtros ----------
     estado: { medio: 'ergo'|'agua'|'otro', q, per, orden }  (se guarda entre renders) */
  const MEDIOS = [['ergo', 'Ergómetro'], ['agua', 'Agua'], ['otro', 'Otros']];
  const medioDe = (r) => (r.tipo === 'ergo' || r.tipo === 'agua' ? r.tipo : 'otro');
  function estadoSesiones(e) {
    return Object.assign(e, { medio: e.medio || 'ergo', q: e.q || '', per: e.per || 'todo', orden: e.orden || 'nuevo', cat: e.cat || '', inc: e.inc || false });
  }
  /* ---------- Categorías (Z1, Z2, sprints, pruebas) ---------- */
  const CAT_ORDEN = ['z1', 'z2', 'sprint', 'prueba'];
  const catDe = (r) => Logic.categoriaDe(r) || 'sin';
  // conPrueba = false → la opción Prueba aparece deshabilitada (solo vale para un 2000 m)
  function selectCategoria(sel, auto, conPrueba = true) {
    const ai = auto ? Logic.infoCategoria(auto).nombre : '';
    return `<option value="">Automática${ai ? ` (${ai})` : ''}</option>` + CAT_ORDEN.map((c) => `<option value="${c}" ${sel === c && (c !== 'prueba' || conPrueba) ? 'selected' : ''} ${c === 'prueba' && !conPrueba ? 'disabled' : ''}>${Logic.CATEGORIAS[c].nombre} · ${Logic.CATEGORIAS[c].desc}${Logic.rangoTxt(c) ? ` (${Logic.rangoTxt(c)})` : ''}</option>`).join('');
  }
  function tagCategoria(r, largo) {
    const c = Logic.categoriaDe(r);
    if (!c) return '';
    const i = Logic.infoCategoria(c);
    return `<span class="cat-tag" style="--c:${i.color}">${i.nombre}${largo ? ` · ${i.desc}` : ''}</span>`;
  }
  // Botones para filtrar por categoría (con su color y cuántos hay en el medio elegido)
  function chipsCategoria(rs, estado) {
    estadoSesiones(estado);
    const l = delMedio(rs, estado);
    const n = (c) => l.filter((r) => catDe(r) === c).length;
    const ops = [['', 'Todas', null, l.length], ...CAT_ORDEN.map((c) => [c, Logic.CATEGORIAS[c].nombre, Logic.CATEGORIAS[c].color, n(c)])];
    if (n('sin') || estado.cat === 'sin') ops.push(['sin', 'Sin categoría', Logic.infoCategoria(null).color, n('sin')]);
    const nInc = l.filter((r) => r.incompleto).length;
    return `<div class="pills sueltas cat-pills">${ops.map(([k, t, col, num]) => `<button type="button" class="pill ${estado.cat === k ? 'on' : ''}" data-cat="${k}">${col ? `<span class="dot round" style="background:${col}"></span>` : ''}${t} <span class="mono xs muted">${num}</span></button>`).join('')}${nInc || estado.inc ? `<button type="button" class="pill ${estado.inc ? 'on' : ''}" data-inc title="Ver solo los trabajos no terminados"><span class="dot round" style="background:var(--red)"></span>No terminados <span class="mono xs muted">${nInc}</span></button>` : ''}</div>`;
  }
  const delCat = (rs, estado) => (estado.cat ? rs.filter((r) => catDe(r) === estado.cat) : rs).filter((r) => !estado.inc || r.incompleto);
  // Series del gráfico separadas por categoría (cada una con su color)
  function seriesCategoria(rs, de, txt) {
    const g = {};
    rs.forEach((r) => { if (r.incompleto) return; const y = de(r); if (y == null) return; const c = catDe(r); (g[c] = g[c] || []).push({ fecha: r.fecha, y, txt: txt(r), id: r.id }); });
    return [...CAT_ORDEN, 'sin'].filter((c) => g[c]).map((c) => { const i = Logic.infoCategoria(c); return { nombre: i.nombre, color: i.color, puntos: g[c] }; });
  }
  // Botón que alterna Ergómetro / Agua (y Otros si hay)
  function toggleMedio(rs, estado) {
    estadoSesiones(estado);
    const n = (m) => rs.filter((r) => medioDe(r) === m).length;
    const medios = MEDIOS.filter(([m]) => m !== 'otro' || n('otro') || estado.medio === 'otro');
    return `<div class="seg seg-medio" role="tablist">${medios.map(([m, t]) => `<button type="button" class="${estado.medio === m ? 'on' : ''}" data-medio="${m}">${m === 'ergo' ? ICON.ergo : m === 'agua' ? ICON.boat : ''}<span>${t}</span> <span class="mono xs muted">${n(m)}</span></button>`).join('')}</div>`;
  }
  const delMedio = (rs, estado) => rs.filter((r) => medioDe(r) === estadoSesiones(estado).medio);
  const sinAcentos = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  function filtrar(rs, estado, opts = {}) {
    const hoy = U.hoy();
    const desde = estado.per === '1m' ? U.addDias(hoy, -31) : estado.per === '3m' ? U.addDias(hoy, -92) : estado.per === 'anio' ? hoy.slice(0, 4) + '-01-01' : '0000';
    const palabras = sinAcentos(estado.q).split(/\s+/).filter(Boolean);
    let l = delCat(delMedio(rs, estado), estado).filter((r) => r.fecha >= desde);
    if (palabras.length) l = l.filter((r) => { const t = sinAcentos(`${opts.conNombre ? Logic.nombreDep(r.deportistaId) + ' ' : ''}${r.titulo} ${r.comentario || ''} ${U.fechaLarga(r.fecha)} ${U.fechaCorta(r.fecha)} ${r.metros || ''}`); return palabras.every((p) => t.includes(p)); });
    const ord = {
      nuevo: (a, b) => b.fecha.localeCompare(a.fecha) || (b.creado || '').localeCompare(a.creado || ''),
      viejo: (a, b) => a.fecha.localeCompare(b.fecha) || (a.creado || '').localeCompare(b.creado || ''),
      parcial: (a, b) => (a.parcial || 1e9) - (b.parcial || 1e9),
      metros: (a, b) => (b.metros || 0) - (a.metros || 0),
    }[estado.orden] || ((a, b) => b.fecha.localeCompare(a.fecha));
    return [...l].sort(ord);
  }
  function filaSesion(r, todos, conAnio, opts = {}) {
    const ant = r.incompleto ? null : todos.filter((x) => !x.incompleto && x.titulo === r.titulo && x.deportistaId === r.deportistaId && x.id !== r.id && x.parcial && (x.fecha < r.fecha || (x.fecha === r.fecha && (x.creado || '') < (r.creado || '')))).sort((a, b) => a.fecha.localeCompare(b.fecha)).slice(-1)[0];
    const d = ant && r.parcial ? r.parcial - ant.parcial : null;
    const f = U.parse(r.fecha);
    // Paladas: el promedio a la derecha y, si hay varias series, las de cada una ("24·24·28·32")
    const spmSer = (r.series || []).map((s) => s.spm).filter(Boolean).map((x) => Math.round(x));
    const spm = r.spm ? Math.round(r.spm) : spmSer.length ? Math.round(spmSer.reduce((a, x) => a + x, 0) / spmSer.length) : null;
    const spmTxt = spmSer.length > 1 && spmSer.length <= 12 && new Set(spmSer).size > 1 ? `spm ${spmSer.join('·')}` : '';
    return `<div class="sess-row" data-res="${r.id}"><span class="i" style="width:auto;min-width:22px;text-align:center">${f.getDate()}${conAnio ? `<div class="xs dim">${U.MESES_CORTO[f.getMonth()]}${String(f.getFullYear()).slice(2)}</div>` : ''}</span><div class="grow" style="min-width:0">${opts.conNombre ? `<div class="xs cyan ellipsis">${esc(Logic.nombreDep(r.deportistaId))}</div>` : ''}<b>${tagCategoria(r)}${r.incompleto ? '<span class="cat-tag" style="--c:var(--red)">No terminado</span>' : ''}${esc(r.titulo || 'Sesión')}</b><div class="xs muted ellipsis">${[r.metros ? Math.round(r.metros).toLocaleString('es-AR') + ' m' : '', r.tiempo ? U.fmtTiempo(r.tiempo) : '', spmTxt, r.comentario ? '“' + esc(r.comentario) + '”' : ''].filter(Boolean).join(' · ')}${r.fuente === 'foto' ? ' · 📷' : r.fuente === 'ergo' ? ' · 📶' : ''}</div></div>
      <div style="text-align:right;flex-shrink:0"><div class="mono">${U.fmtTiempo(r.parcial)}</div>${spm ? `<div class="xs mono muted">${spm} spm</div>` : ''}${d !== null ? `<div class="xs mono ${d > 0 ? 'red' : 'green'}">${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(1)}</div>` : ''}</div></div>`;
  }
  function listaHTML(rs, estado, todos, opts = {}) {
    const l = filtrar(rs, estado, opts);
    const nMedio = delCat(delMedio(rs, estado), estado).length;
    if (!l.length) return `<div class="empty small">${nMedio ? 'Ningún entrenamiento coincide con la búsqueda o el filtro.' : estado.medio === 'agua' ? 'Todavía no hay entrenamientos en el agua.' : estado.medio === 'ergo' ? 'Todavía no hay entrenamientos en el ergómetro.' : 'No hay otros entrenamientos.'}</div>`;
    const cab = `<div class="xs muted mb-s">${l.length === nMedio ? `${l.length} entrenamientos` : `${l.length} de ${nMedio} entrenamientos`} · ${U.fmtKm(l.reduce((a, r) => a + (r.metros || 0), 0))}</div>`;
    if (estado.orden !== 'nuevo' && estado.orden !== 'viejo') return cab + l.map((r) => filaSesion(r, todos, true, opts)).join('');
    const grupos = [];
    l.forEach((r) => { const k = r.fecha.slice(0, 7); const g = grupos[grupos.length - 1]; if (g && g.k === k) g.rs.push(r); else grupos.push({ k, rs: [r] }); });
    return cab + grupos.map((g) => {
      const [y, m] = g.k.split('-').map(Number);
      const mts = g.rs.reduce((a, r) => a + (r.metros || 0), 0);
      return `<div class="row between mt mb-s"><span class="eyebrow">${U.mesTitulo(y, m - 1)}</span><span class="xs muted">${g.rs.length} ${g.rs.length === 1 ? 'sesión' : 'sesiones'}${mts ? ' · ' + U.fmtKm(mts) : ''}</span></div>` + g.rs.map((r) => filaSesion(r, todos, false, opts)).join('');
    }).join('');
  }
  // Pinta buscador + filtros + lista en "el" (la lista se actualiza sin repintar la página)
  function montarSesiones(el, rs, estado, onAbrir, opts = {}) {
    estadoSesiones(estado);
    el.innerHTML = `<div class="filtros-ses">
        <div class="buscador">${ICON.search}<input class="input" type="search" data-ses-q placeholder="${opts.conNombre ? 'Buscar: remero, 2000, 45\', test…' : 'Buscar: 2000, 45\', viento, test…'}" value="${esc(estado.q)}"></div>
        <select class="input" data-ses-per>${[['todo', 'Todo'], ['1m', 'Último mes'], ['3m', 'Últimos 3 meses'], ['anio', 'Este año']].map(([k, t]) => `<option value="${k}" ${estado.per === k ? 'selected' : ''}>${t}</option>`).join('')}</select>
        <select class="input" data-ses-orden>${[['nuevo', 'Más nuevos'], ['viejo', 'Más viejos'], ['parcial', 'Mejor /500'], ['metros', 'Más metros']].map(([k, t]) => `<option value="${k}" ${estado.orden === k ? 'selected' : ''}>${t}</option>`).join('')}</select>
      </div><div class="mt-s" data-lista-ses></div>`;
    const lista = el.querySelector('[data-lista-ses]');
    const pintar = () => { lista.innerHTML = listaHTML(rs, estado, rs, opts); };
    pintar();
    el.querySelector('[data-ses-q]').addEventListener('input', (e) => { estado.q = e.target.value; pintar(); });
    el.querySelector('[data-ses-per]').onchange = (e) => { estado.per = e.target.value; pintar(); };
    el.querySelector('[data-ses-orden]').onchange = (e) => { estado.orden = e.target.value; pintar(); };
    lista.addEventListener('click', (e) => { const r = e.target.closest('[data-res]'); if (r) onAbrir(r.dataset.res); });
  }

  return { editorModal, tablaSeries, detalleModal, toggleMedio, delMedio, medioDe, montarSesiones, chipsCategoria, delCat, seriesCategoria, selectCategoria, tagCategoria };
})();
