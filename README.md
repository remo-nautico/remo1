# REMO · App para clubes de remo

Web app (celular y compu) con dos caras:

- **Entrenador** (escritorio): panel general de la semana, calendario de todos los equipos, plantillas de entrenos, programar (con repetición semanal y "copiar semana"), pasar lista, anotaciones de cada entreno, hangar (barcos, remos, incidencias), eventos y convocatorias con justificantes en PDF, tripulaciones con alineación por asiento, gráficas comparando deportistas, tests (2000 m, 6000 m…), asistencia por día/semana/mes con exportación a Excel, ficha de cada deportista, solicitudes de alta y ajustes del club.
- **Deportista** (móvil): su semana con "¿Venís hoy?", anotar el entreno serie por serie **o sacándole una foto a la pantalla del ergómetro / cuenta remadas (Gemini lee los datos)**, energía y esfuerzo percibido, mis datos con evolución, calendario de competiciones, barcos del club e incidencias, calculadora de parcial y vatios.

Además:

- **Seguimiento** (entrenador): quién no anotó en los últimos días (con *Recordar*, al deportista le aparece un aviso), tendencias del parcial por zona con aviso si alguien se estanca o empeora, y carga semanal de metros por zona.
- **Botes en el agua** (entrenador): completar qué bote del hangar y qué asiento tuvo cada uno, y comparar tripulaciones (filtrando por zona y viento).
- **Objetivos** (deportista): metas con barra de progreso (2000 m, parcial en Z2, metros del mes, entrenos por semana) y aviso del entreno del día con el bote y el asiento.

No necesita compilar nada: son archivos estáticos (HTML + CSS + JS).

## Probarla

Abrí `index.html` desde un servidor (GitHub Pages, o en la compu `python3 -m http.server` y entrá a `http://localhost:8000`).
Antes hay que preparar Supabase (ver abajo).

## Publicar en GitHub Pages

Settings → Pages → *Deploy from a branch* → rama y carpeta `/ (root)`.

## Cuentas reales (Supabase)

1. En Supabase → **SQL Editor**, pegá y ejecutá `supabase/schema.sql`. Crea las tablas `clubes`, `miembros` y `registros` con permisos por rol. No toca las tablas de la versión anterior.
2. `js/config.js` ya apunta a tu proyecto. Si querés que la gente entre con un nombre de usuario (sin email), en Supabase → Authentication → Providers → Email desactivá **Confirm email**.
3. Por ahora hay **un solo club** (código `REMO01`, en `js/config.js`). El club y su primer entrenador se crean desde el SQL Editor; desde la app no se pueden crear clubes.
4. Toda cuenta nueva se suma sola a ese club. Los **deportistas entran directo**, sin aprobación (quedan sin equipo hasta que el entrenador se lo asigne). Los **entrenadores** quedan pendientes en *Solicitudes* hasta que otro entrenador los apruebe. Para activar esto en una base que ya existía, corré `supabase/sin_aprobacion.sql` en el SQL Editor.

Permisos: el entrenador puede editar todo su club; el deportista solo puede escribir sus resultados, su asistencia, su ficha y reportar incidencias.

## Foto + IA (Gemini)

La clave de Gemini **no** está en la app ni en la base: la guarda Supabase como secreto y la usa la función `gemini` (`supabase/functions/gemini/index.ts`). Ningún usuario la puede ver.

1. Creá una clave gratis en <https://aistudio.google.com/apikey>. Si le pusiste restricción de "sitios web", sacásela: ahora la llama el servidor de Supabase, no el navegador.
2. En Supabase → **Edge Functions** → **Secrets**, agregá `GEMINI_API_KEY` con la clave.
3. En Supabase → **Edge Functions** → **Deploy a new function** → **Via Editor**: nombre `gemini`, pegá el contenido de `supabase/functions/gemini/index.ts` y tocá **Deploy**. En los ajustes de la función, desactivá **Verify JWT** (la función ya comprueba la sesión y que el usuario sea miembro aprobado del club).
4. En la app, como entrenador: **Club → Inteligencia artificial → Comprobar**. Tiene que decir *Lista*.
5. El deportista toca **Ergo → Cámara/Galería**, saca foto a la pantalla del PM5 (resumen o intervalos, puede subir varias) o del SpeedCoach/CoxBox. La app muestra las series leídas para revisar, pregunta energía/esfuerzo y lo envía.

**Solución temporal sin Supabase:** si la función `gemini` todavía no está instalada, la app ofrece pegar una clave de Gemini que queda guardada **solo en ese dispositivo** (no se sube a la base). El deportista la carga la primera vez que saca una foto (y la puede cambiar o borrar en Perfil); el entrenador, en Club → Inteligencia artificial → *Usar clave temporal*. Cuando la función esté instalada, la app vuelve a usarla sola.

**Si la foto no se puede leer:** cuando la IA falla o tarda más de 45 segundos, la foto se guarda en Supabase (si no hay señal, se sube sola cuando vuelve). El deportista la puede reintentar desde *Anotar*, y el entrenador la ve en **Fotos para revisar**: la lee con IA o carga los datos a mano, y la foto se borra. Se guarda como un resultado del propio deportista con id `fot_…`, así que funciona con los permisos actuales sin cambiar la base.

Los modelos que se prueban (y en qué orden) están en `js/config.js`.

## Foto + IA con Claude (opcional, pago)

En vez de Gemini, las fotos se pueden leer con **Claude Haiku 5.5**, el modelo más barato de Claude. Cuesta alrededor de **US$ 0,0004 por foto** (US$ 0,10 por millón de tokens de entrada y US$ 0,50 por millón de salida), unas 2.500 fotos por dólar. **No** entra en la suscripción de claude.ai: se paga aparte, con crédito cargado por adelantado.

1. Entrá a la Claude Console (<https://platform.claude.com>), cargá crédito en **Billing** (con unos pocos dólares alcanza para miles de fotos) y creá una clave en **API Keys**.
2. En Supabase → **Edge Functions** → **Secrets**, agregá `ANTHROPIC_API_KEY` con la clave.
3. En Supabase → **Edge Functions** → **Deploy a new function** → **Via Editor**: nombre `claude`, pegá el contenido de `supabase/functions/claude/index.ts` y tocá **Deploy**. Desactivá **Verify JWT** (la función ya comprueba la sesión y que sea miembro del club).
4. En la app, como entrenador: **Club → Inteligencia artificial → Claude Haiku · pago → Comprobar**. Tiene que decir *Lista*.

La clave nunca llega al navegador, y las instrucciones para leer la pantalla están dentro de la función, así que solo sirve para leer fotos. Si la función `claude` no está instalada o le falta la clave, la app sigue usando Gemini sola. Para volver a Gemini, tocá **Gemini · gratis** en Club.

## Sin señal y caché en el celular

La app guarda los datos del club en el celular (IndexedDB). Al abrir muestra lo guardado al instante y baja de Supabase solo lo que cambió. Sin señal se puede seguir usando: lo que se anota queda en una cola ("Sin conexión · N cambios por subir") y se sube solo cuando vuelve la conexión. Al cerrar sesión se borra la copia del celular.

El entrenador puede bajar una **copia de seguridad** completa en *Club → Copia de seguridad*.

## Seguridad

- Corré `supabase/actualizar.sql` en el SQL Editor: borra la clave vieja de Gemini de la base, bloquea crear clubes desde la app, cierra las tablas viejas que quedaron sin seguridad por filas y hace que la hora de cada cambio la ponga el servidor. Al final muestra cómo quedó cada cosa.
- La librería de Supabase está copiada en `js/vendor/` (versión fija, licencia MIT), así no depende de un CDN.
- `index.html` tiene una política de seguridad (CSP): solo corre el código de la app, aunque alguien escriba código en un comentario o un nombre.

## Estructura

```
index.html            entrada
css/app.css           estilos
js/config.js          Supabase + modelos de Gemini
js/vendor/            librería de Supabase (copia fija)
js/util.js            fechas, tiempos de remo, modales, íconos
js/logic.js           cálculos (parcial, vatios, asistencia, mejores marcas)
js/store.js           datos y sesión (Supabase)
js/gemini.js          lectura de fotos con IA
js/charts.js          gráficos SVG
js/registro.js        editor de resultados
js/coach.js, coach2.js, coach3.js  panel del entrenador
js/metas.js           avisos, notificaciones y objetivos del deportista
js/athlete.js         app del deportista
supabase/schema.sql   base de datos
supabase/actualizar.sql  ajustes de seguridad y sincronización (correr al actualizar)
sw.js                 la app abre sin señal
supabase/functions/gemini/  función que llama a Gemini con la clave secreta
```
