import type { Dados } from '../dados/dados';

// LA BARAJA (30-nov): 52 cartas francesas, para los minijuegos de cartas (Mayor o menor, en la guarida y
// en la taberna clandestina). Cada carta es un id "palo_rango" ("hearts_Q"), el mismo nombre que su
// dibujo en public/cartas/ (hearts_Q.webp). Se barajan con los dados con semilla, nunca con Math.random.

export const PALOS = ['clubs', 'diamonds', 'hearts', 'spades'] as const;
export const RANGOS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'] as const;
export type Palo = (typeof PALOS)[number];
export type Rango = (typeof RANGOS)[number];

/** Las 52 cartas, ordenadas por palo y rango. */
export const CARTAS: readonly string[] = PALOS.flatMap(palo => RANGOS.map(rango => `${palo}_${rango}`));

export function esCarta(id: string): boolean {
  return CARTAS.includes(id);
}

export function paloDe(carta: string): Palo {
  return carta.split('_')[0] as Palo;
}

export function rangoDe(carta: string): Rango {
  return carta.split('_')[1] as Rango;
}

/** Lo que vale una carta para compararla: del 2 al 10, J 11, Q 12, K 13 y el As, la más alta, 14. */
export function valorDeCarta(carta: string): number {
  if (!esCarta(carta)) throw new Error(`valorDeCarta: "${carta}" no es una carta`);
  return RANGOS.indexOf(rangoDe(carta)) + 2;
}

/** Una baraja entera, barajada (Fisher-Yates con los dados de la partida). */
export function barajar(dados: Dados): string[] {
  const mazo = [...CARTAS];
  for (let i = mazo.length - 1; i > 0; i--) {
    const j = dados.entero(0, i);
    [mazo[i], mazo[j]] = [mazo[j], mazo[i]];
  }
  return mazo;
}
