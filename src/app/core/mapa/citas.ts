import type { LugarDeCita } from '../catalogos/condicion';
import type { Estado } from '../estado/estado';
import { mapaDeLaPartida } from './donde-estas';
import { mismaCasilla } from './hexagonos';
import type { Coordenada } from './mapa';
import { aldeaOfendida, casillaBloqueada, rasgoEn } from './sitio-actual';

// CITAS (E035, 27-nov): dónde puede caer la cita de un mensaje (la aldea del nativo, el naufragio, el puerto
// de la hija del gobernador). Solo consulta: quien pone la marca es aplicarEfectos, al ponerse la condición.

/**
 * Las casillas de ese tipo (con los rasgos tal como están ahora: una aldea nueva cuenta) donde puede caer
 * una cita: nunca donde estás, ni una bloqueada, ni una aldea que te ha echado, ni una que ya tenga otra
 * marca de evento (para que no se tapen dos citas).
 */
export function casillasParaCita(estado: Estado, lugar: LugarDeCita): Coordenada[] {
  const { posicion, marcas } = estado.mundo;
  return mapaDeLaPartida(estado)
    .casillas.filter(
      c =>
        rasgoEn(estado, c) === lugar &&
        !mismaCasilla(c, posicion) &&
        !casillaBloqueada(estado, c) &&
        !aldeaOfendida(estado, c) &&
        !marcas.some(m => m.tipo === 'evento' && mismaCasilla(m, c)),
    )
    .map(c => ({ col: c.col, fila: c.fila }));
}
