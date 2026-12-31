/* ============================================================
   REMO · Panel del entrenador (parte 3)
   Botes en el agua (completar asiento y bote, comparar
   tripulaciones) y Seguimiento (quién no anotó, tendencias y
   carga semanal por zona).
   ============================================================ */
(() => {
  const { esc, $ } = U;
  const V = Coach.VIEWS;
  const vista = Coach.vista;
  const st = Coach.st;
  Object.assign(st, {
    aguaTab: 'completar', aguaSoloFaltan: true, aguaVer: 20,
    cmpClase: '', cmpCat: '', cmpViento: '', cmpQ: '',
    segTab: 'hoy', segEq: '', segSemanas: 8,
    asSem: null, asEq: '', asFiltro: '',
  });

  const sinAc = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const nombreCorto = (id) => { const n = Logic.nombreDep(id); return n === '—' ? '—' : n.split(' ').slice(0, 2).join(' '); };
  const pills = (ops, actual, attr) => `<div class="pills sueltas">${ops.map(([k, t]) => `<button type="button" class="pill ${actual === k ? 'on' : ''}" ${attr}="${esc(k)}">${t}</button>`).join('')}</div>`;

  /* ============================================================
     Botes en el agua
     ============================================================ */
  // Cada salida al agua: los resultados de un mismo bote (mismo grupo) juntos
  function salidas() {
    const g = new Map();
    DB.where('resultados', (r) => r.tipo === 'agua' && r.bote && r.bote.clase).forEach((r) => {
      const k = r.grupo || r.id;
      if (!g.has(k)) g.set(k, { k, fecha: r.fecha, titulo: r.titulo || '', clase: r.bote.clase, rs: [] });
      g.get(k).rs.push(r);
    });
    return [...g.values()].map((s) => {
      const b = s.rs[0].bote;
      const plazas = Logic.PLAZAS[s.clase] || 1;
      const faltaBarco = !s.rs.every((r) => r.bote.barcoId);
      const faltaAsiento = plazas > 1 && s.rs.some((r) => r.bote.asiento == null);
      return { ...s, bote: b, plazas, faltaBarco, faltaAsiento, falta: faltaBarco || faltaAsiento };
    }).sort((a, b) => b.fecha.localeCompare(a.fecha) || a.titulo.localeCompare(b.titulo));
  }

  // Orden de la tripulación: si ya hay asientos cargados se respetan
  function tripulacionInicial(s) {
    const trip = [...(s.bote.tripulacion || [])];
    while (trip.length < s.plazas) trip.push(null);
    const conAsiento = s.rs.filter((r) => r.bote.asiento != null);
    if (conAsiento.length) {
      const t = Array(s.plazas).fill(null);
      conAsiento.forEach((r) => { if (r.bote.asiento < s.plazas) t[r.bote.asiento] = r.deportistaId; });
      trip.filter((d) => d && !t.includes(d)).forEach((d) => { const i = t.indexOf(null); if (i >= 0) t[i] = d; });
      return t;
    }
    return trip.slice(0, Math.max(s.plazas, trip.length));
  }

  function tarjetaSalida(s) {
    const barcos = DB.all('barcos').filter((b) => b.clase === s.clase && !b.retirado);
    const trip = tripulacionInicial(s);
    const gente = [...new Set([...trip.filter(Boolean), ...s.rs.map((r) => r.deportistaId)])];
    const opsDep = (sel) => `<option value="">— vacío —</option>${gente.map((d) => `<option value="${esc(d)}" ${d === sel ? 'selected' : ''}>${esc(nombreCorto(d))}</option>`).join('')}`;
    return `<div class="card tight mb-s" data-salida="${esc(s.k)}">
      <div class="row gap wrap"><span class="tag">${esc(s.clase)}</span><b>${esc(U.fechaCorta(s.fecha))}</b><span class="small muted grow ellipsis">${esc(s.titulo)}</span>
        ${s.falta ? `<span class="tag amber">Falta ${[s.faltaBarco ? 'bote' : '', s.faltaAsiento ? 'asiento' : ''].filter(Boolean).join(' y ')}</span>` : '<span class="tag green">Completo</span>'}</div>
      <div class="row gap wrap mt-s">
        <label class="small muted">Bote</label>
        <select class="input" name="barco" style="max-width:220px"><option value="">${barcos.length ? '— elegir —' : `No hay ${esc(s.clase)} en el hangar`}</option>${barcos.map((b) => `<option value="${esc(b.id)}" ${s.bote.barcoId === b.id ? 'selected' : ''}>${esc(b.nombre)}</option>`).join('')}</select>
      </div>
      ${s.plazas > 1 ? `<div class="bote-trip mt-s">${Array.from({ length: s.plazas }, (_, i) => `<label class="row gap-s small"><span class="muted" style="min-width:86px">${esc(Logic.nombreAsiento(s.clase, i))}</span><select class="input" name="asiento" data-i="${i}">${opsDep(trip[i] || '')}</select></label>`).join('')}</div>` : ''}
      <div class="row gap end mt-s"><button type="button" class="btn sm primary" data-guardar-salida="${esc(s.k)}">Guardar</button></div>
    </div>`;
  }

  function guardarSalida(el, s) {
    const barcoId = $('[name=barco]', el).value || null;
    const barco = barcoId ? DB.get('barcos', barcoId) : null;
    let trip;
    if (s.plazas > 1) {
      trip = [...el.querySelectorAll('[name=asiento]')].map((x) => x.value || null);
      const usados = trip.filter(Boolean);
      if (new Set(usados).size !== usados.length) { U.toast('Hay una persona en dos asientos.', 'error'); return; }
    } else trip = [s.rs[0].deportistaId];
    const cambios = s.rs.map((r) => {
      const i = trip.indexOf(r.deportistaId);
      return { ...r, bote: { ...r.bote, barcoId, nombre: barco ? barco.nombre : null, asiento: i >= 0 ? i : (s.plazas === 1 ? 0 : null), tripulacion: trip } };
    });
    DB.guardarLote('resultados', cambios).then(() => { U.toast('Bote guardado', 'ok'); Coach.rerender(); }).catch((e) => U.toast(e.message, 'error'));
  }

  // Tripulaciones que remaron juntas: tiempos promedio por combinación
  function comparar(filtro) {
    const g = new Map();
    salidas().forEach((s) => {
      if (s.plazas < 2 || (filtro.clase && s.clase !== filtro.clase)) return;
      const rs = s.rs.filter((r) => !r.incompleto && r.parcial
        && (!filtro.cat || Logic.categoriaDe(r) === filtro.cat)
        && (!filtro.viento || ((r.condiciones && r.condiciones.viento) || '?') === filtro.viento)
        && (!filtro.q || sinAc((r.titulo || '') + ' ' + (r.comentario || '')).includes(sinAc(filtro.q))));
      if (!rs.length) return;
      const crew = [...new Set((s.bote.tripulacion || []).filter(Boolean))].sort();
      if (crew.length < 2) return;
      const k = s.clase + '|' + crew.join(',');
      if (!g.has(k)) g.set(k, { clase: s.clase, crew, parciales: [], fechas: [] });
      const x = g.get(k);
      x.parciales.push(rs.reduce((a, r) => a + r.parcial, 0) / rs.length);
      x.fechas.push(s.fecha);
    });
    return [...g.values()].map((x) => ({ ...x, veces: x.parciales.length, mejor: Math.min(...x.parciales), prom: x.parciales.reduce((a, b) => a + b, 0) / x.parciales.length, ultima: x.fechas.sort().at(-1) }))
      .sort((a, b) => a.prom - b.prom);
  }

  V.agua = (host) => {
    const main = vista(host);
    const re = () => V.agua(host);
    const todas = salidas();
    const faltan = todas.filter((s) => s.falta);
    let cuerpo = '';
    if (st.aguaTab === 'completar') {
      const lista = st.aguaSoloFaltan ? faltan : todas;
      cuerpo = `<p class="small muted" style="margin-top:0">Cada tarjeta es un bote que salió al agua. Elegí <b>qué bote del hangar</b> era y <b>quién iba en cada asiento</b>: se guarda en el resultado de todos los que iban en ese bote.</p>
        <div class="row gap wrap mb">${pills([['1', `Les falta algo · ${faltan.length}`], ['0', `Todas · ${todas.length}`]], st.aguaSoloFaltan ? '1' : '0', 'data-solo')}</div>
        ${lista.slice(0, st.aguaVer).map(tarjetaSalida).join('') || '<div class="empty">No hay salidas al agua para completar.</div>'}
        ${lista.length > st.aguaVer ? `<button class="btn" data-mas>Ver más (${lista.length - st.aguaVer})</button>` : ''}`;
    } else {
      const clases = Logic.CLASES.filter((c) => (Logic.PLAZAS[c] || 1) > 1 && todas.some((s) => s.clase === c));
      if (!st.cmpClase && clases.length) st.cmpClase = clases[0];
      const filas = comparar({ clase: st.cmpClase, cat: st.cmpCat, viento: st.cmpViento, q: st.cmpQ });
      const mejor = filas.length ? filas[0].prom : null;
      cuerpo = `<p class="small muted" style="margin-top:0">Promedio del parcial /500 de cada combinación de remeros que salió junta. Compará trabajos parecidos: filtrá por zona, por viento o por el nombre del trabajo.</p>
        ${pills(clases.map((c) => [c, `${c} · ${Logic.NOMBRE_CLASE[c] || ''}`]), st.cmpClase, 'data-cmp-clase')}
        <div class="row gap wrap mt-s">${pills([['', 'Todas las zonas'], ...Logic.ZONAS.map((c) => [c, Logic.CATEGORIAS[c].nombre])], st.cmpCat, 'data-cmp-cat')}</div>
        <div class="row gap wrap mt-s">${pills([['', 'Cualquier viento'], ...Object.entries(Logic.VIENTOS)], st.cmpViento, 'data-cmp-viento')}</div>
        <input class="input mt-s" data-cmp-q placeholder="Filtrar por trabajo, ej. 3x2000" value="${esc(st.cmpQ)}" style="max-width:320px">
        <div class="table-wrap mt"><table class="t"><thead><tr><th>Tripulación</th><th class="r">Salidas</th><th class="r">Promedio /500</th><th class="r">Mejor /500</th><th class="r">Última</th></tr></thead><tbody>
        ${filas.map((x) => `<tr><td>${x.crew.map((d) => esc(nombreCorto(d))).join(' · ')}</td><td class="r mono">${x.veces}</td><td class="r mono">${U.fmtTiempo(x.prom)}${x.prom > mejor ? ` <span class="xs muted">+${(x.prom - mejor).toFixed(1)}</span>` : ''}</td><td class="r mono">${U.fmtTiempo(x.mejor)}</td><td class="r xs muted">${esc(U.fechaCorta(x.ultima))}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">No hay salidas con tiempo para esos filtros.</td></tr>'}
        </tbody></table></div>`;
    }
    main.innerHTML = `<div class="page-head"><div><div class="eyebrow">Agua</div><h1>Botes en el agua</h1></div></div>
      ${pills([['completar', 'Completar bote y asiento'], ['comparar', 'Comparar tripulaciones']], st.aguaTab, 'data-agua-tab')}
      <div class="mt">${cuerpo}</div>`;
    U.on(main, 'click', '[data-agua-tab]', (e, b) => { st.aguaTab = b.dataset.aguaTab; re(); });
    U.on(main, 'click', '[data-solo]', (e, b) => { st.aguaSoloFaltan = b.dataset.solo === '1'; st.aguaVer = 20; re(); });
    U.on(main, 'click', '[data-mas]', () => { st.aguaVer += 20; re(); });
    U.on(main, 'click', '[data-cmp-clase]', (e, b) => { st.cmpClase = b.dataset.cmpClase; re(); });
    U.on(main, 'click', '[data-cmp-cat]', (e, b) => { st.cmpCat = b.dataset.cmpCat; re(); });
    U.on(main, 'click', '[data-cmp-viento]', (e, b) => { st.cmpViento = b.dataset.cmpViento; re(); });
    const q = $('[data-cmp-q]', main);
    if (q) q.onchange = () => { st.cmpQ = q.value.trim(); re(); };
    U.on(main, 'click', '[data-guardar-salida]', (e, b) => {
      const s = todas.find((x) => x.k === b.dataset.guardarSalida);
      if (s) guardarSalida(b.closest('[data-salida]'), s);
    });
  };

  /* ============================================================
     Seguimiento: quién no anotó, tendencias y carga semanal
     ============================================================ */
  const deps = () => (st.segEq ? Logic.deportistasDe(st.segEq) : Logic.deportistasDe());
  const promedio = (l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null);

  // Entrenos de los últimos días en los que había que anotar y quién falta
  function faltanAnotar(dias = 3) {
    const hoy = U.hoy();
    return Logic.entrenosRango(U.addDias(hoy, -(dias - 1)), hoy, st.segEq || null)
      .filter((e) => e.anota && e.anota.length && e.tipo !== 'gimnasio')
      .sort((a, b) => b.fecha.localeCompare(a.fecha) || (a.hora || '').localeCompare(b.hora || ''))
      .map((e) => {
        const eqs = Logic.equiposEntreno(e);
        const todos = Logic.deportistasDe(eqs.length ? eqs : null);
        const sinRes = todos.filter((d) => !Logic.resultadoDe(e.id, d.id) && !(e.tipo === 'agua' && Logic.anotadoPorTripulacion(e.id, d.id)));
        const ausentes = sinRes.filter((d) => Logic.ausenciaDe(e.id, d.id));
        const faltan = sinRes.filter((d) => !Logic.ausenciaDe(e.id, d.id));
        return { e, todos, faltan, ausentes };
      });
  }

  // Tendencia en el ergómetro: parcial /500 de las últimas 4 semanas contra las 4 anteriores, por zona
  function tendencia(depId) {
    const hoy = U.hoy(), corte = U.addDias(hoy, -28), antes = U.addDias(hoy, -56);
    const rs = Logic.resultadosDep(depId).filter((r) => r.tipo === 'ergo' && !r.incompleto && r.parcial && r.fecha >= antes);
    const zona = (z) => {
      const l = rs.filter((r) => Logic.categoriaDe(r) === z);
      const ahora = promedio(l.filter((r) => r.fecha >= corte).map((r) => r.parcial));
      const prev = promedio(l.filter((r) => r.fecha < corte).map((r) => r.parcial));
      return { ahora, prev, dif: ahora != null && prev != null ? ahora - prev : null, n: l.length };
    };
    const z1 = zona('z1'), z2 = zona('z2');
    const m = Logic.mejores(depId) || {};
    const ult = rs.length ? rs[rs.length - 1].fecha : (Logic.resultadosDep(depId).at(-1) || {}).fecha;
    // Estado: mejora si baja el parcial, empeora si sube más de 1 s, estancado si casi no cambia
    const difs = [z1.dif, z2.dif].filter((x) => x != null);
    let estado = 'sin';
    if (!ult || ult < U.addDias(hoy, -14)) estado = 'inactivo';
    else if (difs.length) {
      const d = promedio(difs);
      estado = d <= -0.5 ? 'mejora' : d >= 1 ? 'empeora' : 'estancado';
    }
    return { z1, z2, mejor2000: m.t2000 || m.mejor2000 || null, ult, estado };
  }
  const ESTADOS = {
    mejora: ['green', 'Mejora'], estancado: ['amber', 'Estancado'], empeora: ['red', 'Empeora'],
    inactivo: ['red', 'Sin entrenar hace 2 semanas'], sin: ['', 'Pocos datos'],
  };

  // Metros por semana y por zona (últimas N semanas)
  function cargaSemanal(depId, semanas) {
    const lunes = U.lunes(U.hoy());
    const inicios = Array.from({ length: semanas }, (_, i) => U.addDias(lunes, -7 * (semanas - 1 - i)));
    const rs = Logic.resultadosDep(depId).filter((r) => r.fecha >= inicios[0] && r.metros);
    return inicios.map((ini) => {
      const fin = U.addDias(ini, 6);
      const z = { ...Object.fromEntries(Logic.ZONAS.map((k) => [k, 0])), sin: 0 };
      rs.filter((r) => r.fecha >= ini && r.fecha <= fin).forEach((r) => { z[Logic.categoriaDe(r) || 'sin'] += r.metros; });
      return { ini, z, total: Object.values(z).reduce((a, b) => a + b, 0) };
    });
  }

  V.seguimiento = (host, tab) => {
    if (tab && ['hoy', 'tendencia', 'carga'].includes(tab)) { st.segTab = tab; history.replaceState(null, '', '#/seguimiento'); }
    const main = vista(host);
    const re = () => V.seguimiento(host);
    const eqs = Logic.equipos();
    let cuerpo = '';
    if (st.segTab === 'hoy') {
      const l = faltanAnotar();
      cuerpo = `<p class="small muted" style="margin-top:0">Entrenos de los últimos 3 días en los que había que anotar datos. Con <b>Recordar</b> les aparece un aviso al abrir la app.</p>
        ${l.map(({ e, todos, faltan, ausentes }) => `<div class="card tight mb-s" data-falta="${esc(e.id)}">
          <div class="row gap wrap"><b>${esc(U.fechaCorta(e.fecha))}</b><span class="mono muted small">${esc(e.hora || '')}</span><span class="grow ellipsis">${esc(e.titulo || '')}</span><span class="tag ${!faltan.length ? 'green' : faltan.length + ausentes.length === todos.length ? 'red' : ''}">${faltan.length ? '' : ICON.check + ' '}${todos.length - faltan.length - ausentes.length} de ${todos.length} anotaron</span></div>
          ${ausentes.length ? `<div class="small mt-s"><span class="muted">No fueron:</span> ${ausentes.map((d) => `${esc(nombreCorto(d.id))}${Logic.ausenciaDe(e.id, d.id).motivo ? ` <span class="xs muted">(${esc(Logic.MOTIVOS_AUS[Logic.ausenciaDe(e.id, d.id).motivo] || '')})</span>` : ''}`).join(', ')}</div>` : ''}
          ${faltan.length ? `<div class="small mt-s">Faltan: ${faltan.map((d) => esc(nombreCorto(d.id))).join(', ')}</div>
          <div class="row gap mt-s"><button type="button" class="btn sm primary" data-recordar="${esc(e.id)}">Recordar</button><button type="button" class="btn sm" data-copiar-faltan="${esc(e.id)}">Copiar lista</button></div>` : ''}
        </div>`).join('') || '<div class="empty">No hubo entrenos para anotar en los últimos 3 días.</div>'}`;
      U.on(main, 'click', '[data-recordar]', (ev, b) => {
        const x = l.find((y) => y.e.id === b.dataset.recordar);
        if (!x) return;
        DB.put('avisos', { tipo: 'anotar', entrenoId: x.e.id, fecha: x.e.fecha, para: x.faltan.map((d) => d.id), texto: `Te falta anotar «${x.e.titulo || 'el entreno'}» del ${U.fechaCorta(x.e.fecha)}.`, creado: new Date().toISOString(), autor: DB.session.nombre });
        U.toast(`Recordatorio enviado a ${x.faltan.length}`, 'ok');
      });
      U.on(main, 'click', '[data-copiar-faltan]', (ev, b) => {
        const x = l.find((y) => y.e.id === b.dataset.copiarFaltan);
        if (!x) return;
        const txt = `Falta anotar «${x.e.titulo || 'el entreno'}» del ${U.fechaCorta(x.e.fecha)}: ${x.faltan.map((d) => d.nombre).join(', ')}`;
        (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => U.toast('Lista copiada', 'ok')).catch(() => U.toast(txt));
      });
    } else if (st.segTab === 'tendencia') {
      const filas = deps().map((d) => ({ d, t: tendencia(d.id) }));
      const orden = { empeora: 0, inactivo: 1, estancado: 2, sin: 3, mejora: 4 };
      filas.sort((a, b) => orden[a.t.estado] - orden[b.t.estado] || a.d.nombre.localeCompare(b.d.nombre));
      const dif = (z) => (z.dif == null ? '<span class="muted">—</span>' : `<span class="${z.dif <= -0.5 ? 'green' : z.dif >= 1 ? 'red' : 'amber'}">${z.dif > 0 ? '+' : ''}${z.dif.toFixed(1)} s</span>`);
      const avisos = filas.filter((x) => ['empeora', 'estancado', 'inactivo'].includes(x.t.estado)).length;
      cuerpo = `<p class="small muted" style="margin-top:0">Parcial /500 en el ergómetro de las <b>últimas 4 semanas</b> contra las 4 anteriores, por zona. Bajar el parcial es mejorar. ${avisos ? `<b class="amber">${avisos} para mirar.</b>` : ''}</p>
        <div class="table-wrap"><table class="t"><thead><tr><th>Deportista</th><th>Estado</th><th class="r">Z1 ahora</th><th class="r">Z1 cambio</th><th class="r">Z2 ahora</th><th class="r">Z2 cambio</th><th class="r">Último</th></tr></thead><tbody>
        ${filas.map(({ d, t }) => `<tr><td><a href="#/deportista/${esc(d.id)}">${esc(d.nombre)}</a></td><td><span class="tag ${ESTADOS[t.estado][0]}">${ESTADOS[t.estado][1]}</span></td>
          <td class="r mono">${t.z1.ahora ? U.fmtTiempo(t.z1.ahora) : '—'}</td><td class="r mono">${dif(t.z1)}</td><td class="r mono">${t.z2.ahora ? U.fmtTiempo(t.z2.ahora) : '—'}</td><td class="r mono">${dif(t.z2)}</td><td class="r xs muted">${t.ult ? esc(U.fechaCorta(t.ult)) : '—'}</td></tr>`).join('')}
        </tbody></table></div>`;
    } else {
      const N = st.segSemanas;
      const filas = deps().map((d) => ({ d, c: cargaSemanal(d.id, N) }));
      const max = Math.max(1, ...filas.flatMap((x) => x.c.map((w) => w.total)));
      const colores = { ...Object.fromEntries(Object.entries(Logic.CATEGORIAS).map(([k, c]) => [k, c.color])), sin: Logic.infoCategoria(null).color };
      const barra = (w) => `<div class="carga-bar" title="${esc(U.fechaCorta(w.ini))}: ${U.fmtKm(w.total)}">${[...Logic.ZONAS, 'sin'].map((k) => (w.z[k] ? `<i style="height:${(w.z[k] / max) * 100}%;background:${colores[k]}"></i>` : '')).join('')}</div>`;
      const sube = (c) => { const ult = c[c.length - 1].total, prev = promedio(c.slice(-5, -1).map((w) => w.total)); return prev && ult > prev * 1.3 ? Math.round((ult / prev - 1) * 100) : 0; };
      cuerpo = `<p class="small muted" style="margin-top:0">Metros por semana, de lunes a domingo, separados por zona. Se marca a quien esta semana hace <b>30 % más</b> que el promedio de las 4 anteriores.</p>
        <div class="row gap wrap mb">${Object.entries(Logic.CATEGORIAS).map(([k, c]) => `<span class="small"><span class="dot round" style="background:${c.color}"></span> ${c.nombre}</span>`).join('')}<span class="grow"></span>${pills([['4', '4 semanas'], ['8', '8 semanas'], ['12', '12 semanas']], String(N), 'data-semanas')}</div>
        <div class="table-wrap"><table class="t"><thead><tr><th>Deportista</th><th>Semanas</th><th class="r">Esta semana</th><th class="r">Promedio</th><th></th></tr></thead><tbody>
        ${filas.map(({ d, c }) => { const s2 = sube(c); return `<tr><td><a href="#/deportista/${esc(d.id)}">${esc(d.nombre)}</a></td><td><div class="carga">${c.map(barra).join('')}</div></td><td class="r mono">${U.fmtKm(c[c.length - 1].total)}</td><td class="r mono muted">${U.fmtKm(Math.round(promedio(c.map((w) => w.total)) || 0))}</td><td>${s2 ? `<span class="tag red">+${s2} %</span>` : ''}</td></tr>`; }).join('')}
        </tbody></table></div>`;
      U.on(main, 'click', '[data-semanas]', (ev, b) => { st.segSemanas = Number(b.dataset.semanas); re(); });
    }
    main.innerHTML = `<div class="page-head"><div><div class="eyebrow">Entrenador</div><h1>Seguimiento</h1></div>
        <select class="input" data-seg-eq style="max-width:220px"><option value="">Todo el club</option>${eqs.map((q) => `<option value="${esc(q.id)}" ${st.segEq === q.id ? 'selected' : ''}>${esc(q.nombre)}</option>`).join('')}</select></div>
      ${pills([['hoy', 'Quién no anotó'], ['tendencia', 'Tendencias'], ['carga', 'Carga semanal']], st.segTab, 'data-seg-tab')}
      <div class="mt">${cuerpo}</div>`;
    U.on(main, 'click', '[data-seg-tab]', (ev, b) => { st.segTab = b.dataset.segTab; re(); });
    $('[data-seg-eq]', main).onchange = (ev) => { st.segEq = ev.target.value; re(); };
  };

  /* ============================================================
     Asistencia: por semana, quién entregó, a quién le falta
     entregar y quién directamente no lo hizo
     ============================================================ */
  const ASIS = {
    ok: { c: 'green', ic: '✓', t: 'Entregó' },
    falta: { c: 'amber', ic: '…', t: 'Falta entregar' },
    aviso: { c: 'cyan', ic: 'A', t: 'Avisó que no fue' },
    no: { c: 'red', ic: '✕', t: 'No lo hizo' },
  };
  V.asistencia = (host) => {
    const main = vista(host);
    const re = () => V.asistencia(host);
    const hoy = U.hoy();
    if (!st.asSem) st.asSem = U.lunes(hoy);
    const ini = st.asSem, fin = U.addDias(ini, 6);
    const eqs = Logic.equipos();
    const ents = Logic.entrenosRango(ini, fin < hoy ? fin : hoy, st.asEq || null).filter(Logic.pideDatos)
      .sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.hora || '').localeCompare(b.hora || ''));
    const deps = Logic.deportistasDe(st.asEq || null).sort((a, b) => a.nombre.localeCompare(b.nombre));
    // Celdas: solo los entrenos de los equipos de cada deportista
    const filas = deps.map((d) => {
      const mis = Logic.equiposDe(d);
      const celdas = ents.map((e) => { const q = Logic.equiposEntreno(e); return !q.length || q.some((x) => mis.includes(x)) ? Logic.estadoAsistencia(e, d.id, hoy) : null; });
      const n = (k) => celdas.filter((c) => c && c.k === k).length;
      const cerrados = n('ok') + n('aviso') + n('no');
      return { d, celdas, ok: n('ok'), falta: n('falta'), aviso: n('aviso'), no: n('no'), pct: cerrados ? Math.round((n('ok') / cerrados) * 100) : null };
    }).filter((f) => f.celdas.some(Boolean));
    const tot = (k) => filas.reduce((a, f) => a + f[k], 0);
    const lista = (k) => filas.filter((f) => f[k]);
    const vistas = st.asFiltro ? filas.filter((f) => f[st.asFiltro]) : filas;
    vistas.sort((a, b) => b.no - a.no || b.falta - a.falta || a.d.nombre.localeCompare(b.d.nombre));
    const dia = (f) => { const x = new Date(f + 'T12:00:00'); return `${U.DIAS_3[x.getDay()]} ${x.getDate()}`; };
    const celda = (c, e, d) => (!c ? '<td class="c asis-na">·</td>'
      : `<td class="c"><button type="button" class="asis-c ${ASIS[c.k].c}" data-asis="${esc(e.id)}|${esc(d.id)}" title="${esc(ASIS[c.k].t)}${c.a ? ': ' + esc(Logic.txtAusencia(c.a)) : ''}">${ASIS[c.k].ic}</button></td>`);
    const kpi = (k, v, s) => `<button type="button" class="kpi asis-kpi ${st.asFiltro === k ? 'on' : ''}" data-asfiltro="${k}"><div class="lbl">${ASIS[k].t}</div><div class="v ${ASIS[k].c}">${v}</div><div class="s">${s}</div></button>`;
    const nombres = (k) => lista(k).map((f) => `${esc(nombreCorto(f.d.id))}${f[k] > 1 ? ` <span class="xs muted">×${f[k]}</span>` : ''}`).join(', ');
    main.innerHTML = `<div class="page-head"><div><div class="eyebrow">Entrenador</div><h1>Asistencia</h1><div class="sub">Quién entregó los datos de cada entreno, a quién le falta entregar y quién no lo hizo.</div></div>
        <select class="input" data-as-eq style="max-width:220px"><option value="">Todo el club</option>${eqs.map((q) => `<option value="${esc(q.id)}" ${st.asEq === q.id ? 'selected' : ''}>${esc(q.nombre)}</option>`).join('')}</select></div>
      <div class="row gap mb wrap"><button type="button" class="icon-btn" data-as-sem="-7" aria-label="Semana anterior">${ICON.left}</button>
        <b>${esc(U.fechaCorta(ini))} – ${esc(U.fechaCorta(fin))}</b>${ini === U.lunes(hoy) ? '<span class="tag">Esta semana</span>' : ''}
        <button type="button" class="icon-btn" data-as-sem="7" aria-label="Semana siguiente" ${ini >= U.lunes(hoy) ? 'disabled' : ''}>${ICON.right}</button>
        ${ini !== U.lunes(hoy) ? '<button type="button" class="btn sm ghost" data-as-hoy>Volver a esta semana</button>' : ''}</div>
      ${ents.length ? `<div class="grid3 mb" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">
        ${kpi('ok', tot('ok'), `${filas.length ? Math.round((tot('ok') / Math.max(1, tot('ok') + tot('aviso') + tot('no') + tot('falta'))) * 100) : 0} % de lo pedido`)}
        ${kpi('falta', tot('falta'), `${lista('falta').length} deportista${lista('falta').length === 1 ? '' : 's'} · tienen ${Logic.PLAZO_ANOTAR} días`)}
        ${kpi('no', tot('no'), `${lista('no').length} deportista${lista('no').length === 1 ? '' : 's'} · sin avisar`)}
        ${kpi('aviso', tot('aviso'), 'tocaron «No fui»')}</div>
        ${lista('falta').length ? `<div class="card tight mb-s"><div class="small"><b class="amber">Faltan entregar:</b> ${nombres('falta')}</div><div class="row gap mt-s"><button type="button" class="btn sm primary" data-as-recordar>Recordarles</button></div></div>` : ''}
        ${lista('no').length ? `<div class="card tight mb"><div class="small"><b class="red">No lo hicieron:</b> ${nombres('no')}</div></div>` : ''}
        <div class="row gap wrap mb-s small">${Object.values(ASIS).map((x) => `<span><span class="asis-c ${x.c} mini">${x.ic}</span> ${x.t}</span>`).join('')}<span class="muted xs">Tocá ✓ para ver el trabajo; tocá los demás para marcar que no fue (o deshacerlo).</span></div>
        <div class="table-wrap asis-wrap"><table class="t asis-t"><thead><tr><th class="asis-nom">Deportista</th>
          ${ents.map((e) => `<th class="c" title="${esc(e.titulo || '')}"><div class="xs">${esc(dia(e.fecha))}</div><div class="xs muted ellipsis asis-tit">${esc(e.titulo || Logic.TIPOS[e.tipo]?.nombre || '')}</div>${st.asEq ? '' : `<div class="xs ellipsis asis-tit" style="color:${esc(Logic.colorEquipo ? Logic.colorEquipo(Logic.equiposEntreno(e)[0]) : 'var(--dim)')}">${esc(Logic.equiposEntreno(e).map((q) => (DB.get('equipos', q) || {}).nombre).filter(Boolean).join(', ') || 'Todos')}</div>`}</th>`).join('')}
          <th class="r">Entregó</th></tr></thead><tbody>
          ${vistas.map((f) => `<tr><td class="asis-nom"><a href="#/deportista/${esc(f.d.id)}">${esc(f.d.nombre)}</a></td>${f.celdas.map((c, i) => celda(c, ents[i], f.d)).join('')}
            <td class="r mono ${f.pct == null ? 'muted' : f.pct >= 80 ? 'green' : f.pct >= 50 ? 'amber' : 'red'}">${f.pct == null ? '—' : f.pct + ' %'}</td></tr>`).join('') || `<tr><td colspan="${ents.length + 2}" class="muted small">Nadie en este filtro.</td></tr>`}
        </tbody></table></div>`
      : '<div class="empty">No hubo entrenos con datos para anotar esta semana.</div>'}`;
    U.on(main, 'click', '[data-as-sem]', (ev, b) => { st.asSem = U.addDias(st.asSem, Number(b.dataset.asSem)); re(); });
    U.on(main, 'click', '[data-as-hoy]', () => { st.asSem = U.lunes(hoy); re(); });
    U.on(main, 'click', '[data-asfiltro]', (ev, b) => { st.asFiltro = st.asFiltro === b.dataset.asfiltro ? '' : b.dataset.asfiltro; re(); });
    $('[data-as-eq]', main).onchange = (ev) => { st.asEq = ev.target.value; re(); };
    U.on(main, 'click', '[data-as-recordar]', () => {
      let n = 0;
      ents.forEach((e) => {
        const para = filas.filter((f) => { const c = f.celdas[ents.indexOf(e)]; return c && c.k === 'falta'; }).map((f) => f.d.id);
        if (!para.length) return;
        n += para.length;
        DB.put('avisos', { tipo: 'anotar', entrenoId: e.id, fecha: e.fecha, para, texto: `Te falta anotar «${e.titulo || 'el entreno'}» del ${U.fechaCorta(e.fecha)}.`, creado: new Date().toISOString(), autor: DB.session.nombre || null });
      });
      U.toast(`Recordatorio enviado (${n})`, 'ok');
    });
    U.on(main, 'click', '[data-asis]', (ev, b) => {
      const [eid, did] = b.dataset.asis.split('|');
      const e = DB.get('entrenos', eid);
      if (!e) return;
      const c = Logic.estadoAsistencia(e, did, hoy);
      if (c.k === 'ok') { Registro.detalleModal(c.r, { onGuardado: re }); return; }
      Registro.marcarNoFui(e, did, re); // un toque: marca que no fue (o lo deshace)
    });
  };

  /* ============================================================
     Resumen para el Pendiente del panel
     ============================================================ */
  let cacheResumen = null;
  function resumen() {
    // Se recalcula como mucho cada 20 s (recorre todos los resultados)
    if (cacheResumen && Date.now() - cacheResumen.t < 20000) return cacheResumen.v;
    const segEq = st.segEq; st.segEq = '';
    const faltan = new Set(faltanAnotar().flatMap((x) => x.faltan.map((d) => d.id))).size;
    const todos = Logic.deportistasDe();
    const empeoran = todos.filter((d) => ['empeora', 'inactivo'].includes(tendencia(d.id).estado)).length;
    const cargaAlta = todos.filter((d) => { const c = cargaSemanal(d.id, 5); const ult = c[4].total, prev = promedio(c.slice(0, 4).map((w) => w.total)); return prev && ult > prev * 1.3; }).length;
    const botes = salidas().filter((x) => x.falta).length;
    st.segEq = segEq;
    const v = { faltan, empeoran, cargaAlta, botes };
    cacheResumen = { t: Date.now(), v };
    return v;
  }
  DB.onChange(() => { cacheResumen = null; });

  /* ============================================================
     Buscador rápido (Ctrl+K o el botón Buscar)
     ============================================================ */
  const PAGINAS = [['#/panel', 'Programar entrenos'], ['#/calendario', 'Calendario'], ['#/plantillas', 'Crear plantillas'], ['#/remeros', 'Remeros del club'], ['#/entrenamientos', 'Entrenamientos'],
    ['#/asistencia', 'Asistencia'], ['#/seguimiento', 'Seguimiento'], ['#/comparar', 'Comparar deportistas'], ['#/agua', 'Botes en el agua'], ['#/pesas', 'Pesas (máquinas)'], ['#/hangar', 'Hangar'], ['#/eventos', 'Eventos'], ['#/rankings', 'Rankings'],
    ['#/solicitudes', 'Solicitudes'], ['#/club', 'Club'], ['#/calculadora', 'Calculadora /500 y vatios']];
  const paginas = () => (Logic.soyAdmin() ? [['#/admin', 'Administración'], ...PAGINAS] : PAGINAS);
  function buscar() {
    if (!DB.session || DB.session.rol !== 'entrenador' || document.querySelector('[data-buscador]')) return;
    U.modal({
      titulo: 'Buscar', ancho: 520,
      html: `<div data-buscador><input class="input" data-q placeholder="Deportista, equipo, entreno o página…" autocomplete="off"><div class="list mt-s" data-res></div></div>`,
      onMount: (el, close) => {
        const inp = $('[data-q]', el), out = $('[data-res]', el);
        let items = [], sel = 0;
        const pintar = () => {
          const q = sinAc(inp.value.trim());
          const ok = (t) => !q || sinAc(t).includes(q);
          items = [
            ...DB.all('deportistas').sort((a, b) => !!a.retirado - !!b.retirado || a.nombre.localeCompare(b.nombre)).filter((d) => ok(d.nombre)).slice(0, 6).map((d) => ({ ic: ICON.user, t: d.nombre, s: d.retirado ? 'Antiguo remero' : Logic.nombresEquipos(d) || 'Sin equipo', go: '#/deportista/' + d.id })),
            ...Logic.equipos().filter((e) => ok(e.nombre)).slice(0, 3).map((e) => ({ ic: ICON.users, t: e.nombre, s: 'Equipo', go: '#/equipo/' + e.id + '/deportistas' })),
            ...(q ? DB.where('entrenos', (e) => ok(`${e.titulo} ${U.fechaCorta(e.fecha)}`)).sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 5).map((e) => ({ ic: ICON.cal, t: e.titulo || 'Entreno', s: `${U.fechaCorta(e.fecha)} · ${Logic.eqDeEntreno(e).nombre}`, entreno: e.id })) : []),
            ...paginas().filter(([, t]) => ok(t)).slice(0, q ? 4 : 6).map(([go, t]) => ({ ic: ICON.right, t, s: 'Página', go })),
          ];
          sel = Math.min(sel, Math.max(0, items.length - 1));
          out.innerHTML = items.map((x, i) => `<div class="list-item click ${i === sel ? 'on' : ''}" data-i="${i}" style="padding:9px 6px">${x.ic}<div class="grow"><b class="small">${esc(x.t)}</b><div class="xs muted">${esc(x.s)}</div></div></div>`).join('') || '<div class="small muted" style="padding:10px 6px">Nada con ese nombre.</div>';
        };
        const ir = (x) => { if (!x) return; close(); if (x.entreno) Coach.entrenoModal(x.entreno); else location.hash = x.go; };
        inp.oninput = () => { sel = 0; pintar(); };
        inp.onkeydown = (e) => {
          if (e.key === 'ArrowDown') { sel = Math.min(items.length - 1, sel + 1); pintar(); e.preventDefault(); }
          if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); pintar(); e.preventDefault(); }
          if (e.key === 'Enter') { ir(items[sel]); e.preventDefault(); }
        };
        U.on(out, 'click', '[data-i]', (e, b) => ir(items[Number(b.dataset.i)]));
        pintar();
        setTimeout(() => inp.focus(), 30);
      },
    });
  }
  document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); buscar(); } });
  document.addEventListener('click', (e) => { if (e.target.closest('[data-buscar]')) buscar(); });

  /* ============================================================
     Mover entrenos arrastrándolos a otro día (compu)
     ============================================================ */
  document.addEventListener('dragstart', (e) => {
    const el = e.target.closest && e.target.closest('[data-arrastrar]');
    if (!el) return;
    e.dataTransfer.setData('text/plain', el.dataset.arrastrar);
    e.dataTransfer.effectAllowed = 'move';
    document.body.classList.add('arrastrando');
  });
  document.addEventListener('dragend', () => { document.body.classList.remove('arrastrando'); document.querySelectorAll('.soltar-aca').forEach((x) => x.classList.remove('soltar-aca')); });
  document.addEventListener('dragover', (e) => {
    const t = e.target.closest && e.target.closest('[data-soltar]');
    if (!t || !document.body.classList.contains('arrastrando')) return;
    e.preventDefault();
    document.querySelectorAll('.soltar-aca').forEach((x) => x !== t && x.classList.remove('soltar-aca'));
    t.classList.add('soltar-aca');
  });
  document.addEventListener('drop', async (e) => {
    const t = e.target.closest && e.target.closest('[data-soltar]');
    if (!t) return;
    e.preventDefault();
    const ent = DB.get('entrenos', e.dataTransfer.getData('text/plain'));
    const fecha = t.dataset.soltar;
    document.body.classList.remove('arrastrando');
    if (!ent || ent.fecha === fecha) return;
    const rs = DB.where('resultados', (r) => r.entrenoId === ent.id);
    if (rs.length && !(await U.confirmar(`«${ent.titulo}» ya tiene ${rs.length} resultado${rs.length > 1 ? 's' : ''} anotado${rs.length > 1 ? 's' : ''}. Si lo movés al ${U.fechaCorta(fecha)}, también cambia la fecha de esos resultados. ¿Moverlo igual?`, { ok: 'Mover' }))) return;
    const antes = ent.fecha;
    DB.put('entrenos', { ...ent, fecha });
    if (rs.length) await DB.guardarLote('resultados', rs.map((r) => ({ ...r, fecha })));
    U.toast(`«${ent.titulo}» pasó del ${U.fechaCorta(antes)} al ${U.fechaCorta(fecha)}`, 'ok');
    Coach.rerender();
  });

  /* ============================================================
     Comparar dos deportistas lado a lado
     ============================================================ */
  V.comparar = (host) => {
    const main = vista(host);
    const todos = Logic.deportistasDe();
    const esta = (id) => todos.some((d) => d.id === id); // puede haber dejado el remo
    if (!esta(st.cmpA)) st.cmpA = (todos.find((d) => d.id !== st.cmpB) || {}).id;
    if (!esta(st.cmpB)) st.cmpB = (todos.find((d) => d.id !== st.cmpA) || {}).id;
    const hoy = U.hoy(), desde30 = U.addDias(hoy, -30);
    const ficha = (id) => {
      const d = DB.get('deportistas', id);
      if (!d) return null;
      const rs = Logic.resultadosDep(id);
      const m = Logic.mejores(id);
      const r30 = rs.filter((r) => r.fecha >= desde30);
      const t = tendencia(id);
      return { d, m, ses30: r30.length, metros30: r30.reduce((a, r) => a + (r.metros || 0), 0), z2: t.z2.ahora, z1: t.z1.ahora, estado: t.estado,
        puntos: rs.filter((r) => r.tipo === 'ergo' && !r.incompleto && r.parcial && r.fecha >= U.addDias(hoy, -180)).map((r) => ({ fecha: r.fecha, y: r.parcial, txt: `${r.titulo} · ${U.fmtTiempo(r.parcial)}`, id: r.id })) };
    };
    const A = ficha(st.cmpA), B = ficha(st.cmpB);
    const sel = (k, v) => `<select class="input" data-cmp="${k}">${todos.map((d) => `<option value="${esc(d.id)}" ${d.id === v ? 'selected' : ''}>${esc(d.nombre)}</option>`).join('')}</select>`;
    const fila = (t, a, b, fmt, menor) => {
      const ga = a != null && b != null && (menor ? a < b : a > b), gb = a != null && b != null && (menor ? b < a : b > a);
      return `<tr><td class="muted small">${t}</td><td class="r mono ${ga ? 'green' : ''}">${a != null ? fmt(a) : '—'}</td><td class="r mono ${gb ? 'green' : ''}">${b != null ? fmt(b) : '—'}</td></tr>`;
    };
    const [colA, colB] = Charts.PALETA;
    main.innerHTML = `<div class="page-head"><div><div class="eyebrow">Entrenador</div><h1>Comparar deportistas</h1></div></div>
      <div class="grid2"><div class="field"><label><span class="dot round" style="background:${colA}"></span> Deportista A</label>${sel('A', st.cmpA)}</div><div class="field"><label><span class="dot round" style="background:${colB}"></span> Deportista B</label>${sel('B', st.cmpB)}</div></div>
      ${A && B ? `<div class="table-wrap"><table class="t"><thead><tr><th></th><th class="r">${esc(A.d.nombre)}</th><th class="r">${esc(B.d.nombre)}</th></tr></thead><tbody>
        ${fila('Mejor 2000 m', A.m.mejor2000, B.m.mejor2000, U.fmtTiempo, true)}
        ${fila('Mejor /500', A.m.mejorParcial, B.m.mejorParcial, U.fmtTiempo, true)}
        ${fila('Parcial Z2 (4 sem.)', A.z2, B.z2, U.fmtTiempo, true)}
        ${fila('Parcial Z1 (4 sem.)', A.z1, B.z1, U.fmtTiempo, true)}
        ${fila('Trabajos (30 días)', A.ses30, B.ses30, String, false)}
        ${fila('Metros (30 días)', A.metros30, B.metros30, U.fmtKm, false)}
        <tr><td class="muted small">Tendencia</td><td class="r"><span class="tag ${ESTADOS[A.estado][0]}">${ESTADOS[A.estado][1]}</span></td><td class="r"><span class="tag ${ESTADOS[B.estado][0]}">${ESTADOS[B.estado][1]}</span></td></tr>
      </tbody></table></div>
      <div class="card mt"><div class="eyebrow mb-s">Parcial /500 en el ergómetro · últimos 6 meses</div>
        ${Charts.linea([{ nombre: A.d.nombre, color: colA, puntos: A.puntos }, { nombre: B.d.nombre, color: colB, puntos: B.puntos }], { invertir: true, fmt: (v) => U.fmtTiempo(v), puntos: true })}</div>` : '<div class="empty">Elegí dos deportistas.</div>'}`;
    U.on(main, 'change', '[data-cmp]', (e, s2) => { st['cmp' + s2.dataset.cmp] = s2.value; V.comparar(host); });
  };

  Coach.extra = { resumen, buscar };
})();
