/* ============================================================
   REMO · Registro de lo que hace la IA
   ------------------------------------------------------------
   Cada lectura (de un celular o de la función "gemini" de Supabase)
   deja una fila con sus pasos: qué fotos mandó, a qué modelo, cuánto
   tardó, qué contestó y qué falló. El administrador la ve en vivo en
   Administración → IA. Se guarda 7 días.
   Va en "registros" como resultado con id "fot_log_…" (así alcanza con
   los permisos actuales) y no se baja a los celulares (js/store.js).
   Anotar nunca puede hacer fallar la lectura de la foto.
   Fila: { v, deportistaId, origen: 'app' | 'servidor', quien, inicio, visto, fin,
           estado: 'leyendo' | 'ok' | 'parcial' | 'sigue' | 'error',
           items: [{ id, dep, titulo, n, res }], pasos: [{ t, txt, ms, mal }],
           modelo, tokens, respuesta }
   ============================================================ */
const ProcesoIA = (() => {
  const DIAS = 7, MAX_PASOS = 80, MAX_RESPUESTA = 4000;
  const ahora = () => new Date().toISOString();

  // Empieza una lectura. l = fotos que se mandan
  function abrir(l) {
    const s = DB.session || {}, id = 'fot_log_' + U.uid('');
    const d = {
      v: 1, deportistaId: s.userId, origen: 'app', quien: s.nombre || '', inicio: ahora(), visto: ahora(), fin: null, estado: 'leyendo',
      items: l.map((f) => ({ id: f.id, dep: f.deportistaId, titulo: f.titulo || '', n: (f.fotos || []).length, res: '' })), pasos: [],
    };
    const fila = () => ({ club_id: s.clubId, coleccion: 'resultados', id, data: d, updated_at: ahora() });
    // De a una escritura por vez: si se juntan varios pasos, sale solo la última versión
    let sucio = false, subiendo = false;
    async function subir() {
      sucio = true;
      if (subiendo) return;
      subiendo = true;
      while (sucio) {
        sucio = false;
        try { await DB.tabla('registros').upsert(fila()); } catch (e) { console.warn('Registro de la IA', e); }
      }
      subiendo = false;
    }
    const paso = (txt, x = {}) => {
      if (d.fin) return;
      if (x.modelo) d.modelo = x.modelo;
      if (x.tokens) d.tokens = (d.tokens || 0) + x.tokens;
      if (x.respuesta) d.respuesta = String(x.respuesta).slice(0, MAX_RESPUESTA);
      if (d.pasos.length < MAX_PASOS) d.pasos.push({ t: ahora(), txt: String(txt).slice(0, 400), ...(x.ms != null ? { ms: Math.round(x.ms) } : {}), ...(x.mal ? { mal: true } : {}) });
      d.visto = ahora(); subir();
    };
    limpiar(s.clubId);
    paso(`Empieza la lectura: ${l.length === 1 ? '1 trabajo' : `${l.length} trabajos`}, ${d.items.reduce((n, x) => n + x.n, 0)} foto(s)`);
    return {
      paso,
      latir: () => { if (!d.fin) { d.visto = ahora(); subir(); } },
      resultado: (idFoto, res) => { const x = d.items.find((y) => y.id === idFoto); if (x) x.res = res; },
      cerrar: (estado, txt) => { if (d.fin) return; if (txt) paso(txt, { mal: estado === 'error' }); d.estado = estado; d.fin = d.visto = ahora(); subir(); },
    };
  }
  // Borra lo de más de 7 días (cada uno puede borrar lo suyo; el entrenador, todo). Una vez por día
  let limpio = 0;
  function limpiar(club) {
    if (!club || Date.now() - limpio < 864e5) return;
    limpio = Date.now();
    DB.tabla('registros').delete().eq('club_id', club).eq('coleccion', 'resultados').like('id', 'fot_log_%').lt('updated_at', new Date(Date.now() - DIAS * 864e5).toISOString()).then(() => {}, () => {});
  }
  const consulta = (n) => DB.tabla('registros').select('id,data').eq('club_id', DB.session.clubId).eq('coleccion', 'resultados').like('id', 'fot_log_%').order('data->>inicio', { ascending: false }).limit(n);
  // Sin noticias hace más de 5 minutos: se cerró la app (o Supabase cortó la función) a mitad de camino
  const cortada = (d) => !d.fin && Date.now() - Date.parse(d.visto) > 5 * 60e3;

  return { abrir, limpiar, consulta, cortada, DIAS };
})();
