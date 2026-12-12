import type { LugarDeCita } from '../catalogos/condicion';
import type { Estado } from '../estado/estado';
import { mapaDeLaPartida } from './donde-estas';
import { esAgua } from '../turno/lugar';
import { distancia, mismaCasilla, vecinas } from './hexagonos';
import { casillaEn, type Coordenada, type Mapa } from './mapa';
import { NOMBRES_DE_PUERTOS } from './leer-wxx';
import { aldeaOfendida, casillaBloqueada, rasgoEn } from './sitio-actual';

// CITAS (E035, 27-nov): dónde puede caer la cita de un mensaje (la aldea del nativo, el naufragio, el puerto
// de la hija del gobernador) y la del mapa misterioso (E024, "lejos"). Solo consulta: quien pone la marca es
// aplicarEfectos, al ponerse la condición.

/**
 * Las casillas de ese tipo (con los rasgos tal como están ahora: una aldea nueva cuenta) donde puede caer
 * una cita: nunca donde estás ni donde está tu barco, ni una bloqueada, ni una aldea que te ha echado, ni una que ya tenga otra
 * marca de evento (para que no se tapen dos citas).
 * "lejos" (E024): cualquier casilla, de tierra o de mar, entre distancia[0] y distancia[1] casillas de ti, SIN
 * ningún rasgo (ni puerto, ni aldea, ni guarida, naufragio, ruinas, monasterio...). Si a esa distancia no queda
 * ninguna libre, valen las más cercanas por fuera de esa distancia que cumplan lo demás.
 * "marAbierto" (la isla misteriosa, decidido por el autor el 1-dic: es una isla): solo casillas de agua con sus 6
 * vecinas dentro del mapa y de agua, para que no quede pegada a la costa: si a esa distancia no hay, el mar abierto
 * más cercano; y si en todo el mapa no hay ninguno, la lista sale vacía (quien pone la cita la olvida).
 * "sinCosta" (la ciudad perdida, 7-dic): tierra, o agua en mar abierto; nunca agua pegada a la costa, que al
 * descubrirla se vuelve tierra y podría cerrar un paso estrecho.
 */
export function casillasParaCita(estado: Estado, lugar: LugarDeCita, distanciaEntre?: readonly [number, number], donde: 'cualquiera' | 'marAbierto' | 'sinCosta' = 'cualquiera'): Coordenada[] {
  const { posicion, posicionBarco, marcas } = estado.mundo;
  // Tampoco bajo tu barco (1-dic): si no, no saltaría hasta que lo movieras y volvieras.
  const libre = (c: Coordenada) => !mismaCasilla(c, posicion) && !mismaCasilla(c, posicionBarco) && !casillaBloqueada(estado, c) && !marcas.some(m => m.tipo === 'evento' && mismaCasilla(m, c));
  const mapa = mapaDeLaPartida(estado);
  const casillas = mapa.casillas.map(c => ({ col: c.col, fila: c.fila }));
  if (lugar === 'lejos') {
    const [minima, maxima] = distanciaEntre ?? [1, Infinity];
    const sinRasgo = casillas.filter(c => libre(c) && rasgoEn(estado, c) === undefined);
    const agua = (c: Coordenada) => esAgua(casillaEn(mapa, c.col, c.fila)!.terreno);
    const validas =
      donde === 'marAbierto' ? sinRasgo.filter(c => enMarAbierto(mapa, c))
      : donde === 'sinCosta' ? sinRasgo.filter(c => !agua(c) || enMarAbierto(mapa, c))
      : sinRasgo;
    // Las que están a esa distancia; si no hay, las más cercanas a ella (primero por dentro de la máxima, luego por fuera).
    const aEsaDistancia = (lista: Coordenada[]): Coordenada[] => {
      const dentro = lista.filter(c => distancia(c, posicion) >= minima && distancia(c, posicion) <= maxima);
      if (dentro.length > 0 || lista.length === 0) return dentro;
      const fuera = (c: Coordenada) => { const d = distancia(c, posicion); return d < minima ? minima - d : d - maxima; };
      const mejor = Math.min(...lista.map(fuera));
      return lista.filter(c => fuera(c) === mejor);
    };
    return aEsaDistancia(validas);
  }
  return casillas.filter(c => rasgoEn(estado, c) === lugar && libre(c) && !aldeaOfendida(estado, c));
}

/** ¿Es agua con sus 6 vecinas dentro del mapa y de agua? (Mar abierto: donde puede surgir la isla misteriosa.) */
export function enMarAbierto(mapa: Mapa, c: Coordenada): boolean {
  const agua = (x: Coordenada) => esAgua(casillaEn(mapa, x.col, x.fila)!.terreno);
  const alrededor = vecinas(mapa, c);
  return agua(c) && alrededor.length === 6 && alrededor.every(agua);
}

/** ¿Ve el jugador adónde lleva un mapa misterioso? Solo con un seguidor con la habilidad "cartografia" (el cartógrafo, E024). */
export function veElDestinoDeLosMapas(estado: Estado): boolean {
  return estado.jugador.seguidores.some(s => s.habilidades.includes(HABILIDAD_CARTOGRAFIA));
}

export const HABILIDAD_CARTOGRAFIA = 'cartografia';

/**
 * Dónde puede surgir una isla nueva (E028, decidido por el autor el 1-dic): una casilla VECINA de donde estás,
 * de mar abierto (agua con agua en sus 6 vecinas, para que sea una isla y no un trozo de costa), sin otra marca
 * de evento ni bloqueada, y nunca la tuya ni la del barco. Vacía = no hay sitio (un espejismo).
 */
export function casillasParaIslaNueva(estado: Estado): Coordenada[] {
  const { posicion, posicionBarco, marcas } = estado.mundo;
  const mapa = mapaDeLaPartida(estado);
  return vecinas(mapa, posicion).filter(
    c =>
      enMarAbierto(mapa, c) &&
      !mismaCasilla(c, posicionBarco) &&
      !casillaBloqueada(estado, c) &&
      !marcas.some(m => m.tipo === 'evento' && mismaCasilla(m, c)),
  );
}

/**
 * Dónde puede aparecer un lugar nuevo en tierra (efecto "poner_lugar", 7-dic: las ruinas de las historias junto al
 * fuego): una casilla de TIERRA entre distancia[0] y distancia[1] casillas de ti, sin ningún rasgo (ni ruinas, ni
 * naufragio, ni puerto, aldea, guarida, monasterio...), sin marcas de evento (citas), no bloqueada, y nunca la tuya
 * ni la del barco. Vacía = no hay sitio.
 */
export function casillasParaLugarNuevo(estado: Estado, [minima, maxima]: readonly [number, number]): Coordenada[] {
  const { posicion, posicionBarco, marcas } = estado.mundo;
  const mapa = mapaDeLaPartida(estado);
  return mapa.casillas
    .map(c => ({ col: c.col, fila: c.fila }))
    .filter(c => {
      const d = distancia(c, posicion);
      return (
        d >= minima &&
        d <= maxima &&
        !esAgua(casillaEn(mapa, c.col, c.fila)!.terreno) &&
        rasgoEn(estado, c) === undefined &&
        !mismaCasilla(c, posicionBarco) &&
        !casillaBloqueada(estado, c) &&
        !marcas.some(m => m.tipo === 'evento' && mismaCasilla(m, c))
      );
    });
}

/** Si la casilla donde estás puede pasar a ser un lugar nuevo (10-dic, "cambiar_rasgo_aqui"): tierra, sin rasgo, sin el barco y sin bloquear. */
export function casillaLibreAqui(estado: Estado): boolean {
  const { posicion, posicionBarco } = estado.mundo;
  const casilla = casillaEn(mapaDeLaPartida(estado), posicion.col, posicion.fila);
  return (
    casilla != null &&
    !esAgua(casilla.terreno) &&
    rasgoEn(estado, posicion) === undefined &&
    !mismaCasilla(posicion, posicionBarco) &&
    !casillaBloqueada(estado, posicion)
  );
}

/** El nombre de un puerto nuevo: el primero de la lista de nombres que no lleve ya otro puerto del mapa. */
export function nombreDePuertoNuevo(estado: Estado): string {
  const usados = new Set([
    ...mapaDeLaPartida(estado).casillas.flatMap(c => (c.nombre !== undefined ? [c.nombre] : [])),
    ...estado.mundo.marcas.flatMap(m => (m.nombre !== undefined ? [m.nombre] : [])),
  ]);
  return NOMBRES_DE_PUERTOS.find(n => !usados.has(n)) ?? `Puerto Nuevo ${usados.size + 1}`;
}
