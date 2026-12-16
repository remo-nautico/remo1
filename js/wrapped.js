/* ============================================================
   REMO · Tu temporada: resumen del año de cada deportista
   Historias a pantalla completa (se pasan tocando los costados)
   y una imagen final para compartir.
   ============================================================ */
const Wrapped = (() => {
  const esc = U.esc;
  const nf = (n, dec = 0) => Number(n).toLocaleString('es-AR', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const MS_SLIDE = 6500;
  const plural = (n, s, p = s + 's') => `${nf(n)} ${n === 1 ? s : p}`;

  // Años en los que el deportista tiene trabajos (el más nuevo primero)
  const aniosDe = (depId) => [...new Set(Logic.resultadosDep(depId).map((r) => r.fecha.slice(0, 4)))].filter((a) => /^\d{4}$/.test(a)).sort().reverse();
  // Año que se muestra por defecto: el actual si tiene datos, si no el último con datos
  const anioPorDefecto = (depId) => { const as = aniosDe(depId); const hoy = U.hoy().slice(0, 4); return as.includes(hoy) ? hoy : as[0] || null; };

  function metrosAnio(depId, anio) {
    return Logic.resultadosDep(depId).filter((r) => r.fecha.startsWith(anio)).reduce((a, r) => a + (Number(r.metros) || 0), 0);
  }

  /* ---------- Los números del año ---------- */
  function datos(depId, anio) {
    const todos = Logic.resultadosDep(depId).filter((r) => r.fecha.startsWith(anio));
    if (!todos.length) return null;
    const dep = DB.get('deportistas', depId) || { nombre: Logic.nombreDep(depId) };
    const remo = todos.filter((r) => r.tipo === 'ergo' || r.tipo === 'agua');
    const sum = (rs, f) => rs.reduce((a, r) => a + (Number(f(r)) || 0), 0);
    const metros = sum(todos, (r) => r.metros);
    const metrosAgua = sum(todos.filter((r) => r.tipo === 'agua'), (r) => r.metros);
    const metrosErgo = sum(todos.filter((r) => r.tipo === 'ergo'), (r) => r.metros);
    const seg = sum(todos, (r) => r.tiempo);
    // Paladas aproximadas: spm × minutos de cada trabajo
    const paladas = Math.round(sum(remo, (r) => (r.spm && r.tiempo ? (r.spm * r.tiempo) / 60 : 0)));

    const fechas = [...new Set(todos.map((r) => r.fecha))].sort();
    let racha = 1, rachaMax = 1, rachaFin = fechas[0];
    for (let i = 1; i < fechas.length; i++) {
      racha = U.addDias(fechas[i - 1], 1) === fechas[i] ? racha + 1 : 1;
      if (racha > rachaMax) { rachaMax = racha; rachaFin = fechas[i]; }
    }
    const porDia = [0, 0, 0, 0, 0, 0, 0];
    todos.forEach((r) => { porDia[U.parse(r.fecha).getDay()]++; });
    const diaFav = porDia.indexOf(Math.max(...porDia));

    const meses = Array(12).fill(0);
    todos.forEach((r) => { meses[Number(r.fecha.slice(5, 7)) - 1] += Number(r.metros) || 0; });
    const mesTop = meses.indexOf(Math.max(...meses));

    const zonas = { z1: 0, z2: 0, sprint: 0, prueba: 0 };
    remo.forEach((r) => { const c = Logic.categoriaDe(r); if (zonas[c] != null) zonas[c]++; });
    const totZ = Object.values(zonas).reduce((a, b) => a + b, 0);

    // 2000 m del año (sin los no terminados): el primero, el mejor y la mejora
    const de2000 = todos.map((r) => ({ r, t: Logic.tiempo2000(r) })).filter((x) => x.t);
    const mejor2000 = de2000.reduce((a, x) => (!a || x.t < a.t ? x : a), null);
    const primero2000 = de2000[0] || null;
    const antAnio = String(Number(anio) - 1);
    const ant2000 = Logic.resultadosDep(depId).filter((r) => r.fecha.startsWith(antAnio)).map((r) => Logic.tiempo2000(r)).filter(Boolean).sort((a, b) => a - b)[0] || null;

    const ergoOk = todos.filter((r) => r.tipo === 'ergo' && !r.incompleto);
    let mejorParcial = null, mejorParcialRes = null;
    ergoOk.forEach((r) => (r.series || []).forEach((s) => { if (s.parcial && (!mejorParcial || s.parcial < mejorParcial)) { mejorParcial = s.parcial; mejorParcialRes = r; } }));
    const aguaOk = todos.filter((r) => r.tipo === 'agua' && !r.incompleto && r.parcial && (r.metros || 0) >= 1000);
    const mejorAgua = aguaOk.reduce((a, r) => (!a || r.parcial < a.parcial ? r : a), null);
    const masLarga = todos.reduce((a, r) => ((Number(r.metros) || 0) > (Number(a && a.metros) || 0) ? r : a), null);

    // El trabajo que más repitió
    const titulos = {};
    remo.forEach((r) => { const k = String(r.titulo || '').trim(); if (k) { titulos[k] = titulos[k] || { titulo: k, n: 0 }; titulos[k].n++; } });
    const favorito = Object.values(titulos).sort((a, b) => b.n - a.n)[0] || null;

    // Puesto en el club por metros del año
    const tabla = DB.all('deportistas').map((d) => ({ id: d.id, m: metrosAnio(d.id, anio) })).filter((x) => x.m > 0).sort((a, b) => b.m - a.m);
    const puesto = tabla.findIndex((x) => x.id === depId) + 1;

    return {
      anio, dep, nombre: dep.nombre || '', club: (DB.club && DB.club.nombre) || '',
      sesiones: todos.length, dias: fechas.length, metros, metrosAgua, metrosErgo, seg, paladas,
      rachaMax, rachaFin, diaFav, porDia, meses, mesTop, zonas, totZ,
      mejor2000, primero2000, n2000: de2000.length, ant2000,
      mejorParcial, mejorParcialRes, mejorAgua, masLarga,
      favorito: favorito && favorito.n >= 2 ? favorito : null,
      puesto, enTabla: tabla.length,
    };
  }

  // Un perfil según cómo se repartieron los trabajos
  function perfil(d) {
    if (!d.totZ) return null;
    const p = (k) => d.zonas[k] / d.totZ;
    if (p('sprint') >= 0.3) return { nombre: 'Pura potencia', txt: 'Los sprints fueron lo tuyo: salidas, piezas cortas y paladas altas.', c: Logic.CATEGORIAS.sprint.color };
    if (p('prueba') >= 0.15) return { nombre: 'Modo competencia', txt: 'Te mediste un montón de veces contra el reloj.', c: Logic.CATEGORIAS.prueba.color };
    if (p('z1') >= 0.5) return { nombre: 'Motor diésel', txt: 'Construiste la base: la mayoría de tus trabajos fueron aeróbicos largos.', c: Logic.CATEGORIAS.z1.color };
    if (p('z2') >= 0.35) return { nombre: 'Ritmo de crucero', txt: 'Sostuviste el ritmo medio como nadie.', c: Logic.CATEGORIAS.z2.color };
    return { nombre: 'Todo terreno', txt: 'Un poco de todo: base, ritmo, potencia y pruebas.', c: 'var(--green)' };
  }

  const km = (m) => (m >= 100000 ? nf(m / 1000) : nf(m / 1000, 1));
  const horasTxt = (s) => { const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60); return h ? `${nf(h)} h ${m} min` : `${m} min`; };

  /* ---------- Las historias ---------- */
  function slides(d) {
    const S = [];
    const anios = aniosDe(d.dep.id || '');
    S.push({
      bg: 'linear-gradient(160deg,#0f3d2a 0%,#080b10 55%,#0b2730 100%)',
      html: `<div class="wr-top eyebrow">${esc(d.club)}</div>
        <div class="wr-mid"><div class="wr-k">Tu temporada</div><div class="wr-huge">${d.anio}</div>
        <div class="wr-name">${esc(d.nombre)}</div><p class="wr-p">Repasemos tu año de remo, número por número.</p></div>
        ${anios.length > 1 ? `<div class="wr-anios">${anios.map((a) => `<button class="${a === d.anio ? 'on' : ''}" data-anio="${a}">${a}</button>`).join('')}</div>` : ''}
        <div class="wr-hint">Tocá a la derecha para seguir ›</div>`,
    });
    const regatas = Math.floor(d.metros / 2000);
    S.push({
      bg: 'linear-gradient(170deg,#0b2730 0%,#080b10 60%)',
      html: `<div class="wr-mid"><div class="wr-k">Este año remaste</div>
        <div class="wr-huge cyan"><span data-n="${d.metros / 1000}" data-dec="${d.metros >= 100000 ? 0 : 1}">0</span><small> km</small></div>
        <p class="wr-p">Eso es como correr <b>${plural(regatas, 'regata')} de 2000 m</b>${d.metros >= 42195 ? `, o <b>${nf(d.metros / 42195, 1)} maratones</b>` : ''}.</p>
        ${d.metrosAgua && d.metrosErgo ? `<div class="wr-split"><div style="flex:${d.metrosAgua}" class="a"></div><div style="flex:${d.metrosErgo}" class="e"></div></div>
        <div class="wr-leg"><span><i class="a"></i>Agua ${km(d.metrosAgua)} km</span><span><i class="e"></i>Ergo ${km(d.metrosErgo)} km</span></div>` : ''}</div>`,
    });
    S.push({
      bg: 'linear-gradient(170deg,#2a1d3f 0%,#080b10 60%)',
      html: `<div class="wr-mid"><div class="wr-k">Entrenaste</div>
        <div class="wr-huge purple"><span data-n="${d.sesiones}">0</span><small> sesiones</small></div>
        <p class="wr-p">en <b>${plural(d.dias, 'día')}</b> distintos${d.seg ? `, durante <b>${horasTxt(d.seg)}</b>` : ''}.</p>
        ${d.paladas > 1000 ? `<p class="wr-p">Más o menos <b>${nf(d.paladas)} paladas</b>. Una por una.</p>` : ''}</div>`,
    });
    const maxMes = Math.max(...d.meses);
    if (maxMes > 0) {
      S.push({
        bg: 'linear-gradient(170deg,#3a2a0e 0%,#080b10 60%)',
        html: `<div class="wr-mid"><div class="wr-k">Tu mes más fuerte</div>
          <div class="wr-big amber">${U.MESES[d.mesTop][0].toUpperCase() + U.MESES[d.mesTop].slice(1)}</div>
          <p class="wr-p"><b>${km(d.meses[d.mesTop])} km</b> en un solo mes.</p>
          <div class="wr-bars12">${d.meses.map((m, i) => `<div><i style="height:${Math.max(2, (m / maxMes) * 100)}%" class="${i === d.mesTop ? 'on' : ''}"></i><span>${U.MESES_CORTO[i][0].toUpperCase()}</span></div>`).join('')}</div></div>`,
      });
    }
    S.push({
      bg: 'linear-gradient(170deg,#0f3d2a 0%,#080b10 60%)',
      html: `<div class="wr-mid"><div class="wr-k">Tu racha más larga</div>
        <div class="wr-huge green"><span data-n="${d.rachaMax}">0</span><small> ${d.rachaMax === 1 ? 'día' : 'días'} seguidos</small></div>
        ${d.rachaMax > 1 ? `<p class="wr-p">Terminó el ${U.fechaCorta(d.rachaFin)}.</p>` : ''}
        <p class="wr-p">Tu día favorito para entrenar: <b>los ${DIAS[d.diaFav]}</b>.</p></div>`,
    });
    const pf = perfil(d);
    if (pf) {
      const orden = ['z1', 'z2', 'sprint', 'prueba'].filter((k) => d.zonas[k]);
      S.push({
        bg: 'linear-gradient(170deg,#101c33 0%,#080b10 60%)',
        html: `<div class="wr-mid"><div class="wr-k">Tu perfil</div>
          <div class="wr-big" style="color:${pf.c}">${pf.nombre}</div><p class="wr-p">${pf.txt}</p>
          <div class="wr-split">${orden.map((k) => `<div style="flex:${d.zonas[k]};background:${Logic.CATEGORIAS[k].color}"></div>`).join('')}</div>
          <div class="wr-zonas">${orden.map((k) => `<div><i style="background:${Logic.CATEGORIAS[k].color}"></i><span>${Logic.CATEGORIAS[k].nombre}</span><b>${Math.round((d.zonas[k] / d.totZ) * 100)}%</b><small>${d.zonas[k]}</small></div>`).join('')}</div></div>`,
      });
    }
    if (d.mejor2000) {
      const mejora = d.primero2000 && d.primero2000.r !== d.mejor2000.r ? d.primero2000.t - d.mejor2000.t : 0;
      const vsAnt = d.ant2000 ? d.ant2000 - d.mejor2000.t : null;
      S.push({
        bg: 'linear-gradient(170deg,#3d0f26 0%,#080b10 60%)',
        html: `<div class="wr-mid"><div class="wr-k">Tu mejor 2000 m del año</div>
          <div class="wr-huge mono" style="color:${Logic.CATEGORIAS.prueba.color}">${U.fmtTiempo(d.mejor2000.t)}</div>
          <p class="wr-p">El ${U.fechaCorta(d.mejor2000.r.fecha)}, a ${U.fmtTiempo(d.mejor2000.t / 4)} el /500.</p>
          ${mejora > 0.05 ? `<p class="wr-p">Desde tu primer 2000 del año (${U.fmtTiempo(d.primero2000.t)}) bajaste <b class="green">${nf(mejora, 1)} s</b>.</p>` : ''}
          ${vsAnt != null ? `<p class="wr-p">${vsAnt > 0.05 ? `<b class="green">${nf(vsAnt, 1)} s</b> más rápido que tu mejor de ${Number(d.anio) - 1}.` : `Tu mejor de ${Number(d.anio) - 1} fue ${U.fmtTiempo(d.ant2000)}.`}</p>` : ''}
          <p class="wr-p xs muted">${plural(d.n2000, '2000 completo', '2000 completos')} en el año.</p></div>`,
      });
    }
    if (d.mejorParcial || d.mejorAgua) {
      S.push({
        bg: 'linear-gradient(170deg,#0b2730 0%,#080b10 60%)',
        html: `<div class="wr-mid"><div class="wr-k">Tus parciales más rápidos</div>
          ${d.mejorParcial ? `<div class="wr-row"><span>Ergómetro</span><b class="mono cyan">${U.fmtTiempo(d.mejorParcial)}</b><small>${esc(d.mejorParcialRes.titulo || '')} · ${U.fechaCorta(d.mejorParcialRes.fecha)}</small></div>` : ''}
          ${d.mejorAgua ? `<div class="wr-row"><span>Agua</span><b class="mono green">${U.fmtTiempo(d.mejorAgua.parcial)}</b><small>${esc(d.mejorAgua.titulo || '')} · ${U.fechaCorta(d.mejorAgua.fecha)}</small></div>` : ''}
          <p class="wr-p xs muted">El /500 más bajo de una serie en el ergo, y el promedio de un trabajo de 1000 m o más en el agua.</p></div>`,
      });
    }
    if (d.masLarga && d.masLarga.metros) {
      S.push({
        bg: 'linear-gradient(170deg,#1c2a12 0%,#080b10 60%)',
        html: `<div class="wr-mid"><div class="wr-k">Tu sesión más larga</div>
          <div class="wr-huge green"><span data-n="${d.masLarga.metros}">0</span><small> m</small></div>
          <p class="wr-p"><b>${esc(d.masLarga.titulo || 'Sesión')}</b><br>${U.fechaMedia(d.masLarga.fecha)}${d.masLarga.tiempo ? ` · ${U.fmtTiempo(d.masLarga.tiempo)}` : ''}</p>
          ${d.favorito ? `<div class="wr-sep"></div><div class="wr-k">El trabajo que más repetiste</div><div class="wr-mid2">${esc(d.favorito.titulo)}</div><p class="wr-p"><b>${d.favorito.n} veces</b> este año.</p>` : ''}</div>`,
      });
    }
    if (d.puesto && d.enTabla >= 3) {
      const top = Math.max(1, Math.round((d.puesto / d.enTabla) * 100));
      S.push({
        bg: 'linear-gradient(170deg,#3a2a0e 0%,#080b10 60%)',
        html: `<div class="wr-mid"><div class="wr-k">En el club</div>
          <div class="wr-huge amber">#<span data-n="${d.puesto}">0</span></div>
          <p class="wr-p">en metros entre <b>${d.enTabla} remeros</b> de ${esc(d.club || 'tu club')}.</p>
          ${d.puesto <= 3 ? '<p class="wr-p">¡Estás en el podio! 🥇🥈🥉</p>' : top <= 25 ? `<p class="wr-p">Estás en el <b>${top}%</b> que más remó.</p>` : '<p class="wr-p">Cada metro cuenta. ¡A por más el año que viene!</p>'}</div>`,
      });
    }
    S.push({ final: true, bg: 'linear-gradient(160deg,#0f3d2a 0%,#080b10 50%,#2a1d3f 100%)', html: resumenHTML(d) });
    return S;
  }

  function resumenHTML(d) {
    const pf = perfil(d);
    const fila = (k, v) => `<div><span>${k}</span><b>${v}</b></div>`;
    return `<div class="wr-mid"><div class="wr-card">
        <div class="eyebrow">${esc(d.club)} · Temporada ${d.anio}</div>
        <div class="wr-name" style="margin:6px 0 14px">${esc(d.nombre)}</div>
        <div class="wr-grid">
          ${fila('Kilómetros', km(d.metros))}
          ${fila('Sesiones', nf(d.sesiones))}
          ${fila('Horas', nf(Math.round(d.seg / 3600)))}
          ${fila('Racha', `${d.rachaMax} d`)}
          ${d.mejor2000 ? fila('Mejor 2000', U.fmtTiempo(d.mejor2000.t)) : ''}
          ${d.puesto && d.enTabla >= 3 ? fila('Puesto', `#${d.puesto}`) : ''}
        </div>
        ${pf ? `<div class="wr-perfil" style="--c:${pf.c}">${pf.nombre}</div>` : ''}
      </div>
      <div class="wr-acc"><button class="btn primary" data-wr-compartir>${ICON.sparkle} Compartir</button><button class="btn" data-wr-otra>Ver de nuevo</button><button class="btn ghost" data-wr-cerrar>Cerrar</button></div></div>`;
  }

  /* ---------- Imagen para compartir (1080 × 1920) ---------- */
  async function imagen(d) {
    try { await document.fonts.ready; } catch (e) { /* sin fuentes web */ }
    const W = 1080, H = 1920, c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    const fondo = g.createLinearGradient(0, 0, W, H);
    fondo.addColorStop(0, '#0f3d2a'); fondo.addColorStop(0.5, '#080b10'); fondo.addColorStop(1, '#2a1d3f');
    g.fillStyle = fondo; g.fillRect(0, 0, W, H);
    const F = "'Space Grotesk', system-ui, sans-serif", M = "'JetBrains Mono', ui-monospace, monospace";
    const txt = (t, x, y, font, color, align = 'left') => { g.font = font; g.fillStyle = color; g.textAlign = align; g.fillText(t, x, y); };
    txt('REMO', 90, 150, `700 44px ${M}`, '#6af28f');
    txt(`${(d.club || '').toUpperCase()}`, W - 90, 150, `500 30px ${M}`, '#8d98a6', 'right');
    txt('Tu temporada', 90, 330, `500 64px ${F}`, '#e9eef4');
    txt(d.anio, 90, 560, `700 250px ${F}`, '#6af28f');
    let nombre = d.nombre; g.font = `600 72px ${F}`;
    while (g.measureText(nombre).width > W - 180 && nombre.length > 3) nombre = nombre.slice(0, -2);
    txt(nombre === d.nombre ? nombre : nombre + '…', 90, 680, `600 72px ${F}`, '#e9eef4');
    const stats = [['Kilómetros', km(d.metros)], ['Sesiones', nf(d.sesiones)], ['Horas', nf(Math.round(d.seg / 3600))], ['Racha', `${d.rachaMax} días`]];
    if (d.mejor2000) stats.push(['Mejor 2000 m', U.fmtTiempo(d.mejor2000.t)]);
    if (d.puesto && d.enTabla >= 3) stats.push(['Puesto en el club', `#${d.puesto} de ${d.enTabla}`]);
    stats.forEach(([k, v], i) => {
      const col = i % 2, fil = Math.floor(i / 2), x = 90 + col * 470, y = 860 + fil * 250;
      g.fillStyle = 'rgba(255,255,255,0.05)'; g.strokeStyle = 'rgba(255,255,255,0.10)'; g.lineWidth = 2;
      g.beginPath(); (g.roundRect ? g.roundRect(x, y, 430, 210, 28) : g.rect(x, y, 430, 210)); g.fill(); g.stroke();
      txt(k.toUpperCase(), x + 36, y + 66, `500 28px ${M}`, '#8d98a6');
      g.font = `700 76px ${M}`; let s = 76; while (g.measureText(v).width > 360 && s > 40) { s -= 4; g.font = `700 ${s}px ${M}`; }
      txt(v, x + 36, y + 160, `700 ${s}px ${M}`, '#e9eef4');
    });
    const pf = perfil(d);
    if (pf) {
      const y = 860 + Math.ceil(stats.length / 2) * 250 + 40;
      txt('TU PERFIL', 90, y, `500 28px ${M}`, '#8d98a6');
      txt(pf.nombre, 90, y + 90, `700 80px ${F}`, pf.c.startsWith('var') ? '#6af28f' : pf.c);
    }
    // Barra de zonas al pie
    const orden = ['z1', 'z2', 'sprint', 'prueba'].filter((k) => d.zonas[k]);
    let x = 90;
    orden.forEach((k) => { const w = ((W - 180) * d.zonas[k]) / (d.totZ || 1); g.fillStyle = Logic.CATEGORIAS[k].color; g.fillRect(x, H - 96, w, 18); x += w; });
    return new Promise((res) => c.toBlob(res, 'image/png'));
  }

  async function compartir(d, boton) {
    if (boton) boton.disabled = true;
    try {
      const blob = await imagen(d);
      const nombreArch = `temporada-${d.anio}-${(d.nombre || 'remo').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-')}.png`;
      const file = new File([blob], nombreArch, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: `Mi temporada ${d.anio}` });
      } else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = nombreArch;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        U.toast('Imagen descargada', 'ok');
      }
    } catch (err) { if (err && err.name !== 'AbortError') U.toast('No se pudo compartir: ' + err.message, 'error'); }
    if (boton) boton.disabled = false;
  }

  /* ---------- Reproductor ---------- */
  function abrir(depId, anio) {
    anio = anio || anioPorDefecto(depId);
    const d = anio && datos(depId, anio);
    if (!d) { U.toast('Todavía no hay entrenamientos para armar la temporada.', 'error'); return; }
    d.dep.id = d.dep.id || depId;
    const S = slides(d);
    let i = 0, timer = null, t0 = 0, restante = MS_SLIDE, pausado = false;
    const el = document.createElement('div');
    el.className = 'wr';
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', `Temporada ${anio}`);
    el.innerHTML = `<div class="wr-box"><div class="wr-prog">${S.map(() => '<i><b></b></i>').join('')}</div>
      <button class="wr-x" data-wr-cerrar aria-label="Cerrar">${ICON.x}</button><div class="wr-stage"></div></div>`;
    document.body.appendChild(el);
    document.body.classList.add('no-scroll');
    const box = el.querySelector('.wr-box'), stage = el.querySelector('.wr-stage'), barras = [...el.querySelectorAll('.wr-prog b')];

    const contar = () => {
      stage.querySelectorAll('[data-n]').forEach((n) => {
        const fin = Number(n.dataset.n), dec = Number(n.dataset.dec || 0), ini = performance.now(), dur = 1100;
        const paso = (t) => { const k = Math.min(1, (t - ini) / dur), v = fin * (1 - Math.pow(1 - k, 3)); n.textContent = nf(v, dec); if (k < 1 && n.isConnected) requestAnimationFrame(paso); };
        requestAnimationFrame(paso);
      });
    };
    const programar = () => {
      clearTimeout(timer);
      if (S[i].final || pausado) return;
      t0 = Date.now();
      timer = setTimeout(() => ir(i + 1), restante);
    };
    const pintarBarras = () => barras.forEach((b, k) => {
      b.style.transition = 'none';
      b.style.width = k < i ? '100%' : '0%';
      if (k === i && !S[i].final) { void b.offsetWidth; b.style.transition = `width ${restante}ms linear`; b.style.width = '100%'; }
      if (k === i && S[i].final) b.style.width = '100%';
    });
    function ir(n) {
      if (n < 0) n = 0;
      if (n >= S.length) n = S.length - 1;
      i = n; restante = MS_SLIDE; pausado = false;
      box.style.background = S[i].bg;
      stage.innerHTML = `<div class="wr-slide">${S[i].html}</div>`;
      pintarBarras(); contar(); programar();
    }
    const pausar = () => {
      if (pausado || S[i].final) return;
      pausado = true; clearTimeout(timer);
      restante = Math.max(300, restante - (Date.now() - t0));
      const b = barras[i]; const w = getComputedStyle(b).width; b.style.transition = 'none'; b.style.width = w;
    };
    const seguir = () => {
      if (!pausado) return;
      pausado = false;
      const b = barras[i]; void b.offsetWidth; b.style.transition = `width ${restante}ms linear`; b.style.width = '100%';
      programar();
    };
    const cerrar = () => {
      clearTimeout(timer); el.remove(); document.removeEventListener('keydown', teclas);
      if (!document.querySelector('.modal-bg, .wr')) document.body.classList.remove('no-scroll');
    };
    const teclas = (e) => {
      if (e.key === 'Escape') cerrar();
      else if (e.key === 'ArrowRight') ir(i + 1);
      else if (e.key === 'ArrowLeft') ir(i - 1);
    };
    document.addEventListener('keydown', teclas);

    // Tocar: izquierda vuelve, derecha avanza; mantener apretado pausa
    let abajo = 0, mantener = null;
    box.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      abajo = Date.now(); mantener = setTimeout(pausar, 220);
    });
    box.addEventListener('pointerup', (e) => {
      clearTimeout(mantener);
      if (e.target.closest('button') || !abajo) return;
      const corto = Date.now() - abajo < 220; abajo = 0;
      if (!corto) { seguir(); return; }
      const r = box.getBoundingClientRect();
      ir(e.clientX - r.left < r.width * 0.3 ? i - 1 : i + 1);
    });
    box.addEventListener('pointercancel', () => { clearTimeout(mantener); abajo = 0; seguir(); });
    el.addEventListener('click', (e) => {
      if (e.target === el) { cerrar(); return; }
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.wrCerrar !== undefined) cerrar();
      else if (b.dataset.wrOtra !== undefined) ir(0);
      else if (b.dataset.wrCompartir !== undefined) compartir(d, b);
      else if (b.dataset.anio) { cerrar(); abrir(depId, b.dataset.anio); }
    });
    ir(0);
    return { cerrar, ir: (n) => ir(n), total: S.length };
  }

  // Tarjeta para entrar (deportista)
  function bannerHTML(depId) {
    const anio = anioPorDefecto(depId);
    if (!anio) return '';
    return `<button class="wr-banner" data-wrapped="${anio}" data-dep="${depId}"><span class="wr-banner-i">${ICON.sparkle}</span><span class="grow"><b>Tu temporada ${anio}</b><span class="xs muted">Tu año de remo en números: metros, rachas, tu mejor 2000 y más.</span></span><span class="dim">${ICON.right}</span></button>`;
  }

  // Cualquier botón con data-wrapped (y data-dep) abre la temporada
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-wrapped]');
    if (b && b.dataset.dep) abrir(b.dataset.dep, b.dataset.wrapped);
  });

  return { abrir, datos, aniosDe, anioPorDefecto, bannerHTML, imagen };
})();
