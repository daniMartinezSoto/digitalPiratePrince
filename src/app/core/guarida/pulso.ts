import { cerrarFaseDeAccion, comprobarQueSePuedeActuar, type ResultadoAccion, type Sitio } from '../acciones/accion';
import { chequeo, type ResultadoChequeo } from '../chequeos/chequeo';
import type { Dados } from '../dados/dados';
import { aplicarEfectos } from '../efectos/aplicar-efectos';
import type { Estado } from '../estado/estado';
import type { Efecto } from '../tablas/efecto';
import { cantidadApostada, puedeApostar, type Apuesta } from './apuestas';

// ACCIÓN: ECHAR UN PULSO (solo en guaridas piratas; un intento por día, porque gasta el día).
// Sacada de la taberna clandestina (E081). Se apuesta y 1d6 dice quién se sienta enfrente:
//   1-2 un borracho (−1 al dado) · 3-4 un parroquiano (tirada normal) · 5-6 el campeón de pulsos (+1 al dado).
// Después, chequeo de Fuerza con ese modificador: si lo superas ganas lo apostado; si no, lo pierdes.
// Si ganas al campeón, además +1 de fama, pero SOLO LA PRIMERA VEZ EN TODA LA PARTIDA (bandera
// "campeon_de_pulsos_vencido"; unificado con la taberna clandestina por el autor el 30-nov). Después el
// campeón sigue saliendo (5-6) y se le puede ganar la apuesta, sin fama. Antes, la marca "campeon_vencido"
// lo quitaba de esa guarida; en las partidas viejas, esa marca cuenta como haberle ganado ya.
// Las reglas del pulso en sí (pulsoContraUnRival) las usa también la taberna, que no gasta el día.

export type RivalDePulso = 'borracho' | 'parroquiano' | 'campeon';

const MODIFICADOR_DEL_RIVAL: Record<RivalDePulso, number> = { borracho: -1, parroquiano: 0, campeon: 1 };

export interface ResultadoPulso extends ResultadoAccion {
  rival: RivalDePulso;
  dadoRival: number; // el 1d6 que decidió quién se sentaba
  chequeo: ResultadoChequeo;
  apostado: number;
}

/** Por qué no se puede echar un pulso. */
export type MotivoParaNoEcharPulso = 'solo_guarida' | 'sin_oro';

export function motivoParaNoEcharPulso(estado: Estado, sitio: Sitio): MotivoParaNoEcharPulso | undefined {
  if (sitio.lugar !== 'guarida') {
    return 'solo_guarida';
  }
  return puedeApostar(estado) ? undefined : 'sin_oro';
}

export const BANDERA_CAMPEON_VENCIDO = 'campeon_de_pulsos_vencido';

/** Quién se sienta, según el dado: 1-2 un borracho, 3-4 un parroquiano, 5-6 el campeón. */
export function rivalDePulso(dado: number): RivalDePulso {
  if (dado <= 2) {
    return 'borracho';
  }
  return dado >= 5 ? 'campeon' : 'parroquiano';
}

/** ¿Ya le ganó al campeón alguna vez? (La bandera; en partidas viejas, la marca de una guarida.) */
export function campeonYaVencido(estado: Estado): boolean {
  return estado.mundo.banderas[BANDERA_CAMPEON_VENCIDO] === true || estado.mundo.marcas.some(m => m.tipo === 'campeon_vencido');
}

export type PulsoJugado = Omit<ResultadoPulso, 'eventos'>;

/**
 * Las reglas del pulso, sin la acción del día: con lo apostado (ya comprobado), 1d6 dice quién se sienta y
 * después el chequeo de Fuerza con su modificador. Cobra o paga; +1 fama la primera vez que gana al campeón.
 */
export function pulsoContraUnRival(estado: Estado, apostado: number, dados: Dados): PulsoJugado {
  const dadoRival = dados.tirar('1d6').total;
  const rival = rivalDePulso(dadoRival);
  const resultadoChequeo = chequeo(estado.jugador, 'fuerza', MODIFICADOR_DEL_RIVAL[rival], dados);

  const gana = resultadoChequeo.superado;
  const efectos: Efecto[] = [{ tipo: 'oro', cantidad: gana ? apostado : -apostado }];
  if (gana && rival === 'campeon' && !campeonYaVencido(estado)) {
    efectos.push({ tipo: 'fama', cantidad: 1, motivoDelJuego: 'campeon_de_pulsos' }, { tipo: 'bandera', bandera: BANDERA_CAMPEON_VENCIDO });
  }
  const resultado = aplicarEfectos(estado, efectos, dados);
  return { estado: resultado.estado, cambios: resultado.cambios, rival, dadoRival, chequeo: resultadoChequeo, apostado };
}

/**
 * ACCIÓN: ECHAR UN PULSO con esa apuesta (un botón de opcionesDeApuesta). Después, toca comer.
 * Dados: 1 para el rival y 1 para el chequeo de Fuerza.
 */
export function echarUnPulso(estado: Estado, sitio: Sitio, apuesta: Apuesta, dados: Dados): ResultadoPulso {
  comprobarQueSePuedeActuar(estado, 'echarUnPulso');
  const motivo = motivoParaNoEcharPulso(estado, sitio);
  if (motivo) {
    throw new Error(`echarUnPulso: no se puede (${motivo})`);
  }
  const apostado = cantidadApostada(estado, apuesta, 'echarUnPulso');
  const jugado = pulsoContraUnRival(estado, apostado, dados);
  return { ...jugado, estado: cerrarFaseDeAccion(jugado.estado, dados), eventos: [] };
}
