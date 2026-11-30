import type { Dados } from '../dados/dados';
import type { EleccionMayorOMenor, JugadaDeMayorOMenor, MesaDeCartas } from '../estado/mundo';
import { barajar, esCarta, valorDeCarta } from './baraja';

// MAYOR O MENOR (30-nov, decidido por el autor para estrenar las cartas). Solo las reglas, sobre la mesa
// (sin oro ni partida): quien la usa (la guarida, la taberna) cobra o paga lo que diga "ganancia".
//   1. Se apuesta y sale una carta boca arriba.
//   2. El jugador dice si la siguiente será MAYOR o MENOR (el As es la más alta).
//      - Acierta: el bote se dobla. Puede plantarse (cobra) o seguir, hasta 3 aciertos (al 3.º cobra solo).
//        Con 10 apostados: plantarse tras 1 acierto = +10; tras 2 = +30; tras 3 = +70.
//      - Falla: pierde lo apostado.
//      - Sale una carta igual: empate; esa pasa a ser la de referencia y vuelve a elegir, sin perder nada.
//   3. Se puede jugar otra mano o levantarse.
// El mazo se guarda en la mesa (una recarga a mitad de mano no cambia nada) y se baraja otro cuando quedan pocas.

export const ACIERTOS_MAXIMOS = 3;
const MINIMO_PARA_EMPEZAR_MANO = 10;

/** Una mesa recién montada: baraja nueva y ninguna mano en juego. */
export function nuevaMesaDeCartas(dados: Dados): MesaDeCartas {
  return { tipo: 'cartas', mazo: barajar(dados), mano: null };
}

/** Lo que se cobra al plantarse con esos aciertos: el bote (apostado × 2^aciertos) menos lo apostado. */
export function gananciaAlPlantarse(apostado: number, aciertos: number): number {
  return apostado * (2 ** aciertos - 1);
}

/** Saca la primera carta del mazo (si se acabara, baraja otra). */
function robar(mesa: MesaDeCartas, dados: Dados): { carta: string; mazo: string[] } {
  const mazo = mesa.mazo.length > 0 ? mesa.mazo : barajar(dados);
  return { carta: mazo[0], mazo: mazo.slice(1) };
}

/** Empieza una mano con esa apuesta: sale la primera carta boca arriba. */
export function empezarMano(mesa: MesaDeCartas, apostado: number, dados: Dados): MesaDeCartas {
  if (mesa.mano) throw new Error('empezarMano: ya hay una mano en juego');
  if (!Number.isInteger(apostado) || apostado < 1) throw new Error(`empezarMano: apuesta no válida (${apostado})`);
  const conCartas = mesa.mazo.length < MINIMO_PARA_EMPEZAR_MANO ? { ...mesa, mazo: barajar(dados) } : mesa;
  const { carta, mazo } = robar(conCartas, dados);
  return { tipo: 'cartas', mazo, mano: { apostado, carta, aciertos: 0 } };
}

export interface ResultadoDeJugada {
  mesa: MesaDeCartas;
  jugada: JugadaDeMayorOMenor;
  // El oro que gana (+) o pierde (−) el jugador ahora mismo. 0 = la mano sigue (acierto o empate).
  ganancia: number;
  // true = la mano ha terminado (falló, o cobró solo al llegar al 3.er acierto).
  terminada: boolean;
}

/**
 * Dice "mayor" o "menor" y sale la siguiente carta. empateGana = una carta igual cuenta como acierto
 * (el kit de tahúr, con su baraja marcada; 30-nov).
 */
export function adivinar(mesa: MesaDeCartas, eleccion: EleccionMayorOMenor, dados: Dados, empateGana = false): ResultadoDeJugada {
  const mano = mesa.mano;
  if (!mano) throw new Error('adivinar: no hay ninguna mano en juego');
  const { carta: nueva, mazo } = robar(mesa, dados);
  const antes = valorDeCarta(mano.carta);
  const despues = valorDeCarta(nueva);
  const resultado = despues === antes ? (empateGana ? 'acierto' : 'empate') : (despues > antes) === (eleccion === 'mayor') ? 'acierto' : 'fallo';
  const jugada: JugadaDeMayorOMenor = { anterior: mano.carta, nueva, eleccion, resultado };

  if (resultado === 'fallo') {
    return { mesa: { tipo: 'cartas', mazo, mano: null, ultima: jugada }, jugada, ganancia: -mano.apostado, terminada: true };
  }
  const aciertos = mano.aciertos + (resultado === 'acierto' ? 1 : 0);
  if (aciertos >= ACIERTOS_MAXIMOS) {
    return { mesa: { tipo: 'cartas', mazo, mano: null, ultima: jugada }, jugada, ganancia: gananciaAlPlantarse(mano.apostado, aciertos), terminada: true };
  }
  return { mesa: { tipo: 'cartas', mazo, mano: { ...mano, carta: nueva, aciertos }, ultima: jugada }, jugada, ganancia: 0, terminada: false };
}

/** Se planta (con al menos un acierto) y cobra el bote. */
export function plantarse(mesa: MesaDeCartas): { mesa: MesaDeCartas; ganancia: number } {
  const mano = mesa.mano;
  if (!mano) throw new Error('plantarse: no hay ninguna mano en juego');
  if (mano.aciertos === 0) throw new Error('plantarse: hace falta al menos un acierto');
  return { mesa: { ...mesa, mano: null }, ganancia: gananciaAlPlantarse(mano.apostado, mano.aciertos) };
}

/** PANTALLA DE PRUEBAS: esa carta será la próxima en salir (la saca de donde esté en el mazo). */
export function fijarProximaCarta(mesa: MesaDeCartas, carta: string): MesaDeCartas {
  if (!esCarta(carta)) throw new Error(`fijarProximaCarta: "${carta}" no es una carta`);
  return { ...mesa, mazo: [carta, ...mesa.mazo.filter(c => c !== carta)] };
}
