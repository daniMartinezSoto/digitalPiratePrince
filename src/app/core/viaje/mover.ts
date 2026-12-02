import type { Dados } from '../dados/dados';
import type { Cambio } from '../efectos/cambio';
import type { Estado } from '../estado/estado';
import { mapaDeLaPartida, vasABordo } from '../mapa/donde-estas';
import { avanzar, dentroDelMapa, DIRECCIONES, distancia, mismaCasilla, vecinaAlAzar, vecinaEn, type Direccion } from '../mapa/hexagonos';
import type { Casilla, Coordenada } from '../mapa/mapa';
import { casillaBloqueada, sitioEn } from '../mapa/sitio-actual';
import { esAgua } from '../turno/lugar';
import { llegar } from './llegar';
import { avistarAlViajar, EVENTO_DE_AVISTAMIENTO, saltarMarcasDeEvento } from './marcas-de-evento';

// LO QUE TE MUEVE SIN QUE ELIJAS (Sprint 9, paso 7). No es viajar: no gasta la acción, no cambia
// la fase del día y no tira el evento de viaje. Pero llegar a una casilla es llegar (llegar.ts): el
// escorbuto se cura al tocar tierra, un puerto principal queda visitado, puede ser la victoria...
// Lo usan:
//   - echarAVecinaAlAzar: te echan de la aldea al dormir (descansar), y más adelante el tabú sagrado
//     y la guarida hostil (eventos del Sprint 10). Solo a TIERRA (decidido por el autor el 20-nov).
//   - desviar: los movimientos forzados de los eventos (vientos fuertes E009, tierra E028...).
//   - moverA: el movimiento en sí, para cualquier evento que mande a una casilla concreta.

export interface ResultadoMovimiento {
  estado: Estado;
  cambios: Cambio[];
  eventos: string[];
  puertoNuevo: boolean;
  /** Dónde ha acabado (null si no había ninguna casilla a la que ir y no se ha movido). */
  destino: Coordenada | null;
}

const sinMoverse = (estado: Estado): ResultadoMovimiento => ({ estado, cambios: [], eventos: [], puertoNuevo: false, destino: null });

/**
 * Mueve al jugador a esa casilla (y al barco con él si va a bordo) y aplica la llegada. Si cae fuera
 * del mapa o en una casilla bloqueada, error: quien llama elige una casilla válida.
 */
export function moverA(estado: Estado, destino: Coordenada, dados: Dados): ResultadoMovimiento {
  const mapa = mapaDeLaPartida(estado);
  if (!dentroDelMapa(mapa, destino)) throw new Error(`moverA: ${destino.col},${destino.fila} está fuera del mapa`);
  if (casillaBloqueada(estado, destino)) throw new Error(`moverA: ${destino.col},${destino.fila} está bloqueada`);
  const aBordo = vasABordo(estado);
  const casilla = { col: destino.col, fila: destino.fila };
  const movido: Estado = {
    ...estado,
    mundo: { ...estado.mundo, posicion: casilla, ...(aBordo ? { posicionBarco: { ...casilla } } : {}) },
  };
  const sitio = sitioEn(movido, casilla, aBordo);
  const llegada = llegar(movido, { lugar: sitio.lugar, rasgo: sitio.rasgo, puertoPrincipal: sitio.puertoPrincipal }, dados);
  // Llegar es llegar: si en la casilla hay un mapa misterioso o una cita, salta (1-dic; antes no saltaba).
  if (llegada.estado.mundo.finPartida) {
    return { estado: llegada.estado, cambios: llegada.cambios, eventos: llegada.eventos, puertoNuevo: llegada.puertoNuevo, destino: casilla };
  }
  const marcadas = saltarMarcasDeEvento(llegada.estado, casilla, dados);
  return {
    estado: marcadas.estado,
    cambios: [...llegada.cambios, ...marcadas.cambios],
    eventos: [...llegada.eventos, ...marcadas.eventos],
    puertoNuevo: llegada.puertoNuevo,
    destino: casilla,
  };
}

/**
 * Te echan a una casilla de TIERRA vecina al azar que no esté bloqueada (la aldea de la que te echan
 * ya lo está). Gasta un número si hay varias opciones. Si no hay ninguna, te quedas donde estás.
 * Solo a pie (a bordo no tiene sentido: no se mueve nada).
 */
export function echarAVecinaAlAzar(estado: Estado, dados: Dados): ResultadoMovimiento {
  if (vasABordo(estado)) return sinMoverse(estado);
  const mapa = mapaDeLaPartida(estado);
  const destino = vecinaAlAzar(mapa, estado.mundo.posicion, dados, (c: Casilla) => !esAgua(c.terreno) && !casillaBloqueada(estado, c));
  return destino ? moverA(estado, destino, dados) : sinMoverse(estado);
}

/**
 * Un movimiento forzado en línea recta: `pasos` casillas en una dirección (del libro: 1 SE, 2 S...).
 * A bordo solo por agua y a pie solo por tierra, sin entrar en casillas bloqueadas: se para antes
 * de la primera que no valga y, si se sale del mapa, en la última casilla válida antes del borde.
 * Si no puede dar ni un paso, no se mueve.
 */
export function desviar(estado: Estado, direccion: Direccion, pasos: number, dados: Dados): ResultadoMovimiento {
  const mapa = mapaDeLaPartida(estado);
  const aBordo = vasABordo(estado);
  const desde = estado.mundo.posicion;
  // Una isla o ciudad por descubrir en el mar (E024) cuenta como tierra: el barco se para antes.
  const hayIsla = (c: Coordenada) => avistarAlViajar(estado, c, aBordo) !== null;
  const destino = avanzar(mapa, desde, direccion, pasos, c => esAgua(c.terreno) === aBordo && !casillaBloqueada(estado, c) && !hayIsla(c));
  const movido = mismaCasilla(destino, desde) ? sinMoverse(estado) : moverA(estado, destino, dados);

  // Si se ha parado antes de tiempo justo delante de la isla, se avista (como al viajar, 1-dic).
  const delante = vecinaEn(destino, direccion);
  if (distancia(desde, destino) < pasos && dentroDelMapa(mapa, delante) && hayIsla(delante) && !movido.estado.mundo.finPartida) {
    const avistado = avistarAlViajar(movido.estado, delante, aBordo);
    if (avistado) return { ...movido, estado: avistado, eventos: [...movido.eventos, EVENTO_DE_AVISTAMIENTO], destino: movido.destino };
  }
  // No ha podido dar ni un paso (la costa o el borde en esa dirección): se cuenta, para que no parezca que no pasa nada.
  if (movido.destino === null) return { ...movido, cambios: [{ tipo: 'desvio_bloqueado', aBordo }] };
  return movido;
}

/** Una dirección en la que se puede avanzar (elegir dirección, E010): adónde llegas y, si la hay, la isla que avistas. */
export interface DireccionPosible {
  direccion: Direccion;
  destino: Coordenada;
  isla?: Coordenada;
}

/**
 * ELEGIR DIRECCIÓN (E010, decidido por el autor el 1-dic): las direcciones, de las seis, en las que se pueden
 * avanzar las `pasos` casillas ENTERAS en línea recta (a bordo por agua, a pie por tierra, sin bloqueadas ni
 * salirse del mapa). Una isla o ciudad por descubrir en el camino (E024) también vale: el barco se para
 * pegado a ella y la avista. Solo consulta; el movimiento lo hace desviar.
 */
export function direccionesParaAvanzar(estado: Estado, pasos: number): DireccionPosible[] {
  const mapa = mapaDeLaPartida(estado);
  const aBordo = vasABordo(estado);
  const desde = estado.mundo.posicion;
  const hayIsla = (c: Coordenada) => avistarAlViajar(estado, c, aBordo) !== null;
  const posibles: DireccionPosible[] = [];
  for (const direccion of DIRECCIONES) {
    const destino = avanzar(mapa, desde, direccion, pasos, c => esAgua(c.terreno) === aBordo && !casillaBloqueada(estado, c) && !hayIsla(c));
    if (distancia(desde, destino) === pasos) {
      posibles.push({ direccion, destino });
      continue;
    }
    const delante = vecinaEn(destino, direccion);
    if (dentroDelMapa(mapa, delante) && hayIsla(delante)) posibles.push({ direccion, destino, isla: delante });
  }
  return posibles;
}
