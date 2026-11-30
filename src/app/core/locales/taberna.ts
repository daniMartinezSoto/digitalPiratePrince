import { disponibilidadDeBuscarSeguidor } from '../acciones/acciones-disponibles';
import { maximoSeguidoresActual } from '../condiciones/consultas';
import type { Estado } from '../estado/estado';
import type { MesaDeCartas } from '../estado/mundo';
import type { ActividadDeTaberna, OfertaDeSeguidor, TabernaEnCurso } from '../estado/pila-eventos';
import { opcionesDeApuesta, puedeApostar, type BotonApuesta } from '../guarida/apuestas';

// LA TABERNA CLANDESTINA (E081, 30-nov), lo que se CONSULTA (solo lee): qué se puede hacer ahora y por qué
// no. Las reglas que cambian la partida están en core/eventos/local-taberna.ts (van por el motor de eventos,
// porque la taberna es un paso de evento: "local": "taberna").
// Decidido por el autor: se eligen 2 cosas distintas de estas 5, y la taberna nunca gasta el día:
//   cartas:      Mayor o menor, como en la guarida (tantas manos como quieras; cuenta como una).
//   pulso:       como en la guarida (la fama del campeón, una vez por partida). Uno por visita.
//   contratar:   la tabla de buscar seguidor, como en el puerto: se contrata a su precio o no.
//   informacion: la tabla de buscar información del puerto, sin sobornos ni espera; si sale la taberna,
//                se vuelve a tirar (ya estás en ella).
//   beber:       beber y bailar (su evento, beber_y_bailar). Al salir de la taberna, 1d6 oculto: con un 1, borracho.

export const ACTIVIDADES_DE_TABERNA: readonly ActividadDeTaberna[] = ['cartas', 'pulso', 'contratar', 'informacion', 'beber'];
export const ACTIVIDADES_POR_VISITA = 2;

/** Por qué no se puede hacer una cosa en la taberna. */
export type MotivoEnLaTaberna = 'ya_hecha' | 'no_quedan' | 'sin_oro' | 'grupo_lleno' | 'prohibido';

export interface ActividadVisible {
  actividad: ActividadDeTaberna;
  disponible: boolean;
  motivo?: MotivoEnLaTaberna;
}

export interface SeguidorVisible extends OfertaDeSeguidor {
  disponible: boolean;
  motivo?: 'sin_oro';
  // true = el grupo está lleno: para contratarlo hay que despedir a alguien.
  hayQueDespedir: boolean;
}

export interface VistaDeLaTaberna {
  tipo: 'taberna';
  hechas: ActividadDeTaberna[];
  // Cuántas cosas le quedan por hacer (de 2).
  quedan: number;
  actividades: ActividadVisible[];
  // Sentado a la mesa de cartas, o con un seguidor esperando respuesta: eso manda hasta acabarlo.
  mesa?: MesaDeCartas;
  seguidor?: SeguidorVisible;
  // Los botones de apuesta (cartas y pulso).
  apuestas: BotonApuesta[];
}

/** Lo que la ventana enseña dentro de la taberna. */
export function vistaDeLaTaberna(estado: Estado, local: TabernaEnCurso): VistaDeLaTaberna {
  const quedan = Math.max(0, ACTIVIDADES_POR_VISITA - local.hechas.length);
  return {
    tipo: 'taberna',
    hechas: [...local.hechas],
    quedan,
    actividades: ACTIVIDADES_DE_TABERNA.map(actividad => {
      const motivo = motivoEnLaTaberna(estado, local, actividad);
      return motivo ? { actividad, disponible: false, motivo } : { actividad, disponible: true };
    }),
    ...(local.mesa ? { mesa: local.mesa } : {}),
    ...(local.seguidor ? { seguidor: seguidorVisible(estado, local.seguidor) } : {}),
    apuestas: opcionesDeApuesta(estado),
  };
}

/** Por qué no se puede hacer esa cosa ahora (undefined = sí se puede). */
export function motivoEnLaTaberna(estado: Estado, local: TabernaEnCurso, actividad: ActividadDeTaberna): MotivoEnLaTaberna | undefined {
  if (local.hechas.includes(actividad)) return 'ya_hecha';
  if (local.hechas.length >= ACTIVIDADES_POR_VISITA) return 'no_quedan';
  if ((actividad === 'cartas' || actividad === 'pulso') && !puedeApostar(estado)) return 'sin_oro';
  if (actividad === 'contratar') {
    const contratar = disponibilidadDeBuscarSeguidor(estado);
    if (!contratar.disponible) return contratar.motivo === 'prohibido' ? 'prohibido' : 'grupo_lleno';
  }
  return undefined;
}

function seguidorVisible(estado: Estado, oferta: OfertaDeSeguidor): SeguidorVisible {
  const hayQueDespedir = estado.jugador.seguidores.length >= maximoSeguidoresActual(estado.jugador);
  return estado.jugador.oro < oferta.precio
    ? { ...oferta, disponible: false, motivo: 'sin_oro', hayQueDespedir }
    : { ...oferta, disponible: true, hayQueDespedir };
}
