/* ============================================================
   REMO · Datos y sesión
   ------------------------------------------------------------
   Cuentas reales con Supabase. Cada dato del club es una fila de la
   tabla `registros` (club_id, coleccion, id, data jsonb).
   La app lee todo de una caché en memoria (DB.all / DB.get) y
   escribe con DB.put / DB.del, que actualizan la caché al instante
   y guardan en segundo plano.

   Caché en el celular (IndexedDB): al abrir, la app muestra lo que
   tenía guardado y baja de Supabase solo lo que cambió desde la
   última vez. Sin señal, los cambios quedan en una cola y se suben
   solos cuando vuelve la conexión.
   ============================================================ */

// Almacén clave → valor en IndexedDB (si no está disponible, no guarda nada)
const IDB = (() => {
  let dbp = null;
  const abrir = () => dbp || (dbp = new Promise((ok, mal) => {
    if (!window.indexedDB) { mal(new Error('sin IndexedDB')); return; }
    const r = indexedDB.open('remo', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => mal(r.error);
  }));
  const tx = async (modo, fn) => {
    const db = await abrir();
    return new Promise((ok, mal) => {
      const t = db.transaction('kv', modo);
      const req = fn(t.objectStore('kv'));
      t.oncomplete = () => ok(req ? req.result : undefined);
      t.onerror = () => mal(t.error);
    });
  };
  return {
    get: (k) => tx('readonly', (st) => st.get(k)).catch(() => null),
    set: (k, v) => tx('readwrite', (st) => st.put(v, k)).catch((e) => console.warn('IndexedDB', e)),
    del: (k) => tx('readwrite', (st) => st.delete(k)).catch(() => {}),
  };
})();
const DB = (() => {
  const CFG = window.REMO_CONFIG || {};
  const LS_SESION = 'remo-sesion-v1';
  const COLECCIONES = ['equipos', 'deportistas', 'plantillas', 'entrenos', 'resultados', 'eventos',
    'barcos', 'remos', 'incidencias', 'tripulaciones', 'rankings', 'entrenadores', 'solicitudes', 'ajustes', 'avisos', 'fotos', 'usoia', 'asistencia', 'maquinas'];
  // Las fotos que la IA no pudo leer se guardan en Supabase como filas de "resultados" con id "fot_…":
  // así el deportista las puede subir con los permisos que ya tiene (sus propios resultados)
  // sin tocar la base. En la app viven aparte, en la colección "fotos".
  // Lo mismo con el contador de uso de la IA ("usoia"): va con id "fot_uso_…" para que los celulares
  // con una versión anterior de la app lo tomen como una foto vacía (la ignoran) y no como un resultado.
  const colRemota = (col) => (col === 'fotos' || col === 'usoia' ? 'resultados' : col);
  // "fot_log_…" es el registro de la IA (js/proceso-ia.js): lo pide aparte el administrador, no se baja a los celulares
  const SIN_LOG = ['id', 'like', 'fot_log_%'];
  const colLocal = (coleccion, id) => (String(id).startsWith('fot_log_') ? 'procesos' : String(id).startsWith('fot_uso_') ? 'usoia' : coleccion === 'resultados' && String(id).startsWith('fot_') ? 'fotos' : coleccion);

  let sb = null;
  let session = null;   // { modo, userId, nombre, rol, clubId }
  // El nombre del club sale de js/config.js: el guardado en la base quedó mal escrito y se repetía en todas las pantallas
  const conNombre = (c) => (c && (window.REMO_CONFIG || {}).CLUB_NOMBRE ? { ...c, nombre: window.REMO_CONFIG.CLUB_NOMBRE } : c);
  let club = null;      // { id, nombre, codigo }
  let cache = {};
  const listeners = new Set();
  const alSincronizar = new Set();

  // Caché local y sincronización
  const SNAP_V = 1;
  const MARGEN_MS = 5 * 60 * 1000; // se vuelve a pedir lo de los últimos 5 min por las dudas
  let miembrosCache = [];
  let marca = null;                 // updated_at más nuevo que se bajó
  let derivados = new Set();        // deportistas que salen de miembros (sin ficha propia)
  let cola = new Map();             // cambios sin subir: "col\u0001id" → { op, col, id, data }
  let sincronizando = null;
  // Supabase cerró la sesión sin que la persona lo pida. Se trabaja como sin señal: lo que se anota
  // espera en la cola y no se borra nada del celular hasta que vuelva a entrar.
  let vencida = false, saliendo = false;
  const VENCIDA = 'Tu sesión venció: volvé a entrar.';
  const claveSnap = () => 'snap:' + session.userId;
  const claveCola = () => 'cola:' + session.userId;

  const COLS_REMOTAS = COLECCIONES.filter((c) => c !== 'entrenadores' && c !== 'solicitudes' && c !== 'fotos' && c !== 'usoia');
  const vacio = () => Object.fromEntries(COLECCIONES.map((c) => [c, new Map()]));

  function supabaseDisponible() {
    return !!(CFG.SUPABASE_URL && CFG.SUPABASE_KEY && window.supabase && window.supabase.createClient);
  }
  function cliente() {
    if (!sb && supabaseDisponible()) {
      sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_KEY);
      sb.auth.onAuthStateChange((ev, s) => {
        if (ev === 'SIGNED_OUT') { if (session && !saliendo) { vencida = true; pintarEstado(); } }
        else if (ev === 'TOKEN_REFRESHED' && s && session && s.user.id === session.userId) { vencida = false; pintarEstado(); }
      });
    }
    return sb;
  }
  function emailDe(usuario) {
    const u = String(usuario || '').trim().toLowerCase();
    return u.includes('@') ? u : `${u.replace(/\s+/g, '.')}@${CFG.DOMINIO_INTERNO || 'remo.local'}`;
  }
  function emitir() { listeners.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } }); }

  /* ---------------- Supabase ---------------- */
  // Arma la caché a partir de las filas de `registros` y de los miembros
  function armarCache(filas, miembros) {
    cache = vacio();
    derivados = new Set();
    filas.forEach((r) => { const col = colLocal(r.coleccion, r.id); if (cache[col]) cache[col].set(r.id, { ...r.data, id: r.id }); });
    aplicarMiembros(miembros);
  }
  function aplicarMiembros(miembros) {
    miembrosCache = miembros || [];
    cache.entrenadores = new Map();
    cache.solicitudes = new Map();
    derivados.forEach((id) => cache.deportistas.delete(id));
    derivados = new Set();
    miembrosCache.forEach((m) => {
      if (m.rol === 'entrenador') cache.entrenadores.set(m.user_id, { id: m.user_id, nombre: m.nombre, email: m.email });
      if (m.rol === 'pendiente') cache.solicitudes.set(m.user_id, { id: m.user_id, nombre: m.nombre, email: m.email, rolPedido: m.rol_pedido || 'deportista', fecha: (m.created_at || '').slice(0, 10) });
      if (m.rol === 'deportista' && !cache.deportistas.has(m.user_id)) {
        cache.deportistas.set(m.user_id, { id: m.user_id, nombre: m.nombre, equipoId: null });
        derivados.add(m.user_id);
      }
    });
  }
  function filasDeCache() {
    const out = [];
    Object.entries(cache).forEach(([col, m]) => {
      if (col === 'entrenadores' || col === 'solicitudes') return;
      m.forEach((o, id) => { if (!(col === 'deportistas' && derivados.has(id))) { const { id: _, ...data } = o; out.push({ coleccion: col, id, data }); } });
    });
    return out;
  }

  // Guarda la foto de los datos en el celular (agrupando cambios seguidos)
  let tGuardar = null;
  function guardarSnap() {
    if (!session || !session.clubId) return;
    clearTimeout(tGuardar);
    tGuardar = setTimeout(() => {
      if (!session || !session.clubId) return;
      IDB.set(claveSnap(), { v: SNAP_V, clubId: session.clubId, rol: session.rol, nombre: session.nombre, club, miembros: miembrosCache, filas: filasDeCache(), marca });
    }, 400);
  }
  const guardarCola = () => { if (session) IDB.set(claveCola(), [...cola.values()]); };

  // Trae todas las filas de una consulta, de a 1000
  async function paginar(armar) {
    const out = [];
    for (let desde = 0; ; desde += 1000) {
      const { data, error } = await armar().range(desde, desde + 999);
      if (error) throw traducirError(error);
      out.push(...data);
      if (data.length < 1000) break;
    }
    return out;
  }
  const masNueva = (filas, base) => filas.reduce((m, r) => (r.updated_at && (!m || r.updated_at > m) ? r.updated_at : m), base);

  async function cargarSupabase() {
    const [snap, colaGuardada] = await Promise.all([IDB.get(claveSnap()), IDB.get(claveCola())]);
    cola = new Map((colaGuardada || []).map((x) => [x.col + '\u0001' + x.id, x]));
    if (snap && snap.v === SNAP_V && snap.clubId) {
      // Abre al instante con lo guardado y sincroniza en segundo plano
      session.clubId = snap.clubId; session.rol = snap.rol; session.nombre = snap.nombre;
      club = conNombre(snap.club); marca = snap.marca;
      armarCache(snap.filas, snap.miembros);
      cola.forEach((x) => { if (x.op === 'put') cache[x.col] && cache[x.col].set(x.id, { ...x.data, id: x.id }); else cache[x.col] && cache[x.col].delete(x.id); });
      if (session.rol !== 'pendiente') {
        sincronizar().catch((e) => console.warn('Sincronización', e));
        return;
      }
    }
    await sincronizar(true);
  }

  // Baja lo que cambió en Supabase. completo = baja todo de nuevo.
  function sincronizar(completo = false) {
    if (vencida) return Promise.reject(new Error(VENCIDA));
    if (sincronizando) return sincronizando;
    sincronizando = (async () => {
      const c = cliente();
      const { data: mem, error: e1 } = await c.from('miembros').select('*').eq('user_id', session.userId).maybeSingle();
      if (vencida) throw new Error(VENCIDA);
      if (e1) throw traducirError(e1);
      if (!mem) { await IDB.del(claveSnap()); throw new Error('Tu usuario no pertenece a ningún club todavía.'); }
      const antes = { rol: session.rol, clubId: session.clubId };
      session.clubId = mem.club_id; session.rol = mem.rol; session.nombre = mem.nombre; session.rolPedido = mem.rol_pedido || null;
      if (mem.rol === 'pendiente') { club = { id: mem.club_id, nombre: '' }; cache = vacio(); await IDB.del(claveSnap()); avisar(antes, 1); return; }
      // Suspendido por el administrador: no ve nada hasta esa fecha. Lo que tenía sin subir espera en la cola
      if (mem.suspendido_hasta && mem.suspendido_hasta >= U.hoy()) {
        session.rol = 'suspendido'; session.suspendidoHasta = mem.suspendido_hasta;
        club = conNombre({ id: mem.club_id, nombre: '' }); cache = vacio(); miembrosCache = []; marca = null;
        clearTimeout(tGuardar); await IDB.del(claveSnap()); avisar(antes, 1); return;
      }
      await subirCola();
      if (antes.clubId && antes.clubId !== mem.club_id) completo = true;

      const [{ data: cl, error: e2 }, { data: miembros, error: e3 }] = await Promise.all([
        c.from('clubes').select('*').eq('id', mem.club_id).single(),
        c.from('miembros').select('*').eq('club_id', mem.club_id),
      ]);
      if (e2) throw traducirError(e2);
      if (e3) throw traducirError(e3);
      if (vencida || !cl) throw new Error(VENCIDA);
      club = conNombre(cl);

      let cambios = 0;
      if (completo || !marca) {
        const filas = await paginar(() => c.from('registros').select('coleccion,id,data,updated_at').eq('club_id', mem.club_id).not(...SIN_LOG).order('coleccion').order('id'));
        armarCache(filas, miembros);
        cola.forEach((x) => { if (!cache[x.col]) return; if (x.op === 'put') cache[x.col].set(x.id, { ...x.data, id: x.id }); else cache[x.col].delete(x.id); });
        marca = masNueva(filas, null);
        cambios = filas.length || 1;
      } else {
        // Solo lo nuevo o cambiado desde la última vez
        const desde = new Date(new Date(marca).getTime() - MARGEN_MS).toISOString();
        const nuevas = await paginar(() => c.from('registros').select('coleccion,id,data,updated_at').eq('club_id', mem.club_id).not(...SIN_LOG).gte('updated_at', desde).order('updated_at').order('id'));
        nuevas.forEach((r) => {
          const col = colLocal(r.coleccion, r.id);
          if (!cache[col] || cola.has(col + '\u0001' + r.id)) return;
          const viejo = cache[col].get(r.id);
          if (viejo && !derivados.has(r.id)) { const { id: _, ...d } = viejo; if (JSON.stringify(d) === JSON.stringify(r.data)) return; }
          cambios++;
          cache[col].set(r.id, { ...r.data, id: r.id });
          if (r.coleccion === 'deportistas') derivados.delete(r.id);
        });
        marca = masNueva(nuevas, marca);
        // ¿Borraron algo? Si la cantidad no coincide, se comparan los ids
        const { count, error: e4 } = await c.from('registros').select('id', { count: 'exact', head: true }).eq('club_id', mem.club_id).in('coleccion', COLS_REMOTAS).not(...SIN_LOG);
        if (e4) throw traducirError(e4);
        if (vencida) throw new Error(VENCIDA); // sin sesión no se ve nada: no es que lo hayan borrado
        const locales = filasDeCache();
        if (count !== locales.length) {
          const ids = await paginar(() => c.from('registros').select('coleccion,id').eq('club_id', mem.club_id).in('coleccion', COLS_REMOTAS).not(...SIN_LOG).order('coleccion').order('id'));
          if (vencida) throw new Error(VENCIDA);
          const hay = new Set(ids.map((r) => colLocal(r.coleccion, r.id) + '\u0001' + r.id));
          locales.forEach((r) => { const k = r.coleccion + '\u0001' + r.id; if (!hay.has(k) && !cola.has(k)) { cache[r.coleccion].delete(r.id); cambios++; } });
        }
        if (JSON.stringify(miembros) !== JSON.stringify(miembrosCache)) cambios++;
        aplicarMiembros(miembros);
      }
      guardarSnap();
      avisar(antes, cambios);
      marcarAcceso();
    })().finally(() => { sincronizando = null; });
    return sincronizando;
  }
  // Última conexión, para el administrador. Como mucho una vez cada media hora
  let ultimoAcceso = 0;
  function marcarAcceso() {
    if (Date.now() - ultimoAcceso < 30 * 60e3) return;
    ultimoAcceso = Date.now();
    cliente().rpc('marcar_acceso').then(() => {}, () => {}); // sin el SQL de administración no existe: no importa
  }
  function avisar(antes, cambios) {
    emitir();
    alSincronizar.forEach((fn) => { try { fn({ cambios, cambioRol: !!antes.rol && antes.rol !== session.rol }); } catch (e) { console.error(e); } });
  }

  /* ---------------- Cola sin conexión ---------------- */
  // Sin sesión Supabase puede contestar "bien" sin haber guardado nada: se toma como que no salió
  const conVencida = (error) => error || (vencida ? new Error(VENCIDA) : null);
  const esErrorDeRed = (e) => vencida || !navigator.onLine || /fetch|network|load failed|timeout|conex/i.test((e && (e.message || e.details)) || String(e));
  function encolar(op, col, id, data) {
    cola.set(col + '\u0001' + id, { op, col, id, data: data || null });
    guardarCola();
    pintarEstado();
  }
  let subiendo = null;
  function subirCola() {
    if (subiendo) return subiendo;
    if (!cola.size || vencida || !session || !session.clubId) return Promise.resolve();
    subiendo = (async () => {
      while (cola.size) { // también lo que se agregue mientras sube
        const [k, x] = cola.entries().next().value;
        let error;
        try {
          ({ error } = x.op === 'put'
            ? await cliente().from('registros').upsert({ club_id: session.clubId, coleccion: colRemota(x.col), id: x.id, data: x.data, updated_at: new Date().toISOString() })
            : await cliente().from('registros').delete().match({ club_id: session.clubId, coleccion: colRemota(x.col), id: x.id }));
        } catch (e) { error = e; }
        error = conVencida(error);
        if (error && esErrorDeRed(error)) break; // sigue sin señal: se reintenta después
        if (error) { console.error(error); U.toast('No se pudo guardar un cambio hecho sin conexión: ' + traducirError(error).message, 'error'); }
        if (cola.get(k) === x) cola.delete(k); // si lo cambiaron mientras subía, queda para la próxima vuelta
      }
      guardarCola();
      pintarEstado();
    })().finally(() => { subiendo = null; });
    return subiendo;
  }
  // Cartelito "Sin conexión · N cambios por subir"
  function pintarEstado() {
    let el = document.getElementById('sync-estado');
    const sinRed = !navigator.onLine;
    if (!session || (!sinRed && !vencida && !cola.size)) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'sync-estado'; document.body.appendChild(el); }
    el.classList.toggle('tocar', vencida);
    el.onclick = vencida ? () => App.volverAEntrar() : null;
    el.textContent = (vencida ? 'Tu sesión venció · Tocá para entrar' : sinRed ? 'Sin conexión' : 'Subiendo cambios…') + (cola.size ? ` · ${cola.size} ${cola.size === 1 ? 'cambio' : 'cambios'} por subir` : '');
  }
  window.addEventListener('online', () => { pintarEstado(); if (session && session.clubId) sincronizar().catch((e) => console.warn(e)); });
  window.addEventListener('offline', pintarEstado);

  function traducirError(e) {
    const msg = (e && (e.message || e.error_description)) || String(e);
    if (/relation .* does not exist|Could not find the table|schema cache/i.test(msg)) {
      return new Error('La base de datos todavía no está preparada: ejecutá supabase/schema.sql en Supabase (ver README).');
    }
    if (/row-level security/i.test(msg)) return new Error(SIN_PERMISO);
    if (/Invalid login credentials/i.test(msg)) return new Error('Usuario o contraseña incorrectos.');
    if (/User already registered/i.test(msg)) return new Error('Ese usuario ya existe. Probá entrar.');
    if (/Password should be at least/i.test(msg)) return new Error('La contraseña debe tener al menos 6 caracteres.');
    if (/Email not confirmed/i.test(msg)) return new Error('Tenés que confirmar tu email antes de entrar (o desactivá la confirmación en Supabase).');
    return new Error(msg);
  }

  // Escrituras de cada fila en curso, para que cambiar() no lea antes de que terminen
  const enVuelo = new Map();
  function persistirRemoto(col, obj) {
    const k = col + '\u0001' + obj.id;
    const previo = enVuelo.get(k);
    let tarea;
    if (previo) {
      // De a una por fila y en orden: con toques seguidos (pesas) no puede quedar guardado el valor viejo.
      // El último espera en la cola del celular, así no se pierde si se cierra la app.
      const { id, ...data } = obj;
      guardarSnap(); encolar('put', col, id, data);
      tarea = previo.catch(() => {}).then(subirCola);
    } else tarea = subirFila(col, obj);
    const p = tarea.finally(() => { if (enVuelo.get(k) === p) enVuelo.delete(k); });
    enVuelo.set(k, p);
    return p;
  }
  /* Cambia una fila sobre lo que hay AHORA en Supabase, no sobre la copia del celular: dos celulares
     no se pisan y, si los dos quieren tomar lo mismo, lo consigue uno solo.
     fn(actual) → el objeto nuevo, o null para no tocar nada.
     Devuelve { ok, obj } o { ok: false, obj, motivo: 'no' | 'falta' | 'red' }. */
  async function cambiar(col, id, fn) {
    const k = col + '\u0001' + id;
    try {
      for (let vuelta = 0; vuelta < 5; vuelta++) {
        await enVuelo.get(k);
        if (!session || vencida || !navigator.onLine || cola.has(k)) return { ok: false, motivo: 'red' };
        const tabla = () => cliente().from('registros');
        const clave = { club_id: session.clubId, coleccion: colRemota(col), id };
        const { data: fila, error } = await tabla().select('data,updated_at').match(clave).maybeSingle();
        if (error) throw error;
        if (vencida) throw new Error(VENCIDA);
        if (!fila) { cache[col].delete(id); guardarSnap(); emitir(); return { ok: false, motivo: 'falta' }; }
        const actual = { ...fila.data, id };
        const nuevo = fn(actual);
        const guardarLocal = (o) => { cache[col].set(id, o); guardarSnap(); emitir(); return o; };
        if (!nuevo) return { ok: false, motivo: 'no', obj: guardarLocal(actual) };
        const { id: _, ...data } = { ...nuevo, actualizado: new Date().toISOString() };
        // Solo se escribe si nadie la cambió desde que se leyó; si no, se vuelve a mirar
        const { data: hechas, error: e2 } = await tabla().update({ data, updated_at: new Date().toISOString() }).match(clave).eq('updated_at', fila.updated_at).select('id');
        if (e2) throw e2;
        if (hechas && hechas.length) return { ok: true, obj: guardarLocal({ ...data, id }) };
      }
    } catch (e) { console.warn('cambiar', e); }
    return { ok: false, motivo: 'red' };
  }
  // Cambia solo algunos campos: se ve al instante y no pisa lo que otro celular haya cambiado en los demás
  async function parchar(col, id, patch) {
    const o = get(col, id);
    if (!o) return;
    cache[col].set(id, { ...o, ...patch }); emitir();
    const r = await cambiar(col, id, (x) => ({ ...x, ...patch }));
    if (r.motivo === 'red' && get(col, id)) put(col, { ...get(col, id), ...patch }); // sin señal: queda en la cola
  }
  async function subirFila(col, obj) {
    if (['entrenadores', 'solicitudes'].includes(col)) return;
    const { id, ...data } = obj;
    guardarSnap();
    if (cola.size || vencida || !navigator.onLine) { encolar('put', col, id, data); subirCola(); return; }
    let error;
    try { ({ error } = await cliente().from('registros').upsert({ club_id: session.clubId, coleccion: colRemota(col), id, data, updated_at: new Date().toISOString() })); } catch (e) { error = e; }
    error = conVencida(error);
    if (error && esErrorDeRed(error)) { encolar('put', col, id, data); return; }
    if (error) { console.error(error); U.toast('No se pudo guardar: ' + traducirError(error).message, 'error'); }
  }
  async function borrarRemoto(col, id) {
    guardarSnap();
    if (cola.size || vencida || !navigator.onLine) { encolar('del', col, id); subirCola(); return; }
    let error;
    try { ({ error } = await cliente().from('registros').delete().match({ club_id: session.clubId, coleccion: colRemota(col), id })); } catch (e) { error = e; }
    error = conVencida(error);
    if (error && esErrorDeRed(error)) { encolar('del', col, id); return; }
    if (error) { console.error(error); U.toast('No se pudo borrar: ' + traducirError(error).message, 'error'); }
  }

  /* ---------------- API pública ---------------- */
  async function init() {
    // Limpia restos del antiguo modo demo
    localStorage.removeItem(LS_SESION);
    localStorage.removeItem('remo-demo-v1');
    if (supabaseDisponible()) {
      const { data } = await cliente().auth.getSession();
      if (data && data.session) {
        session = { modo: 'supabase', userId: data.session.user.id, email: data.session.user.email };
        try { await cargarSupabase(); pintarEstado(); return session; }
        catch (e) { console.error(e); session = null; throw e; }
      }
    }
    return null;
  }

  async function login(usuario, pass) {
    const c = cliente();
    if (!c) throw new Error('Supabase no está configurado (js/config.js).');
    const { data, error } = await c.auth.signInWithPassword({ email: emailDe(usuario), password: pass });
    if (error) throw traducirError(error);
    vencida = false;
    session = { modo: 'supabase', userId: data.user.id, email: data.user.email };
    await cargarSupabase();
    return session;
  }

  // Cambia la contraseña del usuario que está adentro
  async function cambiarPass(nueva) {
    const c = cliente();
    if (!c) throw new Error('Supabase no está configurado.');
    if (!navigator.onLine) throw new Error('Sin conexión: probá cuando tengas señal.');
    const { error } = await c.auth.updateUser({ password: nueva });
    if (error) {
      if (/different from the old|same/i.test(error.message || '')) throw new Error('La contraseña nueva tiene que ser distinta de la actual.');
      throw traducirError(error);
    }
  }

  async function registrar({ nombre, usuario, pass, rolPedido }) {
    const c = cliente();
    if (!c) throw new Error('Supabase no está configurado (js/config.js).');
    const email = emailDe(usuario);
    let { data, error } = await c.auth.signUp({ email, password: pass, options: { data: { nombre } } });
    if (error) throw traducirError(error);
    if (!data.session) {
      const r = await c.auth.signInWithPassword({ email, password: pass });
      if (r.error) throw traducirError(r.error);
      data = r.data;
    }
    // Por ahora hay un solo club: toda cuenta nueva se suma a él (código en js/config.js)
    const rpc = await c.rpc('unirse_club', { p_codigo: CFG.CLUB_CODIGO || 'REMO01', p_nombre: nombre, p_rol: rolPedido || 'deportista' });
    if (rpc.error) throw traducirError(rpc.error);
    vencida = false;
    session = { modo: 'supabase', userId: data.user.id, email: data.user.email };
    await cargarSupabase();
    return session;
  }

  async function logout() {
    if (session && session.userId) {
      try { await subirCola(); } catch (e) { /* sin señal */ }
      if (cola.size && !confirm(`Hay ${cola.size} cambios sin subir porque no hay conexión. Si cerrás sesión se pierden. ¿Cerrar igual?`)) return false;
      clearTimeout(tGuardar); // si no, lo guardado volvía a escribirse después de salir
      await Promise.all([IDB.del(claveSnap()), IDB.del(claveCola())]);
    }
    cola = new Map(); marca = null; miembrosCache = []; derivados = new Set();
    // Solo este dispositivo: sin "local", Supabase cierra la cuenta en todos (celular y compu)
    saliendo = true;
    try { if (sb) await sb.auth.signOut({ scope: 'local' }); } finally { saliendo = false; }
    vencida = false;
    clearTimeout(tGuardar);
    session = null; club = null; cache = vacio();
    localStorage.removeItem(LS_SESION);
    pintarEstado();
    return true;
  }

  // Baja lo que cambió (completo = todo de nuevo)
  async function recargar(completo = false) {
    if (!session) return;
    await sincronizar(completo);
  }

  function all(col) { return cache[col] ? [...cache[col].values()] : []; }
  function get(col, id) { return cache[col] ? cache[col].get(id) || null : null; }
  function where(col, fn) { return all(col).filter(fn); }

  /* Permisos que el administrador le dio a este entrenador (columna miembros.permisos):
     { equipos: [ids] | null, borrar, config }. null = puede todo (admin, atletas o club sin administrador).
     Las reglas están en Logic.puede y las hace cumplir la base. */
  function misPermisos() {
    if (!session || session.rol !== 'entrenador' || Logic.manejaRoles()) return null;
    const m = miembrosCache.find((x) => x.user_id === session.userId);
    if (!m || !('permisos' in m)) return null; // la base todavía no tiene el SQL de administración
    const p = m.permisos || {};
    return { equipos: Array.isArray(p.equipos) ? p.equipos : null, borrar: p.borrar !== false, config: !!p.config };
  }
  // Corta antes de tocar nada: el formulario queda abierto con lo que se escribió
  const SIN_PERMISO = 'No tenés permiso para hacer eso. Pedíselo al administrador del club.';
  function exigir(op, col, obj) {
    if (Logic.puede(op, col, obj)) return;
    U.toast(SIN_PERMISO, 'error');
    throw new Error(SIN_PERMISO);
  }

  function put(col, obj) {
    if (!cache[col]) throw new Error('Colección desconocida: ' + col);
    exigir('put', col, obj);
    const o = { ...obj };
    if (!o.id) o.id = U.uid(col.slice(0, 3) + '_');
    if (col === 'fotos' && !String(o.id).startsWith('fot_')) o.id = 'fot_' + o.id;
    o.actualizado = new Date().toISOString();
    cache[col].set(o.id, o);
    if (col === 'deportistas') derivados.delete(o.id);
    persistirRemoto(col, o);
    emitir();
    return o;
  }
  function putMuchos(col, arr) { return arr.map((o) => put(col, o)); }
  // Guarda muchos de una vez (en tandas de 500) y avisa el avance
  async function guardarLote(col, arr, alAvanzar) {
    if (!cache[col]) throw new Error('Colección desconocida: ' + col);
    arr.forEach((o) => exigir('put', col, o));
    const ahora = new Date().toISOString();
    const os = arr.map((o) => ({ ...o, actualizado: ahora }));
    os.forEach((o) => cache[col].set(o.id, o));
    for (let i = 0; i < os.length; i += 500) {
      const filas = os.slice(i, i + 500).map(({ id, ...data }) => ({ club_id: session.clubId, coleccion: colRemota(col), id, data, updated_at: ahora }));
      const { error } = await cliente().from('registros').upsert(filas);
      if (error) throw traducirError(error);
      if (alAvanzar) alAvanzar(Math.min(i + 500, os.length), os.length);
    }
    guardarSnap();
    emitir();
    return os.length;
  }

  function del(col, id) {
    if (!cache[col]) return;
    exigir('del', col, get(col, id) || { id });
    cache[col].delete(id);
    borrarRemoto(col, id);
    emitir();
  }

  // Token de la sesión, para llamar a las funciones de Supabase (ej. Gemini)
  async function token() {
    const c = cliente();
    if (!c) return null;
    const { data } = await c.auth.getSession();
    return (data && data.session && data.session.access_token) || null;
  }

  // Pide un token nuevo cuando el servidor no aceptó el que había. null si ya no hay sesión
  async function renovarToken() {
    const c = cliente();
    if (!c || vencida) return null;
    const { data, error } = await c.auth.refreshSession();
    // Rechazada por el servidor (no por falta de señal): hay que volver a entrar aunque el token viejo todavía no haya vencido
    if (error && [400, 401, 403].includes(error.status) && session) { vencida = true; pintarEstado(); }
    return (data && data.session && data.session.access_token) || null;
  }
  // Vuelve a entrar con la misma cuenta, sin perder lo que quedó sin subir
  async function reentrar(pass) {
    const { error } = await cliente().auth.signInWithPassword({ email: session.email, password: pass });
    if (error) throw traducirError(error);
    vencida = false; pintarEstado();
    await sincronizar();
  }

  async function aprobarSolicitud(userId, rol, equipoId) {
    const sol = get('solicitudes', userId);
    if (!sol) return;
    const { error } = await cliente().from('miembros').update({ rol }).match({ club_id: session.clubId, user_id: userId });
    if (error) throw traducirError(error);
    cache.solicitudes.delete(userId);
    if (rol === 'entrenador') {
      cache.entrenadores.set(userId, { id: userId, nombre: sol.nombre, email: sol.email });
      emitir();
    } else {
      put('deportistas', { id: userId, nombre: sol.nombre, equipoId: equipoId || null, equipos: equipoId ? [equipoId] : [], sexo: '', alta: U.hoy() });
    }
  }
  // Cambia el rol de un miembro. Los datos del atleta no se borran: si pasa a entrenador, su ficha queda
  // como antiguo remero, y si vuelve a ser atleta se la reactiva.
  async function cambiarRol(userId, rol) {
    const m = miembrosCache.find((x) => x.user_id === userId);
    if (!m) throw new Error('Esa persona ya no está en el club.');
    if (!navigator.onLine) throw new Error('Sin conexión: probá cuando tengas señal.');
    if (m.rol === rol) return;
    const { data, error } = await cliente().from('miembros').update({ rol }).match({ club_id: session.clubId, user_id: userId }).select('user_id');
    if (error) throw traducirError(error);
    // Si la base no lo permite, Supabase contesta "bien" pero sin ninguna fila cambiada
    if (!data || !data.length) throw new Error('La base no aceptó el cambio de rol.');
    const f = derivados.has(userId) ? null : cache.deportistas.get(userId);
    miembrosCache = miembrosCache.map((x) => (x.user_id === userId ? { ...x, rol } : x));
    aplicarMiembros(miembrosCache);
    if (rol === 'entrenador' && f && !f.retirado) put('deportistas', { ...f, retirado: true, retiroFecha: U.hoy(), retiroMotivo: 'Pasó a entrenador', retiroNota: '', retiroPorRol: true });
    if (rol === 'deportista' && f && f.retiroPorRol) { const { retirado, retiroFecha, retiroMotivo, retiroNota, retiroPorRol, ...resto } = f; put('deportistas', resto); }
    if (rol === 'deportista' && !f) put('deportistas', { id: userId, nombre: m.nombre, equipoId: null, equipos: [], sexo: '', alta: U.hoy() });
    guardarSnap();
    emitir();
  }
  // Permisos y suspensión (solo el administrador)
  async function cambiarMiembro(userId, patch) {
    const { data, error } = await cliente().from('miembros').update(patch).match({ club_id: session.clubId, user_id: userId }).select('user_id');
    if (error) throw error;
    if (!data || !data.length) throw new Error('La base no aceptó el cambio.');
    aplicarMiembros(miembrosCache.map((x) => (x.user_id === userId ? { ...x, ...patch } : x)));
    guardarSnap(); emitir();
  }
  // Llama a una función de Supabase con la sesión de esta persona
  async function funcion(nombre, cuerpo) {
    const pedir = (t) => fetch(`${(CFG.SUPABASE_URL || '').replace(/\/$/, '')}/functions/v1/${nombre}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}`, apikey: CFG.SUPABASE_KEY }, body: JSON.stringify(cuerpo),
    });
    let res;
    try {
      const t = await token();
      if (!t) throw new Error(VENCIDA);
      res = await pedir(t);
      if (res.status === 401) { const n = await renovarToken(); if (n) res = await pedir(n); }
    } catch (e) { throw e.message === VENCIDA ? e : new Error(navigator.onLine ? `No se pudo usar la función "${nombre}". Fijate si está instalada en Supabase.` : 'Sin conexión: probá cuando tengas señal.'); }
    const r = await res.json().catch(() => ({}));
    if (res.status === 404 && !r.error) throw new Error(`Falta instalar la función "${nombre}" en Supabase (ver README → Administrador).`);
    if (!res.ok) throw new Error(r.error || r.message || 'No se pudo completar.');
    return r;
  }
  async function rechazarSolicitud(userId) {
    const { error } = await cliente().from('miembros').delete().match({ club_id: session.clubId, user_id: userId });
    if (error) throw traducirError(error);
    cache.solicitudes.delete(userId);
    emitir();
  }
  async function quitarMiembro(userId) {
    if (cache.deportistas.has(userId) && !Logic.puede('del', 'deportistas', get('deportistas', userId))) throw new Error(SIN_PERMISO);
    const { error } = await cliente().from('miembros').delete().match({ club_id: session.clubId, user_id: userId });
    if (error) throw traducirError(error);
    cache.entrenadores.delete(userId);
    if (cache.deportistas.has(userId)) del('deportistas', userId);
    emitir();
  }


  return {
    init, login, registrar, cambiarPass, logout, recargar,
    all, get, where, put, cambiar, parchar, putMuchos, guardarLote, del,
    token, renovarToken, reentrar, aprobarSolicitud, rechazarSolicitud, quitarMiembro, cambiarRol, cambiarMiembro, misPermisos, funcion, emailDe,
    // Tablas de administración (ver js/admin.js)
    tabla: (n) => cliente().from(n),
    supabaseDisponible,
    // Archivos en Supabase Storage (ver js/ejemplos.js)
    deposito: (nombre) => cliente().storage.from(nombre),
    depositoInfo: (nombre) => cliente().storage.getBucket(nombre),
    // Mail con el que entra cada miembro (los usuarios creados a mano tienen usuario@remo.local)
    email: (userId) => ((miembrosCache.find((m) => m.user_id === userId) || {}).email || ''),
    miembros: () => miembrosCache.map((m) => ({ id: m.user_id, nombre: (cache.deportistas.get(m.user_id) || {}).nombre || m.nombre, email: m.email || '', rol: m.rol, rolPedido: m.rol_pedido, permisos: m.permisos || null, suspendidoHasta: m.suspendido_hasta || null })),
    emailAdmin: () => emailDe(CFG.ADMIN || 'admin'),
    tieneCuenta: (userId) => miembrosCache.some((m) => m.user_id === userId),
    // Deportistas que se crearon su propia cuenta hace poco (no las cuentas usuario@remo.local que arma el entrenador)
    nuevosUsuarios: (dias = 30) => {
      const desde = new Date(Date.now() - dias * 864e5).toISOString();
      return miembrosCache.filter((m) => m.rol === 'deportista' && m.created_at && m.created_at >= desde && !(m.email || '').toLowerCase().endsWith('@remo.local'))
        .map((m) => ({ id: m.user_id, nombre: m.nombre, email: m.email, fecha: m.created_at, ficha: cache.deportistas.get(m.user_id) }))
        .filter((x) => x.ficha && !x.ficha.revisado && !x.ficha.retirado)
        .sort((a, b) => b.fecha.localeCompare(a.fecha));
    },
    onChange: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
    onSync: (fn) => { alSincronizar.add(fn); return () => alSincronizar.delete(fn); },
    get pendientes() { return cola.size; },
    // Copia de seguridad: todo lo del club tal como está guardado
    copia: () => ({ app: 'REMO', version: 1, fecha: new Date().toISOString(), club: club && { id: club.id, nombre: club.nombre, codigo: club.codigo },
      miembros: miembrosCache.map(({ user_id, rol, nombre, email, created_at }) => ({ user_id, rol, nombre, email, created_at })), registros: filasDeCache() }),
    get session() { return session; },
    get club() { return club; },
  };
})();
