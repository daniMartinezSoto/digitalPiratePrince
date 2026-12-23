import type { ResultadoAccion } from '../acciones/accion';
import { cerrarFaseDeAccion, comprobarQueSePuedeActuar } from '../acciones/accion';
import { AJUSTES } from '../ajustes/ajustes';
import { condicionesQueProhiben } from '../condiciones/consultas';
import type { Dados } from '../dados/dados';
import type { Cambio } from '../efectos/cambio';
import type { Estado } from '../estado/estado';
import type { Jugador } from '../estado/jugador';
import { mapaDeLaPartida, vasABordo } from '../mapa/donde-estas';
import { distancia, mismaCasilla, sonVecinas, vecinas } from '../mapa/hexagonos';
import { casillaEn, type Coordenada } from '../mapa/mapa';
import { casillaBloqueada, sitioEn } from '../mapa/sitio-actual';
import { obtenerListaEventos } from '../tablas/listas-eventos/cargar-listas-eventos';
import { eventoAleatorio } from '../tablas/listas-eventos/elegir-evento';
import { sinEventosYaOcurridos } from '../eventos/una-vez';
import { esAgua } from '../turno/lugar';
import { llegar } from './llegar';
import { tieneNavegacion } from './navegacion';
import { avistarAlViajar, EVENTO_DE_AVISTAMIENTO, saltarMarcasDeEvento } from './marcas-de-evento';

// VIAJAR (Sprint 9, paso 5): moverse por el mapa. ACCIÓN: gasta la acción del día.
//
// A DÓNDE se puede ir (destinosDeViaje):
//   - A bordo: a una casilla de AGUA vecina (el barco va contigo).
//   - A pie: a una casilla de TIERRA vecina (puertos incluidos; el barco se queda donde está).
//   - Nunca a una casilla bloqueada (camino bloqueado, guarida hostil...).
//   - Una casilla más lejos (decidido por el autor el 20-nov: "le sale elegible un hexágono más"):
//       · el NAVEGANTE (sobrenombre, o un seguidor con la habilidad "navegacion"), por mar, si la
//         casilla de en medio también es agua;
//       · el SUPERVIVIENTE, a pie, si la casilla de en medio Y la de destino son jungla profunda.
//
// Qué pasa al viajar, en orden:
//   1. Te mueves (y el barco contigo si vas a bordo).
//   2. Llegada (llegar.ts): condiciones que terminan al llegar, puerto principal y victoria.
//   3. Si la partida sigue: los eventos señalados en esa casilla (marcas "evento"; p. ej. un tesoro
//      de un mapa) y después UNA de estas:
//        · una guarida pirata sin explorar → su evento (E038, "guarida_pirata"), sin tirada de viaje;
//        · una zona de barcos (a bordo): AJUSTES.probabilidadEventoAlViajar (50 %) de un encuentro
//          con un barco aleatorio (E008, "barco"; decidido por el autor el 20-nov);
//        · si no, el 50 % de un evento de la lista del terreno de destino (data/eventos-terreno/).
//   4. Toca comer.
// Una condición que prohíbe viajar (la tormenta) lo impide.

const SOBRENOMBRE_SUPERVIVIENTE = 'el_superviviente';

export interface ResultadoViaje extends ResultadoAccion {
  puertoNuevo: boolean;
}

/** Solo consulta: si no se puede viajar, las condiciones que lo impiden (["tormenta"]); si se puede, []. */
export function condicionesQueImpidenViajar(estado: Estado): string[] {
  return condicionesQueProhiben(estado.jugador, 'viajar');
}

/** ¿Llega una casilla más lejos por mar? (Ahora en navegacion.ts; se reexporta para quien ya lo usaba.) */
export { tieneNavegacion } from './navegacion';

/**
 * Solo consulta: las casillas a las que se puede viajar desde donde está el jugador (sin mirar si
 * ahora es momento de actuar: eso lo comprueba viajar). Primero las vecinas; después, las de una
 * casilla más lejos (navegante o superviviente).
 */
export function destinosDeViaje(estado: Estado): Coordenada[] {
  const mapa = mapaDeLaPartida(estado);
  const desde = estado.mundo.posicion;
  const aBordo = vasABordo(estado);
  const terreno = (c: Coordenada) => casillaEn(mapa, c.col, c.fila)!.terreno;
  const libre = (c: Coordenada) => !casillaBloqueada(estado, c);
  const sePuedePisar = (c: Coordenada) => libre(c) && esAgua(terreno(c)) === aBordo;

  const cerca = vecinas(mapa, desde).filter(sePuedePisar);
  // ¿Puede pasar por esta casilla (y llegar a otra igual) para ir una más lejos?
  let paso: ((c: Coordenada) => boolean) | null = null;
  if (aBordo && tieneNavegacion(estado.jugador)) paso = sePuedePisar;
  if (!aBordo && estado.jugador.sobrenombre === SOBRENOMBRE_SUPERVIVIENTE) paso = c => libre(c) && terreno(c) === 'jungla_profunda';
  if (!paso) return cerca;

  const lejos: Coordenada[] = [];
  for (const medio of vecinas(mapa, desde).filter(paso)) {
    for (const c of vecinas(mapa, medio)) {
      const nueva = distancia(desde, c) === 2 && paso(c) && !lejos.some(l => mismaCasilla(l, c));
      if (nueva) lejos.push(c);
    }
  }
  return [...cerca, ...lejos];
}

export function viajar(estado: Estado, destino: Coordenada, dados: Dados): ResultadoViaje {
  comprobarQueSePuedeActuar(estado, 'viajar');
  const impiden = condicionesQueImpidenViajar(estado);
  if (impiden.length > 0) {
    throw new Error(`viajar: no se puede viajar (${impiden.join(', ')})`);
  }
  if (!destinosDeViaje(estado).some(d => mismaCasilla(d, destino))) {
    throw new Error(`viajar: no se puede viajar a ${destino.col},${destino.fila} desde ${estado.mundo.posicion.col},${estado.mundo.posicion.fila}`);
  }

  // 1. Moverse (con el barco, si vas a bordo).
  const aBordo = vasABordo(estado);
  const casilla = { col: destino.col, fila: destino.fila };

  // 0. ¿Hay una isla por avistar en el camino (E024)? Entonces no se entra: el barco se queda PEGADO a ella, la
  //    casilla pasa a ser tierra y sale el aviso. El día de viaje se gasta y no hay tirada de evento del terreno.
  const avistamiento = avistarEnElCamino(estado, casilla, aBordo, dados);
  if (avistamiento) {
    return { ...avistamiento, estado: cerrarFaseDeAccion(avistamiento.estado, dados), puertoNuevo: false };
  }
  const movido: Estado = {
    ...estado,
    mundo: { ...estado.mundo, posicion: casilla, ...(aBordo ? { posicionBarco: { ...casilla } } : {}) },
  };

  // 2. Llegada.
  const sitio = sitioEn(movido, casilla, aBordo);
  const llegada = llegar(movido, { lugar: sitio.lugar, rasgo: sitio.rasgo, puertoPrincipal: sitio.puertoPrincipal }, dados);
  const eventos = [...llegada.eventos];
  const cambios = [...llegada.cambios];
  let trasLlegar = llegada.estado;

  // 3. Eventos. Primero los señalados en la casilla (la marca se va al saltar: la cita de un mensaje...). Si salta alguno,
  //    ese día no hay evento del terreno ni barco (22-dic: ir a por ese destino ya es la aventura del día). Una guarida sin
  //    explorar sí salta (es un sitio del mapa, no una tirada), salvo que la marca ya sea ella.
  if (!llegada.estado.mundo.finPartida) {
    const marcadas = saltarMarcasDeEvento(trasLlegar, casilla, dados);
    trasLlegar = marcadas.estado;
    eventos.push(...marcadas.eventos);
    cambios.push(...marcadas.cambios);
    const zonaDeBarcos = aBordo && casillaEn(mapaDeLaPartida(movido), casilla.col, casilla.fila)!.eventosDeBarco === true;
    if (sitio.guaridaSinExplorar) {
      if (!marcadas.eventos.includes('guarida_pirata')) eventos.push('guarida_pirata');
    } else if (marcadas.eventos.length > 0) {
      // Nada más: el destino marcado ocupa el día.
    } else if (zonaDeBarcos) {
      if (dados.probabilidad(AJUSTES.probabilidadEventoAlViajar / 100)) eventos.push('barco');
    } else {
      // En una guarida que ya es neutral no se "descubre" otra (18-dic: si salía hostil o abandonada, se perdía la tuya).
      const posibles = sinEventosYaOcurridos(obtenerListaEventos(sitio.terreno), estado);
      const lista = sitio.lugar === 'guarida' ? { ...posibles, eventos: posibles.eventos.filter(e => e.evento !== 'guarida_pirata') } : posibles;
      const evento = eventoAleatorio(lista, AJUSTES.probabilidadEventoAlViajar, dados);
      if (evento) eventos.push(evento);
    }
  }

  // 4. Toca comer (salvo que la partida haya terminado al llegar).
  const final = trasLlegar.mundo.finPartida
    ? { ...trasLlegar, mundo: { ...trasLlegar.mundo, estadoDados: dados.obtenerEstado() } }
    : cerrarFaseDeAccion(trasLlegar, dados);
  return { estado: final, cambios, eventos, puertoNuevo: llegada.puertoNuevo };
}

/**
 * El avistamiento de la isla o la ciudad en el mar (E024), con el navegante, que se mueve dos casillas (1-dic: el
 * barco tiene que quedarse pegado a la isla, no a dos casillas):
 *   - si vas a la casilla de la isla, el barco se queda donde estaba (a una casilla) o, si estaba a dos, avanza a la
 *     casilla de en medio (y salta lo que haya en ella: otro mapa...);
 *   - si la isla está EN MEDIO del camino y no hay otro paso, también se avista (y el barco se queda donde estaba).
 * null = no hay nada que avistar: el viaje sigue normal.
 */
function avistarEnElCamino(estado: Estado, destino: Coordenada, aBordo: boolean, dados: Dados): { estado: Estado; cambios: Cambio[]; eventos: string[] } | null {
  if (!aBordo) return null;
  const desde = estado.mundo.posicion;
  const hayIsla = (c: Coordenada) => avistarAlViajar(estado, c, aBordo) !== null;
  const avistar = (e: Estado, isla: Coordenada, cambios: Cambio[] = [], eventos: string[] = []) => ({
    estado: avistarAlViajar(e, isla, aBordo)!,
    cambios,
    eventos: [...eventos, EVENTO_DE_AVISTAMIENTO],
  });

  if (distancia(desde, destino) < 2) return hayIsla(destino) ? avistar(estado, destino) : null;

  // A dos casillas: las de en medio por las que se puede pasar (agua y sin bloquear, como en destinosDeViaje).
  const mapa = mapaDeLaPartida(estado);
  const medios = vecinas(mapa, desde).filter(
    m => sonVecinas(m, destino) && !casillaBloqueada(estado, m) && esAgua(casillaEn(mapa, m.col, m.fila)!.terreno),
  );
  const sinIsla = medios.find(m => !hayIsla(m));
  if (hayIsla(destino) && sinIsla) {
    // El barco avanza a la de en medio (pegado a la isla) y desde ahí la avista.
    const movido: Estado = { ...estado, mundo: { ...estado.mundo, posicion: { ...sinIsla }, posicionBarco: { ...sinIsla } } };
    const marcadas = saltarMarcasDeEvento(movido, sinIsla, dados, m => m.rasgoAlDescubrir === undefined);
    return avistar(marcadas.estado, destino, marcadas.cambios, marcadas.eventos);
  }
  if (!sinIsla && medios.length > 0) return avistar(estado, medios[0]); // la isla tapa el único paso
  if (hayIsla(destino)) return avistar(estado, destino); // (no debería pasar: sin paso no sería un destino)
  return null;
}
