import type { Dados } from '../dados/dados';
import { aplicarEfectos } from '../efectos/aplicar-efectos';
import type { Cambio } from '../efectos/cambio';
import type { Estado } from '../estado/estado';
import type { Marca } from '../estado/mundo';
import { mapaDeLaPartida } from '../mapa/donde-estas';
import { mismaCasilla } from '../mapa/hexagonos';
import { casillaEn, type Coordenada } from '../mapa/mapa';
import { rasgoEn } from '../mapa/sitio-actual';
import { esAgua, type Terreno } from '../turno/lugar';
import type { Efecto } from '../tablas/efecto';

// MARCAS DE EVENTO AL ENTRAR (viajar y desembarcar): cada marca de tipo "evento" de esa casilla lanza su
// evento y DESAPARECE; si iba unida a una condición (el mensaje de la botella, E035), la condición se quita
// (si es acumulable, solo una: el mapa misterioso, E024, se gasta de uno en uno).
// Si la marca lleva "rasgoAlDescubrir" (la ciudad perdida, la isla misteriosa), la casilla queda con ese dibujo
// para el resto de la partida. Y si está en el MAR, antes de entrar se AVISTA (avistarAlViajar).
// No toca el estado que recibe.

export interface ResultadoMarcasDeEvento {
  estado: Estado;
  eventos: string[];
  cambios: Cambio[];
}

/** "cuales": solo las marcas que cumplan esto (al subir al barco, las que no se descubren). Sin él, todas. */
export function saltarMarcasDeEvento(estado: Estado, casilla: Coordenada, dados: Dados, cuales: (m: Marca) => boolean = () => true): ResultadoMarcasDeEvento {
  const aqui = estado.mundo.marcas.filter(m => m.tipo === 'evento' && m.evento !== undefined && mismaCasilla(m, casilla) && cuales(m));
  if (aqui.length === 0) return { estado, eventos: [], cambios: [] };

  const descubiertas: Marca[] = aqui.flatMap(m =>
    m.rasgoAlDescubrir !== undefined && rasgoEn(estado, casilla) !== m.rasgoAlDescubrir ? [{ col: casilla.col, fila: casilla.fila, tipo: 'rasgo_cambiado', rasgo: m.rasgoAlDescubrir }] : [],
  );
  const marcas = [...estado.mundo.marcas.filter(m => !aqui.includes(m)), ...descubiertas];
  const sinEllas: Estado = { ...estado, mundo: { ...estado.mundo, marcas } };
  const quitar: Efecto[] = aqui.flatMap(m => (m.condicion !== undefined ? [{ tipo: 'quitar_condicion', condicion: m.condicion, soloUna: true } as Efecto] : []));
  const aplicado = quitar.length > 0 ? aplicarEfectos(sinEllas, quitar, dados) : { estado: sinEllas, cambios: [] };
  return { estado: aplicado.estado, eventos: aqui.map(m => m.evento!), cambios: aplicado.cambios };
}

/**
 * AVISTAR (E024, decidido por el autor el 1-dic): si vas a bordo hacia una casilla de MAR con una marca que lleva
 * "rasgoAlDescubrir" (la ciudad perdida o la isla misteriosa en mitad del océano), no entras: de la bruma surge
 * tierra. La casilla pasa a ser jungla con su dibujo para el resto de la partida y la marca SIGUE ahí: su evento
 * salta cuando desembarcas en ella. Devuelve el estado con la casilla cambiada, o null si no hay nada que avistar.
 * No toca el estado que recibe.
 */
export function avistarAlViajar(estado: Estado, destino: Coordenada, aBordo: boolean): Estado | null {
  if (!aBordo) return null;
  const casilla = casillaEn(mapaDeLaPartida(estado), destino.col, destino.fila);
  if (!casilla || !esAgua(casilla.terreno)) return null;
  const marca = estado.mundo.marcas.find(m => m.tipo === 'evento' && m.rasgoAlDescubrir !== undefined && mismaCasilla(m, destino));
  if (!marca) return null;
  const isla: Marca = { col: destino.col, fila: destino.fila, tipo: 'rasgo_cambiado', rasgo: marca.rasgoAlDescubrir!, terreno: TERRENO_DE_LA_ISLA };
  return { ...estado, mundo: { ...estado.mundo, marcas: [...estado.mundo.marcas, isla] } };
}

/** El terreno de la isla que surge del mar al avistarla (decidido por el autor: jungla normal). */
export const TERRENO_DE_LA_ISLA: Terreno = 'jungla';

/** El evento que cuenta el avistamiento (la ventana "¡Tierra a la vista!"). */
export const EVENTO_DE_AVISTAMIENTO = 'isla_avistada';
