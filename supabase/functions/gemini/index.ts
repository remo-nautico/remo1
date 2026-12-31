// ============================================================
// REMO · Función "gemini" (Supabase Edge Function)
// ------------------------------------------------------------
// Lee las fotos de la pantalla del ergómetro / cuenta remadas con
// Claude, y si Claude no puede, con Google Gemini. Las claves nunca
// llegan al navegador. (Se sigue llamando "gemini" para no tener que
// instalar otra función ni cambiar el Cron.)
//
//  - Las claves se guardan como secretos de Supabase (Edge Functions →
//    Secrets): ANTHROPIC_API_KEY (Claude, pago por uso) y GEMINI_API_KEY
//    (respaldo gratis). Con una sola alcanza. Ningún usuario las puede ver.
//  - CLAUDE_MODELO (opcional): otro modelo de Claude, por ejemplo
//    claude-sonnet-5-6. Si no está, se usa claude-haiku-5-5.
//  - Con { "fila": true } lee sola las fotos que esperan en la fila,
//    sin ningún celular abierto. La llama un Cron de Supabase cada minuto.
//  - Lo demás solo responde a miembros aprobados del club (entrenador o
//    deportista), con su sesión iniciada.
//
// Cómo instalarla: ver README.md → "Foto + IA (Gemini)".
// ============================================================
import { createClient } from 'npm:@supabase/supabase-js@2';
import Anthropic from 'npm:@anthropic-ai/sdk@1.25.0';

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
// Supabase corta la función a los 150 segundos: si un modelo no llega a contestar, la
// foto no se da por perdida; en la vuelta siguiente (1 minuto) sigue con el próximo modelo.
// Cada lectura deja su registro ("fot_log_…", ver js/proceso-ia.js) para el administrador.
// PROMPT, ESQUEMA y normalizar son copia de js/gemini.js: cambiar los dos.
// ============================================================
// deno-lint-ignore no-explicit-any
type Obj = Record<string, any>;
const MODELOS = ['claude', 'gemini-3.8-flash', 'gemini-flash-latest', 'gemini-2.5-flash', 'gemini-flash-lite-latest', 'gemini-2.5-flash-lite'];
const POR_PEDIDO = 3, ESPERA_GRUPO_MIN = 15, LEYENDO_VENCE_MIN = 5, REINTENTO_MIN = 60, MAX_ILEGIBLE = 2;
const TOPE_TOTAL_MS = 130_000, MINIMO_MS = 25_000; // Supabase corta la función a los 150 segundos
const MAX_MALAS = 2, LOG_DIAS = 7, VERSION = 96;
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

/* ---------------- Claude ---------------- */
type Claves = { claude: string; gemini: string };
const secreto = (n: string) => (Deno.env.get(n) || '').trim();
const CLAUDE_MODELO = secreto('CLAUDE_MODELO') || 'claude-haiku-5-5';
const CLAUDE_CRON_MS = 65_000; // si tarda más, en la misma vuelta queda tiempo para Gemini
// Dólares por millón de tokens (entrada, salida), para mostrar un gasto aproximado en la app
const PRECIOS: Record<string, [number, number]> = { 'claude-haiku-5-5': [0.1, 0.5], 'claude-sonnet-5-6': [2, 10], 'claude-opus-5-6': [4, 20] };

const nulo = (t: string) => ({ type: [t, 'null'] });
const objeto = (properties: Obj) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const SESIONES_CLAUDE = {
  type: 'array',
  items: objeto({
    medio: { type: 'string', enum: ['ergo', 'agua'] }, fecha: nulo('string'), descripcion: { type: 'string' },
    metros: nulo('number'), tiempo: nulo('string'), parcial: nulo('string'), spm: nulo('number'), ppm: nulo('number'), vatios: nulo('number'),
    series: { type: 'array', items: objeto({ metros: nulo('number'), tiempo: nulo('string'), parcial: nulo('string'), spm: nulo('number'), ppm: nulo('number'), vatios: nulo('number') }) },
  }),
};
const ESQUEMA_CLAUDE = objeto({ sesiones: SESIONES_CLAUDE });
const ESQUEMA_CLAUDE_LOTE = objeto({ fotos: { type: 'array', items: objeto({ codigo: { type: 'string' }, sesiones: SESIONES_CLAUDE }) } });

// revisar: no se arregla solo (clave, saldo, límite de gasto, modelo): se le avisa al entrenador
class FallaClaude extends Error { constructor(message: string, public estado: number, public revisar: boolean) { super(message); } }

// partes: las del pedido a Gemini. De ahí solo se toman las fotos y sus códigos: las instrucciones
// las pone siempre esta función, así nadie puede usar la clave paga del club para otra cosa.
async function leerConClaude(clave: string, partes: Obj[], limiteMs: number) {
  const contenido: Anthropic.ContentBlockParam[] = [];
  let lote = false, imagenes = 0;
  for (const p of partes) {
    if (typeof p?.text === 'string' && /^Trabajo F\d{1,2} \(\d{1,2} fotos?\):$/.test(p.text)) { lote = true; contenido.push({ type: 'text', text: p.text }); }
    const im = p?.inline_data;
    if (im?.data && ++imagenes <= POR_PEDIDO) contenido.push({ type: 'image', source: { type: 'base64', media_type: im.mime_type, data: im.data } });
  }
  if (!imagenes) throw new FallaClaude('no llegó ninguna foto', 400, false);
  contenido.push({ type: 'text', text: lote ? `${PROMPT}\n\n${PROMPT_LOTE}` : PROMPT });
  let r: Anthropic.Message;
  try {
    r = await new Anthropic({ apiKey: clave, maxRetries: 1 }).messages.create({
      model: CLAUDE_MODELO, max_tokens: 16000,
      messages: [{ role: 'user', content: contenido }],
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: lote ? ESQUEMA_CLAUDE_LOTE : ESQUEMA_CLAUDE } },
    }, { signal: AbortSignal.timeout(limiteMs) });
  } catch (e) {
    if (e instanceof Anthropic.APIUserAbortError || e instanceof Anthropic.APIConnectionTimeoutError) throw new FallaClaude('no llegó a contestar a tiempo', 504, false);
    if (e instanceof Anthropic.APIConnectionError) throw new FallaClaude('no hay conexión con Claude', 502, false);
    if (e instanceof Anthropic.AuthenticationError) throw new FallaClaude('la clave no es válida (secreto ANTHROPIC_API_KEY)', 401, true);
    if (e instanceof Anthropic.RateLimitError) throw new FallaClaude('se llegó al límite de uso o de gasto', 429, true);
    if (e instanceof Anthropic.APIError) {
      const s = Number(e.status) || 500;
      if (s >= 500) throw new FallaClaude('mucha demanda o una falla del servicio', s, false);
      const que = s === 402 ? 'falta cargar saldo' : s === 403 ? 'la clave no tiene permiso' : s === 404 ? `el modelo ${CLAUDE_MODELO} no está disponible` : 'rechazó el pedido';
      throw new FallaClaude([402, 403, 404].includes(s) ? que : `${que}: ${String(e.message).slice(0, 200)}`, s, true);
    }
    throw e;
  }
  const texto = r.stop_reason === 'end_turn' ? r.content.filter((b) => b.type === 'text').at(-1)?.text || '' : '';
  const { input_tokens: ent, output_tokens: sal } = r.usage, precio = PRECIOS[CLAUDE_MODELO];
  return { texto, modelo: String(r.model), tokens: ent + sal, usd: precio ? (ent * precio[0] + sal * precio[1]) / 1e6 : null, corte: r.stop_reason };
}
// Lleva la cuenta del mes en la fila de uso (la misma forma que js/uso-ia.js)
function contarClaude(u: Obj, modelo: string, usd: number | null) {
  const mes = String(u.dia).slice(0, 7), c = u.claude?.mes === mes ? u.claude : { mes, n: 0, usd: 0 };
  u.claude = { mes, n: c.n + 1, usd: c.usd + (usd || 0), sinPrecio: !!c.sinPrecio || usd == null, modelo, cuando: ahora() };
  u.claudeError = null;
}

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
// Se acabó el tiempo de esta vuelta: la próxima sigue con el modelo número "modelo"
class Sigue extends Error { constructor(public modelo: number) { super('La IA está tardando: sigue sola en un minuto con otro modelo.'); } }
type Paso = (txt: string, x?: Obj) => void;

// Lo que contestó la IA → { F1: [sesiones], F2: [...] }, o null si no se entiende
function interpretar(t: string): Obj | null {
  let obj: Obj;
  try { obj = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); } catch { return null; }
  const out: Obj = {};
  for (const x of Array.isArray(obj.fotos) ? obj.fotos : []) out[String(x.codigo || '').trim().toUpperCase()] = (x.sesiones || []).map(normalizar).filter((s: Obj) => s.series.length);
  return out;
}

async function pedirALaIA(claves: Claves, grupo: Obj[], uso: (f: (x: Obj) => void) => void, desde: number, paso: Paso) {
  const parts: Obj[] = [{ text: PROMPT + '\n\n' + PROMPT_LOTE }];
  grupo.forEach((f, i) => {
    const l = f.fotos.slice(0, POR_PEDIDO);
    parts.push({ text: `Trabajo F${i + 1} (${l.length === 1 ? '1 foto' : l.length + ' fotos'}):` });
    l.forEach((u: string) => parts.push({ inline_data: { mime_type: (/^data:([^;,]+)/.exec(u) || [])[1] || 'image/jpeg', data: u.slice(u.indexOf(',') + 1) } }));
  });
  const fin = Date.now() + TOPE_TOTAL_MS;
  const fallas: string[] = [];
  let sinCuota = true, malas = 0, falloClaude = '';
  for (let i = desde; i < MODELOS.length; i++) {
    const modelo = MODELOS[i], nom = modelo.replace(/^gemini-/, ''), queda = fin - Date.now(), t0 = Date.now();
    if (!(modelo === 'claude' ? claves.claude : claves.gemini)) continue;
    if (queda < MINIMO_MS) throw new Sigue(i);
    if (modelo === 'claude') {
      paso('Claude está leyendo…');
      try {
        const r = await leerConClaude(claves.claude, parts, Math.min(queda, CLAUDE_CRON_MS));
        uso((u) => contarClaude(u, r.modelo, r.usd));
        const out = interpretar(r.texto);
        paso(`Claude: ${out ? 'contestó' : `contestó algo que no se entiende (${r.corte})`}`, { ms: Date.now() - t0, mal: !out, modelo: r.modelo, tokens: r.tokens, respuesta: r.texto });
        if (out) return out;
        malas++; sinCuota = false; fallas.push('claude: no se entiende');
      } catch (e) {
        if (!(e instanceof FallaClaude)) throw e;
        falloClaude = `Claude: ${e.message}`;
        paso(falloClaude, { ms: Date.now() - t0, mal: true });
        fallas.push(`claude: ${e.estado}`);
        if (e.revisar) uso((u) => { u.claudeError = { txt: e.message, cuando: ahora() }; }); else sinCuota = false;
      }
      continue;
    }
    paso(`Gemini está leyendo (${nom})…`);
    const generationConfig: Obj = { responseMimeType: 'application/json', responseSchema: ESQUEMA_LOTE };
    if (/gemini-3/.test(modelo)) generationConfig.thinkingConfig = { thinkingLevel: 'low' };
    let res: Response, j: Obj;
    try {
      res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
        method: 'POST', signal: AbortSignal.timeout(queda),
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': claves.gemini },
        body: JSON.stringify({ contents: [{ parts }], generationConfig }),
      });
      j = await res.json();
    } catch (e) {
      const lento = (e as Error).name === 'TimeoutError';
      paso(`${nom}: ${lento ? 'no llegó a contestar en esta vuelta' : 'se cortó la conexión'}`, { ms: Date.now() - t0, mal: true });
      sinCuota = false; fallas.push(`${modelo}: no respondió`);
      continue;
    }
    if (res.ok) {
      const real = String(j.modelVersion || modelo).replace(/^models\//, '');
      uso((u) => { u.alias[modelo] = real; const c = u.usos.club ||= {}; c[real] = (c[real] || 0) + 1; if (u.agotados.club) delete u.agotados.club[real]; });
      const t = (j.candidates?.[0]?.content?.parts || []).map((p: Obj) => p.text || '').join('');
      const out = interpretar(t);
      paso(`${nom}: ${out ? 'contestó' : 'contestó algo que no se entiende'}`, { ms: Date.now() - t0, mal: !out, modelo: real, tokens: j.usageMetadata?.totalTokenCount, respuesta: t });
      if (!out) { // puede ser cosa del modelo: se prueba con otro antes de culpar a la foto
        if (++malas < MAX_MALAS && i < MODELOS.length - 1) { sinCuota = false; fallas.push(`${modelo}: no se entiende`); continue; }
        throw new Error('la IA no devolvió datos legibles.');
      }
      return out;
    }
    fallas.push(`${modelo}: ${res.status}`);
    paso(`${nom}: error ${res.status}${res.status === 429 ? ' (límite de la cuota)' : res.status >= 500 ? ' (mucha demanda)' : ''}${j.error?.message ? `: ${String(j.error.message).split('\n')[0]}` : ''}`, { ms: Date.now() - t0, mal: true });
    if (res.status === 429) {
      const v = (j.error?.details || []).flatMap((d: Obj) => d.violations || []).find((x: Obj) => /PerDay/i.test(x.quotaId || '') && /request/i.test(`${x.quotaId} ${x.quotaMetric}`));
      if (v) uso((u) => {
        const m = String(v.quotaDimensions?.model || u.alias[modelo] || modelo).replace(/^models\//, '');
        u.alias[modelo] = m; (u.agotados.club ||= {})[m] = true;
        if (v.quotaValue != null && Number.isFinite(Number(v.quotaValue))) (u.topes.club ||= {})[m] = { n: Number(v.quotaValue), cuando: ahora() };
      });
    } else sinCuota = false;
  }
  if (malas) throw new Error('la IA no devolvió datos legibles.');
  if (!claves.gemini) throw new Pasajera(falloClaude || 'la IA no respondió.');
  throw new Pasajera(`${sinCuota ? 'se terminó la cuota gratis de la IA por ahora.' : 'la IA no respondió.'} [${fallas.join(' · ')}]`);
}

async function leerFila(claves: Claves) {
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
    let guardarUso = !u.visto || Date.now() - Date.parse(u.visto) > 9 * 60e3 || u.claudeActivo !== !!claves.claude || u.version !== VERSION;
    u.claudeActivo = !!claves.claude;
    const uso = (f: (x: Obj) => void) => { f(u); guardarUso = true; };
    const anotarUso = async () => {
      if (!guardarUso) return;
      u.visto = u.actualizado = ahora(); u.version = VERSION; guardarUso = false;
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
    if (!lleno && !elegidas[0].modeloIA && Date.now() - Date.parse(elegidas[0].creado || 0) < ESPERA_GRUPO_MIN * 60e3) return;

    const grupo: Obj[] = [];
    for (const f of elegidas) {
      const t = await cambiar(club, f.id, (x) => (ocupada(x) || x.lectura || !x.cola || enEspera(x) ? null : { ...x, leyendo: ahora(), leyendoDesde: ahora(), esperaIA: enUnaHora() })); // si se corta a mitad de camino, también espera 1 hora
      if (t) grupo.push(t); else if (!grupo.length) return; // la primera la tomó otro: el grupo es de ese
    }
    const soltar = (f: Obj, parche: Obj) => cambiar(club, f.id, (x) => (x.leyendo === f.leyendo ? { ...x, leyendo: null, leyendoDesde: null, modeloIA: 0, ...parche } : null));
    // Si la foto no se pudo leer 2 veces, deja la fila y espera al entrenador todo lo que haga falta
    const fallo = (f: Obj, motivo: string, pasajera = false) => {
      const intentosIA = (f.intentosIA || 0) + (pasajera ? 0 : 1), sigue = intentosIA < MAX_ILEGIBLE;
      return soltar(f, { intentosIA, cola: sigue, esperaIA: sigue ? enUnaHora() : null, motivo });
    };
    // Registro de esta lectura. Si no se puede guardar, la foto se lee igual
    const idLog = `fot_log_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const log: Obj = { v: 1, origen: 'servidor', quien: 'Supabase', inicio: ahora(), visto: ahora(), fin: null, estado: 'leyendo', pasos: [],
      items: grupo.map((f) => ({ id: f.id, dep: f.deportistaId, titulo: f.titulo || '', n: f.fotos.length, res: '' })) };
    let subida: Promise<unknown> = Promise.resolve();
    const subirLog = () => {
      const data = structuredClone(log);
      subida = subida.then(() => tabla().upsert({ ...donde(club, idLog), data, updated_at: ahora() })).catch((e) => console.error('registro', e));
    };
    const paso: Paso = (txt, x = {}) => {
      if (x.modelo) log.modelo = x.modelo;
      if (x.tokens) log.tokens = (log.tokens || 0) + x.tokens;
      if (x.respuesta) log.respuesta = String(x.respuesta).slice(0, 4000);
      log.pasos.push({ t: ahora(), txt: txt.slice(0, 400), ...(x.ms != null ? { ms: x.ms } : {}), ...(x.mal ? { mal: true } : {}) });
      log.visto = ahora(); subirLog();
    };
    const cerrar = (estado: string, txt: string) => { paso(txt, { mal: estado === 'error' }); log.estado = estado; log.fin = ahora(); subirLog(); };
    const plural = grupo.length === 1 ? '1 trabajo' : `${grupo.length} trabajos`;
    const desde = Math.max(...grupo.map((f) => Number(f.modeloIA) || 0));
    paso(`${desde ? 'Sigue' : 'Empieza'} la lectura: ${plural}, ${grupo.reduce((k, f) => k + f.fotos.length, 0)} foto(s)`);
    try {
      const r = await pedirALaIA(claves, grupo, uso, desde, paso);
      const bien = (await Promise.all(grupo.map(async (f, i) => {
        const l = r[`F${i + 1}`] || [], s = l[0];
        log.items[i].res = s ? `${s.series.length} serie${s.series.length === 1 ? '' : 's'}${s.descripcion ? ` · ${s.descripcion}` : ''}${l.length > 1 ? ` (había ${l.length} trabajos en la foto: se tomó el primero)` : ''}` : 'no encontró datos';
        await (s ? soltar(f, { cola: false, esperaIA: null, motivo: '', lectura: { ...s, cuando: ahora() } }) : fallo(f, 'La IA no encontró los datos en la foto.'));
        return !!s;
      }))).filter(Boolean).length;
      cerrar(bien === grupo.length ? 'ok' : bien ? 'parcial' : 'error', `Terminó: ${bien} de ${grupo.length} ${grupo.length === 1 ? 'trabajo leído' : 'trabajos leídos'}`);
    } catch (e) {
      console.error('fila', e);
      const m = (e as Error).message;
      if (e instanceof Sigue) await Promise.all(grupo.map((f) => soltar(f, { esperaIA: null, motivo: m, modeloIA: (e as Sigue).modelo })));
      else await Promise.all(grupo.map((f) => fallo(f, m, e instanceof Pasajera)));
      cerrar(e instanceof Sigue ? 'sigue' : 'error', e instanceof Sigue ? m : `No se pudo: ${m}`);
    }
    await subida;
    await tabla().delete().eq('club_id', club).eq('coleccion', 'resultados').like('id', 'fot_log_%').lt('updated_at', new Date(Date.now() - LOG_DIAS * 864e5).toISOString());
    await anotarUso();
  }));
}
let ultimaVuelta = 0;

// Los errores propios llevan "remo": true para distinguirlos de los de Gemini
const error = (status: number, codigo: string, message: string, mas: Obj = {}) =>
  new Response(JSON.stringify({ remo: true, error: { codigo, message, ...mas } }), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return error(405, 'metodo', 'Método no permitido.');

  const texto = await req.text();
  if (texto.length > MAX_BYTES) return error(413, 'grande', 'Las fotos pesan demasiado.');
  let body: { ping?: boolean; fila?: boolean; modelo?: string; cuerpo?: unknown };
  try { body = JSON.parse(texto || '{}'); } catch { return error(400, 'json', 'Pedido inválido.'); }
  const claves: Claves = { claude: secreto('ANTHROPIC_API_KEY'), gemini: secreto('GEMINI_API_KEY') };
  const SIN_CLAVE = 'Falta la clave de la IA en Supabase (secreto ANTHROPIC_API_KEY o GEMINI_API_KEY).';

  // 0) El Cron: lee la fila y contesta enseguida. No recibe ni devuelve datos, y si no hay
  //    fotos para leer no hace nada, así que no hace falta sesión.
  if (body.fila) {
    if (!claves.claude && !claves.gemini) return error(412, 'sin_clave', SIN_CLAVE);
    if (Date.now() - ultimaVuelta > 20_000) {
      ultimaVuelta = Date.now();
      const tarea = leerFila(claves).catch((e) => console.error('fila', e));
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
  if (body.ping) return new Response(JSON.stringify({ ok: true, configurada: !!(claves.claude || claves.gemini), claude: !!claves.claude, gemini: !!claves.gemini }), { headers: { ...CORS, 'Content-Type': 'application/json' } });

  const modelo = String(body.modelo || '');
  if (modelo === 'claude') {
    if (!claves.claude) return error(412, 'sin_claude', 'Falta la clave de Claude en Supabase (secreto ANTHROPIC_API_KEY).');
    try {
      const r = await leerConClaude(claves.claude, (body.cuerpo as Obj)?.contents?.[0]?.parts || [], 120_000);
      // Con la misma forma que contesta Gemini, para que la app lea las dos igual
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: r.texto }] } }], modelVersion: r.modelo, usageMetadata: { totalTokenCount: r.tokens }, usd: r.usd }), { headers: { ...CORS, 'Content-Type': 'application/json' } });
    } catch (e) {
      if (!(e instanceof FallaClaude)) { console.error('claude', e); return error(502, 'claude', 'falló la lectura con Claude'); }
      return error(502, 'claude', e.message, { estado: e.estado, revisar: e.revisar });
    }
  }
  if (!claves.gemini) return error(412, 'sin_clave', SIN_CLAVE);
  if (!/^gemini-[a-z0-9.\-]+$/i.test(modelo) || !body.cuerpo) return error(400, 'pedido', 'Pedido inválido.');

  // 3) Se reenvía a Gemini y se devuelve su respuesta tal cual
  let res: Response;
  try {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': claves.gemini },
      body: JSON.stringify(body.cuerpo),
    });
  } catch {
    return error(502, 'red', 'No hay conexión con Gemini.');
  }
  return new Response(await res.text(), { status: res.status, headers: { ...CORS, 'Content-Type': 'application/json' } });
});
