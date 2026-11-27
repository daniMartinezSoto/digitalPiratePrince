import { HABILIDADES } from '../catalogos/cargar-habilidades';
import type { AjusteDeHabilidad, Habilidad } from '../catalogos/habilidad';
import { maximoSeguidoresActual } from '../condiciones/consultas';
import type { Jugador } from '../estado/jugador';
import type { Seguidor } from '../estado/seguidor';

// Preguntas sobre el grupo de seguidores. Solo consultan: no cambian nada.
// Sirven para que la interfaz sepa cuándo preguntar "¿despides a alguien para que entre el nuevo?".

/** ¿Lleva ya el máximo de seguidores? (3, o más con el carisma del amuleto maldito: maximoSeguidoresActual) */
export function grupoLleno(jugador: Jugador): boolean {
  return jugador.seguidores.length >= maximoSeguidoresActual(jugador);
}

/**
 * Seguidores a los que el jugador puede despedir para hacer sitio: todos menos los inseparables
 * (el seguidor del hermano no se puede despedir para librarse de perder la partida si muere).
 * Lista vacía con el grupo lleno = no hay forma de hacer sitio.
 */
export function seguidoresDespedibles(jugador: Jugador): Seguidor[] {
  return jugador.seguidores.filter(seguidor => !seguidor.inseparable);
}

/**
 * El primer seguidor de alguno de esos TIPOS que lleve el jugador, o undefined si no lleva ninguno.
 * Es el único sitio que mira "¿llevas un navegante?": lo usan "salvaSi" (E011: te libra de una fila)
 * y "siTiene" (E020: la oferta del barbero-cirujano). Devuelve el seguidor para poder decir su nombre.
 */
export function seguidorDeTipo(jugador: Jugador, tipos: readonly string[]): Seguidor | undefined {
  return jugador.seguidores.find(seguidor => tipos.includes(seguidor.tipo));
}

/**
 * Suma lo que aportan a una regla las habilidades de todos los seguidores.
 * Con un barbero-cirujano, ajusteDeSeguidores(jugador, 'curaAlReposar') es 1; con dos, 2 (todo suma).
 * El último parámetro es el catálogo de habilidades (por defecto, el del juego).
 */
export function ajusteDeSeguidores(jugador: Jugador, regla: AjusteDeHabilidad, habilidades: readonly Habilidad[] = HABILIDADES): number {
  let total = 0;
  for (const seguidor of jugador.seguidores) {
    for (const idHabilidad of seguidor.habilidades) {
      total += habilidades.find(h => h.id === idHabilidad)?.ajustes?.[regla] ?? 0;
    }
  }
  return total;
}
