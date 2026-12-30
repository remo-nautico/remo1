/* ============================================================
   REMO · Pronóstico (agua)
   ------------------------------------------------------------
   Compara cualquier trabajo en el agua con el récord del mundo
   del mismo bote y categoría:
       pronóstico = tiempo del récord ÷ tiempo propio × 100
   Los récords son sobre 2000 m. Como el entrenamiento puede ser de
   otra distancia, se comparan los dos a ritmo de 500 m (en 2000 m
   da lo mismo que dividir los tiempos).
   - El entrenador carga los récords en Ajustes del club (ajustes/"records").
   - Cada categoría tiene sexo, botes y edad tope: con eso se propone
     sola la del deportista, que la puede cambiar al anotar (bote.cat).
   ============================================================ */
const Prono = (() => {
  const { esc, $, $$ } = U;
  const DISTANCIA = 2000;
  const SEXOS = { M: 'Masculino', F: 'Femenino', X: 'Mixto' };
  const SEXO_CORTO = { M: 'M', F: 'F', X: 'Mixto' };
  // Categorías de fábrica, hasta que el entrenador guarde las suyas.
  // hasta = edad que cumple en el año (null = sin tope) · auto = se propone sola (novicio y ligero no dependen de la edad)
  // t = récord del mundo en segundos por bote: { '1x': 390.7 }
  const BASE = [
    ['nov', 'Novicio', ['1x', '2x'], null, false],
    ['men', 'Menor', ['1x', '2x'], 16, true],
    ['jun', 'Junior', ['1x', '2x', '4x'], 18, true],
    ['s23', 'Sub 23', ['1x', '2x', '4x'], 22, true],
    ['sen', 'Senior', ['1x', '2x', '4x'], null, true],
    ['lig', 'Senior ligero', ['1x', '2x'], null, false],
  ];
  const DEF = BASE.flatMap(([id, nombre, botes, hasta, auto]) => ['M', 'F'].map((sexo) => ({ id: `${id}_${sexo.toLowerCase()}`, nombre, sexo, botes, hasta, auto, t: {} })));
  const categorias = () => { const a = DB.get('ajustes', 'records'); return a && Array.isArray(a.cats) ? a.cats : DEF; };
  const cat = (id) => categorias().find((c) => c.id === id) || null;
  const nombreDe = (c) => `${c.nombre} ${SEXO_CORTO[c.sexo] || ''}`.trim();
  const pctTxt = (p) => (p == null ? '—' : `${p.toFixed(2).replace('.', ',')}\u00a0%`);
  const tiene = (c, clase) => (c.botes || []).includes(clase);
  // Las categorías que corren ese bote (si no hay ninguna, todas)
  const deClase = (clase) => { const l = categorias().filter((c) => tiene(c, clase)); return l.length ? l : categorias(); };

  // La categoría que le toca por sexo y por la edad que cumple ese año, entre las que corren ese bote
  function sugerida(depId, fecha, clase) {
    const d = DB.get('deportistas', depId);
    if (!d || !d.sexo || !d.nacimiento) return null;
    const edad = Number(String(fecha || U.hoy()).slice(0, 4)) - Number(String(d.nacimiento).slice(0, 4));
    return deClase(clase).filter((c) => c.auto && c.sexo === d.sexo && (c.hasta == null || edad <= c.hasta))
      .sort((a, b) => (a.hasta ?? 999) - (b.hasta ?? 999))[0] || null;
  }
  const relacion = (record, parcial) => (record && parcial ? ((record / DISTANCIA) * 500 / parcial) * 100 : null);
  // → { cat, clase, record, pct }  (pct null si falta la categoría, el récord o el ritmo)
  function calcular({ depId, fecha, clase, catId, parcial }) {
    const c = cat(catId) || sugerida(depId, fecha, clase);
    const record = (c && c.t && c.t[clase]) || null;
    return { cat: c, clase, record, pct: relacion(record, parcial) };
  }
  // El de un resultado en el agua
  function de(r) {
    const b = Logic.boteDe(r);
    return b ? calcular({ depId: r.deportistaId, fecha: r.fecha, clase: b.clase, catId: b.cat, parcial: r.parcial }) : null;
  }
  // El de una serie suelta, con la misma categoría y bote
  const deRitmo = (p, parcial) => (p ? relacion(p.record, parcial) : null);

  const falta = (p) => (!p.cat ? 'Elegí la categoría para ver el pronóstico.'
    : !p.record ? `Falta el récord del mundo del ${p.clase} en ${nombreDe(p.cat)}. Lo carga el entrenador en Ajustes del club.`
      : 'Aparece cuando estén la distancia y el tiempo.');
  function html(p) {
    if (!p) return '';
    if (p.pct == null) return `<div class="prono"><div class="lbl">Pronóstico</div><div class="small muted">${esc(falta(p))}</div></div>`;
    return `<div class="prono row between gap"><div style="min-width:0"><div class="lbl">Pronóstico</div><div class="xs muted">${esc(nombreDe(p.cat))} · ${esc(p.clase)} · récord del mundo ${U.fmtTiempo(p.record)}</div></div><b class="mono green prono-n">${pctTxt(p.pct)}</b></div>`;
  }
  // Opciones para elegir la categoría de un bote. Si ya tenía otra guardada, se mantiene en la lista
  function selector(clase, sel) {
    const l = deClase(clase), extra = sel && !l.some((c) => c.id === sel) ? cat(sel) : null;
    return `<option value="">— Elegí la categoría —</option>${[...(extra ? [extra] : []), ...l].map((c) => `<option value="${esc(c.id)}" ${c.id === sel ? 'selected' : ''}>${esc(nombreDe(c))}</option>`).join('')}`;
  }

  /* ---------------- Club: tabla de récords (entrenador) ---------------- */
  const guardar = (cats) => DB.put('ajustes', { id: 'records', cats });
  function tablaHTML() {
    const l = categorias();
    const cols = Logic.CLASES.filter((k) => ['1x', '2x', '4x'].includes(k) || l.some((c) => tiene(c, k)));
    return `<div class="card mt" data-records><div class="eyebrow mb">Pronóstico · récords del mundo (${DISTANCIA} m)</div>
      <p class="small muted" style="margin-top:0">Al anotar un trabajo en el agua se calcula qué porcentaje del récord del mundo hizo: <b>récord ÷ su tiempo</b>. La categoría se propone sola por sexo y edad, y el deportista la puede cambiar. Tocá una categoría para cargar sus tiempos.</p>
      <div class="table-wrap"><table class="t records-t"><thead><tr><th>Categoría</th>${cols.map((k) => `<th class="r">${k}</th>`).join('')}</tr></thead><tbody>
      ${l.map((c) => `<tr class="click" data-record="${esc(c.id)}"><td><b>${esc(nombreDe(c))}</b><div class="xs muted">${!c.auto ? 'se elige a mano' : c.hasta == null ? 'sin tope de edad' : `hasta ${c.hasta} años`}</div></td>${cols.map((k) => `<td class="r num">${c.t && c.t[k] ? U.fmtTiempo(c.t[k]) : tiene(c, k) ? '<span class="amber">falta</span>' : ''}</td>`).join('')}</tr>`).join('')}
      </tbody></table></div>
      <button type="button" class="btn mt" data-record-nuevo>${ICON.plus} Categoría</button></div>`;
  }
  function editar(c, ok) {
    const nueva = !c;
    c = c || { id: U.uid('cat_'), nombre: '', sexo: 'M', botes: ['1x', '2x', '4x'], hasta: null, auto: false, t: {} };
    const campo = (k) => `<label class="field"><span class="small"><b>${k}</b> <span class="muted">${esc(Logic.NOMBRE_CLASE[k])}</span></span><input class="input mono" data-t="${k}" inputmode="decimal" autocomplete="off" placeholder="min:seg" value="${c.t && c.t[k] ? U.fmtTiempo(c.t[k]) : ''}"></label>`;
    const otros = Logic.CLASES.filter((k) => !tiene(c, k));
    U.modal({
      titulo: nueva ? 'Nueva categoría' : nombreDe(c), sub: 'Récords del mundo', ancho: 480, cuidar: true,
      html: `<form><div class="lbl mb-s">Récord del mundo en ${DISTANCIA} m</div>
        <div class="records-grid">${(c.botes || []).map(campo).join('')}</div>
        <div class="xs muted mb">Por ejemplo 6:30.7. Si el teclado no tiene “:”, escribí 6.30.7</div>
        ${otros.length ? `<details class="mb"><summary class="small muted">Agregar otros botes a esta categoría</summary><div class="records-grid mt-s">${otros.map(campo).join('')}</div></details>` : ''}
        <div class="form-grid">
          <div class="field"><label>Nombre</label><input name="nombre" maxlength="40" value="${esc(c.nombre)}" placeholder="Ej: Intermedia"></div>
          <div class="field"><label>Sexo</label><select name="sexo">${Object.entries(SEXOS).map(([k, t]) => `<option value="${k}" ${c.sexo === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
          <div class="field"><label>Hasta qué edad</label><input name="hasta" inputmode="numeric" value="${c.hasta ?? ''}" placeholder="Sin tope"></div></div>
        <label class="check mb-s"><input type="checkbox" name="auto" ${c.auto ? 'checked' : ''}> Proponerla sola según el sexo y la edad que cumple en el año</label>
        <div class="row gap end mt">${nueva ? '' : `<button type="button" class="btn danger" data-borrar>${ICON.trash} Borrar</button><span class="grow"></span>`}<button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary">Guardar</button></div></form>`,
      onMount: (el, close) => {
        $('form', el).onsubmit = (e) => {
          e.preventDefault();
          const d = U.formData(e.target), t = {};
          for (const inp of $$('[data-t]', el)) {
            if (!inp.value.trim()) continue;
            const v = U.leerTiempo(inp.value);
            // 2000 m entre 4 y 15 minutos: fuera de eso está mal escrito
            if (!v || v < 240 || v > 900) { U.toast(`Revisá el tiempo del ${inp.dataset.t}: es el de ${DISTANCIA} m, por ejemplo 6:30.7`, 'error'); inp.focus(); return; }
            t[inp.dataset.t] = +v.toFixed(2);
          }
          const h = U.leerNum(d.hasta);
          if (d.hasta.trim() && !h) { U.toast('La edad tiene que ser un número. Si no hay tope, dejala vacía.', 'error'); return; }
          if (!d.nombre.trim()) { U.toast('Poné el nombre de la categoría', 'error'); return; }
          const x = { id: c.id, nombre: d.nombre.trim(), sexo: d.sexo, hasta: h ? Math.round(h) : null, auto: !!d.auto, botes: Logic.CLASES.filter((k) => tiene(c, k) || t[k]), t };
          const l = categorias();
          guardar(nueva ? [...l, x] : l.map((y) => (y.id === c.id ? x : y)));
          close(); U.toast('Récords guardados', 'ok'); ok();
        };
        const b = $('[data-borrar]', el);
        if (b) b.onclick = async () => {
          if (!(await U.confirmar(`¿Borrar la categoría ${nombreDe(c)} con sus récords?`, { ok: 'Borrar', peligro: true }))) return;
          guardar(categorias().filter((y) => y.id !== c.id)); close(); ok();
        };
      },
    });
  }
  function montarTabla(main) {
    const caja = $('[data-records]', main);
    const pintar = () => { const n = document.createElement('div'); n.innerHTML = tablaHTML(); caja.innerHTML = n.firstElementChild.innerHTML; };
    U.on(caja, 'click', '[data-record]', (e, b) => editar(cat(b.dataset.record), pintar));
    U.on(caja, 'click', '[data-record-nuevo]', () => editar(null, pintar));
  }

  return { de, deRitmo, calcular, sugerida, categorias, cat, tiene, selector, html, pctTxt, tablaHTML, montarTabla };
})();
