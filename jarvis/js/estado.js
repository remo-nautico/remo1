// Lo que JARVIS recuerda entre visitas. Vive solo en este navegador.
const CLAVE = 'jarvis:v1';
const base = {
  ajustes: { clave: '', nombre: '', voz: '', hablar: true, lugar: null }, // lugar: {nombre, lat, lon}
  tareas: [],   // {id, texto, hecha}
  avisos: [],   // {id, nombre, creado, fin, sonando}
  memoria: [],  // {id, texto}
};

let guardado = {};
try { guardado = JSON.parse(localStorage.getItem(CLAVE)) || {}; } catch { /* sin almacenamiento */ }

export const datos = { ...base, ...guardado, ajustes: { ...base.ajustes, ...guardado.ajustes } };

const oyentes = new Set();
export const alCambiar = (fn) => oyentes.add(fn);
export function guardar() {
  try { localStorage.setItem(CLAVE, JSON.stringify(datos)); } catch { /* modo privado o lleno */ }
  oyentes.forEach((fn) => fn());
}
export const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
