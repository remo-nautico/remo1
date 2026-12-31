/* ============================================================
   REMO · Contador de uso de la IA (Claude y Gemini)
   ------------------------------------------------------------
   Google no dice cuántos pedidos gratis quedan, así que la app los
   cuenta. Cada celular guarda su fila en la colección "usoia" (ver
   js/store.js) y se suman las de todo el club.
   - El límite es por día y por modelo, y se renueva a la medianoche
     de California.
   - El límite real se aprende del error 429 que manda Google cuando un
     modelo llega al tope. Hasta entonces se usa uno estimado.
   - Se cuenta aparte por clave: "club" (la de Supabase) o la huella de
     una clave temporal (nunca la clave).
   Fila: { deportistaId, dia, usos: { clave: { modelo: n } },
           agotados: { clave: { modelo: true } },
           topes: { clave: { modelo: { n, cuando } } }, alias: { pedido: real },
           claude: { mes, n, usd, modelo, cuando }, claudeError: { txt, cuando } }
   Claude no tiene cuota diaria (es pago por uso): se cuentan los pedidos
   del mes y un gasto aproximado. La función de Supabase escribe lo mismo.
   ============================================================ */
const UsoIA = (() => {
  const CFG = window.REMO_CONFIG || {};
  const MODELOS = CFG.GEMINI_MODELOS || ['gemini-flash-latest', 'gemini-2.5-flash'];
  const ESTIMADO = CFG.GEMINI_TOPE_ESTIMADO || 20;
  const FOTOS_POR_PEDIDO = 3;
  const APARATO_LS = 'remo-aparato';

  /* ---------------- Día de Google (hora de California) ---------------- */
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  const partes = (t) => Object.fromEntries(fmt.formatToParts(t).map((p) => [p.type, p.value]));
  function dia(t = Date.now()) { const p = partes(t); return `${p.year}-${p.month}-${p.day}`; }
  // Momento (ms) de la próxima medianoche de California
  function reinicio(t = Date.now()) {
    const p = partes(t);
    const r = Math.floor(t / 1000) * 1000 + (86400 - (p.hour * 3600 + p.minute * 60 + Number(p.second))) * 1000;
    const h = Number(partes(r).hour); // los días que cambia la hora duran 23 o 25 horas
    return h === 23 ? r + 3600e3 : h === 1 ? r - 3600e3 : r;
  }

  // Identifica una clave temporal sin guardarla
  function huella(clave) {
    let h = 0x811c9dc5;
    for (let i = 0; i < clave.length; i++) h = Math.imul(h ^ clave.charCodeAt(i), 0x01000193) >>> 0;
    return 't' + h.toString(36);
  }

  /* ---------------- Contar ---------------- */
  let aparatoMem = '';
  function aparato() {
    try {
      let a = localStorage.getItem(APARATO_LS);
      if (!a) { a = U.uid(''); localStorage.setItem(APARATO_LS, a); }
      return a;
    } catch (e) { return aparatoMem || (aparatoMem = U.uid('')); }
  }
  // Cambia la fila de este celular. Contar nunca puede hacer fallar la lectura de la foto.
  function anotar(fn) {
    try {
      const s = DB.session;
      if (!s || !s.clubId) return;
      const id = `fot_uso_${s.userId}_${aparato()}`;
      const f = JSON.parse(JSON.stringify(DB.get('usoia', id) || { id, topes: {}, alias: {} }));
      f.deportistaId = s.userId; // los permisos de la base lo piden
      if (f.dia !== dia()) { f.dia = dia(); f.usos = {}; f.agotados = {}; }
      fn(f);
      DB.put('usoia', f);
    } catch (e) { console.warn('Contador de la IA', e); }
  }
  const limpio = (m) => String(m || '').replace(/^models\//, '');

  // Un pedido que Gemini respondió bien. real = modelo que contestó ("gemini-flash-latest" es un alias)
  function contar(clave = 'club', pedido, real) {
    anotar((f) => {
      const m = limpio(real) || pedido;
      f.alias[pedido] = m;
      const u = f.usos[clave] = f.usos[clave] || {};
      u[m] = (u[m] || 0) + 1;
      if (f.agotados[clave]) delete f.agotados[clave][m];
    });
  }
  // Error 429: si es el límite del día, queda agotado y se aprende el tope. El límite por minuto no cuenta.
  function limite(clave = 'club', pedido, error) {
    const v = ((error && error.details) || []).flatMap((d) => d.violations || [])
      .find((x) => /PerDay/i.test(x.quotaId || '') && /request/i.test(`${x.quotaId} ${x.quotaMetric}`));
    if (!v) return;
    anotar((f) => {
      const m = limpio(v.quotaDimensions && v.quotaDimensions.model) || aliasClub()[pedido] || pedido;
      f.alias[pedido] = m;
      (f.agotados[clave] = f.agotados[clave] || {})[m] = true;
      if (v.quotaValue != null && Number.isFinite(Number(v.quotaValue))) (f.topes[clave] = f.topes[clave] || {})[m] = { n: Number(v.quotaValue), cuando: new Date().toISOString() };
    });
  }

  const mesDe = (d) => d.slice(0, 7);
  function contarClaude(modelo, usd) {
    anotar((f) => {
      const mes = mesDe(f.dia), c = f.claude && f.claude.mes === mes ? f.claude : { mes, n: 0, usd: 0 };
      f.claude = { mes, n: c.n + 1, usd: c.usd + (usd || 0), sinPrecio: !!c.sinPrecio || usd == null, modelo: limpio(modelo), cuando: new Date().toISOString() };
      f.claudeError = null;
    });
  }
  // Algo que no se arregla solo: clave, saldo, límite de gasto
  const fallaClaude = (txt) => anotar((f) => { f.claudeError = { txt, cuando: new Date().toISOString() }; });

  /* ---------------- Resumen del club ---------------- */
  const filas = () => DB.all('usoia').sort((a, b) => (a.actualizado || '').localeCompare(b.actualizado || ''));
  // La función de Supabase deja una señal cada 10 minutos: si está, las fotos se leen solas
  const servidorActivo = () => { const f = DB.get('usoia', 'fot_uso_servidor'); return !!(f && f.visto) && Date.now() - Date.parse(f.visto) < 25 * 60e3; };
  // Claude en el mes: null si el club no lo usa
  function claude() {
    const l = filas(), mes = mesDe(dia()), c = l.map((f) => f.claude).filter((x) => x && x.mes === mes);
    const serv = DB.get('usoia', 'fot_uso_servidor');
    const errores = l.map((f) => f.claudeError).filter(Boolean).sort((a, b) => a.cuando.localeCompare(b.cuando));
    const e = errores[errores.length - 1], ultima = c.map((x) => x.cuando).sort().pop() || '';
    if (servidorActivo() && serv.version >= 96 ? !serv.claudeActivo : !c.length && !e) return null;
    return { n: c.reduce((n, x) => n + x.n, 0), usd: c.reduce((n, x) => n + x.usd, 0), sinPrecio: c.some((x) => x.sinPrecio),
      modelo: (c.sort((a, b) => a.cuando.localeCompare(b.cuando))[c.length - 1] || {}).modelo || '',
      error: e && e.cuando > ultima && Date.now() - Date.parse(e.cuando) < 24 * 3600e3 ? e.txt : '' };
  }
  const aliasClub = () => Object.assign({}, ...filas().map((f) => f.alias || {}));

  function resumen(clave = 'club') {
    const l = filas(), hoy = l.filter((f) => f.dia === dia()), alias = aliasClub();
    // Dos nombres pueden ser el mismo modelo (y el mismo límite). Un "-latest" que todavía no se usó no se suma.
    const nombres = [...new Set(MODELOS.map((m) => alias[m] || m).filter((m) => !/-latest$/.test(m)))];
    const modelos = nombres.map((m) => {
      const usados = hoy.reduce((n, f) => n + (((f.usos || {})[clave] || {})[m] || 0), 0);
      const topes = l.map((f) => ((f.topes || {})[clave] || {})[m]).filter(Boolean).sort((a, b) => a.cuando.localeCompare(b.cuando));
      const real = topes.length ? topes[topes.length - 1].n : null;
      const agotado = real === 0 || hoy.some((f) => ((f.agotados || {})[clave] || {})[m]);
      const tope = real ?? Math.max(ESTIMADO, usados);
      return { modelo: m, usados, tope, estimado: real === null, agotado, quedan: agotado ? 0 : Math.max(0, tope - usados) };
    });
    const suma = (k) => modelos.reduce((n, m) => n + m[k], 0);
    return { modelos, usados: suma('usados'), tope: suma('tope'), quedan: suma('quedan'), estimado: modelos.some((m) => m.estimado && !m.agotado), agotado: modelos.every((m) => m.agotado) };
  }

  /* ---------------- Pantalla ---------------- */
  function falta(ms) {
    const min = Math.max(1, Math.ceil(ms / 60e3)), h = Math.floor(min / 60);
    return h ? `${h} h ${min % 60} min` : `${min} min`;
  }
  const hora = (t) => { const d = new Date(t); return `${U.pad(d.getHours())}:${U.pad(d.getMinutes())}`; };
  const barra = (quedan, tope, color) => `<div class="progress mt-s"><i style="width:${tope ? Math.min(100, Math.round((quedan / tope) * 100)) : 0}%;background:var(--${color})"></i></div>`;

  function bloque(clave, titulo, corto) {
    const r = resumen(clave), aprox = r.estimado ? '≈ ' : '';
    const color = r.quedan === 0 ? 'red' : r.quedan <= r.tope * 0.2 ? 'amber' : 'green';
    const fotos = r.quedan * FOTOS_POR_PEDIDO;
    return `<div class="row gap wrap" style="align-items:baseline"><div class="grow">${titulo ? `<div class="xs muted">${titulo}</div>` : ''}<b class="${color}">${r.agotado ? 'IA: se llegó al límite de hoy' : r.quedan ? `IA: quedan ${aprox}${r.quedan} de ${r.tope} pedidos hoy` : 'IA: ya se usó lo estimado para hoy'}</b></div>
        <span class="xs muted">${r.quedan ? `hasta ${fotos} fotos · ` : ''}${r.usados} usado${r.usados === 1 ? '' : 's'}</span></div>
      ${barra(r.quedan, r.tope, color)}
      ${corto ? '' : `<div class="col gap-s mt-s">${r.modelos.map((m) => `<div class="row gap xs"><span class="mono grow" style="min-width:0">${U.esc(m.modelo.replace(/^gemini-/, ''))}</span><span class="${m.agotado ? 'red' : 'muted'}">${m.tope === 0 ? 'no incluido en tu plan' : m.agotado ? `agotado · límite ${m.estimado ? 'sin informar' : m.tope}` : `${m.usados} de ${m.estimado ? '≈ ' : ''}${m.tope}`}</span></div>`).join('')}</div>`}`;
  }
  function bloqueClaude(c, corto) {
    const gasto = c.sinPrecio ? '' : c.usd < 0.01 ? ' · menos de 1 centavo de dólar' : ` · unos US$ ${c.usd.toFixed(2).replace('.', ',')}`;
    return `<div class="row gap wrap" style="align-items:baseline"><b class="grow ${c.error ? 'amber' : 'green'}">${c.error ? 'Claude no está leyendo: sigue Gemini' : 'Las fotos las lee Claude'}</b>
        <span class="xs muted">Este mes: ${c.n} pedido${c.n === 1 ? '' : 's'}${c.n ? gasto : ''}</span></div>
      ${c.error ? `<div class="small mt-s">Motivo: ${U.esc(c.error)}.</div>` : ''}
      ${corto ? '' : `<div class="xs muted mt-s">${c.modelo ? `Modelo: ${U.esc(c.modelo)}. ` : ''}El gasto es aproximado y cuenta solo lo que usa la app. <a href="https://platform.claude.com/" target="_blank" rel="noopener">Ver saldo y gasto real</a></div>`}`;
  }
  function contenido(corto) {
    const c = claude();
    if (!c) return contenidoGemini(corto);
    if (corto && !c.error) return bloqueClaude(c, true);
    return `${bloqueClaude(c, corto)}<div class="mt"><div class="xs muted mb-s">Respaldo: Gemini</div>${contenidoGemini(corto)}</div>`;
  }
  function contenidoGemini(corto) {
    const propia = Gemini.huellaClave();
    const hayClub = resumen('club').modelos.some((m) => m.usados || m.agotado);
    const t = reinicio();
    const pausa = Gemini.sinCuota() && !servidorActivo() ? `<div class="xs amber mt-s">En este dispositivo la IA está en pausa por el límite: vuelve a probar a las ${hora(Gemini.sinCuotaHasta())}.</div>` : '';
    return `${!propia || hayClub ? bloque('club', propia ? 'Clave del club' : '', corto) : ''}
      ${propia ? `<div class="${hayClub ? 'mt' : ''}">${bloque(propia, 'Clave temporal de este dispositivo', corto)}</div>` : ''}
      ${pausa}
      ${corto ? '' : `<div class="xs mt-s ${servidorActivo() ? 'green' : 'amber'}">Lectura automática: ${servidorActivo() ? 'activada (las fotos se leen solas)' : 'sin activar (solo se lee con la app abierta)'}</div>`}
      <div class="xs muted mt-s">Se renueva en <b>${falta(t - Date.now())}</b> (a las ${hora(t)}).${corto ? '' : ` Cuenta lo que usa todo el club desde la app. “≈” es un límite estimado: Google no lo informa y la app aprende el real cuando un modelo llega al tope. <a href="https://aistudio.google.com/usage" target="_blank" rel="noopener">Ver el dato oficial</a>`}</div>`;
  }
  const html = ({ corto = false } = {}) => `<div data-uso-ia="${corto ? 'corto' : 'largo'}">${contenido(corto)}</div>`;
  function pintar() {
    if (!DB.session) return;
    document.querySelectorAll('[data-uso-ia]').forEach((el) => { el.innerHTML = contenido(el.dataset.usoIa === 'corto'); });
  }
  // Se actualiza solo: cuando cambia algún dato y cada medio minuto (la cuenta regresiva)
  DB.onChange(pintar);
  setInterval(pintar, 30e3);

  return { servidorActivo, contar, contarClaude, fallaClaude, claude, limite, resumen, reinicio, dia, huella, html };
})();
