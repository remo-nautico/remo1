// El reactor y los haces que lo unen a los paneles, en un canvas de pantalla completa.
import { nivel } from './voz.js';
import { datos } from './estado.js';

const lienzo = document.getElementById('lienzo');
const hueco = document.getElementById('nucleo');
const g = lienzo.getContext('2d');
const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TAU = Math.PI * 2;

const CIAN = [98, 226, 255];
const AMBAR = [255, 179, 71];
const MODO = { // color, velocidad de giro, agitación base
  reposo: [CIAN, 0.25, 0.05], escuchando: [CIAN, 0.55, 0.16], pensando: [AMBAR, 2.4, 0.2], hablando: [CIAN, 0.8, 0.14], alarma: [AMBAR, 1.4, 0.4],
};

// Esfera de puntos (espiral de Fibonacci)
const N = 520;
const PUNTOS = Array.from({ length: N }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / N;
  const r = Math.sqrt(1 - y * y);
  const a = i * 2.399963;
  return [Math.cos(a) * r, y, Math.sin(a) * r];
});

let W = 0, H = 0, giro = 0, suave = 0, vel = 0.25, antes = 0, estado = 'reposo';
let color = [...CIAN];
const nacio = performance.now();
const haces = []; // {panel, t}

export const ponerEstado = (e) => { estado = e; };
export function lanzarHaz(id) {
  const panel = document.getElementById(id);
  if (!panel) return;
  if (!quieto) haces.push({ panel, t: 0 });
  panel.classList.remove('activo');
  void panel.offsetWidth; // reinicia la animación
  panel.classList.add('activo');
}

function medir() {
  const d = Math.min(devicePixelRatio || 1, 2);
  W = innerWidth; H = innerHeight;
  lienzo.width = W * d; lienzo.height = H * d;
  g.setTransform(d, 0, 0, d, 0, 0);
}
const rgba = (a, c = color) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
function arco(x, y, r, a, b, ancho, alfa, c) {
  g.beginPath(); g.arc(x, y, r, a, b); g.lineWidth = ancho; g.strokeStyle = rgba(alfa, c); g.stroke();
}
function brillo(x, y, r, alfa, c) {
  const d = g.createRadialGradient(x, y, 0, x, y, r);
  d.addColorStop(0, rgba(alfa, c)); d.addColorStop(1, rgba(0, c));
  g.fillStyle = d; g.fillRect(x - r, y - r, r * 2, r * 2);
}

// Recorrido del haz: sale del aro, quiebra y llega al borde del panel
function ruta(panel, cx, cy, R) {
  const p = panel.getBoundingClientRect();
  if (!p.width || innerWidth <= 1040) return null;
  const izq = p.left + p.width / 2 < cx;
  const x2 = izq ? p.right : p.left;
  const caja = panel.parentElement.getBoundingClientRect();
  const y2 = p.top + 22;
  if (y2 < caja.top || y2 > caja.bottom) return null;
  const s = izq ? -1 : 1;
  const ang = Math.max(-0.85, Math.min(0.85, (y2 - cy) / (R * 2.2)));
  const x1 = cx + s * Math.cos(ang) * R;
  const y1 = cy + Math.sin(ang) * R;
  const xm = x2 - s * Math.min(46, Math.abs(x2 - x1) * 0.4);
  return s * (xm - x1) > 0 ? [[x1, y1], [xm, y2], [x2, y2]] : null;
}
function enRuta([a, b, c], t) {
  const l1 = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const l2 = Math.hypot(c[0] - b[0], c[1] - b[1]);
  const d = t * (l1 + l2);
  const [p, q, k] = d < l1 ? [a, b, d / l1] : [b, c, (d - l1) / (l2 || 1)];
  return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
}

const paneles = [...document.querySelectorAll('.panel')];

function cuadro(ahora) {
  requestAnimationFrame(cuadro);
  if (quieto && ahora - antes < 200) return;
  const dt = Math.max(0, Math.min(0.05, (ahora - antes) / 1000));
  antes = ahora;
  g.clearRect(0, 0, W, H);

  const { n, bandas } = nivel();
  const [meta, v, base] = MODO[estado] || MODO.reposo;
  color = color.map((c, i) => c + (meta[i] - c) * Math.min(1, dt * 5));
  vel += (v - vel) * Math.min(1, dt * 3);
  suave += (Math.max(base, n) - suave) * Math.min(1, dt * 12);
  if (!quieto) giro += dt * vel;

  const caja = hueco.getBoundingClientRect();
  if (caja.bottom < 0) return;
  const cx = caja.left + caja.width / 2;
  const cy = caja.top + caja.height / 2;
  const ini = quieto ? 1 : Math.max(0, Math.min(1, (ahora - nacio) / 1600));
  const abre = 1 - (1 - ini) ** 3; // encendido
  const R = Math.max(40, (Math.min(caja.width, caja.height) / 2 - 8) * (0.6 + 0.4 * abre));

  g.globalCompositeOperation = 'lighter';
  brillo(cx, cy, R * 1.25, 0.16 + suave * 0.25);

  // Uniones con los paneles
  for (const p of paneles) {
    const r = ruta(p, cx, cy, R + 4);
    if (!r) continue;
    g.beginPath(); r.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.lineWidth = 1; g.strokeStyle = rgba(0.22 * abre); g.stroke();
    g.fillStyle = rgba(0.8 * abre); g.fillRect(r[0][0] - 2, r[0][1] - 2, 4, 4);
  }
  for (let i = haces.length - 1; i >= 0; i--) {
    const h = haces[i];
    h.t += dt * 1.6;
    const r = ruta(h.panel, cx, cy, R + 4);
    if (h.t >= 1 || !r) { haces.splice(i, 1); continue; }
    for (let k = 0; k < 6; k++) { const [x, y] = enRuta(r, Math.max(0, h.t - k * 0.025)); brillo(x, y, 14 - k * 2, 0.9 - k * 0.14, CIAN); }
  }

  // Aro exterior: 60 marcas, encendidas hasta el segundo actual
  const f = new Date();
  const seg = f.getSeconds() + f.getMilliseconds() / 1000;
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * TAU - Math.PI / 2;
    if (i / 60 > abre) break;
    const largo = i % 5 ? 0.035 : 0.065;
    const c = Math.cos(a), s = Math.sin(a);
    g.beginPath(); g.moveTo(cx + c * R, cy + s * R); g.lineTo(cx + c * R * (1 - largo), cy + s * R * (1 - largo));
    g.lineWidth = i % 5 ? 1.5 : 2.5; g.strokeStyle = rgba(i <= seg ? 0.95 : 0.22); g.stroke();
  }

  // Aviso más próximo: arco ámbar que se consume
  const a = datos.avisos.find((x) => !x.sonando);
  if (a) {
    const queda = Math.max(0, Math.min(1, (a.fin - Date.now()) / (a.fin - a.creado)));
    arco(cx, cy, R * 0.905, -Math.PI / 2, -Math.PI / 2 + TAU * queda, 4, 0.95, AMBAR);
  }

  // Aros giratorios
  arco(cx, cy, R * 0.86, 0, TAU, 1, 0.25);
  for (let i = 0; i < 3; i++) {
    const b = giro + (i * TAU) / 3;
    arco(cx, cy, R * 0.82, b, b + 1.35 * abre, R * 0.035, 0.5);
    arco(cx, cy, R * 0.82, b + 1.5, b + 1.56, R * 0.035, 0.95);
  }
  for (let i = 0; i < 24; i++) {
    const b = -giro * 1.6 + (i * TAU) / 24;
    arco(cx, cy, R * 0.755, b, b + (i % 4 ? 0.06 : 0.17), R * 0.014, i % 4 ? 0.45 : 0.9);
  }
  arco(cx, cy, R * 0.72, giro * 2.2, giro * 2.2 + 2.1 * abre, 1.5, 0.8);
  arco(cx, cy, R * 0.72, giro * 2.2 + Math.PI, giro * 2.2 + Math.PI + 0.9 * abre, 1.5, 0.8);

  // Onda de voz: barras radiales
  const B = 96;
  g.beginPath();
  for (let i = 0; i < B; i++) {
    const m = i < B / 2 ? i : B - 1 - i;
    const e = bandas ? bandas[1 + (m >> 1)] / 255 : suave * (0.35 + 0.65 * Math.abs(Math.sin(m * 1.7 + ahora * 0.006) * Math.cos(m * 0.6 - ahora * 0.004)));
    const an = (i / B) * TAU + Math.PI / 2;
    const c = Math.cos(an), s = Math.sin(an);
    const r1 = R * 0.56, r2 = r1 + R * (0.008 + 0.13 * e);
    g.moveTo(cx + c * r1, cy + s * r1); g.lineTo(cx + c * r2, cy + s * r2);
  }
  g.lineWidth = Math.max(1.2, R * 0.011); g.strokeStyle = rgba(0.75); g.stroke();

  // Esfera
  const ry = giro * 0.9, rx = 0.45 + Math.sin(giro * 0.3) * 0.25;
  const cyy = Math.cos(ry), syy = Math.sin(ry), cxx = Math.cos(rx), sxx = Math.sin(rx);
  const T = ahora * 0.0016;
  const radio = R * 0.42 * abre;
  for (const [x, y, z] of PUNTOS) {
    const onda = Math.sin(x * 4 + T * 2.1) + Math.sin(y * 5 - T * 1.7) + Math.sin(z * 4.5 + T);
    const q = radio * (1 + onda * 0.11 * (0.25 + suave * 2));
    const x1 = x * cyy + z * syy, z1 = z * cyy - x * syy;
    const y1 = y * cxx - z1 * sxx, z2 = y * sxx + z1 * cxx;
    const prof = (z2 + 1) / 2;
    const p = 0.8 + prof * R * 0.0095;
    g.fillStyle = rgba(0.12 + prof * prof * 0.88);
    g.fillRect(cx + x1 * q - p / 2, cy + y1 * q - p / 2, p, p);
  }
  brillo(cx, cy, radio * (0.75 + suave * 0.5), 0.5 + suave * 0.4);
  brillo(cx, cy, radio * 0.32, 0.9, [225, 250, 255]);
  g.globalCompositeOperation = 'source-over';
}

addEventListener('resize', medir);
medir();
requestAnimationFrame(cuadro);
