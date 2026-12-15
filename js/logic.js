/* ============================================================
   REMO · Lógica de dominio (cálculos compartidos)
   ============================================================ */
const Logic = (() => {
  const TIPOS = {
    ergo: { nombre: 'Ergómetro', corto: 'ERGO', color: '#6af28f' },
    agua: { nombre: 'Agua', corto: 'AGUA', color: '#3dd6d0' },
    gimnasio: { nombre: 'Gimnasio', corto: 'GYM', color: '#b48cff' },
    carrera: { nombre: 'Carrera', corto: 'CARRERA', color: '#ffb547' },
    otro: { nombre: 'Otro', corto: 'OTRO', color: '#9aa4b2' },
  };
  const ANOTA = { m: 'metros', t: 'tiempo', '/500': 'parcial', spm: 'paladas', ppm: 'pulso' };
  // El club solo usa botes shell (banco móvil)
  const MODALIDADES = { movil: 'Shell' };
  const CLASES = ['1x', '2x', '2-', '4x', '4-', '4+', '8+'];
  const esShell = (b) => CLASES.includes(b.clase);
  const PLAZAS = { '1x': 1, '2x': 2, '2-': 2, '4x': 4, '4-': 4, '4+': 5, '8+': 9 };

  // Completa un resultado a partir de sus series: totales, parcial medio, vatios, etc.
  function armarResultado(r) {
    const series = (r.series || []).map((s) => {
      const metros = s.metros != null && s.metros !== '' ? Number(s.metros) : null;
      const tiempo = s.tiempo != null && s.tiempo !== '' ? Number(s.tiempo) : null;
      const parcial = metros && tiempo ? U.parcialDe(metros, tiempo) : (s.parcial ? Number(s.parcial) : null);
      return {
        metros, tiempo, parcial: parcial ? +parcial.toFixed(1) : null,
        spm: s.spm ? Number(s.spm) : null, ppm: s.ppm ? Number(s.ppm) : null,
        vatios: parcial ? U.vatiosDeParcial(parcial) : (s.vatios ? Number(s.vatios) : null),
      };
    });
    const conMT = series.filter((s) => s.metros && s.tiempo);
    const metros = r.metros != null && r.metros !== '' && !series.length ? Number(r.metros) : series.reduce((a, s) => a + (s.metros || 0), 0) || (r.metros ? Number(r.metros) : null);
    const tiempo = series.length ? series.reduce((a, s) => a + (s.tiempo || 0), 0) || null : (r.tiempo ? Number(r.tiempo) : null);
    let parcial = null;
    if (conMT.length) parcial = U.parcialDe(conMT.reduce((a, s) => a + s.metros, 0), conMT.reduce((a, s) => a + s.tiempo, 0));
    else if (metros && tiempo) parcial = U.parcialDe(metros, tiempo);
    else if (r.parcial) parcial = Number(r.parcial);
    const spm = U.promedio(series.map((s) => s.spm)) ?? (r.spm ? Number(r.spm) : null);
    const ppm = U.promedio(series.map((s) => s.ppm)) ?? (r.ppm ? Number(r.ppm) : null);
    return {
      ...r,
      series,
      metros: metros || null,
      tiempo: tiempo || null,
      parcial: parcial ? +parcial.toFixed(1) : null,
      vatios: parcial ? U.vatiosDeParcial(parcial) : null,
      spm: spm ? Math.round(spm) : null,
      ppm: ppm ? Math.round(ppm) : null,
    };
  }

  /* ---------- Consultas frecuentes ---------- */
  const equipo = (id) => DB.get('equipos', id);
  const equipos = () => DB.all('equipos').sort((a, b) => (a.orden || 0) - (b.orden || 0) || a.nombre.localeCompare(b.nombre));
  // Un deportista puede estar en varios equipos: d.equipos = [ids]; d.equipoId queda como el primero (compatibilidad)
  const equiposDe = (d) => (!d ? [] : Array.isArray(d.equipos) && d.equipos.length ? d.equipos.filter(Boolean) : d.equipoId ? [d.equipoId] : []);
  const enEquipo = (d, equipoId) => equiposDe(d).includes(equipoId);
  const nombresEquipos = (d) => equiposDe(d).map((id) => equipo(id)?.nombre).filter(Boolean).join(', ');
  const conEquipos = (d, ids) => { const l = [...new Set((ids || []).filter(Boolean))]; return { ...d, equipos: l, equipoId: l[0] || null }; };
  // equipoId puede ser un id o una lista de ids (los equipos de un deportista)
  const eqOk = (id, q) => !q || (Array.isArray(q) ? q.includes(id) : id === q);
  /* El equipo es solo una categoría: los entrenos son de todo el club y cualquiera puede ir.
     e.equipos = categorías del entreno (vacío = todo el club); e.equipoId = la primera o '' */
  const equiposEntreno = (e) => (!e ? [] : Array.isArray(e.equipos) && e.equipos.length ? e.equipos.filter(Boolean) : e.equipoId ? [e.equipoId] : []);
  // Para filtrar por equipo: entra si es de ese equipo o de todo el club
  const entrenoDeEquipo = (e, q) => { const l = equiposEntreno(e); return !q || !l.length || (Array.isArray(q) ? q.some((x) => l.includes(x)) : l.includes(q)); };
  const eqDeEntreno = (e) => {
    const l = equiposEntreno(e);
    if (!l.length) return { id: '', nombre: 'Todo el club', color: '#9aa4b2' };
    if (l.length === 1) return equipo(l[0]) || { id: '', nombre: '', color: '#9aa4b2' };
    return { id: l[0], nombre: l.map((id) => equipo(id)?.nombre).filter(Boolean).join(', '), color: equipo(l[0])?.color || '#9aa4b2' };
  };
  const deportistasDe = (equipoId) => DB.where('deportistas', (d) => !equipoId || (Array.isArray(equipoId) ? equipoId.some((q) => enEquipo(d, q)) : enEquipo(d, equipoId))).sort((a, b) => a.nombre.localeCompare(b.nombre));
  const entrenosDia = (fecha, equipoId) => DB.where('entrenos', (e) => e.fecha === fecha && entrenoDeEquipo(e, equipoId)).sort((a, b) => (a.hora || '').localeCompare(b.hora || ''));
  const entrenosRango = (desde, hasta, equipoId) => DB.where('entrenos', (e) => e.fecha >= desde && e.fecha <= hasta && entrenoDeEquipo(e, equipoId));
  const asist = (entrenoId, depId) => DB.get('asistencia', `${entrenoId}__${depId}`);
  const resultadoDe = (entrenoId, depId) => DB.where('resultados', (r) => r.entrenoId === entrenoId && r.deportistaId === depId)[0] || null;
  const resultadosDep = (depId) => DB.where('resultados', (r) => r.deportistaId === depId).sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.creado || '').localeCompare(b.creado || ''));
  const eventosOrden = () => DB.all('eventos').sort((a, b) => a.fecha.localeCompare(b.fecha));
  const eventosDe = (equipoId) => eventosOrden().filter((e) => !e.equipos || !e.equipos.length || !equipoId || (Array.isArray(equipoId) ? equipoId.some((q) => e.equipos.includes(q)) : e.equipos.includes(equipoId)));

  function setAsist(entrenoId, depId, patch) {
    const id = `${entrenoId}__${depId}`;
    const prev = DB.get('asistencia', id) || { id, entrenoId, deportistaId: depId, respuesta: null, presente: null, porEntrenador: false };
    return DB.put('asistencia', { ...prev, ...patch });
  }

  /* ---------- Alerta de asistencia ----------
     El entrenador manda una alerta para un día (y equipo) o la deja
     automática: todos los días, desde la hora elegida, se pregunta por
     el entreno del día siguiente. Al deportista le aparece al abrir la app. */
  const alertaConfig = () => DB.get('alertas', 'config_asistencia') || { id: 'config_asistencia', auto: false, hora: '19:00' };
  const alertasActivas = () => DB.where('alertas', (a) => a.tipo === 'asistencia' && a.fecha >= U.hoy()).sort((a, b) => a.fecha.localeCompare(b.fecha));
  function fechasAlerta(equipoId) {
    const hoy = U.hoy();
    const out = new Set(alertasActivas().filter((a) => !a.equipoId || eqOk(a.equipoId, equipoId)).map((a) => a.fecha));
    const c = alertaConfig();
    if (c.auto) {
      const ahora = new Date();
      const [h, m] = (c.hora || '19:00').split(':').map(Number);
      out.add(hoy); // si ayer no contestó, se le vuelve a preguntar hasta que empiece
      if (ahora.getHours() * 60 + ahora.getMinutes() >= h * 60 + m) out.add(U.addDias(hoy, 1));
    }
    return [...out].sort();
  }
  // Entrenos por los que se le está preguntando a este deportista y que todavía no contestó
  function pendientesAlerta(dep) {
    if (!dep) return [];
    return fechasAlerta().flatMap((f) => entrenosDia(f))
      .filter((e) => puedeContestar(e) && !((asist(e.id, dep.id) || {}).respuesta));
  }

  /* Asistencia = mandó el trabajo. Si anotó resultados del entreno, vino.
     Si el entreno pide anotar, ya pasó, dijo que iba y no mandó nada: faltó.
     Lo que marque el entrenador a mano se respeta (salvo que haya resultado). */
  function vino(e, depId) {
    if (resultadoDe(e.id, depId)) return true;
    const a = asist(e.id, depId);
    if (a && a.presente !== null && a.presente !== undefined) return a.presente;
    if (e.anota && e.anota.length && e.fecha < U.hoy() && a && a.respuesta === 'voy') return false;
    return null;
  }
  // % de entrenos en los que mandó el trabajo, entre los que cuentan
  function pctAsistencia(depId, desde, hasta = U.hoy()) {
    const vs = entrenosRango(desde, hasta).map((e) => vino(e, depId)).filter((v) => v !== null);
    return vs.length ? Math.round((vs.filter(Boolean).length / vs.length) * 100) : null;
  }
  // Mejores del entreno: por parcial /500 si hay, si no por metros
  function topEntreno(e, n = 3) {
    const rs = DB.where('resultados', (r) => r.entrenoId === e.id);
    const porParcial = rs.some((r) => r.parcial);
    const lista = rs.filter((r) => (porParcial ? r.parcial : r.metros))
      .sort((a, b) => (porParcial ? a.parcial - b.parcial : b.metros - a.metros))
      .slice(0, n)
      .map((r) => ({ d: DB.get('deportistas', r.deportistaId) || { id: r.deportistaId, nombre: '—' }, r, v: porParcial ? `${U.fmtTiempo(r.parcial)} /500` : `${U.fmtMetros(r.metros)} m` }));
    return { lista, porParcial, total: rs.length };
  }
  function resumenAsistencia(entreno) {
    const deps = deportistasDe(); // todo el club puede ir a cualquier entreno
    let van = 0, noVan = 0, sin = 0, vinieron = 0, faltaron = 0, pasada = false, anot = 0;
    const faltan = [];
    deps.forEach((d) => {
      const a = asist(entreno.id, d.id);
      if (a && a.respuesta === 'voy') van++; else if (a && a.respuesta === 'no') noVan++; else sin++;
      const v = vino(entreno, d.id);
      if (v === true) vinieron++;
      if (v === false) { faltaron++; faltan.push(d.nombre.split(' ')[0]); }
      if (v !== null) pasada = true;
      if (resultadoDe(entreno.id, d.id)) anot++;
    });
    return { total: deps.length, van, noVan, sin, vinieron, faltaron, pasada, anot, faltan };
  }

  // Si la hora de inicio ya pasó, el deportista ya no puede contestar
  function puedeContestar(entreno) {
    const ahora = new Date();
    const hoy = U.hoy();
    if (entreno.fecha > hoy) return true;
    if (entreno.fecha < hoy) return false;
    const [h, m] = (entreno.hora || '23:59').split(':').map(Number);
    return ahora.getHours() * 60 + ahora.getMinutes() < h * 60 + m;
  }

  function mejores(depId) {
    const rs = resultadosDep(depId).filter((r) => r.tipo === 'ergo');
    let mejorParcial = null, mejor2000 = null, mejorParcialRes = null, mejor2000Res = null;
    rs.forEach((r) => {
      r.series.forEach((s) => {
        if (s.parcial && (!mejorParcial || s.parcial < mejorParcial)) { mejorParcial = s.parcial; mejorParcialRes = r; }
      });
      if (r.series.length === 1 && r.series[0].metros === 2000 && r.series[0].tiempo && (!mejor2000 || r.series[0].tiempo < mejor2000)) { mejor2000 = r.series[0].tiempo; mejor2000Res = r; }
    });
    return { mejorParcial, mejorParcialRes, mejor2000, mejor2000Res };
  }

  function metrosMes(depId, ym = U.hoy().slice(0, 7)) {
    return resultadosDep(depId).filter((r) => r.fecha.startsWith(ym)).reduce((a, r) => a + (r.metros || 0), 0);
  }

  const METRICAS = {
    parcial: { nombre: 'Parcial /500m', corto: 'Parcial', fmt: (v) => U.fmtTiempo(v), menorEsMejor: true, de: (r) => r.parcial },
    vatios: { nombre: 'Vatios', corto: 'Vatios', fmt: (v) => `${Math.round(v)} W`, de: (r) => r.vatios },
    vatiosKg: { nombre: 'Vatios / kg', corto: 'Vatios/kg', fmt: (v) => v.toFixed(2), de: (r) => { const d = DB.get('deportistas', r.deportistaId); return r.vatios && d && d.peso ? r.vatios / d.peso : null; } },
    metros: { nombre: 'Metros', corto: 'Metros', fmt: (v) => U.fmtMetros(v), de: (r) => r.metros },
    spm: { nombre: 'Paladas por minuto', corto: 'Paladas', fmt: (v) => `${Math.round(v)} spm`, de: (r) => r.spm },
    ppm: { nombre: 'Pulso medio', corto: 'Pulso', fmt: (v) => `${Math.round(v)} ppm`, de: (r) => r.ppm },
  };

  /* ---------- Rankings (los arma y publica el entrenador) ---------- */
  const RANK_METRICAS = {
    metros: { t: 'Metros', menor: false, fmt: (v) => (v >= 1000 ? `${(v / 1000).toFixed(1).replace('.', ',')} km` : `${v} m`) },
    sesiones: { t: 'Sesiones', menor: false, fmt: (v) => `${v}` },
    parcial: { t: 'Mejor /500', menor: true, fmt: (v) => U.fmtTiempo(v) },
    t2000: { t: '2000 m', menor: true, fmt: (v) => U.fmtTiempo(v) },
    asistencia: { t: 'Asistencia', menor: false, fmt: (v) => `${v}%` },
  };
  const RANK_PERIODOS = { semana: 'Esta semana', mes: 'Este mes', temp: 'Temporada' };
  function desdePeriodo(p) {
    const hoy = U.hoy();
    return p === 'semana' ? U.lunes(hoy) : p === 'mes' ? hoy.slice(0, 7) + '-01' : '0000';
  }
  function valorRanking(depId, met, desde) {
    const hoy = U.hoy();
    const rs = resultadosDep(depId).filter((r) => r.fecha >= desde && r.fecha <= hoy);
    if (met === 'metros') { const m = rs.reduce((a, r) => a + (r.metros || 0), 0); return m || null; }
    if (met === 'sesiones') return rs.length || null;
    if (met === 'parcial') { const ps = rs.filter((r) => r.tipo === 'ergo').flatMap((r) => (r.series || []).map((x) => x.parcial)).filter(Boolean); return ps.length ? Math.min(...ps) : null; }
    if (met === 't2000') { const ts = rs.filter((r) => r.tipo === 'ergo' && r.series && r.series.length === 1 && r.series[0].metros === 2000 && r.series[0].tiempo).map((r) => r.series[0].tiempo); return ts.length ? Math.min(...ts) : null; }
    if (met === 'asistencia') {
      return pctAsistencia(depId, desde, hoy);
    }
    return null;
  }
  // Filas ordenadas de un ranking: [{ d, v }]
  function tablaRanking(rk) {
    const met = RANK_METRICAS[rk.metrica] || RANK_METRICAS.metros;
    const desde = desdePeriodo(rk.periodo);
    const deps = rk.equipoId ? deportistasDe(rk.equipoId) : DB.all('deportistas').filter((d) => equiposDe(d).length);
    return deps.map((d) => ({ d, v: valorRanking(d.id, rk.metrica, desde) })).filter((x) => x.v !== null)
      .sort((a, b) => (met.menor ? a.v - b.v : b.v - a.v));
  }
  const rankingsConfig = () => DB.get('rankings', 'config') || { id: 'config', compararEntrenos: true };
  const rankingsLista = () => DB.where('rankings', (r) => r.id !== 'config').sort((a, b) => (a.orden || 0) - (b.orden || 0) || (a.nombre || '').localeCompare(b.nombre || ''));
  const descRanking = (rk) => `${(RANK_METRICAS[rk.metrica] || {}).t || ''} · ${(RANK_PERIODOS[rk.periodo] || '').toLowerCase()} · ${rk.equipoId ? (equipo(rk.equipoId)?.nombre || '') : 'todo el club'}`;

  /* ---------- Botes de un entreno de agua ---------- */
  const botesDe = (e) => (e && e.barcos ? e.barcos.map((id) => DB.get('barcos', id)).filter(Boolean) : []);
  const botesTxt = (e) => botesDe(e).map((b) => `${b.nombre} (${b.clase})`).join(', ');
  const conTimonel = (clase) => ['4+', '8+'].includes(clase);
  // Nombre del asiento i (0 = proa) en un bote de esa clase
  function nombreAsiento(clase, i) {
    const n = PLAZAS[clase] || 1;
    if (conTimonel(clase) && i === n - 1) return 'Timonel';
    const remeros = conTimonel(clase) ? n - 1 : n;
    if (remeros === 1) return 'Single';
    if (i === 0) return 'Proa (1)';
    if (i === remeros - 1) return `Marca (${i + 1})`;
    return `Asiento ${i + 1}`;
  }
  // Tripulaciones del entreno (con o sin bote todavía):
  // [{ barco|null, clase, tripulacionId, nombre, asientos: [depId|null] }]
  function botesArmados(e) {
    const lista = e && e.botes && e.botes.length ? e.botes : ((e && e.barcos) || []).map((id) => ({ barcoId: id, asientos: [] }));
    return lista.map((b) => {
      const barco = b.barcoId ? DB.get('barcos', b.barcoId) : null;
      const trip = b.tripulacionId ? DB.get('tripulaciones', b.tripulacionId) : null;
      const clase = (barco && barco.clase) || b.clase || (trip && trip.clase) || '4x';
      const n = PLAZAS[clase] || 1;
      return { barco, clase, tripulacionId: b.tripulacionId || null, nombre: trip ? trip.nombre : 'Improvisada', asientos: Array.from({ length: n }, (_, i) => (b.asientos || [])[i] || null) };
    });
  }
  // Texto corto de una tripulación del entreno: "B · Tramuntana" o "Improvisada 4x (sin bote)"
  const nombreBote = (x) => (x.barco ? `${x.barco.nombre}` : `${x.nombre} ${x.clase} (sin bote)`);
  const dijoQueNo = (e, depId) => { const a = asist(e.id, depId); return !!(a && a.respuesta === 'no'); };
  // Dónde va un deportista en ese entreno
  function miBote(e, depId) {
    for (const x of botesArmados(e)) {
      const i = x.asientos.indexOf(depId);
      if (i >= 0) return { barco: { nombre: x.barco ? x.barco.nombre : x.nombre, clase: x.clase }, sinBote: !x.barco, asiento: nombreAsiento(x.clase, i), companeros: x.asientos.filter((y, j) => y && j !== i).map((y) => nombreDep(y)) };
    }
    return null;
  }

  function colorEquipo(id) { const e = equipo(id); return e ? e.color : '#9aa4b2'; }
  function nombreDep(id) { const d = DB.get('deportistas', id); return d ? d.nombre : '—'; }

  return {
    TIPOS, ANOTA, MODALIDADES, CLASES, PLAZAS, esShell, METRICAS,
    armarResultado, equipo, equipos, equiposDe, enEquipo, nombresEquipos, conEquipos, equiposEntreno, entrenoDeEquipo, eqDeEntreno, deportistasDe, entrenosDia, entrenosRango, asist, setAsist, resultadoDe, resultadosDep,
    eventosOrden, eventosDe, vino, pctAsistencia, topEntreno, resumenAsistencia, puedeContestar, alertaConfig, alertasActivas, pendientesAlerta, RANK_METRICAS, RANK_PERIODOS, tablaRanking, rankingsConfig, rankingsLista, descRanking, botesDe, botesTxt, nombreAsiento, botesArmados, miBote, nombreBote, dijoQueNo, mejores, metrosMes, colorEquipo, nombreDep,
  };
})();
