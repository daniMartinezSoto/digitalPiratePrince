import { hayCombate } from '../combate/hay-combate';
import { hayEventoEnCurso } from '../eventos/una-vez';
import type { Dados } from '../dados/dados';
import type { Cambio } from '../efectos/cambio';
import type { Estado } from '../estado/estado';
import { mapaDeLaPartida, vasABordo } from '../mapa/donde-estas';
import { mismaCasilla, sonVecinas, vecinas } from '../mapa/hexagonos';
import { casillaEn, type Coordenada } from '../mapa/mapa';
import { casillaBloqueada, rasgoEn, sitioEn } from '../mapa/sitio-actual';
import { esAgua } from '../turno/lugar';
import { llegar } from './llegar';
import { saltarMarcasDeEvento } from './marcas-de-evento';

// DESEMBARCAR Y EMBARCAR (Sprint 9, paso 6; reglas cerradas por el autor el 20-nov).
//   - NO gasta la acción ni lanza eventos de viaje (no es viajar).
//   - Solo en la fase de acción, ANTES de elegir la acción (sin combate ni acción a medias).
//   - UNA vez por turno: o bajas, o subes (mundo.diaDeEmbarque guarda el día en que se usó).
//   - Desembarcar: del barco a una casilla vecina de tierra, MENOS jungla profunda (cambiado por el
//     autor el 21-nov: hay islas sin playa; antes era solo playa o puerto). Una casilla con puerto
//     siempre vale. Nunca a casillas bloqueadas.
//   - Embarcar: desde cualquier casilla vecina del barco donde se pueda atracar (la misma regla).
//   - Ya no existe "volver al barco gastando reservas" (era del papel): se vuelve viajando.
// Bajar a tierra cuenta como LLEGAR (llegar.ts): el escorbuto se cura, un puerto principal queda
// visitado y, si toca, es la victoria. También saltan los eventos señalados en esa casilla y, en una
// guarida pirata sin explorar, su evento (E038), igual que al llegar viajando.

export type MotivoSinEmbarque = 'no_es_momento' | 'ya_usado_hoy' | 'lejos_del_barco' | 'aqui_no_se_atraca' | 'sin_sitio_para_bajar';

/**
 * Solo consulta: las casillas donde se puede embarcar o desembarcar AHORA (para marcarlas en amarillo
 * en el mapa): las de bajar si vas a bordo, o la del barco si puedes subir. Vacío si no se puede.
 */
export function casillasDeEmbarque(estado: Estado): Coordenada[] {
  const opciones = opcionesDeEmbarque(estado);
  return opciones.embarcar ? [{ ...estado.mundo.posicionBarco }] : opciones.desembarcar;
}

export interface OpcionesDeEmbarque {
  /** Casillas a las que se puede desembarcar ahora (vacío si no se puede). */
  desembarcar: Coordenada[];
  embarcar: boolean;
  /** Por qué no se puede (para enseñarlo), si no se puede ni bajar ni subir. */
  motivo?: MotivoSinEmbarque;
}

export interface ResultadoEmbarque {
  estado: Estado;
  cambios: Cambio[];
  eventos: string[];
  puertoNuevo: boolean;
}

/** ¿Se puede atracar en esta casilla? Cualquier tierra menos la jungla profunda; un puerto, siempre. */
export function sePuedeAtracar(estado: Estado, c: Coordenada): boolean {
  const casilla = casillaEn(mapaDeLaPartida(estado), c.col, c.fila);
  if (!casilla || esAgua(casilla.terreno)) return false;
  return casilla.terreno !== 'jungla_profunda' || rasgoEn(estado, c) === 'puerto';
}

function esMomento(estado: Estado): boolean {
  return !estado.mundo.finPartida && estado.mundo.fase === 'accion' && !estado.mundo.accionEnCurso && !hayCombate(estado) && !hayEventoEnCurso(estado);
}

/** Solo consulta: qué se puede hacer ahora con el barco. */
export function opcionesDeEmbarque(estado: Estado): OpcionesDeEmbarque {
  const nada = (motivo: MotivoSinEmbarque): OpcionesDeEmbarque => ({ desembarcar: [], embarcar: false, motivo });
  if (!esMomento(estado)) return nada('no_es_momento');
  if (estado.mundo.diaDeEmbarque === estado.mundo.dia) return nada('ya_usado_hoy');
  const { posicion, posicionBarco } = estado.mundo;
  if (vasABordo(estado)) {
    const desembarcar = vecinas(mapaDeLaPartida(estado), posicionBarco).filter(c => sePuedeAtracar(estado, c) && !casillaBloqueada(estado, c));
    return desembarcar.length > 0 ? { desembarcar, embarcar: false } : nada('sin_sitio_para_bajar');
  }
  if (!sonVecinas(posicion, posicionBarco)) return nada('lejos_del_barco');
  if (!sePuedeAtracar(estado, posicion)) return nada('aqui_no_se_atraca');
  return { desembarcar: [], embarcar: true };
}

export function desembarcar(estado: Estado, destino: Coordenada, dados: Dados): ResultadoEmbarque {
  const opciones = opcionesDeEmbarque(estado);
  if (!opciones.desembarcar.some(c => mismaCasilla(c, destino))) {
    throw new Error(`desembarcar: no se puede bajar a ${destino.col},${destino.fila} (${opciones.motivo ?? 'no es una playa ni un puerto junto al barco'})`);
  }
  const casilla = { col: destino.col, fila: destino.fila };
  const movido: Estado = { ...estado, mundo: { ...estado.mundo, posicion: casilla, diaDeEmbarque: estado.mundo.dia } };
  const sitio = sitioEn(movido, casilla, false);
  const llegada = llegar(movido, { lugar: sitio.lugar, rasgo: sitio.rasgo, puertoPrincipal: sitio.puertoPrincipal }, dados);
  const eventos = [...llegada.eventos];
  const cambios = [...llegada.cambios];
  let trasLlegar = llegada.estado;
  if (!llegada.estado.mundo.finPartida) {
    // Los eventos señalados en la casilla (la marca se va al saltar: la cita de un mensaje...).
    const marcadas = saltarMarcasDeEvento(trasLlegar, casilla, dados);
    trasLlegar = marcadas.estado;
    eventos.push(...marcadas.eventos);
    cambios.push(...marcadas.cambios);
    if (sitio.guaridaSinExplorar) eventos.push('guarida_pirata');
  }
  const final = { ...trasLlegar, mundo: { ...trasLlegar.mundo, estadoDados: dados.obtenerEstado() } };
  return { estado: final, cambios, eventos, puertoNuevo: llegada.puertoNuevo };
}

/**
 * Subir al barco. Si en la casilla del barco hay una marca de evento (un mapa misterioso que cayó justo ahí,
 * decidido por el autor el 1-dic), salta al subir, como al entrar en cualquier casilla. Las que se descubren
 * (la isla o la ciudad, con "rasgoAlDescubrir") no: esas solo se avistan navegando (y ya no caen bajo el barco).
 */
export function embarcar(estado: Estado, dados: Dados): ResultadoEmbarque {
  const opciones = opcionesDeEmbarque(estado);
  if (!opciones.embarcar) {
    throw new Error(`embarcar: no se puede subir al barco (${opciones.motivo ?? 'ya vas a bordo'})`);
  }
  const barco = estado.mundo.posicionBarco;
  const aBordo: Estado = {
    ...estado,
    mundo: { ...estado.mundo, posicion: { ...barco }, diaDeEmbarque: estado.mundo.dia },
  };
  // Subir al barco cuenta como llegar a él (22-dic): las condiciones que esperan al barco (la ofrenda a Agwé) saltan.
  const llegada = llegar(aBordo, { lugar: 'barco' }, dados);
  const hayMarca = llegada.estado.mundo.marcas.some(m => m.tipo === 'evento' && m.rasgoAlDescubrir === undefined && mismaCasilla(m, barco));
  if (!hayMarca) return { estado: llegada.estado, cambios: llegada.cambios, eventos: llegada.eventos, puertoNuevo: false };
  const marcadas = saltarMarcasDeEvento(llegada.estado, barco, dados, m => m.rasgoAlDescubrir === undefined);
  return { estado: marcadas.estado, cambios: [...llegada.cambios, ...marcadas.cambios], eventos: [...llegada.eventos, ...marcadas.eventos], puertoNuevo: false };
}
