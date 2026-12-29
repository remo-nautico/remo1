/* ============================================================
   REMO · Gráficos detallados de un entrenamiento
   ------------------------------------------------------------
   - abrir(r): un trabajo de una persona. Un gráfico por dato (ritmo,
     vatios, paladas, pulso, metros por palada), serie por serie o
     palada por palada si se remó conectado al ergómetro (r.curva).
     Se compara con otra vez que hizo el mismo trabajo.
   - entreno(e): todo el equipo en un entreno (entrenador).
   Cada dato va en su propio gráfico (nunca dos escalas juntas) y todos
   se tocan a la vez: al elegir una serie se ve en todos.
   ============================================================ */
const Graficos = (() => {
  const { esc, $, $$ } = U;

  /* ---------------- Datos que se pueden graficar ---------------- */
  const porPalada = (s) => (s.metros && s.tiempo && s.spm ? s.metros / ((s.spm * s.tiempo) / 60) : null);
  const n1 = (v) => v.toFixed(1).replace('.', ',');
  // menor: menos es mejor (va arriba)
  function medidas(tipo) {
    const km = Logic.porKm(tipo);
    return [
      { k: 'ritmo', nombre: `Ritmo ${Logic.etqRitmo(tipo)}`, de: (s) => s.parcial, fmt: (v) => U.fmtTiempo(v, km ? 0 : 1), menor: true, tiempo: true, nota: 'arriba = más rápido' },
      ...(tipo === 'ergo' ? [{ k: 'vatios', nombre: 'Vatios', de: (s) => s.vatios, fmt: (v) => `${Math.round(v)} W` }] : []),
      { k: 'spm', nombre: km ? 'Pasos por minuto' : 'Paladas por minuto', de: (s) => s.spm, fmt: (v) => `${Math.round(v)} spm` },
      { k: 'ppm', nombre: 'Pulso', de: (s) => s.ppm, fmt: (v) => `${Math.round(v)} ppm` },
      ...(km ? [] : [{ k: 'dpp', nombre: 'Metros por palada', de: porPalada, fmt: (v) => `${n1(v)} m` }]),
    ];
  }
  const hayAlgo = (vals) => vals.filter((v) => v != null).length > 1;
  const prom = (l) => { const x = l.filter((v) => v != null); return x.length ? x.reduce((a, b) => a + b, 0) / x.length : null; };

  // Mismo trabajo: mismas series en metros o en tiempo (y en el agua, el mismo tipo de bote)
  const cerca = (a, b) => a && b && Math.abs(a - b) <= Math.max(a, b) * 0.01;
  function mismo(a, b) {
    const x = a.series || [], y = b.series || [];
    if (a.tipo !== b.tipo || !x.length || x.length !== y.length || !b.parcial || b.incompleto || !!a.corrido !== !!b.corrido) return false;
    if (a.tipo === 'agua' && (Logic.claseDe(a) || '') !== (Logic.claseDe(b) || '')) return false;
    return x.every((s, i) => cerca(s.metros, y[i].metros)) || x.every((s, i) => cerca(s.tiempo, y[i].tiempo));
  }
  // Las veces que lo hizo, de la más vieja a la más nueva (con esta incluida)
  const veces = (r) => Logic.resultadosDep(r.deportistaId).filter((x) => x.id === r.id || mismo(r, x));
  function hay(r) {
    if (!r) return false;
    const ss = r.series || [];
    return datos(r).length > 2 || (r.curva || []).length > 5 || (ss.length > 1 && medidas(r.tipo).some((m) => hayAlgo(ss.map(m.de)))) || (!!r.parcial && veces(r).length > 1);
  }

  /* ---------------- Dibujo ---------------- */
  // Marcas "redondas" para el eje: 1:45, 1:50… o 180, 200…
  function marcas(a, b, esTiempo) {
    const bruto = (b - a) / 3 || 1, e = 10 ** Math.floor(Math.log10(bruto));
    const paso = esTiempo ? [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300].find((x) => x >= bruto * 0.75) || 600 : [1, 2, 2.5, 5, 10].map((x) => x * e).find((x) => x >= bruto * 0.75);
    const out = [];
    for (let v = Math.ceil(a / paso - 1e-9) * paso; v <= b + 1e-9; v += paso) out.push(+v.toFixed(6));
    return out;
  }
  /* o: { W, vals, xs (0 a 1), etqs, menor, tiempo, fmt, comp (valores a comparar), fondo ([valores]), puntos, media, alto } */
  function dibujar(o) {
    const W = o.W, H = o.alto || 150, P = { l: 52, r: 14, t: 14, b: 22 };
    const todos = [o.vals, o.comp || [], ...(o.fondo || [])].flat().filter((v) => v != null);
    let lo = Math.min(...todos), hi = Math.max(...todos);
    const aire = (hi - lo) * 0.15 || Math.abs(lo) * 0.03 || 1; lo -= aire; hi += aire;
    const fx = (i) => P.l + 8 + o.xs[i] * (W - P.l - P.r - 16);
    const fy = (v) => (o.menor ? P.t + ((v - lo) / (hi - lo)) * (H - P.t - P.b) : P.t + ((hi - v) / (hi - lo)) * (H - P.t - P.b));
    let ms = marcas(lo, hi, o.tiempo);
    // Con poca diferencia, dos marcas pueden leerse igual (28 y 28)
    ms = ms.filter((v, i) => !i || o.fmt(v) !== o.fmt(ms[i - 1]));
    const grid = ms.map((v) => `<line x1="${P.l}" x2="${W - P.r}" y1="${fy(v).toFixed(1)}" y2="${fy(v).toFixed(1)}" class="gd-grid"/><text x="${P.l - 8}" y="${(fy(v) + 4).toFixed(1)}" class="gd-eje" text-anchor="end">${esc(o.fmt(v).replace(/ .*/, ''))}</text>`).join('');
    // Un hueco (serie sin ese dato) corta la línea: no se inventa lo que falta
    const linea = (vals, clase) => { let d = '', sube = true; vals.forEach((v, i) => { if (v == null || o.xs[i] == null) { sube = true; return; } d += `${sube ? 'M' : 'L'}${fx(i).toFixed(1)},${fy(v).toFixed(1)}`; sube = false; }); return `<path d="${d}" class="${clase}"/>`; };
    let ult = -99;
    const ejeX = o.etqs.map((t, i) => {
      const ancho = String(t).length * 7 + 10, x = fx(i);
      if (!t || x - ult < ancho) return '';
      ult = x;
      return `<text x="${Math.min(x, W - String(t).length * 3.5).toFixed(1)}" y="${H - 5}" class="gd-eje" text-anchor="middle">${esc(t)}</text>`;
    }).join('');
    const med = o.media === false ? null : o.prom || prom(o.vals);
    return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="gd-svg" tabindex="0" role="img" aria-label="${esc(o.aria || '')}">${grid}
      ${med != null ? `<line x1="${P.l}" x2="${W - P.r}" y1="${fy(med).toFixed(1)}" y2="${fy(med).toFixed(1)}" class="gd-media"/>` : ''}
      <line class="gd-cruz" y1="${P.t}" y2="${H - P.b}" hidden/>
      ${(o.fondo || []).map((v) => linea(v, 'gd-fondo')).join('')}${o.comp ? linea(o.comp, 'gd-comp') : ''}${linea(o.vals, 'gd-linea')}
      ${o.puntos ? o.vals.map((v, i) => (v == null ? '' : `<circle cx="${fx(i).toFixed(1)}" cy="${fy(v).toFixed(1)}" r="4" class="gd-pt"/>`)).join('') : ''}
      <circle r="6" class="gd-sel" hidden/>${ejeX}</svg>`;
  }
  // Tocar, pasar el mouse o usar las flechas: elige el mismo punto en todos los gráficos del grupo
  function enlazar(caja, xs, alElegir) {
    const svgs = $$('.gd-svg', caja);
    let sel = null;
    const poner = (i) => { sel = i; alElegir(i); };
    svgs.forEach((svg) => {
      const W = svg.viewBox.baseVal.width;
      const mas = (ev) => {
        const b = svg.getBoundingClientRect(), x = ((ev.clientX - b.left) / b.width) * W, f = (x - 60) / (W - 82);
        let m = 0; xs.forEach((v, i) => { if (Math.abs(v - f) < Math.abs(xs[m] - f)) m = i; });
        if (m !== sel) poner(m);
      };
      svg.addEventListener('pointermove', mas); svg.addEventListener('pointerdown', mas);
      svg.addEventListener('pointerleave', (ev) => { if (ev.pointerType === 'mouse') poner(null); });
      svg.addEventListener('keydown', (ev) => {
        const d = { ArrowLeft: -1, ArrowRight: 1 }[ev.key];
        if (d) { ev.preventDefault(); poner(Math.max(0, Math.min(xs.length - 1, sel == null ? (d > 0 ? 0 : xs.length - 1) : sel + d))); }
      });
    });
  }
  // Mueve la cruz y el círculo de un gráfico al punto i
  function marcar(svg, i, xs, o) {
    const cruz = $('.gd-cruz', svg), c = $('.gd-sel', svg), v = i == null ? null : o.vals[i];
    cruz.toggleAttribute('hidden', i == null); c.toggleAttribute('hidden', v == null);
    if (i == null) return;
    const x = 60 + xs[i] * (o.W - 82); cruz.setAttribute('x1', x); cruz.setAttribute('x2', x);
    if (v == null) return;
    const todos = [o.vals, o.comp || [], ...(o.fondo || [])].flat().filter((y) => y != null);
    let lo = Math.min(...todos), hi = Math.max(...todos); const a = (hi - lo) * 0.15 || Math.abs(lo) * 0.03 || 1; lo -= a; hi += a;
    const alto = (o.alto || 150) - 36;
    c.setAttribute('cx', x); c.setAttribute('cy', 14 + (o.menor ? (v - lo) / (hi - lo) : (hi - v) / (hi - lo)) * alto);
  }
  /* Varios gráficos juntos, uno por dato. l: [{ id, nombre, nota, fmt, vals, comp, … }] · nombrePt(i): "Serie 3 · 500 m" */
  function grupo(caja, l, xs, etqs, { nombrePt, nombreComp = '', puntos = true, reposo = 'promedio' } = {}) {
    const W = Math.max(240, Math.floor(caja.clientWidth - 26));
    l.forEach((m) => { m.W = W; m.xs = xs; m.etqs = etqs; m.puntos = puntos && xs.length <= 40; m.aria = m.nombre; });
    caja.innerHTML = l.map((m) => `<div class="card tight gd mb-s"><div class="row between gap" style="align-items:flex-start"><div><b class="small">${esc(m.nombre)}</b>${m.nota ? ` <span class="xs muted">${esc(m.nota)}</span>` : ''}</div><div class="gd-dato" data-dato="${m.k}"></div></div>${dibujar(m)}</div>`).join('');
    const svgs = $$('.gd-svg', caja);
    const elegir = (i) => l.forEach((m, j) => {
      marcar(svgs[j], i, xs, m);
      const v = i == null ? m.prom || prom(m.vals) : m.vals[i], c = i == null || !m.comp ? null : m.comp[i];
      $(`[data-dato="${m.k}"]`, caja).innerHTML = `<span class="xs muted">${esc(i == null ? reposo : nombrePt(i))}</span> <b class="mono">${v == null ? '—' : esc(m.fmt(v))}</b>${c != null ? `<div class="xs muted">${esc(nombreComp)} <span class="mono">${esc(m.fmt(c))}</span></div>` : ''}`;
    });
    elegir(null);
    enlazar(caja, xs, elegir);
  }
  // Vuelve a dibujar si cambia el ancho (girar el celular)
  function alCambiarAncho(el, fn) {
    let w = el.clientWidth;
    const ob = new ResizeObserver(() => { if (!el.isConnected) return ob.disconnect(); if (Math.abs(el.clientWidth - w) > 8) { w = el.clientWidth; fn(); } });
    ob.observe(el);
  }

  // Posición y nombre de cada serie. De corrido va según lo acumulado; por intervalos, a la misma distancia
  const cuanto = (s) => (s.metros ? (s.metros >= 10000 ? U.fmtKm(s.metros) : `${s.metros} m`) : s.tiempo ? U.fmtTiempo(s.tiempo, 0) : '');
  function ejeSeries(r) {
    const ss = r.series, n = ss.length;
    if (r.corrido && n > 1 && (ss.every((s) => s.metros) || ss.every((s) => s.tiempo))) {
      const k = ss.every((s) => s.metros) ? 'metros' : 'tiempo';
      let a = 0; const ac = ss.map((s) => (a += s[k]));
      return { xs: ac.map((v) => (v - ac[0]) / (ac[n - 1] - ac[0])), etqs: ac.map((v) => (k === 'metros' ? String(Math.round(v)) : U.fmtTiempo(v, 0))), txt: ac.map((v) => `hasta ${k === 'metros' ? `${Math.round(v)} m` : U.fmtTiempo(v, 0)}`), pie: k === 'metros' ? 'Eje de abajo: metros acumulados' : 'Eje de abajo: tiempo acumulado' };
    }
    return { xs: ss.map((_, i) => (n > 1 ? i / (n - 1) : 0.5)), etqs: ss.map((_, i) => String(i + 1)), txt: ss.map((s, i) => `Serie ${i + 1}${cuanto(s) ? ` · ${cuanto(s)}` : ''}`), pie: 'Eje de abajo: número de serie' };
  }

  /* ---------------- Un trabajo ---------------- */
  // Palada por palada: hasta 300 tramos, cada uno el promedio de sus paladas. curva: [[ritmo, spm, vatios, ppm]]
  const MAX_CURVA = 300;
  function achicarCurva(h) {
    const l = h.filter((x) => x.ritmo && x.ritmo < 300);
    if (l.length < 10) return null;
    const n = Math.min(MAX_CURVA, l.length);
    return Array.from({ length: n }, (_, i) => {
      const t = l.slice(Math.floor((i * l.length) / n), Math.floor(((i + 1) * l.length) / n));
      const p = (k, dec) => { const v = prom(t.map((x) => x[k] || null)); return v == null ? null : +v.toFixed(dec); };
      return [p('ritmo', 1), p('spm', 0), p('vatios', 0), p('ppm', 0)];
    });
  }
  const deCurva = (c) => { const [parcial, spm, vatios, ppm] = c; return { parcial, spm, vatios, ppm, metros: parcial && spm ? (60 / spm / parcial) * 500 : null, tiempo: spm ? 60 / spm : null }; };

  function resumen(r) {
    const ss = (r.series || []).filter((s) => s.parcial);
    if (ss.length < 2) return '';
    const ps = ss.map((s) => s.parcial), mejor = Math.min(...ps), peor = Math.max(...ps), dif = ps[ps.length - 1] - ps[0];
    const dec = Logic.porKm(r.tipo) ? 0 : 1, seg = (v) => `${v.toFixed(dec).replace('.', ',')} s`;
    const k = (l, v, d) => `<div class="kpi"><div class="lbl">${l}</div><div class="v" style="font-size:18px">${v}</div><div class="xs muted">${d}</div></div>`;
    const num = (p) => `serie ${r.series.findIndex((s) => s.parcial === p) + 1}`;
    return `<div class="gd-kpis mb">${k('La mejor', U.fmtTiempo(mejor, dec), num(mejor))}${k('La más lenta', U.fmtTiempo(peor, dec), num(peor))}${k('Diferencia', seg(peor - mejor), 'entre las dos')}${k('Al final', Math.abs(dif) < 0.05 ? 'Igual' : seg(Math.abs(dif)), Math.abs(dif) < 0.05 ? 'que al empezar' : dif > 0 ? 'más lento que al empezar' : 'más rápido que al empezar')}</div>`;
  }

  /* ---------------- Más datos (se calculan con lo que ya está anotado) ---------------- */
  // Números de un trabajo; null si falta algo para calcularlo
  function calculos(r) {
    const ss = r.series || [], ergo = r.tipo === 'ergo', d = DB.get('deportistas', r.deportistaId) || {}, seg = r.tiempo || null;
    const ps = ss.map((s) => s.parcial).filter(Boolean), pulsos = ss.map((s) => s.ppm).filter(Boolean), completo = ss.length > 0 && !Logic.porKm(r.tipo) && ss.every((s) => s.spm && s.tiempo);
    const paladas = completo ? Math.round(ss.reduce((a, s) => a + (s.spm * s.tiempo) / 60, 0)) : null;
    const iguales = ss.length > 2 && ps.length === ss.length && (ss.every((s) => cerca(s.metros, ss[0].metros)) || ss.every((s) => cerca(s.tiempo, ss[0].tiempo)));
    const med = prom(ps), m2 = ergo ? Logic.mejores(r.deportistaId).mejor2000 : null;
    // Energía de Concept2: 4 × 0,8604 kcal por vatio-hora más 300 por hora
    const conW = ergo && ss.length > 0 && ss.every((s) => s.vatios && s.tiempo);
    return {
      wkg: ergo && r.vatios && Number(d.peso) > 0 ? r.vatios / Number(d.peso) : null,
      paladas, dpp: paladas && ss.every((s) => s.metros) ? ss.reduce((a, s) => a + s.metros, 0) / paladas : null,
      kj: conW ? ss.reduce((a, s) => a + s.vatios * s.tiempo, 0) / 1000 : null,
      cal: conW ? ss.reduce((a, s) => a + ((s.vatios * 4 * 0.8604 + 300) * s.tiempo) / 3600, 0) : null,
      parejo: iguales ? Math.sqrt(prom(ps.map((p) => (p - med) ** 2))) : null,
      caida: ps.length > 1 ? ps[ps.length - 1] - ps[0] : null,
      pulsoMax: pulsos.length ? Math.max(...pulsos) : null, subePulso: pulsos.length > 1 ? pulsos[pulsos.length - 1] - pulsos[0] : null,
      wLatido: ergo && r.vatios && r.ppm ? r.vatios / r.ppm : null,
      pct2000: r.vatios && m2 ? (r.vatios / U.vatiosDeParcial(m2 / 4)) * 100 : null,
      carga: r.coste && seg ? (r.coste * seg) / 60 : null,
    };
  }
  const n2 = (v) => v.toFixed(2).replace('.', ','), conSigno = (v, f) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${f(Math.abs(v))}`;
  // [nombre, valor, explicación] · solo los que se pueden calcular
  function datos(r) {
    const d = DB.get('deportistas', r.deportistaId), c = calculos(r), out = [], pon = (v, n, f, nota) => { if (v != null && Number.isFinite(v)) out.push([n, f(v), nota]); };
    pon(c.wkg, 'Vatios por kilo', n2, 'con el peso de su ficha');
    pon(c.pct2000, 'Intensidad', (v) => `${Math.round(v)} %`, 'de los vatios de su mejor 2000');
    pon(c.dpp, 'Metros por palada', (v) => n1(v), 'promedio de todo el trabajo');
    pon(c.paladas, 'Paladas', (v) => String(v), 'en total, aproximado');
    pon(c.parejo, 'Qué tan parejo', (v) => `± ${n1(v)} s`, 'cuanto más bajo, más parejas las series');
    pon(c.pulsoMax, 'Pulso más alto', (v) => String(v), 'la serie con más pulso');
    pon(c.subePulso, 'Subió el pulso', (v) => conSigno(v, (x) => String(x)), 'de la primera a la última serie');
    pon(c.wLatido, 'Vatios por latido', n2, 'si sube con los meses, está más en forma');
    pon(c.kj, 'Trabajo', (v) => `${Math.round(v)} kJ`, 'energía puesta en la máquina');
    pon(c.cal, 'Calorías', (v) => `≈ ${Math.round(v)}`, 'como las calcula Concept2');
    pon(c.carga, 'Carga', (v) => String(Math.round(v)), 'coste × minutos, sin contar pausas');
    if (r.entrenoId && r.parcial && (DB.session.rol === 'entrenador' || Logic.rankingsConfig().compararEntrenos)) {
      const l = DB.where('resultados', (x) => x.entrenoId === r.entrenoId && x.parcial && !x.incompleto && x.tipo === r.tipo && Logic.sexoDe(DB.get('deportistas', x.deportistaId)) === Logic.sexoDe(d));
      if (l.length > 1 && !r.incompleto) out.push(['Puesto', `${l.filter((x) => x.parcial < r.parcial).length + 1}º de ${l.length}`, `por ritmo, en este entreno${{ F: ', entre las chicas', M: ', entre los chicos' }[Logic.sexoDe(d)] || ''}`]);
    }
    return out;
  }
  // Tabla con todos los datos de cada serie. Solo las columnas que tienen algo
  function tablaCompleta(r) {
    const ss = r.series, dec = Logic.porKm(r.tipo) ? 0 : 1;
    const cols = [['Metros', (s) => s.metros, String], ['Tiempo', (s) => s.tiempo, (v) => U.fmtTiempo(v)], [Logic.etqRitmo(r.tipo), (s) => s.parcial, (v) => U.fmtTiempo(v, dec)],
      ...(ss.length > 1 && r.parcial ? [['Vs. promedio', (s) => (s.parcial ? s.parcial - r.parcial : null), (v) => `${conSigno(+v.toFixed(dec), (x) => x.toFixed(dec).replace('.', ','))} s`]] : []),
      ['Vatios', (s) => s.vatios, String], [Logic.porKm(r.tipo) ? 'Pasos/min' : 'Spm', (s) => s.spm, String],
      ...(Logic.porKm(r.tipo) ? [] : [['M por palada', porPalada, n1], ['Paladas', (s) => (s.spm && s.tiempo ? (s.spm * s.tiempo) / 60 : null), (v) => String(Math.round(v))]]),
      ['Pulso', (s) => s.ppm, String], ['W por latido', (s) => (s.vatios && s.ppm ? s.vatios / s.ppm : null), n2]].filter(([, de]) => ss.some((s) => de(s) != null));
    return `<div class="table-wrap"><table class="t series-t gd-tabla"><thead><tr><th>#</th>${cols.map(([n]) => `<th class="r">${esc(n)}</th>`).join('')}</tr></thead><tbody>${ss.map((s, i) => `<tr><td class="mono dim">${i + 1}</td>${cols.map(([, de, f]) => { const v = de(s); return `<td class="r num">${v == null ? '—' : esc(f(v))}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`;
  }

  function abrir(r) {
    if (!r) return;
    const ss = r.series || [], ds = datos(r), ms = medidas(r.tipo), todas = veces(r), otras = todas.filter((x) => x.id !== r.id).reverse();
    const anterior = otras.find((x) => x.fecha <= r.fecha) || null;
    const conSeries = ss.length > 1 && ms.some((m) => hayAlgo(ss.map(m.de))), conCurva = (r.curva || []).length > 5;
    let modo = conSeries ? 'series' : 'curva', comp = conSeries && anterior ? anterior.id : '';
    const etqVez = (x) => `${U.fechaMedia(x.fecha)}${x.parcial ? ` · ${U.fmtTiempo(x.parcial, Logic.porKm(x.tipo) ? 0 : 1)}` : ''}`;
    U.modal({
      titulo: r.titulo || 'Sesión', sub: `Gráficos y datos · ${Logic.nombreDep(r.deportistaId)} · ${U.fechaMedia(r.fecha)}`, ancho: 760,
      html: `${conSeries ? resumen(r) : ''}
        ${conSeries && conCurva ? '<div class="pills sueltas mb-s"><button class="pill" data-modo="series">Serie por serie</button><button class="pill" data-modo="curva">Palada por palada</button></div>' : ''}
        ${conSeries && otras.length ? `<label class="row gap-s small muted mb-s" data-comp-caja>Comparar con <select class="input sm grow" data-comp style="min-width:0"><option value="">Nada</option>${otras.map((x) => `<option value="${esc(x.id)}" ${x.id === comp ? 'selected' : ''}>${esc(etqVez(x))}</option>`).join('')}</select></label>` : ''}
        <div class="gd-ley xs muted mb-s" data-ley></div><div data-caja></div><div class="xs muted mb" data-pie></div>
        ${todas.length > 1 && r.parcial ? '<div class="eyebrow mb-s">Las veces que hizo este trabajo</div><div data-veces></div><div class="xs muted mb" data-veces-pie></div>' : ''}
        ${ds.length ? `<div class="eyebrow mb-s">Más datos</div><div class="gd-kpis mb" data-mas>${ds.map(([n, v, nota]) => `<div class="kpi"><div class="lbl">${esc(n)}</div><div class="v" style="font-size:18px">${esc(v)}</div><div class="xs muted">${esc(nota)}</div></div>`).join('')}</div>` : ''}
        ${ss.length ? `<div class="eyebrow mb-s">${ss.length > 1 ? 'Cada serie' : 'Los números'}</div>${tablaCompleta(r)}` : ''}
        <div class="row gap end mt"><button class="btn primary" data-close>Cerrar</button></div>`,
      onMount: (el) => {
        const caja = $('[data-caja]', el), cv = $('[data-veces]', el);
        const pintar = () => {
          $$('[data-modo]', el).forEach((b) => { b.className = `pill ${b.dataset.modo === modo ? 'on solid' : ''}`; });
          const cc = $('[data-comp-caja]', el); if (cc) cc.style.display = modo === 'series' ? '' : 'none';
          const c = modo === 'series' && comp ? DB.get('resultados', comp) : null;
          $('[data-ley]', el).innerHTML = conSeries || conCurva ? `<span><i class="gd-l1"></i>${esc(U.fechaMedia(r.fecha))}</span>${c ? `<span><i class="gd-l2"></i>${esc(U.fechaMedia(c.fecha))}</span>` : ''}<span><i class="gd-l3"></i>Promedio</span>` : '';
          if (modo === 'curva' && conCurva) {
            const pts = r.curva.map(deCurva), n = pts.length, xs = pts.map((_, i) => i / (n - 1));
            const l = medidas('ergo').map((m) => ({ ...m, vals: pts.map((p) => m.de(p) ?? null) })).filter((m) => hayAlgo(m.vals));
            grupo(caja, l, xs, xs.map((x, i) => (i === 0 ? 'Inicio' : i === Math.round((n - 1) / 2) ? 'Mitad' : i === n - 1 ? 'Final' : '')), { nombrePt: (i) => `${Math.round(xs[i] * 100)} % del trabajo`, puntos: false });
            $('[data-pie]', el).textContent = 'Tomado del ergómetro mientras remaba. Tocá el gráfico para ver cada momento.';
          } else if (conSeries) {
            const ej = ejeSeries(r);
            const l = ms.map((m) => ({ ...m, vals: ss.map((s) => m.de(s) || null), prom: { ritmo: r.parcial, vatios: r.vatios }[m.k],  ...(c ? { comp: ss.map((_, i) => (c.series[i] ? m.de(c.series[i]) || null : null)) } : {}) })).filter((m) => hayAlgo(m.vals));
            grupo(caja, l, ej.xs, ej.etqs, { nombrePt: (i) => ej.txt[i], nombreComp: c ? U.fechaCorta(c.fecha) : '' });
            $('[data-pie]', el).textContent = `${ej.pie}. Tocá un punto para ver esa serie en todos los gráficos.`;
          } else $('[data-pie]', el).textContent = 'Este trabajo tiene un solo parcial: no hay series para comparar entre sí.';
          if (cv) {
            const v = todas.filter((x) => x.parcial).slice(-20), n = v.length, m = ms[0];
            grupo(cv, [{ ...m, vals: v.map((x) => x.parcial), media: false }], v.map((_, i) => (n > 1 ? i / (n - 1) : 0.5)), v.map((x) => U.fechaCorta(x.fecha)), { nombrePt: (i) => U.fechaMedia(v[i].fecha), reposo: `promedio de ${n} veces` });
            const mejor = v.reduce((a, x) => (x.parcial < a.parcial ? x : a));
            $('[data-veces-pie]', el).textContent = `La mejor: ${m.fmt(mejor.parcial)} el ${U.fechaMedia(mejor.fecha)}${mejor.id === r.id ? ' (esta)' : ''}. Cuentan los trabajos con las mismas series${r.tipo === 'agua' ? ' y el mismo tipo de bote' : ''}.`;
          }
        };
        pintar(); alCambiarAncho(el.querySelector('.modal-body'), pintar);
        $$('[data-modo]', el).forEach((b) => { b.onclick = () => { modo = b.dataset.modo; pintar(); }; });
        const s = $('[data-comp]', el); if (s) s.onchange = () => { comp = s.value; pintar(); };
      },
    });
  }

  /* ---------------- Todo el equipo en un entreno (entrenador) ---------------- */
  // Ordenados por ritmo: primero las chicas, después los chicos
  const delEntreno = (e) => Logic.porSexo(Logic.deportistasDe().map((d) => ({ d, r: Logic.resultadoDe(e.id, d.id) })).filter((x) => x.r && x.r.parcial).sort((a, b) => a.r.parcial - b.r.parcial)).flatMap((g) => g.l);
  const hayEntreno = (e) => delEntreno(e).length > 0;
  function entreno(e) {
    const l = delEntreno(e);
    if (!l.length) return;
    const ms = medidas(e.tipo).filter((m) => l.some((x) => hayAlgo((x.r.series || []).map(m.de))));
    const fmt = medidas(e.tipo)[0].fmt, conSeries = l.filter((x) => (x.r.series || []).length > 1);
    const km = Logic.porKm(e.tipo), si = (v, f) => (v == null || !Number.isFinite(v) ? '—' : f(v)), red = (v) => String(Math.round(v)), calc = new Map(l.map((x) => [x, calculos(x.r)]));
    const cols = [['Deportista', (x) => x.d.nombre], ['Metros', (x) => si(x.r.metros, red)], ['Tiempo', (x) => U.fmtTiempo(x.r.tiempo)], [Logic.etqRitmo(e.tipo), (x) => fmt(x.r.parcial)],
      ...(e.tipo === 'ergo' ? [['Vatios', (x) => si(x.r.vatios, red)], ['W/kg', (x) => si(calc.get(x).wkg, n2)], ['% de su 2000', (x) => si(calc.get(x).pct2000, (v) => `${red(v)} %`)]] : []),
      ['Spm', (x) => si(x.r.spm, red)], ...(km ? [] : [['M por palada', (x) => si(calc.get(x).dpp, n1)], ['Paladas', (x) => si(calc.get(x).paladas, red)]]),
      ['Parejo', (x) => si(calc.get(x).parejo, (v) => `± ${n1(v)} s`)], ['Caída', (x) => si(calc.get(x).caida, (v) => `${conSigno(+v.toFixed(1), n1)} s`)],
      ['Pulso', (x) => si(x.r.ppm, red)], ['Pulso máx.', (x) => si(calc.get(x).pulsoMax, red)], ...(e.tipo === 'ergo' ? [['W por latido', (x) => si(calc.get(x).wLatido, n2)]] : []),
      ['Energía', (x) => si(x.r.energia, red)], ['Coste', (x) => si(x.r.coste, red)], ['Carga', (x) => si(calc.get(x).carga, red)], ['Sexo', (x) => Logic.sexoDe(x.d) || '—']].filter(([n, de], i) => i < 4 || l.some((x) => de(x) !== '—'));
    let quien = l[0].d.id, med = ms.length ? ms[0].k : '';
    // Cada persona: su promedio (punto) y de su serie más lenta a la más rápida (línea)
    const filas = l.map((x) => { const ps = (x.r.series || []).map((s) => s.parcial).filter(Boolean); return { ...x, a: Math.min(x.r.parcial, ...ps), b: Math.max(x.r.parcial, ...ps) }; });
    const lo = Math.min(...filas.map((f) => f.a)), hi = Math.max(...filas.map((f) => f.b)), pos = (v) => (hi > lo ? 98 - ((v - lo) / (hi - lo)) * 96 : 50).toFixed(1);
    U.modal({
      titulo: e.titulo || 'Entreno', sub: `Gráficos del equipo · ${U.fechaMedia(e.fecha)}`, ancho: 820,
      html: `<div class="eyebrow mb-s">Ritmo de cada uno</div>
        <div class="card flush gd-rank mb-s">${Logic.porSexo(filas).map((g) => `<div class="gd-grupo eyebrow">${g.t}</div>` + g.l.map((f) => `<button type="button" class="gd-fila" data-quien="${esc(f.d.id)}"><span class="ellipsis">${esc(f.d.nombre)}${e.tipo === 'agua' && Logic.claseDe(f.r) ? ` <span class="xs muted">${esc(Logic.claseDe(f.r))}</span>` : ''}</span><span class="gd-pista" title="De ${esc(fmt(f.b))} a ${esc(fmt(f.a))}"><i style="left:${pos(f.b)}%;right:${(100 - pos(f.a)).toFixed(1)}%"></i><b style="left:${pos(f.r.parcial)}%"></b></span><span class="mono">${esc(fmt(f.r.parcial))}</span></button>`).join('')).join('')}</div>
        <div class="xs muted mb">Punto: su promedio. Línea: de su serie más lenta a la más rápida. A la derecha = más rápido. Tocá a alguien para verlo abajo.</div>
        ${ms.length ? `<div class="eyebrow mb-s">Serie por serie</div>${ms.length > 1 ? `<div class="pills sueltas mb-s">${ms.map((m) => `<button class="pill" data-med="${m.k}">${esc(m.nombre)}</button>`).join('')}</div>` : ''}<div class="gd-ley xs muted mb-s" data-ley></div><div data-caja></div>` : ''}
        <div class="eyebrow mb-s mt">Todos los datos</div>
        <div class="table-wrap"><table class="t series-t gd-tabla" data-todos><thead><tr>${cols.map(([n], i) => `<th class="${i ? 'r' : ''}">${esc(n)}</th>`).join('')}</tr></thead><tbody>${l.map((x) => `<tr>${cols.map(([, de], i) => `<td class="${i ? 'r num' : ''}">${i ? esc(de(x)) : `<b>${esc(de(x))}</b>`}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
        <div class="xs muted mt-s">Parejo: cuánto varían sus series. Caída: la última menos la primera. Carga: coste × minutos. “—” es que falta algún dato anotado.</div>
        <div class="row gap end mt wrap"><button class="btn ghost" data-bajar>${ICON.download || ''} Descargar tabla</button><span class="grow"></span><button class="btn" data-suyo></button><button class="btn primary" data-close>Cerrar</button></div>`,
      onMount: (el) => {
        const pintar = () => {
          const x = l.find((y) => y.d.id === quien);
          $$('[data-quien]', el).forEach((b) => { b.classList.toggle('on', b.dataset.quien === quien); b.setAttribute('aria-pressed', b.dataset.quien === quien); });
          $$('[data-med]', el).forEach((b) => { b.className = `pill ${b.dataset.med === med ? 'on solid' : ''}`; });
          const bs = $('[data-suyo]', el); bs.textContent = `Ver los gráficos de ${x.d.nombre.split(' ')[0]}`; bs.style.display = hay(x.r) ? '' : 'none';
          if (!ms.length) return;
          const m = ms.find((y) => y.k === med), n = Math.max(...conSeries.map((y) => y.r.series.length)), idx = Array.from({ length: n }, (_, i) => i);
          const de = (y) => idx.map((i) => (y.r.series[i] ? m.de(y.r.series[i]) || null : null));
          const sx = Logic.sexoDe(x.d), suGrupo = conSeries.filter((y) => Logic.sexoDe(y.d) === sx); // se compara con su grupo
          const todos = suGrupo.map(de), suyo = (x.r.series || []).length > 1 ? de(x) : idx.map(() => null);
          $('[data-ley]', el).innerHTML = `<span><i class="gd-l1"></i>${esc(x.d.nombre)}</span>${suGrupo.length > 1 ? `<span><i class="gd-l2"></i>Promedio ${{ F: 'de las chicas', M: 'de los chicos' }[sx] || 'de su grupo'}</span><span><i class="gd-l4"></i>${sx === 'F' ? 'Las demás' : 'Los demás'}</span>` : ''}`;
          grupo($('[data-caja]', el), [{ ...m, vals: suyo, comp: suGrupo.length > 1 ? idx.map((i) => prom(todos.map((t) => t[i]))) : null, fondo: suGrupo.filter((y) => y !== x).map(de), media: false, alto: 240 }],
            idx.map((i) => (n > 1 ? i / (n - 1) : 0.5)), idx.map((i) => String(i + 1)), { nombrePt: (i) => `Serie ${i + 1}`, nombreComp: 'su grupo' });
        };
        pintar(); alCambiarAncho(el.querySelector('.modal-body'), pintar);
        U.on(el, 'click', '[data-quien]', (ev, b) => { quien = b.dataset.quien; pintar(); });
        U.on(el, 'click', '[data-med]', (ev, b) => { med = b.dataset.med; pintar(); });
        $('[data-bajar]', el).onclick = () => U.descargarCSV(`datos-${e.titulo || 'entreno'}-${e.fecha}`, [cols.map(([n]) => n), ...l.map((x) => cols.map(([, de]) => (de(x) === '—' ? '' : de(x))))]);
        $('[data-suyo]', el).onclick = () => abrir(l.find((y) => y.d.id === quien).r);
      },
    });
  }

  return { abrir, hay, entreno, hayEntreno, achicarCurva };
})();
