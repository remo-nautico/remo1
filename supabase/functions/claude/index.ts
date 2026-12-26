// ============================================================
// REMO · Función "claude" (Supabase Edge Function)
// ------------------------------------------------------------
// Lee las fotos de la pantalla del ergómetro / cuenta remadas con
// Claude Haiku 5.5 (el modelo más barato de Claude) SIN que la
// clave llegue nunca al navegador.
//
//  - La clave se guarda como secreto de Supabase: ANTHROPIC_API_KEY
//    (Edge Functions → Secrets). Ningún usuario la puede ver.
//  - Solo responde a miembros del club (entrenador o deportista),
//    con su sesión iniciada.
//  - Si esta función no está instalada o no tiene la clave, la app
//    usa Gemini como antes.
//
// Cómo instalarla: ver README.md → "Foto + IA".
// ============================================================
import { createClient } from 'npm:@supabase/supabase-js@2';
import Anthropic from 'npm:@anthropic-ai/sdk@1.25.0';
import { jsonSchemaOutputFormat } from 'npm:@anthropic-ai/sdk@1.25.0/helpers/json-schema';

const MODELO = 'claude-haiku-5-5';
const MAX_FOTOS = 6;
const MAX_BYTES = 12 * 1024 * 1024; // 6 fotos reducidas entran de sobra

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (status: number, cuerpo: unknown) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
// Los errores propios llevan "remo": true
const error = (status: number, codigo: string, message: string) => json(status, { remo: true, error: { codigo, message } });

// Las instrucciones y el formato quedan acá (no los manda el navegador),
// así nadie puede usar la función para otra cosa que leer pantallas de remo.
const PROMPT = `Sos un asistente de un club de remo. Te paso una o más fotos de:
- la pantalla de un ergómetro de remo (monitor PM5 de Concept2, RP3, WaterRower u otro), o
- la pantalla de un cuenta remadas / medidor de a bordo (NK SpeedCoach, CoxBox, Garmin, reloj) usado en el agua.
Devolvé los entrenamientos que veas siguiendo el esquema JSON pedido.
Reglas:
- "medio": "ergo" si es un ergómetro, "agua" si es un medidor de bote.
- Si varias fotos son del MISMO entrenamiento (ej: resumen + pantalla de intervalos/parciales), unilas en UNA sola sesión.
- Si son entrenamientos DISTINTOS, devolvé una sesión por cada uno.
- "fecha": la fecha que muestre la pantalla, como AAAA-MM-DD; si no se ve, null.
- "descripcion": texto corto del trabajo, ej "8x500m", "4x10:00", "2000m", "60:00".
- Tiempos siempre como texto "m:ss.d" o "h:mm:ss" (ej "1:47.6", "7:14.8", "1:00:00.0").
- "parcial" es el promedio /500m. "spm" son paladas por minuto (s/m o SPM). "ppm" es el pulso (corazón) si aparece.
- En "series" va un elemento por cada intervalo o parcial, en orden, con sus metros, tiempo, parcial, spm, ppm y vatios.
  En un PM5 la primera fila de la tabla es el total o promedio de la sesión: NO la repitas como serie.
- Si un dato no se ve, poné null. No inventes datos.
- Si la foto no es de una pantalla de remo, devolvé "sesiones" vacío.`;

const num = { type: ['number', 'null'] } as const;
const txt = { type: ['string', 'null'] } as const;
const SERIE = {
  type: 'object',
  properties: { metros: num, tiempo: txt, parcial: txt, spm: num, ppm: num, vatios: num },
  required: ['metros', 'tiempo', 'parcial', 'spm', 'ppm', 'vatios'],
  additionalProperties: false,
} as const;
const ESQUEMA = {
  type: 'object',
  properties: {
    sesiones: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          medio: { type: 'string', enum: ['ergo', 'agua'] },
          fecha: txt, descripcion: txt, metros: num, tiempo: txt, parcial: txt, spm: num, ppm: num, vatios: num,
          series: { type: 'array', items: SERIE },
        },
        required: ['medio', 'fecha', 'descripcion', 'metros', 'tiempo', 'parcial', 'spm', 'ppm', 'vatios', 'series'],
        additionalProperties: false,
      },
    },
  },
  required: ['sesiones'],
  additionalProperties: false,
} as const;

const TIPOS = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const;
type Tipo = typeof TIPOS[number];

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

  // 2) ¿Es miembro del club? (lo lee con sus propios permisos)
  const { data: m } = await sb.from('miembros').select('rol').eq('user_id', u.user.id).maybeSingle();
  if (!m || !['entrenador', 'deportista'].includes(m.rol)) return error(403, 'miembro', 'Tu cuenta todavía no está en el club.');

  // 3) La clave, guardada como secreto
  const clave = (Deno.env.get('ANTHROPIC_API_KEY') || '').trim();

  const texto = await req.text();
  if (texto.length > MAX_BYTES) return error(413, 'grande', 'Las fotos pesan demasiado.');
  let body: { ping?: boolean; fotos?: { mime?: string; data?: string }[] };
  try { body = JSON.parse(texto || '{}'); } catch { return error(400, 'json', 'Pedido inválido.'); }

  // Ping: el entrenador comprueba desde la app si la IA está configurada
  if (body.ping) return json(200, { ok: true, configurada: !!clave, modelo: MODELO });
  if (!clave) return error(412, 'sin_clave', 'Falta la clave de Claude en Supabase (secreto ANTHROPIC_API_KEY).');

  const fotos = (Array.isArray(body.fotos) ? body.fotos : []).slice(0, MAX_FOTOS)
    .filter((f) => f && typeof f.data === 'string' && f.data.length > 100 && TIPOS.includes(f.mime as Tipo));
  if (!fotos.length) return error(400, 'pedido', 'No llegó ninguna foto.');

  // 4) Se le pide a Claude que lea las fotos y devuelva el JSON con el esquema
  const client = new Anthropic({ apiKey: clave, maxRetries: 2 });
  let res;
  try {
    res = await client.messages.parse({
      model: MODELO,
      max_tokens: 8000,
      // "low": leer números de una pantalla no necesita pensar mucho, y gasta menos
      output_config: { effort: 'low', format: jsonSchemaOutputFormat(ESQUEMA) },
      messages: [{
        role: 'user',
        content: [
          ...fotos.map((f) => ({ type: 'image' as const, source: { type: 'base64' as const, media_type: f.mime as Tipo, data: f.data! } })),
          { type: 'text' as const, text: PROMPT },
        ],
      }],
    });
  } catch (e) {
    if (e instanceof Anthropic.APIError) {
      const st = e.status ?? 502;
      if (st === 401) return error(502, 'clave', 'La clave de Claude no es válida.');
      if (st === 403) return error(502, 'clave', 'La clave de Claude no tiene permiso.');
      if (st === 429) return error(429, 'limite', 'Se alcanzó el límite de uso de Claude por ahora, probá en un minuto.');
      if (st === 400 && /credit|balance|billing/i.test(e.message)) return error(402, 'credito', 'La cuenta de Claude se quedó sin crédito.');
      if (st >= 500) return error(503, 'ocupado', 'Claude está con mucha demanda, probá en un rato.');
      return error(502, 'claude', `Claude respondió ${st}.`);
    }
    if (e instanceof SyntaxError) return error(502, 'formato', 'La IA no devolvió datos legibles, probá con otra foto.');
    return error(502, 'red', 'No hay conexión con Claude.');
  }

  // 5) Antes de leer la respuesta, ver por qué terminó
  if (res.stop_reason === 'refusal') return error(422, 'rechazo', 'La IA no quiso leer esta foto. Probá con otra o cargalo a mano.');
  if (res.stop_reason !== 'end_turn' || !res.parsed_output) return error(502, 'formato', 'La IA no devolvió datos legibles, probá con otra foto.');
  return json(200, { ok: true, modelo: MODELO, sesiones: res.parsed_output.sesiones });
});
