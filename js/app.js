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
    if (s.rol === 'suspendido') return pantallaSuspendido();
    const path = location.hash || '';
    if (s.rol === 'entrenador') {
      document.body.classList.remove('ath');
      if (Logic.soyAdmin() && (!path || path === '#/')) history.replaceState(null, '', '#/admin');
      else if ((/^#\/admin/.test(path) && !Logic.soyAdmin()) || !/^#\/(admin|panel|calendario|plantillas|hangar|eventos|tecnico|solicitudes|club|calculadora|rankings|equipo|deportista|remeros|entrenamientos|agua|seguimiento|asistencia|comparar|fotos|pesas)/.test(path)) { history.replaceState(null, '', '#/panel'); }
      Coach.render(root(), location.hash);
    } else {
      document.body.classList.add('ath');
      if (!/^#\/(semana|datos|ergo|tabla|pesas|perfil)/.test(path)) history.replaceState(null, '', '#/semana');
      Athlete.render(root(), location.hash);
      Metas.notificar();
    }
  }

  async function logout() {
    if ((await DB.logout()) === false) return;
    history.replaceState(null, '', '#/');
    root().innerHTML = '';
    route();
  }

  // La sesión se cortó sola: se pide solo la contraseña y sigue donde estaba (ver DB.reentrar)
  function volverAEntrar() {
    if (document.querySelector('[data-reentrar]')) return;
    U.modal({
      titulo: 'Volvé a entrar', sub: DB.session.nombre || '', ancho: 400,
      html: `<form data-reentrar><p class="small muted" style="margin-top:0">Tu sesión venció. Lo que anotaste sigue guardado en este dispositivo y se sube cuando entres.</p>
        <input type="hidden" autocomplete="username" value="${U.esc(DB.session.email || '')}">
        <div class="field"><label>Contraseña</label><input name="pass" type="password" required autocomplete="current-password"></div>
        <div class="row gap end"><button type="button" class="btn ghost" data-close>Ahora no</button><button class="btn primary">Entrar</button></div></form>`,
      onMount: (el, close) => {
        el.querySelector('form').onsubmit = async (e) => {
          e.preventDefault();
          const b = el.querySelector('.btn.primary'); b.disabled = true;
          try { await DB.reentrar(e.target.pass.value); close(); U.toast('Listo, ya estás adentro', 'ok'); route(); }
          catch (err) { b.disabled = false; U.toast(err.message, 'error'); }
        };
      },
    });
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
            <div class="feat"><span>Planificación de entrenos</span><span>Estadísticas de rendimiento</span><span>Seguimiento de cada remero</span><span>Tripulaciones y hangar</span><span>Eventos y regatas</span><span>Lectura de pantallas con IA</span><span>Carga y bienestar</span><span>Calculadora de parcial y vatios</span></div>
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
          </form>` : '<div class="card small muted">Las cuentas reales no están configuradas (falta Supabase en <span class="mono">js/config.js</span>). </div>'}`;
      } else {
        box.innerHTML = `
          <h2>Crear cuenta</h2><div class="small muted mt-s mb">Si sos deportista, entrás enseguida. Si sos entrenador/a, te tiene que aprobar otro entrenador del club.</div>
          <form data-reg>
            <div class="field"><label>Nombre y apellido</label><input name="nombre" required></div>
            <div class="field"><label>Usuario o email</label><input name="usuario" required autocomplete="username"><div class="hint">Si ponés un usuario sin @ no hace falta confirmar email.</div></div>
            <div class="field"><label>Contraseña</label><input name="pass" type="password" minlength="6" required autocomplete="new-password"></div>
            <div class="field"><label>Soy</label><select name="rolPedido"><option value="deportista">Deportista</option><option value="entrenador">Entrenador/a</option></select></div>
            <button class="btn primary block lg upper">Crear cuenta</button>
            <div class="small muted mt">¿Ya tenés cuenta? <button type="button" class="link" data-m="entrar">Entrá</button></div>
          </form>`;
        $('[data-reg]', box).onsubmit = async (e) => {
          e.preventDefault();
          const f = U.formData(e.target);
          const btn = e.target.querySelector('button.primary'); btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>';
          try { await DB.registrar(f); location.hash = ''; route(); }
          catch (err) { U.toast(err.message, 'error'); btn.disabled = false; btn.textContent = 'Crear cuenta'; }
        };
      }
      const lf = $('[data-login]', box);
      if (lf) lf.onsubmit = async (e) => {
        e.preventDefault();
        const f = U.formData(e.target);
        const btn = e.target.querySelector('button.primary'); btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>';
        try { await DB.login(f.u, f.p); location.hash = ''; route(); }
        catch (err) { U.toast(err.message, 'error'); btn.disabled = false; btn.textContent = 'Entrar'; }
      };
    };

    U.on(box, 'click', '[data-m]', (e, b) => pintar(b.dataset.m)); // una sola vez: adentro de pintar se iban sumando
    pintar(modo);
  }

  function pantallaSuspendido() {
    const h = DB.session.suspendidoHasta || '';
    document.body.classList.remove('ath');
    root().innerHTML = `<div class="login-box" style="min-height:100vh"><div class="inner" style="text-align:center">
      <div class="logo mb">${ICON.oar} REMO</div><h2>Tu cuenta está suspendida</h2>
      <p class="muted">${h > '2090' ? 'El administrador del club la tiene que habilitar.' : `Vas a poder entrar de nuevo después del ${U.fechaMedia(h)}.`} Tus datos siguen guardados.</p>
      <div class="row gap mt" style="justify-content:center"><button class="btn primary" data-re>Volver a comprobar</button><button class="btn" data-out>Cerrar sesión</button></div></div></div>`;
    $('[data-re]', root()).onclick = async () => { try { await DB.recargar(true); route(); } catch (e) { U.toast(e.message, 'error'); } };
    $('[data-out]', root()).onclick = logout;
  }

  function pantallaPendiente() {
    root().innerHTML = `<div class="login-box" style="min-height:100vh"><div class="inner" style="text-align:center">
      <div class="logo mb">${ICON.oar} REMO</div>
      <h2>¡Ya casi, ${esc((DB.session.nombre || '').split(' ')[0])}!</h2>
      <p class="muted">${DB.session.rolPedido === 'entrenador' ? 'Tu solicitud como entrenador/a llegó al club. Cuando otro entrenador la apruebe vas a poder entrar.' : 'Tu cuenta ya está creada. En unos minutos vas a poder entrar: tocá Volver a comprobar.'}</p>
      <div class="row gap mt" style="justify-content:center"><button class="btn primary" data-re>Volver a comprobar</button><button class="btn" data-out>Cerrar sesión</button></div></div></div>`;
    $('[data-re]', root()).onclick = async () => { try { await DB.recargar(); route(); } catch (e) { U.toast(e.message, 'error'); } };
    $('[data-out]', root()).onclick = logout;
  }

  // Versión de la app: tiene que coincidir con version.json y con los ?v= de index.html.
  // Si en el servidor hay una más nueva, se recarga con la URL cambiada para saltear el caché.
  const VERSION = '85';
  function buscarVersionNueva() {
    fetch('version.json?t=' + Date.now(), { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((v) => {
      if (!v || !v.v || v.v === VERSION || sessionStorage.getItem('remo-v') === v.v) return;
      // No cortar algo que está cargando: se actualiza la próxima vez
      const a = document.activeElement;
      if (document.querySelector('.modal-bg') || Athlete.ocupado() || (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) return;
      sessionStorage.setItem('remo-v', v.v);
      location.replace(location.pathname + '?v=' + encodeURIComponent(v.v) + location.hash);
    }).catch(() => {});
  }

  // Tema: 'auto' (según el celular), 'claro' u 'oscuro'
  const LS_TEMA = 'remo-tema';
  const temaGuardado = () => localStorage.getItem(LS_TEMA) || 'oscuro';
  function aplicarTema() {
    const t = temaGuardado();
    const claro = t === 'claro' || (t === 'auto' && window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches);
    document.documentElement.dataset.tema = claro ? 'claro' : 'oscuro';
    const m = document.querySelector('meta[name=theme-color]');
    if (m) m.content = claro ? '#f4f6f8' : '#080b10';
  }
  function setTema(t) { localStorage.setItem(LS_TEMA, t); aplicarTema(); }
  const temaHTML = () => `<div class="list-item"><span>${ICON.sun || ICON.sparkle}</span><div class="grow">Apariencia<div class="xs muted">El modo claro se lee mejor al sol.</div></div>
    <select class="input" data-tema-sel style="max-width:130px">${[['oscuro', 'Oscuro'], ['claro', 'Claro'], ['auto', 'Automático']].map(([k, n]) => `<option value="${k}" ${temaGuardado() === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>`;
  document.addEventListener('change', (e) => { const s = e.target.closest("[data-tema-sel]"); if (s) setTema(s.value); });
  if (window.matchMedia) matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', aplicarTema);
  aplicarTema();

  async function iniciar() {
    buscarVersionNueva();
    root().innerHTML = '<div style="min-height:100vh;display:grid;place-items:center"><span class="spinner" style="width:28px;height:28px"></span></div>';
    // Cuando termina de bajar lo nuevo en segundo plano, se redibuja la pantalla
    // (salvo que haya algo abierto o se esté escribiendo, para no cortar nada)
    DB.onSync(({ cambios, cambioRol }) => {
      if (cambioRol) { route(); return; }
      if (!cambios || document.querySelector('.modal-bg')) return;
      const a = document.activeElement;
      if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
      const y = window.scrollY;
      route();
      window.scrollTo(0, y);
    });
    try { await DB.init(); }
    catch (e) { U.toast(e.message, 'error'); }
    route();
    // Funciona sin señal: guarda los archivos de la app en el celular
    if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW', e));
    window.addEventListener('hashchange', route);
    // Al volver a la app, recargar datos de Supabase (lo que anotaron otros)
    let ultima = Date.now();
    document.addEventListener('visibilitychange', async () => {
      if (document.visibilityState === 'visible') buscarVersionNueva();
      if (document.visibilityState !== 'visible' || !DB.session || DB.session.modo !== 'supabase') return;
      if (Date.now() - ultima < 30000 || document.querySelector('.modal-bg')) return;
      ultima = Date.now();
      try { await DB.recargar(); } catch (e) { console.warn(e); }
    });
  }

  return { iniciar, route, logout, volverAEntrar, temaHTML };
})();

document.addEventListener('DOMContentLoaded', App.iniciar);

// Sin zoom en el celular: Safari ignora user-scalable=no, así que se bloquean
// el gesto de pellizcar y el doble toque. Los botones no: tocar rápido + o − en Pesas perdía toques
// (en ellos ya evita el zoom el touch-action del CSS).
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('touchmove', (e) => { if (e.touches && e.touches.length > 1) e.preventDefault(); }, { passive: false });
let ultimoToque = 0;
document.addEventListener('touchend', (e) => {
  const ahora = Date.now();
  if (ahora - ultimoToque < 300 && !e.target.closest('input, textarea, select, button, a')) e.preventDefault();
  ultimoToque = ahora;
}, { passive: false });
