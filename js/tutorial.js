/* ============================================================
   REMO · Tutorial de la primera entrada
   ------------------------------------------------------------
   La primera vez que alguien entra (deportista o entrenador):
   1. bienvenida;
   2. sus datos personales (solo deportistas: sexo, nacimiento,
      peso y altura);
   3. cambiar la contraseña provisoria (opcional);
   4. guardar la app en la pantalla de inicio (si no está instalada);
   5. recorrido por la app, resaltando cada parte.
   Se marca como visto en su ficha (deportistas) o en ajustes
   (entrenadores), así no se repite en otro celular. Se puede
   volver a ver desde Perfil (deportista) o Club (entrenador).
   ============================================================ */
const Tutorial = (() => {
  const { esc } = U;
  const VERSION = 1;
  let abierto = false;

  const esCoach = () => DB.session && DB.session.rol === 'entrenador';
  const lsKey = () => 'remo-tutorial:' + DB.session.userId;
  const ficha = () => DB.get('deportistas', DB.session.userId) || { id: DB.session.userId, nombre: DB.session.nombre, equipoId: null };
  function visto() {
    if (!DB.session || !DB.session.userId) return true;
    try { if (localStorage.getItem(lsKey())) return true; } catch (e) { /* nada */ }
    if (esCoach()) return !!DB.get('ajustes', 'tutorial_' + DB.session.userId);
    return (ficha().tutorial || 0) >= VERSION;
  }
  function marcarVisto() {
    try { localStorage.setItem(lsKey(), String(VERSION)); } catch (e) { /* nada */ }
    if (esCoach()) DB.put('ajustes', { id: 'tutorial_' + DB.session.userId, version: VERSION, fecha: U.hoy() });
    else if ((ficha().tutorial || 0) < VERSION) DB.put('deportistas', { ...ficha(), tutorial: VERSION });
  }

  /* ---------------- Pasos del recorrido ---------------- */
  // sel: lo que se resalta (el primero visible); ir: a qué pantalla se pasa antes
  const PASOS_DEP = [
    { ir: '#/semana', sel: ['[data-tab=semana]'], titulo: 'Semana', txt: 'Acá ves <b>el entreno de hoy y el próximo</b>, con el horario, el plan, la zona (Z1 a Z6) y en qué bote vas. Tocá un día para ver ese entreno, y tocá la tarjeta para ver el detalle completo. Si no podés ir (o no fuiste), tocá <b>Aviso que no voy</b> y elegí el motivo: le llega a tu entrenador.' },
    { ir: '#/ergo', sel: ['[data-tab=ergo]'], titulo: 'Anotar', txt: 'Después de entrenar anotás tu trabajo de tres formas:<br>📷 <b>Foto</b>: le sacás una foto a la pantalla del ergómetro o del cuenta remadas y la IA lee los datos.<br>📶 <b>En vivo</b>: remás conectado al PM5 por Bluetooth.<br>✏️ <b>A mano</b>: cargás serie por serie.<br>Si la foto no se puede leer, queda guardada y el entrenador la carga.<br>🏃 El <b>trote</b> se anota a mano: el tiempo de cada kilómetro.' },
    { ir: '#/datos', sel: ['[data-tab=datos]'], titulo: 'Mis datos', txt: 'Tus números: metros, mejores parciales, tu 2000 y la lista de todos tus entrenamientos, con gráficos para ver cómo vas mejorando. Arriba está la <b>tabla del equipo</b> con los parciales del último entreno.' },
    { ir: '#/pesas', sel: ['[data-tab=pesas]'], titulo: 'Pesas', txt: 'Las máquinas que cargó tu entrenador, del <b>gym de fuerza</b> y del <b>plan francés</b>. Tocá <b>+</b> o <b>−</b> para anotar el peso que usaste y mirá cómo va subiendo.' },
    { ir: '#/perfil', sel: ['[data-tab=perfil]'], titulo: 'Perfil', txt: 'Tus datos personales, el modo claro u oscuro, los avisos y cerrar sesión. Desde acá podés <b>volver a ver este tutorial</b> cuando quieras.' },
  ];
  const PASOS_COACH = [
    { ir: '#/panel', sel: ['.side a[href="#/panel"]', '[data-ctab=panel]'], titulo: 'Panel general', txt: 'Lo de <b>hoy</b> y la semana: los entrenos de cada equipo, quién anotó (y quién avisó que no fue), los mejores parciales y lo pendiente (solicitudes, quién no anotó, fotos para revisar, incidencias).' },
    { sel: ['[data-ctab=programar]', '.main [data-programar]'], titulo: 'Programar entrenos', txt: 'Armá el entreno: equipos, horario, series, qué anotan los deportistas y la <b>zona del trabajo (Z1 a Z6)</b>. Podés usar plantillas y repetirlo cada semana.' },
    { ir: '#/calendario', sel: ['.side a[href="#/calendario"]', '[data-ctab=calendario]'], titulo: 'Calendario', txt: 'Todos los entrenos y eventos del mes. Desde acá los movés o copiás.' },
    { ir: '#/remeros', sel: ['.side a[href="#/remeros"]', '[data-ctab=remeros]'], titulo: 'Remeros del club', txt: 'Cada deportista con sus datos, resultados y evolución. También armás los equipos.' },
    { ir: '#/pesas', sel: ['.side a[href="#/pesas"]', '[data-ctab=mas]'], titulo: 'Pesas', txt: 'Cargá las máquinas del <b>gym de fuerza</b> y del <b>plan francés</b> con su peso inicial. Los deportistas solo suben o bajan el peso, y acá ves cuánto levanta cada uno y cómo progresa.' },
    { ir: '#/fotos', sel: ['.side a[href="#/fotos"]', '[data-ctab=mas]'], titulo: 'Fotos para revisar', txt: 'Las fotos que la IA no pudo leer. Las leés con IA desde acá o cargás los datos a mano, y el trabajo queda anotado.' },
    { ir: '#/seguimiento', sel: ['.side a[href="#/seguimiento"]', '[data-ctab=mas]'], titulo: 'Seguimiento y rankings', txt: 'Quién mejora y quién está estancado, la carga semanal por zona, comparar deportistas y los rankings del club.' },
    { ir: '#/club', sel: ['.side a[href="#/club"]', '[data-ctab=mas]'], titulo: 'Club', txt: 'Datos del club, el código para sumarse, la IA, los rangos de paladas de cada zona, los equipos y la copia de seguridad. Desde acá podés <b>volver a ver este tutorial</b>.' },
  ];

  /* ---------------- Capa ---------------- */
  let capa = null, alCerrar = null;
  function crearCapa() {
    cerrarCapa();
    capa = document.createElement('div');
    capa.className = 'tuto';
    capa.innerHTML = '<div class="tuto-hueco" hidden></div><div class="tuto-fondo"></div><div class="tuto-card" role="dialog" aria-modal="true"></div>';
    document.body.appendChild(capa);
    document.body.classList.add('tuto-on');
    return capa;
  }
  function cerrarCapa() {
    if (capa) capa.remove();
    capa = null;
    document.body.classList.remove('tuto-on');
    window.removeEventListener('resize', reubicar);
  }
  const card = () => capa.querySelector('.tuto-card');
  const puntos = (n, i) => `<div class="tuto-puntos">${Array.from({ length: n }, (_, k) => `<i class="${k === i ? 'on' : k < i ? 'ok' : ''}"></i>`).join('')}</div>`;

  // Tarjeta centrada (sin resaltar nada)
  function centrada(html) {
    capa.querySelector('.tuto-hueco').hidden = true;
    capa.querySelector('.tuto-fondo').hidden = false;
    const c = card();
    c.className = 'tuto-card centro';
    c.style.cssText = '';
    c.innerHTML = html;
    return c;
  }

  /* ---------------- Pasos ---------------- */
  function bienvenida(sig) {
    const n = (DB.session.nombre || '').split(' ')[0];
    const c = centrada(`<div class="tuto-ic">${ICON.oar}</div>
      <h2>¡Hola${n ? ', ' + esc(n) : ''}!</h2>
      <p>Te damos la bienvenida a <b>REMO</b>, la app de entrenamiento ${((n) => (/^club\b/i.test(n) ? 'del ' : 'de ') + esc(n))(DB.club.nombre || 'tu club')}.</p>
      <p class="muted">En un minuto ${esCoach() ? 'cambiás tu contraseña si querés y te mostramos dónde está cada cosa' : 'completás tus datos, cambiás tu contraseña si querés y te mostramos dónde está cada cosa'}.</p>
      <button class="btn primary block lg mt" data-sig>Empezar</button>
      <button class="link-btn xs mt-s" data-saltar>Saltar el tutorial</button>`);
    c.querySelector('[data-sig]').onclick = sig;
    c.querySelector('[data-saltar]').onclick = terminar;
  }

  function datos(sig) {
    const me = ficha();
    const c = centrada(`<div class="eyebrow">Paso 1 · Tus datos</div>
      <h2>Contanos sobre vos</h2>
      <p class="muted small">Se usan para tu categoría, la tabla de chicas y chicos y los vatios por kilo. Solo los ven tus entrenadores.</p>
      <form data-f class="mt">
        <div class="field"><label>Sexo</label><div class="tuto-opciones">
          <label class="tuto-op"><input type="radio" name="sexo" value="F" ${me.sexo === 'F' ? 'checked' : ''}><span>Femenino</span></label>
          <label class="tuto-op"><input type="radio" name="sexo" value="M" ${me.sexo === 'M' ? 'checked' : ''}><span>Masculino</span></label></div></div>
        <div class="field"><label>Fecha de nacimiento</label><input type="date" name="nacimiento" value="${esc(me.nacimiento || '')}" max="${U.hoy()}"></div>
        <div class="row gap"><div class="field grow"><label>Peso (kg)</label><input name="peso" inputmode="decimal" placeholder="Ej: 68,5" value="${esc(me.peso || '')}"></div>
          <div class="field grow"><label>Altura (cm)</label><input name="altura" inputmode="numeric" placeholder="Ej: 175" value="${esc(me.altura || '')}"></div></div>
        <button class="btn primary block lg">Guardar y seguir</button>
        <button type="button" class="link-btn xs mt-s" data-despues>Completar después</button>
      </form>`);
    c.querySelector('[data-despues]').onclick = sig;
    c.querySelector('[data-f]').onsubmit = (e) => {
      e.preventDefault();
      const f = U.formData(e.target);
      const peso = f.peso ? Number(String(f.peso).replace(',', '.')) : null;
      const altura = f.altura ? Number(String(f.altura).replace(',', '.')) : null;
      if (!f.sexo || !f.nacimiento) { U.toast('Elegí el sexo y la fecha de nacimiento (o tocá Completar después).', 'error'); return; }
      if (peso != null && (!(peso >= 25) || peso > 200)) { U.toast('Revisá el peso: va en kilos, por ejemplo 68,5.', 'error'); return; }
      if (altura != null && (!(altura >= 100) || altura > 230)) { U.toast('Revisá la altura: va en centímetros, por ejemplo 175.', 'error'); return; }
      DB.put('deportistas', { ...ficha(), sexo: f.sexo, nacimiento: f.nacimiento, peso, altura });
      U.toast('Datos guardados', 'ok');
      sig();
    };
  }

  function contrasena(sig, nPaso) {
    const c = centrada(`<div class="eyebrow">Paso ${nPaso} · Contraseña</div>
      <h2>¿Cambiás tu contraseña?</h2>
      <p class="muted small">La que te dieron es provisoria. Si querés, poné una nueva que solo sepas vos (mínimo 6 caracteres).</p>
      <form data-f class="mt">
        <div class="field"><label>Contraseña nueva</label><input type="password" name="p1" autocomplete="new-password" minlength="6"></div>
        <div class="field"><label>Repetila</label><input type="password" name="p2" autocomplete="new-password" minlength="6"></div>
        <label class="check xs muted mb"><input type="checkbox" data-ver> Mostrar</label>
        <button class="btn primary block lg">Cambiar contraseña</button>
        <button type="button" class="btn ghost block mt-s" data-no>Ahora no, seguir</button>
      </form>`);
    c.querySelector('[data-no]').onclick = sig;
    c.querySelector('[data-ver]').onchange = (e) => { c.querySelectorAll('input[name^=p]').forEach((i) => { i.type = e.target.checked ? 'text' : 'password'; }); };
    c.querySelector('[data-f]').onsubmit = async (e) => {
      e.preventDefault();
      const f = U.formData(e.target);
      if ((f.p1 || '').length < 6) { U.toast('La contraseña tiene que tener al menos 6 caracteres.', 'error'); return; }
      if (f.p1 !== f.p2) { U.toast('Las dos contraseñas no coinciden.', 'error'); return; }
      const b = e.target.querySelector('button.primary');
      b.disabled = true; b.textContent = 'Cambiando…';
      try { await DB.cambiarPass(f.p1); U.toast('Contraseña cambiada. Usala la próxima vez que entres.', 'ok'); sig(); }
      catch (err) { U.toast(err.message, 'error'); b.disabled = false; b.textContent = 'Cambiar contraseña'; }
    };
  }

  // Recorrido: resalta cada parte de la app
  let pasoActual = null;
  function visible(el) { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; }
  function buscar(sels) { for (const s of sels || []) { const el = [...document.querySelectorAll(s)].find(visible); if (el) return el; } return null; }
  function reubicar() {
    if (!capa || !pasoActual) return;
    const el = buscar(pasoActual.sel);
    const h = capa.querySelector('.tuto-hueco'), c = card(), fondo = capa.querySelector('.tuto-fondo');
    if (!el) { h.hidden = true; fondo.hidden = false; c.className = 'tuto-card centro'; c.style.cssText = ''; return; }
    let r = el.getBoundingClientRect();
    if (r.top < 0 || r.bottom > window.innerHeight) { el.scrollIntoView({ block: 'center' }); r = el.getBoundingClientRect(); }
    const pad = 6;
    h.hidden = false; fondo.hidden = true;
    Object.assign(h.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad * 2 + 'px', height: r.height + pad * 2 + 'px' });
    c.className = 'tuto-card flota';
    const W = window.innerWidth, H = window.innerHeight;
    const cw = Math.min(380, W - 24);
    c.style.width = cw + 'px';
    const ch = c.offsetHeight;
    let left = Math.min(Math.max(12, r.left + r.width / 2 - cw / 2), W - cw - 12);
    if (W > 800 && r.left < W / 3 && r.width < W / 3 && r.right + 16 + cw < W) left = r.right + 16; // al costado (barra lateral)
    let top = r.bottom + 14;
    if (left === r.right + 16) top = Math.max(12, Math.min(r.top - 10, H - ch - 12));
    else if (top + ch > H - 12) top = Math.max(12, r.top - ch - 14);
    c.style.left = left + 'px'; c.style.top = top + 'px';
  }
  function recorrido(pasos, i, fin) {
    const p = pasos[i];
    pasoActual = p;
    const pintar = () => {
      if (!capa) return;
      const c = card();
      c.innerHTML = `${puntos(pasos.length, i)}<h3>${p.titulo}</h3><p class="small">${p.txt}</p>
        <div class="row gap mt"><button class="btn ghost sm" data-ant ${i ? '' : 'hidden'}>${ICON.left} Atrás</button><span class="grow"></span><button class="link-btn xs" data-saltar>Saltar</button><button class="btn primary sm" data-sig>${i === pasos.length - 1 ? 'Terminar' : 'Siguiente ›'}</button></div>`;
      c.querySelector('[data-sig]').onclick = () => (i === pasos.length - 1 ? fin() : recorrido(pasos, i + 1, fin));
      c.querySelector('[data-ant]').onclick = () => recorrido(pasos, i - 1, fin);
      c.querySelector('[data-saltar]').onclick = fin;
      reubicar();
    };
    if (p.ir && location.hash !== p.ir) { location.hash = p.ir; setTimeout(pintar, 250); } else pintar();
  }

  function final() {
    pasoActual = null;
    const c = centrada(`<div class="tuto-ic">${ICON.check}</div>
      <h2>¡Listo!</h2>
      <p>${esCoach() ? 'Ya conocés la app. Empezá programando el primer entreno de la semana.' : 'Ya conocés la app. Después de cada entreno, tocá <b>Anotar</b> y listo. 💪'}</p>
      <p class="muted small">Podés volver a ver este tutorial desde ${esCoach() ? '<b>Club</b>' : '<b>Perfil</b>'}.</p>
      <button class="btn primary block lg mt" data-fin>Empezar a usar REMO</button>`);
    c.querySelector('[data-fin]').onclick = terminar;
  }

  function terminar() {
    marcarVisto();
    marcarNovedades(); // el tutorial ya muestra lo nuevo
    cerrarCapa();
    abierto = false;
    pasoActual = null;
    location.hash = esCoach() ? '#/panel' : '#/semana';
    if (alCerrar) { const f = alCerrar; alCerrar = null; f(); }
  }

  // Guardar la app en la pantalla de inicio (si no la abrió ya como app)
  function instalar(sig, nPaso) {
    if (Metas.instalada()) return sig();
    const ios = Metas.esIOS(), android = Metas.esAndroid();
    const paso = (n, html) => `<div class="tuto-inst"><span class="tuto-n">${n}</span><div>${html}</div></div>`;
    const compartir = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-3px"><path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>';
    const instrucciones = ios
      ? paso(1, `Abrí esta página en <b>Safari</b>.`) + paso(2, `Tocá <b>Compartir</b> ${compartir} (abajo en el iPhone, arriba en el iPad).`) + paso(3, 'Bajá y tocá <b>Agregar a inicio</b>.') + paso(4, 'Tocá <b>Agregar</b>. Listo: aparece el ícono de REMO.')
      : android
        ? paso(1, 'Abrí esta página en <b>Chrome</b>.') + paso(2, 'Tocá el menú <b>⋮</b> (arriba a la derecha).') + paso(3, 'Tocá <b>Instalar app</b> o <b>Agregar a pantalla principal</b>.') + paso(4, 'Confirmá con <b>Instalar</b>. Listo: aparece el ícono de REMO.')
        : paso(1, 'En Chrome o Edge, tocá el ícono de <b>instalar</b> en la barra de direcciones (a la derecha), o el menú <b>⋮</b> → <b>Instalar REMO</b>.') + paso(2, 'Confirmá con <b>Instalar</b>. Queda como una app más en tu compu.');
    const c = centrada(`<div class="eyebrow">Paso ${nPaso} · Instalar la app</div>
      <div class="tuto-ic">${ICON.download}</div>
      <h2>Guardá REMO en tu pantalla de inicio</h2>
      <p class="muted small">Así la abrís con un toque como cualquier app, en pantalla completa, y ${ios ? 'te pueden llegar los avisos del entrenador' : 'funciona mejor sin señal'}.</p>
      ${Metas.puedeInstalar() ? '<button class="btn primary block lg mt" data-inst>Instalar ahora</button><div class="xs muted mt-s center">O hacelo a mano:</div>' : ''}
      <div class="tuto-insts mt">${instrucciones}</div>
      <button class="btn ${Metas.puedeInstalar() ? 'ghost' : 'primary'} block mt" data-listo>${Metas.puedeInstalar() ? 'Ahora no, seguir' : 'Listo, seguir'}</button>
      <div class="xs muted mt-s center">También lo tenés en ${esCoach() ? 'Club' : 'Perfil'} → Instalar la app.</div>`);
    c.querySelector('[data-listo]').onclick = sig;
    const b = c.querySelector('[data-inst]');
    if (b) b.onclick = async () => { const ok = await Metas.pedirInstalar(); if (ok) { U.toast('¡Listo! REMO quedó en tu pantalla de inicio', 'ok'); sig(); } };
  }

  // Arranca el tutorial completo. repetir = lo abrió a mano (sin los datos ni la contraseña)
  function abrir({ repetir = false } = {}) {
    if (abierto || !DB.session) return;
    abierto = true;
    crearCapa();
    window.addEventListener('resize', reubicar);
    const pasos = esCoach() ? PASOS_COACH : PASOS_DEP;
    const tour = () => { crearCapa(); window.addEventListener('resize', reubicar); recorrido(pasos, 0, final); };
    if (repetir) return instalar(tour, 1);
    const conDatos = !esCoach();
    bienvenida(() => (conDatos ? datos(() => contrasena(() => instalar(tour, 3), 2)) : contrasena(() => instalar(tour, 2), 1)));
  }

  /* ---------------- Novedades ----------------
     Cuando sale algo nuevo se suma una entrada acá (con un id nuevo) y se
     muestra una sola vez a quien ya usaba la app. Quien entra por primera
     vez hace el tutorial completo, que ya lo incluye. */
  const NOVEDADES = {
    id: 'pesas-trote',
    dep: [
      { ic: '🏋️', titulo: 'Pesas', txt: 'Nueva pestaña <b>Pesas</b> abajo, con el <b>gym de fuerza</b> y el <b>plan francés</b>. Elegís la máquina y tocás <b>+</b> o <b>−</b> para anotar el peso. Tocá el nombre para ver cómo fue subiendo.', ir: '#/pesas' },
      { ic: '🏃', titulo: 'Trote', txt: 'Lo que antes era “carrera” ahora es <b>trote</b>. Se anota a mano, sin foto: ponés el tiempo de cada kilómetro y la app saca tu <b>ritmo por km</b>.' },
      { ic: '✨', titulo: 'Más simple', txt: 'La app quedó más ordenada: la <b>tabla del equipo</b> ahora está arriba en <b>Mis datos</b>, y en <b>Anotar</b> tenés todo a mano: remo, trote y pesas.' },
    ],
    coach: [
      { ic: '🏋️', titulo: 'Pesas', txt: 'Nueva sección <b>Pesas</b>: cargá las máquinas del <b>gym de fuerza</b> y del <b>plan francés</b> con su peso inicial y de a cuánto sube. Los deportistas solo suman o restan peso, y vos ves la tabla de todos y cómo progresa cada uno (también en su ficha).', ir: '#/pesas' },
      { ic: '🏃', titulo: 'Trote', txt: '“Carrera” ahora se llama <b>trote</b>. Se anota a mano, sin IA, y el ritmo se calcula <b>por kilómetro</b> en vez de cada 500 m.' },
      { ic: '✨', titulo: 'App del deportista más simple', txt: 'Abajo ahora tienen <b>Semana · Mis datos · Anotar · Pesas · Perfil</b>. La tabla del equipo pasó a Mis datos.' },
    ],
  };
  const nvKey = () => 'remo-novedades:' + DB.session.userId;
  function novedadesVistas() {
    try { if (localStorage.getItem(nvKey()) === NOVEDADES.id) return true; } catch (e) { /* nada */ }
    if (esCoach()) { const a = DB.get('ajustes', 'novedades_' + DB.session.userId); return !!a && a.nov === NOVEDADES.id; }
    return ficha().novedades === NOVEDADES.id;
  }
  function marcarNovedades() {
    try { localStorage.setItem(nvKey(), NOVEDADES.id); } catch (e) { /* nada */ }
    if (esCoach()) DB.put('ajustes', { id: 'novedades_' + DB.session.userId, nov: NOVEDADES.id, fecha: U.hoy() });
    else if (ficha().novedades !== NOVEDADES.id) DB.put('deportistas', { ...ficha(), novedades: NOVEDADES.id });
  }
  function novedades() {
    if (abierto) return;
    abierto = true;
    const lista = esCoach() ? NOVEDADES.coach : NOVEDADES.dep;
    crearCapa();
    const cerrar = (ir) => { marcarNovedades(); cerrarCapa(); abierto = false; if (ir) location.hash = ir; };
    const paso = (i) => {
      const n = lista[i];
      const ult = i === lista.length - 1;
      const c = centrada(`${puntos(lista.length, i)}<div class="eyebrow mt-s">Novedades en REMO</div>
        <div class="tuto-nov-ic">${n.ic}</div>
        <h2>${n.titulo}</h2>
        <p>${n.txt}</p>
        <div class="row gap mt">${i ? `<button class="btn ghost" data-ant>${ICON.left}</button>` : ''}<button class="btn primary grow lg" data-sig>${ult ? '¡Entendido!' : 'Siguiente ›'}</button></div>
        ${n.ir ? `<button class="link-btn xs mt-s" data-ir>Ir a ${esc(n.titulo)} ›</button>` : ''}
        ${ult ? '' : '<button class="link-btn xs mt-s" data-saltar style="display:block;margin-left:auto;margin-right:auto">Cerrar</button>'}`);
      c.querySelector('[data-sig]').onclick = () => (ult ? cerrar() : paso(i + 1));
      const a = c.querySelector('[data-ant]'); if (a) a.onclick = () => paso(i - 1);
      const s = c.querySelector('[data-saltar]'); if (s) s.onclick = () => cerrar();
      const ir = c.querySelector('[data-ir]'); if (ir) ir.onclick = () => cerrar(n.ir);
    };
    paso(0);
  }

  // Se llama después de cada pantalla: lo abre solo la primera vez
  function quizas() {
    if (abierto || !DB.session || !DB.session.rol || DB.session.rol === 'pendiente') return;
    if (visto()) {
      if (!novedadesVistas()) setTimeout(() => { if (!abierto && !novedadesVistas()) novedades(); }, 400);
      return;
    }
    setTimeout(() => { if (!visto()) abrir(); }, 300);
  }

  return { quizas, abrir, visto, novedades };
})();
