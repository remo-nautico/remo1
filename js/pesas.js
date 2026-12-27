/* ============================================================
   REMO · Pesas: anotador de peso por máquina
   ------------------------------------------------------------
   Dos categorías: Gym de fuerza y Plan francés.
   - El entrenador carga las máquinas (colección "maquinas"):
     nombre, categoría, peso inicial y de a cuánto se sube.
   - El deportista solo suma o resta peso. Cada cambio queda
     anotado con la fecha en su ficha (deportistas.pesos), que es
     lo que ya puede escribir con sus permisos. Un registro por día.
   - Los dos ven cómo fue subiendo el peso.
   ============================================================ */
const Pesas = (() => {
  const { esc, $ } = U;
  const CATS = { gym: { nombre: 'Gym de fuerza', corto: 'Gym', color: '#b48cff' }, frances: { nombre: 'Plan francés', corto: 'Francés', color: '#ffb547' } };
  const st = { cat: 'gym', catCoach: 'gym', eq: '' };

  const kg = (n) => (n == null ? '—' : `${String(+Number(n).toFixed(2)).replace('.', ',')} kg`);
  const maquinas = (cat) => DB.where('maquinas', (m) => !m.archivada && (!cat || m.categoria === cat))
    .sort((a, b) => (a.orden ?? 999) - (b.orden ?? 999) || a.nombre.localeCompare(b.nombre));
  const historial = (dep, maqId) => ((dep && dep.pesos && dep.pesos[maqId]) || []).slice().sort((a, b) => a.f.localeCompare(b.f));
  // Peso actual: el último anotado o, si nunca anotó, el que puso el entrenador
  function actual(dep, m) { const h = historial(dep, m.id); return h.length ? h[h.length - 1].kg : (m.peso ?? null); }
  // Cuánto cambió desde el primer registro
  function cambio(dep, m) {
    const h = historial(dep, m.id);
    if (!h.length) return null;
    const ini = h.length > 1 ? h[0] : { kg: m.peso, f: null };
    return ini.kg == null ? null : { kg: +(h[h.length - 1].kg - ini.kg).toFixed(2), desde: ini.f };
  }
  // Guarda el peso de hoy (un registro por día: si ya anotó hoy, se reemplaza)
  function anotar(depId, maqId, valor) {
    const dep = DB.get('deportistas', depId) || (depId === DB.session.userId ? { id: depId, nombre: DB.session.nombre } : null);
    if (!dep) return null;
    const v = Math.max(0, Math.round(Number(valor) * 100) / 100);
    const hoy = U.hoy();
    const h = historial(dep, maqId).filter((x) => x.f !== hoy);
    h.push({ f: hoy, kg: v });
    return DB.put('deportistas', { ...dep, pesos: { ...(dep.pesos || {}), [maqId]: h } });
  }

  const pills = (sel, attr) => `<div class="pills mb">${Object.entries(CATS).map(([k, c]) => `<button class="pill ${sel === k ? 'on solid' : ''}" ${attr}="${k}">${c.nombre}</button>`).join('')}</div>`;
  const textoCambio = (c) => (!c || !c.kg ? '' : `<span class="${c.kg > 0 ? 'green' : 'amber'}">${c.kg > 0 ? '▲ +' : '▼ '}${kg(c.kg)}</span>${c.desde ? ` desde el ${esc(U.fechaCorta(c.desde))}` : ' desde el inicio'}`);

  // Gráfico de cómo fue subiendo el peso en una máquina
  function grafico(dep, m, alto = 200) {
    const h = historial(dep, m.id);
    const puntos = (h.length ? h : []).map((x) => ({ fecha: x.f, y: x.kg, txt: kg(x.kg) }));
    if (puntos.length < 2) return `<div class="small muted">${puntos.length ? 'Cuando anotes otro día vas a ver acá cómo sube el peso.' : 'Todavía no hay pesos anotados.'}</div>`;
    return Charts.linea([{ nombre: m.nombre, color: (CATS[m.categoria] || CATS.gym).color, puntos }], { fmt: (v) => `${Math.round(v)} kg`, area: true, puntos: true, alto, ancho: 380 });
  }

  // Detalle de una máquina para un deportista: gráfico, historial y poner un peso exacto
  function detalle(depId, maqId, alCambiar = () => {}) {
    const m = DB.get('maquinas', maqId);
    const dep = DB.get('deportistas', depId);
    if (!m || !dep) return;
    const yo = depId === DB.session.userId;
    const h = historial(dep, m.id).reverse();
    U.modal({
      titulo: m.nombre, sub: `${(CATS[m.categoria] || CATS.gym).nombre}${yo ? '' : ' · ' + dep.nombre}`, ancho: 480,
      html: `${m.nota ? `<div class="small muted mb">${esc(m.nota)}</div>` : ''}
        <div class="row between mb"><div><div class="lbl">Peso actual</div><div class="big-num" style="font-size:32px">${kg(actual(dep, m))}</div></div><div class="small muted" style="text-align:right">${textoCambio(cambio(dep, m))}</div></div>
        ${grafico(dep, m)}
        ${yo || DB.session.rol === 'entrenador' ? `<form class="row gap mt" data-exacto><input class="input mono" name="kg" inputmode="decimal" placeholder="Peso exacto" style="max-width:140px"><button class="btn">Anotar hoy</button></form>` : ''}
        ${h.length ? `<div class="eyebrow mt mb-s">Historial</div><div class="card flush list">${h.slice(0, 30).map((x) => `<div class="list-item"><span class="grow small">${esc(U.fechaMedia(x.f))}</span><b class="mono">${kg(x.kg)}</b></div>`).join('')}</div>` : ''}`,
      onMount: (el, close) => {
        const f = $('[data-exacto]', el);
        if (f) f.onsubmit = (e) => {
          e.preventDefault();
          const v = Number(String(f.kg.value).replace(',', '.'));
          if (!(v >= 0) || f.kg.value === '') { U.toast('Escribí el peso en kg', 'error'); return; }
          anotar(depId, maqId, v); close(); alCambiar();
        };
      },
    });
  }

  /* ---------- Deportista ---------- */
  // Progreso de todas las máquinas de una categoría: una línea por máquina
  function progresoHTML(dep, ms) {
    const con = ms.filter((m) => historial(dep, m.id).length);
    if (!con.length) return `<div class="small muted">Cuando anotes pesos vas a ver acá cómo suben.</div>`;
    const subido = con.reduce((a, m) => { const c = cambio(dep, m); return a + (c && c.kg > 0 ? c.kg : 0); }, 0);
    const series = con.map((m, i) => {
      const h = historial(dep, m.id);
      // Arranca en el peso que puso el entrenador, si el primer registro es otro
      const pts = h.map((x) => ({ fecha: x.f, y: x.kg, txt: kg(x.kg) }));
      return { nombre: m.nombre, color: Charts.PALETA[i % Charts.PALETA.length], puntos: pts };
    });
    const dias = new Set(con.flatMap((m) => historial(dep, m.id).map((x) => x.f))).size;
    return `<div class="row gap wrap mb-s"><div class="grow"><div class="lbl">Subiste en total</div><div class="big-num" style="font-size:26px">${subido > 0 ? '+' + kg(subido) : kg(0)}</div></div>
        <div style="text-align:right"><div class="lbl">Días anotados</div><div class="big-num" style="font-size:26px">${dias}</div></div></div>
      ${dias > 1 || con.length > 1 ? Charts.linea(series, { fmt: (v) => `${Math.round(v)} kg`, puntos: true, alto: 210, ancho: 380 }) : '<div class="small muted">Anotá otro día para ver la línea de progreso.</div>'}
      <div class="xs muted mt-s">Tocá el nombre de una máquina para ver su historial.</div>`;
  }

  /* ---------- Deportista ---------- */
  function vistaDeportista(main, me, refrescar) {
    const ms = maquinas(st.cat);
    const dep = () => DB.get('deportistas', me.id) || me;
    main.innerHTML = `<div class="eyebrow">Pesas</div><h1>¿Cuánto levantaste?</h1>
      <div class="small muted mb">Tocá <b>+</b> o <b>−</b>, o tocá el número para escribir el peso. Se guarda solo.</div>
      ${pills(st.cat, 'data-pcat')}
      ${ms.length ? `<div class="col gap">${ms.map((m) => {
        const paso = m.paso || 2.5;
        return `<div class="card pesa" data-maq="${m.id}">
          <button class="link-btn pesa-nombre" data-ver="${m.id}"><b class="ellipsis">${esc(m.nombre)}</b>${m.nota ? `<span class="xs muted ellipsis">${esc(m.nota)}</span>` : ''}<span class="dim pesa-ver">${ICON.chart}</span></button>
          <div class="pesa-ctl mt">
            <button class="btn pesa-btn" data-menos="${m.id}" aria-label="Restar ${paso} kg">−</button>
            <div class="pesa-centro">
              <button class="pesa-kg" data-escribir="${m.id}" aria-label="Escribir el peso de ${esc(m.nombre)}"><span data-kg>${kg(actual(dep(), m))}</span></button>
              <div class="xs muted" data-cambio>${textoCambio(cambio(dep(), m)) || `de a ${kg(paso)}`}</div>
            </div>
            <button class="btn primary pesa-btn" data-mas="${m.id}" aria-label="Sumar ${paso} kg">+</button>
          </div></div>`;
      }).join('')}</div>
      <div class="card mt"><div class="card-head"><b>Tu progreso · ${CATS[st.cat].nombre}</b></div><div data-progreso>${progresoHTML(dep(), ms)}</div></div>` : `<div class="empty">Tu entrenador todavía no cargó máquinas de ${CATS[st.cat].nombre.toLowerCase()}.</div>`}`;
    const prog = main.querySelector('[data-progreso]');
    const pintar = (id, valor) => {
      const m = DB.get('maquinas', id);
      const card = main.querySelector(`[data-maq="${id}"]`);
      if (!card) return;
      card.querySelector('[data-kg]').textContent = kg(valor);
      card.querySelector('[data-cambio]').innerHTML = textoCambio(cambio(dep(), m)) || `de a ${kg(m.paso || 2.5)}`;
      card.classList.remove('pulso'); void card.offsetWidth; card.classList.add('pulso');
      if (prog) { prog.innerHTML = progresoHTML(dep(), ms); Charts.interactivo(prog); }
    };
    const guardar = (id, valor) => { anotar(me.id, id, valor); pintar(id, Math.max(0, Math.round(Number(valor) * 100) / 100)); };
    U.on(main, 'click', '[data-pcat]', (e, b) => { st.cat = b.dataset.pcat; refrescar(); });
    const mover = (id, signo) => {
      const m = DB.get('maquinas', id);
      guardar(id, Math.max(0, (actual(dep(), m) || 0) + signo * (m.paso || 2.5)));
    };
    U.on(main, 'click', '[data-mas]', (e, b) => mover(b.dataset.mas, 1));
    U.on(main, 'click', '[data-menos]', (e, b) => mover(b.dataset.menos, -1));
    U.on(main, 'click', '[data-ver]', (e, b) => detalle(me.id, b.dataset.ver, refrescar));
    // Tocar el número: se vuelve un campo para escribir el peso
    U.on(main, 'click', '[data-escribir]', (e, b) => {
      const id = b.dataset.escribir;
      const m = DB.get('maquinas', id);
      const centro = b.parentNode;
      const previo = actual(dep(), m);
      const inp = document.createElement('input');
      inp.className = 'pesa-input'; inp.inputMode = 'decimal'; inp.enterKeyHint = 'done'; inp.autocomplete = 'off';
      inp.value = previo == null ? '' : String(previo).replace('.', ',');
      inp.setAttribute('aria-label', 'Peso en kg');
      b.replaceWith(inp);
      inp.focus(); inp.select();
      let listo = false;
      const cerrar = (ok) => {
        if (listo) return; listo = true;
        const txt = String(inp.value).trim().replace(/\s*kg$/i, '').replace(',', '.');
        const v = /^\d{1,3}(\.\d{1,2})?$/.test(txt) ? Number(txt) : NaN;
        inp.replaceWith(b);
        if (!ok || txt === '') return;
        if (Number.isNaN(v)) { U.toast('Escribí el peso en kg, por ejemplo 42,5', 'error'); return; }
        if (v !== previo) guardar(id, v);
      };
      inp.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); cerrar(true); } else if (ev.key === 'Escape') cerrar(false); });
      inp.addEventListener('blur', () => cerrar(true));
      void centro;
    });
    if (prog) Charts.interactivo(prog);
  }

  /* ---------- Entrenador ---------- */
  function maquinaModal(m, ok) {
    const nuevo = !m;
    m = m || { categoria: st.catCoach, paso: 2.5 };
    U.modal({
      titulo: nuevo ? 'Nueva máquina' : 'Editar máquina', ancho: 440,
      html: `<form class="col gap">
        <div class="field"><label>Nombre</label><input name="nombre" required maxlength="60" value="${esc(m.nombre || '')}" placeholder="Ej: Prensa, Sentadilla, Remo con barra"></div>
        <div class="field"><label>Categoría</label><select name="categoria">${Object.entries(CATS).map(([k, c]) => `<option value="${k}" ${m.categoria === k ? 'selected' : ''}>${c.nombre}</option>`).join('')}</select></div>
        <div class="row gap"><div class="field grow"><label>Peso inicial (kg)</label><input name="peso" inputmode="decimal" value="${m.peso ?? ''}" placeholder="Ej: 40"></div>
          <div class="field grow"><label>Sube de a (kg)</label><input name="paso" inputmode="decimal" value="${m.paso ?? 2.5}"></div></div>
        <div class="field"><label>Nota <span class="muted">(opcional)</span></label><input name="nota" maxlength="120" value="${esc(m.nota || '')}" placeholder="Ej: 4 series de 8"></div>
        <div class="row gap end">${nuevo ? '' : `<button type="button" class="btn danger" data-borrar>${ICON.trash} Borrar</button><span class="grow"></span>`}<button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary">Guardar</button></div>
      </form>`,
      onMount: (el, close) => {
        const f = $('form', el);
        const n = (v) => (String(v).trim() === '' ? null : Number(String(v).replace(',', '.')));
        f.onsubmit = (e) => {
          e.preventDefault();
          const d = U.formData(f);
          const paso = n(d.paso);
          if (!d.nombre.trim()) return;
          if (paso != null && !(paso > 0)) { U.toast('"Sube de a" tiene que ser mayor que 0', 'error'); return; }
          DB.put('maquinas', { ...m, nombre: d.nombre.trim(), categoria: d.categoria, peso: n(d.peso), paso: paso || 2.5, nota: d.nota.trim(), orden: m.orden ?? maquinas().length + 1 });
          close(); ok();
        };
        const b = $('[data-borrar]', el);
        if (b) b.onclick = async () => {
          if (!(await U.confirmar(`¿Borrar «${m.nombre}»? Los pesos que anotaron quedan guardados en cada ficha, pero la máquina deja de aparecer.`, { ok: 'Borrar', peligro: true }))) return;
          DB.put('maquinas', { ...m, archivada: true }); close(); ok();
        };
      },
    });
  }

  function vistaCoach(main, refrescar) {
    const ms = maquinas(st.catCoach);
    const eqs = Logic.equipos();
    const deps = Logic.deportistasDe(st.eq || undefined).sort((a, b) => a.nombre.localeCompare(b.nombre));
    main.innerHTML = `<div class="page-head"><div><div class="eyebrow">${esc(DB.club.nombre)}</div><h1>Pesas</h1><div class="sub">Las máquinas que cargues acá les aparecen a los deportistas. Ellos solo suman o restan peso.</div></div>
        <button class="btn primary upper" data-nueva>${ICON.plus} Máquina</button></div>
      ${pills(st.catCoach, 'data-ccat')}
      ${ms.length ? `<div class="card flush list mb">${ms.map((m) => `<div class="list-item click" data-editar="${m.id}"><span class="li-ic" style="color:${CATS[m.categoria].color}">${ICON.pesa}</span><div class="grow" style="min-width:0"><b>${esc(m.nombre)}</b><div class="xs muted ellipsis">Peso inicial ${kg(m.peso)} · sube de a ${kg(m.paso || 2.5)}${m.nota ? ' · ' + esc(m.nota) : ''}</div></div><span class="dim">${ICON.edit}</span></div>`).join('')}</div>` : `<div class="empty mb">Todavía no hay máquinas de ${CATS[st.catCoach].nombre.toLowerCase()}. Tocá <b>+ Máquina</b> para agregar la primera.</div>`}
      ${ms.length ? `<div class="row between gap wrap mb-s"><span class="eyebrow">Peso de cada deportista</span><select class="input" data-peq style="width:auto"><option value="">Todo el club</option>${eqs.map((q) => `<option value="${q.id}" ${st.eq === q.id ? 'selected' : ''}>${esc(q.nombre)}</option>`).join('')}</select></div>
        <div class="table-wrap"><table class="t"><thead><tr><th>Deportista</th>${ms.map((m) => `<th class="r">${esc(m.nombre)}</th>`).join('')}</tr></thead><tbody>
        ${deps.map((d) => `<tr><td><a href="#/deportista/${d.id}"><b>${esc(d.nombre)}</b></a></td>${ms.map((m) => { const h = historial(d, m.id); const c = cambio(d, m); return `<td class="r num click" data-celda="${d.id}|${m.id}">${h.length ? kg(actual(d, m)) : '<span class="dim">—</span>'}${c && c.kg ? `<div class="xs ${c.kg > 0 ? 'green' : 'amber'}">${c.kg > 0 ? '+' : ''}${kg(c.kg)}</div>` : ''}</td>`; }).join('')}</tr>`).join('')}
        </tbody></table></div><div class="xs dim mt-s">Tocá un peso para ver cómo fue subiendo. En verde, cuánto subió desde que empezó.</div>` : ''}`;
    U.on(main, 'click', '[data-ccat]', (e, b) => { st.catCoach = b.dataset.ccat; refrescar(); });
    U.on(main, 'click', '[data-nueva]', () => maquinaModal(null, refrescar));
    U.on(main, 'click', '[data-editar]', (e, b) => maquinaModal(DB.get('maquinas', b.dataset.editar), refrescar));
    const sel = $('[data-peq]', main);
    if (sel) sel.onchange = () => { st.eq = sel.value; refrescar(); };
    U.on(main, 'click', '[data-celda]', (e, b) => { const [d, m] = b.dataset.celda.split('|'); detalle(d, m, refrescar); });
  }

  // Resumen para la ficha del deportista (entrenador)
  function fichaHTML(dep) {
    const ms = maquinas().filter((m) => historial(dep, m.id).length);
    if (!ms.length) return '';
    return `<div class="card mt"><div class="card-head"><b>Pesas</b><a href="#/pesas" class="xs cyan">Ver todo ›</a></div>
      <div class="card flush list">${ms.map((m) => `<div class="list-item click" data-pesa-ver="${m.id}"><span class="tag" style="color:${CATS[m.categoria].color};border-color:${CATS[m.categoria].color}">${CATS[m.categoria].corto}</span><span class="grow small">${esc(m.nombre)}</span><b class="mono">${kg(actual(dep, m))}</b>${(() => { const c = cambio(dep, m); return c && c.kg ? `<span class="xs ${c.kg > 0 ? 'green' : 'amber'}">${c.kg > 0 ? '+' : ''}${kg(c.kg)}</span>` : ''; })()}</div>`).join('')}</div></div>`;
  }

  return { CATS, maquinas, actual, historial, cambio, anotar, detalle, vistaDeportista, vistaCoach, fichaHTML, kg };
})();
