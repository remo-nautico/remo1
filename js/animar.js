/* Animar: transiciones entre pantallas, pasos, pestañas, ventanas y listas.
   Es solo adorno: nunca frena un toque ni cambia datos, y si el celular pide
   "reducir movimiento" no se mueve nada. Las pantallas se vuelven a dibujar enteras
   en cada cambio, por eso se anima lo nuevo y no se usan transiciones de CSS. */
window.Animar = (() => {
  const CURVA = 'cubic-bezier(.22,.8,.3,1)';
  const quieto = matchMedia('(prefers-reduced-motion: reduce)');
  const puede = () => !quieto.matches && !document.hidden && !!Element.prototype.animate;
  const mover = (el, cuadros, op) => { if (el && puede()) return el.animate(cuadros, { easing: CURVA, duration: 240, ...op }); };

  // Lo que se ve al entrar aparece de a uno. Lo que contiene un pie fijo no se mueve (se despegaría)
  function entrar(caja, { x = 0, y = 10, dur = 260 } = {}) {
    if (!caja || !puede()) return;
    let l = [...caja.children];
    while (l.length === 1 && l[0].children.length > 1 && !l[0].matches('.card, form')) l = [...l[0].children];
    l.filter((e) => !e.matches('.sticky-foot, script, style') && !e.querySelector('.sticky-foot') && e.getBoundingClientRect().top < innerHeight).slice(0, 8)
      .forEach((e, i) => mover(e, [{ opacity: 0, transform: `translate(${x}px, ${y}px)` }, { opacity: 1, transform: 'none' }], { duration: dur, delay: i * 28, fill: 'backwards' }));
  }

  /* ---- Pantallas: solo al cambiar de dirección, no cuando se refrescan los datos ---- */
  let ultima = null;
  function pantalla(clave, caja) {
    if (clave === ultima) return;
    ultima = clave;
    entrar(caja);
    if (!caja || !puede()) return;
    caja.classList.add('entra'); // las barras crecen solo al entrar
    setTimeout(() => caja.classList.remove('entra'), 700);
  }

  // Pasos de "Anotar": para adelante entra desde la derecha, para atrás desde la izquierda
  const paso = (caja, dir) => entrar(caja, { x: dir * 26, y: 0, dur: 240 });

  /* ---- Pestañas: la marca se desliza de la vieja a la nueva ---- */
  const GRUPOS = '.seg, .pills:not(.sueltas), .tabbar, .side';
  const items = (g) => [...g.querySelectorAll('a, button')];
  const firma = (g) => g.className + '|' + items(g).length;
  const marcado = (g) => items(g).find((b) => b.classList.contains('on') && !b.classList.contains('center'));
  function deslizar(g, de, a) {
    const c = g.getBoundingClientRect(), r = a.getBoundingClientRect();
    if (!r.width || !de.width) return;
    a.style.transition = 'none'; // si no, se copia el color a medio cambiar
    const { background, borderRadius } = getComputedStyle(a);
    const m = document.createElement('i');
    m.className = 'marca'; m.setAttribute('aria-hidden', 'true');
    Object.assign(m.style, { left: r.left - c.left - g.clientLeft + g.scrollLeft + 'px', top: r.top - c.top - g.clientTop + g.scrollTop + 'px', width: r.width + 'px', height: r.height + 'px', background, borderRadius });
    g.append(m); g.classList.add('desliza');
    const fin = () => { m.remove(); if (!g.querySelector('.marca')) g.classList.remove('desliza'); requestAnimationFrame(() => { a.style.transition = ''; }); };
    const an = mover(m, [{ transform: `translate(${de.left - r.left}px, ${de.top - r.top}px) scale(${de.width / r.width}, ${de.height / r.height})` }, { transform: 'none' }], { duration: 260 });
    if (!an) return fin();
    an.onfinish = an.oncancel = fin;
  }
  function alTocarGrupo(ev) {
    const b = ev.target.closest && ev.target.closest('a, button');
    const g = b && b.closest(GRUPOS);
    if (!g || !puede() || ev.button > 0) return;
    const viejo = marcado(g);
    if (!viejo || viejo === b) return;
    const de = viejo.getBoundingClientRect(), f = firma(g), n = [...document.querySelectorAll(GRUPOS)].filter((x) => firma(x) === f).indexOf(g), i = items(g).indexOf(viejo);
    // Se espera a que la app dibuje el cambio
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const g2 = g.isConnected ? g : [...document.querySelectorAll(GRUPOS)].filter((x) => firma(x) === f)[n];
      const nuevo = g2 && marcado(g2);
      if (!nuevo || items(g2).indexOf(nuevo) === i || g2.querySelector('.marca')) return;
      deslizar(g2, de, nuevo);
      if (g2.matches('.seg, .pills')) { let s = g2.nextElementSibling; for (let k = 0; s && k < 5; k++, s = s.nextElementSibling) if (!s.matches('.sticky-foot')) mover(s, [{ opacity: .35 }, { opacity: 1 }], { duration: 200 }); }
    }));
  }
  document.addEventListener('pointerdown', alTocarGrupo, true);
  document.addEventListener('click', alTocarGrupo, true);

  // Lo plegable baja al abrirse
  document.addEventListener('click', (ev) => {
    const s = ev.target.closest && ev.target.closest('summary');
    if (s) requestAnimationFrame(() => { const d = s.parentElement; if (d && d.open) [...d.children].forEach((e) => e !== s && mover(e, [{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], { duration: 200 })); });
  });

  /* ---- Ventanas: se cierran en el acto; lo que se va es una copia sin botones ---- */
  function salida(wrap) {
    if (!puede() || !wrap.isConnected) return;
    const caja = wrap.querySelector('.modal');
    if (!caja || wrap.querySelectorAll('*').length > 1500) return;
    const c = wrap.cloneNode(true);
    const de = [...wrap.querySelectorAll('canvas')], sube = [...wrap.querySelectorAll('input, select, textarea')];
    c.querySelectorAll('canvas').forEach((x, i) => { try { if (de[i].width) x.getContext('2d').drawImage(de[i], 0, 0); } catch { /* sin dibujo */ } });
    c.querySelectorAll('input, select, textarea').forEach((x, i) => { if (x.type !== 'file') x.value = sube[i].value; });
    [c, ...c.querySelectorAll('*')].forEach((e) => [...e.attributes].forEach((a) => { if (/^(data-|id$|name$|autofocus$)/.test(a.name)) e.removeAttribute(a.name); }));
    c.className = 'modal-sale'; c.inert = true; c.setAttribute('aria-hidden', 'true');
    document.body.append(c);
    const m = c.querySelector('.modal'); m.removeAttribute('role'); m.scrollTop = caja.scrollTop; c.scrollTop = wrap.scrollTop;
    const abajo = innerWidth <= 860;
    mover(m, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: abajo ? 'translateY(40px)' : 'translateY(8px) scale(.98)' }], { duration: 160, easing: 'ease-in', fill: 'forwards' });
    mover(c, [{ opacity: 1 }, { opacity: 0 }], { duration: 180, easing: 'ease-in', fill: 'forwards' });
    setTimeout(() => c.remove(), 180);
  }

  return { pantalla, paso, salida };
})();
