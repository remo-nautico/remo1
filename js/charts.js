/* ============================================================
   REMO · Gráficos SVG (sin librerías)
   ============================================================ */
const Charts = (() => {
  // series: [{ nombre, color, puntos: [{ fecha:'AAAA-MM-DD', y:Number, txt? }] }]
  // opts: { alto, invertir (menor es mejor → arriba), fmt, area, mejor, idHover }
  function linea(series, opts = {}) {
    const W = opts.ancho || 640, H = opts.alto || 240;
    const P = { l: 46, r: 16, t: 16, b: 26 };
    const pts = series.flatMap((s) => s.puntos);
    if (!pts.length) return `<div class="empty small">Todavía no hay datos para este gráfico.</div>`;
    const xs = pts.map((p) => U.parse(p.fecha).getTime());
    let x0 = Math.min(...xs), x1 = Math.max(...xs);
    if (x0 === x1) { x0 -= 86400000 * 3; x1 += 86400000 * 3; }
    const ys = pts.map((p) => p.y);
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
      grid += `<text x="${P.l - 6}" y="${py + 3}" class="ch-lbl" text-anchor="end">${U.esc(fmt(y))}</text>`;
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

    let paths = '';
    series.forEach((s, si) => {
      const ord = [...s.puntos].sort((a, b) => a.fecha.localeCompare(b.fecha));
      if (!ord.length) return;
      const d = ord.map((p, i) => `${i ? 'L' : 'M'}${fx(p.fecha).toFixed(1)},${fy(p.y).toFixed(1)}`).join(' ');
      if (opts.area && series.length === 1) {
        const base = opts.invertir ? P.t + (H - P.t - P.b) : H - P.b;
        paths += `<defs><linearGradient id="grd${si}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${s.color}" stop-opacity=".35"/><stop offset="1" stop-color="${s.color}" stop-opacity="0"/></linearGradient></defs>`;
        paths += `<path d="${d} L${fx(ord[ord.length - 1].fecha)},${base} L${fx(ord[0].fecha)},${base} Z" fill="url(#grd${si})"/>`;
      }
      paths += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${series.length > 1 ? 1.6 : 2.2}" class="ch-line" data-serie="${si}" stroke-linejoin="round"/>`;
      if (series.length === 1 || ord.length < 25 || opts.puntos) {
        ord.forEach((p) => {
          paths += `<circle cx="${fx(p.fecha)}" cy="${fy(p.y)}" r="${series.length > 1 ? 2.2 : 3}" fill="${s.color}" class="ch-pt" data-serie="${si}"><title>${U.esc(s.nombre)} · ${U.fechaCorta(p.fecha)} · ${U.esc(p.txt || fmt(p.y))}</title></circle>`;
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
  function barras(datos, { alto = 120, color = '#6af28f', fmt = (v) => v } = {}) {
    const max = Math.max(1, ...datos.map((d) => d.v));
    return `<div class="bars" style="height:${alto}px">${datos.map((d) => `
      <div class="bar-col" title="${U.esc(d.etq)}: ${U.esc(fmt(d.v))}">
        <div class="bar" style="height:${(d.v / max) * 100}%;background:${d.color || color}"></div>
        <span>${U.esc(d.etq)}</span>
      </div>`).join('')}</div>`;
  }

  const PALETA = ['#ff7eb6', '#3dd6d0', '#ffb547', '#6af28f', '#b48cff', '#4c8dff', '#ff6b5e', '#e6e05a', '#5ad1ff', '#ff9f6b', '#9be37a', '#d78cff'];
  return { linea, interactivo, alTocar, barras, PALETA };
})();
