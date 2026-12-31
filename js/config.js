/* ============================================================
   REMO · Configuración
   ------------------------------------------------------------
   Supabase: URL y clave pública de tu proyecto.
   Antes de usar cuentas reales, ejecutá supabase/schema.sql en el
   SQL Editor de tu proyecto (ver README.md).

   IA: las claves NO van acá (este archivo es público en GitHub).
   Son secretos de Supabase (ANTHROPIC_API_KEY y GEMINI_API_KEY) que solo
   usa la función "gemini": ningún usuario las puede ver.
   ============================================================ */
window.REMO_CONFIG = {
  SUPABASE_URL: 'https://bpclsyvvwsdybicddmee.supabase.co',
  SUPABASE_KEY: 'sb_publishable_1tWdx70gALNUqj38Hh75UQ_s2I4fgf1',

  // Club único: toda cuenta nueva se suma a este club (los deportistas entran directo; los entrenadores quedan pendientes hasta que otro entrenador los apruebe).
  CLUB_CODIGO: 'REMO01',
  // Como se ve en toda la app, los PDF y las certificaciones
  CLUB_NOMBRE: 'Club Náutico Mar del Plata',

  // Los usuarios pueden entrar con un nombre de usuario en vez de email:
  // "juan" se convierte en "juan@remo.local" (igual que en la versión anterior).
  DOMINIO_INTERNO: 'remo.local',

  // Usuario del administrador: maneja los roles (atleta, entrenador, jefe) y los ve a todos en Administración
  ADMIN: 'admin',

  // Modelos de Gemini, el respaldo de Claude, en orden. Si uno está saturado o no existe, se prueba el siguiente.
  GEMINI_MODELOS: ['gemini-3.8-flash', 'gemini-flash-latest', 'gemini-2.5-flash', 'gemini-flash-lite-latest', 'gemini-2.5-flash-lite'],

  // Pedidos gratis por día y por modelo que se suponen hasta conocer el límite real.
  // Google no lo publica ni lo informa por la API: la app lo aprende sola la primera vez que un modelo llega al límite.
  GEMINI_TOPE_ESTIMADO: 20,
};
