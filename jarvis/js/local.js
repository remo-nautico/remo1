// Órdenes que funcionan sin clave de IA y sin internet (menos el clima).
import { datos } from './estado.js';
import { acciones } from './herramientas.js';

const NUM = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, quince: 15, veinte: 20, treinta: 30, cuarenta: 40, cincuenta: 50 };
const UNIDAD = { s: 1, m: 60, h: 3600 };

export function duracion(frase) {
  let total = 0;
  let resto = frase.replace(/media hora/g, '30 minutos').replace(/\by media\b/g, 'y 30 minutos');
  if (/minutos? y 30 minutos/.test(resto)) resto = resto.replace(/y 30 minutos/, 'y 30 segundos');
  for (const [, n, u] of resto.matchAll(/(\d+(?:[.,]\d+)?|[a-záéíóú]+)\s+(segundo|minuto|hora)s?/g)) {
    total += (NUM[n] ?? (parseFloat(n.replace(',', '.')) || 0)) * UNIDAD[u[0]];
  }
  return Math.round(total);
}

export async function ordenLocal(original) {
  const texto = original.trim().replace(/[¿?¡!.]+/g, '').trim();
  const s = texto.toLowerCase();
  let m;

  if (/temporizador|timer|avis[aá]me|record[aá]me|alarma/.test(s)) {
    const segundos = duracion(s);
    if (segundos) {
      m = s.match(/(?:record[aá]me|avis[aá]me)\s+(?:que\s+)?(.+?)\s+(?:en|dentro de)\s/) || s.match(/(?:minutos?|segundos?|horas?|media)\s+(?:para|que)\s+(.+)$/);
      const nombre = m ? m[1][0].toUpperCase() + m[1].slice(1) : 'Temporizador';
      acciones.crear_aviso({ nombre, segundos });
      return `Aviso puesto. Suena a las ${new Date(Date.now() + segundos * 1000).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}.`;
    }
    return 'Decime en cuánto tiempo. Por ejemplo: «avisame en 10 minutos».';
  }
  if ((m = texto.match(/^(?:agreg[aá]|anot[aá]|sum[aá])(?:me)?\s+(?:(?:una?\s+)?tarea:?\s+)?(.+?)(?:\s+a\s+(?:la lista|mis tareas|las tareas))?$/i))) {
    acciones.agregar_tarea({ texto: m[1] });
    return `Anotado: ${m[1]}.`;
  }
  if ((m = texto.match(/^record[aá] que\s+(.+)$/i))) {
    acciones.recordar_dato({ texto: m[1] });
    return 'Lo voy a recordar.';
  }
  if (/tareas|pendiente/.test(s)) {
    const p = datos.tareas.filter((x) => !x.hecha);
    return p.length ? `Tenés ${p.length} ${p.length === 1 ? 'pendiente' : 'pendientes'}: ${p.map((x) => x.texto).join('; ')}.` : 'No tenés tareas pendientes.';
  }
  if (/clima|tiempo hace|pron[oó]stico|temperatura|llover|llueve/.test(s)) {
    m = texto.match(/\ben\s+([\p{L} ]+)$/u);
    const c = await acciones.ver_clima({ ciudad: m?.[1] });
    return `${c.lugar}: ${c.temperatura} grados, ${c.estado.toLowerCase()}. Hoy, máxima de ${c.dias[0].max} y mínima de ${c.dias[0].min}, con ${c.dias[0].lluvia ?? 0}% de probabilidad de lluvia.`;
  }
  if (/\bhora\b/.test(s)) return `Son las ${new Date().toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}.`;
  if (/qu[eé] d[ií]a|\bfecha\b/.test(s)) return `Hoy es ${new Date().toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}.`;
  if ((m = texto.match(/^(?:busc[aá]|googl[eé][aá])(?:me)?\s+(.+)$/i))) {
    acciones.abrir_sitio({ url: `https://www.google.com/search?q=${encodeURIComponent(m[1])}` });
    return `Búsqueda lista: ${m[1]}.`;
  }
  if ((m = s.match(/^abr[ií](?:me)?\s+(.+)$/))) {
    const sitio = m[1].replace(/\s+/g, '');
    acciones.abrir_sitio({ url: `https://${sitio.includes('.') ? sitio : `www.${sitio}.com`}` });
    return `Abriendo ${m[1]}.`;
  }
  return null;
}
