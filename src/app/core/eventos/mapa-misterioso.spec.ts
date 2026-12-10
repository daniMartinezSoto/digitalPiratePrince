import { motivoParaNoDibujarMapa, dibujarMapa, DIAS_ENTRE_MAPAS, PRECIO_DEL_MAPA } from '../acciones/dibujar-mapa';
import { Dados } from '../dados/dados';
import { ponerTrampaOculta, quitarTrampaOculta } from '../dados/trampa-oculta';
import type { Estado } from '../estado/estado';
import type { Marca } from '../estado/mundo';
import type { Seguidor } from '../estado/seguidor';
import { casillasParaCita, enMarAbierto } from '../mapa/citas';
import { ponerMapasCerca } from '../mapa/trampa-mapas-cerca';
import { casillaInicialDelBarco, mapaDeLaPartida } from '../mapa/donde-estas';
import { distancia, rumboAproximado, sonVecinas, vecinas } from '../mapa/hexagonos';
import { casillaEn, type Coordenada } from '../mapa/mapa';
import { rasgoEn, sitioActual } from '../mapa/sitio-actual';
import { crearPartida } from '../partida/crear-partida';
import { esAgua } from '../turno/lugar';
import { desembarcar, embarcar } from '../viaje/embarcar';
import { saltarMarcasDeEvento } from '../viaje/marcas-de-evento';
import { destinosDeViaje, viajar } from '../viaje/viajar';
import { lanzarEventos, vistaDelEvento, type ResultadoMotor } from './motor';

// MAPA MISTERIOSO (E024), decidido por el autor el 1-dic:
//   - Es la condición acumulable "mapa_misterioso" (un icono por mapa) con una cita "lejos": un icono de mapa en una
//     casilla al azar entre 3 y 6 casillas de ti, sin rasgo, nunca bloqueada ni con otra marca de evento. Sin dados a la vista.
//   - Qué señala (1d6 oculto): 1 escondite · 2 cofre · 3 ruinas · 4 cueva pirata · 5 cueva natural · 6 la ciudad
//     perdida (1-3) o la isla misteriosa (4-6). Solo una de cada por partida: si ya está la que sale, la otra; si
//     están las dos, se vuelve a tirar (queda entre 1 y 5).
//   - Al llegar, salta lo que señala y se gasta ESE mapa (los demás se quedan).
//   - La ciudad y la isla en el mar: al intentar entrar con el barco se avistan (el barco se queda, la casilla pasa a
//     ser jungla con su dibujo) y saltan al desembarcar. En tierra, saltan al entrar y la casilla cambia de dibujo.
//   - Con cartógrafo se ve adónde lleva. Dibujar un mapa: acción del cartógrafo, 30 de oro, recarga de 3 días.

function partida(): Estado {
  const { estado } = crearPartida(1, 'Prueba');
  return {
    ...estado,
    jugador: { ...estado.jugador, oro: 100, seguidores: [], inventario: [], condiciones: [] },
    mundo: { ...estado.mundo, fase: 'accion', marcas: [], banderas: {} },
  };
}

const CARTOGRAFO: Seguidor = { id: 'cartografo_1', tipo: 'cartografo', nombre: 'Mercator', ataque: 1, resistencia: 8, resistenciaMaxima: 8, habilidades: ['cartografia'] };

/** Lanza el mapa misterioso con estos números en las tiradas ocultas (qué señala, y la leyenda si sale el 6). */
function leerMapa(estado: Estado, ocultas: number[], semilla = 1): ResultadoMotor {
  const dados = new Dados(semilla);
  ponerTrampaOculta(dados, ocultas);
  const r = lanzarEventos(estado, ['mapa_misterioso'], dados);
  quitarTrampaOculta(dados);
  return r;
}

const mapas = (e: Estado) => e.mundo.marcas.filter(m => m.tipo === 'evento' && m.condicion === 'mapa_misterioso');

describe('mapa misterioso (E024)', () => {
  it.each([
    [1, 'escondite'],
    [2, 'cofre_del_mapa'],
    [3, 'ruinas'],
    [4, 'guarida_pirata'],
    [5, 'cueva'],
  ])('%i: apunta un mapa que lleva a %s', (dado, evento) => {
    const r = leerMapa(partida(), [dado]);
    expect(r.terminado || vistaDelEvento(r.estado)?.modo === 'continuar').toBe(true);
    expect(r.estado.jugador.condiciones).toEqual([{ id: 'mapa_misterioso' }]);
    const [marca] = mapas(r.estado);
    expect(marca).toMatchObject({ tipo: 'evento', evento, icono: 'iconosCondiciones/mapaMisterioso.svg' });
    expect(marca.rasgoAlDescubrir).toBeUndefined();
  });

  it('el icono cae entre 3 y 6 casillas, sin rasgo, y el cambio cuenta distancia, rumbo y si está en el mar', () => {
    for (let semilla = 1; semilla <= 25; semilla++) {
      const inicio = partida();
      const r = leerMapa(inicio, [2], semilla);
      const [marca] = mapas(r.estado);
      const d = distancia(marca, inicio.mundo.posicion);
      expect(d).toBeGreaterThanOrEqual(3);
      expect(d).toBeLessThanOrEqual(6);
      expect(rasgoEn(r.estado, marca)).toBeUndefined();
      const terreno = casillaEn(mapaDeLaPartida(r.estado), marca.col, marca.fila)!.terreno;
      expect(r.cambios).toContainEqual({
        tipo: 'cita_marcada',
        condicion: 'mapa_misterioso',
        col: marca.col,
        fila: marca.fila,
        evento: 'cofre_del_mapa',
        distancia: d,
        rumbo: rumboAproximado(inicio.mundo.posicion, marca),
        enElAgua: esAgua(terreno),
        destinoVisible: false,
      });
    }
  });

  it('con cartógrafo, el cambio dice que ve el destino', () => {
    const conCartografo = { ...partida(), jugador: { ...partida().jugador, seguidores: [CARTOGRAFO] } };
    const r = leerMapa(conCartografo, [3]);
    expect(r.cambios).toContainEqual(expect.objectContaining({ tipo: 'cita_marcada', evento: 'ruinas', destinoVisible: true }));
  });

  it('6 y 1-3: la ciudad perdida; 6 y 4-6: la isla misteriosa (cada una con su dibujo al descubrirla y su bandera)', () => {
    const ciudad = leerMapa(partida(), [6, 2]).estado;
    expect(mapas(ciudad)[0]).toMatchObject({ evento: 'ciudad_perdida', rasgoAlDescubrir: 'ciudad_perdida' });
    expect(ciudad.mundo.banderas['ciudad_perdida_en_el_mapa']).toBeDefined();
    const isla = leerMapa(partida(), [6, 5]).estado;
    expect(mapas(isla)[0]).toMatchObject({ evento: 'isla_misteriosa', rasgoAlDescubrir: 'isla_misteriosa' });
    expect(isla.mundo.banderas['isla_misteriosa_en_el_mapa']).toBeDefined();
  });

  it('la isla misteriosa sale siempre en mar abierto: agua con agua en sus 6 vecinas (decidido el 1-dic)', () => {
    for (let semilla = 1; semilla <= 25; semilla++) {
      const inicio = partida();
      const [marca] = mapas(leerMapa(inicio, [6, 4], semilla).estado);
      expect(marca.evento).toBe('isla_misteriosa');
      expect(enMarAbierto(mapaDeLaPartida(inicio), marca)).toBe(true);
      const d = distancia(marca, inicio.mundo.posicion);
      expect(d).toBeGreaterThanOrEqual(3);
      expect(d).toBeLessThanOrEqual(6);
    }
  });

  it('trampa de pruebas "mapas cerca": a 2-3 casillas, y la isla sigue en mar abierto (la más cercana)', () => {
    for (let semilla = 1; semilla <= 15; semilla++) {
      const inicio = partida();
      const dados = new Dados(semilla);
      ponerMapasCerca(dados);
      ponerTrampaOculta(dados, [2]);
      const [cofre] = mapas(lanzarEventos(inicio, ['mapa_misterioso'], dados).estado);
      quitarTrampaOculta(dados);
      expect([2, 3]).toContain(distancia(cofre, inicio.mundo.posicion));

      ponerTrampaOculta(dados, [6, 4]);
      const [isla] = mapas(lanzarEventos(inicio, ['mapa_misterioso'], dados).estado);
      quitarTrampaOculta(dados);
      expect(enMarAbierto(mapaDeLaPartida(inicio), isla)).toBe(true);
    }
    // Sin la trampa, como siempre: 3-6.
    expect(distancia(mapas(leerMapa(partida(), [2]).estado)[0], partida().mundo.posicion)).toBeGreaterThanOrEqual(3);
  });

  it('solo una de cada: con la ciudad ya en el mapa, sale la isla (y al revés); con las dos, se vuelve a tirar', () => {
    const ciudad = leerMapa(partida(), [6, 1]).estado;
    const despues = leerMapa(ciudad, [6, 1], 2).estado;
    expect(mapas(despues).map(m => m.evento)).toEqual(['ciudad_perdida', 'isla_misteriosa']);
    expect(despues.jugador.condiciones).toEqual([{ id: 'mapa_misterioso', veces: 2 }]);

    const isla = leerMapa(partida(), [6, 6]).estado;
    expect(mapas(leerMapa(isla, [6, 6], 2).estado).map(m => m.evento)).toEqual(['isla_misteriosa', 'ciudad_perdida']);

    // Con las dos ya puestas: el 6 vuelve a tirar (aquí, un 2 = el cofre).
    const tercero = leerMapa(despues, [6, 2], 3).estado;
    expect(mapas(tercero).map(m => m.evento)).toEqual(['ciudad_perdida', 'isla_misteriosa', 'cofre_del_mapa']);
  });

  it('dos mapas: dos iconos; al llegar a uno salta su evento y se gasta solo ese', () => {
    let e = leerMapa(partida(), [1]).estado;
    e = leerMapa(e, [2], 7).estado;
    expect(e.jugador.condiciones).toEqual([{ id: 'mapa_misterioso', veces: 2 }]);
    const [primero, segundo] = mapas(e);
    const r = saltarMarcasDeEvento(e, primero, new Dados(1));
    expect(r.eventos).toEqual(['escondite']);
    expect(mapas(r.estado)).toEqual([segundo]);
    expect(r.estado.jugador.condiciones).toEqual([{ id: 'mapa_misterioso', veces: 1 }]);
    expect(r.cambios).toContainEqual({ tipo: 'condicion_quitada', condicion: 'mapa_misterioso', quedan: 1 });

    const ultimo = saltarMarcasDeEvento(r.estado, segundo, new Dados(1));
    expect(ultimo.eventos).toEqual(['cofre_del_mapa']);
    expect(ultimo.estado.jugador.condiciones).toEqual([]);
    expect(mapas(ultimo.estado)).toEqual([]);
  });

  it('nunca dos iconos en la misma casilla: la casilla de un mapa ya no vale para otro', () => {
    const e = leerMapa(partida(), [1]).estado;
    const [marca] = mapas(e);
    expect(casillasParaCita(e, 'lejos', [3, 6])).not.toContainEqual({ col: marca.col, fila: marca.fila });
  });
});

describe('la ciudad perdida y la isla misteriosa al llegar (E024)', () => {
  /** A bordo, en el agua junto al puerto inicial, con un mapa de la isla en una casilla de mar vecina. */
  function aBordoConIslaAlLado(rasgo: 'isla_misteriosa' | 'ciudad_perdida' = 'isla_misteriosa'): { estado: Estado; isla: Coordenada } {
    const base = partida();
    const mapa = mapaDeLaPartida(base);
    const barco = casillaInicialDelBarco(mapa)!;
    const isla = vecinas(mapa, barco).find(c => esAgua(casillaEn(mapa, c.col, c.fila)!.terreno))!;
    const marca: Marca = { ...isla, tipo: 'evento', evento: rasgo, condicion: 'mapa_misterioso', icono: 'iconosCondiciones/mapaMisterioso.svg', rasgoAlDescubrir: rasgo };
    return {
      estado: { ...base, jugador: { ...base.jugador, condiciones: [{ id: 'mapa_misterioso' }] }, mundo: { ...base.mundo, posicion: barco, posicionBarco: barco, marcas: [marca] } },
      isla,
    };
  }

  it('en el mar: al intentar entrar se avista; el barco se queda y la casilla pasa a ser jungla con su dibujo', () => {
    const { estado, isla } = aBordoConIslaAlLado();
    const r = viajar(estado, isla, new Dados(1));
    expect(r.eventos).toEqual(['isla_avistada']);
    expect(r.estado.mundo.posicion).toEqual(estado.mundo.posicion);
    expect(r.estado.mundo.posicionBarco).toEqual(estado.mundo.posicionBarco);
    expect(r.estado.mundo.fase).not.toBe('accion'); // el día de viaje se gasta
    expect(casillaEn(mapaDeLaPartida(r.estado), isla.col, isla.fila)!.terreno).toBe('jungla');
    expect(rasgoEn(r.estado, isla)).toBe('isla_misteriosa');
    expect(mapas(r.estado)).toHaveLength(1); // el mapa sigue ahí: salta al desembarcar
    expect(r.estado.jugador.condiciones).toEqual([{ id: 'mapa_misterioso' }]);
  });

  it('después, al desembarcar en ella, salta su evento y se gasta el mapa', () => {
    const { estado, isla } = aBordoConIslaAlLado('ciudad_perdida');
    const avistada = viajar(estado, isla, new Dados(1)).estado;
    const otroDia = { ...avistada, mundo: { ...avistada.mundo, fase: 'accion' as const, dia: avistada.mundo.dia + 1 } };
    const r = desembarcar(otroDia, isla, new Dados(1));
    expect(r.eventos).toContain('ciudad_perdida');
    expect(mapas(r.estado)).toEqual([]);
    expect(r.estado.jugador.condiciones).toEqual([]);
    expect(sitioActual(r.estado)).toMatchObject({ lugar: 'intemperie', terreno: 'jungla', rasgoDelMapa: 'ciudad_perdida' });
    // Para el resto de la partida, esa casilla es tierra: el barco ya no puede entrar.
    expect(rasgoEn(r.estado, isla)).toBe('ciudad_perdida');
  });

  it('en tierra: salta al entrar y la casilla cambia de dibujo (el terreno se queda como estaba)', () => {
    const base = partida();
    const mapa = mapaDeLaPartida(base);
    const tierra = mapa.casillas.find(c => !esAgua(c.terreno) && c.rasgo === undefined && distancia(c, base.mundo.posicion) >= 3)!;
    const marca: Marca = { col: tierra.col, fila: tierra.fila, tipo: 'evento', evento: 'isla_misteriosa', condicion: 'mapa_misterioso', rasgoAlDescubrir: 'isla_misteriosa' };
    const e = { ...base, jugador: { ...base.jugador, condiciones: [{ id: 'mapa_misterioso' }] }, mundo: { ...base.mundo, marcas: [marca] } };
    const r = saltarMarcasDeEvento(e, tierra, new Dados(1));
    expect(r.eventos).toEqual(['isla_misteriosa']);
    expect(rasgoEn(r.estado, tierra)).toBe('isla_misteriosa');
    expect(casillaEn(mapaDeLaPartida(r.estado), tierra.col, tierra.fila)!.terreno).toBe(tierra.terreno);
  });

  it('si el mapa está justo donde espera tu barco, salta al subir a bordo (1-dic)', () => {
    const { estado } = aBordoConIslaAlLado();
    const barco = estado.mundo.posicionBarco;
    const tierra = vecinas(mapaDeLaPartida(estado), barco).find(c => !esAgua(casillaEn(mapaDeLaPartida(estado), c.col, c.fila)!.terreno))!;
    const marca: Marca = { ...barco, tipo: 'evento', evento: 'cofre', condicion: 'mapa_misterioso' };
    const enTierra = { ...estado, mundo: { ...estado.mundo, posicion: tierra, marcas: [marca] } };
    const r = embarcar(enTierra, new Dados(1));
    expect(r.estado.mundo.posicion).toEqual(barco);
    expect(r.eventos).toEqual(['cofre']);
    expect(mapas(r.estado)).toEqual([]);
    expect(r.estado.jugador.condiciones).toEqual([]);
  });

  it('un mapa nuevo nunca cae bajo tu barco', () => {
    const base = partida();
    expect(casillasParaCita(base, 'lejos', [0, 99])).not.toContainEqual(base.mundo.posicionBarco);
  });

  describe('con el navegante (dos casillas por viaje, 1-dic)', () => {
    const marcaDeIsla = (c: Coordenada): Marca => ({ ...c, tipo: 'evento', evento: 'isla_misteriosa', condicion: 'mapa_misterioso', rasgoAlDescubrir: 'isla_misteriosa' });
    /** A bordo, navegante, y un destino de mar a dos casillas con sus casillas de en medio. */
    function navegante() {
      const { estado } = aBordoConIslaAlLado();
      const e: Estado = { ...estado, jugador: { ...estado.jugador, sobrenombre: 'el_navegante' }, mundo: { ...estado.mundo, marcas: [] } };
      const desde = e.mundo.posicion;
      const mapa = mapaDeLaPartida(e);
      const lejos = destinosDeViaje(e).find(d => distancia(d, desde) === 2)!;
      const medios = vecinas(mapa, desde).filter(m => sonVecinas(m, lejos) && esAgua(casillaEn(mapa, m.col, m.fila)!.terreno));
      return { e, desde, lejos, medios };
    }

    it('si la isla está a dos casillas, el barco avanza una y se queda pegado a ella', () => {
      const { e, desde, lejos } = navegante();
      const r = viajar({ ...e, mundo: { ...e.mundo, marcas: [marcaDeIsla(lejos)] } }, lejos, new Dados(1));
      expect(r.eventos).toEqual(['isla_avistada']);
      expect(distancia(r.estado.mundo.posicion, desde)).toBe(1);
      expect(sonVecinas(r.estado.mundo.posicion, lejos)).toBe(true);
      expect(r.estado.mundo.posicionBarco).toEqual(r.estado.mundo.posicion);
      expect(rasgoEn(r.estado, lejos)).toBe('isla_misteriosa');
    });

    it('si la isla tapa el único paso, se avista y el barco se queda donde estaba', () => {
      const { e, desde, lejos, medios } = navegante();
      const r = viajar({ ...e, mundo: { ...e.mundo, marcas: medios.map(marcaDeIsla) } }, lejos, new Dados(1));
      expect(r.eventos).toEqual(['isla_avistada']);
      expect(r.estado.mundo.posicion).toEqual(desde);
      expect(rasgoEn(r.estado, medios[0])).toBe('isla_misteriosa');
    });
  });

  it('un mapa normal en el mar salta al entrar con el barco (sin avistamiento)', () => {
    const { estado, isla } = aBordoConIslaAlLado();
    const normal = { ...estado, mundo: { ...estado.mundo, marcas: [{ ...isla, tipo: 'evento' as const, evento: 'cofre', condicion: 'mapa_misterioso' }] } };
    const r = viajar(normal, isla, new Dados(1));
    expect(r.estado.mundo.posicion).toEqual(isla);
    expect(r.eventos[0]).toBe('cofre');
  });
});

describe('dibujar un mapa (acción del cartógrafo, E024)', () => {
  const conCartografo = (oro = 100): Estado => ({ ...partida(), jugador: { ...partida().jugador, oro, seguidores: [CARTOGRAFO] } });

  it('sin cartógrafo o sin 30 de oro, no se puede', () => {
    expect(motivoParaNoDibujarMapa(partida())).toEqual({ motivo: 'sin_cartografo' });
    expect(motivoParaNoDibujarMapa(conCartografo(PRECIO_DEL_MAPA - 1))).toEqual({ motivo: 'sin_oro' });
    expect(motivoParaNoDibujarMapa(conCartografo(PRECIO_DEL_MAPA))).toBeUndefined();
  });

  it('cuesta 30 de oro, gasta la acción y lanza el mapa misterioso; el cartógrafo espera 3 días', () => {
    const e = conCartografo();
    const r = dibujarMapa(e, sitioActual(e), new Dados(1));
    expect(r.estado.jugador.oro).toBe(100 - PRECIO_DEL_MAPA);
    expect(r.eventos).toEqual(['mapa_misterioso']);
    expect(r.estado.mundo.fase).not.toBe('accion');
    expect(r.estado.jugador.seguidores[0].listoElDia).toBe(e.mundo.dia + DIAS_ENTRE_MAPAS);

    const manana = { ...r.estado, mundo: { ...r.estado.mundo, fase: 'accion' as const, dia: e.mundo.dia + 1 } };
    expect(motivoParaNoDibujarMapa(manana)).toEqual({ motivo: 'espera', faltanDias: DIAS_ENTRE_MAPAS - 1 });
    const listo = { ...manana, mundo: { ...manana.mundo, dia: e.mundo.dia + DIAS_ENTRE_MAPAS } };
    expect(motivoParaNoDibujarMapa(listo)).toBeUndefined();
  });
  it('la ciudad perdida cae en tierra o en mar abierto, nunca en agua pegada a la costa (7-dic: no cierra pasos)', () => {
    const e = partida();
    const mapa = mapaDeLaPartida(e);
    const casillas = casillasParaCita(e, 'lejos', [0, 99], 'sinCosta');
    expect(casillas.length).toBeGreaterThan(0);
    for (const c of casillas) expect(!esAgua(casillaEn(mapa, c.col, c.fila)!.terreno) || enMarAbierto(mapa, c)).toBe(true);
    for (let semilla = 1; semilla <= 15; semilla++) {
      const [marca] = mapas(leerMapa(partida(), [6, 1], semilla).estado);
      expect(!esAgua(casillaEn(mapa, marca.col, marca.fila)!.terreno) || enMarAbierto(mapa, marca)).toBe(true);
    }
  });

  it('sin mar abierto libre en todo el mapa, el mapa de la isla se pierde: un espejismo, sin marca ni condición (7-dic)', () => {
    const base = partida();
    const mapa = mapaDeLaPartida(base);
    const tapadas: Marca[] = mapa.casillas.filter(c => enMarAbierto(mapa, c)).map(c => ({ col: c.col, fila: c.fila, tipo: 'evento', evento: 'cofre' }));
    const e: Estado = { ...base, mundo: { ...base.mundo, marcas: [...base.mundo.marcas, ...tapadas] } };
    const r = leerMapa(e, [6, 6]);
    expect(mapas(r.estado)).toEqual([]);
    expect(r.estado.jugador.condiciones).toEqual([]);
    expect(r.cambios).toContainEqual({ tipo: 'isla_sin_sitio' });
  });

  it('el cofre del mapa cuenta dónde está: entre rocas en mitad del océano, o enterrado en tierra; luego, el cofre', () => {
    const base = partida();
    const mapa = mapaDeLaPartida(base);
    const barco = casillaInicialDelBarco(mapa)!;
    const enElMar: Estado = { ...base, mundo: { ...base.mundo, posicion: { ...barco }, posicionBarco: { ...barco } } };
    expect(vistaDelEvento(lanzarEventos(enElMar, ['cofre_del_mapa'], new Dados(1)).estado)!.texto).toContain('mitad del océano');
    const tierra = mapa.casillas.find(c => !esAgua(c.terreno) && rasgoEn(base, c) === undefined)!;
    const aPie: Estado = { ...base, mundo: { ...base.mundo, posicion: { col: tierra.col, fila: tierra.fila }, posicionBarco: { ...barco } } };
    expect(vistaDelEvento(lanzarEventos(aPie, ['cofre_del_mapa'], new Dados(1)).estado)!.texto).toContain('cavar');
  });
});
