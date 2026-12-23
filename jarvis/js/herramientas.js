// Lo que JARVIS puede hacer. Lo usan la IA (function calling) y las órdenes locales.
import { datos, guardar, nuevoId } from './estado.js';
import { clima, buscarLugar } from './clima.js';

const t = (description) => ({ type: 'STRING', description });
const f = (name, description, properties = {}, required = []) => (
  Object.keys(properties).length ? { name, description, parameters: { type: 'OBJECT', properties, required } } : { name, description });

export const DECLARACIONES = [
  f('crear_aviso', 'Crea un temporizador o recordatorio que suena en pantalla. Usá "segundos" para duraciones y "fecha_hora" para un momento puntual; uno de los dos.', {
    nombre: t('Para qué es, corto'), segundos: { type: 'NUMBER', description: 'Duración en segundos' }, fecha_hora: t('Hora local, AAAA-MM-DDTHH:MM'),
  }, ['nombre']),
  f('quitar_aviso', 'Cancela o apaga un aviso.', { id: t('id del aviso') }, ['id']),
  f('agregar_tarea', 'Agrega una tarea a la lista.', { texto: t('La tarea') }, ['texto']),
  f('completar_tarea', 'Marca una tarea como hecha.', { id: t('id de la tarea') }, ['id']),
  f('borrar_tarea', 'Borra una tarea de la lista.', { id: t('id de la tarea') }, ['id']),
  f('recordar_dato', 'Guarda para siempre un dato o preferencia que la persona quiere que recuerdes.', { texto: t('El dato, en una frase') }, ['texto']),
  f('olvidar_dato', 'Borra un dato de la memoria.', { id: t('id del dato') }, ['id']),
  f('ver_clima', 'Clima actual y pronóstico de 4 días. Sin ciudad usa la de la persona.', { ciudad: t('Ciudad, opcional') }),
  f('buscar_web', 'Busca en internet información actual: noticias, resultados, precios, datos recientes.', { consulta: t('Qué buscar') }, ['consulta']),
  f('abrir_sitio', 'Abre una página web en otra pestaña.', { url: t('Dirección completa con https://') }, ['url']),
];

// Qué panel se ilumina con cada herramienta
export const PANEL = {
  crear_aviso: 'p-avisos', quitar_aviso: 'p-avisos', agregar_tarea: 'p-tareas', completar_tarea: 'p-tareas', borrar_tarea: 'p-tareas',
  recordar_dato: 'p-memoria', olvidar_dato: 'p-memoria', ver_clima: 'p-clima',
};

const quitar = (lista, id) => {
  const i = datos[lista].findIndex((x) => x.id === id);
  if (i < 0) throw new Error('No existe ese id.');
  const [x] = datos[lista].splice(i, 1);
  guardar();
  return { ok: true, quitado: x.nombre || x.texto };
};
const agregar = (lista, texto, extra) => {
  const limpio = String(texto || '').trim().slice(0, 300);
  if (!limpio) throw new Error('Falta el texto.');
  const x = { id: nuevoId(), texto: limpio, ...extra };
  datos[lista].push(x);
  guardar();
  return { ok: true, id: x.id };
};

export const acciones = {
  crear_aviso({ nombre, segundos, fecha_hora }) {
    const ahora = Date.now();
    const fin = segundos ? ahora + Number(segundos) * 1000 : new Date(fecha_hora).getTime();
    if (!Number.isFinite(fin) || fin <= ahora) throw new Error('El momento del aviso no es válido o ya pasó.');
    const a = { id: nuevoId(), nombre: String(nombre || 'Temporizador').slice(0, 120), creado: ahora, fin };
    datos.avisos.push(a);
    datos.avisos.sort((x, y) => x.fin - y.fin);
    guardar();
    if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission()?.catch?.(() => {});
    return { ok: true, id: a.id, suena: new Date(fin).toLocaleString('es') };
  },
  quitar_aviso: ({ id }) => quitar('avisos', id),
  agregar_tarea: ({ texto }) => agregar('tareas', texto, { hecha: false }),
  completar_tarea({ id }) {
    const x = datos.tareas.find((y) => y.id === id);
    if (!x) throw new Error('No existe ese id.');
    x.hecha = true;
    guardar();
    return { ok: true };
  },
  borrar_tarea: ({ id }) => quitar('tareas', id),
  recordar_dato: ({ texto }) => agregar('memoria', texto),
  olvidar_dato: ({ id }) => quitar('memoria', id),
  async ver_clima({ ciudad } = {}) {
    if (ciudad) return clima(await buscarLugar(ciudad));
    if (!datos.ajustes.lugar) throw new Error('No sé en qué ciudad estás. Decime una o cargala en Ajustes.');
    return clima(datos.ajustes.lugar);
  },
  abrir_sitio({ url }) {
    const u = new URL(url);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error('Solo puedo abrir páginas web.');
    // Tras una orden de voz el navegador suele bloquear la pestaña: siempre queda el enlace en la charla.
    const abierta = window.open(u.href, '_blank');
    if (abierta) abierta.opener = null;
    dispatchEvent(new CustomEvent('jarvis:enlace', { detail: u.href }));
    return { ok: true, nota: abierta ? 'Abierta.' : 'El navegador bloqueó la pestaña; el enlace quedó en la charla para tocarlo.' };
  },
};
