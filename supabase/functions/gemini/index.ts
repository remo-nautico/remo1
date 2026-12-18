// ============================================================
// REMO · Función "gemini" (Supabase Edge Function)
// ------------------------------------------------------------
// Lee las fotos de la pantalla del ergómetro / cuenta remadas con
// Google Gemini SIN que la clave llegue nunca al navegador.
//
//  - La clave se guarda como secreto de Supabase: GEMINI_API_KEY
//    (Edge Functions → Secrets). Ningún usuario la puede ver.
//  - Solo responde a miembros aprobados del club (entrenador o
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

// Los errores propios llevan "remo": true para distinguirlos de los de Gemini
const error = (status: number, codigo: string, message: string) =>
  new Response(JSON.stringify({ remo: true, error: { codigo, message } }), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return error(405, 'metodo', 'Método no permitido.');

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

  // 3) La clave, guardada como secreto
  const clave = (Deno.env.get('GEMINI_API_KEY') || '').trim();

  const texto = await req.text();
  if (texto.length > MAX_BYTES) return error(413, 'grande', 'Las fotos pesan demasiado.');
  let body: { ping?: boolean; modelo?: string; cuerpo?: unknown };
  try { body = JSON.parse(texto || '{}'); } catch { return error(400, 'json', 'Pedido inválido.'); }

  // Ping: el entrenador comprueba desde la app si la IA está configurada
  if (body.ping) return new Response(JSON.stringify({ ok: true, configurada: !!clave }), { headers: { ...CORS, 'Content-Type': 'application/json' } });
  if (!clave) return error(412, 'sin_clave', 'Falta la clave de Gemini en Supabase (secreto GEMINI_API_KEY).');

  const modelo = String(body.modelo || '');
  if (!/^gemini-[a-z0-9.\-]+$/i.test(modelo) || !body.cuerpo) return error(400, 'pedido', 'Pedido inválido.');

  // 4) Se reenvía a Gemini y se devuelve su respuesta tal cual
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
