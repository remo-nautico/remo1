/* ============================================================
   REMO · Arranque, acceso y navegación
   ============================================================ */
const App = (() => {
  const { esc, $ } = U;
  const root = () => document.getElementById('app');

  function route() {
    const s = DB.session;
    if (!s) return pantallaAcceso();
    if (s.rol === 'pendiente') return pantallaPendiente();
    const path = location.hash || '';
    if (s.rol === 'entrenador') {
      document.body.classList.remove('ath');
      if (!path || path === '#/' || !/^#\/(panel|calendario|plantillas|hangar|eventos|tecnico|solicitudes|club|calculadora|equipo|deportista)/.test(path)) { history.replaceState(null, '', '#/panel'); }
      Coach.render(root(), location.hash);
    } else {
      document.body.classList.add('ath');
      if (!/^#\/(semana|datos|ergo|calendario|perfil)/.test(path)) history.replaceState(null, '', '#/semana');
      Athlete.render(root(), location.hash);
    }
  }

  async function logout() {
    await DB.logout();
    history.replaceState(null, '', '#/');
    root().innerHTML = '';
    route();
  }

  /* ---------------- Acceso ---------------- */
  function pantallaAcceso(modo = 'entrar') {
    document.body.classList.remove('ath');
    const real = DB.supabaseDisponible();
    root().innerHTML = `
      <div class="login-wrap">
        <section class="login-hero">
          <div class="logo">${ICON.oar} REMO</div>
          <div>
            <div class="eyebrow mb">Gestión de clubes de remo</div>
            <h1>El club entero,<br>en una sola app.</h1>
            <p class="muted" style="max-width:480px;font-size:16px;line-height:1.5">Planificá entrenos, pasá lista, armá tripulaciones y seguí la evolución de cada deportista. Ellos anotan su sesión sacándole una foto a la pantalla del ergo.</p>
            <div class="feat"><span>Planificación de entrenos</span><span>Estadísticas de rendimiento</span><span>Asistencia y seguimiento</span><span>Tripulaciones y hangar</span><span>Eventos y regatas</span><span>Lectura de pantallas con IA</span><span>Carga y bienestar</span><span>Calculadora de parcial y vatios</span></div>
          </div>
          <div class="xs dim">Funciona en el navegador del celular y de la compu.</div>
        </section>
        <section class="login-box"><div class="inner" data-box></div></section>
      </div>`;
    const box = $('[data-box]', root());

    const pintar = (m) => {
      if (m === 'entrar') {
        box.innerHTML = `
          <h2>Entrar</h2><div class="small muted mt-s mb">Con el usuario y la contraseña que creaste al registrarte.</div>
          ${real ? `<form data-login>
            <div class="field"><label>Usuario o email</label><input name="u" autocomplete="username" required></div>
            <div class="field"><label>Contraseña</label><input name="p" type="password" autocomplete="current-password" required></div>
            <button class="btn primary block lg upper">Entrar</button>
            <div class="small muted mt">¿No tenés cuenta? <button type="button" class="link" data-m="registro">Registrate</button></div>
          </form>` : '<div class="card small muted">Las cuentas reales no están configuradas (falta Supabase en <span class="mono">js/config.js</span>). Probá la demo.</div>'}
          <div class="divider">o probá la demo</div>
          <div class="demo-grid" data-demo></div>`;
        pintarDemo();
      } else {
        box.innerHTML = `
          <h2>Crear cuenta</h2><div class="small muted mt-s mb">Si tu club ya usa REMO, pedile el código a tu entrenador.</div>
          <form data-reg>
            <div class="pills mb"><button type="button" class="pill on" data-acc="unirse">Unirme a un club</button><button type="button" class="pill" data-acc="crear">Crear un club nuevo</button></div>
            <div class="field"><label>Nombre y apellido</label><input name="nombre" required></div>
            <div class="field"><label>Usuario o email</label><input name="usuario" required autocomplete="username"><div class="hint">Si ponés un usuario sin @ no hace falta confirmar email.</div></div>
            <div class="field"><label>Contraseña</label><input name="pass" type="password" minlength="6" required autocomplete="new-password"></div>
            <div data-unirse>
              <div class="field"><label>Código del club</label><input name="codigo" class="mono" style="text-transform:uppercase;letter-spacing:.15em"></div>
              <div class="field"><label>Soy</label><select name="rolPedido"><option value="deportista">Deportista</option><option value="entrenador">Entrenador/a</option></select></div>
            </div>
            <div data-crear class="hidden"><div class="field"><label>Nombre del club</label><input name="nombreClub" placeholder="Club Náutico…"></div><div class="hint mb">Vas a ser el primer entrenador del club.</div></div>
            <button class="btn primary block lg upper">Crear cuenta</button>
            <div class="small muted mt">¿Ya tenés cuenta? <button type="button" class="link" data-m="entrar">Entrá</button></div>
          </form>`;
        let accion = 'unirse';
        U.on(box, 'click', '[data-acc]', (e, b) => {
          accion = b.dataset.acc;
          U.$$('[data-acc]', box).forEach((x) => x.classList.toggle('on', x === b));
          $('[data-unirse]', box).classList.toggle('hidden', accion !== 'unirse');
          $('[data-crear]', box).classList.toggle('hidden', accion !== 'crear');
        });
        $('[data-reg]', box).onsubmit = async (e) => {
          e.preventDefault();
          const f = U.formData(e.target);
          if (accion === 'unirse' && !f.codigo.trim()) { U.toast('Poné el código del club.', 'error'); return; }
          if (accion === 'crear' && !f.nombreClub.trim()) { U.toast('Poné el nombre del club.', 'error'); return; }
          const btn = e.target.querySelector('button.primary'); btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>';
          try { await DB.registrar({ ...f, accion }); location.hash = ''; route(); }
          catch (err) { U.toast(err.message, 'error'); btn.disabled = false; btn.textContent = 'Crear cuenta'; }
        };
      }
      U.on(box, 'click', '[data-m]', (e, b) => pintar(b.dataset.m));
      const lf = $('[data-login]', box);
      if (lf) lf.onsubmit = async (e) => {
        e.preventDefault();
        const f = U.formData(e.target);
        const btn = e.target.querySelector('button.primary'); btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>';
        try { await DB.login(f.u, f.p); location.hash = ''; route(); }
        catch (err) { U.toast(err.message, 'error'); btn.disabled = false; btn.textContent = 'Entrar'; }
      };
    };

    const pintarDemo = () => {
      const { entrenadores, deportistas, equipos } = DB.demoUsuarios();
      const cont = $('[data-demo]', box);
      cont.innerHTML = `
        ${entrenadores.slice(0, 1).map((u) => `<button class="demo-user" data-demo-u="${u.id}" data-rol="entrenador"><span class="avatar">${U.iniciales(u.nombre)}</span><span class="grow"><b>${esc(u.nombre)}</b><div class="xs muted">Entrenador · panel completo</div></span><span class="tag green">Entrenador</span></button>`).join('')}
        <div class="field mt-s" style="margin-bottom:0"><label>O entrá como deportista</label><select class="input" data-dep>${equipos.map((q) => `<optgroup label="${esc(q.nombre)}">${deportistas.filter((d) => d.equipoId === q.id).map((d) => `<option value="${d.id}">${esc(d.nombre)}</option>`).join('')}</optgroup>`).join('')}</select></div>
        <button class="btn block" data-dep-go>${ICON.user} Entrar como deportista</button>`;
      U.on(cont, 'click', '[data-demo-u]', (e, b) => { DB.loginDemo(b.dataset.rol, b.dataset.demoU); location.hash = ''; route(); });
      $('[data-dep-go]', cont).onclick = () => { DB.loginDemo('deportista', $('[data-dep]', cont).value); location.hash = ''; route(); };
    };
    pintar(modo);
  }

  function pantallaPendiente() {
    root().innerHTML = `<div class="login-box" style="min-height:100vh"><div class="inner" style="text-align:center">
      <div class="logo mb">${ICON.oar} REMO</div>
      <h2>¡Ya casi, ${esc((DB.session.nombre || '').split(' ')[0])}!</h2>
      <p class="muted">Tu solicitud llegó al club. Cuando un entrenador la apruebe vas a poder entrar.</p>
      <div class="row gap mt" style="justify-content:center"><button class="btn primary" data-re>Volver a comprobar</button><button class="btn" data-out>Cerrar sesión</button></div></div></div>`;
    $('[data-re]', root()).onclick = async () => { try { await DB.recargar(); route(); } catch (e) { U.toast(e.message, 'error'); } };
    $('[data-out]', root()).onclick = logout;
  }

  async function iniciar() {
    root().innerHTML = '<div style="min-height:100vh;display:grid;place-items:center"><span class="spinner" style="width:28px;height:28px"></span></div>';
    try { await DB.init(); }
    catch (e) { U.toast(e.message, 'error'); }
    route();
    window.addEventListener('hashchange', route);
    // Al volver a la app, recargar datos de Supabase (lo que anotaron otros)
    let ultima = Date.now();
    document.addEventListener('visibilitychange', async () => {
      if (document.visibilityState !== 'visible' || !DB.session || DB.session.modo !== 'supabase') return;
      if (Date.now() - ultima < 30000 || document.querySelector('.modal-bg')) return;
      ultima = Date.now();
      try { await DB.recargar(); route(); } catch (e) { console.warn(e); }
    });
  }

  return { iniciar, route, logout };
})();

document.addEventListener('DOMContentLoaded', App.iniciar);
