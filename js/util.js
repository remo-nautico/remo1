/* ============================================================
   REMO · Utilidades: fechas, formato, DOM, toasts y modales
   ============================================================ */
const U = (() => {
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  function esc(v) {
    return String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function uid(prefix = '') {
    const r = (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));
    return prefix + r;
  }

  /* ---------- Fechas (siempre 'AAAA-MM-DD' en hora local) ---------- */
  const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  const DIAS_CORTO = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];
  const DIAS_3 = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'];
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const MESES_CORTO = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

  const pad = (n) => String(n).padStart(2, '0');
  function iso(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
  function parse(s) { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); }
  function hoy() { return iso(new Date()); }
  function addDias(s, n) { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); }
  function lunes(s) { const d = parse(s); const wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd); return iso(d); }
  function semanaDe(s) { const l = lunes(s); return Array.from({ length: 7 }, (_, i) => addDias(l, i)); }
  function diaSemana(s) { return parse(s).getDay(); }
  function numSemana(s) {
    const d = parse(s);
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const dayNum = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - dayNum);
    const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
    return Math.ceil(((t - y0) / 86400000 + 1) / 7);
  }
  function difDias(a, b) { return Math.round((parse(b) - parse(a)) / 86400000); }
  function fechaLarga(s) { const d = parse(s); return `${DIAS[d.getDay()].toLowerCase()}, ${d.getDate()} de ${MESES[d.getMonth()]}`; }
  function fechaCorta(s) { const d = parse(s); return `${d.getDate()} ${MESES_CORTO[d.getMonth()]}`; }
  function fechaMedia(s) { const d = parse(s); return `${d.getDate()} ${MESES_CORTO[d.getMonth()]} ${d.getFullYear()}`; }
  function rangoSemana(s) { const w = semanaDe(s); return `${fechaCorta(w[0])} – ${fechaCorta(w[6])}`; }
  function mesTitulo(y, m) { return `${MESES[m][0].toUpperCase()}${MESES[m].slice(1)} ${y}`; }
  function cuando(s) {
    const n = difDias(hoy(), s);
    if (n === 0) return 'hoy';
    if (n === 1) return 'mañana';
    if (n === -1) return 'ayer';
    if (n > 1 && n < 7) return `en ${n} días`;
    if (n < 0 && n > -7) return `hace ${-n} días`;
    return fechaCorta(s);
  }

  /* ---------- Tiempos de remo ---------- */
  // "1:47.6" → 107.6 · "7:14.8" → 434.8 · "1:02:03" → 3723 · "95" → 95
  function parseTiempo(v) {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v === 'number') return isFinite(v) ? v : null;
    const s = String(v).trim().replace(',', '.').replace(/[’'′]/g, ':').replace(/[^\d:.]/g, '');
    if (!s) return null;
    const parts = s.split(':').map(Number);
    if (parts.some((x) => isNaN(x))) return null;
    let t = 0;
    for (const p of parts) t = t * 60 + p;
    return t;
  }
  // Tiempo escrito a mano. El teclado numérico del celular no tiene ":", así que también vale con puntos o comas:
  // "1.47.6" → 1:47.6 · "5.30" → 5:30 · "1.02.03" → 1:02:03 · "47.6" → 47.6 segundos
  function leerTiempo(v) {
    const s = String(v ?? '').trim().replace(/,/g, '.');
    if (s.includes(':')) return parseTiempo(s);
    const p = s.split('.');
    if (p.length === 3) return parseTiempo(p[2].length === 1 ? `${p[0]}:${p[1]}.${p[2]}` : p.join(':'));
    if (p.length === 2 && p[0] && p[1].length === 2) return parseTiempo(p.join(':'));
    return parseTiempo(s);
  }
  // Número escrito a mano, con coma o punto. Si no se entiende, 0
  function leerNum(v) { const n = Number(String(v ?? '').trim().replace(',', '.')); return isFinite(n) && n > 0 ? n : 0; }
  // Metros: "2.000" y "2 000" son dos mil, no dos
  function leerMetros(v) {
    const s = String(v ?? '').trim().replace(/\s|m$/gi, '');
    return Math.round(leerNum(/^\d{1,3}([.,]\d{3})+$/.test(s) ? s.replace(/[.,]/g, '') : s));
  }
  // Altura en cm; "1,75" (metros) → 175
  function leerAltura(v) { const n = leerNum(v); return n ? Math.round(n < 3 ? n * 100 : n) : null; }
  // 107.6 → "1:47.6"
  function fmtTiempo(seg, dec = 1) {
    if (seg === null || seg === undefined || !isFinite(seg)) return '—';
    // Se redondea antes de separar: 119,96 es 2:00.0 (no 1:00.0)
    const neg = seg < 0; seg = Number(Math.abs(seg).toFixed(dec));
    const h = Math.floor(seg / 3600);
    const m = Math.floor((seg % 3600) / 60);
    const sPad = (seg - h * 3600 - m * 60).toFixed(dec).padStart(dec ? 3 + dec : 2, '0');
    const out = h ? `${h}:${pad(m)}:${sPad}` : `${m}:${sPad}`;
    return (neg ? '-' : '') + out;
  }
  function fmtDuracion(seg) {
    seg = Math.round(seg || 0);
    if (!seg) return '';
    if (seg % 60 === 0) return `${seg / 60}'`;
    return `${Math.floor(seg / 60)}'${pad(seg % 60)}"`;
  }
  // Concept2: vatios = 2.80 / (seg por metro)^3
  function vatiosDeParcial(parcial) { if (!parcial) return null; return Math.round(2.8 / Math.pow(parcial / 500, 3)); }
  function parcialDeVatios(w) { if (!w) return null; return 500 * Math.cbrt(2.8 / w); }
  function parcialDe(metros, seg) { if (!metros || !seg) return null; return (seg / metros) * 500; }
  function fmtMetros(m) { if (m === null || m === undefined) return '—'; return m >= 10000 ? `${Math.round(m / 1000)} k` : `${Math.round(m).toLocaleString('es-AR')}`; }
  // Metros con su unidad: "4.000 m" o "14 km" (evita "14 k m")
  function fmtM(m) { const t = fmtMetros(m); return t === '—' ? t : t.endsWith(' k') ? t + 'm' : t + ' m'; }
  function fmtKm(m) { if (!m) return '0 k'; return m >= 1000 ? `${(m / 1000).toFixed(m >= 100000 ? 0 : 1).replace('.0', '')} k` : `${m} m`; }

  /* ---------- Descripción de entrenos ---------- */
  // bloques: [{reps, tipo:'dist'|'tiempo', valor, descanso}]
  function descBloques(bloques) {
    if (!bloques || !bloques.length) return '';
    return bloques.map((b) => {
      const val = b.tipo === 'tiempo' ? fmtDuracion(b.valor) : `${b.valor} m`;
      const reps = b.reps > 1 ? `${b.reps} × ` : '';
      const desc = b.reps > 1 && b.descanso ? ` r ${fmtDuracion(b.descanso)}` : '';
      return `${reps}${val}${desc}`;
    }).join(' + ');
  }
  function metrosEstimados(bloques) {
    let m = 0;
    (bloques || []).forEach((b) => { m += b.reps * (b.tipo === 'dist' ? b.valor : Math.round((b.valor / 60) * 250)); });
    return m;
  }
  function seriesPlanas(bloques) {
    const out = [];
    (bloques || []).forEach((b) => { for (let i = 0; i < b.reps; i++) out.push({ tipo: b.tipo, valor: b.valor, descanso: b.descanso }); });
    return out;
  }

  /* ---------- DOM ---------- */
  function on(root, ev, sel, fn) {
    root.addEventListener(ev, (e) => {
      const el = e.target.closest(sel);
      if (el && root.contains(el)) fn(e, el);
    });
  }
  function iniciales(nombre) {
    return String(nombre || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');
  }

  let toastTimer = null;
  // accion: { txt, fn } agrega un botón al aviso (por ejemplo Deshacer)
  function toast(msg, tipo = '', accion = null) {
    let el = $('#toast');
    if (!el) { el = document.createElement('div'); el.id = 'toast'; document.body.appendChild(el); }
    el.className = 'toast show ' + tipo;
    el.innerHTML = `${tipo === 'error' ? ICON.alert : tipo === 'ok' ? ICON.check : ''}<span>${esc(msg)}</span>${accion ? `<button type="button">${esc(accion.txt)}</button>` : ''}`;
    if (accion) $('button', el).onclick = () => { el.className = 'toast ' + tipo; accion.fn(); };
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.className = 'toast ' + tipo; }, accion ? 7000 : 3200);
  }

  // Modal genérico. Devuelve { el, close }. onMount(el, close) para enganchar eventos.
  function modal({ titulo = '', sub = '', html = '', ancho = 560, onMount, onClose, cuidar = false } = {}) {
    const wrap = document.createElement('div');
    wrap.className = 'modal-bg';
    wrap.innerHTML = `
      <div class="modal" style="max-width:${ancho}px" role="dialog" aria-modal="true">
        <div class="modal-head">
          <div>
            ${sub ? `<div class="eyebrow">${esc(sub)}</div>` : ''}
            <h2>${esc(titulo)}</h2>
          </div>
          <button class="icon-btn" data-close aria-label="Cerrar">${ICON.x}</button>
        </div>
        <div class="modal-body">${html}</div>
      </div>`;
    document.body.appendChild(wrap);
    document.body.classList.add('no-scroll');
    // Escape cierra solo la ventana de más arriba (y no las que cuidan lo escrito)
    const keyH = (e) => { if (e.key === 'Escape' && !e.defaultPrevented && !cuidar && $$('.modal-bg').pop() === wrap) { e.preventDefault(); close(); } };
    const close = () => {
      Animar.salida(wrap); wrap.remove(); document.removeEventListener('keydown', keyH);
      if (!$('.modal-bg')) document.body.classList.remove('no-scroll');
      if (onClose) onClose();
    };
    wrap.addEventListener('mousedown', (e) => { if (e.target === wrap && !cuidar) close(); }); // cuidar: tocar afuera no cierra (se perdería lo escrito)
    $$('[data-close]', wrap).forEach((b) => b.addEventListener('click', close));
    document.addEventListener('keydown', keyH);
    if (onMount) onMount(wrap, close);
    const first = $('input:not([type=hidden]):not([type=checkbox]), select, textarea', wrap);
    if (first && window.innerWidth > 700) setTimeout(() => first.focus(), 30);
    return { el: wrap, close };
  }

  function confirmar(texto, { ok = 'Confirmar', peligro = false } = {}) {
    return new Promise((resolve) => {
      let res = false;
      modal({
        titulo: texto,
        ancho: 420,
        html: `<div class="row gap end mt">
          <button class="btn ghost" data-close>Cancelar</button>
          <button class="btn ${peligro ? 'danger' : 'primary'}" data-ok>${esc(ok)}</button></div>`,
        onMount: (el, close) => { $('[data-ok]', el).onclick = () => { res = true; close(); }; },
        onClose: () => resolve(res),
      });
    });
  }

  // Lee un <form> a objeto simple
  function formData(form) {
    const o = {};
    $$('input, select, textarea', form).forEach((i) => {
      if (!i.name) return;
      if (i.type === 'checkbox') {
        if (i.dataset.multi !== undefined) { (o[i.name] = o[i.name] || []); if (i.checked) o[i.name].push(i.value); }
        else o[i.name] = i.checked;
      } else if (i.type === 'radio') { if (i.checked) o[i.name] = i.value; }
      else o[i.name] = i.value;
    });
    return o;
  }

  // CSV que Excel abre bien (separador ; y BOM para acentos)
  function descargarCSV(nombre, filas) {
    const txt = filas.map((f) => f.map((c) => {
      const s = String(c ?? '');
      return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    }).join(';')).join('\r\n');
    const blob = new Blob(['﻿' + txt], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nombre.endsWith('.csv') ? nombre : nombre + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // Abre una ventana imprimible (para "Guardar como PDF")
  function imprimir(titulo, cuerpoHTML) {
    const w = window.open('', '_blank');
    if (!w) { toast('El navegador bloqueó la ventana. Permití ventanas emergentes.', 'error'); return; }
    w.document.write(`<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>${esc(titulo)}</title>
      <style>
        body{font-family:Georgia,'Times New Roman',serif;color:#111;max-width:720px;margin:40px auto;padding:0 24px;line-height:1.55}
        h1{font-size:22px;margin:0 0 4px} h2{font-size:16px;margin:28px 0 8px}
        .muted{color:#555;font-size:13px} table{width:100%;border-collapse:collapse;margin-top:12px;font-family:Arial,sans-serif;font-size:13px}
        th,td{border-bottom:1px solid #ccc;padding:6px 4px;text-align:left} .firma{margin-top:64px;border-top:1px solid #111;width:260px;padding-top:6px;font-size:13px}
        .head{display:flex;justify-content:space-between;border-bottom:2px solid #111;padding-bottom:10px;margin-bottom:24px;font-family:Arial,sans-serif}
        .page{page-break-after:always} .page:last-child{page-break-after:auto}
        @media print{.noprint{display:none}}
      </style></head><body>
      <div class="noprint" style="text-align:right;margin-bottom:16px"><button data-imprimir style="padding:8px 16px;font-size:14px">Imprimir / Guardar PDF</button></div>
      ${cuerpoHTML}</body></html>`);
    w.document.close();
    const bt = w.document.querySelector('[data-imprimir]');
    if (bt) bt.onclick = () => w.print();
  }

  function promedio(arr) { const v = arr.filter((x) => x !== null && x !== undefined && isFinite(x)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; }

  return {
    $, $$, esc, uid, pad, iso, parse, hoy, addDias, lunes, semanaDe, diaSemana, numSemana, difDias,
    fechaLarga, fechaCorta, fechaMedia, rangoSemana, mesTitulo, cuando,
    DIAS, DIAS_CORTO, DIAS_3, MESES, MESES_CORTO,
    parseTiempo, leerTiempo, leerNum, leerMetros, leerAltura, fmtTiempo, fmtDuracion, vatiosDeParcial, parcialDeVatios, parcialDe, fmtMetros, fmtM, fmtKm,
    descBloques, metrosEstimados, seriesPlanas,
    on, iniciales, toast, modal, confirmar, formData, descargarCSV, imprimir, promedio,
  };
})();

/* ---------- Íconos (SVG en línea, trazo) ---------- */
const ICON = (() => {
  const s = (d, extra = '') => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" ${extra}>${d}</svg>`;
  return {
    bt: s('<path d="M7 8l10 8-5 4.5V3.5L17 8 7 16"/>'),
    ojo: s('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>'),
    copa: s('<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4c0 3 1 4.5 3.5 4.500M17 6h3c0 3-1 4.5-3.5 4.500M12 14v4M8.5 20h7"/>'),
    llave: s('<circle cx="8" cy="8" r="4.5"/><path d="M11.3 11.300L20 20M16 16l2.5-2.5"/>'),
    filtros: s('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
    lista: s('<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>'),
    compartir: s('<path d="M12 15V4M8 7.500L12 3.500l4 4M5 12.500V20h14v-7.5"/>'),
    campana: s('<path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.5 2h-15zM10 21h4"/>'),
    luna: s('<path d="M19.5 14.500A8 8 0 0 1 9.5 4.500a8 8 0 1 0 10 10z"/>'),
    calc: s('<rect x="5" y="3.5" width="14" height="17" rx="3"/><path d="M8.5 8h7M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01"/>'),
    pasos: s('<path d="M6 15c-2-4-1.5-9 1-9s2.5 5 1.5 9zM6.5 18h2M16 18c2-4 1.5-9-1-9s-2.5 5-1.5 9zM14.5 21h2"/>'),
    puntos: s('<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="2.8"/>'),
    corona: s('<path d="M4 18V8l4.5 4L12 5.500l3.5 6.500L20 8v10z"/>'),
    x: s('<path d="M6 6l12 12M18 6L6 18"/>'),
    search: s('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>'),
    cal: s('<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
    grid: s('<rect x="4" y="4" width="6.5" height="6.5" rx="1"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1"/>'),
    layers: s('<rect x="4" y="4" width="16" height="6" rx="1"/><rect x="4" y="14" width="7" height="6" rx="1"/><rect x="13" y="14" width="7" height="6" rx="1"/>'),
    boat: s('<path d="M2 15c4 3 16 3 20 0"/><path d="M12 4v11M12 6l6 6H12"/>'),
    flag: s('<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>'),
    whistle: s('<circle cx="9" cy="14" r="5"/><path d="M12.5 10.5L21 6v4l-6 3"/>'),
    inbox: s('<path d="M3 13l3-8h12l3 8v6H3z"/><path d="M3 13h5l1 2h6l1-2h5"/>'),
    shield: s('<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>'),
    pulse: s('<path d="M3 12h4l2-6 4 12 2-6h6"/>'),
    users: s('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.5-3.5 3-5.5 6.5-5.5s6 2 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 010 7M18 14.5c2 .6 3.3 2.4 3.5 5.5"/>'),
    user: s('<circle cx="12" cy="8" r="4"/><path d="M4 21c.6-4 3.8-6.5 8-6.5s7.4 2.5 8 6.5"/>'),
    chart: s('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
    linea: s('<path d="M3 20h18"/><path d="M4 16l5-6 4 3 7-8"/><circle cx="20" cy="5" r="1.2"/>'),
    pesa: s('<path d="M2 12h20"/><rect x="4" y="7" width="3" height="10" rx="1"/><rect x="17" y="7" width="3" height="10" rx="1"/><path d="M7 9v6M17 9v6"/>'),
    plus: s('<path d="M12 5v14M5 12h14"/>'),
    left: s('<path d="M15 5l-7 7 7 7"/>'),
    right: s('<path d="M9 5l7 7-7 7"/>'),
    down: s('<path d="M5 9l7 7 7-7"/>'),
    up: s('<path d="M5 15l7-7 7 7"/>'),
    camera: s('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
    image: s('<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M20.5 16l-5-5-9 8.5"/>'),
    clock: s('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
    check: s('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    edit: s('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>'),
    trash: s('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'),
    dots: s('<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>'),
    download: s('<path d="M12 4v11M7 10l5 5 5-5M4 20h16"/>'),
    sun: s('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
    flame: s('<path d="M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-6 1-9z"/>'),
    file: s('<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 13h6M9 17h6"/>'),
    bell: s('<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>'),
    alert: s('<path d="M12 3L2 20h20z"/><path d="M12 9v5M12 17v.5"/>'),
    logout: s('<path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9"/>'),
    calc: s('<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 12h1M12 12h1M16 12h0M8 16h1M12 16h1M16 16v0"/>'),
    sparkle: s('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>'),
    oar: s('<path d="M4 20L15 9"/><path d="M15 9c1-3 3-5 5-5 0 2-2 4-5 5z"/>'),
    menu: s('<path d="M4 7h16M4 12h16M4 17h16"/>'),
    ergo: s('<path d="M3 17h18"/><path d="M6 17l3-6h5"/><circle cx="17" cy="11" r="3"/><path d="M9 11l2-4"/>'),
    gear: s('<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>'),
    weather: s('<path d="M7 18h10a4 4 0 000-8 5.5 5.5 0 00-10.5 1.5A3.3 3.3 0 007 18z"/>'),
  };
})();
