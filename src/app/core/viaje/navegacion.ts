import type { Jugador } from '../estado/jugador';

// NAVEGACIÓN: el sobrenombre "el navegante" o un seguidor con la habilidad "navegacion". Con ella se llega
// una casilla más lejos por mar (viajar) y, con los vientos fuertes (E009, 1-dic), se tiran dos dados de
// dirección y se elige uno ("eligeEntreDosCon": "navegacion" en una tirada de evento).

const SOBRENOMBRE_NAVEGANTE = 'el_navegante';
const HABILIDAD_NAVEGACION = 'navegacion';

/** ¿Tiene navegación? (sobrenombre "el navegante" o un seguidor navegante) */
export function tieneNavegacion(jugador: Jugador): boolean {
  return jugador.sobrenombre === SOBRENOMBRE_NAVEGANTE || jugador.seguidores.some(s => s.habilidades.includes(HABILIDAD_NAVEGACION));
}
