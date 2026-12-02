import type { Dados } from '../dados/dados';

// TRAMPA "MAPAS CERCA": SOLO PARA LA PANTALLA DE PRUEBAS (1-dic).
//
// El mapa misterioso (E024) pone su icono a 3-6 casillas: demasiado lejos para probar sus destinos una y otra
// vez. Con esta trampa encendida, cae a 2-3 casillas (respetando lo demás: sin rasgo, la isla en mar abierto...).
// Como la trampa de las tiradas ocultas, va pegada a los dados de la partida mientras dura UN botón
// (ponerMapasCerca / quitarMapasCerca, lo hace Jugar.hacer): no se guarda y en el juego no existe.

export const DISTANCIA_DE_PRUEBA: readonly [number, number] = [2, 3];

const CERCA = new WeakSet<Dados>();

/** La pantalla de pruebas, antes de un botón: los mapas que salgan caerán cerca. */
export function ponerMapasCerca(dados: Dados): void {
  CERCA.add(dados);
}

/** La pantalla de pruebas, al acabar el botón. */
export function quitarMapasCerca(dados: Dados): void {
  CERCA.delete(dados);
}

/** aplicarEfectos, al poner la cita de un mapa: ¿está encendida la trampa? */
export function mapasCerca(dados: Dados): boolean {
  return CERCA.has(dados);
}
