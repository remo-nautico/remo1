/* ============================================================
   REMO · Gráficos SVG (sin librerías)
   ============================================================ */
const Charts = (() => {
  let nGrad = 0;
  // series: [{ nombre, color, puntos: [{ fecha:'AAAA-MM-DD', y:Number, txt? }] }]
  // opts: { alto, invertir (menor es mejor → arriba), fmt, area, mejor, idHover }
  function linea(series, opts = {}) {
    const W = opts.ancho || (innerWidth > 1100 ? 980 : 640), H = opts.alto || (innerWidth > 1100 ? 300 : 240);
    const P = { l: 10, r: 56, t: 22, b: 28 }; // la escala va a la derecha, del lado del último dato
    const pts = series.flatMap((s) => s.puntos);
    if (!pts.length) return `<div class="empty small">Todavía no hay datos para este gráfico.</div>`;
    const xs = pts.map((p) => U.parse(p.fecha).getTime());
    let x0 = Math.min(...xs), x1 = Math.max(...xs);
    if (x0 === x1) { x0 -= 86400000 * 3; x1 += 86400000 * 3; }
    const ys = pts.map((p) => p.y);
    if (opts.meta) ys.push(opts.meta);
    let y0 = Math.min(...ys), y1 = Math.max(...ys);
    const pad = (y1 - y0) * 0.12 || Math.abs(y0 * 0.05) || 1;
    y0 -= pad; y1 += pad;
    const fx = (f) => P.l + ((U.parse(f).getTime() - x0) / (x1 - x0)) * (W - P.l - P.r);
    const fy = (y) => opts.invertir
      ? P.t + ((y - y0) / (y1 - y0)) * (H - P.t - P.b)
      : P.t + ((y1 - y) / (y1 - y0)) * (H - P.t - P.b);
    const fmt = opts.fmt || ((v) => v.toFixed(0));

    let grid = '';
    const nT = 4;
    for (let i = 0; i <= nT; i++) {
      const y = y0 + ((y1 - y0) * i) / nT;
      const py = fy(y);
      grid += `<line x1="${P.l}" x2="${W - P.r}" y1="${py}" y2="${py}" class="ch-grid"/>`;
      grid += `<text x="${W - P.r + 9}" y="${py + 4}" class="ch-lbl">${U.esc(fmt(y))}</text>`;
    }
    // Etiquetas de meses en el eje X
    const d0 = new Date(x0), d1 = new Date(x1);
    const dias = (x1 - x0) / 86400000;
    let xl = '';
    if (dias > 45) {
      for (let d = new Date(d0.getFullYear(), d0.getMonth() + 1, 1); d <= d1; d.setMonth(d.getMonth() + 1)) {
        const f = U.iso(d);
        xl += `<text x="${fx(f)}" y="${H - 6}" class="ch-lbl" text-anchor="middle">${U.MESES_CORTO[d.getMonth()]}</text>`;
      }
    } else {
      const paso = Math.max(1, Math.round(dias / 5));
      for (let d = new Date(d0); d <= d1; d.setDate(d.getDate() + paso)) {
        const f = U.iso(d);
        xl += `<text x="${fx(f)}" y="${H - 6}" class="ch-lbl" text-anchor="middle">${U.fechaCorta(f)}</text>`;
      }
    }

    // Objetivo: línea punteada naranja
    if (opts.meta) grid += `<line x1="${P.l}" x2="${W - P.r}" y1="${fy(opts.meta)}" y2="${fy(opts.meta)}" stroke="var(--accion)" stroke-width="2" stroke-dasharray="3 6" stroke-linecap="round"/><text x="${P.l + 2}" y="${fy(opts.meta) - 7}" class="ch-best">Objetivo ${U.esc(fmt(opts.meta))}</text>`;
    let paths = '';
    series.forEach((s, si) => {
      const ord = [...s.puntos].sort((a, b) => a.fecha.localeCompare(b.fecha));
      if (!ord.length) return;
      const d = ord.map((p, i) => `${i ? 'L' : 'M'}${fx(p.fecha).toFixed(1)},${fy(p.y).toFixed(1)}`).join(' ');
      if (opts.area && series.length === 1) {
        const gid = `grd${++nGrad}`; const base = opts.invertir ? P.t + (H - P.t - P.b) : H - P.b;
        paths += `<defs><linearGradient id="${gid}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" style="stop-color:${s.color};stop-opacity:.28"/><stop offset="1" style="stop-color:${s.color};stop-opacity:0"/></linearGradient></defs>`;
        paths += `<path d="${d} L${fx(ord[ord.length - 1].fecha)},${base} L${fx(ord[0].fecha)},${base} Z" fill="url(#${gid})"/>`;
      }
      paths += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${series.length > 1 ? 2 : 2.6}" class="ch-line" data-serie="${si}" stroke-linejoin="round"/>`;
      if (series.length === 1 || ord.length < 25 || opts.puntos) {
        ord.forEach((p) => {
          paths += `<circle cx="${fx(p.fecha)}" cy="${fy(p.y)}" r="${series.length > 1 ? 4 : 5}" fill="${s.color}" class="ch-pt" data-serie="${si}"><title>${U.esc(s.nombre)} · ${U.fechaCorta(p.fecha)} · ${U.esc(p.txt || fmt(p.y))}</title></circle>`;
        });
      }
      // Puntos tocables (invisibles): al tocar el gráfico se elige el más cercano
      ord.forEach((p) => {
        if (p.id) paths += `<circle cx="${fx(p.fecha).toFixed(1)}" cy="${fy(p.y).toFixed(1)}" r="0" class="ch-hit" data-pid="${U.esc(p.id)}" data-serie="${si}" data-color="${s.color}"/>`;
      });
    });
    // Marca de "mejor"
    if (opts.mejor && series.length === 1) {
      const ord = series[0].puntos;
      const best = ord.reduce((a, p) => (!a || (opts.invertir ? p.y < a.y : p.y > a.y) ? p : a), null);
      if (best) {
        const bx = fx(best.fecha), by = fy(best.y);
        paths += `<circle cx="${bx}" cy="${by}" r="6" fill="none" stroke="${series[0].color}" stroke-width="1.5"/>`;
        paths += `<text x="${Math.min(bx, W - 120)}" y="${Math.max(by - 12, 12)}" class="ch-best" text-anchor="middle">Mejor ${U.esc(fmt(best.y))}</text>`;
      }
    }
    const leyenda = series.length > 1 && opts.leyenda !== false
      ? `<div class="ch-legend">${series.map((s, i) => `<span data-serie="${i}"><i style="background:${s.color}"></i>${U.esc(s.nombre)}</span>`).join('')}</div>`
      : '';
    const tocable = pts.some((p) => p.id);
    return `<div class="chart${tocable ? ' tocable' : ''}"><svg viewBox="0 0 ${W} ${H}" class="ch-svg">${grid}${xl}${paths}</svg>${leyenda}</div>`;
  }

  // Resalta una serie al pasar por la leyenda o la línea
  function interactivo(root) {
    const svg = root.querySelector('.ch-svg');
    if (!svg) return;
    const set = (i) => {
      root.querySelectorAll('[data-serie]').forEach((el) => {
        el.classList.toggle('dim', i !== null && el.dataset.serie !== String(i));
      });
    };
    root.querySelectorAll('[data-serie]').forEach((el) => {
      el.addEventListener('mouseenter', () => set(el.dataset.serie));
      el.addEventListener('mouseleave', () => set(null));
    });
  }

  // Tocar el gráfico → el punto más cercano (con id) → fn(id)
  function alTocar(root, fn) {
    root.querySelectorAll('.chart.tocable .ch-svg').forEach((svg) => {
      const hits = [...svg.querySelectorAll('.ch-hit')];
      if (!hits.length) return;
      const multi = new Set(hits.map((h) => h.dataset.serie)).size > 1;
      let marca = null;
      svg.addEventListener('click', (ev) => {
        const m = svg.getScreenCTM();
        if (!m) return;
        const pt = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(m.inverse());
        const visibles = hits.filter((h) => !h.classList.contains('dim'));
        let best = null, bd = Infinity;
        (visibles.length ? visibles : hits).forEach((h) => {
          const dx = +h.getAttribute('cx') - pt.x, dy = +h.getAttribute('cy') - pt.y;
          // Con una sola serie manda la fecha (eje X); con varias, la distancia real
          const d = multi ? Math.hypot(dx, dy) : Math.abs(dx) + Math.abs(dy) * 0.05;
          if (d < bd) { bd = d; best = h; }
        });
        if (!best || (multi && bd > 40)) return;
        if (marca) marca.remove();
        marca = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        marca.setAttribute('cx', best.getAttribute('cx')); marca.setAttribute('cy', best.getAttribute('cy'));
        marca.setAttribute('r', '7'); marca.setAttribute('class', 'ch-sel'); marca.setAttribute('stroke', best.dataset.color || '#fff');
        svg.appendChild(marca);
        fn(best.dataset.pid);
      });
    });
  }

  // Barras pequeñas (asistencia, metros por día…)
  function barras(datos, { alto = 120, color = 'var(--barra)', fmt = (v) => v } = {}) {
    const max = Math.max(1, ...datos.map((d) => d.v));
    return `<div class="bars" style="height:${alto}px">${datos.map((d) => `
      <div class="bar-col" title="${U.esc(d.etq)}: ${U.esc(fmt(d.v))}">
        <div class="bar" style="height:${(d.v / max) * 100}%;background:${d.color || color}"></div>
        <span>${U.esc(d.etq)}</span>
      </div>`).join('')}</div>`;
  }

  const PALETA = ['#2f7bff', '#e8372d', '#12b5c0', '#e0a01c', '#7a6cf0', '#5f9e12'];

  /* ---------- El trabajo dibujado ----------
     Una barra por serie: el ancho es lo que dura y el alto la zona. Las pausas son barras bajitas.
     Solo sale lo que está programado; no se inventan entradas en calor. */
  const ALTO_ZONA = { z1: 54, z2: 64, z3: 73, z4: 82, z5: 91, z6: 100 };
  function trabajo(e, { mini = false, alto } = {}) {
    const bl = (e && e.bloques) || [];
    const zona = Logic.normZona(e && e.categoria);
    let l = [];
    bl.forEach((b) => {
      const n = Math.max(1, Number(b.reps) || 1), seg = b.tipo === 'tiempo' ? Number(b.valor) || 0 : ((Number(b.valor) || 0) / 500) * 120; // a 2:00 cada 500 m
      for (let i = 0; i < n; i++) { l.push({ s: seg }); if (b.descanso) l.push({ s: b.descanso, p: 1 }); }
    });
    while (l.length && l[l.length - 1].p) l.pop();
    if (!l.length) return '';
    if (l.length > 41) l = l.filter((x) => !x.p).slice(0, 41); // muchas pasadas cortas: solo las series
    const h = ALTO_ZONA[zona] || 73, tot = l.reduce((a, x) => a + x.s, 0) || 1;
    const col = e.esTest ? 'var(--accion)' : { z4: 'var(--z4)', z5: 'var(--z5)', z6: 'var(--z6)' }[zona] || 'var(--barra2)';
    return `<div class="trab ${mini ? 'mini' : ''}" style="${alto ? `--h:${alto}px` : ''}" role="img" aria-label="${U.esc(U.descBloques(bl))}">${l.map((x) => `<i class="${x.p ? 'p' : ''}" style="flex:${Math.max(x.s / tot, 0.008).toFixed(4)} 1 0;height:${x.p ? 24 : h}%;${x.p ? '' : `--c:${col}`}"></i>`).join('')}</div>`;
  }
  // Anillo "14/18"
  function anillo(n, total, tam) {
    const c = 2 * Math.PI * 26, p = total ? Math.min(1, n / total) : 0;
    return `<div class="anillo" ${tam ? `style="--t:${tam}px"` : ''} role="img" aria-label="${n} de ${total}"><svg viewBox="0 0 62 62" fill="none" stroke-width="6.5"><circle cx="31" cy="31" r="26" style="stroke:var(--line2)"/>${p ? `<circle cx="31" cy="31" r="26" style="stroke:var(--anillo, var(--acc))" stroke-linecap="round" stroke-dasharray="${(c * p).toFixed(1)} ${c.toFixed(1)}"/>` : ''}</svg><span>${n}/${total}</span></div>`;
  }
  /* ---------- /500 de cada serie, con la banda del objetivo ----------
     Más arriba = más rápido. ritmo: { de, a } del entreno (opcional) */
  function porSerie(r, ritmo) {
    const ps = (r.series || []).map((s) => s.parcial).filter(Boolean);
    if (ps.length < 2) return '';
    const W = 380, H = 170, P = { l: 8, r: 50, t: 14, b: 24 };
    const ys = [...ps, ...(ritmo && ritmo.de ? [ritmo.de, ritmo.a || ritmo.de] : [])];
    let y0 = Math.min(...ys), y1 = Math.max(...ys); const pad = Math.max(0.6, (y1 - y0) * 0.18); y0 -= pad; y1 += pad;
    const fx = (i) => P.l + 14 + (i * (W - P.l - P.r - 28)) / (ps.length - 1), fy = (v) => P.t + ((v - y0) / (y1 - y0)) * (H - P.t - P.b);
    const banda = ritmo && ritmo.de ? [Math.min(ritmo.de, ritmo.a || ritmo.de), Math.max(ritmo.de, ritmo.a || ritmo.de)] : null;
    const paso = Math.ceil(ps.length / 10);
    return `<div class="chart mt"><svg viewBox="0 0 ${W} ${H}" class="ch-svg" role="img" aria-label="Parcial de cada serie">
      ${banda ? `<rect x="${P.l}" y="${fy(banda[0]) - 3}" width="${W - P.l - P.r}" height="${Math.max(6, fy(banda[1]) - fy(banda[0]) + 6)}" rx="8" fill="var(--acc)" opacity=".16"/>` : ''}
      ${[0, 1, 2].map((i) => { const v = y0 + pad + ((y1 - y0 - 2 * pad) * i) / 2; return `<line x1="${P.l}" x2="${W - P.r}" y1="${fy(v)}" y2="${fy(v)}" class="ch-grid"/><text x="${W - P.r + 8}" y="${fy(v) + 4}" class="ch-lbl">${U.fmtTiempo(v)}</text>`; }).join('')}
      <polyline points="${ps.map((v, i) => `${fx(i).toFixed(1)},${fy(v).toFixed(1)}`).join(' ')}" fill="none" stroke="var(--acc)" stroke-width="2.6" stroke-linejoin="round"/>
      ${ps.map((v, i) => `<circle cx="${fx(i)}" cy="${fy(v)}" r="5" fill="var(--acc)" class="ch-pt"><title>Serie ${i + 1}: ${U.fmtTiempo(v)}</title></circle>${i % paso ? '' : `<text x="${fx(i)}" y="${H - 6}" class="ch-lbl" text-anchor="middle">${i + 1}</text>`}`).join('')}
    </svg><div class="small muted">Parcial de cada ${r.corrido ? 'tramo' : 'serie'}, más arriba es más rápido${banda ? '. La franja es el objetivo' : ''}.</div></div>`;
  }

  /* ---------- Bote visto desde arriba ----------
     asientos: nombres (o null) de proa a popa; yo: el asiento marcado */
  function casco(clase, asientos = [], yo = -1) {
    const conTim = ['4+', '8+'].includes(clase), n = (Logic.PLAZAS[clase] || asientos.length || 1) - (conTim ? 1 : 0);
    const paso = n > 4 ? 46 : 62, x0 = 78, W = x0 + n * paso + (conTim ? 42 : 0) + 44, cy = 62, par = /x$/.test(clase), fin = W - 8;
    let s = `<path d="M8 ${cy} C ${x0 * 0.7} ${cy - 17}, ${x0} ${cy - 18}, ${x0 + 24} ${cy - 18} L ${fin - 46} ${cy - 18} C ${fin - 18} ${cy - 18}, ${fin - 6} ${cy - 8}, ${fin} ${cy} C ${fin - 6} ${cy + 8}, ${fin - 18} ${cy + 18}, ${fin - 46} ${cy + 18} L ${x0 + 24} ${cy + 18} C ${x0} ${cy + 18}, ${x0 * 0.7} ${cy + 17}, 8 ${cy} Z" fill="var(--panel2)" stroke="var(--casco, var(--acc))" stroke-width="1.6"/>`;
    const remo = (x, lado) => `<line x1="${x}" y1="${cy + lado * 14}" x2="${x + 9}" y2="${cy + lado * 46}" stroke="var(--muted)" stroke-width="2"/><rect x="${x + 5}" y="${lado > 0 ? cy + 43 : cy - 57}" width="9" height="14" rx="3" fill="var(--accion)"/>`;
    const persona = (x, nom, i, t) => `<circle cx="${x}" cy="${cy}" r="14" fill="${nom ? (i === yo ? 'var(--accion)' : 'var(--acc)') : 'var(--panel)'}" stroke="var(--acc)" stroke-width="1.4" ${nom ? '' : 'stroke-dasharray="3 3"'}/><text x="${x}" y="${cy + 4}" text-anchor="middle" style="font:680 10.5px var(--font);fill:${nom ? (i === yo ? 'var(--on-accion)' : 'var(--on-acc)') : 'var(--text)'}">${nom ? U.esc(U.iniciales(nom)) : t}</text>`;
    for (let i = 0; i < n; i++) { const x = x0 + 18 + i * paso; s += (par ? remo(x, 1) + remo(x, -1) : remo(x, i % 2 ? -1 : 1)) + persona(x, asientos[i], i, i + 1); }
    if (conTim) s += persona(x0 + 18 + n * paso - (paso - 42), asientos[n], n, 'T');
    return `<svg class="casco" viewBox="0 0 ${W} 124" role="img" aria-label="${U.esc(Logic.NOMBRE_CLASE[clase] || clase)}, la proa a la izquierda">${s}</svg>`;
  }
  return { trabajo, anillo, porSerie, casco, linea, interactivo, alTocar, barras, PALETA };
})();
