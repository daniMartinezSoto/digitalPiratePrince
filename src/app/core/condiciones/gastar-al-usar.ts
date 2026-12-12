import { CONDICIONES } from '../catalogos/cargar-condiciones';
import type { Jugador } from '../estado/jugador';
import type { Efecto } from '../tablas/efecto';

// CONDICIONES QUE SE GASTAN AL USARLAS (11-dic, pedido por el autor): las que llevan "seGastaAlUsar" se quitan la
// primera vez que su bonificador cuenta en una tirada. Ejemplo: "Conoces sus costumbres" (ritual, E054) da +1 al
// buscar información o solicitar audiencia en una aldea, una sola vez. Solo calcula: devuelve los efectos de
// quitarlas, y la acción los aplica con aplicarEfectos (el único que cambia condiciones).

/** Los efectos de quitar las condiciones que se gastan porque acaban de contar en esta tirada. */
export function efectosDeGastarAlUsar(jugador: Jugador, idTirada: string): Efecto[] {
  return jugador.condiciones.flatMap(activa => {
    const ficha = CONDICIONES.find(c => c.id === activa.id);
    const cuenta = ficha?.seGastaAlUsar === true && ((ficha.modificadores as Record<string, number | undefined> | undefined)?.[idTirada] ?? 0) !== 0;
    return cuenta ? [{ tipo: 'quitar_condicion' as const, condicion: activa.id }] : [];
  });
}
