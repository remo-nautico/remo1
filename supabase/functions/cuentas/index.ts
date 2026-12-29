// ============================================================
// REMO · Función "cuentas" (Supabase Edge Function)
// ------------------------------------------------------------
// Para el administrador del club: crear cuentas y poner una
// contraseña nueva sin entrar a Supabase.
//
//  - Solo responde al usuario administrador (admin@remo.local),
//    con su sesión iniciada. A los demás les contesta 403.
//  - No guarda ni devuelve contraseñas.
//
// Cómo instalarla: ver README.md → "Administrador".
// ============================================================
import { createClient } from 'npm:@supabase/supabase-js@2';

const ADMIN = (Deno.env.get('REMO_ADMIN') || 'admin@remo.local').toLowerCase();
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const responder = (status: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const error = (status: number, mensaje: string) => responder(status, { error: mensaje });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return error(405, 'Método no permitido.');

  // 1) ¿Quién llama? Tiene que ser el administrador, con la sesión válida y sin suspender
  const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!jwt) return error(401, 'Tenés que iniciar sesión.');
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: u, error: eU } = await sb.auth.getUser(jwt);
  if (eU || !u?.user) return error(401, 'Tu sesión venció: volvé a entrar.');
  const { data: yo } = await sb.from('miembros').select('club_id, rol, nombre').eq('user_id', u.user.id).maybeSingle();
  if (!yo || yo.rol !== 'entrenador' || (u.user.email || '').toLowerCase() !== ADMIN) return error(403, 'Solo el administrador puede hacer esto.');

  // deno-lint-ignore no-explicit-any
  let b: any;
  try { b = await req.json(); } catch { return error(400, 'Pedido inválido.'); }
  const pass = String(b?.pass || '');
  if (pass.length < 6) return error(400, 'La contraseña tiene que tener al menos 6 caracteres.');

  // 2) Cuenta nueva
  if (b.accion === 'crear') {
    const nombre = String(b.nombre || '').trim(), email = String(b.email || '').trim().toLowerCase();
    const rol = b.rol === 'entrenador' ? 'entrenador' : 'deportista';
    if (!nombre || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return error(400, 'Revisá el nombre y el usuario.');
    const { data: n, error: eN } = await sb.auth.admin.createUser({ email, password: pass, email_confirm: true, user_metadata: { nombre } });
    if (eN || !n?.user) return error(400, /already|registered|exists/i.test(eN?.message || '') ? 'Ese usuario ya existe.' : eN?.message || 'No se pudo crear la cuenta.');
    const { error: eM } = await sb.from('miembros').insert({ user_id: n.user.id, club_id: yo.club_id, rol, nombre, email });
    if (eM) { await sb.auth.admin.deleteUser(n.user.id); return error(500, 'No se pudo sumar la cuenta al club: ' + eM.message); }
    return responder(200, { ok: true, id: n.user.id });
  }

  // 3) Contraseña nueva para alguien del mismo club
  if (b.accion === 'clave') {
    const id = String(b.id || '');
    const { data: m } = await sb.from('miembros').select('user_id, nombre').eq('user_id', id).eq('club_id', yo.club_id).maybeSingle();
    if (!m) return error(404, 'Esa persona no está en el club.');
    const { error: eC } = await sb.auth.admin.updateUserById(id, { password: pass });
    if (eC) return error(400, eC.message);
    await sb.from('historial').insert({ club_id: yo.club_id, user_id: u.user.id, autor: yo.nombre, accion: 'clave', coleccion: 'miembros', registro_id: id, resumen: { nombre: m.nombre } });
    return responder(200, { ok: true });
  }
  return error(400, 'Pedido inválido.');
});
