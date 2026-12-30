/* ============================================================
   REMO · Lógica de dominio (cálculos compartidos)
   ============================================================ */
const Logic = (() => {
  const TIPOS = {
    ergo: { nombre: 'Ergómetro', corto: 'ERGO', color: 'var(--z3)' },
    agua: { nombre: 'Agua', corto: 'AGUA', color: 'var(--z2)' },
    gimnasio: { nombre: 'Gimnasio', corto: 'GYM', color: 'var(--z5)' },
    carrera: { nombre: 'Trote', corto: 'TROTE', color: 'var(--z4)' }, // la clave sigue siendo 'carrera' para no tocar lo guardado
    otro: { nombre: 'Otro', corto: 'OTRO', color: 'var(--z0)' },
  };
  const ANOTA = { m: 'metros', t: 'tiempo', '/500': 'parcial', spm: 'paladas', ppm: 'pulso' };
  // El club solo usa botes shell (banco móvil)
  const MODALIDADES = { movil: 'Shell' };
  const CLASES = ['1x', '2x', '2-', '4x', '4-', '4+', '8+'];
  const esShell = (b) => CLASES.includes(b.clase);
  const PLAZAS = { '1x': 1, '2x': 2, '2-': 2, '4x': 4, '4-': 4, '4+': 5, '8+': 9 };
  const NOMBRE_CLASE = { '1x': 'Single', '2x': 'Doble par', '2-': 'Dos sin timonel', '4x': 'Cuádruple par', '4-': 'Cuatro sin timonel', '4+': 'Cuatro con timonel', '8+': 'Ocho con timonel' };
  // Condiciones del agua (opcionales al anotar)
  const VIENTOS = { sin: 'Sin viento', favor: 'A favor', contra: 'En contra', costado: 'De costado' };
  const AGUAS = { plana: 'Agua plana', picada: 'Picada', movida: 'Muy movida' };

  // Trote: el ritmo es por kilómetro (min/km); en el remo, por 500 m
  const porKm = (tipo) => tipo === 'carrera';
  const ritmoTipo = (tipo, metros, seg) => (!metros || !seg ? null : porKm(tipo) ? (seg / metros) * 1000 : U.parcialDe(metros, seg));
  const etqRitmo = (tipo) => (porKm(tipo) ? '/km' : '/500');
  // La IA (foto) y el modo en vivo son solo para remo
  // Para una lista: '/km' si todo es trote, '/500' si no hay trote, 'ritmo' si está mezclado
  const etqLista = (rs) => { const k = new Set(rs.filter((r) => r.parcial).map((r) => porKm(r.tipo))); return k.has(true) ? (k.has(false) ? 'ritmo' : '/km') : '/500'; };
  const nombreRitmo = (rs) => ({ '/km': 'Ritmo /km', '/500': 'Parcial /500m', ritmo: 'Ritmo' })[etqLista(rs)];
  const conFoto = (tipo) => !porKm(tipo);

  // Completa un resultado a partir de sus series: totales, parcial medio, vatios, etc.
  // Arma los totales de un resultado a partir de sus series (se usa al guardar y al recalcular)
  /* Trabajo de corrido con parciales: el monitor (PM5) muestra una columna ACUMULADA.
     5:00 1210 · 10:00 1205 · 15:00 1207 son tres parciales de 5 minutos, no series de 5, 10 y 15.
     Devuelve las series con lo de cada parcial, o null si no son acumuladas. No toca las pirámides
     (5', 10', 15'): ahí los metros también crecen y el ritmo queda parejo.
     total: { metros, tiempo } de la sesión, si se conoce (sirve cuando las dos columnas acumulan) */
  function desacumular(series, tipo, total) {
    let l = series || [];
    if (l.length < 2 || !l.every((s) => s.metros > 0 && s.tiempo > 0)) return null;
    const suma = (k, x) => x.reduce((a, s) => a + s[k], 0), casi = (a, b) => a > 0 && b > 0 && Math.abs(a - b) <= Math.max(2, b * 0.01);
    // Primera fila con el total de la sesión: no es un parcial
    const resto = l.slice(1), ult = l[l.length - 1];
    if (resto.length > 1 && ((casi(l[0].tiempo, ult.tiempo) && casi(l[0].metros, suma('metros', resto))) || (casi(l[0].metros, ult.metros) && casi(l[0].tiempo, suma('tiempo', resto))))) l = resto;
    const crece = (k) => l.every((s, i) => !i || s[k] > l[i - 1][k]);
    const ritmos = (x) => x.map((s) => ritmoTipo(tipo, s.metros, s.tiempo));
    const [min, max] = porKm(tipo) ? [150, 900] : [70, 270];
    const parejo = (x) => { const p = ritmos(x); return p.every((v) => v >= min && v <= max) && Math.max(...p) / Math.min(...p) <= 1.35; };
    const resta = (ks) => l.map((s, i) => ({ ...s, parcial: null, vatios: null, ...Object.fromEntries(ks.map((k) => [k, +(i ? s[k] - l[i - 1][k] : s[k]).toFixed(1)])) }));
    if (total && crece('metros') && crece('tiempo') && casi(ult.metros, total.metros) && casi(ult.tiempo, total.tiempo)) { const x = resta(['metros', 'tiempo']); if (parejo(x)) return x; }
    const p = ritmos(l);
    if (Math.max(...p) / Math.min(...p) < 1.6) return null; // los ritmos ya son parejos: está bien así
    for (const k of ['tiempo', 'metros']) {
      if (!crece(k)) continue;
      const x = resta([k]);
      if (parejo(x)) return x;
      // La foto no muestra los primeros parciales (empieza en 15:00): el primero dura lo mismo que el segundo
      if (x.length > 2) { const y = [{ ...x[0], [k]: x[1][k] }, ...x.slice(1)]; if (l[0][k] > x[1][k] * 1.5 && parejo(y)) return y; }
    }
    return null;
  }
  function armarResultado(r) {
    const conVatios = r.tipo === 'ergo' || !r.tipo;
    let series = (r.series || []).map((s) => {
      let metros = s.metros != null && s.metros !== '' ? Number(s.metros) : null;
      let tiempo = s.tiempo != null && s.tiempo !== '' ? Number(s.tiempo) : null;
      let parcial = metros && tiempo ? ritmoTipo(r.tipo, metros, tiempo) : (s.parcial ? Number(s.parcial) : null);
      // Completar lo que falta con el /500: metros + /500 → tiempo · tiempo + /500 → metros
      const base = porKm(r.tipo) ? 1000 : 500;
      if (parcial && metros && !tiempo) tiempo = +((parcial * metros) / base).toFixed(1);
      if (parcial && tiempo && !metros) metros = Math.round((tiempo * base) / parcial);
      return {
        metros: metros || null, tiempo: tiempo || null, parcial: parcial ? +parcial.toFixed(1) : null,
        spm: s.spm ? Number(s.spm) : null, ppm: s.ppm ? Number(s.ppm) : null,
        vatios: conVatios ? (parcial ? U.vatiosDeParcial(parcial) : (s.vatios ? Number(s.vatios) : null)) : null,
      };
    }).filter((s) => s.metros || s.tiempo || s.parcial || s.spm || s.ppm);
    // Si una fila es el total de las demás (pasa con las fotos), se saca para no contar doble
    // (en lo anotado a mano no: 500 + 500 + 1000 son tres series de verdad)
    if (series.length >= 3 && !porKm(r.tipo) && r.fuente !== 'manual') {
      const igual = (a, b) => a && b && Math.abs(a - b) <= Math.max(2, b * 0.01);
      const esTotal = (k) => { const resto = series.filter((_, i) => i !== k); return igual(series[k].metros, resto.reduce((a, x) => a + (x.metros || 0), 0)) && igual(series[k].tiempo, resto.reduce((a, x) => a + (x.tiempo || 0), 0)); };
      if (esTotal(0)) series = series.slice(1);
      else if (esTotal(series.length - 1)) series = series.slice(0, -1);
    }
    const conMT = series.filter((s) => s.metros && s.tiempo);
    const sumM = series.reduce((a, s) => a + (s.metros || 0), 0);
    const sumT = series.reduce((a, s) => a + (s.tiempo || 0), 0);
    const metros = series.length ? sumM || (r.metros ? Number(r.metros) : null) : (r.metros != null && r.metros !== '' ? Number(r.metros) : null);
    const tiempo = series.length ? sumT || (!sumM && r.tiempo ? Number(r.tiempo) : null) : (r.tiempo ? Number(r.tiempo) : null);
    let parcial = null;
    if (conMT.length) parcial = ritmoTipo(r.tipo, conMT.reduce((a, s) => a + s.metros, 0), conMT.reduce((a, s) => a + s.tiempo, 0));
    else if (metros && tiempo) parcial = ritmoTipo(r.tipo, metros, tiempo);
    else { const ps = series.map((s) => s.parcial).filter(Boolean); parcial = ps.length ? U.promedio(ps) : (r.parcial ? Number(r.parcial) : null); }
    const spm = U.promedio(series.map((s) => s.spm)) ?? (r.spm ? Number(r.spm) : null);
    const ppm = U.promedio(series.map((s) => s.ppm)) ?? (r.ppm ? Number(r.ppm) : null);
    return {
      ...r,
      series,
      metros: metros || null,
      tiempo: tiempo ? +Number(tiempo).toFixed(1) : null,
      parcial: parcial ? +parcial.toFixed(1) : null,
      vatios: conVatios && parcial ? U.vatiosDeParcial(parcial) : null,
      spm: spm ? Math.round(spm) : null,
      ppm: ppm ? Math.round(ppm) : null,
    };
  }

  // Vuelve a calcular los totales de todos los resultados. Devuelve los que cambiaron.
  // (los redondeos de una décima no cuentan como cambio)
  function recalcularTodos() {
    const cerca = (a, b, tol) => (a == null && b == null) || (a != null && b != null && Math.abs(Number(a) - Number(b)) <= tol);
    const igual = (x, y) => cerca(x.metros, y.metros, 1) && cerca(x.tiempo, y.tiempo, 0.6) && cerca(x.parcial, y.parcial, 0.25) && cerca(x.vatios, y.vatios, 3) && cerca(x.spm, y.spm, 1) && cerca(x.ppm, y.ppm, 1);
    return DB.all('resultados').map((r) => [r, armarResultado(r)]).filter(([a, b]) => {
      const sa = a.series || [], sb = b.series || [];
      return !igual(a, b) || sa.length !== sb.length || sa.some((x, i) => !igual(x, sb[i]));
    }).map(([, b]) => b);
  }
  // Cuántos resultados tienen la categoría elegida a mano
  const conCategoriaManual = () => DB.where('resultados', (r) => r.categoria);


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
  /* Jefe: un entrenador con otro nombre y el borde dorado. Puede hacer lo mismo, así que en la base sigue
     siendo "entrenador" (los permisos no cambian) y quiénes son se guarda en ajustes → "jefes" */
  const jefes = () => (DB.get('ajustes', 'jefes') || {}).ids || [];
  const esJefe = (id) => !!id && jefes().includes(id);
  function ponerJefe(id, si) {
    DB.put('ajustes', { ...(DB.get('ajustes', 'jefes') || {}), id: 'jefes', ids: [...jefes().filter((x) => x !== id), ...(si ? [id] : [])] });
  }
  /* Administrador: el usuario "admin" (js/config.js). En la base también es "entrenador".
     Si el club tiene administrador, los roles los cambia solo él; si no, los entrenadores como siempre. */
  const esAdmin = (id) => { const x = id && DB.get('entrenadores', id); return !!x && (x.email || '').toLowerCase() === DB.emailAdmin(); };
  const soyAdmin = () => !!DB.session && DB.session.rol === 'entrenador' && (DB.session.email || '').toLowerCase() === DB.emailAdmin();
  const manejaRoles = () => soyAdmin() || !DB.all('entrenadores').some((x) => esAdmin(x.id));
  /* ¿Este entrenador puede guardar ('put') o borrar ('del') esto? Mismas reglas que puede_escribir y
     puede_borrar en la base: si cambian acá, cambian allá */
  function puede(op, col, o) {
    const p = DB.misPermisos();
    if (!p || col === 'fotos' || col === 'usoia') return true;
    if (col === 'avisos') return (o || {}).tipo !== 'general';
    if (op === 'del' && !p.borrar && col !== 'asistencia') return false;
    if (col === 'ajustes') return p.config && o.id !== 'jefes';
    if (!p.equipos) return true;
    const toca = (x, vacio) => { const l = equiposEntreno(x); return l.length ? l.some((q) => p.equipos.includes(q)) : vacio; };
    const antes = o.id ? DB.get(col, o.id) : null;
    const las = (fn) => fn(o) && (!antes || fn(antes)); // vale para lo que había y para lo que queda
    if (col === 'equipos') return p.equipos.includes(o.id);
    if (col === 'entrenos' || col === 'eventos') return las((x) => toca(x, false));
    if (col === 'deportistas' || col === 'tripulaciones') return las((x) => toca(x, true));
    if (col === 'resultados' || col === 'asistencia') return las((x) => { const d = DB.get('deportistas', x.deportistaId); return !d || toca(d, true); });
    return true;
  }
  // Los equipos que maneja (todos, si no está limitado)
  const equiposMios = () => { const p = DB.misPermisos(); return p && p.equipos ? equipos().filter((q) => p.equipos.includes(q.id)) : equipos(); };
  const puedeConfig = () => { const p = DB.misPermisos(); return !p || p.config; };
  // Id del resultado de un entreno. Si ese id ya lo tiene otro trabajo (se anotó acá y después se pasó
  // a otro entreno o a sesión libre), no se usa: lo pisaría
  function idResultado(entrenoId, depId) {
    if (!entrenoId) return undefined;
    const id = `res_${entrenoId}_${depId}`, x = DB.get('resultados', id);
    return x && x.entrenoId !== entrenoId ? undefined : id;
  }
  const equiposEntreno = (e) => (!e ? [] : Array.isArray(e.equipos) && e.equipos.length ? e.equipos.filter(Boolean) : e.equipoId ? [e.equipoId] : []);
  // Para filtrar por equipo: entra si es de ese equipo o de todo el club
  const entrenoDeEquipo = (e, q) => { const l = equiposEntreno(e); return !q || !l.length || (Array.isArray(q) ? q.some((x) => l.includes(x)) : l.includes(q)); };
  const eqDeEntreno = (e) => {
    const l = equiposEntreno(e);
    if (!l.length) return { id: '', nombre: 'Todo el club', color: 'var(--z0)' };
    if (l.length === 1) return equipo(l[0]) || { id: '', nombre: '', color: 'var(--z0)' };
    return { id: l[0], nombre: l.map((id) => equipo(id)?.nombre).filter(Boolean).join(', '), color: equipo(l[0])?.color || 'var(--z0)' };
  };
  // Los que dejaron el remo pasan a "Antiguos remeros": no aparecen en equipos, entrenos ni rankings,
  // pero se conservan su ficha y todos sus resultados
  const activo = (d) => !!d && !d.retirado;
  const activos = () => DB.where('deportistas', activo);
  const antiguos = () => DB.where('deportistas', (d) => d.retirado).sort((a, b) => (b.retiroFecha || '').localeCompare(a.retiroFecha || '') || a.nombre.localeCompare(b.nombre));
  const deportistasDe = (equipoId) => DB.where('deportistas', (d) => activo(d) && (!equipoId || (Array.isArray(equipoId) ? equipoId.some((q) => enEquipo(d, q)) : enEquipo(d, equipoId)))).sort((a, b) => a.nombre.localeCompare(b.nombre));
  const entrenosDia = (fecha, equipoId) => DB.where('entrenos', (e) => e.fecha === fecha && entrenoDeEquipo(e, equipoId)).sort((a, b) => (a.hora || '').localeCompare(b.hora || ''));
  const entrenosRango = (desde, hasta, equipoId) => DB.where('entrenos', (e) => e.fecha >= desde && e.fecha <= hasta && entrenoDeEquipo(e, equipoId));
  const resultadoDe = (entrenoId, depId) => DB.where('resultados', (r) => r.entrenoId === entrenoId && r.deportistaId === depId)[0] || null;
  const resultadosDep = (depId) => DB.where('resultados', (r) => r.deportistaId === depId).sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.creado || '').localeCompare(b.creado || ''));
  const eventosOrden = () => DB.all('eventos').sort((a, b) => a.fecha.localeCompare(b.fecha));
  const eventosDe = (equipoId) => eventosOrden().filter((e) => !e.equipos || !e.equipos.length || !equipoId || (Array.isArray(equipoId) ? equipoId.some((q) => e.equipos.includes(q)) : e.equipos.includes(equipoId)));

  // Chicas y chicos por separado, sin cambiar el orden de la lista. "primero": el grupo que va arriba
  const SEXOS = [['F', 'Chicas'], ['M', 'Chicos'], ['', 'Sin dato de sexo']];
  const sexoDe = (d) => (d && (d.sexo === 'F' || d.sexo === 'M') ? d.sexo : '');
  function porSexo(lista, primero = '') {
    return SEXOS.map(([k, t]) => ({ k, t, l: lista.filter((x) => sexoDe(x.d) === k) })).filter((g) => g.l.length)
      .sort((a, b) => (primero ? (b.k === primero) - (a.k === primero) : 0));
  }
  // Mejores del entreno (n de chicas y n de chicos): por parcial /500 si hay, si no por metros
  function topEntreno(e, n = 3) {
    const rs = DB.where('resultados', (r) => r.entrenoId === e.id);
    const porParcial = rs.some((r) => r.parcial);
    const lista = rs.filter((r) => !r.incompleto && (porParcial ? r.parcial : r.metros))
      .sort((a, b) => (porParcial ? a.parcial - b.parcial : b.metros - a.metros))
      .map((r) => ({ d: DB.get('deportistas', r.deportistaId) || { id: r.deportistaId, nombre: '—' }, r, v: porParcial ? `${U.fmtTiempo(r.parcial)} ${etqRitmo(r.tipo)}` : `${U.fmtM(r.metros)}` }));
    return { grupos: porSexo(lista).map((g) => ({ ...g, l: g.l.slice(0, n) })), porParcial, total: rs.length };
  }
  // Cuántos del club anotaron el trabajo de un entreno
  // (contra los deportistas de los equipos del entreno, no todo el club)
  function anotaronEntreno(e) {
    const eqs = equiposEntreno(e);
    const ids = new Set(deportistasDe(eqs.length ? eqs : null).map((d) => d.id));
    const anotaron = new Set(DB.where('resultados', (r) => r.entrenoId === e.id && ids.has(r.deportistaId)).map((r) => r.deportistaId));
    const aus = DB.where('asistencia', (a) => a.tipo === 'ausente' && a.entrenoId === e.id && ids.has(a.deportistaId) && !anotaron.has(a.deportistaId)).length;
    return { anot: anotaron.size, aus, total: ids.size };
  }

  /* ---------- No fue a entrenar ----------
     Se guarda en "asistencia" (el deportista la puede escribir con los permisos actuales).
     Una fila por entreno y deportista: aus_<entreno>_<deportista>. */
  const MOTIVOS_AUS = { enfermo: 'Enfermo/a', lesion: 'Lesión', estudio: 'Estudio o trabajo', viaje: 'Viaje', otro: 'Otro motivo' };
  const idAusencia = (entrenoId, depId) => `aus_${entrenoId}_${depId}`;
  function ausenciaDe(entrenoId, depId) {
    if (!entrenoId || !depId) return null;
    return DB.get('asistencia', idAusencia(entrenoId, depId)) || null;
  }
  /* ---------- ¿Voy a la competición? ----------
     También en "asistencia" (tipo "evento"), que es lo que el deportista ya puede escribir. */
  const confirmacionDe = (evId, depId) => DB.get('asistencia', `ev_${evId}_${depId}`) || null;
  function confirmarEvento(ev, depId, va) {
    DB.put('asistencia', { ...(confirmacionDe(ev.id, depId) || {}), id: `ev_${ev.id}_${depId}`, tipo: 'evento', eventoId: ev.id, deportistaId: depId, fecha: ev.fecha, va, creado: new Date().toISOString() });
  }
  function confirmaciones(ev) {
    const l = (ev.convocados || []).map((id) => confirmacionDe(ev.id, id));
    return { van: l.filter((x) => x && x.va).length, no: l.filter((x) => x && !x.va).length, total: l.length };
  }

  /* ---------- Las cifras de un entreno ----------
     Ritmo objetivo (si el entrenador lo puso; si no, lo último que hizo en esa zona), paladas de la zona
     y cuánto dura. e.ritmo = { de, a } en segundos por 500 m (por km en el trote) */
  const ritmoTxt = (r) => (r && r.de ? (r.a && r.a !== r.de ? `${U.fmtTiempo(r.de, 0)} a ${U.fmtTiempo(r.a, 0)}` : U.fmtTiempo(r.de, r.de % 1 ? 1 : 0)) : '');
  function duracionEntreno(e) {
    const bl = (e && e.bloques) || [];
    let seg = 0, exacto = true;
    bl.forEach((b, i) => { const n = Math.max(1, Number(b.reps) || 1); if (b.tipo !== 'tiempo') exacto = false; seg += n * (b.tipo === 'tiempo' ? Number(b.valor) || 0 : ((Number(b.valor) || 0) / (porKm(e.tipo) ? 1000 : 500)) * (porKm(e.tipo) ? 300 : 120)) + (i === bl.length - 1 ? n - 1 : n) * (Number(b.descanso) || 0); });
    return seg ? { min: Math.round(seg / 60), exacto } : null;
  }
  function cifrasEntreno(e, depId) {
    const z = normZona(e.categoria), l = [], rema = e.tipo === 'ergo' || e.tipo === 'agua', por = porKm(e.tipo) ? 'por km' : 'por 500 m';
    if (e.ritmo && e.ritmo.de) l.push({ v: ritmoTxt(e.ritmo), t: `ritmo ${por}` });
    else if (depId && z && rema) {
      const u = resultadosDep(depId).filter((r) => r.tipo === e.tipo && r.parcial && !r.incompleto && r.entrenoId !== e.id && r.fecha <= e.fecha && categoriaDe(r) === z).pop();
      if (u) l.push({ v: U.fmtTiempo(u.parcial), t: `tu último ${CATEGORIAS[z].nombre}, ${por}` });
    }
    if (z && rema) { const c = zonasConfig()[z]; l.push({ v: `${c.min} a ${c.max}`, t: 'paladas por min' }); }
    const d = duracionEntreno(e);
    if (d && d.min) l.push({ v: `${d.exacto ? '' : '~'}${d.min} min`, t: 'en total' });
    return l;
  }
  // Días para anotar un entreno (igual que la lista "Anotar" del deportista: hoy y 4 días atrás)
  const PLAZO_ANOTAR = 4;
  const pideDatos = (e) => !!(e && e.anota && e.anota.length && e.tipo !== 'gimnasio');
  // ok: entregó · falta: todavía puede anotar · aviso: avisó que no fue · no: no lo hizo
  function estadoAsistencia(e, depId, hoy = U.hoy()) {
    const r = resultadoDe(e.id, depId) || (e.tipo === 'agua' && anotadoPorTripulacion(e.id, depId));
    if (r) return { k: 'ok', r };
    const a = ausenciaDe(e.id, depId);
    if (a) return { k: 'aviso', a };
    if (e.fecha > hoy) return { k: 'futuro' };
    return { k: e.fecha >= U.addDias(hoy, -PLAZO_ANOTAR) ? 'falta' : 'no' };
  }
  const txtAusencia = (a) => (a ? [MOTIVOS_AUS[a.motivo] || '', a.nota || ''].filter(Boolean).join(' · ') : '');
  // Quién cargó el resultado: el propio deportista, un compañero de bote o un entrenador
  const firma = () => ({ anotadoPor: DB.session.nombre || null, anotadoPorId: DB.session.userId || null, anotadoPorRol: DB.session.rol || null });
  function quienAnoto(r) {
    if (!r) return '';
    const propio = r.anotadoPorId ? r.anotadoPorId === r.deportistaId : !r.anotadoPor && r.fuente !== 'tripulacion';
    if (r.anotadoPorId && r.anotadoPorId === DB.session.userId) return 'Lo anotaste vos';
    if (propio) return DB.session.userId === r.deportistaId ? 'Lo anotaste vos' : `Lo anotó ${nombreDep(r.deportistaId).split(' ')[0]}`;
    const esEnt = r.anotadoPorRol ? r.anotadoPorRol === 'entrenador' : !!r.anotadoPor && r.fuente !== 'tripulacion';
    if (esEnt) return `Lo anotó ${r.anotadoPor || 'un entrenador'} (${esJefe(r.anotadoPorId) ? 'jefe' : 'entrenador'})`;
    return `Lo anotó ${r.anotadoPor || 'un compañero de bote'}${r.anotadoPor ? ' (compañero de bote)' : ''}`;
  }

  /* ---------- Zonas de trabajo: Z1 a Z6 ----------
     El entrenador elige la zona al programar el entreno. Si no la eligió,
     la app la detecta sola (título, paladas, distancia). */
  const ZONAS = ['z1', 'z2', 'z3', 'z4', 'z5', 'z6'];
  const CATEGORIAS = {
    z1: { nombre: 'Z1', desc: 'Regenerativo', color: 'var(--z1)' },
    z2: { nombre: 'Z2', desc: 'Aeróbico base', color: 'var(--z2)' },
    z3: { nombre: 'Z3', desc: 'Aeróbico intenso', color: 'var(--z3)' },
    z4: { nombre: 'Z4', desc: 'Umbral', color: 'var(--z4)' },
    z5: { nombre: 'Z5', desc: 'Ritmo de regata', color: 'var(--z5)' },
    z6: { nombre: 'Z6', desc: 'Sprint / anaeróbico', color: 'var(--z6)' },
  };
  const SIN_CAT = { nombre: 'Sin zona', desc: '', color: 'var(--z0)' };
  // Las categorías viejas (Sprints, Pruebas) se leen como su zona nueva
  const LEGADO = { sprint: 'z6', prueba: 'z5' };
  const normZona = (c) => (c ? LEGADO[c] || c : null);
  // Rangos de paladas por minuto de cada zona (el entrenador los cambia en Ajustes del club)
  const ZONAS_DEF = { z1: { min: 14, max: 18 }, z2: { min: 19, max: 21 }, z3: { min: 22, max: 24 }, z4: { min: 25, max: 28 }, z5: { min: 29, max: 34 }, z6: { min: 35, max: 60 } };
  function zonasConfig() {
    const c = DB.get('ajustes', 'zonas');
    const r = {};
    // Rangos guardados con el sistema viejo (z1, z2, sprint) no se mezclan con los nuevos
    const guardados = c && c.rangos && c.version === 6 ? c.rangos : {};
    ZONAS.forEach((k) => { r[k] = { ...ZONAS_DEF[k], ...(guardados[k] || {}) }; });
    return r;
  }
  function zonaPorRitmo(rate) {
    if (!rate) return null;
    const z = zonasConfig();
    return ZONAS.find((k) => rate >= z[k].min && rate <= z[k].max) || (rate > z.z6.max ? 'z6' : rate < z.z1.min ? 'z1' : null);
  }
  const rangoTxt = (c) => { const z = zonasConfig()[c]; return z ? `${z.min}–${z.max} spm` : ''; };
  const sinAc = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  // "2.000" → 2000 · "1,5" → 1.5
  const numTxt = (t) => (/^\d{1,2}\.\d{3}$/.test(t) ? Number(t.replace('.', '')) : Number(t.replace(',', '.')));
  // Intervalos en el título: "4 x 500", "3 y 4 de 2.000", "4, 5 y 6 x 2.000", "8 × 1'"
  function intervalos(titulo) {
    const t = sinAc(titulo);
    const re = /(\d+)\s*(?:,\s*\d+\s*)*(?:y\s*\d+\s*)?(?:x|×|\bde\b)\s*(\d+:\d{2}|\d+(?:[.,]\d+)?)\s*(m\b|mts|km|'|’|min|"|”|seg|s\b)?/g;
    for (const m of t.matchAll(re)) {
      const u = m[3] || '';
      if (m[2].includes(':')) { const [a, b] = m[2].split(':').map(Number); return { n: +m[1], seg: a * 60 + b }; }
      const v = numTxt(m[2]);
      if (/'|’|min/.test(u)) return { n: +m[1], seg: v * 60 };
      if (/"|”|seg|^s$/.test(u)) return { n: +m[1], seg: v };
      if (u === 'km') return { n: +m[1], metros: v * 1000 };
      if (!u && v < 50) continue; // "6 x 10" = 10 paladas dentro de otro trabajo
      return { n: +m[1], metros: v };
    }
    return null;
  }
  const ritmoTitulo = (r) => /\ba\s*\d{2}\b|\b\d{2}\s*(?:rpm|spm|pal)|\br\s?\d{2}\b|progresiv/.test(sinAc(r.titulo));
  function ritmoDe(r) {
    const t = sinAc(r.titulo);
    const m = t.match(/\ba\s*(\d{2})\b|\b(\d{2})\s*(?:rpm|spm|pal)|\br\s?(\d{2})\b/);
    const v = m ? Number(m[1] || m[2] || m[3]) : r.spm;
    return v && v >= 10 && v <= 60 ? v : null;
  }
  // ¿Es una pieza continua de 2000 m (ergo o agua)?
  function esPieza2000(r) {
    if (!r || (r.tipo !== 'ergo' && r.tipo !== 'agua')) return false;
    if (!r.corrido && (intervalos(r.titulo) || /\d\s*['’]|\br\s*\d|c\s*\/|\brec\b|pausa|descanso/.test(sinAc(r.titulo)))) return false;
    const m = Number(r.metros) || (r.series || []).reduce((a, s) => a + (Number(s.metros) || 0), 0);
    return Math.abs(m - 2000) <= 5;
  }
  // Zona automática a partir del entreno, el título y los datos (solo si nadie la eligió)
  function categoriaAuto(r) {
    if (r.tipo !== 'ergo' && r.tipo !== 'agua') return null;
    const e = r.entrenoId ? DB.get('entrenos', r.entrenoId) : null;
    const de2000 = esPieza2000(r);
    if (e && e.esTest && de2000) return 'z5';
    const t = sinAc(r.titulo) + ' ';
    const base = t.replace(/\([^)]*\)?/g, ' '); // sin las aclaraciones entre paréntesis
    const zt = t.match(/\bz(?:ona)?\s?([1-6])\b/);
    if (zt) return 'z' + zt[1];
    if (/regenerativ|tecnica|recuperaci/.test(t)) return 'z1';
    if (/\but\s?2\b/.test(t)) return 'z2';
    if (/\but\s?1\b/.test(t)) return 'z3';
    if (/\bat\b|umbral/.test(t)) return 'z4';
    if (/\btr\b|vo2/.test(t)) return 'z5';
    if (/sprint|\ban\b|salida|arranque|largadas/.test(t)) return 'z6';
    if (de2000 && /test|evaluaci|prueba|time trial|regata|competenc|campeonato/.test(t) && !/previo|antes del/.test(t)) return 'z5';
    const full = /\bfull\b|\bmax|a tope/.test(base);
    const iv = r.corrido ? null : intervalos(r.titulo);
    const rate = ritmoDe(r);
    if (iv) {
      const corto = (iv.metros && iv.metros <= 500) || (iv.seg && iv.seg <= 120);
      if (corto) return 'z6';
      if (full) return 'z5';
      return zonaPorRitmo(rate) || 'z3';
    }
    // Un 2000 continuo a fondo es ritmo de regata, salvo que tenga el ritmo marcado en el título
    if (de2000 && (full || !ritmoTitulo(r))) return 'z5';
    if ((r.metros && r.metros <= 1000) || (r.tiempo && r.tiempo <= 240)) return 'z6';
    return zonaPorRitmo(rate) || 'z2';
  }
  // Manda la zona que eligió el entrenador: primero la de ese resultado (si la corrigió él),
  // después la del entreno programado; si no, la que tenía cargada el resultado; si no, la automática
  function categoriaDe(r) {
    const vale = (c) => !!(c && CATEGORIAS[c]);
    const zr = normZona(r.categoria);
    if (r.catEntrenador && vale(zr)) return zr;
    const e = r.entrenoId ? DB.get('entrenos', r.entrenoId) : null;
    const ze = e && normZona(e.categoria);
    if (vale(ze)) return ze;
    if (vale(zr)) return zr;
    return categoriaAuto(r);
  }
  const infoCategoria = (c) => CATEGORIAS[normZona(c)] || SIN_CAT;

  // ¿Es una pieza continua de 2000 m en el ergómetro? (con o sin parciales cargados)
  // Tiempo de una pieza continua de 2000 m en el ergómetro, o null si no lo es.
  // Acepta: una sola fila de 2000; parciales de 500 (o lo que sea) que suman 2000;
  // parciales con metros acumulados (500, 1000, 1500, 2000); una fila de total + sus parciales;
  // y filas que solo traen el /500 (el tiempo se calcula).
  function tiempo2000(r) {
    if (!r || r.tipo !== 'ergo' || r.incompleto) return null;
    const t = sinAc(r.titulo);
    // Si el título habla de intervalos, descansos o minutos, no es un 2000 (aunque sume 2000 m)
    if (!r.corrido && (intervalos(r.titulo) || /\d\s*['’]|\br\s*\d|c\s*\/|\brec\b|pausa|descanso/.test(t))) return null;
    const cerca = (m) => Math.abs(m - 2000) <= 5;
    const ss = (r.series || []).map((s) => {
      const m = Number(s.metros) || 0, p = Number(s.parcial) || 0;
      return { m, t: Number(s.tiempo) || (m && p ? (p * m) / 500 : 0) };
    }).filter((s) => s.m || s.t);
    if (ss.length) {
      const sm = ss.reduce((a, s) => a + s.m, 0), st = ss.reduce((a, s) => a + s.t, 0);
      if (cerca(sm) && st && ss.every((s) => s.t)) return st;
      // Metros acumulados: 500, 1000, 1500, 2000
      const crece = ss.every((s, i) => !i || s.m > ss[i - 1].m);
      if (ss.length > 1 && crece && cerca(ss[ss.length - 1].m)) {
        const tCrece = ss.every((s, i) => !i || s.t > ss[i - 1].t);
        const tt = tCrece ? ss[ss.length - 1].t : st;
        if (tt) return tt;
      }
      // Una fila con el total de 2000 (y el resto, sus parciales)
      const tot = ss.find((s) => cerca(s.m) && s.t);
      if (tot && (ss.length === 1 || cerca(sm - tot.m))) return tot.t;
    }
    const m = Number(r.metros) || 0;
    const tt = Number(r.tiempo) || (m && r.parcial ? (Number(r.parcial) * m) / 500 : 0);
    if (cerca(m) && tt && (!ss.length || cerca(ss.reduce((a, s) => a + s.m, 0)))) return tt;
    return null;
  }
  const es2000 = (r) => tiempo2000(r) != null;

  function mejores(depId) {
    // Los trabajos no terminados no cuentan para las marcas
    const rs = resultadosDep(depId).filter((r) => r.tipo === 'ergo' && !r.incompleto);
    let mejorParcial = null, mejor2000 = null, mejorParcialRes = null, mejor2000Res = null;
    rs.forEach((r) => {
      (r.series || []).forEach((s) => {
        if (s.parcial && (!mejorParcial || s.parcial < mejorParcial)) { mejorParcial = s.parcial; mejorParcialRes = r; }
      });
      const t2 = tiempo2000(r); if (t2 && (!mejor2000 || t2 < mejor2000)) { mejor2000 = +t2.toFixed(1); mejor2000Res = r; }
    });
    return { mejorParcial, mejorParcialRes, mejor2000, mejor2000Res };
  }

  function metrosMes(depId, ym = U.hoy().slice(0, 7)) {
    return resultadosDep(depId).filter((r) => r.fecha.startsWith(ym)).reduce((a, r) => a + (r.metros || 0), 0);
  }

  const METRICAS = {
    parcial: { nombre: 'Parcial /500m', corto: 'Parcial', fmt: (v) => U.fmtTiempo(v), menorEsMejor: true, de: (r) => r.parcial },
    t2000: { nombre: '2000 m', corto: '2000 m', fmt: (v) => U.fmtTiempo(v), menorEsMejor: true, de: (r) => tiempo2000(r) },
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
    if (met === 'parcial') { const ps = rs.filter((r) => r.tipo === 'ergo' && !r.incompleto).flatMap((r) => (r.series || []).map((x) => x.parcial)).filter(Boolean); return ps.length ? Math.min(...ps) : null; }
    if (met === 't2000') { const ts = rs.map(tiempo2000).filter(Boolean); return ts.length ? Math.min(...ts) : null; }
    return null;
  }
  // Filas ordenadas de un ranking: [{ d, v }]
  function tablaRanking(rk) {
    const met = RANK_METRICAS[rk.metrica] || RANK_METRICAS.metros;
    if (!RANK_METRICAS[rk.metrica]) rk = { ...rk, metrica: 'metros' };
    const desde = desdePeriodo(rk.periodo);
    const deps = rk.equipoId ? deportistasDe(rk.equipoId) : activos().filter((d) => equiposDe(d).length);
    return deps.map((d) => ({ d, v: valorRanking(d.id, rk.metrica, desde) })).filter((x) => x.v !== null)
      .sort((a, b) => (met.menor ? a.v - b.v : b.v - a.v));
  }
  // Funciones que el entrenador prende o apaga desde Club (apagadas hasta que las active)
  const FUNCIONES = {
    vivo: { nombre: 'Conectar al ergómetro', txt: 'Remar con los datos en vivo del PM5 por Bluetooth.' },
    progresoPesas: { nombre: 'Progreso de pesas', txt: 'El gráfico de cuánto subió cada máquina.' },
  };
  const funcion = (k) => !!(DB.get('ajustes', 'funciones') || {})[k];
  const rankingsConfig = () => DB.get('rankings', 'config') || { id: 'config', compararEntrenos: true };
  const rankingsLista = () => DB.where('rankings', (r) => r.id !== 'config' && r.metrica !== 'asistencia').sort((a, b) => (a.orden || 0) - (b.orden || 0) || (a.nombre || '').localeCompare(b.nombre || ''));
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
  // Dónde va un deportista en ese entreno
  function miBote(e, depId) {
    for (const x of botesArmados(e)) {
      const i = x.asientos.indexOf(depId);
      if (i >= 0) return { barco: { nombre: x.barco ? x.barco.nombre : x.nombre, clase: x.clase }, sinBote: !x.barco, asiento: nombreAsiento(x.clase, i), companeros: x.asientos.filter((y, j) => y && j !== i).map((y) => nombreDep(y)) };
    }
    return null;
  }

  /* ---------- Bote de un resultado en el agua ---------- */
  // { clase, barcoId, nombre, asiento (0 = proa), tripulacion: [depId|null por asiento] }
  // Si el resultado no lo tiene guardado, se toma de los botes que armó el entrenador para ese entreno.
  function boteDe(r) {
    if (!r || r.tipo !== 'agua') return null;
    if (r.bote && r.bote.clase) return r.bote;
    const e = r.entrenoId ? DB.get('entrenos', r.entrenoId) : null;
    if (!e) return null;
    for (const x of botesArmados(e)) {
      const i = x.asientos.indexOf(r.deportistaId);
      if (i >= 0) return { clase: x.clase, barcoId: x.barco ? x.barco.id : null, nombre: x.barco ? x.barco.nombre : null, asiento: i, tripulacion: x.asientos };
    }
    return null;
  }
  const claseDe = (r) => { const b = boteDe(r); return b ? b.clase : null; };
  // Compañeros de bote (sin el propio deportista ni los asientos vacíos)
  const companerosDe = (r) => { const b = boteDe(r); return b ? (b.tripulacion || []).filter((d) => d && d !== r.deportistaId) : []; };
  // "4x · Tramuntana · Proa (1)"
  function boteTxt(r, largo) {
    const b = boteDe(r);
    if (!b) return '';
    const partes = [largo ? `${b.clase} ${NOMBRE_CLASE[b.clase] || ''}`.trim() : b.clase, b.nombre, (PLAZAS[b.clase] || 1) > 1 && b.asiento != null ? nombreAsiento(b.clase, b.asiento) : ''];
    return partes.filter(Boolean).join(' · ');
  }
  // Último bote con el que anotó en el agua (para proponerlo la próxima vez)
  function ultimoBote(depId) {
    const r = DB.where('resultados', (x) => x.deportistaId === depId && x.tipo === 'agua' && x.bote && x.bote.clase).sort((a, b) => b.fecha.localeCompare(a.fecha))[0];
    return r ? r.bote : null;
  }
  // Resultados de compañeros en el mismo entreno y el mismo bote (para no anotar dos veces lo mismo)
  function anotadoPorTripulacion(entrenoId, depId) {
    if (!entrenoId) return null;
    const e = DB.get('entrenos', entrenoId);
    const mio = e ? miBote(e, depId) : null;
    return DB.where('resultados', (x) => x.entrenoId === entrenoId && x.deportistaId !== depId && x.tipo === 'agua' && x.series && x.series.length)
      .find((x) => { const b = boteDe(x); return b && ((b.tripulacion || []).includes(depId) || (mio && b.nombre && mio.barco.nombre === b.nombre)); }) || null;
  }

  function colorEquipo(id) { const e = equipo(id); return e ? e.color : '#9aa4b2'; }
  function nombreDep(id) { const d = DB.get('deportistas', id); return d ? d.nombre : '—'; }

  return { desacumular, intervalos, idResultado, esJefe, ponerJefe, esAdmin, soyAdmin, manejaRoles, puede, equiposMios, puedeConfig,
    TIPOS, porKm, ritmoTipo, etqRitmo, etqLista, nombreRitmo, conFoto, ANOTA, MODALIDADES, CLASES, PLAZAS, NOMBRE_CLASE, VIENTOS, AGUAS, boteDe, claseDe, companerosDe, boteTxt, ultimoBote, anotadoPorTripulacion, conTimonel, esShell, METRICAS,
    armarResultado, recalcularTodos, conCategoriaManual, equipo, equipos, equiposDe, enEquipo, nombresEquipos, conEquipos, equiposEntreno, entrenoDeEquipo, eqDeEntreno, deportistasDe, entrenosDia, entrenosRango, resultadoDe, resultadosDep,
    confirmacionDe, confirmarEvento, confirmaciones, ritmoTxt, duracionEntreno, cifrasEntreno, eventosOrden, eventosDe, topEntreno, porSexo, sexoDe, anotaronEntreno, activo, activos, antiguos, MOTIVOS_AUS, idAusencia, ausenciaDe, txtAusencia, PLAZO_ANOTAR, pideDatos, estadoAsistencia, firma, quienAnoto, RANK_METRICAS, RANK_PERIODOS, tablaRanking, FUNCIONES, funcion, rankingsConfig, rankingsLista, descRanking, botesDe, botesTxt, nombreAsiento, botesArmados, miBote, nombreBote, mejores, metrosMes, colorEquipo, nombreDep, CATEGORIAS, categoriaDe, categoriaAuto, esPieza2000, infoCategoria, es2000, tiempo2000, ZONAS_DEF, ZONAS, normZona, zonasConfig, zonaPorRitmo, rangoTxt,
  };
})();
