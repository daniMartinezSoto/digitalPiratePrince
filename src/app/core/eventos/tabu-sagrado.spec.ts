import { Dados } from '../dados/dados';
import type { Estado } from '../estado/estado';
import { casillaInicialDelBarco, mapaDeLaPartida } from '../mapa/donde-estas';
import { aldeaOfendida, rasgoEn } from '../mapa/sitio-actual';
import { crearPartida } from '../partida/crear-partida';
import { cerrarCombateDelEvento, elegirOpcion, empezarCombateDelEvento, lanzarEventos, vistaDelEvento, type ResultadoMotor } from './motor';

// TABÚ SAGRADO (buscar información en una aldea, 3-4; decidido por el autor el 7-dic): un guerrero exige un duelo.
//   Aceptar = duelo ritual (no mortal, con huida): ganar = +1 la próxima búsqueda aquí (marca "amigos") y, la
//   primera vez en la partida, +1 fama;
//   perder o huir = te echan (aldea ofendida, la X roja) · regalo de 20 de oro = perdonado ·
//   disculparte en su lengua (solo con vínculo nativo) = perdonado gratis · marcharte = te echan.

const DUELO = 0;
const REGALO = 1;
const DISCULPA = 2;
const MARCHARTE = 3;

function enUnaAldea(cambios: Partial<Estado['jugador']> = {}): Estado {
  const { estado } = crearPartida(1, 'Prueba');
  const mapa = mapaDeLaPartida(estado);
  const aldea = mapa.casillas.find(c => rasgoEn(estado, c) === 'aldea')!;
  return {
    ...estado,
    jugador: { ...estado.jugador, oro: 50, seguidores: [], inventario: [], condiciones: [], sobrenombre: 'el_fuerte', ...cambios },
    mundo: { ...estado.mundo, fase: 'accion', marcas: [], banderas: {}, posicion: { col: aldea.col, fila: aldea.fila }, posicionBarco: casillaInicialDelBarco(mapa)! },
  };
}

const lanzar = (e: Estado) => lanzarEventos(e, ['tabu_sagrado'], new Dados(1));
const vista = (r: ResultadoMotor) => vistaDelEvento(r.estado)!;
const marcasAqui = (e: Estado, inicio: Estado, tipo: string) =>
  e.mundo.marcas.some(m => m.tipo === tipo && m.col === inicio.mundo.posicion.col && m.fila === inicio.mundo.posicion.fila);

function acabarElDuelo(r: ResultadoMotor, resultado: 'victoria' | 'derrota'): ResultadoMotor {
  const enCombate = empezarCombateDelEvento(r.estado, new Dados(1)).estado;
  const combate = enCombate.mundo.combate!;
  const acabado: Estado = {
    ...enCombate,
    jugador: resultado === 'derrota' ? { ...enCombate.jugador, vida: 1 } : enCombate.jugador,
    mundo: { ...enCombate.mundo, combate: { ...combate, resultado, enemigos: resultado === 'victoria' ? combate.enemigos.map(e => ({ ...e, resistencia: 0 })) : combate.enemigos } },
  };
  return cerrarCombateDelEvento(acabado, new Dados(1));
}

describe('tabú sagrado', () => {
  it('cuatro opciones; el regalo pide 20 de oro y la disculpa, vínculo nativo (si no, desactivadas con su motivo)', () => {
    const sinNada = vista(lanzar(enUnaAldea({ oro: 5 }))).opciones!;
    expect(sinNada.map(o => o.texto)).toEqual(['Aceptar el duelo', 'Ofrecer un regalo (20 de oro)', 'Disculparte en su lengua (con vínculo nativo)', 'Marcharte de la aldea']);
    expect(sinNada[REGALO]).toMatchObject({ disponible: false, motivo: 'sin_oro' });
    expect(sinNada[DISCULPA]).toMatchObject({ disponible: false, motivo: 'falta_condicion' });
    expect(vista(lanzar(enUnaAldea({ sobrenombre: 'el_nativo' }))).opciones![DISCULPA].disponible).toBe(true);
  });

  it('el regalo cuesta 20 de oro y todo queda olvidado', () => {
    const e = enUnaAldea();
    const r = elegirOpcion(lanzar(e).estado, REGALO, new Dados(1));
    expect(r.estado.jugador.oro).toBe(30);
    expect(r.estado.mundo.marcas).toEqual([]);
    expect(r.estado.mundo.posicion).toEqual(e.mundo.posicion);
  });

  it('con vínculo nativo, la disculpa sale gratis', () => {
    const e = enUnaAldea({ sobrenombre: 'el_nativo' });
    const r = elegirOpcion(lanzar(e).estado, DISCULPA, new Dados(1));
    expect(r.estado.jugador.oro).toBe(50);
    expect(r.estado.mundo.marcas).toEqual([]);
  });

  it('marcharte: la aldea queda ofendida (la X roja) y apareces en una casilla vecina', () => {
    const e = enUnaAldea();
    const r = elegirOpcion(lanzar(e).estado, MARCHARTE, new Dados(1));
    expect(aldeaOfendida(r.estado, e.mundo.posicion)).toBe(true);
    expect(marcasAqui(r.estado, e, 'casilla_bloqueada')).toBe(false);
    expect(r.estado.mundo.posicion).not.toEqual(e.mundo.posicion);
  });

  it('el duelo es ritual (no mortal); si ganas, +1 la próxima vez que busques información aquí', () => {
    const e = enUnaAldea();
    const r = elegirOpcion(lanzar(e).estado, DUELO, new Dados(1));
    expect(vista(r).modo).toBe('combate');
    const ganado = acabarElDuelo(r, 'victoria');
    expect(marcasAqui(ganado.estado, e, 'amigos')).toBe(true);
    expect(aldeaOfendida(ganado.estado, e.mundo.posicion)).toBe(false);
  });

  it('la primera vez que ganas un duelo ritual, +1 de fama con su motivo; las siguientes, ya no (7-dic)', () => {
    const e = enUnaAldea();
    const primera = acabarElDuelo(elegirOpcion(lanzar(e).estado, DUELO, new Dados(1)), 'victoria');
    expect(primera.estado.jugador.fama).toBe(e.jugador.fama + 1);
    expect(primera.cambios).toContainEqual(expect.objectContaining({ tipo: 'recurso', recurso: 'fama', porque: 'Por vencer en un duelo ritual nativo' }));
    const otraVez: Estado = { ...e, mundo: { ...e.mundo, banderas: { duelo_ritual_ganado: true } } };
    const segunda = acabarElDuelo(elegirOpcion(lanzar(otraVez).estado, DUELO, new Dados(1)), 'victoria');
    expect(segunda.estado.jugador.fama).toBe(e.jugador.fama);
    expect(marcasAqui(segunda.estado, e, 'amigos')).toBe(true);
  });

  it('si pierdes el duelo, sigues vivo con 1 PV pero te echan de la aldea', () => {
    const e = enUnaAldea();
    const perdido = acabarElDuelo(elegirOpcion(lanzar(e).estado, DUELO, new Dados(1)), 'derrota');
    expect(perdido.estado.mundo.finPartida).toBeFalsy();
    expect(aldeaOfendida(perdido.estado, e.mundo.posicion)).toBe(true);
  });
});
