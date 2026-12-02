import type { Estado } from '../estado/estado';
import { esAgua } from '../turno/lugar';
import { obtenerMapa } from './cargar-mapas';
import { distancia, mismaCasilla, vecinas } from './hexagonos';
import { casillaEn, type Casilla, type Coordenada, type Mapa } from './mapa';

// DÓNDE ESTÁS Y DÓNDE ESTÁ EL BARCO (Sprint 9, paso 3).
// La partida guarda mundo.posicion (el jugador) y mundo.posicionBarco (el barco). No hay ningún
// "modo a bordo / a pie": vas a bordo si estás en la misma casilla que el barco. Así nunca puede
// pasar que el juego crea que vas a bordo y el barco esté en otro sitio.

/**
 * Dónde espera el barco al empezar (decidido por el autor el 20-nov): en el agua junto al puerto
 * principal más cercano a la casilla de inicio (en el primer mapa, La Habana), en su primera
 * vecina de agua en el orden N, NE, SE, S, SO, NO. Si ese puerto no tiene agua al lado, null
 * (el revisor de mapas lo trata como error, para que no pase a mitad de una partida).
 * Si dos puertos están a la misma distancia, gana el primero de la lista del mapa.
 */
export function casillaInicialDelBarco(mapa: Mapa): Coordenada | null {
  const cercano = [...mapa.puertosPrincipales].sort((a, b) => distancia(a, mapa.inicio) - distancia(b, mapa.inicio))[0];
  if (!cercano) return null;
  return vecinas(mapa, cercano).find(c => esAgua(casillaEn(mapa, c.col, c.fila)!.terreno)) ?? null;
}

/** true si el jugador está en la casilla del barco (va a bordo); false si va a pie. */
export function vasABordo(estado: Estado): boolean {
  return mismaCasilla(estado.mundo.posicion, estado.mundo.posicionBarco);
}

/**
 * El mapa de la partida, con el TERRENO tal como está ahora: el del JSON, salvo las casillas que una marca
 * "rasgo_cambiado" con "terreno" ha cambiado (E024: la isla que surge del mar es jungla). Una casilla así
 * deja de ser zona de barcos. Los rasgos cambiados NO van aquí: los da rasgoEn (y mapaActual, para dibujar).
 * Casi nunca hay terrenos cambiados (como mucho dos por partida): entonces es el mapa del JSON tal cual.
 */
export function mapaDeLaPartida(estado: Estado): Mapa {
  const mapa = obtenerMapa(estado.mundo.mapaId);
  const cambios = estado.mundo.marcas.filter(m => m.tipo === 'rasgo_cambiado' && m.terreno !== undefined);
  if (cambios.length === 0) return mapa;
  // Mismas casillas cambiadas = el MISMO mapa (el mismo objeto): así la pantalla sabe que no tiene que repintarlo.
  const clave = cambios.map(m => `${m.col},${m.fila}:${m.terreno}`).join('|');
  const guardado = CON_TERRENO_CAMBIADO.get(mapa);
  if (guardado && guardado.clave === clave) return guardado.mapa;
  const terrenoNuevo = new Map<string, Casilla['terreno']>();
  for (const m of cambios) terrenoNuevo.set(`${m.col},${m.fila}`, m.terreno!);
  const casillas = mapa.casillas.map(casilla => {
    const terreno = terrenoNuevo.get(`${casilla.col},${casilla.fila}`);
    if (terreno === undefined) return casilla;
    const { eventosDeBarco: _barcos, ...resto } = casilla;
    return { ...resto, terreno };
  });
  const resultado = { ...mapa, casillas };
  CON_TERRENO_CAMBIADO.set(mapa, { clave, mapa: resultado });
  return resultado;
}

// El último mapa con terrenos cambiados de cada mapa base, con la lista de cambios que lo hizo ("clave").
const CON_TERRENO_CAMBIADO = new WeakMap<Mapa, { clave: string; mapa: Mapa }>();

/** La casilla del mapa en la que está el jugador (terreno, rasgo, nombre...). */
export function casillaActual(estado: Estado): Casilla {
  const { col, fila } = estado.mundo.posicion;
  const casilla = casillaEn(mapaDeLaPartida(estado), col, fila);
  if (!casilla) throw new Error(`casillaActual: la posición ${col},${fila} está fuera del mapa "${estado.mundo.mapaId}"`);
  return casilla;
}
