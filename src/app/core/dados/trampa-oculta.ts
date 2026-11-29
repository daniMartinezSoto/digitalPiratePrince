import type { Dados } from './dados';

// TRAMPA DE LAS TIRADAS OCULTAS: SOLO PARA LA PANTALLA DE PRUEBAS (29-nov).
//
// La trampa "fijar la próxima tirada" se gastaba al pulsar un botón de tirar. Pero algunas tiradas
// no tienen botón: se tiran solas, a escondidas (qué barco sale en E008, la resaca de la fiesta...).
// Para poder probarlas, la pantalla deja aquí apuntados los números fijados mientras dura UN botón
// (ponerTrampaOculta) y los recoge al acabar (quitarTrampaOculta). Cada tirada oculta que sale por el
// camino gasta el primero que quede (gastarTrampaOculta) y saca ese número. Puede ser una lista: el barco
// pirata tira dos seguidas (qué barco, 2d6, y si es neutral u hostil, 1d6): [10, 5] = barco pirata hostil.
//
// Va pegado a los dados de la partida (no al estado): no se guarda y en el juego no existe.

const TRAMPAS = new WeakMap<Dados, { numeros: number[]; usada: boolean }>();

/** La pantalla de pruebas, antes de un botón: las próximas tiradas ocultas sacarán estos números, en orden. */
export function ponerTrampaOculta(dados: Dados, numeros: number | readonly number[]): void {
  TRAMPAS.set(dados, { numeros: typeof numeros === 'number' ? [numeros] : [...numeros], usada: false });
}

/** La pantalla de pruebas, al acabar el botón: la quita y dice si alguna tirada oculta usó algún número. */
export function quitarTrampaOculta(dados: Dados): boolean {
  const trampa = TRAMPAS.get(dados);
  TRAMPAS.delete(dados);
  return trampa?.usada ?? false;
}

/**
 * El motor, en una tirada oculta: el primer número fijado que quede (y se gasta) o null si no hay.
 * Solo si cabe en el dado (de "min" a "max"): si no cabe, se queda para la siguiente.
 */
export function gastarTrampaOculta(dados: Dados, min: number, max: number): number | null {
  const trampa = TRAMPAS.get(dados);
  const numero = trampa?.numeros[0];
  if (!trampa || numero === undefined || numero < min || numero > max) return null;
  trampa.numeros.shift();
  trampa.usada = true;
  return numero;
}
