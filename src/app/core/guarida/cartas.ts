import { cerrarFaseDeAccion, comprobarQueSePuedeActuar, type ResultadoAccion, type Sitio } from '../acciones/accion';
import { adivinar, empezarMano, fijarProximaCarta, nuevaMesaDeCartas, plantarse } from '../cartas/mayor-o-menor';
import type { Dados } from '../dados/dados';
import { aplicarEfectos } from '../efectos/aplicar-efectos';
import type { Cambio } from '../efectos/cambio';
import type { Estado } from '../estado/estado';
import type { EleccionMayorOMenor, JugadaDeMayorOMenor, MesaDeCartas } from '../estado/mundo';
import { calcularModificador } from '../modificadores/calcular-modificador';
import { cantidadApostada, puedeApostar, type Apuesta } from './apuestas';

// ACCIÓN: JUGAR A LAS CARTAS (solo en guaridas piratas; 30-nov). Como los dados: sentarse a la mesa gasta
// el día y después se juegan tantas manos de Mayor o menor como se quiera, hasta levantarse (con una mano
// a medias no se puede: primero hay que plantarse o acabarla). Las reglas, en core/cartas/mayor-o-menor.ts.
// Ganar cuenta como ganar oro (el contable gana su 1d6).

export type MotivoParaNoJugarALasCartas = 'solo_guarida' | 'sin_oro';

export function motivoParaNoJugarALasCartas(estado: Estado, sitio: Sitio): MotivoParaNoJugarALasCartas | undefined {
  if (sitio.lugar !== 'guarida') return 'solo_guarida';
  return puedeApostar(estado) ? undefined : 'sin_oro';
}

export interface ResultadoDeCartas {
  estado: Estado;
  cambios: Cambio[];
  // La carta descubierta y cómo fue (no hay al empezar la mano ni al plantarse).
  jugada?: JugadaDeMayorOMenor;
  // El oro ganado (+) o perdido (−) con este botón.
  ganancia: number;
}

/** ACCIÓN: se sienta a la mesa de cartas (baraja nueva). Gasta el día (la fase sigue en "accion" hasta levantarse). */
export function sentarseALasCartas(estado: Estado, sitio: Sitio, dados: Dados): ResultadoAccion {
  comprobarQueSePuedeActuar(estado, 'sentarseALasCartas');
  const motivo = motivoParaNoJugarALasCartas(estado, sitio);
  if (motivo) throw new Error(`sentarseALasCartas: no se puede (${motivo})`);
  return conMesa(estado, nuevaMesaDeCartas(dados), dados, []);
}

/** Apuesta (un botón de opcionesDeApuesta) y empieza una mano: sale la primera carta. */
export function apostarALasCartas(estado: Estado, apuesta: Apuesta, dados: Dados): ResultadoDeCartas {
  const mesa = mesaDe(estado, 'apostarALasCartas');
  const apostado = cantidadApostada(estado, apuesta, 'apostarALasCartas');
  return { ...conMesa(estado, empezarMano(mesa, apostado, dados), dados, []), ganancia: 0 };
}

/** "Mayor" o "Menor": sale la siguiente carta; si falla paga, y al 3.er acierto cobra solo. */
export function elegirMayorOMenor(estado: Estado, eleccion: EleccionMayorOMenor, dados: Dados): ResultadoDeCartas {
  const resultado = adivinar(mesaDe(estado, 'elegirMayorOMenor'), eleccion, dados, calcularModificador(estado.jugador, 'mayor_o_menor') > 0);
  return { ...cobrar(estado, resultado.mesa, resultado.ganancia, dados), jugada: resultado.jugada };
}

/** Se planta y cobra el bote (hace falta al menos un acierto). */
export function plantarseALasCartas(estado: Estado, dados: Dados): ResultadoDeCartas {
  const resultado = plantarse(mesaDe(estado, 'plantarseALasCartas'));
  return cobrar(estado, resultado.mesa, resultado.ganancia, dados);
}

/** Se levanta de la mesa (sin una mano a medias): termina la acción del día y toca comer. */
export function levantarseDeLasCartas(estado: Estado, dados: Dados): ResultadoAccion {
  const mesa = mesaDe(estado, 'levantarseDeLasCartas');
  if (mesa.mano) throw new Error('levantarseDeLasCartas: hay una mano a medias (plántate o acábala)');
  return { estado: cerrarFaseDeAccion({ ...estado, mundo: { ...estado.mundo, accionEnCurso: null } }, dados), cambios: [], eventos: [] };
}

/** PANTALLA DE PRUEBAS: fija la próxima carta que va a salir. */
export function fijarProximaCartaDeLaMesa(estado: Estado, carta: string): { estado: Estado } {
  const mesa = mesaDe(estado, 'fijarProximaCartaDeLaMesa');
  return { estado: { ...estado, mundo: { ...estado.mundo, accionEnCurso: fijarProximaCarta(mesa, carta) } } };
}

function cobrar(estado: Estado, mesa: MesaDeCartas, ganancia: number, dados: Dados): ResultadoDeCartas {
  const pagado = ganancia === 0 ? { estado, cambios: [] } : aplicarEfectos(estado, [{ tipo: 'oro', cantidad: ganancia }], dados);
  return { ...conMesa(pagado.estado, mesa, dados, pagado.cambios), ganancia };
}

function conMesa(estado: Estado, mesa: MesaDeCartas, dados: Dados, cambios: Cambio[]): ResultadoAccion {
  return { estado: { ...estado, mundo: { ...estado.mundo, accionEnCurso: mesa, estadoDados: dados.obtenerEstado() } }, cambios, eventos: [] };
}

function mesaDe(estado: Estado, que: string): MesaDeCartas {
  if (estado.mundo.finPartida) throw new Error(`${que}: la partida ya ha terminado`);
  const accion = estado.mundo.accionEnCurso;
  if (estado.mundo.fase !== 'accion' || accion?.tipo !== 'cartas') throw new Error(`${que}: no está sentado a la mesa de cartas`);
  return accion;
}
