// ============================================================
// REMO · Función "claude" (Supabase Edge Function)
// ------------------------------------------------------------
// Lee las fotos de la pantalla del ergómetro / cuenta remadas con
// Claude Haiku 5.5 (el modelo más barato de Claude) SIN que la
// clave llegue nunca al navegador.
//
//  - La clave se guarda como secreto de Supabase: ANTHROPIC_API_KEY
//    (Edge Functions → Secrets). Ningún usuario la puede ver.
//  - Solo responde a miembros aprobados del club, con sesión iniciada.
//  - Las instrucciones y el esquema están acá (no los manda el
//    navegador), así la función solo sirve para leer fotos.
//
// Cómo instalarla: ver README.md → "Foto + IA con Claude".
// ============================================================
import { createClient } from 'npm:@supabase/supabase-js@2';
import Anthropic from 'npm:@anthropic-ai/sdk@1';

const MODELO = 'claude-haiku-5-5';
const MAX_FOTOS = 6;
const MAX_BYTES = 12 * 1024 * 1024;
const MIMES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (status: number, obj: unknown) =>
  new Response(JSON.stringify(obj), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const error = (status: number, codigo: string, message: string) => json(status, { remo: true, error: { codigo, message } });

const PROMPT = `Sos un asistente de un club de remo. Te paso una o más fotos de:
- la pantalla de un ergómetro de remo (monitor PM5 de Concept2, RP3, WaterRower u otro), o
- la pantalla de un cuenta remadas / medidor de a bordo (NK SpeedCoach, CoxBox, Garmin, reloj) usado en el agua.
Devolvé los entrenamientos que veas siguiendo el esquema JSON pedido.
Reglas:
- "medio": "ergo" si es un ergómetro, "agua" si es un medidor de bote.
- Si varias fotos son del MISMO entrenamiento (ej: resumen + pantalla de intervalos/parciales), unilas en UNA sola sesión.
- Si son entrenamientos DISTINTOS, devolvé una sesión por cada uno.
- "fecha" en formato AAAA-MM-DD si se ve en la pantalla.
- "descripcion": texto corto del trabajo, ej "8x500m", "4x10:00", "2000m", "60:00".
- Tiempos siempre como texto "m:ss.d" o "h:mm:ss" (ej "1:47.6", "7:14.8", "1:00:00.0").
- "parcial" es el promedio /500m. "spm" son paladas por minuto (s/m o SPM). "ppm" es el pulso (corazón) si aparece.
- En "series" va un elemento por cada intervalo o parcial, en orden, con sus metros, tiempo, parcial, spm, ppm y vatios.
  En un PM5 la primera fila de la tabla es el total o promedio de la sesión: NO la repitas como serie.
- Si un dato no se ve, poné null. No inventes datos.`;

const N = { type: ['number', 'null'] }, S = { type: ['string', 'null'] };
const SERIE = {
  type: 'object', additionalProperties: false,
  properties: { metros: N, tiempo: S, parcial: S, spm: N, ppm: N, vatios: N },
  required: ['metros', 'tiempo', 'parcial', 'spm', 'ppm', 'vatios'],
};
const ESQUEMA = {
  type: 'object', additionalProperties: false,
  properties: {
    sesiones: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false,
        properties: {
          medio: { type: ['string', 'null'], enum: ['ergo', 'agua', null] },
          fecha: S, descripcion: S, metros: N, tiempo: S, parcial: S, spm: N, ppm: N, vatios: N,
          series: { type: 'array', items: SERIE },
        },
        required: ['medio', 'fecha', 'descripcion', 'metros', 'tiempo', 'parcial', 'spm', 'ppm', 'vatios', 'series'],
      },
    },
  },
  required: ['sesiones'],
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return error(405, 'metodo', 'Método no permitido.');

  // 1) ¿Quién llama? Se valida la sesión contra Supabase Auth.
  const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const apikey = req.headers.get('apikey') || Deno.env.get('SUPABASE_ANON_KEY') || '';
  if (!jwt || !apikey) return error(401, 'sesion', 'Tenés que iniciar sesión.');
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, apikey, {
    global: { headers: { Authorization: `Bearer ${jwt}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: u, error: eUser } = await sb.auth.getUser(jwt);
  if (eUser || !u?.user) return error(401, 'sesion', 'Tu sesión venció: volvé a entrar.');

  // 2) ¿Es miembro del club?
  const { data: m } = await sb.from('miembros').select('rol').eq('user_id', u.user.id).maybeSingle();
  if (!m || !['entrenador', 'deportista'].includes(m.rol)) return error(403, 'miembro', 'Tu cuenta todavía no está en el club.');

  // 3) La clave, guardada como secreto
  const clave = (Deno.env.get('ANTHROPIC_API_KEY') || '').trim();

  const texto = await req.text();
  if (texto.length > MAX_BYTES) return error(413, 'grande', 'Las fotos pesan demasiado.');
  let body: { ping?: boolean; fotos?: { mime?: string; data?: string }[] };
  try { body = JSON.parse(texto || '{}'); } catch { return error(400, 'json', 'Pedido inválido.'); }

  if (body.ping) return json(200, { ok: true, configurada: !!clave, modelo: MODELO });
  if (!clave) return error(412, 'sin_clave', 'Falta la clave de Claude en Supabase (secreto ANTHROPIC_API_KEY).');

  const fotos = (Array.isArray(body.fotos) ? body.fotos : []).slice(0, MAX_FOTOS)
    .filter((f) => f && typeof f.data === 'string' && f.data.length > 0 && MIMES.includes(String(f.mime)));
  if (!fotos.length) return error(400, 'pedido', 'No llegó ninguna foto.');

  // 4) Pedido a Claude Haiku 5.5 con salida JSON validada por el esquema
  const client = new Anthropic({ apiKey: clave });
  let res: Anthropic.Message;
  try {
    res = await client.messages.create({
      model: MODELO,
      max_tokens: 8000, // deja lugar al razonamiento y a varias sesiones con series
      output_config: { effort: 'low', format: { type: 'json_schema', schema: ESQUEMA } },
      messages: [{
        role: 'user',
        content: [
          ...fotos.map((f) => ({ type: 'image' as const, source: { type: 'base64' as const, media_type: f.mime as 'image/jpeg', data: f.data! } })),
          { type: 'text' as const, text: PROMPT },
        ],
      }],
    });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return error(502, 'clave', 'La clave de Claude no es válida (revisá el secreto ANTHROPIC_API_KEY).');
    if (e instanceof Anthropic.PermissionDeniedError) return error(502, 'permiso', 'La clave de Claude no tiene permiso para este modelo.');
    if (e instanceof Anthropic.RateLimitError) return error(429, 'limite', 'Se alcanzó el límite de Claude por ahora, probá en un minuto.');
    if (e instanceof Anthropic.BadRequestError && /credit|balance|billing/i.test(e.message)) return error(402, 'saldo', 'La cuenta de Claude se quedó sin crédito: cargá saldo en la Claude Console.');
    if (e instanceof Anthropic.APIError) return error(502, 'api', `Claude respondió ${e.status ?? ''}: ${e.message}`);
    return error(502, 'red', 'No hay conexión con Claude.');
  }

  if (res.stop_reason !== 'end_turn') {
    const motivo = res.stop_reason === 'max_tokens' ? 'la respuesta quedó cortada, probá con menos fotos.'
      : res.stop_reason === 'refusal' ? 'Claude no quiso leer esa foto, probá con otra.'
      : 'Claude no devolvió datos legibles, probá con otra foto.';
    return error(502, 'salida', motivo);
  }
  // El JSON viene en el último bloque de texto (antes puede haber bloques de razonamiento)
  const bloques = res.content.filter((b) => b.type === 'text');
  const ultimo = bloques[bloques.length - 1];
  let obj: { sesiones?: unknown[] };
  try { obj = JSON.parse(ultimo && ultimo.type === 'text' ? ultimo.text : ''); } catch { return error(502, 'salida', 'Claude no devolvió un JSON válido.'); }
  return json(200, { sesiones: Array.isArray(obj.sesiones) ? obj.sesiones : [], modelo: MODELO, uso: res.usage });
});
