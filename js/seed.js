/* ============================================================
   REMO · Datos de ejemplo para el modo demo
   Se generan relativos a la fecha de hoy, así siempre hay
   entrenos de esta semana, resultados pasados y eventos próximos.
   ============================================================ */
const Seed = (() => {
  const VERSION = 4;

  // PRNG determinista para que la demo sea siempre igual
  function rng(seed) {
    let s = seed >>> 0;
    return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  function generar() {
    const R = rng(20261002);
    const rnd = (a, b) => a + R() * (b - a);
    const pick = (arr) => arr[Math.floor(R() * arr.length)];
    const hoy = U.hoy();

    const club = { id: 'club_demo', nombre: 'Club Náutico Demo', codigo: 'DEMO42', gemini_key: '' };

    const equipos = [
      { id: 'eq_s16', nombre: 'Sub-16', color: '#4c8dff', orden: 1 },
      { id: 'eq_s18', nombre: 'Sub-18 masculino', color: '#ff6b5e', orden: 2 },
      { id: 'eq_abs', nombre: 'Absoluto femenino', color: '#5fd37a', orden: 3 },
    ];

    const entrenadores = [
      { id: 'ent_1', nombre: 'Martín Herrera', email: 'martin@club.demo' },
      { id: 'ent_2', nombre: 'Laura Pinto', email: 'laura@club.demo' },
    ];

    const nombres = {
      eq_s16: [['Ana Colomer', 'F'], ['Carla Bueno', 'F'], ['Elena Vidal', 'F'], ['Irene Gómez', 'F'], ['Julia Mena', 'F'], ['Lucía Torres', 'F'], ['Marina Sáez', 'F'], ['Nuria Prat', 'F'], ['Sara Ruano', 'F']],
      eq_s18: [['Bruno Acosta', 'M'], ['Diego Ferrer', 'M'], ['Martín Ríos', 'M'], ['Nicolás Paz', 'M'], ['Tomás Lagos', 'M'], ['Joaquín Vera', 'M'], ['Facundo Sosa', 'M'], ['Lautaro Gil', 'M']],
      eq_abs: [['Valentina Ruiz', 'F'], ['Camila Duarte', 'F'], ['Sofía Medina', 'F'], ['Paula Ibáñez', 'F'], ['Agustina Roldán', 'F'], ['Florencia Castro', 'F']],
    };
    const baseParcial = { eq_s16: [116, 126], eq_s18: [101, 110], eq_abs: [108, 115] };
    const deportistas = [];
    const base = {};
    Object.entries(nombres).forEach(([eq, lista]) => {
      lista.forEach(([nombre, sexo], i) => {
        const id = `dep_${eq.slice(3)}_${i + 1}`;
        const edad = eq === 'eq_s16' ? 15 : eq === 'eq_s18' ? 17 : 22 + (i % 6);
        deportistas.push({
          id, nombre, equipoId: eq, sexo,
          nacimiento: `${new Date().getFullYear() - edad}-0${1 + (i % 9)}-1${i % 9}`,
          peso: Math.round(sexo === 'F' ? rnd(54, 70) : rnd(66, 84)),
          altura: Math.round(sexo === 'F' ? rnd(160, 180) : rnd(172, 192)),
          alta: U.addDias(hoy, -400 + i * 7),
        });
        base[id] = rnd(...baseParcial[eq]);
      });
    });

    const A5 = ['m', 't', '/500', 'spm', 'ppm'];
    const plantillas = [
      { id: 'pl_8x500', nombre: '8 × 500 m r 2\'', tipo: 'ergo', bloques: [{ reps: 8, tipo: 'dist', valor: 500, descanso: 120 }], notas: 'Ritmo de regata. Anotá cada serie.', anota: A5, esTest: false, conComentario: false, int: -7, spm: 31 },
      { id: 'pl_6x6', nombre: '6 × 6\' r 2\'', tipo: 'ergo', bloques: [{ reps: 6, tipo: 'tiempo', valor: 360, descanso: 120 }], notas: '', anota: A5, esTest: false, conComentario: true, int: 0, spm: 26 },
      { id: 'pl_4x10', nombre: '4 × 10\' r 3\'', tipo: 'ergo', bloques: [{ reps: 4, tipo: 'tiempo', valor: 600, descanso: 180 }], notas: 'Cal. 10\' + 4 × 10\' + Enf. 8\'', anota: A5, esTest: false, conComentario: true, int: 4, spm: 22 },
      { id: 'pl_60', nombre: '60\' continuo', tipo: 'ergo', bloques: [{ reps: 1, tipo: 'tiempo', valor: 3600, descanso: 0 }], notas: 'UT2, pulso por debajo de 150.', anota: A5, esTest: false, conComentario: false, int: 11, spm: 20 },
      { id: 'pl_3x2000', nombre: '3 × 2000 m r 5\'', tipo: 'ergo', bloques: [{ reps: 3, tipo: 'dist', valor: 2000, descanso: 300 }], notas: '', anota: A5, esTest: false, conComentario: false, int: 2, spm: 25 },
      { id: 'pl_t2000', nombre: 'Test 2000 m', tipo: 'ergo', bloques: [{ reps: 1, tipo: 'dist', valor: 2000, descanso: 0 }], notas: 'Calentamiento 15\'. Anotá los parciales cada 500 m.', anota: A5, esTest: true, conComentario: true, int: -3, spm: 31 },
      { id: 'pl_t6000', nombre: 'Test 6000 m', tipo: 'ergo', bloques: [{ reps: 1, tipo: 'dist', valor: 6000, descanso: 0 }], notas: '', anota: A5, esTest: true, conComentario: true, int: 3, spm: 26 },
      { id: 'pl_agua14', nombre: 'Agua · técnica 14 km', tipo: 'agua', bloques: [{ reps: 1, tipo: 'dist', valor: 14000, descanso: 0 }], notas: 'Trabajo técnico por tripulaciones.', anota: ['m', 't', 'spm'], esTest: false, conComentario: false },
      { id: 'pl_agua3x1500', nombre: 'Agua · 3 × 1500 m r 4\'', tipo: 'agua', bloques: [{ reps: 3, tipo: 'dist', valor: 1500, descanso: 240 }], notas: '', anota: ['m', 't', 'spm'], esTest: false, conComentario: false },
      { id: 'pl_gym', nombre: 'Gimnasio · fuerza', tipo: 'gimnasio', bloques: [], notas: 'Sentadilla, peso muerto, remo con barra, core.', anota: [], esTest: false, conComentario: true },
      { id: 'pl_carrera', nombre: 'Carrera 40\'', tipo: 'carrera', bloques: [{ reps: 1, tipo: 'tiempo', valor: 2400, descanso: 0 }], notas: 'Rodaje suave.', anota: ['m', 't'], esTest: false, conComentario: false },
    ];
    const plMap = Object.fromEntries(plantillas.map((p) => [p.id, p]));

    const horario = {
      eq_s16: { dias: [1, 2, 3, 4, 5], hora: '16:00', fin: '18:00', sab: '09:30' },
      eq_s18: { dias: [1, 2, 3, 4, 5], hora: '17:30', fin: '19:30', sab: '09:00' },
      eq_abs: { dias: [1, 2, 3, 4, 5], hora: '07:30', fin: '09:00', sab: '08:00' },
    };
    const rotLunes = ['pl_8x500', 'pl_6x6', 'pl_4x10'];
    const rotMierc = ['pl_60', 'pl_3x2000'];

    const entrenos = [];
    const asistencia = [];
    const resultados = [];
    const inicio = U.addDias(U.lunes(hoy), -49);
    const fin = U.addDias(U.lunes(hoy), 27);
    let semIdx = 0;

    for (let f = inicio; f <= fin; f = U.addDias(f, 1)) {
      const wd = U.diaSemana(f);
      if (wd === 1) semIdx++;
      if (wd === 0) continue;
      equipos.forEach((eq) => {
        const h = horario[eq.id];
        let plId;
        if (wd === 1) plId = rotLunes[semIdx % 3];
        else if (wd === 2) plId = semIdx % 2 ? 'pl_agua14' : 'pl_agua3x1500';
        else if (wd === 3) plId = rotMierc[semIdx % 2];
        else if (wd === 4) plId = semIdx % 2 ? 'pl_gym' : 'pl_carrera';
        else if (wd === 5) plId = semIdx % 3 === 0 ? (semIdx % 6 === 0 ? 'pl_t6000' : 'pl_t2000') : 'pl_8x500';
        else plId = 'pl_agua14';
        // Hoy el Sub-16 siempre tiene un 8×500 en el ergo, para que la demo tenga algo que anotar
        if (f === hoy && eq.id === 'eq_s16' && plMap[plId].tipo !== 'ergo') plId = 'pl_8x500';
        const pl = plMap[plId];
        const e = {
          id: `ent_${eq.id.slice(3)}_${f}`, equipoId: eq.id, fecha: f,
          hora: wd === 6 ? h.sab : h.hora, horaFin: wd === 6 ? U.pad(Number(h.sab.slice(0, 2)) + 2) + h.sab.slice(2) : h.fin,
          plantillaId: pl.id, titulo: pl.nombre, tipo: pl.tipo, bloques: pl.bloques, notas: pl.notas,
          anota: pl.anota, esTest: pl.esTest, conComentario: pl.conComentario,
        };
        entrenos.push(e);

        const deps = deportistas.filter((d) => d.equipoId === eq.id);
        const esPasado = f < hoy;
        const esHoy = f === hoy;
        if (!esPasado && !esHoy) return;
        const semanasAtras = U.difDias(f, hoy) / 7;
        deps.forEach((d) => {
          const r = R();
          if (esHoy) {
            // hoy: algunos contestaron, nadie pasó lista todavía
            const resp = r < 0.55 ? 'voy' : r < 0.65 ? 'no' : null;
            if (resp) asistencia.push({ id: `${e.id}__${d.id}`, entrenoId: e.id, deportistaId: d.id, respuesta: resp, presente: null, porEntrenador: false });
            return;
          }
          const vino = r < 0.86;
          asistencia.push({ id: `${e.id}__${d.id}`, entrenoId: e.id, deportistaId: d.id, respuesta: vino ? 'voy' : (R() < 0.5 ? 'no' : null), presente: vino, porEntrenador: R() < 0.3 });
          if (!vino) return;
          if (pl.tipo === 'gimnasio') return;
          if (R() < 0.12) return; // alguno no anota
          const progreso = semanasAtras * 0.45; // mejora ~0,45 s por semana
          const series = [];
          if (pl.tipo === 'ergo') {
            U.seriesPlanas(pl.bloques).forEach((s, si) => {
              const parcial = base[d.id] + pl.int + progreso + rnd(-1.6, 1.6) + (si > 3 ? 0.4 : 0);
              const spm = Math.round(pl.spm + rnd(-1.5, 1.5));
              const ppm = Math.round(150 + (8 - pl.int) * 2.2 + rnd(-6, 8) + si);
              if (s.tipo === 'dist') series.push({ metros: s.valor, tiempo: +(parcial * s.valor / 500).toFixed(1), spm, ppm });
              else series.push({ metros: Math.round((s.valor / parcial) * 500), tiempo: s.valor, spm, ppm });
            });
          } else if (pl.tipo === 'agua') {
            U.seriesPlanas(pl.bloques).forEach((s) => {
              const parcial = base[d.id] + 14 + progreso + rnd(-3, 3);
              series.push({ metros: s.valor, tiempo: +(parcial * s.valor / 500).toFixed(1), spm: Math.round(rnd(19, 26)), ppm: null });
            });
          } else if (pl.tipo === 'carrera') {
            series.push({ metros: Math.round(rnd(6500, 8800)), tiempo: 2400, spm: null, ppm: Math.round(rnd(140, 160)) });
          }
          resultados.push(Logic.armarResultado({
            id: `res_${e.id}_${d.id}`, deportistaId: d.id, entrenoId: e.id, fecha: f, tipo: pl.tipo, titulo: pl.nombre,
            series, energia: Math.round(rnd(2, 5)), coste: Math.min(10, Math.max(3, Math.round(rnd(4, 9) + (pl.esTest ? 1 : 0)))),
            comentario: pl.conComentario && R() < 0.3 ? pick(['Buenas sensaciones.', 'Me costó la segunda mitad.', 'Molestia leve en la espalda.', 'Muy bien de técnica.']) : '',
            fuente: R() < 0.4 ? 'foto' : 'manual',
          }));
        });
      });
    }
    // Hoy: algunas Sub-16 ya anotaron el 8×500
    const entHoyS16 = entrenos.find((e) => e.equipoId === 'eq_s16' && e.fecha === hoy);
    if (entHoyS16 && entHoyS16.tipo === 'ergo') {
      deportistas.filter((d) => d.equipoId === 'eq_s16').slice(0, 4).forEach((d) => {
        const a = asistencia.find((x) => x.id === `${entHoyS16.id}__${d.id}`);
        if (a) a.respuesta = 'voy'; else asistencia.push({ id: `${entHoyS16.id}__${d.id}`, entrenoId: entHoyS16.id, deportistaId: d.id, respuesta: 'voy', presente: null, porEntrenador: false });
        const series = U.seriesPlanas(entHoyS16.bloques).map((s) => {
          const parcial = base[d.id] + (plMap[entHoyS16.plantillaId]?.int || 0) + rnd(-1.5, 1.5);
          const spm = Math.round((plMap[entHoyS16.plantillaId]?.spm || 28) + rnd(-1, 1)), ppm = Math.round(rnd(160, 182));
          if (s.tipo === 'dist') return { metros: s.valor, tiempo: +(parcial * s.valor / 500).toFixed(1), spm, ppm };
          return { metros: Math.round((s.valor / parcial) * 500), tiempo: s.valor, spm, ppm };
        });
        resultados.push(Logic.armarResultado({ id: `res_${entHoyS16.id}_${d.id}`, deportistaId: d.id, entrenoId: entHoyS16.id, fecha: hoy, tipo: 'ergo', titulo: entHoyS16.titulo, series, energia: 4, coste: 8, comentario: '', fuente: 'manual' }));
      });
    }

    const eventos = [
      { id: 'ev_1', tipo: 'competicion', nombre: 'Campeonato Nacional Sub-16', fecha: U.addDias(hoy, 1), fechaFin: U.addDias(hoy, 2), hora: '09:00', lugar: 'Pista de remo de Tigre', equipos: [], notas: 'Viaje el día anterior por la tarde. Llevar documento y ropa del club.', convocados: deportistas.filter((d) => d.equipoId === 'eq_s16').map((d) => d.id) },
      { id: 'ev_2', tipo: 'competicion', nombre: 'Regata de Otoño', fecha: U.addDias(hoy, 19), fechaFin: '', hora: '10:00', lugar: 'Rosario', equipos: ['eq_s18', 'eq_abs'], notas: '', convocados: [] },
      { id: 'ev_3', tipo: 'club', nombre: 'Charla técnica y reunión de familias', fecha: U.addDias(hoy, 9), fechaFin: '', hora: '19:00', lugar: 'Sala del club', equipos: [], notas: '', convocados: [] },
      { id: 'ev_4', tipo: 'competicion', nombre: 'Regata del Delta', fecha: U.addDias(hoy, -6), fechaFin: '', hora: '09:00', lugar: 'San Fernando', equipos: [], notas: '', convocados: [] },
      { id: 'ev_5', tipo: 'club', nombre: 'Jornada de puertas abiertas', fecha: U.addDias(hoy, -13), fechaFin: '', hora: '11:00', lugar: 'Hangar', equipos: [], notas: '', convocados: [] },
      { id: 'ev_6', tipo: 'competicion', nombre: 'Campeonato Regional de Banco Fijo', fecha: U.addDias(hoy, -34), fechaFin: '', hora: '09:00', lugar: 'Puerto', equipos: ['eq_abs'], notas: '', convocados: [] },
    ];

    const barcos = [
      { id: 'b_1', nombre: 'Albatros', clase: '4x', modalidad: 'movil', estado: 'ok', notas: '' },
      { id: 'b_2', nombre: 'La Marinera', clase: '4x', modalidad: 'movil', estado: 'ok', notas: '' },
      { id: 'b_3', nombre: 'Garbí', clase: '1x', modalidad: 'movil', estado: 'fuera', notas: 'Fisura en la proa' },
      { id: 'b_4', nombre: 'Tramuntana', clase: '2x', modalidad: 'movil', estado: 'ok', notas: '' },
      { id: 'b_5', nombre: 'Pampero', clase: '8+', modalidad: 'movil', estado: 'ok', notas: '' },
      { id: 'b_6', nombre: 'Costa Brava', clase: 'Llaüt', modalidad: 'fijo', estado: 'ok', notas: '' },
      { id: 'b_7', nombre: 'Sant Jordi', clase: 'Llaüt', modalidad: 'fijo', estado: 'ok', notas: '' },
      { id: 'b_8', nombre: 'Llevant', clase: '4x', modalidad: 'mar', estado: 'ok', notas: 'Remo de mar' },
      { id: 'b_9', nombre: 'Mestral', clase: 'Yola', modalidad: 'mar', estado: 'ok', notas: '' },
    ];
    const remos = [
      { id: 'r_1', nombre: 'Juego scull azul', tipo: 'scull', cantidad: 8, estado: 'ok' },
      { id: 'r_2', nombre: 'Juego scull blanco', tipo: 'scull', cantidad: 4, estado: 'ok' },
      { id: 'r_3', nombre: 'Juego punta Concept', tipo: 'punta', cantidad: 8, estado: 'ok' },
      { id: 'r_4', nombre: 'Par scull junior', tipo: 'scull', cantidad: 2, estado: 'fuera' },
    ];
    const incidencias = [
      { id: 'inc_1', barcoId: 'b_3', remoId: null, texto: 'Fisura en la proa después del golpe contra el muelle.', fecha: U.addDias(hoy, -3), autorId: 'dep_s16_3', autorNombre: 'Elena Vidal', resuelta: false },
      { id: 'inc_2', barcoId: 'b_1', remoId: null, texto: 'Carro del asiento 3 hace ruido.', fecha: U.addDias(hoy, -15), autorId: 'ent_1', autorNombre: 'Martín Herrera', resuelta: true },
      { id: 'inc_3', barcoId: null, remoId: 'r_4', texto: 'Pala rajada.', fecha: U.addDias(hoy, -8), autorId: 'dep_s16_7', autorNombre: 'Marina Sáez', resuelta: false },
    ];

    const tiempos = (base0, n) => Array.from({ length: n }, (_, i) => ({ fecha: U.addDias(hoy, -6 - (n - i) * 3), distancia: 500, tiempo: +(base0 + (n - i) * 0.35 + rnd(-0.8, 0.8)).toFixed(1) }));
    const tripulaciones = [
      { id: 'tr_1', equipoId: 'eq_s16', nombre: 'Colomer', clase: '1x', barcoId: 'b_3', asientos: ['dep_s16_1'], titular: true, archivada: false, tiempos: tiempos(146, 12) },
      { id: 'tr_2', equipoId: 'eq_s16', nombre: 'B', clase: '2x', barcoId: 'b_4', asientos: ['dep_s16_5', 'dep_s16_4'], titular: true, archivada: false, tiempos: tiempos(135, 12) },
      { id: 'tr_3', equipoId: 'eq_s16', nombre: 'B', clase: '4x', barcoId: 'b_1', asientos: ['dep_s16_2', 'dep_s16_3', 'dep_s16_7', 'dep_s16_9'], titular: true, archivada: false, tiempos: tiempos(124, 8) },
      { id: 'tr_4', equipoId: 'eq_s16', nombre: 'C', clase: '4x', barcoId: 'b_2', asientos: ['dep_s16_6', 'dep_s16_8', null, null], titular: false, archivada: false, tiempos: [] },
      { id: 'tr_5', equipoId: 'eq_s18', nombre: 'Ocho', clase: '8+', barcoId: 'b_5', asientos: ['dep_s18_1', 'dep_s18_2', 'dep_s18_3', 'dep_s18_4', 'dep_s18_5', 'dep_s18_6', 'dep_s18_7', 'dep_s18_8', null], titular: true, archivada: false, tiempos: tiempos(92, 6) },
    ];

    const solicitudes = [
      { id: 'sol_1', nombre: 'Pedro Alcaraz', email: 'pedro@correo.demo', rolPedido: 'deportista', fecha: U.addDias(hoy, -1) },
    ];

    return {
      version: VERSION,
      club,
      cols: { equipos, deportistas, entrenadores, plantillas: plantillas.map(({ int, spm, ...p }) => p), entrenos, asistencia, resultados, eventos, barcos, remos, incidencias, tripulaciones, solicitudes },
    };
  }

  return { VERSION, generar };
})();
