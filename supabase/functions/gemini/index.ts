// ============================================================
// REMO · Función "gemini" (Supabase Edge Function)
// ------------------------------------------------------------
// Lee las fotos de la pantalla del ergómetro / cuenta remadas con
// Google Gemini SIN que la clave llegue nunca al navegador.
//
//  - La clave se guarda como secreto de Supabase: GEMINI_API_KEY
//    (Edge Functions → Secrets). Ningún usuario la puede ver.
//  - Con { "fila": true } lee sola las fotos que esperan en la fila,
//    sin ningún celular abierto. La llama un Cron de Supabase cada minuto.
//  - Lo demás solo responde a miembros aprobados del club (entrenador o
//    deportista), con su sesión iniciada.
//
// Cómo instalarla: ver README.md → "Foto + IA (Gemini)".
// ============================================================
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const MAX_BYTES = 12 * 1024 * 1024; // 6 fotos reducidas entran de sobra

// ============================================================
// Lectura automática de la fila de fotos (sin celulares)
// Mismas reglas que js/fotos.js: de a 3 imágenes por pedido, o las que haya
// a los 15 minutos. Si falla, espera 1 hora y prueba de nuevo.
// PROMPT, ESQUEMA y normalizar son copia de js/gemini.js: cambiar los dos.
// ============================================================
// deno-lint-ignore no-explicit-any
type Obj = Record<string, any>;
const MODELOS = ['gemini-3.8-flash', 'gemini-flash-latest', 'gemini-2.5-flash', 'gemini-flash-lite-latest', 'gemini-2.5-flash-lite'];
const POR_PEDIDO = 3, ESPERA_GRUPO_MIN = 15, LEYENDO_VENCE_MIN = 5, REINTENTO_MIN = 60, MAX_ILEGIBLE = 2;
const TOPE_PEDIDO_MS = 90_000, TOPE_TOTAL_MS = 125_000; // Supabase corta la función a los 150 segundos
const ahora = () => new Date().toISOString();
const enUnaHora = () => new Date(Date.now() + REINTENTO_MIN * 60e3).toISOString();

const PROMPT = `Sos un asistente de un club de remo. Te paso una o más fotos de:
- la pantalla de un ergómetro de remo (monitor PM5 de Concept2, RP3, WaterRower u otro), o
- la pantalla de un cuenta remadas / medidor de a bordo (NK SpeedCoach, CoxBox, Garmin, reloj) usado en el agua.
Devolvé los entrenamientos que veas siguiendo el esquema JSON pedido.
Reglas:
- "medio": "ergo" si es un ergómetro, "agua" si es un medidor de bote.
- Si varias fotos son del MISMO entrenamiento (ej: resumen + pantalla de intervalos/parciales), unilas en UNA sola sesión.
- Si son entrenamientos DISTINTOS, devolvé una sesión por cada uno.
- "descripcion": texto corto del trabajo, ej "8x500m", "4x10:00", "2000m", "60:00".
- Tiempos siempre como texto "m:ss.d" o "h:mm:ss" (ej "1:47.6", "7:14.8", "1:00:00.0").
- "parcial" es el promedio /500m. "spm" son paladas por minuto (s/m o SPM). "ppm" es el pulso (corazón) si aparece.
- En "series" va un elemento por cada intervalo o parcial, en orden, con sus metros, tiempo, parcial, spm, ppm y vatios.
  En un PM5 la primera fila de la tabla es el total o promedio de la sesión: NO la repitas como serie.
- El trabajo puede ser DE CORRIDO (una sola pieza sin descansos, con parciales) y no por intervalos. En ese caso el monitor muestra una columna ACUMULADA: el tiempo (5:00, 10:00, 15:00…) o los metros (500, 1000, 1500…). Poné en cada serie lo de ESE parcial, no lo acumulado: si dice 10:00 y el parcial anterior dice 5:00, su tiempo es "5:00.0". La "descripcion" es el total de la pieza, ej "35:00" o "5000m", sin "x".
- Si un dato no se ve, poné null. No inventes datos.`;

const T = (t: string) => ({ type: t, nullable: true });
const ESQUEMA = {
  type: 'OBJECT',
  properties: {
    sesiones: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          medio: T('STRING'), fecha: T('STRING'), descripcion: T('STRING'),
          metros: T('NUMBER'), tiempo: T('STRING'), parcial: T('STRING'),
          spm: T('NUMBER'), ppm: T('NUMBER'), vatios: T('NUMBER'),
          series: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: { metros: T('NUMBER'), tiempo: T('STRING'), parcial: T('STRING'), spm: T('NUMBER'), ppm: T('NUMBER'), vatios: T('NUMBER') },
            },
          },
        },
      },
    },
  },
  required: ['sesiones'],
};

const PROMPT_LOTE = `Las fotos son de VARIOS deportistas distintos. Antes de las fotos de cada trabajo va su código (F1, F2…).
Respondé un elemento en "fotos" por cada código, con sus "sesiones" (mismas reglas). No mezcles datos de códigos distintos.
Si no podés leer un trabajo, poné "sesiones": [] para ese código.`;
const ESQUEMA_LOTE = { type: 'OBJECT', properties: { fotos: { type: 'ARRAY', items: { type: 'OBJECT', properties: { codigo: { type: 'STRING' }, sesiones: ESQUEMA.properties.sesiones } } } }, required: ['fotos'] };

function segundos(v: unknown): number | null {
  if (v == null || v === '') return null;
  const l = String(v).trim().replace(',', '.').replace(/[’'′]/g, ':').replace(/[^\d:.]/g, '');
  const p = l.split(':').map(Number);
  return !l || p.some(isNaN) ? null : p.reduce((t, x) => t * 60 + x, 0);
}
function normalizar(s: Obj) {
  const una = (x: Obj) => {
    const metros = x.metros != null ? Number(x.metros) : null, parcial = segundos(x.parcial);
    let tiempo = segundos(x.tiempo);
    if (!tiempo && metros && parcial) tiempo = +((parcial * metros) / 500).toFixed(1);
    return { metros, tiempo, spm: x.spm ?? null, ppm: x.ppm ?? null };
  };
  let series = (s.series || []).map(una).filter((x: Obj) => x.metros || x.tiempo);
  if (!series.length) series = [una(s)].filter((x) => x.metros || x.tiempo);
  return { medio: s.medio === 'agua' ? 'agua' : 'ergo', fecha: /^\d{4}-\d{2}-\d{2}$/.test(s.fecha || '') ? s.fecha : null, descripcion: String(s.descripcion || '').trim(), series };
}

// Falla que no es culpa de la foto (cuota, demanda, conexión): se reintenta cada hora, sin límite
class Pasajera extends Error {}

async function pedirAGemini(clave: string, grupo: Obj[], uso: (f: (x: Obj) => void) => void) {
  const parts: Obj[] = [{ text: PROMPT + '\n\n' + PROMPT_LOTE }];
  grupo.forEach((f, i) => {
    const l = f.fotos.slice(0, POR_PEDIDO);
    parts.push({ text: `Trabajo F${i + 1} (${l.length === 1 ? '1 foto' : l.length + ' fotos'}):` });
    l.forEach((u: string) => parts.push({ inline_data: { mime_type: (/^data:([^;,]+)/.exec(u) || [])[1] || 'image/jpeg', data: u.slice(u.indexOf(',') + 1) } }));
  });
  const fin = Date.now() + TOPE_TOTAL_MS;
  const fallas: string[] = [];
  let sinCuota = true;
  for (const modelo of MODELOS) {
    const queda = Math.min(TOPE_PEDIDO_MS, fin - Date.now());
    if (queda < 10_000) break;
    const generationConfig: Obj = { responseMimeType: 'application/json', responseSchema: ESQUEMA_LOTE };
    if (/gemini-3/.test(modelo)) generationConfig.thinkingConfig = { thinkingLevel: 'low' };
    let res: Response, j: Obj;
    try {
      res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
        method: 'POST', signal: AbortSignal.timeout(queda),
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': clave },
        body: JSON.stringify({ contents: [{ parts }], generationConfig }),
      });
      j = await res.json();
    } catch { sinCuota = false; fallas.push(`${modelo}: no respondió`); continue; }
    if (res.ok) {
      const real = String(j.modelVersion || modelo).replace(/^models\//, '');
      uso((u) => { u.alias[modelo] = real; const c = u.usos.club ||= {}; c[real] = (c[real] || 0) + 1; if (u.agotados.club) delete u.agotados.club[real]; });
      const t = (j.candidates?.[0]?.content?.parts || []).map((p: Obj) => p.text || '').join('');
      let obj: Obj;
      try { obj = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); } catch { throw new Error('la IA no devolvió datos legibles.'); }
      const out: Obj = {};
      for (const x of Array.isArray(obj.fotos) ? obj.fotos : []) out[String(x.codigo || '').trim().toUpperCase()] = (x.sesiones || []).map(normalizar).filter((s: Obj) => s.series.length);
      return out;
    }
    fallas.push(`${modelo}: ${res.status}`);
    if (res.status === 429) {
      const v = (j.error?.details || []).flatMap((d: Obj) => d.violations || []).find((x: Obj) => /PerDay/i.test(x.quotaId || '') && /request/i.test(`${x.quotaId} ${x.quotaMetric}`));
      if (v) uso((u) => {
        const m = String(v.quotaDimensions?.model || u.alias[modelo] || modelo).replace(/^models\//, '');
        u.alias[modelo] = m; (u.agotados.club ||= {})[m] = true;
        if (v.quotaValue != null && Number.isFinite(Number(v.quotaValue))) (u.topes.club ||= {})[m] = { n: Number(v.quotaValue), cuando: ahora() };
      });
    } else sinCuota = false;
  }
  throw new Pasajera(`${sinCuota ? 'se terminó la cuota gratis de la IA por ahora.' : 'la IA no respondió.'} [${fallas.join(' · ')}]`);
}

async function leerFila(clave: string) {
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
  const tabla = () => sb.from('registros');
  const donde = (club: string, id: string) => ({ club_id: club, coleccion: 'resultados', id });
  // Cambia una fila solo si nadie la tocó desde que se leyó: nunca se lee dos veces la misma foto
  async function cambiar(club: string, id: string, fn: (x: Obj) => Obj | null): Promise<Obj | null> {
    for (let i = 0; i < 5; i++) {
      const { data: fila, error } = await tabla().select('data,updated_at').match(donde(club, id)).maybeSingle();
      if (error) throw error;
      const nuevo = fila && fn(fila.data as Obj);
      if (!nuevo) return null;
      const data = { ...nuevo, actualizado: ahora() };
      const { data: ok, error: e2 } = await tabla().update({ data, updated_at: ahora() }).match(donde(club, id)).eq('updated_at', fila.updated_at).select('id');
      if (e2) throw e2;
      if (ok?.length) return { ...data, id };
    }
    return null;
  }
  const ocupada = (x: Obj) => !!x.leyendo && Date.now() - Date.parse(x.leyendo) < LEYENDO_VENCE_MIN * 60e3;
  const enEspera = (x: Obj) => !!x.esperaIA && Date.parse(x.esperaIA) > Date.now();

  const { data: clubes, error } = await sb.from('clubes').select('id');
  if (error) throw error;
  await Promise.all((clubes || []).map(async ({ id: club }) => {
    // Contador de pedidos y señal de vida: la app sabe así que el servidor está leyendo solo
    const idUso = 'fot_uso_servidor';
    const dia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    const { data: fu } = await tabla().select('data').match(donde(club, idUso)).maybeSingle();
    const u: Obj = { topes: {}, alias: {}, ...((fu?.data as Obj) || {}) };
    if (u.dia !== dia) { u.dia = dia; u.usos = {}; u.agotados = {}; }
    let guardarUso = !u.visto || Date.now() - Date.parse(u.visto) > 9 * 60e3;
    const uso = (f: (x: Obj) => void) => { f(u); guardarUso = true; };
    const anotarUso = async () => {
      if (!guardarUso) return;
      u.visto = u.actualizado = ahora(); guardarUso = false;
      const { error: e } = await tabla().upsert({ ...donde(club, idUso), data: u, updated_at: ahora() });
      if (e) console.error('uso', e);
    };
    await anotarUso();

    // Primero sin las imágenes, que pesan; después se bajan solo las que tocan
    const { data: livianas, error: e1 } = await tabla().select('id,creado:data->>creado,leyendo:data->>leyendo,esperaIA:data->>esperaIA,lectura:data->lectura->>cuando')
      .eq('club_id', club).eq('coleccion', 'resultados').like('id', 'fot_%').eq('data->>cola', 'true').order('data->>creado', { ascending: true }).limit(200);
    if (e1) throw e1;
    const listas = ((livianas || []) as Obj[]).filter((x) => !String(x.id).startsWith('fot_uso_') && !x.lectura && !ocupada(x) && !enEspera(x));
    if (!listas.length) return;
    const { data: filas, error: e2 } = await tabla().select('id,data').eq('club_id', club).eq('coleccion', 'resultados').in('id', listas.slice(0, POR_PEDIDO).map((x) => x.id));
    if (e2) throw e2;
    const orden = ((filas || []) as Obj[]).map((x) => ({ ...x.data, id: x.id }) as Obj).filter((x) => x.fotos?.length).sort((a, b) => String(a.creado || '').localeCompare(String(b.creado || '')));
    const elegidas: Obj[] = []; let n = 0;
    for (const f of orden) { const k = Math.min(f.fotos.length, POR_PEDIDO); if (n + k > POR_PEDIDO) break; elegidas.push(f); n += k; }
    if (!elegidas.length) return;
    const lleno = n >= POR_PEDIDO || elegidas.length < listas.length;
    if (!lleno && Date.now() - Date.parse(elegidas[0].creado || 0) < ESPERA_GRUPO_MIN * 60e3) return;

    const grupo: Obj[] = [];
    for (const f of elegidas) {
      const t = await cambiar(club, f.id, (x) => (ocupada(x) || x.lectura || !x.cola || enEspera(x) ? null : { ...x, leyendo: ahora(), esperaIA: enUnaHora() })); // si se corta a mitad de camino, también espera 1 hora
      if (t) grupo.push(t); else if (!grupo.length) return; // la primera la tomó otro: el grupo es de ese
    }
    const soltar = (f: Obj, parche: Obj) => cambiar(club, f.id, (x) => (x.leyendo === f.leyendo ? { ...x, leyendo: null, ...parche } : null));
    // Si la foto no se pudo leer 2 veces, deja la fila y espera al entrenador todo lo que haga falta
    const fallo = (f: Obj, motivo: string, pasajera = false) => {
      const intentosIA = (f.intentosIA || 0) + (pasajera ? 0 : 1), sigue = intentosIA < MAX_ILEGIBLE;
      return soltar(f, { intentosIA, cola: sigue, esperaIA: sigue ? enUnaHora() : null, motivo });
    };
    try {
      const r = await pedirAGemini(clave, grupo, uso);
      await Promise.all(grupo.map((f, i) => {
        const s = (r[`F${i + 1}`] || [])[0];
        return s ? soltar(f, { cola: false, esperaIA: null, motivo: '', lectura: { ...s, cuando: ahora() } }) : fallo(f, 'La IA no encontró los datos en la foto.');
      }));
    } catch (e) {
      console.error('fila', e);
      await Promise.all(grupo.map((f) => fallo(f, (e as Error).message, e instanceof Pasajera)));
    }
    await anotarUso();
  }));
}
let ultimaVuelta = 0;

// Los errores propios llevan "remo": true para distinguirlos de los de Gemini
const error = (status: number, codigo: string, message: string) =>
  new Response(JSON.stringify({ remo: true, error: { codigo, message } }), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return error(405, 'metodo', 'Método no permitido.');

  const texto = await req.text();
  if (texto.length > MAX_BYTES) return error(413, 'grande', 'Las fotos pesan demasiado.');
  let body: { ping?: boolean; fila?: boolean; modelo?: string; cuerpo?: unknown };
  try { body = JSON.parse(texto || '{}'); } catch { return error(400, 'json', 'Pedido inválido.'); }
  const clave = (Deno.env.get('GEMINI_API_KEY') || '').trim(); // guardada como secreto

  // 0) El Cron: lee la fila y contesta enseguida. No recibe ni devuelve datos, y si no hay
  //    fotos para leer no hace nada, así que no hace falta sesión.
  if (body.fila) {
    if (!clave) return error(412, 'sin_clave', 'Falta la clave de Gemini en Supabase (secreto GEMINI_API_KEY).');
    if (Date.now() - ultimaVuelta > 20_000) {
      ultimaVuelta = Date.now();
      const tarea = leerFila(clave).catch((e) => console.error('fila', e));
      // deno-lint-ignore no-explicit-any
      const rt = (globalThis as any).EdgeRuntime;
      if (rt?.waitUntil) rt.waitUntil(tarea); else await tarea;
    }
    return new Response(JSON.stringify({ ok: true }), { headers: { ...CORS, 'Content-Type': 'application/json' } });
  }

  // 1) ¿Quién llama? Se valida la sesión contra Supabase Auth.
  const authorization = req.headers.get('Authorization') || '';
  const jwt = authorization.replace(/^Bearer\s+/i, '');
  const apikey = req.headers.get('apikey') || Deno.env.get('SUPABASE_ANON_KEY') || '';
  if (!jwt || !apikey) return error(401, 'sesion', 'Tenés que iniciar sesión.');
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, apikey, {
    global: { headers: { Authorization: `Bearer ${jwt}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: u, error: eUser } = await sb.auth.getUser(jwt);
  if (eUser || !u?.user) return error(401, 'sesion', 'Tu sesión venció: volvé a entrar.');

  // 2) ¿Es miembro aprobado del club? (lo lee con sus propios permisos)
  const { data: m } = await sb.from('miembros').select('rol').eq('user_id', u.user.id).maybeSingle();
  if (!m || !['entrenador', 'deportista'].includes(m.rol)) return error(403, 'miembro', 'Tu cuenta todavía no fue aprobada por el entrenador.');

  // Ping: el entrenador comprueba desde la app si la IA está configurada
  if (body.ping) return new Response(JSON.stringify({ ok: true, configurada: !!clave }), { headers: { ...CORS, 'Content-Type': 'application/json' } });
  if (!clave) return error(412, 'sin_clave', 'Falta la clave de Gemini en Supabase (secreto GEMINI_API_KEY).');

  const modelo = String(body.modelo || '');
  if (!/^gemini-[a-z0-9.\-]+$/i.test(modelo) || !body.cuerpo) return error(400, 'pedido', 'Pedido inválido.');

  // 3) Se reenvía a Gemini y se devuelve su respuesta tal cual
  let res: Response;
  try {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': clave },
      body: JSON.stringify(body.cuerpo),
    });
  } catch {
    return error(502, 'red', 'No hay conexión con Gemini.');
  }
  return new Response(await res.text(), { status: res.status, headers: { ...CORS, 'Content-Type': 'application/json' } });
});
