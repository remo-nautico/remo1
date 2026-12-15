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
            series: ss,
            energia: f.energia ? Number(f.energia) : null,
            coste: f.coste ? Number(f.coste) : null,
            comentario: f.comentario,
            fuente: r.fuente || opts.fuente || 'manual',
            creado: r.creado || new Date().toISOString(),
            anotadoPor: DB.session.rol === 'entrenador' ? DB.session.nombre : undefined,
          }));
          if (f.entrenoId) {
            const a = Logic.asist(f.entrenoId, opts.deportistaId);
            if (!a || a.presente !== true) Logic.setAsist(f.entrenoId, opts.deportistaId, { presente: true, respuesta: (a && a.respuesta) || 'voy' });
          }
          close();
          U.toast('Resultado guardado', 'ok');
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
      html: `<div class="grid3 mb">${kpi('Metros', r.metros ?? '—')}${kpi('Tiempo', U.fmtTiempo(r.tiempo))}${kpi('/500', U.fmtTiempo(r.parcial), 'green')}${kpi('Vatios', r.vatios ?? '—')}${kpi('Spm', r.spm ?? '—')}${kpi('Pulso', r.ppm ?? '—')}</div>
        ${r.series && r.series.length ? tablaSeries(r) : ''}
        <div class="small muted mt">${[r.energia ? `Energía ${r.energia}/5` : '', r.coste ? `Coste ${r.coste}/10` : ''].filter(Boolean).join(' · ')}${r.comentario ? `<br>“${e(r.comentario)}”` : ''}</div>
        <div class="row gap end mt"><button class="btn" data-edit>${ICON.edit} Editar</button><button class="btn primary" data-close>Cerrar</button></div>`,
      onMount: (el, close) => { el.querySelector('[data-edit]').onclick = () => { close(); editorModal({ deportistaId: r.deportistaId, resultado: r, entreno: r.entrenoId ? DB.get('entrenos', r.entrenoId) : null, onGuardado: opts.onGuardado }); }; },
    });
  }

  return { editorModal, tablaSeries, detalleModal };
})();
