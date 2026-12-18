/* ============================================================
   REMO · Tu temporada como entrenador
   El año del club en historias: entrenos programados, metros de
   los remeros, los más constantes, el mejor 2000 y el medallero
   del torneo del año. Usa el reproductor de wrapped.js.
   ============================================================ */
const WrappedCoach = (() => {
  const esc = U.esc;
  const { nf, plural, km, horasTxt, DIAS } = Wrapped;
  const sinAc = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  /* ---------- Medallero del torneo más importante del año ---------- */
  const TORNEO = {
    nombre: 'El torneo del año',
    anio: '2026',
    // [puesto, club, oros, platas, bronces] tal como salió la tabla oficial
    tabla: [
      [1, 'Buenos Aires Rowing Club', 15, 5, 2],
      [2, 'Club Náutico Zárate', 5, 5, 4],
      [3, 'Tigre Boat Club', 5, 4, 3],
      [4, 'Club Canottieri Italiani', 5, 3, 2],
      [5, 'Club Náutico Mar del Plata', 4, 8, 3],
      [6, 'Club de Regatas Rosario', 4, 0, 0],
      [7, 'Rosario Rowing Club', 2, 2, 0],
      [8, 'Club Remeros Mercedes', 1, 3, 4],
      [9, 'Club de Regatas La Plata', 1, 3, 1],
      [10, 'Campana Boat Club', 1, 2, 1],
      [11, 'Club Mendoza de Regatas', 1, 1, 3],
      [12, 'Club Nacional de Regatas El Mbiguá', 1, 1, 0],
      [13, 'Club de Regatas San Nicolás', 1, 1, 0],
      [14, 'Club Náutico Hacoaj', 1, 0, 2],
      [15, 'Club Regatas La Marina', 1, 0, 1],
      [15, 'Peña Náutica Bajada España', 1, 0, 1],
      [17, 'Club de Regatas Hispano Argentino', 1, 0, 0],
      [18, 'Club de Regatas América', 0, 1, 1],
      [19, 'Club Remeros Escandinavos', 0, 1, 1],
      [20, 'Club Náutico El Timón', 0, 1, 0],
      [20, 'Club San Fernando', 0, 0, 2],
    ].map(([pos, nombre, o, p, b]) => ({ pos, nombre, o, p, b, total: o + p + b })),
  };

  // Palabras que no sirven para reconocer un club
  const VACIAS = new Set(['club', 'de', 'del', 'regatas', 'regata', 'nautico', 'rowing', 'boat', 'el', 'la', 'los', 'remeros', 'remo', 'y']);
  const claves = (t) => sinAc(t).replace(/[^a-z0-9ñ ]+/g, ' ').split(/\s+/).filter((w) => w && !VACIAS.has(w));

  // Nuestro club: se usa si el nombre del club en la app no coincide con ninguno de la tabla
  const CLUB_PROPIO = 'Club Náutico Mar del Plata';

  // Busca el club de la app en el medallero por nombre (si hay una sola coincidencia)
  function clubAuto() {
    const nom = (DB.club && DB.club.nombre) || '';
    if (!nom) return -1;
    const exacto = TORNEO.tabla.findIndex((c) => sinAc(c.nombre) === sinAc(nom));
    if (exacto >= 0) return exacto;
    const mias = new Set(claves(nom));
    const cand = TORNEO.tabla.map((c, i) => ({ i, k: claves(c.nombre) })).filter((x) => x.k.length && x.k.every((w) => mias.has(w)));
    return cand.length === 1 ? cand[0].i : -1;
  }
  const claveLS = () => `remo-torneo-club-${(DB.club && DB.club.id) || 'x'}`;
  function miClub() {
    const v = localStorage.getItem(claveLS());
    if (v === 'ninguno') return -1;
    if (v != null && TORNEO.tabla[Number(v)]) return Number(v);
    const a = clubAuto();
    return a >= 0 ? a : TORNEO.tabla.findIndex((c) => c.nombre === CLUB_PROPIO);
  }

  /* ---------- Los números del año ---------- */
  const anios = () => [...new Set([...DB.all('resultados'), ...DB.all('entrenos')].map((x) => String(x.fecha || '').slice(0, 4)))].filter((a) => /^\d{4}$/.test(a)).sort().reverse();
  const anioPorDefecto = () => { const as = anios(); const hoy = U.hoy().slice(0, 4); return as.includes(hoy) ? hoy : as[0] || null; };

  function datos(anio) {
    const hoy = U.hoy();
    const res = DB.where('resultados', (r) => String(r.fecha).startsWith(anio));
    const ents = DB.where('entrenos', (e) => String(e.fecha).startsWith(anio));
    if (!res.length && !ents.length) return null;
    const sum = (rs, f) => rs.reduce((a, r) => a + (Number(f(r)) || 0), 0);
    const metros = sum(res, (r) => r.metros);
    const metrosAgua = sum(res.filter((r) => r.tipo === 'agua'), (r) => r.metros);
    const metrosErgo = sum(res.filter((r) => r.tipo === 'ergo'), (r) => r.metros);
    const seg = sum(res, (r) => r.tiempo);

    // Entrenos programados
    const tipos = {};
    ents.forEach((e) => { tipos[e.tipo || 'otro'] = (tipos[e.tipo || 'otro'] || 0) + 1; });
    const diasEnt = new Set(ents.map((e) => e.fecha)).size;
    const porDia = [0, 0, 0, 0, 0, 0, 0];
    ents.forEach((e) => { porDia[U.parse(e.fecha).getDay()]++; });
    const diaFav = ents.length ? porDia.indexOf(Math.max(...porDia)) : null;
    const tit = {};
    ents.forEach((e) => { const k = String(e.titulo || '').trim(); if (k) tit[k] = (tit[k] || 0) + 1; });
    const favorito = Object.entries(tit).sort((a, b) => b[1] - a[1])[0];

    // Cuánto anotaron los deportistas lo que se programó
    let anot = 0, esperados = 0;
    ents.filter((e) => e.fecha <= hoy && e.anota && e.anota.length).forEach((e) => { const a = Logic.anotaronEntreno(e); anot += a.anot; esperados += a.total; });

    const meses = Array(12).fill(0);
    res.forEach((r) => { meses[Number(String(r.fecha).slice(5, 7)) - 1] += Number(r.metros) || 0; });
    const mesTop = meses.indexOf(Math.max(...meses));

    // Por deportista
    const porDep = {};
    res.forEach((r) => {
      const x = porDep[r.deportistaId] = porDep[r.deportistaId] || { id: r.deportistaId, n: 0, m: 0, dias: new Set(), t2: [] };
      x.n++; x.m += Number(r.metros) || 0; x.dias.add(r.fecha);
      const t = Logic.tiempo2000(r); if (t) x.t2.push({ t, r });
    });
    const deps = Object.values(porDep).filter((x) => DB.get('deportistas', x.id));
    const constantes = [...deps].sort((a, b) => b.dias.size - a.dias.size || b.n - a.n).slice(0, 3);
    const remadores = [...deps].sort((a, b) => b.m - a.m).slice(0, 3);
    let mejor2000 = null, mejora = null;
    deps.forEach((x) => {
      if (!x.t2.length) return;
      x.t2.sort((a, b) => String(a.r.fecha).localeCompare(String(b.r.fecha)));
      const best = x.t2.reduce((a, y) => (y.t < a.t ? y : a));
      if (!mejor2000 || best.t < mejor2000.t) mejor2000 = { id: x.id, ...best };
      const dif = x.t2[0].t - best.t;
      if (dif > 0.5 && (!mejora || dif > mejora.dif)) mejora = { id: x.id, dif, desde: x.t2[0].t, hasta: best.t };
    });

    // Por equipo
    const equipos = Logic.equipos().map((eq) => {
      const ids = new Set(Logic.deportistasDe(eq.id).map((d) => d.id));
      return { eq, m: sum(res.filter((r) => ids.has(r.deportistaId)), (r) => r.metros), n: ids.size };
    }).filter((x) => x.m > 0).sort((a, b) => b.m - a.m);

    const competencias = DB.where('eventos', (e) => String(e.fecha).startsWith(anio) && e.tipo === 'competicion').length;
    const ses = DB.session || {};
    return {
      anio, nombre: ses.nombre || '', club: (DB.club && DB.club.nombre) || '',
      entrenos: ents.length, diasEnt, tipos, diaFav, favorito: favorito && favorito[1] >= 2 ? { titulo: favorito[0], n: favorito[1] } : null,
      anot, esperados, trabajos: res.length, deportistas: deps.length, metros, metrosAgua, metrosErgo, seg,
      meses, mesTop, constantes, remadores, mejor2000, mejora, equipos, competencias,
    };
  }

  const nomDep = (id) => esc(Logic.nombreDep(id));
  const lista = (xs, val) => xs.map((x, k) => `<div class="wr-row"><span>${k + 1}.º</span><b class="mono" style="font-size:24px">${val(x)}</b><small style="font-size:16px;color:var(--text)">${nomDep(x.id)}</small></div>`).join('');

  // Lo que el club hizo mejor que el resto en la tabla
  function destacados(c) {
    const T = TORNEO.tabla, out = [];
    const porTotal = 1 + T.filter((x) => x.total > c.total).length;
    if (c.total && porTotal < c.pos) out.push(`Por cantidad de medallas sos <b>${porTotal}.º</b>: solo ${porTotal === 2 ? `${esc(T.find((x) => x.total > c.total).nombre)} ganó más` : `${porTotal - 1} clubes ganaron más`}.`);
    const maxP = Math.max(...T.map((x) => x.p));
    if (c.p && c.p === maxP) out.push(`<b>${c.p} platas</b>: más que ningún otro club del torneo.`);
    const maxB = Math.max(...T.map((x) => x.b));
    if (c.b && c.b === maxB) out.push(`<b>${c.b} bronces</b>: más que ningún otro club del torneo.`);
    return out;
  }

  function torneoHTML() {
    const yo = miClub();
    const T = TORNEO.tabla;
    const tot = T.reduce((a, c) => ({ o: a.o + c.o, p: a.p + c.p, b: a.b + c.b }), { o: 0, p: 0, b: 0 });
    const c = yo >= 0 ? T[yo] : null;
    const medalla = (n, cl) => `<span class="wr-med ${cl}">${n}</span>`;
    const podio = [1, 0, 2].map((k) => `<div class="wr-podio-c p${k + 1} ${k === yo ? 'yo' : ''}"><div class="wr-podio-n">${esc(T[k].nombre)}</div><div class="wr-podio-m">${medalla(T[k].o, 'o')}${medalla(T[k].p, 'p')}${medalla(T[k].b, 'b')}</div><div class="wr-podio-b">${T[k].pos}</div></div>`).join('');
    return `<div class="wr-mid"><div class="wr-k">${esc(TORNEO.nombre)} · Medallero</div>
      <div class="wr-podio">${podio}</div>
      <p class="wr-p xs muted">${T.length} clubes con medalla · ${tot.o + tot.p + tot.b} medallas en juego (${tot.o} de oro).</p>
      ${c ? `<div class="wr-sep"></div><div class="wr-k">Tu club</div>
        <div class="row gap" style="align-items:center"><div class="wr-big amber">${c.pos}.º</div><div class="wr-p" style="line-height:1.15"><b>${esc(c.nombre)}</b></div></div>
        <div class="wr-podio-m big">${medalla(c.o, 'o')}${medalla(c.p, 'p')}${medalla(c.b, 'b')}</div>
        <p class="wr-p">${c.total ? `<b>${plural(c.total, 'medalla')}</b>${c.o ? `, ${c.o === 1 ? 'un oro' : `${c.o} oros`}` : ''}. ${c.pos <= 3 ? '¡En el podio de clubes!' : c.pos <= 10 ? 'Entre los diez mejores clubes del país.' : 'Cada medalla cuenta.'}` : ''}</p>
        ${destacados(c).map((t) => `<p class="wr-p">${t}</p>`).join('')}`
        : '<div class="wr-sep"></div><p class="wr-p">¿Cuál es tu club en la tabla?</p>'}
      <select class="input" data-wr-club style="margin-top:6px"><option value="ninguno">${c ? 'Cambiar de club…' : 'Elegí tu club'}</option>${T.map((x, k) => `<option value="${k}" ${k === yo ? 'selected' : ''}>${x.pos}. ${esc(x.nombre)}</option>`).join('')}</select></div>`;
  }

  /* ---------- Las historias ---------- */
  function slides(d) {
    const S = [];
    S.push({
      bg: 'linear-gradient(160deg,#0f3d2a 0%,#080b10 55%,#3a2a0e 100%)',
      html: `<div class="wr-top eyebrow">${esc(d.club)}</div>
        <div class="wr-mid"><div class="wr-k">Tu temporada como entrenador</div><div class="wr-huge">${d.anio}</div>
        ${d.nombre ? `<div class="wr-name">${esc(d.nombre)}</div>` : ''}<p class="wr-p">Lo que armaste este año, y lo que tus remeros hicieron con eso.</p></div>
        <div class="wr-hint">Tocá a la derecha para seguir ›</div>`,
    });
    if (d.entrenos) {
      const orden = Object.keys(d.tipos).sort((a, b) => d.tipos[b] - d.tipos[a]);
      const col = (t) => (Logic.TIPOS[t] || Logic.TIPOS.otro).color;
      S.push({
        bg: 'linear-gradient(170deg,#101c33 0%,#080b10 60%)',
        html: `<div class="wr-mid"><div class="wr-k">Programaste</div>
          <div class="wr-huge green"><span data-n="${d.entrenos}">0</span><small> entrenos</small></div>
          <p class="wr-p">en <b>${plural(d.diasEnt, 'día')}</b> distintos${d.competencias ? `, y llevaste al club a <b>${plural(d.competencias, 'competencia')}</b>` : ''}.</p>
          <div class="wr-split">${orden.map((t) => `<div style="flex:${d.tipos[t]};background:${col(t)}"></div>`).join('')}</div>
          <div class="wr-zonas">${orden.map((t) => `<div><i style="background:${col(t)}"></i><span>${esc((Logic.TIPOS[t] || Logic.TIPOS.otro).nombre)}</span><b>${d.tipos[t]}</b></div>`).join('')}</div></div>`,
      });
    }
    if (d.trabajos) {
      S.push({
        bg: 'linear-gradient(170deg,#0b2730 0%,#080b10 60%)',
        html: `<div class="wr-mid"><div class="wr-k">Tus remeros remaron</div>
          <div class="wr-huge cyan"><span data-n="${d.metros / 1000}" data-dec="${d.metros >= 100000 ? 0 : 1}">0</span><small> km</small></div>
          <p class="wr-p"><b>${plural(d.deportistas, 'deportista')}</b> anotaron <b>${plural(d.trabajos, 'trabajo')}</b>${d.seg ? `: <b>${horasTxt(d.seg)}</b> remando` : ''}.</p>
          ${d.metros >= 40075000 / 100 ? `<p class="wr-p">Eso es el <b>${nf((d.metros / 40075000) * 100, 1)} %</b> de la vuelta al mundo.</p>` : `<p class="wr-p">Como <b>${plural(Math.floor(d.metros / 2000), 'regata')} de 2000 m</b>.</p>`}
          ${d.metrosAgua && d.metrosErgo ? `<div class="wr-split"><div style="flex:${d.metrosAgua}" class="a"></div><div style="flex:${d.metrosErgo}" class="e"></div></div>
          <div class="wr-leg"><span><i class="a"></i>Agua ${km(d.metrosAgua)} km</span><span><i class="e"></i>Ergo ${km(d.metrosErgo)} km</span></div>` : ''}</div>`,
      });
    }
    const maxMes = Math.max(...d.meses);
    if (maxMes > 0) {
      S.push({
        bg: 'linear-gradient(170deg,#3a2a0e 0%,#080b10 60%)',
        html: `<div class="wr-mid"><div class="wr-k">El mes más fuerte del club</div>
          <div class="wr-big amber">${U.MESES[d.mesTop][0].toUpperCase() + U.MESES[d.mesTop].slice(1)}</div>
          <p class="wr-p"><b>${km(d.meses[d.mesTop])} km</b> entre todos.</p>
          <div class="wr-bars12">${d.meses.map((m, i) => `<div><i style="height:${Math.max(2, (m / maxMes) * 100)}%" class="${i === d.mesTop ? 'on' : ''}"></i><span>${U.MESES_CORTO[i][0].toUpperCase()}</span></div>`).join('')}</div></div>`,
      });
    }
    if (d.esperados || d.diaFav != null) {
      const pct = d.esperados ? Math.round((d.anot / d.esperados) * 100) : null;
      S.push({
        bg: 'linear-gradient(170deg,#2a1d3f 0%,#080b10 60%)',
        html: `<div class="wr-mid">${pct != null ? `<div class="wr-k">Del plan a la planilla</div>
          <div class="wr-huge purple"><span data-n="${pct}">0</span><small> %</small></div>
          <p class="wr-p">de lo que programaste quedó anotado: <b>${nf(d.anot)}</b> de ${nf(d.esperados)} trabajos esperados.</p><div class="wr-sep"></div>` : ''}
          ${d.diaFav != null ? `<p class="wr-p">Tu día con más entrenos: <b>los ${DIAS[d.diaFav]}</b>.</p>` : ''}
          ${d.favorito ? `<div class="wr-k mt">Tu entreno de cabecera</div><div class="wr-mid2">${esc(d.favorito.titulo)}</div><p class="wr-p">Lo programaste <b>${d.favorito.n} veces</b>.</p>` : ''}</div>`,
      });
    }
    if (d.constantes.length) {
      S.push({
        bg: 'linear-gradient(170deg,#0f3d2a 0%,#080b10 60%)',
        html: `<div class="wr-mid"><div class="wr-k">Los que nunca faltaron</div>
          ${lista(d.constantes, (x) => `${x.dias.size} d`)}
          <div class="wr-k" style="margin-top:18px">Los que más remaron</div>
          ${lista(d.remadores, (x) => `${km(x.m)} km`)}</div>`,
      });
    }
    if (d.mejor2000) {
      S.push({
        bg: 'linear-gradient(170deg,#3d0f26 0%,#080b10 60%)',
        html: `<div class="wr-mid"><div class="wr-k">El mejor 2000 del club</div>
          <div class="wr-huge mono" style="color:${Logic.CATEGORIAS.prueba.color}">${U.fmtTiempo(d.mejor2000.t)}</div>
          <p class="wr-p"><b>${nomDep(d.mejor2000.id)}</b>, el ${U.fechaCorta(d.mejor2000.r.fecha)}.</p>
          ${d.mejora ? `<div class="wr-sep"></div><div class="wr-k">La mayor mejora</div>
          <div class="wr-big green">−${nf(d.mejora.dif, 1)} s</div>
          <p class="wr-p"><b>${nomDep(d.mejora.id)}</b> pasó de ${U.fmtTiempo(d.mejora.desde)} a <b>${U.fmtTiempo(d.mejora.hasta)}</b> en el año.</p>` : ''}</div>`,
      });
    }
    if (d.equipos.length > 1) {
      const max = d.equipos[0].m;
      S.push({
        bg: 'linear-gradient(170deg,#101c33 0%,#080b10 60%)',
        html: `<div class="wr-mid"><div class="wr-k">Equipo por equipo</div>
          ${d.equipos.map((x) => `<div class="wr-eq"><div class="row between"><b>${esc(x.eq.nombre)}</b><span class="mono">${km(x.m)} km</span></div><div class="wr-eq-b"><i style="width:${(x.m / max) * 100}%;background:${x.eq.color}"></i></div><small>${plural(x.n, 'deportista')}</small></div>`).join('')}</div>`,
      });
    }
    S.push({ torneo: true, quieto: true, bg: 'linear-gradient(170deg,#3a2a0e 0%,#080b10 55%,#0f3d2a 100%)', html: torneoHTML() });
    S.push({ final: true, bg: 'linear-gradient(160deg,#0f3d2a 0%,#080b10 50%,#3a2a0e 100%)', html: resumenHTML(d) });
    return S;
  }

  function resumenHTML(d) {
    const fila = (k, v) => `<div><span>${k}</span><b>${v}</b></div>`;
    const yo = miClub(), c = yo >= 0 ? TORNEO.tabla[yo] : null;
    return `<div class="wr-mid"><div class="wr-card">
        <div class="eyebrow">${esc(d.club)} · Temporada ${d.anio}</div>
        <div class="wr-name" style="margin:6px 0 14px">${esc(d.nombre || 'Entrenador')}</div>
        <div class="wr-grid">
          ${fila('Entrenos', nf(d.entrenos))}
          ${fila('Kilómetros', km(d.metros))}
          ${fila('Deportistas', nf(d.deportistas))}
          ${fila('Trabajos', nf(d.trabajos))}
          ${d.mejor2000 ? fila('Mejor 2000', U.fmtTiempo(d.mejor2000.t)) : ''}
          ${c ? fila('Torneo', `${c.pos}.º · ${c.total} med.`) : ''}
        </div>
      </div>
      <div class="wr-acc"><button class="btn primary" data-wr-compartir>${ICON.sparkle} Compartir</button><button class="btn" data-wr-otra>Ver de nuevo</button><button class="btn ghost" data-wr-cerrar>Cerrar</button></div></div>`;
  }

  /* ---------- Imagen para compartir (1080 × 1920) ---------- */
  async function imagen(d) {
    try { await document.fonts.ready; } catch (e) { /* sin fuentes web */ }
    const W = 1080, H = 1920, cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    const fondo = g.createLinearGradient(0, 0, W, H);
    fondo.addColorStop(0, '#0f3d2a'); fondo.addColorStop(0.5, '#080b10'); fondo.addColorStop(1, '#3a2a0e');
    g.fillStyle = fondo; g.fillRect(0, 0, W, H);
    const F = "'Space Grotesk', system-ui, sans-serif", M = "'JetBrains Mono', ui-monospace, monospace";
    const txt = (t, x, y, font, color, align = 'left') => { g.font = font; g.fillStyle = color; g.textAlign = align; g.fillText(t, x, y); };
    const ajustar = (t, max, font) => { g.font = font; let s = t; while (g.measureText(s).width > max && s.length > 3) s = s.slice(0, -2); return s === t ? s : s + '…'; };
    txt('REMO', 90, 150, `700 44px ${M}`, '#6af28f');
    txt(ajustar((d.club || '').toUpperCase(), 600, `500 30px ${M}`), W - 90, 150, `500 30px ${M}`, '#8d98a6', 'right');
    txt('Mi temporada como entrenador', 90, 330, `500 56px ${F}`, '#e9eef4');
    txt(d.anio, 90, 560, `700 250px ${F}`, '#ffb547');
    if (d.nombre) txt(ajustar(d.nombre, W - 180, `600 72px ${F}`), 90, 680, `600 72px ${F}`, '#e9eef4');
    const yo = miClub(), c = yo >= 0 ? TORNEO.tabla[yo] : null;
    const stats = [['Entrenos', nf(d.entrenos)], ['Kilómetros', km(d.metros)], ['Deportistas', nf(d.deportistas)], ['Trabajos', nf(d.trabajos)]];
    if (d.mejor2000) stats.push(['Mejor 2000 m', U.fmtTiempo(d.mejor2000.t)]);
    if (c) stats.push(['Torneo del año', `${c.pos}.º puesto`]);
    stats.forEach(([k, v], i) => {
      const col = i % 2, fil = Math.floor(i / 2), x = 90 + col * 470, y = 860 + fil * 250;
      g.fillStyle = 'rgba(255,255,255,0.05)'; g.strokeStyle = 'rgba(255,255,255,0.10)'; g.lineWidth = 2;
      g.beginPath(); (g.roundRect ? g.roundRect(x, y, 430, 210, 28) : g.rect(x, y, 430, 210)); g.fill(); g.stroke();
      txt(k.toUpperCase(), x + 36, y + 66, `500 28px ${M}`, '#8d98a6');
      g.font = `700 76px ${M}`; let s = 76; while (g.measureText(v).width > 360 && s > 40) { s -= 4; g.font = `700 ${s}px ${M}`; }
      txt(v, x + 36, y + 160, `700 ${s}px ${M}`, '#e9eef4');
    });
    if (c && c.total) {
      const y = 860 + Math.ceil(stats.length / 2) * 250 + 60;
      txt('MEDALLAS EN EL TORNEO', 90, y, `500 28px ${M}`, '#8d98a6');
      [['#f5c542', c.o], ['#c9d1da', c.p], ['#d08a45', c.b]].forEach(([color, n], k) => {
        const x = 150 + k * 200;
        g.fillStyle = color; g.beginPath(); g.arc(x, y + 100, 56, 0, Math.PI * 2); g.fill();
        txt(String(n), x, y + 124, `700 64px ${M}`, '#080b10', 'center');
      });
    }
    return new Promise((res) => cv.toBlob(res, 'image/png'));
  }

  /* ---------- Abrir ---------- */
  function abrir(anio) {
    anio = anio || anioPorDefecto();
    const d = anio && datos(anio);
    if (!d) { U.toast('Todavía no hay entrenos para armar la temporada.', 'error'); return; }
    const S = slides(d);
    const rep = Wrapped.reproducir(S, `Temporada ${anio} del entrenador`, (b) => Wrapped.compartirImagen(imagen(d), `temporada-entrenador-${d.anio}-${Wrapped.slug(d.club)}.png`, `Mi temporada ${d.anio}`, b));
    // Elegir el club en el medallero: se guarda y se vuelve a pintar la historia y el resumen
    const alCambiar = (e) => {
      const sel = e.target.closest('[data-wr-club]'); if (!sel) return;
      localStorage.setItem(claveLS(), sel.value);
      S.forEach((s) => { if (s.torneo) s.html = torneoHTML(); if (s.final) s.html = resumenHTML(d); });
      rep.repintar();
    };
    const wr = document.querySelector('.wr');
    if (wr) wr.addEventListener('change', alCambiar);
    return rep;
  }

  function bannerHTML() {
    const anio = anioPorDefecto();
    if (!anio) return '';
    return `<button class="wr-banner" data-wrapped-coach="${anio}"><span class="wr-banner-i">${ICON.sparkle}</span><span class="grow"><b>Tu temporada ${anio}</b><span class="xs muted">El año del club en números y el medallero del torneo.</span></span><span class="dim">${ICON.right}</span></button>`;
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-wrapped-coach]');
    if (b) abrir(b.dataset.wrappedCoach);
  });

  return { abrir, datos, bannerHTML, imagen, TORNEO, miClub };
})();
