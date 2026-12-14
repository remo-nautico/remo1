# REMO · App para clubes de remo

Web app (celular y compu) con dos caras:

- **Entrenador** (escritorio): panel general de la semana, calendario de todos los equipos, plantillas de entrenos, programar (con repetición semanal y "copiar semana"), pasar lista, anotaciones de cada entreno, hangar (barcos, remos, incidencias), eventos y convocatorias con justificantes en PDF, tripulaciones con alineación por asiento, gráficas comparando deportistas, tests (2000 m, 6000 m…), asistencia por día/semana/mes con exportación a Excel, ficha de cada deportista, solicitudes de alta y ajustes del club.
- **Deportista** (móvil): su semana con "¿Venís hoy?", anotar el entreno serie por serie **o sacándole una foto a la pantalla del ergómetro / cuenta remadas (Gemini lee los datos)**, energía y esfuerzo percibido, mis datos con evolución, calendario de competiciones, barcos del club e incidencias, calculadora de parcial y vatios.

No necesita compilar nada: son archivos estáticos (HTML + CSS + JS).

## Probarla

Abrí `index.html` desde un servidor (GitHub Pages, o en la compu `python3 -m http.server` y entrá a `http://localhost:8000`).
En la pantalla de inicio está **"Probá la demo"**: entrás como entrenador o como cualquier deportista con datos de ejemplo guardados en tu navegador.

## Publicar en GitHub Pages

Settings → Pages → *Deploy from a branch* → rama y carpeta `/ (root)`.

## Cuentas reales (Supabase)

1. En Supabase → **SQL Editor**, pegá y ejecutá `supabase/schema.sql`. Crea las tablas `clubes`, `miembros` y `registros` con permisos por rol. No toca las tablas de la versión anterior.
2. `js/config.js` ya apunta a tu proyecto. Si querés que la gente entre con un nombre de usuario (sin email), en Supabase → Authentication → Providers → Email desactivá **Confirm email**.
3. El entrenador se registra con **"Crear un club nuevo"**. En *Club* ve el **código del club**.
4. Deportistas y otros entrenadores se registran con **"Unirme a un club"** + el código. Aparecen en *Solicitudes*; el entrenador los aprueba y les asigna equipo.

Permisos: el entrenador puede editar todo su club; el deportista solo puede escribir sus resultados, su asistencia, su ficha y reportar incidencias.

## Foto + IA (Gemini)

1. Creá una clave gratis en <https://aistudio.google.com/apikey>.
2. Entrando como entrenador: **Club → Inteligencia artificial**, pegá la clave y guardá. Queda en la base de datos del club (no en el código público).
3. El deportista toca **Ergo → Cámara/Galería**, saca foto a la pantalla del PM5 (resumen o intervalos, puede subir varias) o del SpeedCoach/CoxBox. La app muestra las series leídas para revisar, pregunta energía/esfuerzo y lo envía.

Los modelos que se prueban (y en qué orden) están en `js/config.js`.

## Estructura

```
index.html            entrada
css/app.css           estilos
js/config.js          Supabase + modelos de Gemini
js/util.js            fechas, tiempos de remo, modales, íconos
js/logic.js           cálculos (parcial, vatios, asistencia, mejores marcas)
js/store.js           datos: modo demo (localStorage) o Supabase
js/seed.js            datos de ejemplo
js/gemini.js          lectura de fotos con IA
js/charts.js          gráficos SVG
js/registro.js        editor de resultados
js/coach.js, coach2.js  panel del entrenador
js/athlete.js         app del deportista
supabase/schema.sql   base de datos
```
