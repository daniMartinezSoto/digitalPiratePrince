import { Dados } from '../dados/dados';
import { ponerTrampaOculta } from '../dados/trampa-oculta';
import type { Estado } from '../estado/estado';
import { guardarPartida } from '../guardado/guardar-partida';
import { leerPartida } from '../guardado/leer-partida';
import { mapaDeLaPartida, vasABordo } from '../mapa/donde-estas';
import { distancia, sonVecinas } from '../mapa/hexagonos';
import { casillaEn } from '../mapa/mapa';
import { crearPartida } from '../partida/crear-partida';
import { aplicarPrision } from '../prision/prision';
import { crearSeguidor } from '../seguidores/crear-seguidor';
import { esAgua } from '../turno/lugar';
import { cerrarCombateDelEvento, continuarEvento, elegirOpcion, empezarCombateDelEvento, lanzarEventos, tirarDadosDelEvento, vistaDelEvento, type ResultadoMotor } from './motor';

// ARRESTADO (E023, 18-dic). Con el bigote falso se evita todo. Si no: a la cárcel de un puerto (el de donde estés; en
// tierra, el más cercano; en el mar, uno al azar), 1d6 oculto (4-6: +1 fama) y el juicio, 2d6 (+2 el diplomático, −1 tras un secuestro fallido): 2 patíbulo ·
// 3-4 condenado · 5 y 7-8 fallado, condenado con baja seguridad · 6 soborno o pelea · 7-8 chequeo · 9-10 te sueltan ·
// 11-12 huyes con otro preso. Condenado: cada día, esperar (1 patíbulo, 5-6 huyes; 4-6 en baja seguridad) o intentar huir
// (Fuerza o Ingenio al azar; fallar, −5 de vida). El cuarto día, −1 fama.
// LA HUIDA (E032, en el mismo evento: solo se llega desde aquí), al encontrar la oportunidad: sigilo (Ingenio: tus cosas
// y 1d6x5 de oro), motín (Fuerza: tus cosas, 1d6 de tripulación y la primera vez +1 fama) o salir corriendo (seguro, pero
// sin tus cosas). Si falla, un guardia 3/8: ganar es escapar con tus cosas; perder, escapar con 1 PV y sin ellas.
// De la huida nunca se vuelve a la celda.
const base = crearPartida(1, 'Prueba').estado;
const mapa = mapaDeLaPartida(base);
const HABANA = { col: 6, fila: 2 };
const YA_HECHO = { banderas: { motin_en_la_carcel: true } };

function estadoCon(cambios: Partial<Estado['jugador']> = {}, mundo: Partial<Estado['mundo']> = {}): Estado {
  return {
    ...base,
    jugador: { ...base.jugador, sobrenombre: 'el_fuerte', fuerza: 3, ingenio: 3, vida: 18, oro: 50, fama: 2, inventario: [], seguidores: [], condiciones: [], ...cambios },
    mundo: { ...base.mundo, fase: 'comida', posicion: { ...HABANA }, puertosVisitados: [], ...mundo },
  };
}
const enElMar = (cambios: Partial<Estado['jugador']> = {}) => estadoCon(cambios, { posicion: { ...base.mundo.posicionBarco } });

const vista = (r: ResultadoMotor) => vistaDelEvento(r.estado)!;
const leido = (r: ResultadoMotor) => [...vista(r).anteriores.map(a => a.texto), vista(r).texto].join(' | ');
const opciones = (r: ResultadoMotor) => vista(r).opciones!.map(o => o.texto);

function con(fijados: number[], hacer: (dados: Dados) => ResultadoMotor): ResultadoMotor {
  const dados = new Dados(7);
  ponerTrampaOculta(dados, fijados);
  return hacer(dados);
}
/** Te arrestan; "rumores" es el 1d6 oculto de la fama. */
const arrestar = (e: Estado, rumores = 1) => con([rumores], d => lanzarEventos(e, ['arrestado'], d));
const sentencia = (r: ResultadoMotor, dado: number) => tirarDadosDelEvento(r.estado, new Dados(7), { resultadoTrucado: dado });
const elegir = (r: ResultadoMotor, i: number, fijados: number[] = []) => con(fijados, d => elegirOpcion(r.estado, i, d));
const seguir = (r: ResultadoMotor) => continuarEvento(r.estado, new Dados(7));
const condenado = (e: Estado = estadoCon(), dado = 3) => seguir(sentencia(arrestar(e), dado));

function pelear(r: ResultadoMotor, resultado: 'victoria' | 'derrota'): ResultadoMotor {
  const en = empezarCombateDelEvento(r.estado, new Dados(1)).estado;
  const combate = en.mundo.combate!;
  return cerrarCombateDelEvento({
    ...en,
    jugador: resultado === 'derrota' ? { ...en.jugador, vida: 1 } : en.jugador,
    mundo: { ...en.mundo, combate: { ...combate, resultado, enemigos: resultado === 'victoria' ? combate.enemigos.map(x => ({ ...x, resistencia: 0 })) : combate.enemigos } },
  }, new Dados(5));
}

/** Ha encontrado la oportunidad: empieza la huida. Salir corriendo es siempre la última opción. */
function correr(r: ResultadoMotor): ResultadoMotor {
  expect(leido(r)).toContain('La luna está alta');
  return elegir(r, vista(r).opciones!.length - 1);
}

/** Libre: a bordo, junto al puerto de la cárcel, al empezar el día siguiente. */
function esperarLibre(r: ResultadoMotor, puerto: { col: number; fila: number }, dia: number): void {
  const { mundo } = r.estado;
  expect(mundo.prision).toBeUndefined();
  expect(vasABordo(r.estado)).toBe(true);
  expect(sonVecinas(mundo.posicionBarco, puerto)).toBe(true);
  expect(esAgua(casillaEn(mapa, mundo.posicionBarco.col, mundo.posicionBarco.fila)!.terreno)).toBe(true);
  expect(mundo).toMatchObject({ fase: 'inicio', dia });
  expect(seguir(r)).toMatchObject({ terminado: true, pendientes: [] });
}

describe('arrestado (E023)', () => {
  it('el bigote falso: se gasta, evitas el evento y te quedas donde estabas', () => {
    const e = enElMar({ inventario: [{ id: 'bigote_falso' }], condiciones: [{ id: 'secuestro_frustrado' }] });
    const r = elegir(arrestar(e), 0);
    expect(r.estado.jugador).toMatchObject({ inventario: [], condiciones: [], fama: 2 });
    expect(r.estado.mundo).toMatchObject({ posicion: e.mundo.posicion, posicionBarco: e.mundo.posicionBarco, dia: e.mundo.dia, fase: 'comida' });
    expect(r.estado.mundo.prision).toBeUndefined();
    expect(seguir(r).terminado).toBe(true);
  });

  it('si te entrega tu tripulación (el motín, E019), otro texto y otro bigote', () => {
    const entrar = (e: Estado) => con([6, 1], d => {
      const motin = lanzarEventos(e, ['motin'], new Dados(1)).estado;
      ponerTrampaOculta(d, [1, 1]);
      return continuarEvento(elegirOpcion(motin, 3, d).estado, d); // observar, y sale un 1
    });
    const preso = entrar(enElMar());
    expect(leido(preso)).toContain('Tu propia tripulación te entrega en la cárcel de');
    expect(preso.estado.mundo.prision).toBeDefined();
    const salvado = elegir(entrar(enElMar({ inventario: [{ id: 'bigote_falso' }] })), 0);
    expect(leido(salvado)).toContain('¿Y el capitán?');
    expect(salvado.estado.mundo.prision).toBeUndefined();
  });

  it('con el bigote puedes dejarte encerrar, y no se gasta', () => {
    const r = elegir(arrestar(estadoCon({ inventario: [{ id: 'bigote_falso' }] })), 1, [1]);
    expect(r.estado.mundo.prision).toEqual({ puerto: HABANA, dias: 1 });
    expect(r.estado.jugador.inventario).toHaveLength(1);
  });

  it('los rumores van por detrás: con 4-6, +1 fama; con 1-3 no pasa nada ni se dice', () => {
    const famoso = arrestar(estadoCon(), 4);
    expect(famoso.estado.jugador.fama).toBe(3);
    expect(leido(famoso)).toContain('Tu leyenda crece');
    const nadie = arrestar(estadoCon(), 3);
    expect(nadie.estado.jugador.fama).toBe(2);
    expect(leido(nadie)).not.toContain('Tu leyenda');
  });

  describe('dónde está la cárcel', () => {
    it('en un puerto, en ese mismo; y el barco, aunque estuviera lejos, acaba al lado', () => {
      const r = arrestar(estadoCon({}, { posicionBarco: { col: 20, fila: 10 } }));
      expect(r.estado.mundo.prision!.puerto).toEqual(HABANA);
      expect(vasABordo(r.estado)).toBe(true); // en el mapa solo se mueve el barco
      expect(sonVecinas(r.estado.mundo.posicionBarco, HABANA)).toBe(true);
      expect(leido(r)).toContain('la cárcel de La Habana');
    });

    it('en el mar, en un puerto al azar: salen todos; y vas a bordo, para que el monigote no cruce el mar', () => {
      const salen = new Set<string>();
      for (let semilla = 1; semilla <= 200; semilla++) {
        const { estado } = lanzarEventos(enElMar(), ['arrestado'], new Dados(semilla));
        const { puerto } = estado.mundo.prision!;
        expect(casillaEn(mapa, puerto.col, puerto.fila)!.rasgo).toBe('puerto');
        expect(sonVecinas(puerto, estado.mundo.posicionBarco)).toBe(true);
        expect(vasABordo(estado)).toBe(true);
        salen.add(`${puerto.col},${puerto.fila}`);
      }
      expect(salen.size).toBe(mapa.casillas.filter(c => c.rasgo === 'puerto').length);
    });

    it('en tierra (jungla, guarida...), en el puerto más cercano', () => {
      const puertos = mapa.casillas.filter(c => c.rasgo === 'puerto');
      for (const c of mapa.casillas.filter(x => !esAgua(x.terreno) && x.rasgo !== 'puerto')) {
        const { puerto } = arrestar(estadoCon({}, { posicion: { col: c.col, fila: c.fila } })).estado.mundo.prision!;
        expect(distancia(puerto, c)).toBe(Math.min(...puertos.map(p => distancia(p, c))));
      }
    });

    it('lo que esperaba debajo (la taberna, el palacio...) se acaba: ya no estás allí', () => {
      const e = estadoCon({}, { pilaEventos: [{ evento: 'taberna_clandestina', paso: 'inicio', lectura: null, siguiente: { tipo: 'fin' } }] });
      expect(arrestar(e).estado.mundo.pilaEventos.map(m => m.evento)).toEqual(['arrestado']);
    });
  });

  describe('el juicio', () => {
    it('el diplomático habla por ti, con su nombre, y suma +2', () => {
      const don = crearSeguidor('diplomatico', [], new Dados(1));
      const r = arrestar(estadoCon({ seguidores: [don] }));
      expect(leido(r)).toContain(don.nombre);
      expect(vista(r).tirada!.modificador).toBe(2);
    });

    it('tras intentar secuestrar a un gobernador, −1, y solo en ese juicio', () => {
      const r = arrestar(estadoCon({ condiciones: [{ id: 'secuestro_frustrado' }] }));
      expect(vista(r).tirada!.modificador).toBe(-1);
      expect(sentencia(r, 10).estado.jugador.condiciones).toEqual([]);
    });

    it('2: te dejan con 1 PV y una última oportunidad; superado escapas (con 1 PV), fallado mueres', () => {
      expect(sentencia(arrestar(estadoCon()), 2).estado.jugador.vida).toBe(1);
      for (const i of [0, 1]) {
        esperarLibre(elegir(sentencia(arrestar(estadoCon()), 2), i, [1]), HABANA, base.mundo.dia + 1);
        const muerto = elegir(sentencia(arrestar(estadoCon()), 2), i, [6]);
        expect(muerto.estado.mundo.finPartida).toMatchObject({ resultado: 'derrota', causa: { tipo: 'evento', evento: 'arrestado' } });
      }
    });

    it('6: pagar 30 (desactivado sin ellas) y sales', () => {
      const r = sentencia(arrestar(estadoCon()), 6);
      const libre = elegir(r, 0);
      expect(libre.estado.jugador.oro).toBe(20);
      esperarLibre(libre, HABANA, base.mundo.dia + 1);
      expect(vista(sentencia(arrestar(estadoCon({ oro: 29 })), 6)).opciones![0]).toMatchObject({ disponible: false, motivo: 'sin_oro' });
    });

    it('6: pelear con el guardia 3/6; ganar es huir con tus cosas, perder es condena (1 PV)', () => {
      const pelea = elegir(sentencia(arrestar(estadoCon()), 6), 1);
      const ganada = pelear(pelea, 'victoria');
      expect(ganada.estado.jugador.oro).toBe(50);
      esperarLibre(correr(ganada), HABANA, base.mundo.dia + 1);
      const perdida = pelear(pelea, 'derrota');
      expect(perdida.estado.jugador).toMatchObject({ vida: 1, oro: 0 });
      expect(perdida.estado.mundo.prision).toEqual({ puerto: HABANA, dias: 1, confiscado: { oro: 50, objetos: [] } });
    });

    it('7-8: Fuerza o Ingenio; superado huyes, fallado es como el 5 (baja seguridad)', () => {
      for (const i of [0, 1]) {
        esperarLibre(correr(elegir(sentencia(arrestar(estadoCon()), 8), i, [1])), HABANA, base.mundo.dia + 1);
        expect(elegir(sentencia(arrestar(estadoCon()), 7), i, [6]).estado.mundo.prision).toMatchObject({ bajaSeguridad: true, confiscado: { oro: 50 } });
      }
    });

    it('9-10: te sueltan al día siguiente con todo', () => {
      const r = sentencia(arrestar(estadoCon()), 9);
      expect(r.estado.jugador.oro).toBe(50);
      esperarLibre(r, HABANA, base.mundo.dia + 1);
    });

    it('11-12: el otro preso se une gratis (inseparable), con su nombre a la vista', () => {
      const r = sentencia(arrestar(estadoCon()), 11);
      expect(opciones(r)[0]).toMatch(/^Que .+ te acompañe como seguidor$/);
      const unido = elegir(r, 0);
      expect(unido.estado.jugador.seguidores).toHaveLength(1);
      expect(unido.estado.jugador.seguidores[0].inseparable).toBe(true);
      expect(opciones(r)[0]).toContain(unido.estado.jugador.seguidores[0].nombre);
      esperarLibre(unido, HABANA, base.mundo.dia + 1);
    });

    it('11-12: o te libras de él por +1 fama, una vez por partida', () => {
      const r = sentencia(arrestar(estadoCon()), 12);
      expect(opciones(r)).toHaveLength(3);
      const ganada = pelear(elegir(r, 1), 'victoria');
      expect(ganada.estado.jugador.fama).toBe(3);
      expect(ganada.estado.mundo.banderas['escapo_sin_ayuda']).toBe(true);
      const otraVez = sentencia(arrestar(estadoCon({}, { banderas: { escapo_sin_ayuda: true } })), 12);
      expect(opciones(otraVez)).toHaveLength(2);
      expect(opciones(otraVez).join()).not.toContain('fama');
    });
  });

  describe('condenado', () => {
    it('te quitan todo, se dice qué, y al huir lo recuperas tal como estaba', () => {
      const inventario = [{ id: 'loro_parlante' }, { id: 'amuleto_del_destino', usosRestantes: 1 }];
      const r = sentencia(arrestar(estadoCon({ inventario })), 3);
      expect(r.cambios).toContainEqual({ tipo: 'confiscado', oro: 50, objetos: ['loro_parlante', 'amuleto_del_destino'] });
      expect(r.estado.jugador).toMatchObject({ oro: 0, inventario: [], fama: 1 }); // sin el loro, sin su fama
      const libre = elegir(elegir(seguir(r), 0, [5]), 1, [1]); // con un motín
      expect(libre.cambios).toContainEqual({ tipo: 'devuelto', oro: 50, objetos: ['loro_parlante', 'amuleto_del_destino'] });
      expect(libre.estado.jugador).toMatchObject({ oro: 50, inventario, fama: 3 }); // el loro y el motín; el amuleto no da otra vez su fama
      esperarLibre(libre, HABANA, base.mundo.dia + 2);
    });

    it('esperar: 1 al patíbulo · 2-4 otro día · 5-6 huyes', () => {
      expect(opciones(condenado())[0]).toContain('con 5-6, escapas');
      const patibulo = elegir(condenado(), 0, [1]); // como el 2 del juicio: 1 PV y una última oportunidad
      expect(patibulo.estado.jugador.vida).toBe(1);
      expect(opciones(patibulo)).toHaveLength(2);
      expect(elegir(patibulo, 0, [6]).estado.mundo.finPartida).toMatchObject({ resultado: 'derrota' });
      const libre = elegir(patibulo, 1, [1]);
      expect(libre.estado.jugador).toMatchObject({ vida: 1, oro: 0 }); // lo confiscado se queda allí
      expect(leido(libre)).toContain('en el almacén');
      esperarLibre(libre, HABANA, base.mundo.dia + 2);
      for (const d of [2, 3, 4]) expect(leido(seguir(elegir(condenado(), 0, [d])))).toContain('Día 3 en prisión');
      for (const d of [5, 6]) esperarLibre(correr(elegir(condenado(), 0, [d])), HABANA, base.mundo.dia + 2);
    });

    it('en baja seguridad (5), también huyes con un 4', () => {
      expect(opciones(condenado(estadoCon(), 5))[0]).toContain('con 4-6, escapas');
      esperarLibre(correr(elegir(condenado(estadoCon(), 5), 0, [4])), HABANA, base.mundo.dia + 2);
      expect(elegir(condenado(estadoCon(), 5), 0, [3]).estado.mundo.prision).toBeDefined();
    });

    it('intentar huir: 1-3 Fuerza, 4-6 Ingenio; superado huyes, fallado −5 de vida, que puede matarte', () => {
      for (const [cual, caracteristica] of [[1, 'fuerza'], [4, 'ingenio']] as const) {
        const huye = elegir(condenado(), 1, [cual, 2]);
        expect(vista(huye).anteriores.some(a => a.chequeo?.caracteristica === caracteristica && a.chequeo.superado)).toBe(true);
        esperarLibre(correr(huye), HABANA, base.mundo.dia + 2);
        expect(elegir(condenado(), 1, [cual, 6]).estado.jugador.vida).toBe(13);
        expect(elegir(condenado(estadoCon({ vida: 5 })), 1, [cual, 6]).estado.mundo.finPartida).toMatchObject({ resultado: 'derrota' });
      }
    });

    it('el cuarto día, −1 fama, y solo una vez', () => {
      let r = condenado();
      const famas = [r.estado.jugador.fama];
      for (let i = 0; i < 5; i++) {
        r = seguir(elegir(r, 0, [2]));
        famas.push(r.estado.jugador.fama);
        expect(leido(r).includes('empieza a olvidarse de ti')).toBe(r.estado.mundo.prision!.dias === 4);
      }
      expect(famas).toEqual([2, 2, 1, 1, 1, 1]); // días 2, 3, 4, 5, 6 y 7
    });

    it('dentro todo se para (tormenta, escorbuto, comida, vida) y se te pasa el hambre', () => {
      const e = enElMar({ vida: 10, comida: 4, tripulacion: 20, diasSinComer: 2, condiciones: [{ id: 'tormenta' }, { id: 'escorbuto' }, { id: 'el_mal' }, { id: 'hambre' }] });
      let r = condenado(e);
      for (let i = 0; i < 3; i++) r = seguir(elegir(r, 0, [2]));
      expect(r.estado.jugador).toMatchObject({ vida: 10, comida: 4, tripulacion: 20, diasSinComer: 0 });
      expect(r.estado.jugador.condiciones.map(c => c.id)).toEqual(['tormenta', 'escorbuto', 'el_mal']);
    });

    it('guardar y leer en la cárcel lo conserva todo', () => {
      const { estado } = condenado(estadoCon({ inventario: [{ id: 'loro_parlante' }] }), 5);
      const copia = leerPartida(guardarPartida(estado));
      expect(copia.ok && copia.estado).toEqual(estado);
    });
  });

  describe('la huida (E032)', () => {
    const oportunidad = (e: Estado = estadoCon()) => elegir(condenado(e), 0, [5]); // condenado, con 50 de oro en el almacén
    const sinRegistrar = (e: Estado = estadoCon()) => elegir(sentencia(arrestar(e), 7), 0, [1]); // 7-8 superado

    const textosDe = (r: ResultadoMotor) => opciones(r).map(t => t.slice(0, 10));

    it('con cosas confiscadas, las opciones dicen qué te juegas', () => {
      expect(leido(oportunidad())).toContain('está en el almacén');
      expect(opciones(oportunidad())).toEqual([
        'Huir sigilosamente (chequeo de Ingenio: recuperas tus cosas y +1d6x5 de oro)',
        'Organizar un motín (chequeo de Fuerza: recuperas tus cosas, +1d6 de tripulación y +1 de fama)',
        'Salir corriendo (sin riesgo, pero pierdes tus cosas para siempre)',
      ]);
    });

    it('sin nada confiscado (o si no llevabas nada), no se habla del almacén', () => {
      for (const r of [sinRegistrar(), oportunidad(estadoCon({ oro: 0 }))]) {
        expect(leido(r)).not.toContain('almacén');
        expect(opciones(r)).toEqual(['Huir sigilosamente (chequeo de Ingenio: +1d6x5 de oro)', 'Organizar un motín (chequeo de Fuerza: +1d6 de tripulación y +1 de fama)', 'Salir corriendo (sin riesgo)']);
      }
    });

    it('«algún tiempo de planificación» solo se dice si llevas días preso; la primera noche, no', () => {
      expect(leido(oportunidad())).toContain('algún tiempo de planificación');
      expect(leido(sinRegistrar())).not.toContain('algún tiempo de planificación');
      expect(leido(sinRegistrar())).toContain('La luna está alta');
    });

    it('salir corriendo: libre, pero lo confiscado se pierde', () => {
      const r = correr(oportunidad());
      expect(r.estado.jugador.oro).toBe(0);
      expect(leido(r)).toContain('para siempre');
      esperarLibre(r, HABANA, base.mundo.dia + 2);
    });

    it('sigilo superado: tus cosas y 1d6x5 de oro', () => {
      const r = elegir(oportunidad(), 0, [1]);
      expect(r.cambios).toContainEqual({ tipo: 'devuelto', oro: 50, objetos: [] });
      const bolsa = r.estado.jugador.oro - 50;
      expect(bolsa % 5 === 0 && bolsa >= 5 && bolsa <= 30).toBe(true);
      esperarLibre(r, HABANA, base.mundo.dia + 2);
    });

    it('motín superado: tus cosas, 1d6 de tripulación y +1 fama (la fama, una vez por partida)', () => {
      const r = elegir(oportunidad(estadoCon({ tripulacion: 20 })), 1, [1]);
      expect(r.estado.jugador).toMatchObject({ oro: 50, fama: 3 });
      expect(r.estado.jugador.tripulacion).toBeGreaterThan(20);
      expect(r.estado.jugador.tripulacion).toBeLessThanOrEqual(26);
      esperarLibre(r, HABANA, base.mundo.dia + 2);
      const otraVez = oportunidad(estadoCon({ tripulacion: 20 }, YA_HECHO));
      expect(opciones(otraVez)[1]).toBe('Organizar un motín (chequeo de Fuerza: recuperas tus cosas y +1d6 de tripulación)');
      expect(elegir(otraVez, 1, [1]).estado.jugador).toMatchObject({ oro: 50, fama: 2 });
    });

    it('el motín solo se esconde si no da nada: sin cosas, con la fama ya ganada y la tripulación completa', () => {
      expect(textosDe(sinRegistrar(estadoCon({ tripulacion: 20 }, YA_HECHO)))).toEqual(['Huir sigil', 'Organizar ', 'Salir corr']);
      expect(textosDe(sinRegistrar(estadoCon({ tripulacion: 40 }, YA_HECHO)))).toEqual(['Huir sigil', 'Salir corr']);
    });

    it('si falla, un guardia 3/8; si le ganas, escapas con tus cosas y sin premio', () => {
      for (const i of [0, 1]) {
        const pelea = elegir(oportunidad(), i, [6]);
        const combate = empezarCombateDelEvento(pelea.estado, new Dados(1)).estado.mundo.combate!;
        expect(combate).toMatchObject({ noMortal: true, puedeHuir: false, enemigos: [{ ataque: 3, resistencia: 8 }] });
        const ganada = pelear(pelea, 'victoria');
        expect(ganada.estado.jugador).toMatchObject({ oro: 50, fama: 2 });
        esperarLibre(ganada, HABANA, base.mundo.dia + 2);
      }
    });

    it('si pierdes escapas igual (nunca vuelves a la celda), con 1 PV y sin tus cosas', () => {
      const perdida = pelear(elegir(oportunidad(), 1, [6]), 'derrota');
      expect(perdida.estado.jugador).toMatchObject({ vida: 1, oro: 0 });
      expect(leido(perdida)).toContain('en el almacén');
      esperarLibre(perdida, HABANA, base.mundo.dia + 2);
    });

    it('si pierdes sin que te hubieran registrado: 1 PV y sin oro, pero con tus objetos', () => {
      const perdida = pelear(elegir(sinRegistrar(estadoCon({ inventario: [{ id: 'loro_parlante' }] })), 1, [6]), 'derrota');
      expect(perdida.estado.jugador).toMatchObject({ vida: 1, oro: 0, inventario: [{ id: 'loro_parlante' }] });
      esperarLibre(perdida, HABANA, base.mundo.dia + 1);
    });
  });

  describe('al salir has pasado por el puerto', () => {
    it('un puerto principal nuevo cuenta como visitado, y se dice', () => {
      const r = sentencia(arrestar(estadoCon()), 9);
      expect(r.estado.mundo.puertosVisitados).toEqual(['la_habana']);
      expect(r.cambios).toContainEqual({ tipo: 'puerto_visitado', puerto: 'La Habana' });
    });

    it('tocas tierra: el escorbuto se cura', () => {
      const r = sentencia(arrestar(estadoCon({ condiciones: [{ id: 'escorbuto' }] })), 9);
      expect(r.estado.jugador.condiciones).toEqual([]);
      expect(seguir(r).estado.mundo.pilaEventos.at(-1)!.evento).toBe('escorbuto_curado');
    });

    it('si era lo que faltaba para ganar, ganas al salir, no al entrar', () => {
      const casi = estadoCon({ fama: 10 }, { puertosVisitados: mapa.puertosPrincipales.map(p => p.id).filter(id => id !== 'la_habana') });
      const dentro = arrestar(casi);
      expect(dentro.estado.mundo.finPartida).toBeNull();
      expect(sentencia(dentro, 9).estado.mundo.finPartida).toMatchObject({ resultado: 'victoria' });
    });
  });

  it('nada de la cárcel funciona si no estás preso', () => {
    expect(() => aplicarPrision(estadoCon(), 'salir', new Dados(1))).toThrow(/sin estar en la cárcel/);
  });
});
