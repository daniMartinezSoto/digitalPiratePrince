import type { Sitio } from '../acciones/accion';
import { accionesDisponibles } from '../acciones/acciones-disponibles';
import { Dados } from '../dados/dados';
import type { Estado } from '../estado/estado';
import type { MesaDeCartas } from '../estado/mundo';
import { crearPartida } from '../partida/crear-partida';
import {
  apostarALasCartas,
  elegirMayorOMenor,
  fijarProximaCartaDeLaMesa,
  levantarseDeLasCartas,
  plantarseALasCartas,
  sentarseALasCartas,
} from '../guarida/cartas';
import { barajar, CARTAS, valorDeCarta } from './baraja';
import { adivinar, empezarMano, fijarProximaCarta, gananciaAlPlantarse, nuevaMesaDeCartas, plantarse } from './mayor-o-menor';

// LAS CARTAS (30-nov): la baraja, Mayor o menor y la acción "Jugar a las cartas" de la guarida.
const EN_GUARIDA: Sitio = { lugar: 'guarida', hex: { col: 15, fila: 3 } };

/** Una mesa con estas cartas arriba del mazo, en este orden (el resto, la baraja barajada). */
function mesaCon(...arriba: string[]): MesaDeCartas {
  let mesa = nuevaMesaDeCartas(new Dados(1));
  for (const carta of [...arriba].reverse()) mesa = fijarProximaCarta(mesa, carta);
  return mesa;
}

function enLaMesa(oro = 100, ...arriba: string[]): Estado {
  const { estado } = crearPartida(1, 'Prueba');
  const base: Estado = { ...estado, jugador: { ...estado.jugador, oro, seguidores: [] }, mundo: { ...estado.mundo, fase: 'accion' } };
  let sentado = sentarseALasCartas(base, EN_GUARIDA, new Dados(1)).estado;
  for (const carta of [...arriba].reverse()) sentado = fijarProximaCartaDeLaMesa(sentado, carta).estado;
  return sentado;
}

describe('la baraja', () => {
  it('52 cartas distintas; del 2 al 10, J 11, Q 12, K 13 y el As 14', () => {
    expect(new Set(CARTAS).size).toBe(52);
    expect([valorDeCarta('clubs_2'), valorDeCarta('hearts_10'), valorDeCarta('spades_J'), valorDeCarta('diamonds_K'), valorDeCarta('hearts_A')]).toEqual([2, 10, 11, 13, 14]);
  });

  it('barajar: las mismas 52 en otro orden, y con la misma semilla, el mismo orden', () => {
    const mazo = barajar(new Dados(7));
    expect([...mazo].sort()).toEqual([...CARTAS].sort());
    expect(mazo).not.toEqual(CARTAS);
    expect(barajar(new Dados(7))).toEqual(mazo);
  });
});

describe('Mayor o menor (las reglas)', () => {
  it('empezar la mano: sale la primera carta y el mazo tiene una menos', () => {
    const mesa = empezarMano(mesaCon('hearts_7'), 10, new Dados(1));
    expect(mesa.mano).toEqual({ apostado: 10, carta: 'hearts_7', aciertos: 0 });
    expect(mesa.mazo).toHaveLength(51);
  });

  it('acertar: sigue la mano con la carta nueva y un acierto más; fallar: pierdes lo apostado', () => {
    const mesa = empezarMano(mesaCon('hearts_7', 'clubs_K'), 10, new Dados(1));
    const bien = adivinar(mesa, 'mayor', new Dados(1));
    expect(bien.jugada).toEqual({ anterior: 'hearts_7', nueva: 'clubs_K', eleccion: 'mayor', resultado: 'acierto' });
    expect(bien.mesa.mano).toEqual({ apostado: 10, carta: 'clubs_K', aciertos: 1 });
    expect(bien.ganancia).toBe(0);

    const mal = adivinar(mesa, 'menor', new Dados(1));
    expect(mal.jugada.resultado).toBe('fallo');
    expect(mal.ganancia).toBe(-10);
    expect(mal.mesa.mano).toBeNull();
    expect(mal.terminada).toBe(true);
  });

  it('una carta igual es empate: pasa a ser la de referencia y no se pierde nada', () => {
    const r = adivinar(empezarMano(mesaCon('hearts_7', 'spades_7'), 10, new Dados(1)), 'mayor', new Dados(1));
    expect(r.jugada.resultado).toBe('empate');
    expect(r.mesa.mano).toEqual({ apostado: 10, carta: 'spades_7', aciertos: 0 });
    expect(r.ganancia).toBe(0);
  });

  it('el As es la más alta', () => {
    const r = adivinar(empezarMano(mesaCon('hearts_K', 'clubs_A'), 10, new Dados(1)), 'mayor', new Dados(1));
    expect(r.jugada.resultado).toBe('acierto');
  });

  it('plantarse: el bote se dobla con cada acierto (+10, +30, +70 con 10 apostados)', () => {
    expect([1, 2, 3].map(a => gananciaAlPlantarse(10, a))).toEqual([10, 30, 70]);
    const uno = adivinar(empezarMano(mesaCon('hearts_2', 'clubs_5'), 10, new Dados(1)), 'mayor', new Dados(1)).mesa;
    expect(plantarse(uno)).toEqual({ mesa: { ...uno, mano: null }, ganancia: 10 });
  });

  it('sin ningún acierto no se puede plantar', () => {
    expect(() => plantarse(empezarMano(mesaCon('hearts_7'), 10, new Dados(1)))).toThrow();
  });

  it('al 3.er acierto cobra solo y la mano termina', () => {
    let mesa = empezarMano(mesaCon('hearts_2', 'clubs_4', 'spades_6', 'diamonds_9'), 10, new Dados(1));
    mesa = adivinar(mesa, 'mayor', new Dados(1)).mesa;
    mesa = adivinar(mesa, 'mayor', new Dados(1)).mesa;
    const tercero = adivinar(mesa, 'mayor', new Dados(1));
    expect(tercero.ganancia).toBe(70);
    expect(tercero.terminada).toBe(true);
    expect(tercero.mesa.mano).toBeNull();
  });

  it('con pocas cartas en el mazo, al empezar la mano se baraja otra entera', () => {
    const casiVacia: MesaDeCartas = { tipo: 'cartas', mazo: ['hearts_2', 'hearts_3'], mano: null };
    expect(empezarMano(casiVacia, 10, new Dados(1)).mazo).toHaveLength(51);
  });
});

describe('Jugar a las cartas (acción de la guarida)', () => {
  it('solo en guaridas y con algo de oro', () => {
    const { estado } = crearPartida(1, 'Prueba');
    const enAccion: Estado = { ...estado, mundo: { ...estado.mundo, fase: 'accion' } };
    expect(accionesDisponibles(enAccion, { lugar: 'puerto' }).find(a => a.accion === 'jugar_a_las_cartas')).toEqual({ accion: 'jugar_a_las_cartas', disponible: false, motivo: 'solo_guarida' });
    const sinOro = { ...enAccion, jugador: { ...enAccion.jugador, oro: 0 } };
    expect(accionesDisponibles(sinOro, EN_GUARIDA).find(a => a.accion === 'jugar_a_las_cartas')).toEqual({ accion: 'jugar_a_las_cartas', disponible: false, motivo: 'sin_oro' });
    expect(accionesDisponibles(enAccion, EN_GUARIDA).find(a => a.accion === 'jugar_a_las_cartas')?.disponible).toBe(true);
  });

  it('sentarse: mesa nueva con la baraja entera; sigue en la fase de acción', () => {
    const estado = enLaMesa();
    expect(estado.mundo.accionEnCurso).toMatchObject({ tipo: 'cartas', mano: null });
    expect((estado.mundo.accionEnCurso as MesaDeCartas).mazo).toHaveLength(52);
    expect(estado.mundo.fase).toBe('accion');
  });

  it('una mano entera: apostar 25, acertar dos veces y plantarse = +75', () => {
    let r = apostarALasCartas(enLaMesa(100, 'hearts_3', 'clubs_8', 'spades_2'), 25, new Dados(1));
    expect(r.estado.jugador.oro).toBe(100);
    r = elegirMayorOMenor(r.estado, 'mayor', new Dados(1));
    r = elegirMayorOMenor(r.estado, 'menor', new Dados(1));
    expect(r.jugada?.resultado).toBe('acierto');
    r = plantarseALasCartas(r.estado, new Dados(1));
    expect(r.ganancia).toBe(75);
    expect(r.estado.jugador.oro).toBe(175);
  });

  it('fallar: se pierde lo apostado ("todo" = todo el oro)', () => {
    const r = elegirMayorOMenor(apostarALasCartas(enLaMesa(40, 'hearts_9', 'clubs_10'), 'todo', new Dados(1)).estado, 'menor', new Dados(1));
    expect(r.ganancia).toBe(-40);
    expect(r.estado.jugador.oro).toBe(0);
  });

  it('no se puede levantar con una mano a medias; sin ella, se levanta y toca comer', () => {
    const conMano = apostarALasCartas(enLaMesa(), 10, new Dados(1)).estado;
    expect(() => levantarseDeLasCartas(conMano, new Dados(1))).toThrow();
    const levantado = levantarseDeLasCartas(enLaMesa(), new Dados(1)).estado;
    expect(levantado.mundo.accionEnCurso).toBeNull();
    expect(levantado.mundo.fase).toBe('comida');
  });

  it('sin oro para la apuesta, no deja', () => {
    expect(() => apostarALasCartas(enLaMesa(20), 25, new Dados(1))).toThrow();
  });
});
