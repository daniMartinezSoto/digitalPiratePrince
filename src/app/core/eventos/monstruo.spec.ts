import { Dados } from '../dados/dados';
import type { Estado } from '../estado/estado';
import { crearPartida } from '../partida/crear-partida';
import type { ResultadoMotor } from './motor';
import { cerrarCombateDelEvento, continuarEvento, empezarCombateDelEvento, lanzarEventos, tirarDadosDelEvento, vistaDelEvento } from './motor';

// Monstruo marino (E026), decidido por el autor el 26-nov:
//   1: −2d6 de tripulación · 2: −1d6 (resultados fijos, sin volver a tirar) · 3-5: combate contra un tentáculo
//   (sin huida: estás en el barco) · 6: no pasa nada. Tras cada tentáculo, 1d6: con 1-2 sale otro (sin límite).
//   +1 de fama al final, cuando el monstruo huye, si has cortado dos o más (una vez). El pirata experto no da nada aquí (ya ayuda bastante en combate).

function estadoInicial(): Estado {
  const { estado } = crearPartida(1, 'Prueba');
  return { ...estado, jugador: { ...estado.jugador, tripulacion: 30, fama: 0, seguidores: [], inventario: [], condiciones: [] }, mundo: { ...estado.mundo, fase: 'accion' } };
}

const vista = (r: ResultadoMotor) => vistaDelEvento(r.estado)!;
const tirar = (r: ResultadoMotor, resultado: number) => tirarDadosDelEvento(r.estado, new Dados(1), { resultadoTrucado: resultado });

/** Gana el combate en curso: todos los tentáculos caídos. */
function ganar(r: ResultadoMotor): ResultadoMotor {
  expect(vista(r).modo).toBe('combate');
  const enCombate = empezarCombateDelEvento(r.estado, new Dados(1)).estado;
  const combate = enCombate.mundo.combate!;
  const ganado: Estado = { ...enCombate, mundo: { ...enCombate.mundo, combate: { ...combate, resultado: 'victoria', enemigos: combate.enemigos.map(e => ({ ...e, resistencia: 0 })) } } };
  return cerrarCombateDelEvento(ganado, new Dados(1));
}

function hastaElFinal(r: ResultadoMotor): ResultadoMotor {
  for (let i = 0; i < 10 && !r.terminado; i++) {
    expect(vista(r).modo).toBe('continuar');
    r = continuarEvento(r.estado, new Dados(1));
  }
  expect(r.terminado).toBe(true);
  return r;
}

const lanzar = () => lanzarEventos(estadoInicial(), ['monstruo'], new Dados(1));

describe('monstruo marino (E026)', () => {
  it('empieza con la tirada', () => {
    expect(vista(lanzar()).modo).toBe('tirada');
    expect(vista(lanzar()).tirada!.boton).toBe('Agarrarse a la borda');
  });

  it('1: −2d6 de tripulación y se acaba (no se vuelve a tirar)', () => {
    const r = hastaElFinal(tirar(lanzar(), 1));
    expect(r.estado.jugador.tripulacion).toBeGreaterThanOrEqual(18);
    expect(r.estado.jugador.tripulacion).toBeLessThanOrEqual(28);
  });

  it('2: −1d6 de tripulación y se acaba (no se vuelve a tirar)', () => {
    const r = hastaElFinal(tirar(lanzar(), 2));
    expect(r.estado.jugador.tripulacion).toBeGreaterThanOrEqual(24);
    expect(r.estado.jugador.tripulacion).toBeLessThanOrEqual(29);
  });

  it('6: no pasa nada', () => {
    const r = hastaElFinal(tirar(lanzar(), 6));
    expect(r.estado.jugador).toEqual(estadoInicial().jugador);
  });

  it.each([3, 4, 5])('%i: combate contra un tentáculo, sin huida', resultado => {
    const r = tirar(lanzar(), resultado);
    expect(vista(r).modo).toBe('combate');
    const enCombate = empezarCombateDelEvento(r.estado, new Dados(1)).estado;
    expect(enCombate.mundo.combate!.enemigos.map(e => e.tipo)).toEqual(['tentaculo']);
    expect(enCombate.mundo.combate!.puedeHuir).toBe(false);
  });

  it('un solo tentáculo y el monstruo huye: sin fama', () => {
    const r = hastaElFinal(tirar(ganar(tirar(lanzar(), 3)), 4));
    expect(r.estado.jugador.fama).toBe(0);
  });

  it('con 1-2 sale otro; tras el segundo, la fama llega al final, cuando el monstruo huye', () => {
    let r = ganar(tirar(lanzar(), 3));
    expect(vista(r).tirada!.boton).toBe('¿Se ha ido?');
    r = ganar(tirar(r, 2));
    expect(r.estado.jugador.fama).toBe(0);
    r = hastaElFinal(tirar(r, 5));
    expect(r.estado.jugador.fama).toBe(1);
  });

  it('pueden salir más de dos, pero la fama es solo una vez', () => {
    let r = ganar(tirar(lanzar(), 3));
    r = ganar(tirar(r, 1));
    r = ganar(tirar(r, 1));
    r = ganar(tirar(r, 2));
    expect(r.estado.jugador.fama).toBe(0);
    r = hastaElFinal(tirar(r, 6));
    expect(r.estado.jugador.fama).toBe(1);
  });
});
