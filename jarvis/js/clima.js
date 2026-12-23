// Clima real de Open-Meteo (gratis, sin clave).
const CODIGOS = [
  [0, 'Despejado'], [1, 'Mayormente despejado'], [2, 'Parcialmente nublado'], [3, 'Nublado'], [48, 'Niebla'],
  [57, 'Llovizna'], [65, 'Lluvia'], [67, 'Lluvia helada'], [77, 'Nieve'], [82, 'Chaparrones'], [86, 'Nevadas'], [99, 'Tormenta'],
];
const describir = (c) => (CODIGOS.find(([max]) => c <= max) || [0, 'Sin datos'])[1];

async function pedir(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error('El servicio del clima no responde.');
  return r.json();
}

export async function buscarLugar(ciudad) {
  const d = await pedir(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=es&name=${encodeURIComponent(ciudad)}`);
  const l = d.results?.[0];
  if (!l) throw new Error(`No encontré la ciudad "${ciudad}".`);
  return { nombre: l.name, lat: l.latitude, lon: l.longitude };
}

export function miUbicacion() {
  return new Promise((ok, mal) => {
    if (!navigator.geolocation) return mal(new Error('Este navegador no da la ubicación.'));
    navigator.geolocation.getCurrentPosition(
      // Dos decimales (~1 km) alcanzan para el clima
      (p) => ok({ nombre: 'Tu ubicación', lat: +p.coords.latitude.toFixed(2), lon: +p.coords.longitude.toFixed(2) }),
      () => mal(new Error('No pude obtener la ubicación. Cargá tu ciudad en Ajustes.')),
      { timeout: 10000, maximumAge: 600000 },
    );
  });
}

export async function clima({ nombre, lat, lon }) {
  const d = await pedir(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}`
    + '&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code'
    + '&hourly=temperature_2m,precipitation_probability'
    + '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max'
    + '&forecast_days=4&timezone=auto');
  const c = d.current;
  const desde = d.hourly.time.findIndex((t) => t > c.time);
  return {
    lugar: nombre,
    temperatura: Math.round(c.temperature_2m),
    sensacion: Math.round(c.apparent_temperature),
    humedad: c.relative_humidity_2m,
    viento_kmh: Math.round(c.wind_speed_10m),
    estado: describir(c.weather_code),
    horas: [0, 3, 6, 9, 12].map((n) => desde + n).filter((i) => d.hourly.time[i]).map((i) => ({
      hora: d.hourly.time[i].slice(11, 13), temperatura: Math.round(d.hourly.temperature_2m[i]), lluvia: d.hourly.precipitation_probability[i],
    })),
    dias: d.daily.time.map((f, i) => ({
      fecha: f, estado: describir(d.daily.weather_code[i]), max: Math.round(d.daily.temperature_2m_max[i]),
      min: Math.round(d.daily.temperature_2m_min[i]), lluvia: d.daily.precipitation_probability_max[i],
    })),
  };
}
