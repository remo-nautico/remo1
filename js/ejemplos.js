/* ============================================================
   REMO · Fotos + resultados para entrenar una IA propia
   ------------------------------------------------------------
   Cuando un trabajo con foto se anota, la foto sale de "Fotos para
   revisar", pero antes se guarda acá junto con el resultado que
   confirmó la persona. Va a un depósito privado de Supabase Storage
   ("entrenamiento-ia"), aparte de los datos del club: así
   no se baja a los celulares ni ocupa lugar en la base.
   Sin señal (o si el depósito todavía no existe) espera en el celular
   y se sube después. El nombre del deportista no se guarda.
   ============================================================ */
const Ejemplos = (() => {
  const DEPOSITO = 'entrenamiento-ia';
  const MAX_ESPERA = 200; // ejemplos que como mucho esperan en un celular
  const claveCola = (uid) => 'ejemplos:' + uid;
  // Los cambios de la cola van de a uno, para que dos guardados seguidos no se pisen
  let turno = Promise.resolve();
  const enTurno = (fn) => (turno = turno.then(fn).catch((e) => console.warn('Ejemplos', e)));
  const cambiarCola = (uid, fn) => enTurno(async () => IDB.set(claveCola(uid), fn((await IDB.get(claveCola(uid))) || [])));

  const sesion = (o) => ({
    medio: o.tipo || o.medio || null, fecha: o.fecha || null, titulo: o.titulo || o.descripcion || '',
    metros: o.metros ?? null, tiempo: o.tiempo ?? null, parcial: o.parcial ?? null, spm: o.spm ?? null, ppm: o.ppm ?? null, vatios: o.vatios ?? null,
    series: (o.series || []).map((s) => ({ metros: s.metros ?? null, tiempo: s.tiempo ?? null, parcial: s.parcial ?? null, spm: s.spm ?? null, ppm: s.ppm ?? null, vatios: s.vatios ?? null })),
  });

  // f: la foto pendiente · res: el resultado que se guardó
  function guardar(f, res) {
    const s = DB.session;
    if (!s || !s.clubId || !f.fotos || !f.fotos.length || !res || !(res.series || []).length) return;
    const ej = {
      id: f.id, club: s.clubId, creado: new Date().toISOString(), resultadoId: res.id, fuente: res.fuente || null,
      resultado: sesion(res), lecturaIA: f.lectura ? sesion(f.lectura) : null, fotos: f.fotos,
    };
    cambiarCola(s.userId, (l) => [...l.filter((x) => x.id !== ej.id), ej].slice(-MAX_ESPERA));
    subir();
  }

  let subiendo = false;
  async function subir() {
    const s = DB.session;
    if (subiendo || !s || !navigator.onLine) return;
    subiendo = true;
    const uid = s.userId;
    try {
      await turno;
      for (const ej of (await IDB.get(claveCola(uid))) || []) {
        if (!DB.session || DB.session.userId !== uid) break;
        const { error } = await DB.deposito(DEPOSITO).upload(`${ej.club}/${ej.id}.json`, new Blob([JSON.stringify(ej)], { type: 'application/json' }), { contentType: 'application/json' });
        const yaEstaba = error && (String(error.statusCode) === '409' || /already exists|duplicate/i.test(error.message));
        const muyGrande = error && (String(error.statusCode) === '413' || /exceeded the maximum/i.test(error.message)); // nunca va a entrar: no frena a las demás
        if (error && !yaEstaba && !muyGrande) { console.warn('Ejemplos: queda para después', error.message); break; }
        await cambiarCola(uid, (l) => l.filter((x) => x.id !== ej.id));
      }
    } catch (e) { console.warn('Ejemplos', e); } finally { subiendo = false; }
  }
  DB.onSync(() => { subir(); });
  window.addEventListener('online', () => subir());

  /* ---------------- Entrenador: ver cuántos hay y bajarlos ---------------- */
  async function listar() {
    const out = [];
    for (;;) {
      const { data, error } = await DB.deposito(DEPOSITO).list(DB.session.clubId, { limit: 1000, offset: out.length, sortBy: { column: 'name', order: 'asc' } });
      if (error) throw error;
      out.push(...data);
      if (data.length < 1000) return out;
    }
  }
  async function estado() {
    const espera = ((await IDB.get(claveCola(DB.session.userId))) || []).length;
    if (!navigator.onLine) return { sinRed: true, espera };
    const { error } = await DB.depositoInfo(DEPOSITO);
    if (error) return /not found/i.test(error.message) || ['404', '400'].includes(String(error.statusCode || error.status)) ? { falta: true, espera } : { sinRed: true, espera };
    const l = await listar();
    return { n: l.length, bytes: l.reduce((a, x) => a + ((x.metadata && x.metadata.size) || 0), 0), espera };
  }

  // ZIP sin comprimir (las fotos ya vienen comprimidas)
  const TABLA = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = TABLA[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  function zip(archivos) {
    const partes = [], indice = [], enc = new TextEncoder();
    let pos = 0;
    const cab = (firma, campos) => {
      const v = new DataView(new ArrayBuffer(4 + campos.reduce((a, [t]) => a + t, 0)));
      v.setUint32(0, firma, true); let o = 4;
      campos.forEach(([t, x]) => { if (t === 2) v.setUint16(o, x, true); else v.setUint32(o, x, true); o += t; });
      return new Uint8Array(v.buffer);
    };
    archivos.forEach(({ nombre, bytes }) => {
      const nom = enc.encode(nombre);
      // versión, UTF-8, sin comprimir, hora, fecha (1/1/2020), crc, tamaños, largo del nombre, extra
      const comun = [[2, 20], [2, 0x800], [2, 0], [2, 0], [2, 0x5021], [4, crc32(bytes)], [4, bytes.length], [4, bytes.length], [2, nom.length], [2, 0]];
      const local = cab(0x04034b50, comun);
      indice.push(cab(0x02014b50, [[2, 20], ...comun, [2, 0], [2, 0], [2, 0], [4, 0], [4, pos]]), nom);
      partes.push(local, nom, bytes);
      pos += local.length + nom.length + bytes.length;
    });
    const largo = indice.reduce((a, b) => a + b.length, 0);
    return new Blob([...partes, ...indice, cab(0x06054b50, [[2, 0], [2, 0], [2, archivos.length], [2, archivos.length], [4, largo], [4, pos], [2, 0]])], { type: 'application/zip' });
  }

  const LEEME = `Fotos de pantallas de remo con sus resultados, para entrenar una IA.

fotos/        las imágenes
datos.jsonl   un ejemplo por línea:
  id          código del ejemplo
  fotos       imágenes del trabajo (puede tener más de una)
  resultado   los datos correctos: los que confirmó o corrigió una persona
  lectura_ia  lo que había leído la IA (null si no la leyó)
  corregido   true si las series confirmadas son distintas de las que leyó la IA
  fuente      cómo se anotó ("foto", "manual", "ergo"…)

Tiempos y parciales en segundos. "parcial" es el promedio cada 500 m, "spm" las paladas por minuto y "ppm" el pulso.
`;
  const clave = (s) => JSON.stringify((s.series || []).map((x) => [x.metros, x.tiempo, x.spm, x.ppm]));
  // Junta todo en un ZIP. Si el resultado se corrigió después en la app, va el corregido.
  async function descargar(onEstado = () => {}) {
    const lista = await listar();
    const archivos = [], lineas = [];
    let hechos = 0, fallas = 0;
    const cola = [...lista];
    const bajar = async () => {
      for (let x = cola.shift(); x; x = cola.shift()) {
        try {
          const { data, error } = await DB.deposito(DEPOSITO).download(`${DB.session.clubId}/${x.name}`);
          if (error) throw error;
          const ej = JSON.parse(await data.text());
          const act = DB.get('resultados', ej.resultadoId);
          const resultado = act && (act.series || []).length ? sesion(act) : ej.resultado;
          const nombre = String(ej.id).replace(/[^\w-]/g, '');
          const fotos = await Promise.all(Fotos.aFiles(ej).map(async (file, i) => {
            const n = `fotos/${nombre}_${i + 1}.${file.type === 'image/png' ? 'png' : 'jpg'}`;
            archivos.push({ nombre: n, bytes: new Uint8Array(await file.arrayBuffer()) });
            return n;
          }));
          lineas.push(JSON.stringify({ id: ej.id, fotos, resultado, lectura_ia: ej.lecturaIA, corregido: ej.lecturaIA ? clave(ej.lecturaIA) !== clave(resultado) : null, fuente: ej.fuente }));
        } catch (e) { console.warn('Ejemplo', x.name, e); fallas++; }
        onEstado(`Bajando ${++hechos} de ${lista.length}…`);
      }
    };
    await Promise.all(Array.from({ length: 6 }, bajar));
    if (!lineas.length) throw new Error('no se pudo bajar ninguna foto.');
    const enc = new TextEncoder();
    const blob = zip([{ nombre: 'LEEME.txt', bytes: enc.encode(LEEME) }, { nombre: 'datos.jsonl', bytes: enc.encode(lineas.sort().join('\n') + '\n') }, ...archivos]);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `remo-entrenamiento-ia-${U.hoy()}.zip`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    return { n: lineas.length, fallas };
  }

  /* ---------------- Tarjeta en Ajustes del club ---------------- */
  const html = () => `<div class="card mt" data-ejemplos><div class="eyebrow mb">Fotos para entrenar tu propia IA</div>
    <p class="small muted" style="margin-top:0">Cada foto que se anota queda guardada con su resultado ya revisado, sin el nombre del deportista. Solo los entrenadores las pueden bajar.</p>
    <div class="row gap wrap"><button type="button" class="btn" data-ej-bajar disabled>${ICON.download || ''} Descargar fotos y resultados</button><span class="small muted" data-ej-estado>Comprobando…</span></div></div>`;
  async function montar(main) {
    const caja = U.$('[data-ejemplos]', main), out = U.$('[data-ej-estado]', caja), b = U.$('[data-ej-bajar]', caja);
    const pintar = async () => {
      let r;
      try { r = await estado(); } catch (e) { r = { sinRed: true, espera: 0 }; }
      const esp = r.espera ? ` · ${r.espera} por subir desde este dispositivo` : '';
      b.disabled = !r.n;
      if (r.falta) out.innerHTML = `<span class="tag amber">Falta activarlo</span> Hay que crear una vez el depósito <span class="mono">entrenamiento-ia</span> en Supabase, desde el SQL Editor. Mientras tanto las fotos esperan en cada celular${esp}.`;
      else if (r.sinRed) out.textContent = `No se pudo comprobar: probá cuando tengas conexión${esp}.`;
      else out.textContent = `${r.n} ${r.n === 1 ? 'ejemplo guardado' : 'ejemplos guardados'} · ${(r.bytes / 1048576).toFixed(1)} MB${esp}`;
    };
    b.onclick = async () => {
      b.disabled = true;
      try {
        const r = await descargar((t) => { out.textContent = t; });
        U.toast(`${r.n} ejemplos descargados${r.fallas ? ` · ${r.fallas} no se pudieron bajar` : ''}`, r.fallas ? 'error' : 'ok');
      } catch (e) { U.toast('No se pudo descargar: ' + e.message, 'error'); }
      pintar();
    };
    subir().finally(pintar);
  }

  return { guardar, subir, estado, descargar, html, montar };
})();
