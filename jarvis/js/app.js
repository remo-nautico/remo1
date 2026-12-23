import { datos, guardar, alCambiar } from './estado.js';
import { acciones, PANEL } from './herramientas.js';
import { clima, buscarLugar, miUbicacion } from './clima.js';
import { ordenLocal } from './local.js';
import { preguntar, ErrorIA } from './cerebro.js';
import * as voz from './voz.js';
import { ponerEstado, lanzarHaz } from './nucleo.js';

const $ = (id) => document.getElementById(id);
function crear(tag, props = {}, ...hijos) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...hijos);
  return e;
}

// ---------- Estado visible ----------
const NOMBRES = { reposo: 'En espera', escuchando: 'Escuchando', pensando: 'Procesando', hablando: 'Respondiendo', alarma: 'Aviso' };
let estado = 'reposo';
function cambiar(e) {
  if (e === 'reposo' && datos.avisos.some((a) => a.sonando)) e = 'alarma';
  estado = e;
  document.body.dataset.estado = e;
  $('estado').textContent = e === 'reposo' && vigia ? 'Decí «Jarvis»' : NOMBRES[e];
  ponerEstado(e);
}

// ---------- Charla ----------
const charla = $('charla');
let parcial = null;
function decir(texto, clase) {
  const p = crear('p', { className: clase, textContent: texto });
  charla.append(p);
  while (charla.children.length > 80) charla.firstChild.remove();
  charla.scrollTop = charla.scrollHeight;
  return p;
}
function mostrarParcial(texto) {
  if (texto === null) { parcial?.remove(); parcial = null; return; }
  parcial ||= decir('', 'yo parcial');
  parcial.textContent = texto || '…';
  charla.scrollTop = charla.scrollHeight;
}
addEventListener('jarvis:enlace', (e) => {
  charla.append(crear('a', { href: e.detail, target: '_blank', rel: 'noopener', textContent: `Abrir ${new URL(e.detail).hostname}` }));
  charla.scrollTop = charla.scrollHeight;
});

// ---------- Órdenes ----------
let control = null; // la orden en curso
function interrumpir() {
  control?.abort();
  control = null;
  voz.callar();
  voz.cerrarTurno();
  mostrarParcial(null);
  voz.reanudar();
  cambiar('reposo');
}

async function procesar(texto, porVoz = false) {
  interrumpir();
  apagarAlarmas();
  if (/^(par[aá]|basta|silencio|cancel[aá]|callate|deten[eé]te)[.!]?$/i.test(texto.trim())) return;
  const mio = new AbortController();
  control = mio;
  voz.pausar();
  decir(texto, 'yo');
  cambiar('pensando');

  let respuesta;
  let clase = 'el';
  try {
    if (datos.ajustes.clave) {
      respuesta = await preguntar(texto, { senal: mio.signal, alUsar: (n) => PANEL[n] && lanzarHaz(PANEL[n]) });
    } else {
      const antes = JSON.stringify([datos.avisos.length, datos.tareas.length, datos.memoria.length]);
      respuesta = await ordenLocal(texto);
      const [a, t, m] = JSON.parse(antes);
      if (datos.avisos.length > a) lanzarHaz('p-avisos');
      if (datos.tareas.length > t) lanzarHaz('p-tareas');
      if (datos.memoria.length > m) lanzarHaz('p-memoria');
      respuesta ??= 'Para conversar necesito la clave de Gemini: cargala en Ajustes. Mientras tanto puedo con la hora, el clima, avisos, tareas y abrir páginas.';
    }
  } catch (e) {
    if (mio.signal.aborted) return;
    clase = 'el error';
    respuesta = e instanceof ErrorIA ? e.message
      : e instanceof TypeError || e.name === 'TimeoutError' ? 'No tengo conexión con el servicio. Probá de nuevo en un momento.' : e.message;
  }
  if (mio.signal.aborted) return;
  decir(respuesta, clase);
  await responder(respuesta);
  if (mio.signal.aborted) return;
  control = null;
  voz.reanudar();
  cambiar('reposo');
  if (porVoz && clase === 'el' && /\?\s*$/.test(respuesta)) voz.abrirTurno(); // preguntó algo: sigue escuchando
}
async function responder(texto) {
  if (!datos.ajustes.hablar) return;
  cambiar('hablando');
  await voz.hablar(texto);
}

let vigia = false;
voz.conectar({
  parcial: mostrarParcial,
  orden: (t) => { mostrarParcial(null); procesar(t, true); },
  turno: (si) => {
    if (si) { mostrarParcial(null); cambiar('escuchando'); } else if (estado === 'escuchando') { mostrarParcial(null); cambiar('reposo'); }
  },
  error: (m) => { mostrarParcial(null); decir(m, 'el error'); marcarVigia(false); cambiar('reposo'); sistema(); },
});
function marcarVigia(si) {
  vigia = si;
  $('b-vigia').setAttribute('aria-pressed', si);
  if (estado === 'reposo') cambiar('reposo');
}

function tocar() {
  if (apagarAlarmas()) return cambiar('reposo');
  if (estado !== 'reposo') return interrumpir();
  voz.abrirTurno();
}
$('nucleo').onclick = tocar;
$('b-mic').onclick = tocar;
$('b-vigia').onclick = () => {
  if (!voz.puedeOir) return decir('Este navegador no reconoce voz. Usá Chrome, Edge o Safari, o escribí la orden.', 'el error');
  voz.audio();
  marcarVigia(voz.ponerVigia(!vigia));
};
$('b-paneles').onclick = () => $('paneles').scrollIntoView();
$('orden').onsubmit = (e) => {
  e.preventDefault();
  const t = $('texto').value.trim();
  if (!t) return;
  $('texto').value = '';
  procesar(t);
};
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('ajustes').open) { apagarAlarmas(); interrumpir(); } });

// ---------- Avisos ----------
function apagarAlarmas() {
  const quedan = datos.avisos.filter((a) => !a.sonando);
  if (quedan.length === datos.avisos.length) return false;
  datos.avisos = quedan;
  guardar();
  return true;
}
let ultimaAlarma = 0;
function revisarAvisos() {
  const ahora = Date.now();
  const nuevos = datos.avisos.filter((a) => !a.sonando && a.fin <= ahora);
  for (const a of nuevos) {
    a.sonando = true;
    const tarde = ahora - a.fin > 90000;
    decir(tarde ? `Aviso de las ${new Date(a.fin).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}, cuando no estaba abierto: ${a.nombre}.` : `Aviso: ${a.nombre}.`, 'el');
    try { if (window.Notification?.permission === 'granted') new Notification('JARVIS', { body: a.nombre, icon: 'icon.svg' }); } catch { /* Android no lo permite desde la página */ }
  }
  if (nuevos.length) {
    guardar();
    lanzarHaz('p-avisos');
    if (estado === 'reposo') cambiar('alarma');
  }
  // Suena cada 2 s, como mucho un minuto
  const suena = datos.avisos.some((a) => a.sonando && ahora - a.fin < 60000);
  if (suena && ahora - ultimaAlarma > 2000) { ultimaAlarma = ahora; voz.alarma(); voz.pulso(0.6); }
  for (const li of $('avisos').children) {
    const a = datos.avisos.find((x) => x.id === li.dataset.id);
    if (a) li.querySelector('time').textContent = a.sonando ? '0:00' : cuenta(a.fin - ahora);
  }
}
function cuenta(ms) {
  const s = Math.ceil(ms / 1000);
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
  if (h >= 24) return `${Math.floor(h / 24)} d ${h % 24} h`;
  return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(s % 60).padStart(2, '0')}`;
}

// ---------- Paneles ----------
const equis = (nombre, fn) => crear('button', { type: 'button', textContent: '×', ariaLabel: `Quitar ${nombre}`, onclick: fn });
function listar(id, items, vacio) {
  $(id).replaceChildren(...(items.length ? items : [crear('li', { className: 'vacio', textContent: vacio })]));
}
function pintar() {
  listar('avisos', datos.avisos.map((a) => {
    const li = crear('li', { className: a.sonando ? 'sonando' : '' }, crear('span', { textContent: a.nombre }), crear('time'),
      equis(a.nombre, () => { acciones.quitar_aviso({ id: a.id }); if (estado === 'alarma') cambiar('reposo'); }));
    li.dataset.id = a.id;
    li.querySelector('time').textContent = a.sonando ? '0:00' : cuenta(a.fin - Date.now());
    return li;
  }), '«Avisame en 10 minutos»');
  listar('tareas', datos.tareas.map((t) => crear('li', { className: t.hecha ? 'hecha' : '' },
    crear('input', { type: 'checkbox', className: 'tilde', checked: t.hecha, ariaLabel: `Hecha: ${t.texto}`, onchange: (e) => { t.hecha = e.target.checked; guardar(); } }),
    crear('span', { textContent: t.texto }), equis(t.texto, () => acciones.borrar_tarea({ id: t.id })))), '«Anotá comprar café»');
  listar('memoria', datos.memoria.map((m) => crear('li', {}, crear('span', { textContent: m.texto }), equis(m.texto, () => acciones.olvidar_dato({ id: m.id })))), '«Recordá que entreno los martes»');
  $('n-avisos').textContent = datos.avisos.length || '';
  $('n-tareas').textContent = datos.tareas.length ? `${datos.tareas.filter((t) => t.hecha).length} de ${datos.tareas.length}` : '';
  $('n-memoria').textContent = datos.memoria.length || '';
}
alCambiar(pintar);

function reloj() {
  const f = new Date();
  $('hm').textContent = `${String(f.getHours()).padStart(2, '0')}:${String(f.getMinutes()).padStart(2, '0')}`;
  $('ss').textContent = String(f.getSeconds()).padStart(2, '0');
  const d = f.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' });
  $('fecha').textContent = d[0].toUpperCase() + d.slice(1);
}

async function pintarClima() {
  const caja = $('clima');
  const { lugar } = datos.ajustes;
  $('lugar').textContent = lugar?.nombre || '';
  if (!lugar) {
    const b = crear('button', { type: 'button', textContent: 'Usar mi ubicación' });
    b.onclick = async () => {
      b.disabled = true; b.textContent = 'Ubicando…';
      try { datos.ajustes.lugar = await miUbicacion(); guardar(); } catch (e) { decir(e.message, 'el error'); }
      pintarClima();
    };
    return caja.replaceChildren(b);
  }
  try {
    const c = await clima(lugar);
    caja.replaceChildren(
      crear('div', { className: 'ahora' }, crear('b', { textContent: `${c.temperatura}°` }),
        crear('span', {}, crear('em', { textContent: c.estado }), `Sensación ${c.sensacion}°, viento ${c.viento_kmh} km/h`)),
      crear('ul', { className: 'horas' }, ...c.horas.map((h) => crear('li', {}, `${h.hora} h`, crear('b', { textContent: `${h.temperatura}°` }), h.lluvia == null ? '' : `${h.lluvia}%`))),
    );
    caja.querySelector('.horas').title = 'Temperatura y probabilidad de lluvia';
  } catch {
    caja.replaceChildren(crear('p', { className: 'vacio', textContent: 'Sin datos del clima por ahora.' }));
  }
}

let bateria = null;
navigator.getBattery?.().then((b) => { bateria = b; b.onlevelchange = b.onchargingchange = sistema; sistema(); }).catch(() => {});
function sistema() {
  const filas = [
    ['Inteligencia', datos.ajustes.clave ? 'Gemini' : 'Sin clave', !datos.ajustes.clave],
    ['Oído', voz.puedeOir ? 'Listo' : 'No disponible', !voz.puedeOir],
    ['Voz', !datos.ajustes.hablar ? 'En silencio' : voz.voces().length ? 'Lista' : 'Sin voz en español', datos.ajustes.hablar && !voz.voces().length],
    ['Red', navigator.onLine ? 'En línea' : 'Sin conexión', !navigator.onLine],
  ];
  if (bateria) filas.push(['Batería', `${Math.round(bateria.level * 100)}%${bateria.charging ? ', cargando' : ''}`, bateria.level < 0.2 && !bateria.charging]);
  $('sistema').replaceChildren(...filas.map(([k, v, mal]) => crear('div', {}, crear('dt', { textContent: k }), crear('dd', { textContent: v, className: mal ? 'mal' : '' }))));
}
addEventListener('online', () => { sistema(); pintarClima(); });
addEventListener('offline', sistema);
if (voz.puedeHablar) speechSynthesis.addEventListener?.('voiceschanged', sistema);

// ---------- Ajustes ----------
const dlg = $('ajustes');
$('b-ajustes').onclick = () => {
  const a = datos.ajustes;
  $('a-clave').value = a.clave;
  $('a-nombre').value = a.nombre;
  $('a-ciudad').value = a.lugar?.nombre || '';
  $('a-hablar').checked = a.hablar;
  $('a-error').textContent = '';
  $('a-voz').replaceChildren(new Option('Automática', ''), ...voz.voces().map((v) => new Option(`${v.name} (${v.lang})`, v.voiceURI)));
  $('a-voz').value = a.voz;
  dlg.showModal();
};
$('a-cancelar').onclick = () => dlg.close();
$('a-probar').onclick = async () => {
  const previa = datos.ajustes.voz;
  datos.ajustes.voz = $('a-voz').value;
  const fin = voz.hablar('Todos los sistemas en línea.');
  datos.ajustes.voz = previa;
  await fin;
};
$('f-ajustes').onsubmit = async (e) => {
  e.preventDefault();
  const a = datos.ajustes;
  const ciudad = $('a-ciudad').value.trim();
  let lugar = a.lugar;
  if (ciudad !== (a.lugar?.nombre || '')) {
    try { lugar = ciudad ? await buscarLugar(ciudad) : null; } catch (err) {
      $('a-error').textContent = err instanceof TypeError ? 'No pude buscar la ciudad: sin conexión.' : err.message;
      return;
    }
  }
  Object.assign(a, { clave: $('a-clave').value.trim(), nombre: $('a-nombre').value.trim(), voz: $('a-voz').value, hablar: $('a-hablar').checked, lugar });
  guardar();
  sistema();
  pintarClima();
  dlg.close();
};

// ---------- Encendido ----------
reloj(); pintar(); sistema(); pintarClima(); cambiar('reposo');
setInterval(() => { reloj(); revisarAvisos(); }, 500);
setInterval(pintarClima, 15 * 60000);
{
  const h = new Date().getHours();
  const saludo = h < 6 || h >= 20 ? 'Buenas noches' : h < 13 ? 'Buenos días' : 'Buenas tardes';
  const n = datos.tareas.filter((t) => !t.hecha).length;
  decir(`${saludo}${datos.ajustes.nombre ? `, ${datos.ajustes.nombre}` : ''}. ${n ? `Hay ${n} ${n === 1 ? 'tarea pendiente' : 'tareas pendientes'}.` : 'Estoy a disposición.'}`, 'el');
}
