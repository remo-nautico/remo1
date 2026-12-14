/* ============================================================
   REMO · Datos y sesión
   ------------------------------------------------------------
   Dos modos con la misma interfaz:
   - demo:     todo vive en localStorage de este navegador.
   - supabase: cuentas reales. Cada dato del club es una fila de la
               tabla `registros` (club_id, coleccion, id, data jsonb).
   La app lee todo de una caché en memoria (DB.all / DB.get) y
   escribe con DB.put / DB.del, que actualizan la caché al instante
   y guardan en segundo plano.
   ============================================================ */
const DB = (() => {
  const CFG = window.REMO_CONFIG || {};
  const LS_DEMO = 'remo-demo-v1';
  const LS_SESION = 'remo-sesion-v1';
  const COLECCIONES = ['equipos', 'deportistas', 'plantillas', 'entrenos', 'asistencia', 'resultados', 'eventos',
    'barcos', 'remos', 'incidencias', 'tripulaciones', 'entrenadores', 'solicitudes'];

  let sb = null;
  let session = null;   // { modo, userId, nombre, rol, clubId }
  let club = null;      // { id, nombre, codigo, gemini_key }
  let cache = {};
  const listeners = new Set();

  const vacio = () => Object.fromEntries(COLECCIONES.map((c) => [c, new Map()]));

  function supabaseDisponible() {
    return !!(CFG.SUPABASE_URL && CFG.SUPABASE_KEY && window.supabase && window.supabase.createClient);
  }
  function cliente() {
    if (!sb && supabaseDisponible()) sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_KEY);
    return sb;
  }
  function emailDe(usuario) {
    const u = String(usuario || '').trim().toLowerCase();
    return u.includes('@') ? u : `${u.replace(/\s+/g, '.')}@${CFG.DOMINIO_INTERNO || 'remo.local'}`;
  }
  function emitir() { listeners.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } }); }

  /* ---------------- Demo ---------------- */
  function cargarDemo() {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(LS_DEMO) || 'null'); } catch (e) { raw = null; }
    if (!raw || raw.version !== Seed.VERSION) {
      raw = Seed.generar();
      localStorage.setItem(LS_DEMO, JSON.stringify(raw));
    }
    club = raw.club;
    cache = vacio();
    Object.entries(raw.cols).forEach(([c, arr]) => { if (cache[c]) arr.forEach((r) => cache[c].set(r.id, r)); });
  }
  let guardadoPend = null;
  function guardarDemo() {
    clearTimeout(guardadoPend);
    guardadoPend = setTimeout(() => {
      const cols = {};
      Object.entries(cache).forEach(([c, m]) => { cols[c] = [...m.values()]; });
      try { localStorage.setItem(LS_DEMO, JSON.stringify({ version: Seed.VERSION, club, cols })); }
      catch (e) { U.toast('No se pudo guardar en este navegador (almacenamiento lleno).', 'error'); }
    }, 150);
  }

  /* ---------------- Supabase ---------------- */
  async function cargarSupabase() {
    const c = cliente();
    const { data: mem, error: e1 } = await c.from('miembros').select('*').eq('user_id', session.userId).maybeSingle();
    if (e1) throw traducirError(e1);
    if (!mem) throw new Error('Tu usuario no pertenece a ningún club todavía.');
    session.clubId = mem.club_id;
    session.rol = mem.rol;
    session.nombre = mem.nombre;
    cache = vacio();
    if (mem.rol === 'pendiente') { club = { id: mem.club_id, nombre: '' }; return; }

    const [{ data: cl, error: e2 }, { data: miembros, error: e3 }] = await Promise.all([
      c.from('clubes').select('*').eq('id', mem.club_id).single(),
      c.from('miembros').select('*').eq('club_id', mem.club_id),
    ]);
    if (e2) throw traducirError(e2);
    if (e3) throw traducirError(e3);
    club = cl;

    // Registros: se piden por páginas de 1000
    let desde = 0;
    for (;;) {
      const { data, error } = await c.from('registros').select('coleccion,id,data').eq('club_id', mem.club_id).range(desde, desde + 999);
      if (error) throw traducirError(error);
      data.forEach((r) => { if (cache[r.coleccion]) cache[r.coleccion].set(r.id, { ...r.data, id: r.id }); });
      if (data.length < 1000) break;
      desde += 1000;
    }
    // Entrenadores y solicitudes salen de la tabla de miembros
    miembros.forEach((m) => {
      if (m.rol === 'entrenador') cache.entrenadores.set(m.user_id, { id: m.user_id, nombre: m.nombre, email: m.email });
      if (m.rol === 'pendiente') cache.solicitudes.set(m.user_id, { id: m.user_id, nombre: m.nombre, email: m.email, rolPedido: m.rol_pedido || 'deportista', fecha: (m.created_at || '').slice(0, 10) });
      if (m.rol === 'deportista' && !cache.deportistas.has(m.user_id)) cache.deportistas.set(m.user_id, { id: m.user_id, nombre: m.nombre, equipoId: null });
    });
  }

  function traducirError(e) {
    const msg = (e && (e.message || e.error_description)) || String(e);
    if (/relation .* does not exist|Could not find the table|schema cache/i.test(msg)) {
      return new Error('La base de datos todavía no está preparada: ejecutá supabase/schema.sql en Supabase (ver README).');
    }
    if (/Invalid login credentials/i.test(msg)) return new Error('Usuario o contraseña incorrectos.');
    if (/User already registered/i.test(msg)) return new Error('Ese usuario ya existe. Probá entrar.');
    if (/Password should be at least/i.test(msg)) return new Error('La contraseña debe tener al menos 6 caracteres.');
    if (/Email not confirmed/i.test(msg)) return new Error('Tenés que confirmar tu email antes de entrar (o desactivá la confirmación en Supabase).');
    return new Error(msg);
  }

  async function persistirRemoto(col, obj) {
    if (['entrenadores', 'solicitudes'].includes(col)) return;
    const { id, ...data } = obj;
    const { error } = await cliente().from('registros').upsert({ club_id: session.clubId, coleccion: col, id, data, updated_at: new Date().toISOString() });
    if (error) { console.error(error); U.toast('No se pudo guardar: ' + traducirError(error).message, 'error'); }
  }
  async function borrarRemoto(col, id) {
    const { error } = await cliente().from('registros').delete().match({ club_id: session.clubId, coleccion: col, id });
    if (error) { console.error(error); U.toast('No se pudo borrar: ' + traducirError(error).message, 'error'); }
  }

  /* ---------------- API pública ---------------- */
  async function init() {
    let guardada = null;
    try { guardada = JSON.parse(localStorage.getItem(LS_SESION) || 'null'); } catch (e) { guardada = null; }
    if (guardada && guardada.modo === 'demo') {
      cargarDemo();
      const existe = guardada.rol === 'entrenador' ? cache.entrenadores.get(guardada.userId) : cache.deportistas.get(guardada.userId);
      if (existe) { session = { ...guardada, nombre: existe.nombre }; return session; }
      localStorage.removeItem(LS_SESION);
      return null;
    }
    if (supabaseDisponible()) {
      const { data } = await cliente().auth.getSession();
      if (data && data.session) {
        session = { modo: 'supabase', userId: data.session.user.id };
        try { await cargarSupabase(); return session; }
        catch (e) { console.error(e); session = null; throw e; }
      }
    }
    return null;
  }

  function loginDemo(rol, userId) {
    cargarDemo();
    const u = rol === 'entrenador' ? cache.entrenadores.get(userId) : cache.deportistas.get(userId);
    session = { modo: 'demo', userId, rol, nombre: u ? u.nombre : 'Demo', clubId: club.id };
    localStorage.setItem(LS_SESION, JSON.stringify(session));
    return session;
  }

  function demoUsuarios() {
    cargarDemo();
    return { entrenadores: [...cache.entrenadores.values()], deportistas: [...cache.deportistas.values()], equipos: [...cache.equipos.values()] };
  }

  async function login(usuario, pass) {
    const c = cliente();
    if (!c) throw new Error('Supabase no está configurado (js/config.js).');
    const { data, error } = await c.auth.signInWithPassword({ email: emailDe(usuario), password: pass });
    if (error) throw traducirError(error);
    session = { modo: 'supabase', userId: data.user.id };
    await cargarSupabase();
    return session;
  }

  async function registrar({ nombre, usuario, pass, accion, nombreClub, codigo, rolPedido }) {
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
    const rpc = accion === 'crear'
      ? await c.rpc('crear_club', { p_nombre_club: nombreClub, p_nombre: nombre })
      : await c.rpc('unirse_club', { p_codigo: String(codigo || '').trim().toUpperCase(), p_nombre: nombre, p_rol: rolPedido || 'deportista' });
    if (rpc.error) throw traducirError(rpc.error);
    session = { modo: 'supabase', userId: data.user.id };
    await cargarSupabase();
    return session;
  }

  async function logout() {
    if (session && session.modo === 'supabase' && sb) await sb.auth.signOut();
    session = null; club = null; cache = vacio();
    localStorage.removeItem(LS_SESION);
  }

  async function recargar() {
    if (!session) return;
    if (session.modo === 'supabase') await cargarSupabase();
    emitir();
  }

  function all(col) { return cache[col] ? [...cache[col].values()] : []; }
  function get(col, id) { return cache[col] ? cache[col].get(id) || null : null; }
  function where(col, fn) { return all(col).filter(fn); }

  function put(col, obj) {
    if (!cache[col]) throw new Error('Colección desconocida: ' + col);
    const o = { ...obj };
    if (!o.id) o.id = U.uid(col.slice(0, 3) + '_');
    o.actualizado = new Date().toISOString();
    cache[col].set(o.id, o);
    if (session.modo === 'demo') guardarDemo(); else persistirRemoto(col, o);
    emitir();
    return o;
  }
  function putMuchos(col, arr) { return arr.map((o) => put(col, o)); }

  function del(col, id) {
    if (!cache[col]) return;
    cache[col].delete(id);
    if (session.modo === 'demo') guardarDemo(); else borrarRemoto(col, id);
    emitir();
  }

  async function guardarClub(patch) {
    club = { ...club, ...patch };
    if (session.modo === 'demo') { guardarDemo(); return; }
    const { error } = await cliente().from('clubes').update(patch).eq('id', club.id);
    if (error) throw traducirError(error);
  }

  async function aprobarSolicitud(userId, rol, equipoId) {
    const sol = get('solicitudes', userId);
    if (!sol) return;
    if (session.modo === 'supabase') {
      const { error } = await cliente().from('miembros').update({ rol }).match({ club_id: session.clubId, user_id: userId });
      if (error) throw traducirError(error);
    }
    cache.solicitudes.delete(userId);
    if (session.modo === 'demo') guardarDemo();
    if (rol === 'entrenador') {
      cache.entrenadores.set(userId, { id: userId, nombre: sol.nombre, email: sol.email });
      if (session.modo === 'demo') guardarDemo();
      emitir();
    } else {
      put('deportistas', { id: userId, nombre: sol.nombre, equipoId: equipoId || null, sexo: '', alta: U.hoy() });
    }
  }
  async function rechazarSolicitud(userId) {
    if (session.modo === 'supabase') {
      const { error } = await cliente().from('miembros').delete().match({ club_id: session.clubId, user_id: userId });
      if (error) throw traducirError(error);
    }
    cache.solicitudes.delete(userId);
    if (session.modo === 'demo') guardarDemo();
    emitir();
  }
  async function quitarMiembro(userId) {
    if (session.modo === 'supabase') {
      const { error } = await cliente().from('miembros').delete().match({ club_id: session.clubId, user_id: userId });
      if (error) throw traducirError(error);
    }
    cache.entrenadores.delete(userId);
    if (cache.deportistas.has(userId)) del('deportistas', userId);
    if (session.modo === 'demo') guardarDemo();
    emitir();
  }

  function resetDemo() { localStorage.removeItem(LS_DEMO); cargarDemo(); emitir(); }

  return {
    init, login, loginDemo, demoUsuarios, registrar, logout, recargar,
    all, get, where, put, putMuchos, del,
    guardarClub, aprobarSolicitud, rechazarSolicitud, quitarMiembro, resetDemo,
    supabaseDisponible,
    onChange: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
    get session() { return session; },
    get club() { return club; },
  };
})();
