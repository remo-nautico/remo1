// Oído (SpeechRecognition), habla (speechSynthesis) y nivel de audio para el núcleo.
import { datos } from './estado.js';

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const puedeOir = !!SR;
export const puedeHablar = 'speechSynthesis' in window;
const TACTIL = matchMedia('(pointer: coarse)').matches;
const LLAMADO = /(?:^|[\s,¿¡])(?:jarvis|yarvis|jarbis|harvis|charvis|yervis)(?![\p{L}])[\s,.:;!¡¿?]*/iu;

// ---------- Oído ----------
let on = {};           // {parcial, orden, turno, error}
let rec = null;
let vigia = false;     // espera que digan "Jarvis"
let turnoHasta = 0;    // mientras no venza, lo que se diga es una orden
let pausado = false;   // no se escucha a sí mismo

const enTurno = () => Date.now() < turnoHasta;
export const conectar = (oyentes) => { on = oyentes; };

function arrancar() {
  if (!SR || rec || pausado) return;
  const r = new SR();
  rec = r;
  r.lang = 'es-AR';
  r.interimResults = true;
  r.onresult = (e) => {
    const res = e.results[e.results.length - 1];
    const dicho = res[0].transcript.trim();
    const llamado = dicho.match(LLAMADO);
    if (!enTurno() && !(vigia && llamado)) return; // sin llamado no se muestra ni se envía nada
    const orden = llamado ? dicho.slice(llamado.index + llamado[0].length) : dicho;
    pulso(0.5);
    if (!res.isFinal) return on.parcial(orden);
    if (orden) { turnoHasta = 0; on.orden(orden); } else abrirTurno();
  };
  r.onerror = (e) => {
    if (e.error === 'no-speech' || e.error === 'aborted') return;
    vigia = false; turnoHasta = 0;
    on.error({
      'not-allowed': 'No tengo permiso para usar el micrófono. Habilitalo en el navegador.',
      'service-not-allowed': 'Este navegador no permite el reconocimiento de voz. Podés escribir.',
      'audio-capture': 'No encuentro un micrófono.',
      network: 'El reconocimiento de voz necesita conexión.',
    }[e.error] || 'Falló el reconocimiento de voz.');
  };
  r.onend = () => {
    if (rec !== r) return;
    rec = null;
    if (pausado) return;
    if (vigia || enTurno()) setTimeout(arrancar, 250);
    if (!enTurno()) on.turno(false);
    if (!vigia && !enTurno()) cerrarMic();
  };
  try { r.start(); } catch { rec = null; }
}

function soltar() {
  const r = rec;
  rec = null;
  try { r?.abort(); } catch { /* ya terminó */ }
}

export function abrirTurno() {
  if (!SR) return on.error('Este navegador no reconoce voz. Usá Chrome, Edge o Safari, o escribí la orden.');
  pausado = false;
  turnoHasta = Date.now() + 8000;
  bip(880);
  on.turno(true);
  abrirMic();
  arrancar();
}
export function cerrarTurno() {
  turnoHasta = 0;
  on.turno(false);
  if (!vigia) { soltar(); cerrarMic(); }
}
export function ponerVigia(si) {
  vigia = si && puedeOir;
  if (vigia) { abrirMic(); arrancar(); } else if (!enTurno()) { soltar(); cerrarMic(); }
  return vigia;
}
export function pausar() { pausado = true; turnoHasta = 0; soltar(); }
export function reanudar() { pausado = false; if (vigia) arrancar(); else cerrarMic(); }

// ---------- Nivel de audio ----------
let ctx, analizador, flujo, pidiendo = false;
let energia = 0;
const bandas = new Uint8Array(64);
export const pulso = (n) => { energia = Math.min(1, energia + n); };

export function audio() { // el navegador exige un toque previo
  ctx ||= new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
async function abrirMic() {
  // En celulares, abrir el micrófono dos veces rompe el reconocimiento: ahí el núcleo late con cada palabra.
  if (TACTIL || flujo || pidiendo || !navigator.mediaDevices) return;
  pidiendo = true;
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (!vigia && !enTurno()) { s.getTracks().forEach((p) => p.stop()); return; }
    flujo = s;
    analizador = audio().createAnalyser();
    analizador.fftSize = 128;
    ctx.createMediaStreamSource(s).connect(analizador);
  } catch { /* el reconocimiento informa el error de permiso */ } finally { pidiendo = false; }
}
function cerrarMic() {
  flujo?.getTracks().forEach((p) => p.stop());
  flujo = analizador = null;
}
export function nivel() {
  energia *= 0.93;
  if (!analizador || pausado) return { n: energia, bandas: null };
  analizador.getByteFrequencyData(bandas);
  let suma = 0;
  for (let i = 1; i < 32; i++) suma += bandas[i];
  return { n: Math.max(energia, Math.min(1, suma / 31 / 140)), bandas };
}

export function bip(hz, dur = 0.12, cuando = 0, vol = 0.08) {
  try {
    const c = audio();
    const o = c.createOscillator();
    const g = c.createGain();
    const t = c.currentTime + cuando;
    o.frequency.value = hz;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination);
    o.start(t); o.stop(t + dur);
  } catch { /* sin audio */ }
}
export const alarma = () => [0, 0.18, 0.36].forEach((d, i) => bip([988, 1319, 988][i], 0.16, d, 0.2));

// ---------- Habla ----------
export const voces = () => (puedeHablar ? speechSynthesis.getVoices().filter((v) => /^es/i.test(v.lang)) : []);
function voz() {
  const v = voces();
  return v.find((x) => x.voiceURI === datos.ajustes.voz)
    || v.find((x) => /jorge|diego|juan|carlos|tom[aá]s|pablo|[aá]lvaro|male/i.test(x.name) && !/female/i.test(x.name))
    || v.find((x) => /^es[-_]AR/i.test(x.lang)) || v[0];
}
let tanda = 0;
export function callar() { tanda++; if (puedeHablar) speechSynthesis.cancel(); }

export async function hablar(texto) {
  if (!puedeHablar) return;
  callar();
  const mia = tanda;
  const limpio = texto.replace(/https?:\/\/\S+/g, '').replace(/[*_#`]/g, '');
  // Por frases: Chrome corta las locuciones largas
  for (const frase of limpio.match(/[^.!?\n]+[.!?]*/g) || []) {
    if (mia !== tanda) return;
    if (!/[\p{L}\d]/u.test(frase)) continue;
    await new Promise((fin) => {
      const u = new SpeechSynthesisUtterance(frase);
      const v = voz();
      if (v) u.voice = v;
      u.lang = v?.lang || 'es-AR';
      u.pitch = 0.85; u.rate = 1.05;
      const seguro = setTimeout(fin, 3000 + frase.length * 130); // onend a veces no llega
      u.onstart = u.onboundary = () => pulso(0.4);
      u.onend = u.onerror = () => { clearTimeout(seguro); fin(); };
      speechSynthesis.speak(u);
    });
  }
}
