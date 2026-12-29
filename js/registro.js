/* ============================================================
   REMO · Editor de resultados (compartido)
   Tabla de series editable + datos de la sesión. Lo usa el
   entrenador para anotar por un deportista y el deportista para
   revisar lo que leyó la IA antes de enviar.
   ============================================================ */
const Registro = (() => {
  const { esc } = U;

  /* ---------- Anotador de series (el mismo para todos: remo, agua, trote, foto y entrenador) ----------
     Cada serie tiene distancia y tiempo a la vista, con minutos y segundos por separado (el teclado
     numérico del celular no tiene ":"). Lo que se escribe queda como texto en `st`, así no se pierde
     si la pantalla se vuelve a pintar.
     corrido: fue una sola pieza sin pausas y cada fila es un parcial, no una serie.
     st = { corrido, por: 'dist' | 'tiempo' (qué es igual en todas), unidad: 'm' | 'km', filas: [{ dist, min, seg, spm, ppm }] } */
  const filaVacia = () => ({ dist: '', min: '', seg: '', spm: '', ppm: '' });
  // Trabajo de corrido: un solo bloque, o bloques sin descanso entre medio
  const planCorrido = (plan) => !!plan && plan.length > 0 && !plan.slice(0, -1).some((p) => p.descanso);
  const tituloCorrido = (t) => /^\s*(\d+:\d{2}(:\d{2})?(\.\d)?|[\d.,]+\s*(m|mts|km|k|min|'|’))\s*$/i.test(t || '');
  function estadoSeries({ series, plan, tipo, corrido, titulo, corregir = false }) {
    const km = Logic.porKm(tipo);
    const base = km ? 1000 : 500;
    // Una foto puede traer solo el ritmo y la distancia (o el tiempo): se completa lo que falta
    const completa = (s) => (!s.parcial || (s.metros && s.tiempo) ? s : { ...s, tiempo: s.tiempo || (s.metros ? (s.parcial * s.metros) / base : null), metros: s.metros || (s.tiempo ? Math.round((s.tiempo * base) / s.parcial) : null) });
    let leidas = series && series.length ? series.map(completa) : null;
    // El monitor mostraba el tiempo (o los metros) acumulados: se pasa a lo de cada parcial
    const arreglo = leidas && corregir ? Logic.desacumular(leidas, tipo) : null;
    if (arreglo) leidas = arreglo;
    const l = leidas || (plan || []).map((p) => ({ metros: p.tipo === 'dist' ? p.valor : null, tiempo: p.tipo === 'tiempo' ? p.valor : null }));
    const unidad = km && !l.some((s) => s.metros && s.metros < 1000) ? 'km' : 'm';
    const txt = (v) => (v == null || v === '' ? '' : String(v));
    const filas = l.map((s) => {
      const t = s.tiempo ? Math.round(s.tiempo * 10) : 0, seg = (t % 600) / 10;
      return { dist: s.metros ? String(unidad === 'km' ? +(s.metros / 1000).toFixed(3) : s.metros).replace('.', ',') : '', min: t ? String(Math.floor(t / 600)) : '', seg: t && seg ? (seg < 10 ? '0' : '') + String(seg).replace('.', ',') : '', spm: txt(s.spm), ppm: txt(s.ppm) };
    });
    return { corrido: !!(corrido ?? (arreglo || (leidas ? leidas.length > 1 && (tituloCorrido(titulo) || planCorrido(plan)) : planCorrido(plan)))), arreglado: !!arreglo, por: plan && plan.length && plan[0].tipo === 'tiempo' ? 'tiempo' : 'dist', unidad, filas: filas.length ? filas : [filaVacia()] };
  }
  function datosFila(x, unidad) {
    const tiempo = U.leerNum(x.min) * 60 + U.leerNum(x.seg);
    return { metros: (unidad === 'km' ? Math.round(U.leerNum(x.dist) * 1000) : U.leerMetros(x.dist)) || null, tiempo: tiempo ? +tiempo.toFixed(1) : null, spm: Math.round(U.leerNum(x.spm)) || null, ppm: Math.round(U.leerNum(x.ppm)) || null };
  }
  const kmTxt = (m) => `${String(+(m / 1000).toFixed(2)).replace('.', ',')} km`;
  // opts: { tipo, fuente, uno (una sola, en grande), spm, ppm (si se piden), alCambiar }
  function montarSeries(el, st, opts) {
    const o = { spm: true, ppm: true, ...opts };
    const raro = (p) => !!p && o.tipo !== 'otro' && o.tipo !== 'gimnasio' && (Logic.porKm(o.tipo) ? p < 120 || p > 1200 : p < 60 || p > 360);
    const ritmoTxt = (p) => (p ? `${U.fmtTiempo(p, Logic.porKm(o.tipo) ? 0 : 1)} ${Logic.etqRitmo(o.tipo)}${o.tipo === 'ergo' ? ` · ${U.vatiosDeParcial(p)} W` : ''}` : '');
    const inp = (k, x, ph, etq, modo = 'numeric') => `<input class="input" data-k="${k}" inputmode="${modo}" autocomplete="off" placeholder="${ph}" aria-label="${etq}" value="${esc(x[k])}">`;
    const nom = (n = 1) => (st.corrido ? (n === 1 ? 'parcial' : 'parciales') : n === 1 ? 'serie' : 'series');
    const Nom = (n) => nom(n)[0].toUpperCase() + nom(n).slice(1);
    function pintar() {
      const km = Logic.porKm(o.tipo), conSpm = o.spm && !km;
      const campos = (x, i) => {
        const de = o.uno ? '' : ` · ${nom()} ${i + 1}`;
        const dist = `<div class="sf-c"><span>${st.unidad === 'km' ? 'Kilómetros' : 'Metros'}</span>${inp('dist', x, st.unidad === 'km' ? 'Ej: 5,3' : 'Ej: 500', 'Distancia' + de, 'decimal')}</div>`;
        const tiempo = `<div class="sf-c sf-t"><span>Tiempo</span><div class="sf-tiempo">${inp('min', x, 'min', 'Minutos' + de)}<b>:</b>${inp('seg', x, 'seg', 'Segundos' + de, 'decimal')}</div></div>`;
        return (st.por === 'tiempo' ? tiempo + dist : dist + tiempo)
          + (conSpm ? `<div class="sf-c"><span>Paladas (spm)</span>${inp('spm', x, '—', 'Paladas por minuto' + de)}</div>` : '')
          + (o.ppm ? `<div class="sf-c"><span>Pulso (ppm)</span>${inp('ppm', x, '—', 'Pulso' + de)}</div>` : '');
      };
      el.innerHTML = `${o.uno ? '' : `<div class="sf-top">
          ${o.tipo === 'gimnasio' ? '' : `<div class="row gap-s"><span class="small muted">Fue</span><div class="seg">${[[1, 'de corrido'], [0, 'por series']].map(([k, t]) => `<button type="button" class="${!!k === !!st.corrido ? 'on' : ''}" data-corrido="${k}">${t}</button>`).join('')}</div></div>`}
          <div class="row gap-s"><span class="small muted">${Nom(2)}</span><button type="button" class="icon-btn sm" data-menos aria-label="Quitar ${nom()}" ${st.filas.length < 2 ? 'disabled' : ''}>−</button><b class="mono" data-n>${st.filas.length}</b><button type="button" class="icon-btn sm" data-sumar aria-label="Sumar ${nom()}">+</button></div>
          <div class="row gap-s"><span class="small muted">Por</span><div class="seg">${[['dist', 'distancia'], ['tiempo', 'tiempo']].map(([k, t]) => `<button type="button" class="${st.por === k ? 'on' : ''}" data-por="${k}">${t}</button>`).join('')}</div></div>
          ${km ? `<div class="row gap-s"><span class="small muted">En</span><div class="seg">${[['km', 'km'], ['m', 'metros']].map(([k, t]) => `<button type="button" class="${st.unidad === k ? 'on' : ''}" data-unidad="${k}">${t}</button>`).join('')}</div></div>` : ''}
        </div>
        ${st.arreglado ? '<div class="small cyan mb-s" data-arreglado>El monitor mostraba el tiempo o los metros acumulados: ya los pasé a lo de cada parcial. Revisá que esté bien.</div>' : st.corrido ? '<div class="small muted mb-s">Una sola pieza sin pausas. Cada parcial lleva solo su tiempo y sus metros. Si no tenés parciales, dejá uno con el total.</div>' : ''}`}
        <div class="sf-lista ${o.uno ? 'sf-uno' : ''}">${st.filas.map((x, i) => `<div class="sf" data-fila="${i}">
          <div class="row between gap-s sf-cab">${o.uno ? '' : `<span class="eyebrow muted">${Nom()} ${i + 1}</span>`}<span class="mono small green grow" style="text-align:right" data-ritmo></span>${o.uno || st.filas.length < 2 ? '' : `<button type="button" class="icon-btn sm" data-quitar aria-label="Quitar ${nom()} ${i + 1}">${ICON.x}</button>`}</div>
          <div class="sf-campos">${campos(x, i)}</div></div>`).join('')}</div>
        ${o.uno ? '' : `<button type="button" class="btn block mt-s" data-mas>${ICON.plus} Agregar ${nom()}</button>
        <div class="card tight mt-s row between gap"><span class="small muted">Total</span><b class="mono small" style="text-align:right" data-total></b></div>`}
        <div class="small amber mt-s" data-aviso hidden></div>
        <button type="button" class="btn block mt-s" data-acumulado hidden>El tiempo está acumulado: pasarlo a parciales</button>`;
      totales();
    }
    function resumen() {
      const ds = st.filas.map((x) => datosFila(x, st.unidad));
      return { ds, conAlgo: ds.filter((d) => d.metros || d.tiempo), completas: ds.filter((d) => d.metros && d.tiempo), malo: ds.some((d) => raro(Logic.ritmoTipo(o.tipo, d.metros, d.tiempo))) };
    }
    function totales() {
      const r = resumen();
      U.$$('[data-ritmo]', el).forEach((x, i) => { const p = Logic.ritmoTipo(o.tipo, r.ds[i].metros, r.ds[i].tiempo); x.textContent = ritmoTxt(p); x.classList.toggle('amber', raro(p)); x.classList.toggle('green', !raro(p)); });
      const tot = U.$('[data-total]', el);
      if (tot) {
        const t = Logic.armarResultado({ tipo: o.tipo, fuente: o.fuente, series: r.completas.length ? r.completas : r.conAlgo });
        tot.textContent = r.conAlgo.length ? [t.metros ? (Logic.porKm(o.tipo) ? kmTxt(t.metros) : `${t.metros.toLocaleString('es-AR')} m`) : '', t.tiempo ? U.fmtTiempo(t.tiempo) : '', ritmoTxt(t.parcial)].filter(Boolean).join(' · ') : '—';
      }
      const av = U.$('[data-aviso]', el);
      U.$('[data-acumulado]', el).hidden = o.uno || r.completas.length < r.ds.length || !Logic.desacumular(r.ds, o.tipo);
      av.hidden = !r.malo; av.textContent = r.malo ? 'Hay un ritmo que no parece posible (en amarillo): revisá la distancia y el tiempo.' : '';
    }
    const cambio = () => { if (o.alCambiar) o.alCambiar(); };
    // La serie nueva copia lo que es igual en todas: la distancia o el tiempo
    const nueva = () => { const u = st.filas[st.filas.length - 1] || filaVacia(); st.filas.push({ ...filaVacia(), ...(st.por === 'tiempo' ? { min: u.min, seg: u.seg } : { dist: u.dist }) }); };
    el.addEventListener('input', (e) => {
      const k = e.target.dataset.k; if (!k) return;
      const fila = e.target.closest('[data-fila]'), x = st.filas[Number(fila.dataset.fila)];
      x[k] = e.target.value;
      // Quien escribe el tiempo entero en "min": con "5:" o "5." pasa a los segundos; "1:47.6" pegado se reparte
      const corte = k === 'min' && /^(\d+)[:.,](.*)$/.exec(x.min.trim());
      if (corte) {
        const seg = U.$('[data-k=seg]', fila);
        if (corte[2]) { const t = Math.round((U.leerTiempo(x.min) || 0) * 10); x.min = String(Math.floor(t / 600)); x.seg = String((t % 600) / 10).replace('.', ','); } else x.min = corte[1];
        e.target.value = x.min; seg.value = x.seg; seg.focus(); if (!corte[2]) seg.select();
      }
      totales(); cambio();
    });
    // Enter pasa al campo que sigue
    el.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || !e.target.dataset.k) return;
      e.preventDefault();
      const l = U.$$('[data-k]', el), sig = l[l.indexOf(e.target) + 1];
      if (sig) { sig.focus(); sig.select(); } else e.target.blur();
    });
    U.on(el, 'click', '[data-mas]', () => {
      nueva(); pintar(); cambio();
      const f = U.$$('[data-fila]', el).pop(), x = st.filas[st.filas.length - 1];
      U.$(st.por === 'tiempo' ? (x.min || x.seg ? '[data-k=dist]' : '[data-k=min]') : (x.dist ? '[data-k=min]' : '[data-k=dist]'), f).focus();
    });
    U.on(el, 'click', '[data-sumar]', () => { if (st.filas.length < 60) { nueva(); pintar(); cambio(); } });
    U.on(el, 'click', '[data-menos]', () => {
      const d = datosFila(st.filas[st.filas.length - 1], st.unidad);
      if ((d.metros && d.tiempo) || d.spm || d.ppm) { U.toast(`${st.corrido ? 'El último parcial' : 'La última serie'} ya tiene datos: usá su ✕.`, 'error'); return; }
      st.filas.pop(); pintar(); cambio();
    });
    U.on(el, 'click', '[data-quitar]', (e, b) => { st.filas.splice(Number(b.closest('[data-fila]').dataset.fila), 1); pintar(); cambio(); });
    U.on(el, 'click', '[data-corrido]', (e, b) => { st.corrido = b.dataset.corrido === '1'; pintar(); cambio(); });
    U.on(el, 'click', '[data-acumulado]', () => {
      const x = Logic.desacumular(resumen().ds, o.tipo);
      if (x) { Object.assign(st, estadoSeries({ series: x, tipo: o.tipo, corrido: true }), { por: st.por, arreglado: true }); pintar(); cambio(); }
    });
    U.on(el, 'click', '[data-por]', (e, b) => { st.por = b.dataset.por; pintar(); });
    U.on(el, 'click', '[data-unidad]', (e, b) => {
      if (b.dataset.unidad === st.unidad) return;
      st.filas.forEach((x) => { const m = datosFila(x, st.unidad).metros; if (m) x.dist = b.dataset.unidad === 'm' ? String(m) : String(+(m / 1000).toFixed(3)).replace('.', ','); });
      st.unidad = b.dataset.unidad; pintar();
    });
    pintar();
    return {
      resumen,
      corrido: () => !!(o.uno || st.corrido),
      parcial: () => { const r = resumen(); return Logic.armarResultado({ tipo: o.tipo, fuente: o.fuente, series: r.completas }).parcial; },
      setTipo: (t) => { o.tipo = t; if (!Logic.porKm(t) && st.unidad === 'km') { st.filas.forEach((x) => { const m = datosFila(x, 'km').metros; if (m) x.dist = String(m); }); st.unidad = 'm'; } else if (Logic.porKm(t) && !resumen().ds.some((d) => d.metros)) st.unidad = 'km'; pintar(); },
      // Carga las series de un entreno del plan, si todavía no se anotó nada
      setPlan: (plan) => { if (resumen().ds.every((d) => !(d.metros && d.tiempo) && !d.spm && !d.ppm)) { Object.assign(st, estadoSeries({ plan, tipo: o.tipo })); pintar(); } },
      // Revisa antes de guardar y devuelve las series, o null si falta algo o la persona quiere corregir.
      // conservar: deja las incompletas sin preguntar (lo que vino de una foto o ya estaba guardado)
      async confirmar({ conservar = false, vacio = false } = {}) {
        const { conAlgo, completas, malo } = resumen();
        const seguir = (t) => U.confirmar(t, { ok: 'Seguir igual' });
        if (!conAlgo.length) { if (vacio) return []; U.toast(o.uno ? 'Anotá la distancia y el tiempo.' : `Anotá la distancia y el tiempo de al menos ${st.corrido ? 'un parcial' : 'una serie'}.`, 'error'); return null; }
        if (malo && !(await seguir('Hay un ritmo que no parece posible. ¿Seguir igual?'))) return null;
        const faltan = conAlgo.length - completas.length;
        if (!faltan || conservar) return conAlgo;
        if (completas.length) return (await seguir(faltan === 1 ? `Hay 1 ${nom()} sin completar que no se va a guardar. ¿Seguir igual?` : `Hay ${faltan} ${nom(2)} sin completar que no se van a guardar. ¿Seguir igual?`)) ? completas : null;
        const falta = conAlgo.every((d) => d.metros) ? 'el tiempo' : conAlgo.every((d) => d.tiempo) ? 'la distancia' : 'la distancia o el tiempo';
        return (await seguir(`Falta ${falta}: no se va a calcular el ritmo. ¿Seguir igual?`)) ? conAlgo : null;
      },
    };
  }
  // Series del plan para anotar. El trote es de corrido: 5 × 1 km sin descanso es un solo trote de 5 km
  function planAnotar(e) {
    const l = e ? U.seriesPlanas(e.bloques) : [];
    return l.length > 1 && Logic.porKm(e.tipo) && !l.some((p) => p.descanso) && l.every((p) => p.tipo === l[0].tipo) ? [{ tipo: l[0].tipo, valor: l.reduce((a, p) => a + p.valor, 0) }] : l;
  }
  // Nombre para una sesión fuera del plan: "8 × 500 m", "Trote 5,3 km", "3 × 10'"
  function tituloSeries(series, tipo, corrido) {
    if (!series.length) return '';
    // De corrido: el total de la pieza ("35' de corrido", "2000 m")
    if (corrido && series.length > 1) {
      const suma = (k) => series.reduce((a, s) => a + (s[k] || 0), 0), t = Math.round(suma('tiempo')), m = suma('metros');
      return `${Logic.porKm(tipo) ? 'Trote ' : ''}${m && m % 500 === 0 ? `${m} m` : t ? U.fmtDuracion(t) : `${m} m`} de corrido`;
    }
    const km = Logic.porKm(tipo), pre = km ? 'Trote ' : '', n = series.length, s = series[0];
    const dist = (m) => (km && m >= 1000 ? kmTxt(m) : `${m} m`), rep = n > 1 ? `${n} × ` : '';
    if (s.metros && series.every((x) => x.metros === s.metros)) return pre + rep + dist(s.metros);
    if (s.tiempo && series.every((x) => x.tiempo === s.tiempo)) return pre + rep + (U.fmtDuracion(Math.round(s.tiempo)) || U.fmtTiempo(s.tiempo));
    return `${pre}${n} series`;
  }

  // La IA puede llamar "7 × 5:00" a un trabajo de corrido: si no viene del plan, se le pone el nombre correcto
  const tituloFinal = (t, ss, tipo, corrido, delPlan) => (t && !(corrido && !delPlan && ss.length > 1 && Logic.intervalos(t)) ? t : tituloSeries(ss, tipo, corrido));

  /* ---------- Bote del trabajo en el agua (clase, bote, asiento, tripulación y condiciones) ---------- */
  // Bote propuesto: el guardado, el que armó el entrenador para el entreno o el último que usó
  function botePropuesto(depId, r, entrenoId) {
    const guardado = r && r.tipo === 'agua' ? Logic.boteDe(r) : null;
    if (guardado) return guardado;
    const delPlan = entrenoId ? Logic.boteDe({ tipo: 'agua', entrenoId, deportistaId: depId }) : null;
    if (delPlan) return delPlan;
    const ult = Logic.ultimoBote(depId);
    if (ult) return { clase: ult.clase, barcoId: ult.barcoId || null, nombre: ult.nombre || null, asiento: ult.clase === '1x' ? 0 : ult.asiento, tripulacion: ult.clase === '1x' ? [depId] : (ult.tripulacion || []) };
    return { clase: '1x', barcoId: null, nombre: null, asiento: 0, tripulacion: [depId] };
  }
  // Deja la tripulación del largo del bote y al deportista en su asiento
  function normalizarBote(b, depId) {
    const n = Logic.PLAZAS[b.clase] || 1;
    const asiento = Math.min(Math.max(0, Number(b.asiento) || 0), n - 1);
    const trip = Array.from({ length: n }, (_, i) => (b.tripulacion || [])[i] || null).map((d) => (d === depId ? null : d));
    trip[asiento] = depId;
    return { ...b, asiento, tripulacion: trip };
  }
  function boteHTML(b, cond, depId) {
    const n = Logic.PLAZAS[b.clase] || 1;
    const barcos = DB.all('barcos').filter((x) => x.clase === b.clase && !x.retirado).sort((x, y) => x.nombre.localeCompare(y.nombre));
    const deps = Logic.activos().filter((d) => d.id !== depId).sort((x, y) => x.nombre.localeCompare(y.nombre));
    const opDep = (sel) => `<option value="">— vacío —</option>${deps.map((d) => `<option value="${d.id}" ${sel === d.id ? 'selected' : ''}>${esc(d.nombre)}</option>`).join('')}`;
    return `<div class="bote-clases">${Logic.CLASES.map((c) => `<button type="button" class="pill ${c === b.clase ? 'on solid' : ''}" data-bote-clase="${c}" title="${esc(Logic.NOMBRE_CLASE[c])}">${c}</button>`).join('')}</div>
      <div class="xs muted mt-s mb-s">${esc(Logic.NOMBRE_CLASE[b.clase] || '')}</div>
      <div class="form-grid">
        <div class="field ${n > 1 ? '' : 'full'}"><label>Bote</label><select name="bote_barco"><option value="">— Sin especificar —</option>${barcos.map((x) => `<option value="${x.id}" ${x.id === b.barcoId ? 'selected' : ''}>${esc(x.nombre)}</option>`).join('')}</select></div>
        ${n > 1 ? `<div class="field"><label>Tu asiento</label><select name="bote_asiento">${Array.from({ length: n }, (_, i) => `<option value="${i}" ${i === b.asiento ? 'selected' : ''}>${esc(Logic.nombreAsiento(b.clase, i))}</option>`).join('')}</select></div>` : ''}
      </div>
      ${n > 1 ? `<div class="lbl mb-s">Tripulación</div><div class="bote-trip">${b.tripulacion.map((d, i) => `<div class="row gap-s"><span class="xs muted" style="width:92px;flex-shrink:0">${esc(Logic.nombreAsiento(b.clase, i))}</span>${i === b.asiento ? `<b class="small cyan grow">${esc(Logic.nombreDep(depId))} (vos)</b>` : `<select class="input sm" name="bote_t_${i}" style="flex:1;min-width:0">${opDep(d)}</select>`}</div>`).join('')}</div>` : ''}
      <div class="field mt-s"><label>Categoría</label><select name="bote_cat">${Prono.selector(b.clase, b.cat)}</select></div>
      <div data-prono class="mb"></div>
      <div class="form-grid mt-s">
        <div class="field"><label>Viento</label><select name="cond_viento"><option value="">—</option>${Object.entries(Logic.VIENTOS).map(([k, t]) => `<option value="${k}" ${cond && cond.viento === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
        <div class="field"><label>Agua</label><select name="cond_agua"><option value="">—</option>${Object.entries(Logic.AGUAS).map(([k, t]) => `<option value="${k}" ${cond && cond.agua === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      </div>`;
  }
  // Lee lo que está en pantalla (sin perder lo elegido al cambiar de clase o de asiento)
  function leerBoteDe(cont, b, depId) {
    const g = (n) => { const x = U.$(`[name=${n}]`, cont); return x ? x.value : ''; };
    const trip = b.tripulacion.map((d, i) => (i === b.asiento ? depId : (U.$(`[name=bote_t_${i}]`, cont) ? g(`bote_t_${i}`) || null : d)));
    const barcoId = g('bote_barco') || null;
    const barco = barcoId ? DB.get('barcos', barcoId) : null;
    return { bote: { clase: b.clase, barcoId, nombre: barco ? barco.nombre : null, asiento: b.asiento, tripulacion: trip, cat: g('bote_cat') || null }, condiciones: { viento: g('cond_viento') || null, agua: g('cond_agua') || null } };
  }
  // Monta el bloque en "cont" y devuelve { leer(), set(bote, condiciones), prono() }
  // datos(): { parcial, fecha } del trabajo, para mostrar el pronóstico mientras se elige
  function montarBote(cont, depId, inicial, condInicial, alCambiar, datos = () => ({})) {
    let b = normalizarBote(inicial, depId), cond = condInicial || {};
    let elegida = !!b.cat; // la categoría la eligió la persona: no se vuelve a proponer
    const prono = () => { const s = U.$('[name=bote_cat]', cont), x = datos(); U.$('[data-prono]', cont).innerHTML = s.value ? Prono.html(Prono.calcular({ depId, fecha: x.fecha, clase: b.clase, catId: s.value, parcial: x.parcial })) : '<div class="xs muted">Elegí la categoría para ver el pronóstico.</div>'; };
    const pintar = () => { if (!elegida) { const c = Prono.sugerida(depId, datos().fecha, b.clase); b.cat = c ? c.id : null; } cont.innerHTML = boteHTML(b, cond, depId); prono(); if (alCambiar) alCambiar(); };
    const leer = () => { const x = leerBoteDe(cont, b, depId); b = x.bote; cond = x.condiciones; return { bote: { ...b, tripulacion: [...b.tripulacion] }, condiciones: { ...cond } }; };
    cont.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-bote-clase]');
      if (!btn) return;
      leer();
      const clase = btn.dataset.boteClase;
      if (clase === b.clase) return;
      const n = Logic.PLAZAS[clase] || 1;
      const otros = b.tripulacion.filter((d) => d && d !== depId);
      const trip = Array.from({ length: n }, () => null);
      const asiento = Math.min(b.asiento, n - 1);
      trip[asiento] = depId;
      for (let i = 0, k = 0; i < n && k < otros.length; i++) if (!trip[i]) trip[i] = otros[k++];
      // La categoría elegida se mantiene solo si también corre el bote nuevo
      const c = elegida && Prono.cat(b.cat);
      elegida = !!(c && Prono.tiene(c, clase));
      b = { clase, barcoId: null, nombre: null, asiento, tripulacion: trip, cat: elegida ? c.id : null };
      pintar();
    });
    cont.addEventListener('change', (e) => {
      if (e.target.name === 'bote_cat') { elegida = !!e.target.value; b.cat = e.target.value || null; prono(); }
      if (e.target.name !== 'bote_asiento') { if (alCambiar) alCambiar(); return; }
      leer();
      const nuevo = Number(e.target.value), viejo = b.tripulacion.indexOf(depId);
      const trip = [...b.tripulacion];
      trip[viejo] = trip[nuevo] === depId ? null : trip[nuevo];
      trip[nuevo] = depId;
      b = { ...b, asiento: nuevo, tripulacion: trip };
      pintar();
    });
    pintar();
    return { leer, prono, set: (nb, nc) => { b = normalizarBote(nb, depId); elegida = !!b.cat; cond = nc || cond; pintar(); } };
  }
  // Resultado de un compañero a partir del propio (mismas series y bote, sin pulso ni sensaciones)
  function resultadoCompanero(base, depId, existente) {
    const b = base.bote;
    const ss = base.series.map((s, i) => ({ ...s, ppm: existente && existente.series && existente.series[i] ? existente.series[i].ppm ?? null : null }));
    return Logic.armarResultado({
      ...(existente || {}),
      id: existente ? existente.id : Logic.idResultado(base.entrenoId, depId),
      deportistaId: depId, entrenoId: base.entrenoId, fecha: base.fecha, tipo: 'agua', titulo: base.titulo,
      categoria: base.categoria, incompleto: base.incompleto, series: ss, corrido: !!base.corrido,
      bote: { ...b, asiento: b.tripulacion.indexOf(depId) }, condiciones: base.condiciones, grupo: base.grupo,
      energia: existente ? existente.energia ?? null : null, coste: existente ? existente.coste ?? null : null, comentario: existente ? existente.comentario || '' : '',
      fuente: existente ? existente.fuente : 'tripulacion', creado: existente ? existente.creado : new Date().toISOString(),
      anotadoPor: base.anotadoPor, anotadoPorId: base.anotadoPorId, anotadoPorRol: base.anotadoPorRol,
    });
  }
  // Resultado ya existente de un compañero para el mismo trabajo (mismo entreno o mismo grupo)
  const existenteDe = (base, depId) => (base.entrenoId ? Logic.resultadoDe(base.entrenoId, depId) : null) || (base.grupo ? DB.where('resultados', (x) => x.grupo === base.grupo && x.deportistaId === depId)[0] : null) || null;

  // opts: { deportistaId, entreno, resultado, series, fuente, titulo, onGuardado, fotos }
  function editorModal(opts) {
    const r = opts.resultado || opts.sensaciones || {};
    const e = opts.entreno || null;
    const dep = DB.get('deportistas', opts.deportistaId);
    const tipo = r.tipo || (e && e.tipo) || opts.tipo || 'ergo';
    // Los de las últimas 3 semanas y siempre el que ya tiene: si no, al guardar uno viejo quedaba como sesión libre
    const entActual = r.entrenoId || (e && e.id);
    const entrenosDep = dep ? DB.where('entrenos', (x) => x.id === entActual || (x.fecha <= U.hoy() && x.fecha >= U.addDias(U.hoy(), -21))).sort((a, b) => b.fecha.localeCompare(a.fecha)) : [];
    const html = `
      <form class="reg-form">
        ${opts.fotos && opts.fotos.length ? `<div class="thumbs mb">${opts.fotos.map((f) => `<img src="${f.url}" alt="">`).join('')}</div>` : ''}
        <div class="form-grid">
          <div class="field"><label>Fecha</label><input type="date" name="fecha" value="${esc(r.fecha || (e && e.fecha) || opts.fecha || U.hoy())}"></div>
          <div class="field"><label>Tipo</label><select name="tipo">${Object.entries(Logic.TIPOS).map(([k, t]) => `<option value="${k}" ${k === tipo ? 'selected' : ''}>${t.nombre}</option>`).join('')}</select></div>
          <div class="field full"><label>Entreno del plan</label>
            <select name="entrenoId"><option value="">— Sesión libre (no está en el plan) —</option>
              ${entrenosDep.map((x) => `<option value="${x.id}" ${entActual === x.id ? 'selected' : ''}>${U.fechaCorta(x.fecha)} · ${esc(x.titulo)}</option>`).join('')}
            </select></div>
          <div class="field full"><label>Descripción</label><input name="titulo" value="${esc(r.titulo || (e && e.titulo) || opts.titulo || '')}" placeholder="Ej: 8 × 500 m r 2'"></div>
          <label class="check full mb-s"><input type="checkbox" name="incompleto" ${r.incompleto ? 'checked' : ''}> No lo terminé <span class="xs muted">(queda anotado pero no cuenta para marcas ni rankings)</span></label>
          ${DB.session.rol === 'entrenador' ? `<div class="field full"><label>Zona</label><select name="categoria">${selectCategoria(r.catEntrenador ? Logic.normZona(r.categoria) : '', Logic.categoriaDe({ ...r, categoria: null, catEntrenador: false, entrenoId: r.entrenoId || (e && e.id) || null }), 'Como el entreno / automática')}</select></div>` : ''}
        </div>
        <div class="bote-box mb" data-bote-wrap ${tipo === 'agua' ? '' : 'hidden'}>
          <div class="lbl mb-s">${ICON.boat} Bote</div>
          <div data-bote></div>
          ${DB.session.rol === 'entrenador' ? `<label class="check mt-s" data-trip-wrap hidden><input type="checkbox" name="a_tripulacion" checked> <span>Anotar lo mismo a la tripulación: <b data-trip-nombres></b> <span class="xs muted">(mismas series; el pulso y las sensaciones quedan para cada uno)</span></span></label>` : ''}
        </div>
        <div class="lbl mb-s">Series</div>
        <div data-series-ed></div>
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
      cuidar: true,
      html,
      onMount: (el, close) => {
        el.querySelectorAll('.thumbs img').forEach((img) => { img.onclick = () => Fotos.verGrande(img.src); });
        const selTipo = U.$('[name=tipo]', el);
        // Bote: se muestra solo para el agua
        const wrapBote = U.$('[data-bote-wrap]', el);
        const tripWrap = U.$('[data-trip-wrap]', el);
        const actualizarTrip = () => {
          if (!tripWrap || !boteCtl) return;
          const { bote } = boteCtl.leer();
          const otros = bote.tripulacion.filter((d) => d && d !== opts.deportistaId);
          tripWrap.hidden = !otros.length;
          U.$('[data-trip-nombres]', el).textContent = otros.map((d) => Logic.nombreDep(d)).join(', ');
        };
        let boteCtl = null, series = null;
        const datosProno = () => ({ parcial: series && series.parcial(), fecha: U.$('[name=fecha]', el).value });
        boteCtl = montarBote(U.$('[data-bote]', el), opts.deportistaId, botePropuesto(opts.deportistaId, r, r.entrenoId || (e && e.id)), r.condiciones, actualizarTrip, datosProno);
        actualizarTrip();
        const fuente = r.fuente || opts.fuente || 'manual';
        series = montarSeries(U.$('[data-series-ed]', el), estadoSeries({ series: opts.series || r.series, plan: planAnotar(e), tipo, corrido: r.corrido, titulo: r.titulo || opts.titulo, corregir: fuente !== 'manual' }), { tipo, fuente, alCambiar: () => boteCtl.prono() });
        boteCtl.prono();
        const ent = U.$('[name=entrenoId]', el);
        const verBote = () => { wrapBote.hidden = selTipo.value !== 'agua'; series.setTipo(selTipo.value); };
        selTipo.addEventListener('change', verBote);
        ent.onchange = () => {
          const x = DB.get('entrenos', ent.value);
          if (x) {
            U.$('[name=titulo]', el).value = x.titulo; U.$('[name=fecha]', el).value = x.fecha; selTipo.value = x.tipo;
            if (x.tipo === 'agua') { const delPlan = Logic.boteDe({ tipo: 'agua', entrenoId: x.id, deportistaId: opts.deportistaId }); if (delPlan) boteCtl.set(delPlan); }
            verBote();
            if (!r.id && !opts.series) series.setPlan(planAnotar(x));
          }
        };
        const borrar = U.$('[data-borrar]', el);
        if (borrar) borrar.onclick = async () => {
          if (!(await U.confirmar('¿Borrar este resultado?', { ok: 'Borrar', peligro: true }))) return;
          DB.del('resultados', r.id); close(); U.toast('Resultado borrado'); if (opts.onGuardado) opts.onGuardado(null);
        };
        let guardando = false;
        U.$('form', el).onsubmit = async (ev) => {
          ev.preventDefault();
          if (guardando) return; guardando = true;
          const f = U.formData(ev.target);
          const ss = await series.confirmar({ conservar: !!opts.resultado || !!opts.series, vacio: f.tipo === 'gimnasio' }).finally(() => { guardando = false; });
          if (!ss || !el.isConnected) return;
          // Ese entreno ya tenía otro resultado: no se pisa sin avisar
          const otro = f.entrenoId ? Logic.resultadoDe(f.entrenoId, opts.deportistaId) : null;
          if (otro && otro.id !== r.id) {
            guardando = true;
            const si = await U.confirmar('Ese entreno ya tiene un resultado anotado. ¿Reemplazarlo por este?', { ok: 'Reemplazar', peligro: true });
            guardando = false;
            if (!si || !el.isConnected) return;
          }
          const enAgua = f.tipo === 'agua';
          const bc = enAgua ? boteCtl.leer() : null;
          const companeros = enAgua ? bc.bote.tripulacion.filter((d) => d && d !== opts.deportistaId) : [];
          if (otro && !Logic.puede('del', 'resultados', otro)) { U.toast('Ese entreno ya tiene un resultado y no tenés permiso para reemplazarlo.', 'error'); return; }
          const res = DB.put('resultados', Logic.armarResultado({
            ...r,
            id: r.id || Logic.idResultado(f.entrenoId, opts.deportistaId),
            deportistaId: opts.deportistaId,
            entrenoId: f.entrenoId || null,
            fecha: f.fecha, tipo: f.tipo, titulo: tituloFinal(f.titulo, ss, f.tipo, series.corrido(), !!f.entrenoId) || 'Sesión', corrido: series.corrido(),
            ...(DB.session.rol === 'entrenador' ? { categoria: f.categoria || null, catEntrenador: !!f.categoria } : {}),
            incompleto: !!f.incompleto,
            series: ss,
            energia: f.energia ? Number(f.energia) : null,
            coste: f.coste ? Number(f.coste) : null,
            comentario: f.comentario,
            fuente: r.fuente || opts.fuente || 'manual',
            creado: r.creado || new Date().toISOString(),
            ...(opts.resultado ? { anotadoPor: r.anotadoPor, anotadoPorId: r.anotadoPorId, anotadoPorRol: r.anotadoPorRol } : Logic.firma()),
            bote: enAgua ? bc.bote : null,
            condiciones: enAgua && (bc.condiciones.viento || bc.condiciones.agua) ? bc.condiciones : null,
            grupo: enAgua && companeros.length ? r.grupo || U.uid() : null,
          }));
          if (otro && otro.id !== res.id) DB.del('resultados', otro.id);
          // El entrenador puede anotar el mismo trabajo a toda la tripulación de una vez
          let nTrip = 0;
          if (enAgua && companeros.length && f.a_tripulacion && DB.session.rol === 'entrenador') {
            companeros.forEach((d) => { DB.put('resultados', resultadoCompanero(res, d, existenteDe(res, d))); nTrip++; });
          }
          if (typeof Fotos !== 'undefined') Fotos.resolver(opts.deportistaId, res.entrenoId, null, res);
          quitarAusencia(res.entrenoId, opts.deportistaId);
          close();
          U.toast(nTrip ? `Resultado guardado para toda la tripulación (${nTrip + 1})` : 'Resultado guardado', 'ok');
          if (opts.onGuardado) opts.onGuardado(res);
        };
      },
    });
  }

  // Bote, tripulación y condiciones de un trabajo en el agua
  function boteDetalle(r) {
    const b = Logic.boteDe(r);
    const c = r.condiciones || {};
    const cond = [c.viento ? Logic.VIENTOS[c.viento] : '', c.agua ? Logic.AGUAS[c.agua] : ''].filter(Boolean);
    if (!b && !cond.length) return '';
    const comp = Logic.companerosDe(r);
    return `<div class="card tight mb bote-det">${b ? `<div class="small">${ICON.boat} <b>${esc(b.clase)}</b> <span class="muted">${esc(Logic.NOMBRE_CLASE[b.clase] || '')}</span>${b.nombre ? ` · <b>${esc(b.nombre)}</b>` : ''}${(Logic.PLAZAS[b.clase] || 1) > 1 && b.asiento != null ? ` · ${esc(Logic.nombreAsiento(b.clase, b.asiento))}` : ''}</div>
      ${comp.length ? `<div class="xs muted mt-s">Con ${esc(comp.map((d) => Logic.nombreDep(d)).join(', '))}</div>` : ''}` : ''}
      ${cond.length ? `<div class="row gap-s wrap mt-s">${cond.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}${b ? `<div class="mt-s">${Prono.html(Prono.de(r))}</div>` : ''}</div>`;
  }

  // Tabla de solo lectura de un resultado
  function tablaSeries(r) {
    if (!r || !r.series || !r.series.length) return '<div class="small muted">Sin series anotadas.</div>';
    // En el agua, en lugar de los vatios va el pronóstico de cada serie
    const p = Prono.de(r), pr = p && p.record;
    return `<div class="table-wrap"><table class="t series-t">
      <thead><tr><th>#</th><th class="r">Metros</th><th class="r">Tiempo</th><th class="r">${Logic.etqRitmo(r.tipo)}</th><th class="r">${pr ? 'Prono' : 'Vatios'}</th><th class="r">Spm</th><th class="r">Ppm</th></tr></thead>
      <tbody>${r.series.map((s, i) => `<tr><td class="mono dim">${i + 1}</td><td class="r num">${s.metros ?? '—'}</td><td class="r num">${U.fmtTiempo(s.tiempo)}</td><td class="r num">${U.fmtTiempo(s.parcial)}</td><td class="r num">${pr ? Prono.pctTxt(Prono.deRitmo(p, s.parcial)) : s.vatios ?? '—'}</td><td class="r num">${s.spm ?? '—'}</td><td class="r num">${s.ppm ?? '—'}</td></tr>`).join('')}
      <tr><td class="mono green">Σ</td><td class="r num">${r.metros ?? '—'}</td><td class="r num">${U.fmtTiempo(r.tiempo)}</td><td class="r num green">${U.fmtTiempo(r.parcial)}</td><td class="r num">${pr ? Prono.pctTxt(p.pct) : r.vatios ?? '—'}</td><td class="r num">${r.spm ?? '—'}</td><td class="r num">${r.ppm ?? '—'}</td></tr>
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
      titulo: r.titulo || 'Sesión', sub: [dep, U.fechaLarga(r.fecha), tipo, r.corrido && r.series && r.series.length > 1 ? 'de corrido' : ''].filter(Boolean).join(' · '), ancho: 560,
      html: `<div class="row gap wrap mb-s">${tagCategoria(r, true)}${r.incompleto ? '<span class="tag red">No terminado</span>' : ''}${puedeZona(r) ? `<button type="button" class="btn sm" data-zona style="margin-left:auto">${ICON.edit} Cambiar zona</button>` : ''}</div>${r.tipo === 'agua' ? boteDetalle(r) : ''}<div class="grid3 mb">${kpi('Metros', r.metros ?? '—')}${kpi('Tiempo', U.fmtTiempo(r.tiempo))}${kpi(Logic.porKm(r.tipo) ? 'Ritmo /km' : '/500', U.fmtTiempo(r.parcial), 'green')}${kpi('Vatios', r.vatios ?? '—')}${kpi('Spm', r.spm ?? '—')}${kpi('Pulso', r.ppm ?? '—')}</div>
        ${r.series && r.series.length ? tablaSeries(r) : ''}
        ${Graficos.hay(r) ? `<button class="btn block mt" data-graficos>${ICON.chart} Ver gráficos y más datos</button>` : ''}
        <div class="small muted mt">${[r.energia ? `Energía ${r.energia}/5` : '', r.coste ? `Coste ${r.coste}/10` : ''].filter(Boolean).join(' · ')}${r.comentario ? `<br>“${e(r.comentario)}”` : ''}</div>
        <div class="xs dim mt-s">${ICON.user} ${e(Logic.quienAnoto(r))}${r.creado ? ' · ' + e(U.cuando(r.creado.slice(0, 10))) + ' ' + e(new Date(r.creado).toTimeString().slice(0, 5)) : ''}</div>
        <div class="row gap end mt wrap"><button class="btn ${r.incompleto ? '' : 'ghost'}" data-incompleto>${r.incompleto ? `${ICON.check} Marcar como terminado` : `${ICON.x} No terminado`}</button><span class="grow"></span><button class="btn" data-edit>${ICON.edit} Editar</button><button class="btn primary" data-close>Cerrar</button></div>`,
      onMount: (el, close) => {
        const g = el.querySelector('[data-graficos]'); if (g) g.onclick = () => Graficos.abrir(r);
        el.querySelector('[data-incompleto]').onclick = () => {
          const nuevo = DB.put('resultados', { ...r, incompleto: !r.incompleto });
          close(); U.toast(nuevo.incompleto ? 'Marcado como no terminado' : 'Marcado como terminado', 'ok');
          if (opts.onGuardado) opts.onGuardado(nuevo); else App.route();
        };
        const bz = el.querySelector('[data-zona]');
        if (bz) bz.onclick = () => zonaModal({ resultado: r, onOk: (nuevo) => { close(); if (opts.onGuardado) opts.onGuardado(nuevo); else App.route(); } });
        el.querySelector('[data-edit]').onclick = () => { close(); editorModal({ deportistaId: r.deportistaId, resultado: r, entreno: r.entrenoId ? DB.get('entrenos', r.entrenoId) : null, onGuardado: opts.onGuardado }); }; },
    });
  }

  /* ---------- No fue a entrenar ---------- */
  function quitarAusencia(entrenoId, depId) {
    if (Logic.ausenciaDe(entrenoId, depId)) DB.del('asistencia', Logic.idAusencia(entrenoId, depId));
  }
  // El deportista avisa que no fue con un solo toque (sin motivo). Otro toque lo deshace.
  function marcarNoFui(ent, depId, onOk) {
    if (!ent || !depId) return;
    if (Logic.ausenciaDe(ent.id, depId)) {
      quitarAusencia(ent.id, depId);
      U.toast(DB.session.rol === 'entrenador' ? `${Logic.nombreDep(depId)} ya no figura como ausente` : ent.fecha < U.hoy() ? 'Listo, figura que fuiste' : 'Listo, figura que vas', 'ok');
    } else {
      DB.put('asistencia', {
        id: Logic.idAusencia(ent.id, depId), tipo: 'ausente', entrenoId: ent.id, deportistaId: depId, fecha: ent.fecha,
        motivo: null, nota: '', marcadoPor: DB.session.nombre || null, marcadoPorId: DB.session.userId || null, creado: new Date().toISOString(),
      });
      U.toast(DB.session.rol === 'entrenador' ? `${Logic.nombreDep(depId)}: marcado que no fue` : ent.fecha < U.hoy() ? 'Listo: tu entrenador ya sabe que no fuiste' : 'Listo: tu entrenador ya sabe que no vas', 'ok');
    }
    if (onOk) onOk();
  }
  // opts: { entreno, deportistaId, onOk }
  function ausenciaModal(opts) {
    const ent = opts.entreno, depId = opts.deportistaId;
    if (!ent || !depId) return;
    const yo = DB.session.rol !== 'entrenador';
    const prev = Logic.ausenciaDe(ent.id, depId);
    const res = Logic.resultadoDe(ent.id, depId);
    U.modal({
      titulo: yo ? 'No fui a entrenar' : `${Logic.nombreDep(depId)} no fue`, sub: `${ent.titulo || 'Entreno'} · ${U.fechaLarga(ent.fecha)}`, ancho: 460,
      html: `<form class="col gap" data-aus>
        ${res ? '<div class="card tight small amber">Ya hay un resultado anotado para este entreno. Si marcás que no fue, el resultado se borra.</div>' : ''}
        <div><div class="lbl mb-s">¿Por qué?</div><div class="tuto-ops" style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
          ${Object.entries(Logic.MOTIVOS_AUS).map(([k, t]) => `<label class="tuto-op"><input type="radio" name="motivo" value="${k}" ${prev && prev.motivo === k ? 'checked' : ''}><span>${t}</span></label>`).join('')}
        </div></div>
        <label><span class="lbl">Comentario (opcional)</span><textarea class="input" name="nota" rows="2" maxlength="200" placeholder="${yo ? 'Ej.: tengo fiebre, vuelvo el jueves' : 'Ej.: avisó por WhatsApp'}">${U.esc(prev ? prev.nota || '' : '')}</textarea></label>
        <div class="xs muted">${yo ? 'Le llega a tu entrenador y este entreno deja de figurar como pendiente.' : 'Deja de figurar como pendiente de anotar.'}</div>
        <div class="row gap end wrap">
          ${prev ? '<button type="button" class="btn ghost danger" data-deshacer>Sí fue: deshacer</button><span class="grow"></span>' : ''}
          <button type="button" class="btn ghost" data-close>Cancelar</button>
          <button type="submit" class="btn primary">Guardar</button>
        </div></form>`,
      onMount: (el, close) => {
        const f = el.querySelector('[data-aus]');
        const d = el.querySelector('[data-deshacer]');
        if (d) d.onclick = () => { quitarAusencia(ent.id, depId); close(); U.toast('Listo, ya no figura como ausente', 'ok'); if (opts.onOk) opts.onOk(); };
        f.onsubmit = (ev) => {
          ev.preventDefault();
          const motivo = (f.querySelector('[name=motivo]:checked') || {}).value;
          if (!motivo) { U.toast('Elegí un motivo', 'error'); return; }
          if (res) DB.del('resultados', res.id);
          DB.put('asistencia', {
            id: Logic.idAusencia(ent.id, depId), tipo: 'ausente', entrenoId: ent.id, deportistaId: depId, fecha: ent.fecha,
            motivo, nota: f.nota.value.trim(), marcadoPor: DB.session.nombre || null, marcadoPorId: DB.session.userId || null,
            creado: prev ? prev.creado : new Date().toISOString(),
          });
          close(); U.toast(yo ? `Listo, tu entrenador ya sabe que no ${ent.fecha < U.hoy() ? 'fuiste' : 'vas'}` : 'Marcado como ausente', 'ok');
          if (opts.onOk) opts.onOk();
        };
      },
    });
  }

  /* ---------- Lista de entrenamientos: agua / ergo, buscador y filtros ----------
     estado: { medio: 'ergo'|'agua'|'otro', q, per, orden }  (se guarda entre renders) */
  const MEDIOS = [['ergo', 'Ergómetro'], ['agua', 'Agua'], ['otro', 'Otros']];
  const medioDe = (r) => (r.tipo === 'ergo' || r.tipo === 'agua' ? r.tipo : 'otro');
  function estadoSesiones(e) {
    return Object.assign(e, { medio: e.medio || 'ergo', q: e.q || '', per: e.per || 'todo', orden: e.orden || 'nuevo', cat: e.cat || '', inc: e.inc || false, clase: e.clase || '', viento: e.viento || '' });
  }
  /* ---------- Zonas (Z1 a Z6) ---------- */
  const CAT_ORDEN = Logic.ZONAS;
  const catDe = (r) => Logic.categoriaDe(r) || 'sin';
  // Opciones de zona para un <select>. auto = la zona que queda si no se elige ninguna
  function selectCategoria(sel, auto, txtVacio = 'Automática') {
    sel = Logic.normZona(sel);
    const ai = auto ? Logic.infoCategoria(auto).nombre : '';
    return `<option value="">${txtVacio}${ai ? ` (${ai})` : ''}</option>` + CAT_ORDEN.map((c) => `<option value="${c}" ${sel === c ? 'selected' : ''}>${Logic.CATEGORIAS[c].nombre} · ${Logic.CATEGORIAS[c].desc}</option>`).join('');
  }
  // Botones Z1…Z6 para que el entrenador elija la zona al programar (radio "categoria")
  function zonaPicker(sel, txtAuto = 'Auto') {
    sel = Logic.normZona(sel) || '';
    const op = (v, t, d, col) => `<label class="zona-op" ${col ? `style="--c:${col}"` : ''} title="${esc(d)}"><input type="radio" name="categoria" value="${v}" ${sel === v ? 'checked' : ''}><b>${t}</b><small>${esc(d)}</small></label>`;
    return `<div class="zona-picker">${CAT_ORDEN.map((c) => op(c, Logic.CATEGORIAS[c].nombre, Logic.CATEGORIAS[c].desc, Logic.CATEGORIAS[c].color)).join('')}${op('', txtAuto, 'La detecta la app', '')}</div>`;
  }
  function setZona(el, v) {
    v = Logic.normZona(v) || '';
    U.$$('[name=categoria]', el).forEach((i) => { i.checked = i.value === v; });
  }
  function tagCategoria(r, largo) {
    const c = Logic.categoriaDe(r);
    if (!c) return '';
    const i = Logic.infoCategoria(c);
    return `<span class="cat-tag" style="--c:${i.color}">${i.nombre}${largo ? ` · ${i.desc}` : ''}</span>`;
  }
  // La zona como botón, para cambiarla con un toque (entrenador). Al atleta se le muestra fija
  const puedeZona = (r) => DB.session.rol === 'entrenador' && Logic.puede('put', 'resultados', r);
  function botonZona(r) {
    if (!puedeZona(r)) return tagCategoria(r);
    const i = Logic.infoCategoria(Logic.categoriaDe(r));
    return `<button type="button" class="cat-tag cat-btn" style="--c:${i.color}" data-zona-de="${esc(r.id)}" title="Cambiar la zona" aria-label="Zona: ${esc(i.nombre)}. Cambiar">${esc(i.nombre)} ▾</button>`;
  }
  /* Cambiar la zona. Uno de los tres:
     { resultado } un trabajo (y, si se quiere, todo su entreno) · { entreno } para todos · { varios: [resultados] } */
  function zonaModal({ resultado: r, entreno: e, varios, onOk }) {
    const ent = e || (r && r.entrenoId ? DB.get('entrenos', r.entrenoId) : null);
    const puedeEnt = !!ent && Logic.puede('put', 'entrenos', ent);
    const suyos = ent ? DB.where('resultados', (x) => x.entrenoId === ent.id && puedeZona(x)) : [];
    const propios = suyos.filter((x) => x.catEntrenador && x.categoria); // con una zona puesta a mano
    const auto = r ? Logic.categoriaDe({ ...r, categoria: null, catEntrenador: false }) : null;
    const sel = r ? (r.catEntrenador ? r.categoria : '') : e ? e.categoria : '';
    const txtAuto = r && ent && Logic.normZona(ent.categoria) ? 'La del entreno' : 'Auto';
    U.modal({
      titulo: 'Cambiar la zona', sub: r ? `${Logic.nombreDep(r.deportistaId)} · ${r.titulo || 'Sesión'}` : e ? e.titulo || 'Entreno' : `${varios.length} ${varios.length === 1 ? 'trabajo' : 'trabajos'}`, ancho: 560,
      html: `<form>${zonaPicker(sel, txtAuto)}
        <div class="xs muted mt-s">${r ? `<b>${txtAuto}</b>: queda en ${esc(Logic.infoCategoria(auto).nombre)}.` : varios ? '<b>Auto</b>: vuelve a la zona del entreno o a la que detecta la app.' : '<b>Auto</b>: la app la detecta por las paladas y el título.'}</div>
        ${r && puedeEnt && suyos.length > 1 ? `<div class="col gap-s mt"><label class="check"><input type="radio" name="para" value="uno" checked> <span>Solo este trabajo</span></label><label class="check"><input type="radio" name="para" value="todos"> <span>Todo el entreno (${suyos.length} trabajos anotados)</span></label></div>` : ''}
        ${e && propios.length ? `<label class="check mt"><input type="checkbox" name="propios"> <span>Cambiar también ${propios.length === 1 ? 'el trabajo que tiene' : `los ${propios.length} trabajos que tienen`} una zona propia</span></label>` : ''}
        ${varios ? `<div class="small amber mt">Se cambia en los ${varios.length} trabajos de la lista.</div>` : ''}
        <div class="row gap end mt"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary">Guardar</button></div></form>`,
      onMount: (el, close) => {
        const f = el.querySelector('form');
        f.onsubmit = async (ev) => {
          ev.preventDefault();
          const z = (f.querySelector('[name=categoria]:checked') || {}).value || null, b = f.querySelector('.btn.primary');
          const poner = (x, c) => ({ ...DB.get('resultados', x.id), categoria: c, catEntrenador: !!c });
          b.disabled = true;
          try {
            if (varios) await DB.guardarLote('resultados', varios.map((x) => poner(x, z)));
            else if (e || (f.para && f.para.value === 'todos')) {
              DB.put('entrenos', { ...DB.get('entrenos', ent.id), categoria: z });
              if (!e || (f.propios && f.propios.checked)) propios.forEach((x) => DB.put('resultados', poner(x, null))); // siguen al entreno
            } else DB.put('resultados', poner(r, z));
          } catch (err) { b.disabled = false; U.toast(err.message, 'error'); return; }
          close(); U.toast(varios ? `Zona guardada en ${varios.length} trabajos` : 'Zona guardada', 'ok');
          if (onOk) onOk(r ? DB.get('resultados', r.id) : null); else App.route();
        };
      },
    });
  }
  // Botones para filtrar por categoría (con su color y cuántos hay en el medio elegido)
  function chipsCategoria(rs, estado) {
    estadoSesiones(estado);
    const l = delMedio(rs, estado);
    const n = (c) => l.filter((r) => catDe(r) === c).length;
    // Las zonas sin trabajos no se muestran (salvo la que está elegida)
    const ops = [['', 'Todas', null, l.length], ...CAT_ORDEN.filter((c) => n(c) || estado.cat === c).map((c) => [c, Logic.CATEGORIAS[c].nombre, Logic.CATEGORIAS[c].color, n(c)])];
    if (n('sin') || estado.cat === 'sin') ops.push(['sin', 'Sin zona', Logic.infoCategoria(null).color, n('sin')]);
    const nInc = l.filter((r) => r.incompleto).length;
    // En el agua: filtro por tipo de bote (un single no se compara con un cuádruple)
    let clases = '';
    if (estado.medio === 'agua') {
      const cuenta = {};
      l.forEach((r) => { const c = Logic.claseDe(r) || ''; cuenta[c] = (cuenta[c] || 0) + 1; });
      const hay = Logic.CLASES.filter((c) => cuenta[c]);
      if (hay.length > 1 || (hay.length && cuenta[''])) clases = `<div class="pills sueltas cat-pills mt-s">${[['', 'Todos los botes', l.length], ...hay.map((c) => [c, c, cuenta[c]]), ...(cuenta[''] ? [['?', 'Sin bote', cuenta['']]] : [])].map(([k, t, num]) => `<button type="button" class="pill ${(estado.clase || '') === k ? 'on' : ''}" data-clase="${k}" title="${esc(Logic.NOMBRE_CLASE[k] || '')}">${ICON.boat}${t} <span class="mono xs muted">${num}</span></button>`).join('')}</div>`;
      // Y por viento: con viento en contra los tiempos no se comparan con los de un día sin viento
      const cv = {};
      l.forEach((r) => { const v = vientoDe(r); cv[v] = (cv[v] || 0) + 1; });
      const hayV = Object.keys(Logic.VIENTOS).filter((v) => cv[v]);
      if (hayV.length || estado.viento) clases += `<div class="pills sueltas cat-pills mt-s">${[['', 'Cualquier viento', l.length], ...hayV.map((v) => [v, Logic.VIENTOS[v], cv[v]]), ...(cv['?'] ? [['?', 'Sin dato', cv['?']]] : [])].map(([k, t, num]) => `<button type="button" class="pill ${(estado.viento || '') === k ? 'on' : ''}" data-viento="${k}">${t} <span class="mono xs muted">${num}</span></button>`).join('')}</div>`;
    }
    return `<div class="pills sueltas cat-pills">${ops.map(([k, t, col, num]) => `<button type="button" class="pill ${estado.cat === k ? 'on' : ''}" data-cat="${k}">${col ? `<span class="dot round" style="background:${col}"></span>` : ''}${t} <span class="mono xs muted">${num}</span></button>`).join('')}${nInc || estado.inc ? `<button type="button" class="pill ${estado.inc ? 'on' : ''}" data-inc title="Ver solo los trabajos no terminados"><span class="dot round" style="background:var(--red)"></span>No terminados <span class="mono xs muted">${nInc}</span></button>` : ''}</div>` + clases;
  }
  const vientoDe = (r) => (r.condiciones && r.condiciones.viento) || '?';
  const delCat = (rs, estado) => (estado.cat ? rs.filter((r) => catDe(r) === estado.cat) : rs).filter((r) => !estado.inc || r.incompleto)
    .filter((r) => !estado.clase || estado.medio !== 'agua' || (Logic.claseDe(r) || '?') === estado.clase)
    .filter((r) => !estado.viento || estado.medio !== 'agua' || vientoDe(r) === estado.viento);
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
    // En el agua solo se compara con el mismo tipo de bote
    const clase = r.tipo === 'agua' ? Logic.claseDe(r) : null;
    const ant = r.incompleto ? null : todos.filter((x) => !x.incompleto && (r.tipo !== 'agua' || Logic.claseDe(x) === clase) && x.titulo === r.titulo && x.deportistaId === r.deportistaId && x.id !== r.id && x.parcial && (x.fecha < r.fecha || (x.fecha === r.fecha && (x.creado || '') < (r.creado || '')))).sort((a, b) => a.fecha.localeCompare(b.fecha)).slice(-1)[0];
    const d = ant && r.parcial ? r.parcial - ant.parcial : null;
    const f = U.parse(r.fecha);
    // Paladas: el promedio a la derecha y, si hay varias series, las de cada una ("24·24·28·32")
    const spmSer = (r.series || []).map((s) => s.spm).filter(Boolean).map((x) => Math.round(x));
    const spm = r.spm ? Math.round(r.spm) : spmSer.length ? Math.round(spmSer.reduce((a, x) => a + x, 0) / spmSer.length) : null;
    const spmTxt = spmSer.length > 1 && spmSer.length <= 12 && new Set(spmSer).size > 1 ? `spm ${spmSer.join('·')}` : '';
    return `<div class="sess-row" data-res="${r.id}"><span class="i" style="width:auto;min-width:22px;text-align:center">${f.getDate()}${conAnio ? `<div class="xs dim">${U.MESES_CORTO[f.getMonth()]}${String(f.getFullYear()).slice(2)}</div>` : ''}</span><div class="grow" style="min-width:0">${opts.conNombre ? `<div class="xs cyan ellipsis">${esc(Logic.nombreDep(r.deportistaId))}</div>` : ''}<b>${botonZona(r)}${clase ? `<span class="cat-tag" style="--c:var(--cyan)" title="${esc(Logic.NOMBRE_CLASE[clase] || '')}">${clase}</span>` : ''}${r.incompleto ? '<span class="cat-tag" style="--c:var(--red)">No terminado</span>' : ''}${esc(r.titulo || 'Sesión')}</b><div class="xs muted ellipsis">${[r.metros ? Math.round(r.metros).toLocaleString('es-AR') + ' m' : '', r.tiempo ? U.fmtTiempo(r.tiempo) : '', spmTxt, r.comentario ? '“' + esc(r.comentario) + '”' : ''].filter(Boolean).join(' · ')}${r.fuente === 'foto' ? ' · 📷' : r.fuente === 'ergo' ? ' · 📶' : ''}</div></div>
      <div style="text-align:right;flex-shrink:0"><div class="mono">${U.fmtTiempo(r.parcial)}${r.parcial && Logic.porKm(r.tipo) ? '<span class="xs muted"> /km</span>' : ''}</div>${spm ? `<div class="xs mono muted">${spm} spm</div>` : ''}${d !== null ? `<div class="xs mono ${d > 0 ? 'red' : 'green'}">${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(1)}</div>` : ''}</div></div>`;
  }
  function listaHTML(rs, estado, todos, opts = {}) {
    let l = filtrar(rs, estado, opts);
    const nMedio = delCat(delMedio(rs, estado), estado).length;
    if (!l.length) return `<div class="empty small">${nMedio ? 'Ningún entrenamiento coincide con la búsqueda o el filtro.' : estado.medio === 'agua' ? 'Todavía no hay entrenamientos en el agua.' : estado.medio === 'ergo' ? 'Todavía no hay entrenamientos en el ergómetro.' : 'No hay otros entrenamientos.'}</div>`;
    const cab = `<div class="xs muted mb-s">${l.length === nMedio ? `${l.length} entrenamientos` : `${l.length} de ${nMedio} entrenamientos`} · ${U.fmtKm(l.reduce((a, r) => a + (r.metros || 0), 0))}${l.filter(puedeZona).length > 1 ? ' · <button type="button" class="link xs cyan" data-zona-varios>Cambiar la zona de todos estos</button>' : ''}</div>`;
    // Con límite (vista del deportista): los primeros N y un botón para ver el resto
    let mas = '';
    if (opts.limite && !estado.verTodo && !estado.q && l.length > opts.limite) {
      mas = `<button type="button" class="btn block mt" data-ver-todo>Ver los ${l.length} entrenamientos</button>`;
      l = l.slice(0, opts.limite);
    }
    if (estado.orden !== 'nuevo' && estado.orden !== 'viejo') return cab + l.map((r) => filaSesion(r, todos, true, opts)).join('') + mas;
    const grupos = [];
    l.forEach((r) => { const k = r.fecha.slice(0, 7); const g = grupos[grupos.length - 1]; if (g && g.k === k) g.rs.push(r); else grupos.push({ k, rs: [r] }); });
    return cab + grupos.map((g) => {
      const [y, m] = g.k.split('-').map(Number);
      const mts = g.rs.reduce((a, r) => a + (r.metros || 0), 0);
      return `<div class="row between mt mb-s"><span class="eyebrow">${U.mesTitulo(y, m - 1)}</span><span class="xs muted">${g.rs.length} ${g.rs.length === 1 ? 'sesión' : 'sesiones'}${mts ? ' · ' + U.fmtKm(mts) : ''}</span></div>` + g.rs.map((r) => filaSesion(r, todos, false, opts)).join('');
    }).join('') + mas;
  }
  // Pinta buscador + filtros + lista en "el" (la lista se actualiza sin repintar la página)
  function montarSesiones(el, rs, estado, onAbrir, opts = {}) {
    estadoSesiones(estado);
    el.innerHTML = `<div class="filtros-ses">
        <div class="buscador">${ICON.search}<input class="input" type="search" data-ses-q placeholder="${opts.conNombre ? 'Buscar: remero, 2000, 45\', test…' : 'Buscar: 2000, 45\', viento, test…'}" value="${esc(estado.q)}"></div>
        <select class="input" data-ses-per>${[['todo', 'Todo'], ['1m', 'Último mes'], ['3m', 'Últimos 3 meses'], ['anio', 'Este año']].map(([k, t]) => `<option value="${k}" ${estado.per === k ? 'selected' : ''}>${t}</option>`).join('')}</select>
        <select class="input" data-ses-orden>${[['nuevo', 'Más nuevos'], ['viejo', 'Más viejos'], ['parcial', estado.medio === 'otro' ? 'Mejor ritmo' : 'Mejor /500'], ['metros', 'Más metros']].map(([k, t]) => `<option value="${k}" ${estado.orden === k ? 'selected' : ''}>${t}</option>`).join('')}</select>
      </div><div class="mt-s" data-lista-ses></div>`;
    const lista = el.querySelector('[data-lista-ses]');
    const pintar = () => { lista.innerHTML = listaHTML(rs, estado, rs, opts); };
    pintar();
    el.querySelector('[data-ses-q]').addEventListener('input', (e) => { estado.q = e.target.value; pintar(); });
    el.querySelector('[data-ses-per]').onchange = (e) => { estado.per = e.target.value; pintar(); };
    el.querySelector('[data-ses-orden]').onchange = (e) => { estado.orden = e.target.value; pintar(); };
    lista.addEventListener('click', (e) => { if (e.target.closest('[data-ver-todo]')) { estado.verTodo = true; pintar(); return; }
      if (e.target.closest('[data-zona-varios]')) { zonaModal({ varios: filtrar(rs, estado, opts).filter(puedeZona) }); return; }
      const z = e.target.closest('[data-zona-de]'); if (z) { zonaModal({ resultado: DB.get('resultados', z.dataset.zonaDe) }); return; }
      const r = e.target.closest('[data-res]'); if (r) onAbrir(r.dataset.res); });
  }

  return { tituloFinal, planAnotar, estadoSeries, montarSeries, tituloSeries, kmTxt, marcarNoFui, montarBote, botePropuesto, boteDetalle, editorModal, tablaSeries, detalleModal, toggleMedio, delMedio, medioDe, montarSesiones, chipsCategoria, delCat, seriesCategoria, selectCategoria, zonaPicker, setZona, tagCategoria, botonZona, zonaModal, ausenciaModal, quitarAusencia };
})();
