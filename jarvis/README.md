# JARVIS

Asistente por voz con interfaz futurista. Son archivos estáticos, sin nada que compilar, y es independiente de REMO.

- **Probarla en la compu**: `python3 -m http.server` en la raíz del repo y abrir <http://localhost:8000/jarvis/>.
- **Publicada**: con GitHub Pages queda en `/jarvis/`.
- **Clave**: en *Ajustes* se pega una clave gratis de <https://aistudio.google.com/apikey>. Se guarda solo en ese navegador (localStorage); nunca va en el repo. Sin clave funcionan la hora, el clima, los avisos, las tareas, la memoria y abrir páginas.
- **Hablar**: tocar el núcleo, o *Activar por voz* y decir «Jarvis, …». Tocar el núcleo o `Esc` interrumpe.

Límites: los avisos suenan solo con la página abierta; el reconocimiento de voz depende del navegador (Chrome, Edge o Safari) y puede enviar el audio a su proveedor; en Android, *Activar por voz* puede hacer un pitido cada vez que vuelve a escuchar.

| Archivo | Qué hace |
|---|---|
| `js/nucleo.js` | Reactor, esfera y haces hacia los paneles (canvas) |
| `js/voz.js` | Escuchar, hablar y medir el nivel de audio |
| `js/cerebro.js` | Conversación con Gemini y uso de herramientas |
| `js/herramientas.js` | Lo que puede hacer; para sumar una habilidad, declararla y agregar su acción acá |
| `js/local.js` | Órdenes que funcionan sin clave |
| `js/estado.js`, `js/clima.js`, `js/app.js` | Datos guardados, clima y pantalla |
