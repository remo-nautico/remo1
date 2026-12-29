/* ============================================================
   REMO · Administración (solo el usuario admin)
   ------------------------------------------------------------
   Usuarios, roles, permisos, suspensiones y contraseñas;
   historial de cambios y papelera; avisos para el club; cuotas y
   apto médico; resumen del mes; lo que hace la IA, y copia.

   El historial, la última conexión y las cuotas viven en tablas
   aparte de Supabase (historial, accesos, fichas_privadas) que
   solo lee el administrador. Los permisos los hace cumplir la
   base; acá se avisa antes para que nadie pierda lo que cargó.
   ============================================================ */
const Admin = (() => {
  const { esc, $, $$ } = U;
  const st = { q: '', rol: 'todos', hTipo: '', hQuien: '', mes: U.hoy().slice(0, 7), cuFiltro: 'todos', cuQ: '', rMes: U.hoy().slice(0, 7) };
  const ROLES = { deportista: 'Atleta', entrenador: 'Entrenador', jefe: 'Jefe' };
  const FALTA_SQL = 'Falta un paso en Supabase: correr el SQL de administración.';
  const limpio = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  // Un error de la base, en palabras. Si faltan las tablas nuevas, dice qué hacer
  function fallo(e) {
    if (['PGRST205', '42P01', 'PGRST204', '42703', 'PGRST202'].includes(e && e.code)) return new Error(FALTA_SQL);
    if (!navigator.onLine || /fetch|network|load failed/i.test((e && e.message) || '')) return new Error('Sin conexión: probá cuando tengas señal.');
    return new Error((e && e.message) || 'No se pudo completar.');
  }
  async function pedir(consulta) { const { data, error } = await consulta; if (error) throw fallo(error); return data; }
  const errorHTML = (e) => `<div class="card"><b class="amber">${esc(e.message)}</b>${e.message === FALTA_SQL ? '<div class="small muted mt-s">Se corre una sola vez en Supabase → SQL Editor. Después volvé a abrir esta pantalla.</div>' : ''}</div>`;
  const CARGANDO = '<div class="card row gap"><span class="spinner"></span><span class="muted">Cargando…</span></div>';
  // Pinta lo que tarda sin tapar otra pantalla si la persona ya se fue
  async function cargar(caja, fn) {
    caja.innerHTML = CARGANDO;
    try { await fn(); } catch (e) { if (caja.isConnected) caja.innerHTML = errorHTML(e); }
  }
  const diaHora = (iso) => { const d = new Date(iso); return `${U.fechaCorta(U.iso(d))} ${U.pad(d.getHours())}:${U.pad(d.getMinutes())}`; };
  const mesTxt = (m) => { const [a, n] = m.split('-').map(Number); return `${U.MESES[n - 1]} ${a}`; };
  const otroMes = (m, n) => { const [a, k] = m.split('-').map(Number); const d = new Date(a, k - 1 + n, 1); return `${d.getFullYear()}-${U.pad(d.getMonth() + 1)}`; };
  const mesHTML = (m) => `<div class="row gap-s" style="align-items:center"><button class="icon-btn sm" data-mes="-1" aria-label="Mes anterior">${ICON.left}</button><b style="min-width:130px;text-align:center">${mesTxt(m)}</b><button class="icon-btn sm" data-mes="1" aria-label="Mes siguiente">${ICON.right}</button></div>`;

  const TABS = [['', 'Usuarios'], ['historial', 'Historial'], ['papelera', 'Papelera'], ['avisos', 'Avisos'], ['cuotas', 'Cuotas y apto'], ['resumen', 'Resumen del mes'], ['ia', 'IA'], ['copia', 'Copia']];
  Coach.VIEWS.admin = (host, tab = '') => {
    const main = Coach.vista(host);
    const t = TABS.some(([k]) => k === tab) ? tab : '';
    main.innerHTML = `<div class="page-head"><div><div class="eyebrow">${esc(DB.club.nombre)}</div><h1>Administración</h1></div></div>
      <div class="chips-scroll mb"><div class="pills sueltas">${TABS.map(([k, n]) => `<a class="pill ${k === t ? 'on' : ''}" href="#/admin${k ? '/' + k : ''}">${n}</a>`).join('')}</div></div>
      <div data-cuerpo></div>`;
    const on = $('.pills .on', main); if (on) on.parentElement.scrollLeft = on.offsetLeft - 20;
    ({ '': usuarios, historial, papelera, avisos, cuotas, resumen, ia, copia })[t]($('[data-cuerpo]', main));
  };

  /* ============================================================
     Usuarios: rol, permisos, suspensión, contraseña y última vez
     ============================================================ */
  let accesos = null; // user_id → última vez que abrió la app
  const DIAS_INACTIVO = 14;
  const nuncaEntro = (x) => accesos && !x.sin && x.r !== 'pendiente' && (!accesos.has(x.id) || U.difDias(accesos.get(x.id).slice(0, 10), U.hoy()) > DIAS_INACTIVO);
  function lista() {
    const rolDe = (m) => (Logic.esAdmin(m.id) ? 'admin' : m.rol === 'entrenador' && Logic.esJefe(m.id) ? 'jefe' : m.rol);
    const cuentas = DB.miembros().map((m) => ({ ...m, r: rolDe(m), dep: DB.get('deportistas', m.id) }));
    const con = new Set(cuentas.map((m) => m.id));
    const PESO = { pendiente: 0, admin: 1, jefe: 2, entrenador: 3, deportista: 4 };
    return [...cuentas, ...Logic.activos().filter((d) => !con.has(d.id)).map((d) => ({ id: d.id, nombre: d.nombre, r: 'deportista', dep: d, sin: true }))]
      .sort((x, y) => PESO[x.r] - PESO[y.r] || x.nombre.localeCompare(y.nombre));
  }
  const suspendido = (x) => x.suspendidoHasta && x.suspendidoHasta >= U.hoy();
  const permisosTxt = (p) => (!p ? '' : [
    p.equipos ? `solo ${p.equipos.map((id) => (Logic.equipo(id) || {}).nombre).filter(Boolean).join(', ') || 'mirar'}` : '',
    p.borrar === false ? 'sin borrar' : '', p.config ? 'con configuración' : ''].filter(Boolean).join(' · '));

  function usuarios(caja) {
    const f = st;
    const todos = lista();
    const n = (r) => todos.filter((x) => x.r === r).length;
    const filtros = () => [['todos', 'Todos', todos.length], ['deportista', 'Atletas', n('deportista')], ['entrenador', 'Entrenadores', n('entrenador')], ['jefe', 'Jefes', n('jefe')], ['pendiente', 'Esperando', n('pendiente')],
      ...(accesos ? [['inactivos', 'Sin entrar hace 2 semanas', todos.filter(nuncaEntro).length]] : [])];
    const fila = (x) => {
      const eqs = x.dep && x.r === 'deportista' ? Logic.nombresEquipos(x.dep) || 'Sin equipo' : '';
      const c = x.sin ? 'sin cuenta' : Coach.cuentaDe(x.id).txt;
      const visto = x.sin || !accesos || x.r === 'pendiente' ? '' : accesos.has(x.id) ? `entró ${U.cuando(U.iso(new Date(accesos.get(x.id)))).toLowerCase()}` : 'todavía no entró';
      return `<div class="list-item wrap adm-fila" data-adm="${esc(x.id)}"><span class="avatar ${x.r === 'jefe' ? 'jefe' : ''}">${U.iniciales(x.nombre)}</span>
        <div class="grow" style="min-width:0;flex-basis:170px"><b>${x.r === 'deportista' ? `<a href="#/deportista/${esc(x.id)}">${esc(x.nombre)}</a>` : esc(x.nombre)}</b>${x.id === DB.session.userId ? ' <span class="tag green">Vos</span>' : ''}${x.r === 'pendiente' ? ' <span class="tag amber">Espera tu OK</span>' : ''}${x.r === 'deportista' && x.dep && x.dep.retirado ? ' <span class="tag">Antiguo</span>' : ''}${suspendido(x) ? ' <span class="tag red">Suspendido</span>' : ''}
          <div class="xs muted" style="overflow-wrap:anywhere">${esc([c, eqs, visto, x.rol === 'entrenador' ? permisosTxt(x.permisos) : ''].filter(Boolean).join(' · '))}</div></div>
        ${x.r === 'admin' ? '<span class="tag cyan">Administrador</span>' : x.sin ? '<span class="tag">Atleta</span>' : `<select class="input adm-rol" data-rol="${esc(x.id)}" aria-label="Rol de ${esc(x.nombre)}">${x.r === 'pendiente' ? '<option value="" selected disabled>Elegir rol…</option>' : ''}${Object.entries(ROLES).map(([v, t]) => `<option value="${v}" ${x.r === v ? 'selected' : ''}>${t}</option>`).join('')}</select>
        ${x.r === 'pendiente' ? `<button class="btn sm danger" data-sacar="${esc(x.id)}">Rechazar</button>` : `<button class="btn sm" data-opciones="${esc(x.id)}">Opciones</button>`}`}</div>`;
    };
    const cfg = (href, ic, t, d) => `<a class="list-item adm-cfg" href="${href}">${ic}<div class="grow"><b>${t}</b><div class="xs muted">${d}</div></div><span class="dim">›</span></a>`;
    caja.innerHTML = `<div class="row between gap wrap mb-s"><div class="small muted">${n('deportista')} atletas · ${n('entrenador') + n('jefe')} en el cuerpo técnico</div><button class="btn sm primary" data-crear>${ICON.plus} Crear cuenta</button></div>
      <input class="input mb-s" data-q type="search" placeholder="Buscar por nombre, usuario o equipo…" value="${esc(f.q)}" autocomplete="off">
      <div class="chips-scroll mb"><div class="pills sueltas" data-filtros></div></div>
      <div class="card flush list" data-lista></div>
      <div class="xs muted mt-s">El jefe puede hacer lo mismo que un entrenador. Si un atleta pasa a entrenador no se borra nada: su ficha queda en Antiguos remeros y vuelve si lo pasás de nuevo a atleta.</div>
      <div class="eyebrow mb-s mt-l">Configuración</div>
      <div class="card flush list">
        ${cfg('#/club', ICON.shield, 'Club', 'Equipos, zonas, récords, funciones e inteligencia artificial')}
        ${cfg('#/solicitudes', ICON.inbox, 'Solicitudes', 'Usuarios nuevos y equipo de cada uno')}
        ${cfg('#/remeros', ICON.users, 'Remeros del club', 'Fichas, equipos y antiguos remeros')}
      </div>`;
    const pintar = () => {
      const q = limpio(f.q.trim());
      if (f.rol === 'inactivos' && !accesos) f.rol = 'todos';
      $('[data-filtros]', caja).innerHTML = filtros().map(([v, t, c]) => `<button class="pill ${f.rol === v ? 'on solid' : ''}" data-fr="${v}">${t} ${c}</button>`).join('');
      const l = todos.filter((x) => (f.rol === 'todos' || (f.rol === 'inactivos' ? nuncaEntro(x) : x.r === f.rol)) && (!q || limpio(`${x.nombre} ${x.email || ''} ${x.dep ? Logic.nombresEquipos(x.dep) : ''}`).includes(q)));
      $('[data-lista]', caja).innerHTML = l.map(fila).join('') || '<div class="list-item muted">No hay nadie con ese filtro.</div>';
    };
    pintar();
    // La última conexión llega aparte: sin el SQL la lista funciona igual
    pedir(DB.tabla('accesos').select('user_id,ultima')).then((l) => { accesos = new Map(l.map((x) => [x.user_id, x.ultima])); if (caja.isConnected && !caja.contains(document.activeElement)) pintar(); }).catch(() => {});
    $('[data-q]', caja).oninput = (e) => { f.q = e.target.value; pintar(); };
    $('[data-crear]', caja).onclick = crearModal;
    U.on(caja, 'click', '[data-fr]', (e, b) => { f.rol = b.dataset.fr; pintar(); });
    U.on(caja, 'click', '[data-opciones]', (e, b) => opcionesModal(todos.find((x) => x.id === b.dataset.opciones)));
    U.on(caja, 'change', '[data-rol]', async (e, sel) => {
      const x = todos.find((y) => y.id === sel.dataset.rol), v = sel.value;
      const aviso = v === 'deportista' ? 'Va a ver solo la app de atletas.' : 'Va a poder ver y cambiar los datos del club, según sus permisos.';
      if (!(await U.confirmar(`¿${x.nombre} pasa a ser ${ROLES[v].toLowerCase()}? ${aviso}`, { ok: 'Cambiar rol' }))) return pintar();
      sel.disabled = true;
      try {
        await DB.cambiarRol(x.id, v === 'deportista' ? 'deportista' : 'entrenador');
        if (Logic.esJefe(x.id) !== (v === 'jefe')) Logic.ponerJefe(x.id, v === 'jefe');
        U.toast(`${x.nombre}: ${ROLES[v].toLowerCase()}`, 'ok');
      } catch (err) { U.toast(err.message, 'error'); }
      if (caja.isConnected) Coach.rerender();
    });
    U.on(caja, 'click', '[data-sacar]', (e, b) => sacar(todos.find((y) => y.id === b.dataset.sacar)));
  }
  async function sacar(x) {
    const pend = x.r === 'pendiente';
    if (!(await U.confirmar(`¿${pend ? 'Rechazar a' : 'Quitar del club a'} ${x.nombre}? Deja de poder entrar.`, { ok: pend ? 'Rechazar' : 'Quitar', peligro: true }))) return false;
    try {
      if (pend) await DB.rechazarSolicitud(x.id); else await DB.quitarMiembro(x.id);
      if (Logic.esJefe(x.id)) Logic.ponerJefe(x.id, false);
    } catch (err) { U.toast(err.message, 'error'); return false; }
    Coach.rerender();
    return true;
  }

  function opcionesModal(x) {
    const tec = x.rol === 'entrenador', p = x.permisos || {}, eqs = Logic.equipos();
    const visto = accesos && accesos.get(x.id);
    const guardar = async (b, patch, ok, close) => {
      b.disabled = true;
      try { await DB.cambiarMiembro(x.id, patch); U.toast(ok, 'ok'); close(); Coach.rerender(); }
      catch (e) { b.disabled = false; U.toast(fallo(e).message, 'error'); }
    };
    U.modal({
      titulo: x.nombre, sub: `${ROLES[x.r]} · ${visto ? 'entró por última vez el ' + diaHora(visto) : 'sin registro de conexión'}`, ancho: 520, cuidar: true,
      html: `${tec ? `<form data-permisos><div class="eyebrow mb-s">Permisos</div>
          <label class="check"><input type="radio" name="alcance" value="todos" ${p.equipos ? '' : 'checked'}> <span>Maneja todos los equipos</span></label>
          <label class="check"><input type="radio" name="alcance" value="algunos" ${p.equipos ? 'checked' : ''}> <span>Maneja solo estos (los demás los puede ver)</span></label>
          <div class="row gap-l wrap" data-eqs style="padding-left:26px" ${p.equipos ? '' : 'hidden'}>${eqs.map((q) => `<label class="check"><input type="checkbox" name="equipos" data-multi value="${esc(q.id)}" ${(p.equipos || []).includes(q.id) ? 'checked' : ''}><span class="dot round" style="background:${q.color}"></span>${esc(q.nombre)}</label>`).join('') || '<span class="small muted">Todavía no hay equipos.</span>'}</div>
          <label class="check mt-s"><input type="checkbox" name="borrar" ${p.borrar === false ? '' : 'checked'}> <span>Puede borrar</span></label>
          <label class="check"><input type="checkbox" name="config" ${p.config ? 'checked' : ''}> <span>Puede cambiar la configuración del club</span></label>
          <div class="row end mt-s"><button class="btn primary">Guardar permisos</button></div></form><hr class="adm-hr">` : ''}
        <div class="eyebrow mb-s">Contraseña nueva</div>
        <form data-clave class="row gap wrap"><input class="input mono grow" name="pass" minlength="6" required autocomplete="off" placeholder="Al menos 6 caracteres" style="min-width:0;flex:1 1 180px"><button class="btn">Cambiar</button></form>
        <div class="xs muted mt-s">Pasásela vos: la app no le avisa. La puede cambiar después desde su perfil.</div><hr class="adm-hr">
        <div class="eyebrow mb-s">Suspender</div>
        ${suspendido(x) ? `<div class="row gap wrap between"><span class="small">Suspendido ${x.suspendidoHasta > '2090' ? 'sin fecha de vuelta' : 'hasta el ' + U.fechaMedia(x.suspendidoHasta)}</span><button class="btn primary" data-volver>Dejar entrar</button></div>`
        : `<form data-suspender class="row gap wrap"><input class="input" type="date" name="hasta" min="${U.hoy()}" aria-label="Hasta" style="width:auto"><button class="btn danger">Suspender</button></form><div class="xs muted mt-s">No puede entrar hasta ese día inclusive. Sin fecha, hasta que lo habilites. No se borra nada.</div>`}<hr class="adm-hr">
        <button type="button" class="btn danger" data-quitar-club>Quitar del club</button>`,
      onMount: (el, close) => {
        const fp = $('[data-permisos]', el);
        if (fp) {
          fp.addEventListener('change', () => { $('[data-eqs]', fp).hidden = fp.alcance.value !== 'algunos'; });
          fp.onsubmit = (e) => {
            e.preventDefault();
            const f = U.formData(fp);
            if (f.alcance === 'algunos' && !(f.equipos || []).length) { U.toast('Elegí al menos un equipo.', 'error'); return; }
            guardar($('button.primary', fp), { permisos: { equipos: f.alcance === 'algunos' ? f.equipos : null, borrar: !!f.borrar, config: !!f.config } }, 'Permisos guardados', close);
          };
        }
        $('[data-clave]', el).onsubmit = async (e) => {
          e.preventDefault();
          const b = $('button', e.target); b.disabled = true;
          try { await DB.funcion('cuentas', { accion: 'clave', id: x.id, pass: e.target.pass.value }); e.target.reset(); U.toast('Contraseña cambiada', 'ok'); }
          catch (err) { U.toast(err.message, 'error'); }
          b.disabled = false;
        };
        const fs = $('[data-suspender]', el);
        if (fs) fs.onsubmit = (e) => { e.preventDefault(); guardar($('button', fs), { suspendido_hasta: fs.hasta.value || '2099-12-31' }, `${x.nombre} no puede entrar`, close); };
        const v = $('[data-volver]', el);
        if (v) v.onclick = () => guardar(v, { suspendido_hasta: null }, `${x.nombre} ya puede entrar`, close);
        $('[data-quitar-club]', el).onclick = async () => { if (await sacar(x)) close(); };
      },
    });
  }

  function crearModal() {
    const sugerida = 'remo' + String(crypto.getRandomValues(new Uint32Array(1))[0] % 900000 + 100000);
    U.modal({
      titulo: 'Crear cuenta', ancho: 460, cuidar: true,
      html: `<form><div class="field"><label>Nombre y apellido</label><input name="nombre" required></div>
        <div class="field"><label>Usuario o email</label><input name="usuario" required autocomplete="off" autocapitalize="none"></div>
        <div class="field"><label>Contraseña</label><input name="pass" class="mono" required minlength="6" value="${sugerida}" autocomplete="off"><div class="hint">Anotala para pasársela: después no se puede ver.</div></div>
        <div class="form-grid"><div class="field"><label>Rol</label><select name="rol">${Object.entries(ROLES).map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></div>
        <div class="field" data-eq><label>Equipo</label><select name="equipo"><option value="">Sin equipo</option>${Logic.equipos().map((q) => `<option value="${esc(q.id)}">${esc(q.nombre)}</option>`).join('')}</select></div></div>
        <div class="row gap end"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary">Crear</button></div></form>`,
      onMount: (el, close) => {
        const fo = $('form', el);
        fo.rol.onchange = () => { $('[data-eq]', el).hidden = fo.rol.value !== 'deportista'; };
        fo.onsubmit = async (e) => {
          e.preventDefault();
          const f = U.formData(fo), b = $('.btn.primary', fo); b.disabled = true;
          try {
            const r = await DB.funcion('cuentas', { accion: 'crear', nombre: f.nombre.trim(), email: DB.emailDe(f.usuario), pass: f.pass, rol: f.rol === 'deportista' ? 'deportista' : 'entrenador' });
            await DB.recargar().catch(() => {}); // primero la cuenta y después la ficha: al revés, la actualización podía sacar la ficha recién puesta
            if (f.rol === 'deportista') DB.put('deportistas', Logic.conEquipos({ id: r.id, nombre: f.nombre.trim(), sexo: '', alta: U.hoy(), revisado: true }, [f.equipo]));
            if (f.rol === 'jefe') Logic.ponerJefe(r.id, true);
            close(); U.toast(`Cuenta creada: ${f.usuario.trim()}`, 'ok');
            Coach.rerender();
          } catch (err) { b.disabled = false; U.toast(err.message, 'error'); }
        };
      },
    });
  }

  /* ============================================================
     Historial y papelera
     ============================================================ */
  const COSAS = { equipos: 'el equipo', deportistas: 'la ficha de', plantillas: 'la plantilla', entrenos: 'el entreno', resultados: 'el resultado', eventos: 'el evento', barcos: 'el bote', remos: 'los remos', incidencias: 'una incidencia', tripulaciones: 'la tripulación', rankings: 'el ranking', ajustes: 'la configuración:', asistencia: 'una asistencia', maquinas: 'la máquina', miembros: 'la cuenta de' };
  const TIPOS = { equipos: 'Equipos', deportistas: 'Fichas', entrenos: 'Entrenos', resultados: 'Resultados', eventos: 'Eventos', plantillas: 'Plantillas', tripulaciones: 'Tripulaciones', barcos: 'Botes', ajustes: 'Configuración', miembros: 'Cuentas y roles' };
  const AJUSTES = { funciones: 'funciones', zonas: 'zonas', records: 'récords del mundo', jefes: 'jefes' };
  const CAMPOS = { titulo: 'Título', nombre: 'Nombre', fecha: 'Fecha', hora: 'Hora', horaFin: 'Hasta', tipo: 'Tipo', notas: 'Notas', equipos: 'Equipos', equipoId: 'Equipo principal', bloques: 'Trabajo', botes: 'Botes', barcos: 'Lista de botes', metros: 'Metros', tiempo: 'Tiempo', parcial: 'Parcial', vatios: 'Vatios', spm: 'Paladas', ppm: 'Pulso', series: 'Series', energia: 'Energía', coste: 'Esfuerzo', comentario: 'Comentario', categoria: 'Zona', entrenoId: 'Entreno', peso: 'Peso', altura: 'Altura', nacimiento: 'Nacimiento', sexo: 'Sexo', retirado: 'Dejó el remo', objetivos: 'Objetivos', convocados: 'Convocados', lugar: 'Lugar', estado: 'Estado', rol: 'Rol', permisos: 'Permisos', suspendido_hasta: 'Suspendido hasta', ids: 'Jefes', rangos: 'Rangos', cats: 'Categorías', email: 'Usuario', revisado: 'Revisado', asientos: 'Asientos', resuelta: 'Resuelta', incompleto: 'No terminado' };
  const quien = (h) => h.autor || 'Supabase';
  const nombreEq = (id) => (Logic.equipo(id) || {}).nombre || 'equipo borrado';
  function cosa(h) {
    const r = h.resumen || {};
    if (h.coleccion === 'ajustes') return AJUSTES[h.registro_id] || h.registro_id;
    const n = r.titulo || r.nombre || '';
    const dep = r.deportistaId ? Logic.nombreDep(r.deportistaId) : '';
    return [n && `«${n}»`, dep && dep !== '—' && `de ${dep}`, r.fecha && `(${U.fechaCorta(r.fecha)})`].filter(Boolean).join(' ');
  }
  function frase(h) {
    const a = h.antes || {}, d = h.despues || {}, n = `<b>${esc(cosa(h))}</b>`;
    if (h.accion === 'clave') return `cambió la contraseña de ${n}`;
    if (h.coleccion === 'miembros' && h.accion === 'update') {
      const R = { pendiente: 'esperando', deportista: 'atleta', entrenador: 'entrenador' };
      if ('rol' in d) return `cambió el rol de ${n}: ${R[a.rol] || '—'} → ${R[d.rol] || '—'}`;
      if ('suspendido_hasta' in d) return d.suspendido_hasta && d.suspendido_hasta >= h.fecha.slice(0, 10) ? `suspendió a ${n}` : `volvió a dejar entrar a ${n}`;
      if ('permisos' in d) return `cambió los permisos de ${n}`;
    }
    return `${{ insert: 'creó', update: 'cambió', delete: 'borró' }[h.accion] || h.accion} ${COSAS[h.coleccion] || h.coleccion} ${n}`;
  }
  function valor(k, v) {
    if (v == null || v === '' || (Array.isArray(v) && !v.length)) return '—';
    if (typeof v === 'boolean') return v ? 'Sí' : 'No';
    if (k === 'tiempo' || k === 'parcial') return U.fmtTiempo(v);
    if (k === 'equipoId') return nombreEq(v);
    if (k === 'equipos' && Array.isArray(v)) return v.map(nombreEq).join(', ');
    if (k === 'bloques') return U.descBloques(v) || '—';
    if (k === 'entrenoId') return (DB.get('entrenos', v) || {}).titulo || 'otro entreno';
    if (k === 'convocados' && Array.isArray(v)) return `${v.length} personas`;
    if (k === 'permisos') return permisosTxt(v) || 'todos';
    if (Array.isArray(v)) return `${v.length} ${v.length === 1 ? 'dato' : 'datos'}`;
    if (typeof v === 'object') return 'varios datos';
    return String(v).slice(0, 160);
  }
  // Lo borrado o cambiado vuelve a su lugar. Si se borró a alguien o un entreno, también lo que se fue con él
  async function reponer(h, close) {
    const una = async (x) => {
      if (x.coleccion === 'miembros') { await pedir(DB.tabla('miembros').insert(x.antes)); await DB.recargar(); return; }
      const o = DB.get(x.coleccion, x.registro_id);
      if (x.accion === 'delete') { DB.put(x.coleccion, { ...x.antes, id: x.registro_id }); return; }
      if (!o) throw new Error('Ya no existe: buscalo en la Papelera.');
      const n = { ...o, ...(x.antes || {}) };
      Object.keys(x.despues || {}).forEach((k) => { if (!(k in (x.antes || {}))) delete n[k]; });
      DB.put(x.coleccion, n);
    };
    try {
      let lote = [h];
      if (h.accion === 'delete') {
        const t = new Date(h.fecha).getTime(), M = 2 * 60e3;
        const cerca = await pedir(DB.tabla('historial').select('*').eq('accion', 'delete').gte('fecha', new Date(t - M).toISOString()).lte('fecha', new Date(t + M).toISOString()).limit(500));
        const id = h.registro_id;
        lote = [h, ...cerca.filter((x) => x.id !== h.id && (x.registro_id === id || (['deportistas', 'miembros'].includes(h.coleccion) && (x.antes || {}).deportistaId === id) || (h.coleccion === 'entrenos' && (x.antes || {}).entrenoId === id)))];
        // Primero la cuenta: sin ella la ficha queda como "sin cuenta"
        lote.sort((a, b) => (b.coleccion === 'miembros') - (a.coleccion === 'miembros'));
        lote = lote.filter((x) => (x.coleccion === 'miembros' ? !DB.tieneCuenta(x.registro_id) : !DB.get(x.coleccion, x.registro_id)));
        // Al borrar un entreno, sus resultados quedan sueltos: se vuelven a enganchar
        if (h.coleccion === 'entrenos') {
          const sueltos = await pedir(DB.tabla('historial').select('*').eq('accion', 'update').eq('coleccion', 'resultados').gte('fecha', new Date(t - M).toISOString()).lte('fecha', new Date(t + M).toISOString()).limit(500));
          sueltos.filter((x) => (x.antes || {}).entrenoId === id && (DB.get('resultados', x.registro_id) || {}).entrenoId === null).forEach((x) => lote.push({ ...x, antes: { entrenoId: id }, despues: {} }));
        }
      }
      if (!lote.length) { if (close) close(); U.toast('Eso ya está recuperado.'); return; }
      for (const x of lote) await una(x);
      if (close) close();
      U.toast(h.accion === 'delete' ? `Recuperado${lote.length > 1 ? `, con ${lote.length - 1} dato${lote.length > 2 ? 's' : ''} más` : ''}` : 'Volvió a como estaba', 'ok');
      Coach.rerender();
    } catch (e) { U.toast(e.message, 'error'); }
  }
  const sePuedeVolver = (h) => (h.accion === 'delete' && h.antes && !(h.coleccion === 'miembros' ? DB.tieneCuenta(h.registro_id) : DB.get(h.coleccion, h.registro_id))) || (h.accion === 'update' && h.coleccion !== 'miembros' && !!DB.get(h.coleccion, h.registro_id));
  function detalle(h) {
    const a = h.antes || {}, d = h.despues || {};
    const ks = [...new Set([...Object.keys(a), ...Object.keys(d)])].filter((k) => CAMPOS[k]);
    U.modal({
      titulo: 'Detalle del cambio', sub: `${quien(h)} · ${diaHora(h.fecha)}`, ancho: 560,
      html: `<p style="margin-top:0">${esc(quien(h))} ${frase(h)}.</p>
        ${h.accion === 'update' ? `<div class="table-wrap"><table class="t"><thead><tr><th>Dato</th><th>Antes</th><th>Después</th></tr></thead><tbody>${ks.map((k) => `<tr><td>${CAMPOS[k]}</td><td class="muted">${esc(valor(k, a[k]))}</td><td>${esc(valor(k, d[k]))}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">Datos internos.</td></tr>'}</tbody></table></div>`
        : h.accion === 'delete' ? `<div class="card tight small">${ks.map((k) => `<div><span class="muted">${CAMPOS[k]}:</span> ${esc(valor(k, a[k]))}</div>`).join('')}</div>` : ''}
        <div class="row gap end mt"><button class="btn ghost" data-close>Cerrar</button>${sePuedeVolver(h) ? `<button class="btn primary" data-volver>${h.accion === 'delete' ? 'Recuperar' : 'Volver a como estaba'}</button>` : ''}</div>`,
      onMount: (el, close) => { const b = $('[data-volver]', el); if (b) b.onclick = () => { b.disabled = true; reponer(h, close).finally(() => { b.disabled = false; }); }; },
    });
  }
  const POR_PAGINA = 40;
  function historial(caja) {
    const gente = DB.miembros().sort((a, b) => a.nombre.localeCompare(b.nombre));
    caja.innerHTML = `<div class="row gap wrap mb"><select class="input" data-tipo style="width:auto" aria-label="Qué"><option value="">Todo</option>${Object.entries(TIPOS).map(([k, t]) => `<option value="${k}" ${st.hTipo === k ? 'selected' : ''}>${t}</option>`).join('')}</select>
        <select class="input" data-quien style="width:auto;max-width:220px" aria-label="Quién"><option value="">Todas las personas</option>${gente.map((m) => `<option value="${esc(m.id)}" ${st.hQuien === m.id ? 'selected' : ''}>${esc(m.nombre)}</option>`).join('')}</select></div>
      <div data-l></div><div class="xs muted mt-s">Se guardan 90 días, desde que se corrió el SQL. No incluye las fotos, ni cada resultado o peso nuevo que anota un atleta.</div>`;
    const out = $('[data-l]', caja);
    let l = [], hay = false, vuelta = 0;
    const pintar = () => {
      out.innerHTML = l.length ? `<div class="card flush list">${l.map((h) => `<div class="list-item click" data-h="${h.id}"><span class="${{ delete: 'red', insert: 'green' }[h.accion] || 'amber'}">${{ delete: ICON.trash, insert: ICON.plus }[h.accion] || ICON.edit}</span><div class="grow" style="min-width:0;overflow-wrap:anywhere"><div class="small">${esc(quien(h))} ${frase(h)}</div><div class="xs muted">${diaHora(h.fecha)}</div></div></div>`).join('')}</div>${hay ? '<button class="btn block mt-s" data-mas>Ver más</button>' : ''}`
        : '<div class="empty">Todavía no hay cambios para mostrar.</div>';
    };
    const traer = async () => {
      const v = ++vuelta;
      let c = DB.tabla('historial').select('*').order('id', { ascending: false }).limit(POR_PAGINA);
      if (st.hTipo) c = c.eq('coleccion', st.hTipo);
      if (st.hQuien) c = c.eq('user_id', st.hQuien);
      if (l.length) c = c.lt('id', l[l.length - 1].id);
      const n = await pedir(c);
      if (v !== vuelta || !caja.isConnected) return;
      l = [...l, ...n]; hay = n.length === POR_PAGINA; pintar();
    };
    const denuevo = () => { l = []; cargar(out, traer); };
    denuevo();
    $('[data-tipo]', caja).onchange = (e) => { st.hTipo = e.target.value; denuevo(); };
    $('[data-quien]', caja).onchange = (e) => { st.hQuien = e.target.value; denuevo(); };
    U.on(caja, 'click', '[data-mas]', (e, b) => { b.disabled = true; traer().catch((err) => { b.disabled = false; U.toast(err.message, 'error'); }); });
    U.on(caja, 'click', '[data-h]', (e, b) => detalle(l.find((h) => String(h.id) === b.dataset.h)));
  }
  function papelera(caja) {
    let l = [];
    cargar(caja, async () => {
      const desde = new Date(Date.now() - 30 * 864e5).toISOString();
      const vistos = new Set();
      l = (await pedir(DB.tabla('historial').select('*').eq('accion', 'delete').gte('fecha', desde).order('id', { ascending: false }).limit(500))).filter((h) => {
        const k = h.coleccion + h.registro_id;
        if (vistos.has(k) || h.coleccion === 'asistencia') return false;
        vistos.add(k);
        return h.coleccion === 'miembros' ? !DB.tieneCuenta(h.registro_id) : !DB.get(h.coleccion, h.registro_id);
      });
      if (!caja.isConnected) return;
      caja.innerHTML = `<p class="small muted" style="margin-top:0">Lo que se borró en los últimos 30 días. Si recuperás un entreno o a una persona, vuelve también lo que se borró con él.</p>
        ${l.length ? `<div class="card flush list">${l.map((h) => `<div class="list-item wrap"><div class="grow" style="min-width:0;flex-basis:190px;overflow-wrap:anywhere"><div class="small">${esc((COSAS[h.coleccion] || h.coleccion).replace(/^(el|la|los|una) /, (x) => x[0].toUpperCase() + x.slice(1)))} <b>${esc(cosa(h))}</b></div><div class="xs muted">Borró ${esc(quien(h))} · ${diaHora(h.fecha)}</div></div><button class="btn sm" data-ver="${h.id}">Ver</button><button class="btn sm primary" data-rec="${h.id}">Recuperar</button></div>`).join('')}</div>` : '<div class="empty">La papelera está vacía.</div>'}`;
    });
    const de = (b, k) => l.find((h) => String(h.id) === b.dataset[k]);
    U.on(caja, 'click', '[data-ver]', (e, b) => detalle(de(b, 'ver')));
    U.on(caja, 'click', '[data-rec]', (e, b) => { b.disabled = true; reponer(de(b, 'rec')).finally(() => { b.disabled = false; }); });
  }

  /* ============================================================
     Avisos para el club
     ============================================================ */
  const PARA = { todos: 'Todo el club', deportistas: 'Atletas', entrenadores: 'Entrenadores y jefes' };
  function avisos(caja) {
    const l = DB.where('avisos', (a) => a.tipo === 'general').sort((a, b) => (b.creado || '').localeCompare(a.creado || ''));
    caja.innerHTML = `<form class="card" data-nuevo><div class="field"><label>Mensaje</label><textarea name="texto" rows="3" maxlength="400" required placeholder="Mañana no hay remo por viento."></textarea></div>
        <div class="form-grid"><div class="field"><label>Para</label><select name="a">${Object.entries(PARA).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}${Logic.equipos().map((q) => `<option value="${esc(q.id)}">Equipo ${esc(q.nombre)}</option>`).join('')}</select></div>
        <div class="field"><label>Mostrar hasta</label><input type="date" name="hasta" required min="${U.hoy()}" value="${U.addDias(U.hoy(), 2)}"></div></div>
        <div class="row end"><button class="btn primary">Publicar aviso</button></div></form>
      <div class="xs muted mt-s mb">Lo ven al abrir la app. No es un mensaje de WhatsApp: a quien no la abre no le llega.</div>
      ${l.length ? `<div class="card flush list">${l.map((a) => { const v = a.hasta >= U.hoy(); return `<div class="list-item"><div class="grow" style="min-width:0;overflow-wrap:anywhere"><div class="small">${esc(a.texto)}</div><div class="xs muted">${esc(PARA[a.a] || nombreEq(a.a))} · ${v ? 'se ve hasta el ' + U.fechaCorta(a.hasta) : 'ya venció'}</div></div>${v ? '<span class="tag green">Activo</span>' : ''}<button class="icon-btn sm" data-borrar="${esc(a.id)}" aria-label="Borrar">${ICON.trash}</button></div>`; }).join('')}</div>` : ''}`;
    $('[data-nuevo]', caja).onsubmit = (e) => {
      e.preventDefault();
      const f = U.formData(e.target);
      if (!f.texto.trim()) return;
      DB.put('avisos', { tipo: 'general', para: [], a: f.a, texto: f.texto.trim(), hasta: f.hasta, creado: new Date().toISOString(), autor: DB.session.nombre || 'Administración' });
      U.toast('Aviso publicado', 'ok'); Coach.rerender();
    };
    U.on(caja, 'click', '[data-borrar]', async (e, b) => { if (await U.confirmar('¿Borrar este aviso? Deja de verse.', { ok: 'Borrar', peligro: true })) { DB.del('avisos', b.dataset.borrar); Coach.rerender(); } });
  }

  /* ============================================================
     Cuotas y apto médico (tabla privada)
     data = { apto: 'AAAA-MM-DD', cuotas: { 'AAAA-MM': fecha de pago }, avisar: 'AAAA-MM' }
     ============================================================ */
  const DIAS_APTO = 30;
  const estadoApto = (d) => (!d.apto ? 'falta' : d.apto < U.hoy() ? 'vencido' : d.apto <= U.addDias(U.hoy(), DIAS_APTO) ? 'pronto' : 'bien');
  function cuotas(caja) {
    cargar(caja, async () => {
      const filas = await pedir(DB.tabla('fichas_privadas').select('deportista_id,data'));
      if (!caja.isConnected) return;
      const fichas = new Map(filas.map((x) => [x.deportista_id, x.data || {}]));
      const deps = Logic.activos().sort((a, b) => a.nombre.localeCompare(b.nombre));
      const de = (id) => fichas.get(id) || {};
      const pago = (id) => (de(id).cuotas || {})[st.mes];
      const guardar = async (cambios) => {
        const filas = cambios.map(([id, data]) => ({ club_id: DB.session.clubId, deportista_id: id, data }));
        await pedir(DB.tabla('fichas_privadas').upsert(filas));
        cambios.forEach(([id, data]) => fichas.set(id, data));
      };
      const malApto = (d) => ['vencido', 'pronto', 'falta'].includes(estadoApto(de(d.id)));
      const pintarLista = () => {
        const q = limpio(st.cuQ.trim());
        const deben = deps.filter((d) => !pago(d.id));
        const F = [['todos', 'Todos', deps.length], ['deben', 'Deben', deben.length], ['apto', 'Revisar apto', deps.filter(malApto).length]];
        $('[data-cf]', caja).innerHTML = F.map(([k, t, n]) => `<button class="pill ${st.cuFiltro === k ? 'on solid' : ''}" data-f="${k}">${t} ${n}</button>`).join('');
        $('[data-tot]', caja).textContent = `Pagaron ${deps.length - deben.length} de ${deps.length}`;
        const T = { vencido: ['red', 'Apto vencido'], pronto: ['amber', 'Vence pronto'], falta: ['', 'Sin apto'] };
        $('[data-cl]', caja).innerHTML = deps.filter((d) => (st.cuFiltro === 'todos' || (st.cuFiltro === 'deben' ? !pago(d.id) : malApto(d))) && (!q || limpio(d.nombre).includes(q))).map((d) => {
          const e = T[estadoApto(de(d.id))];
          return `<div class="list-item wrap adm-fila"><div class="grow" style="min-width:0;flex-basis:170px"><b>${esc(d.nombre)}</b> ${e ? `<span class="tag ${e[0]}">${e[1]}</span>` : ''}<div class="xs muted">${esc(Logic.nombresEquipos(d) || 'Sin equipo')}${pago(d.id) ? ` · pagó el ${U.fechaCorta(pago(d.id))}` : ''}</div></div>
            <label class="row gap-s xs muted">Apto hasta <input class="input" type="date" data-apto="${esc(d.id)}" value="${esc(de(d.id).apto || '')}" style="width:auto"></label>
            <button class="btn sm ${pago(d.id) ? 'primary' : ''}" data-pago="${esc(d.id)}" aria-pressed="${!!pago(d.id)}">${pago(d.id) ? 'Pagó' : 'Debe'}</button></div>`;
        }).join('') || '<div class="list-item muted">No hay nadie con ese filtro.</div>';
      };
      caja.innerHTML = `<div class="row between gap wrap mb">${mesHTML(st.mes)}<b class="small" data-tot></b></div>
        <input class="input mb-s" type="search" data-cq placeholder="Buscar…" value="${esc(st.cuQ)}">
        <div class="chips-scroll mb"><div class="pills sueltas" data-cf></div></div><div class="card flush list" data-cl></div>
        <div class="row gap wrap mt"><button class="btn" data-avisar>Avisar a los que deben</button><button class="btn" data-csv>${ICON.download || ''} Planilla</button></div>
        <div class="xs muted mt-s">Tocá Debe / Pagó para cambiarlo. Solo lo ves vos; cada atleta ve únicamente lo suyo. El aviso del apto le aparece solo, 30 días antes de vencer. El de la cuota, solo si tocás «Avisar».</div>`;
      pintarLista();
      const intento = async (b, cambios, ok) => { b.disabled = true; try { await guardar(cambios); if (ok) U.toast(ok, 'ok'); } catch (e) { U.toast(e.message, 'error'); } b.disabled = false; if (caja.isConnected) pintarLista(); };
      $('[data-cq]', caja).oninput = (e) => { st.cuQ = e.target.value; pintarLista(); };
      caja.onclick = async (e) => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.f) { st.cuFiltro = b.dataset.f; pintarLista(); }
        if (b.dataset.mes) { st.mes = otroMes(st.mes, Number(b.dataset.mes)); $('[data-mes]', caja).parentElement.outerHTML = mesHTML(st.mes); pintarLista(); }
        if (b.dataset.pago) {
          const id = b.dataset.pago, c = { ...(de(id).cuotas || {}) };
          if (c[st.mes]) { if (!(await U.confirmar(`¿${Logic.nombreDep(id)} vuelve a figurar como que debe ${mesTxt(st.mes)}?`, { ok: 'Sí, debe' }))) return; delete c[st.mes]; } else c[st.mes] = U.hoy();
          intento(b, [[id, { ...de(id), cuotas: c }]]);
        }
        if (b.dataset.avisar !== undefined) {
          const l = deps.filter((d) => !pago(d.id));
          if (!l.length) { U.toast('No debe nadie este mes.', 'ok'); return; }
          if (await U.confirmar(`¿Avisar a ${l.length} atleta${l.length > 1 ? 's' : ''} que falta la cuota de ${mesTxt(st.mes)}? Cada uno ve solo lo suyo.`, { ok: 'Avisar' })) intento(b, l.map((d) => [d.id, { ...de(d.id), avisar: st.mes }]), 'Listo: lo ven al abrir la app');
        }
        if (b.dataset.csv !== undefined) U.descargarCSV(`cuotas-${st.mes}`, [['Atleta', 'Equipo', `Cuota ${mesTxt(st.mes)}`, 'Fecha de pago', 'Apto médico hasta'], ...deps.map((d) => [d.nombre, Logic.nombresEquipos(d), pago(d.id) ? 'Pagó' : 'Debe', pago(d.id) || '', de(d.id).apto || ''])]);
      };
      U.on(caja, 'change', '[data-apto]', (e, i) => (i.value && i.value < '2000' ? 0 : intento(i, [[i.dataset.apto, { ...de(i.dataset.apto), apto: i.value || null }]], 'Apto guardado')));
    });
  }
  // Lo que ve el atleta en Semana: su apto por vencer y la cuota avisada
  let mia = null, pedida = 0;
  function avisoDepHTML() {
    if (Date.now() - pedida > 10 * 60e3 && navigator.onLine) {
      pedida = Date.now();
      const id = DB.session.userId;
      pedir(DB.tabla('fichas_privadas').select('data').eq('deportista_id', id).maybeSingle()).then((r) => {
        const nueva = { id, d: (r && r.data) || {} }, antes = avisoTxt().join();
        mia = nueva;
        const caja = document.querySelector('[data-aviso-admin]');
        if (caja && antes !== avisoTxt().join()) caja.innerHTML = tarjetas();
      }).catch(() => {});
    }
    return `<div data-aviso-admin>${tarjetas()}</div>`;
  }
  function avisoTxt() {
    const d = mia && DB.session && mia.id === DB.session.userId ? mia.d : {};
    const e = d.apto ? estadoApto(d) : '';
    return [e === 'vencido' && `Tu apto médico venció el ${U.fechaMedia(d.apto)}. Llevá uno nuevo al club.`, e === 'pronto' && `Tu apto médico vence el ${U.fechaMedia(d.apto)}.`,
      d.avisar && !(d.cuotas || {})[d.avisar] && `Falta la cuota de ${mesTxt(d.avisar)}.`].filter(Boolean);
  }
  const tarjetas = () => avisoTxt().map((t) => `<div class="card tight mt-s row gap"><span class="amber">${ICON.alert}</span><div class="grow"><div class="small">${esc(t)}</div><div class="xs muted">Administración · solo lo ves vos</div></div></div>`).join('');

  /* ============================================================
     Resumen del mes
     ============================================================ */
  function datosMes(mes) {
    const desde = mes + '-01', fin = U.addDias(otroMes(mes, 1) + '-01', -1), hasta = fin < U.hoy() ? fin : U.hoy();
    const rs = DB.where('resultados', (r) => r.fecha >= desde && r.fecha <= fin);
    const calcular = (nombre, deps, ents) => {
      const ids = new Set(deps.map((d) => d.id)), l = rs.filter((r) => ids.has(r.deportistaId));
      let fueron = 0, total = 0;
      ents.filter((e) => e.fecha <= hasta).forEach((e) => {
        const suyos = new Set(l.filter((r) => r.entrenoId === e.id).map((r) => r.deportistaId));
        fueron += suyos.size; total += ids.size;
      });
      const activos = new Set(l.map((r) => r.deportistaId));
      return { nombre, deps, atletas: ids.size, activos: activos.size, entrenos: ents.length, sesiones: l.length, metros: l.reduce((a, r) => a + (r.metros || 0), 0), horas: l.reduce((a, r) => a + (r.tiempo || 0), 0) / 3600, asis: total ? Math.round(fueron / total * 100) : null, sin: deps.filter((d) => !activos.has(d.id)) };
    };
    const del = (q) => Logic.entrenosRango(desde, fin, q);
    const club = calcular('Todo el club', Logic.activos(), del(null));
    const top = Logic.activos().map((d) => ({ d, m: rs.filter((r) => r.deportistaId === d.id).reduce((a, r) => a + (r.metros || 0), 0) })).filter((x) => x.m).sort((a, b) => b.m - a.m).slice(0, 5);
    return { club, eqs: Logic.equipos().map((q) => calcular(q.nombre, Logic.deportistasDe(q.id), del(q.id))), top, eventos: Logic.eventosOrden().filter((e) => e.fecha <= fin && (e.fechaFin || e.fecha) >= desde) };
  }
  function resumen(caja) {
    const r = datosMes(st.rMes);
    const COL = ['Equipo', 'Atletas', 'Entrenaron', 'Entrenos', 'Sesiones', 'Km', 'Horas', 'Asistencia'];
    const celdas = (x) => [x.nombre, x.atletas, x.activos, x.entrenos, x.sesiones, (x.metros / 1000).toFixed(0), x.horas.toFixed(0), x.asis == null ? '—' : x.asis + ' %'];
    const tabla = (cls) => `<table class="${cls}"><thead><tr>${COL.map((c, i) => `<th class="${i ? 'r' : ''}">${c}</th>`).join('')}</tr></thead><tbody>${[r.club, ...r.eqs].map((x, k) => `<tr>${celdas(x).map((v, i) => `<td class="${i ? 'r num' : ''}">${k || i ? esc(v) : `<b>${esc(v)}</b>`}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    const topTxt = r.top.map((x, i) => `${i + 1}. ${esc(x.d.nombre)} · ${(x.m / 1000).toFixed(1).replace('.', ',')} km`);
    const sinTxt = r.club.sin.map((d) => esc(d.nombre)).sort().join(', ');
    caja.innerHTML = `<div class="row between gap wrap mb">${mesHTML(st.rMes)}<button class="btn primary" data-pdf>${ICON.download || ''} PDF</button></div>
      <div class="table-wrap">${tabla('t')}</div>
      <div class="grid2 mt"><div class="card"><div class="eyebrow mb-s">Más metros</div>${topTxt.map((t) => `<div class="small">${t}</div>`).join('') || '<span class="small muted">Sin metros anotados.</span>'}</div>
      <div class="card"><div class="eyebrow mb-s">No anotaron nada (${r.club.sin.length})</div><div class="small muted">${sinTxt || 'Nadie: anotaron todos.'}</div></div></div>
      <div class="xs muted mt-s">Asistencia: de cada entreno programado hasta hoy, qué parte de los atletas anotó su trabajo. Quien está en dos equipos cuenta en los dos.</div>`;
    U.on(caja, 'click', '[data-mes]', (e, b) => { st.rMes = otroMes(st.rMes, Number(b.dataset.mes)); Coach.rerender(); });
    $('[data-pdf]', caja).onclick = () => U.imprimir(`Resumen ${mesTxt(st.rMes)}`, `<div class="head"><b>${esc(DB.club.nombre)}</b><span>${mesTxt(st.rMes)}</span></div><h1>Resumen del mes</h1>${tabla('')}
      <h2>Más metros</h2>${topTxt.map((t) => `<div>${t}</div>`).join('') || '<div>Sin metros anotados.</div>'}
      ${r.eventos.length ? `<h2>Eventos</h2>${r.eventos.map((e) => `<div>${esc(e.nombre)} · ${U.fechaMedia(e.fecha)} · ${(e.convocados || []).length} convocados</div>`).join('')}` : ''}
      ${sinTxt ? `<h2>No anotaron nada</h2><p>${sinTxt}</p>` : ''}<p class="muted">Asistencia: parte de los atletas que anotó su trabajo en cada entreno programado.</p>`);
  }

  /* ============================================================
     Copia de seguridad: bajar y volver a cargar
     ============================================================ */
  const RESTAURABLES = ['equipos', 'deportistas', 'plantillas', 'entrenos', 'resultados', 'eventos', 'barcos', 'remos', 'incidencias', 'tripulaciones', 'rankings', 'ajustes', 'asistencia', 'maquinas'];
  function bajarCopia() {
    const c = DB.copia();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(c)], { type: 'application/json' }));
    a.download = `remo-copia-${U.hoy()}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    U.toast(`Copia descargada: ${c.registros.length} registros`, 'ok');
  }
  // Mismo texto para los mismos datos, aunque las claves estén en otro orden
  const canon = (v) => (Array.isArray(v) ? `[${v.map(canon).join()}]` : v && typeof v === 'object' ? `{${Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => JSON.stringify(k) + ':' + canon(v[k])).join()}}` : JSON.stringify(v));
  function comparar(c) {
    const falta = [], cambio = [];
    (c.registros || []).forEach((r) => {
      if (!r || !r.id || !r.data || !RESTAURABLES.includes(r.coleccion) || String(r.id).startsWith('fot_')) return;
      const x = { ...r.data, id: r.id }, o = DB.get(r.coleccion, r.id);
      const sin = ({ actualizado, ...y }) => canon(y);
      if (!o) falta.push([r.coleccion, x]); else if (sin(o) !== sin(x)) cambio.push([r.coleccion, x]);
    });
    return { falta, cambio };
  }
  function copia(caja) {
    caja.innerHTML = `<div class="grid2"><div class="card"><div class="eyebrow mb">Descargar</div><p class="small muted" style="margin-top:0">Un archivo con <b>todo lo del club</b>. Guardalo en la compu o en Drive de vez en cuando. No incluye las cuotas ni los aptos médicos.</p><button class="btn primary" data-bajar>${ICON.download || ''} Descargar copia</button></div>
      <div class="card"><div class="eyebrow mb">Restaurar</div><p class="small muted" style="margin-top:0">Elegí un archivo descargado antes. Primero te muestra qué va a cambiar. Nunca borra lo que cargaste después.</p><label class="btn">Elegir archivo<input type="file" accept=".json,application/json" data-archivo hidden></label></div></div>`;
    $('[data-bajar]', caja).onclick = bajarCopia;
    $('[data-archivo]', caja).onchange = async (e) => {
      const f = e.target.files[0]; e.target.value = '';
      if (!f) return;
      let c;
      try { c = JSON.parse(await f.text()); } catch (err) { c = null; }
      if (!c || c.app !== 'REMO' || !Array.isArray(c.registros)) { U.toast('Ese archivo no es una copia de REMO.', 'error'); return; }
      if (c.club && c.club.id !== DB.club.id) { U.toast('Esa copia es de otro club.', 'error'); return; }
      const { falta, cambio } = comparar(c);
      const cuenta = (l) => Object.entries(l.reduce((m, [k]) => { m[k] = (m[k] || 0) + 1; return m; }, {})).map(([k, n]) => `${n} ${(TIPOS[k] || k).toLowerCase()}`).join(', ');
      U.modal({
        titulo: 'Restaurar copia', sub: c.fecha ? 'Del ' + diaHora(c.fecha) : '', ancho: 520, cuidar: true,
        html: !falta.length && !cambio.length ? '<p>Está todo igual que en la copia: no hay nada para restaurar.</p><div class="row end"><button class="btn" data-close>Cerrar</button></div>'
          : `<form><label class="check"><input type="radio" name="m" value="falta" ${falta.length ? 'checked' : 'disabled'}> <span><b>Agregar solo lo que falta</b><div class="xs muted">${falta.length ? esc(cuenta(falta)) : 'No falta nada.'}</div></span></label>
            <label class="check mt-s"><input type="radio" name="m" value="todo" ${falta.length ? '' : 'checked'} ${cambio.length ? '' : 'disabled'}> <span><b>Además, volver lo que cambió a como estaba en la copia</b><div class="xs muted">${cambio.length ? 'Se pierden los cambios posteriores en: ' + esc(cuenta(cambio)) : 'No cambió nada.'}</div></span></label>
            <div class="xs muted mt" data-av></div><div class="row gap end mt"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary">Restaurar</button></div></form>`,
        onMount: (el, close) => {
          const fo = $('form', el); if (!fo) return;
          fo.onsubmit = async (ev) => {
            ev.preventDefault();
            const l = fo.m.value === 'todo' ? [...falta, ...cambio] : falta, b = $('.btn.primary', fo);
            b.disabled = true;
            try {
              let n = 0;
              for (const col of RESTAURABLES) {
                const os = l.filter(([k]) => k === col).map(([, o]) => o);
                if (!os.length) continue;
                $('[data-av]', el).textContent = `Guardando ${n} de ${l.length}…`;
                await DB.guardarLote(col, os); n += os.length;
              }
              close(); U.toast(`Restaurado: ${n} registros`, 'ok');
            } catch (err) { b.disabled = false; U.toast(fallo(err).message, 'error'); DB.recargar(true).catch(() => {}); return; }
            Coach.rerender();
          };
        },
      });
    };
  }

  /* ============================================================
     IA: qué está haciendo ahora y todo lo que hizo, paso a paso
     ============================================================ */
  const IA_ESTADO = { leyendo: ['Leyendo…', 'cyan'], ok: ['Leída', 'green'], parcial: ['Leyó una parte', 'amber'], sigue: ['Sigue con otro modelo', 'cyan'], error: ['No pudo', 'red'], cortada: ['Se cortó', 'red'] };
  const iaAbiertas = new Set(); // lecturas desplegadas
  const segs = (ms) => (ms < 60e3 ? `${(ms / 1000).toFixed(1).replace('.', ',')} s` : `${Math.floor(ms / 60e3)} min ${Math.round((ms % 60e3) / 1000)} s`);
  const horaSeg = (iso) => { const d = new Date(iso); return `${U.pad(d.getHours())}:${U.pad(d.getMinutes())}:${U.pad(d.getSeconds())}`; };
  function lecturaHTML({ id, data: d }) {
    const [txt, color] = IA_ESTADO[ProcesoIA.cortada(d) ? 'cortada' : d.estado] || IA_ESTADO.error;
    const vive = !d.fin && !ProcesoIA.cortada(d), items = d.items || [], pasos = d.pasos || [];
    const dura = Date.parse(d.fin || (vive ? new Date() : d.visto)) - Date.parse(d.inicio);
    return `<details class="ia-log" data-log="${esc(id)}" ${iaAbiertas.has(id) ? 'open' : ''}><summary><div class="grow" style="min-width:0"><div class="row gap-s wrap"><b>${esc(items.map((x) => Logic.nombreDep(x.dep)).join(', '))}</b><span class="tag ${color}">${vive ? '<span class="spinner" style="width:10px;height:10px"></span> ' : ''}${txt}</span></div>
        <div class="xs muted">${diaHora(d.inicio)} · ${segs(Math.max(0, dura))} · ${d.origen === 'servidor' ? 'automática (Supabase)' : `desde el dispositivo de ${esc(d.quien || 'alguien del club')}`}</div>${vive && pasos.length ? `<div class="xs cyan">${esc(pasos[pasos.length - 1].txt)}</div>` : ''}</div></summary>
      <div class="ia-det">${items.map((x) => `<div class="small"><b>${esc(Logic.nombreDep(x.dep))}</b>${x.titulo ? ` · ${esc(x.titulo)}` : ''} · ${Number(x.n) || 0} foto${x.n === 1 ? '' : 's'}${x.res ? ` → ${esc(x.res)}` : ''}</div>`).join('')}
        <ol class="ia-pasos">${pasos.map((p) => `<li class="${p.mal ? 'red' : ''}"><span class="mono muted">${horaSeg(p.t)}</span><span>${esc(p.txt)}${p.ms != null ? ` <b class="mono">(${segs(p.ms)})</b>` : ''}</span></li>`).join('')}</ol>
        ${d.modelo || d.tokens ? `<div class="xs muted">${[d.modelo && `Modelo: ${esc(d.modelo)}`, d.tokens && `${Number(d.tokens).toLocaleString('es-AR')} tokens`].filter(Boolean).join(' · ')}</div>` : ''}
        ${d.respuesta ? `<div class="xs muted mt-s">Lo que contestó la IA:</div><pre class="ia-resp">${esc(d.respuesta)}</pre>` : ''}</div></details>`;
  }
  function ia(caja) {
    const uso = DB.get('usoia', 'fot_uso_servidor');
    caja.innerHTML = `<div class="card mb"><div class="row between gap wrap mb-s"><div class="eyebrow">Ahora</div><a class="btn sm" href="#/fotos">Fotos para revisar</a></div>${Fotos.adminHTML()}</div>
      ${UsoIA.servidorActivo() && !((uso || {}).version >= 86) ? '<div class="card mb"><b class="amber">Falta actualizar la función «gemini» en Supabase</b><div class="small muted mt-s">Hasta entonces acá no aparece lo que lee sola, y la lectura automática sigue con el límite de antes.</div></div>' : ''}
      <div class="card mb"><div class="eyebrow mb-s">Uso de hoy</div>${UsoIA.html()}</div>
      <div class="row between gap wrap mb-s"><div class="eyebrow">Todo lo que hizo</div><div class="pills sueltas">${[['', 'Todo'], ['mal', 'Con problemas']].map(([k, t]) => `<button class="pill ${(st.iaVer || '') === k ? 'on solid' : ''}" data-ia-ver="${k}">${t}</button>`).join('')}</div></div>
      <div data-l></div><div class="xs muted mt-s">Se actualiza solo. Tocá una lectura para ver cada paso. Se guarda ${ProcesoIA.DIAS} días.</div>`;
    const out = $('[data-l]', caja);
    let l = [], n = POR_PAGINA, visto = '', pidiendo = false;
    const pintar = () => {
      const ver = st.iaVer === 'mal' ? l.filter((x) => ProcesoIA.cortada(x.data) || ['error', 'parcial'].includes(x.data.estado) || (x.data.pasos || []).some((p) => p.mal)) : l;
      const html = (ver.length ? `<div class="card flush">${ver.map(lecturaHTML).join('')}</div>` : `<div class="empty">${l.length ? 'Ninguna lectura tuvo problemas. 👌' : 'Todavía no hay lecturas para mostrar.'}</div>`) + (l.length >= n ? '<button class="btn block mt" data-mas>Ver más</button>' : '');
      if (html === visto) return;
      // Repintar no puede mover lo que se está leyendo
      const tops = new Map([...out.querySelectorAll('.ia-log')].map((x) => [x.dataset.log, x.querySelector('.ia-resp')?.scrollTop || 0]));
      visto = html; out.innerHTML = html;
      out.querySelectorAll('.ia-log').forEach((x) => { const r = x.querySelector('.ia-resp'); if (r) r.scrollTop = tops.get(x.dataset.log) || 0; });
    };
    const traer = async () => { const r = await pedir(ProcesoIA.consulta(n)); if (!caja.isConnected) return; l = r; pintar(); };
    cargar(out, traer);
    ProcesoIA.limpiar(DB.session.clubId);
    // En vivo: cada 4 segundos mientras la pantalla está a la vista
    const t = setInterval(async () => {
      if (!caja.isConnected) return clearInterval(t);
      if (pidiendo || document.visibilityState === 'hidden' || !navigator.onLine || (window.getSelection && String(getSelection()))) return;
      pidiendo = true;
      try { await traer(); } catch (e) { console.warn('Registro de la IA', e); } finally { pidiendo = false; }
    }, 4000);
    out.addEventListener('toggle', (e) => { const id = e.target.dataset && e.target.dataset.log; if (id && e.target.isConnected) iaAbiertas[e.target.open ? 'add' : 'delete'](id); }, true);
    U.on(caja, 'click', '[data-ia-ver]', (e, b) => { st.iaVer = b.dataset.iaVer; caja.querySelectorAll('[data-ia-ver]').forEach((x) => { x.className = `pill ${x === b ? 'on solid' : ''}`; }); pintar(); });
    U.on(caja, 'click', '[data-mas]', (e, b) => { b.disabled = true; n += POR_PAGINA; traer().catch((err) => { b.disabled = false; U.toast(err.message, 'error'); }); });
  }

  // Al juntar dos cuentas, la cuota y el apto pasan a la nueva
  async function moverFicha(a, b) {
    if (!Logic.soyAdmin()) return;
    try {
      const l = await pedir(DB.tabla('fichas_privadas').select('*').in('deportista_id', [a, b]));
      const va = l.find((x) => x.deportista_id === a), vb = l.find((x) => x.deportista_id === b);
      if (!va) return;
      const d = { ...va.data, ...((vb || {}).data || {}), cuotas: { ...(va.data.cuotas || {}), ...(((vb || {}).data || {}).cuotas || {}) } };
      await pedir(DB.tabla('fichas_privadas').upsert([{ club_id: va.club_id, deportista_id: b, data: d }]));
      await pedir(DB.tabla('fichas_privadas').delete().eq('deportista_id', a));
    } catch (e) { console.warn('ficha privada', e); }
  }

  return { avisoDepHTML, bajarCopia, moverFicha };
})();
