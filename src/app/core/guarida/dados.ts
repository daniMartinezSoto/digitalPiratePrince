import { cerrarFaseDeAccion, comprobarQueSePuedeActuar, type ResultadoAccion, type Sitio } from '../acciones/accion';
import type { Dados } from '../dados/dados';
import { aplicarEfectos } from '../efectos/aplicar-efectos';
import type { Cambio } from '../efectos/cambio';
import type { Estado } from '../estado/estado';
import type { MesaDeDados } from '../estado/mundo';
import { calcularModificador } from '../modificadores/calcular-modificador';
import { cantidadApostada, puedeApostar, type Apuesta } from './apuestas';

// ACCIÓN: JUGAR A LOS DADOS (solo en guaridas piratas). Sacada de la taberna clandestina (E081).
// Sentarse a la mesa gasta el día; después se apuesta tantas veces como se quiera, hasta levantarse.
// Cada partida: un dado para ti y otro para tu rival. Si el tuyo es mayor, ganas lo apostado; si es
// menor, lo pierdes; si empatan, se vuelve a tirar hasta que haya ganador (2 números por tirada).
// Ganar cuenta como ganar oro (el contable gana su 1d6).
// KIT DE TAHÚR (30-nov, decidido por el autor): con él puedes repetir tu dado 2 veces en cada sesión (cada
// vez que te sientas). Si pierdes y te quedan repeticiones, la partida se queda a medias: "repetir tu dado"
// o "aceptar" (pagas). Ganando no hace falta repetir.

/** Una tirada de la partida: tu dado y el del rival. */
export interface TiradaDeDados {
  tuyo: number;
  suyo: number;
}

export interface ResultadoPartidaDeDados {
  estado: Estado;
  cambios: Cambio[];
  tiradas: TiradaDeDados[]; // todas, incluidos los empates (y las de antes de repetir)
  // true = ha ganado · false = ha perdido · null = ha perdido pero aún puede repetir su dado (kit de tahúr).
  ganada: boolean | null;
  apostado: number;
  // Cuántas veces puede repetir aún su dado en esta sesión (el kit de tahúr).
  repeticiones: number;
  // true = esta tirada ha sido repitiendo su dado.
  repetida?: boolean;
}

/** Por qué no se puede jugar a los dados. */
export type MotivoParaNoJugar = 'solo_guarida' | 'sin_oro';

export function motivoParaNoJugarALosDados(estado: Estado, sitio: Sitio): MotivoParaNoJugar | undefined {
  if (sitio.lugar !== 'guarida') {
    return 'solo_guarida';
  }
  return puedeApostar(estado) ? undefined : 'sin_oro';
}

/** ACCIÓN: se sienta a la mesa de dados. Gasta el día (la partida sigue en "accion" hasta levantarse). */
export function sentarseALosDados(estado: Estado, sitio: Sitio, dados: Dados): ResultadoAccion {
  comprobarQueSePuedeActuar(estado, 'sentarseALosDados');
  const motivo = motivoParaNoJugarALosDados(estado, sitio);
  if (motivo) {
    throw new Error(`sentarseALosDados: no se puede (${motivo})`);
  }
  const repeticiones = calcularModificador(estado.jugador, 'repetir_dados');
  const mesa: MesaDeDados = { tipo: 'dados', ...(repeticiones > 0 ? { repeticiones } : {}) };
  return { estado: { ...estado, mundo: { ...estado.mundo, accionEnCurso: mesa, estadoDados: dados.obtenerEstado() } }, cambios: [], eventos: [] };
}

/** Una partida a los dados con esa apuesta (un botón de opcionesDeApuesta). Sigue sentado a la mesa. */
export function apostarALosDados(estado: Estado, apuesta: Apuesta, dados: Dados): ResultadoPartidaDeDados {
  const mesa = comprobarQueEstaEnLaMesa(estado, 'apostarALosDados');
  if (mesa.pendiente) throw new Error('apostarALosDados: primero decide si repites tu dado o aceptas la partida');
  const apostado = cantidadApostada(estado, apuesta, 'apostarALosDados');
  return resolver(estado, mesa, apostado, hastaQueNoHayaEmpate([], dados), dados);
}

/**
 * KIT DE TAHÚR (30-nov): ha perdido y repite SU dado (el del rival se queda). Si empatan, se vuelven a
 * tirar los dos, como siempre. Si vuelve a perder y le quedan repeticiones, puede repetir otra vez.
 */
export function repetirTuDado(estado: Estado, dados: Dados): ResultadoPartidaDeDados {
  const mesa = comprobarQueEstaEnLaMesa(estado, 'repetirTuDado');
  const pendiente = mesa.pendiente;
  if (!pendiente || (mesa.repeticiones ?? 0) < 1) throw new Error('repetirTuDado: no hay ninguna partida que repetir');
  const suyo = pendiente.tiradas[pendiente.tiradas.length - 1].suyo;
  const nueva = { tuyo: dados.tirar('1d6').total, suyo };
  const tiradas = nueva.tuyo === nueva.suyo ? hastaQueNoHayaEmpate([...pendiente.tiradas, nueva], dados) : [...pendiente.tiradas, nueva];
  const conUnaMenos: MesaDeDados = { tipo: 'dados', repeticiones: (mesa.repeticiones ?? 0) - 1 };
  return { ...resolver(estado, conUnaMenos, pendiente.apostado, tiradas, dados), repetida: true };
}

/** KIT DE TAHÚR: ha perdido y no quiere repetir: paga lo apostado. */
export function aceptarLaPartida(estado: Estado, dados: Dados): ResultadoPartidaDeDados {
  const mesa = comprobarQueEstaEnLaMesa(estado, 'aceptarLaPartida');
  const pendiente = mesa.pendiente;
  if (!pendiente) throw new Error('aceptarLaPartida: no hay ninguna partida a medias');
  const sinPendiente: MesaDeDados = { tipo: 'dados', ...(mesa.repeticiones ? { repeticiones: mesa.repeticiones } : {}) };
  return pagar(estado, sinPendiente, pendiente.apostado, pendiente.tiradas, false, dados);
}

/** Tira los dos dados (añadiéndolos a "tiradas") hasta que no empaten. */
function hastaQueNoHayaEmpate(tiradas: TiradaDeDados[], dados: Dados): TiradaDeDados[] {
  const todas = [...tiradas];
  let tirada: TiradaDeDados;
  do {
    tirada = { tuyo: dados.tirar('1d6').total, suyo: dados.tirar('1d6').total };
    todas.push(tirada);
  } while (tirada.tuyo === tirada.suyo);
  return todas;
}

/** Ya hay ganador: si gana, cobra; si pierde y le quedan repeticiones, la partida queda a medias; si no, paga. */
function resolver(estado: Estado, mesa: MesaDeDados, apostado: number, tiradas: TiradaDeDados[], dados: Dados): ResultadoPartidaDeDados {
  const ultima = tiradas[tiradas.length - 1];
  const ganada = ultima.tuyo > ultima.suyo;
  const repeticiones = mesa.repeticiones ?? 0;
  if (!ganada && repeticiones > 0) {
    const aMedias: MesaDeDados = { tipo: 'dados', repeticiones, pendiente: { apostado, tiradas } };
    return { estado: conMesa(estado, aMedias, dados), cambios: [], tiradas, ganada: null, apostado, repeticiones };
  }
  return pagar(estado, mesa, apostado, tiradas, ganada, dados);
}

function pagar(estado: Estado, mesa: MesaDeDados, apostado: number, tiradas: TiradaDeDados[], ganada: boolean, dados: Dados): ResultadoPartidaDeDados {
  const resultado = aplicarEfectos(estado, [{ tipo: 'oro', cantidad: ganada ? apostado : -apostado }], dados);
  const limpia: MesaDeDados = { tipo: 'dados', ...(mesa.repeticiones ? { repeticiones: mesa.repeticiones } : {}) };
  return { estado: conMesa(resultado.estado, limpia, dados), cambios: resultado.cambios, tiradas, ganada, apostado, repeticiones: limpia.repeticiones ?? 0 };
}

function conMesa(estado: Estado, mesa: MesaDeDados, dados: Dados): Estado {
  return { ...estado, mundo: { ...estado.mundo, accionEnCurso: mesa, estadoDados: dados.obtenerEstado() } };
}

/** Se levanta de la mesa (sin una partida a medias): termina la acción del día y toca comer. */
export function levantarseDeLaMesa(estado: Estado, dados: Dados): ResultadoAccion {
  if (comprobarQueEstaEnLaMesa(estado, 'levantarseDeLaMesa').pendiente) throw new Error('levantarseDeLaMesa: hay una partida a medias (repite o acepta)');
  return { estado: cerrarFaseDeAccion({ ...estado, mundo: { ...estado.mundo, accionEnCurso: null } }, dados), cambios: [], eventos: [] };
}

function comprobarQueEstaEnLaMesa(estado: Estado, que: string): MesaDeDados {
  if (estado.mundo.finPartida) {
    throw new Error(`${que}: la partida ya ha terminado`);
  }
  if (estado.mundo.fase !== 'accion' || estado.mundo.accionEnCurso?.tipo !== 'dados') {
    throw new Error(`${que}: no está sentado a la mesa de dados`);
  }
  return estado.mundo.accionEnCurso;
}
