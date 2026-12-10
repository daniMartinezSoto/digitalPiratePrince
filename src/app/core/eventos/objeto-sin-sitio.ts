import type { Cambio } from '../efectos/cambio';
import type { Estado } from '../estado/estado';
import type { MarcoEvento } from '../estado/pila-eventos';
import { PASO_INICIAL } from './evento';

// "NO TE CABE" FUERA DE LOS EVENTOS (6-dic). Dentro de un evento, el motor se para solo cuando un objeto
// no cabe ("Cogerlo" / "Dejarlo estar"). Las acciones que dan objetos sin pasar por el motor (registrar
// ruinas, investigar un naufragio, buscar información en una aldea) usan esto: por cada objeto que no
// cupo, ponen en la pila el evento "objeto_sin_sitio" ya parado con ese objeto, y la ventana de eventos
// enseña lo mismo que dentro de un evento.

export const EVENTO_OBJETO_SIN_SITIO = 'objeto_sin_sitio';

/**
 * Por cada "objeto_no_cabe" de los cambios, un "No te cabe" en la pila de eventos (si la partida sigue).
 * alCogerlo: los eventos que vienen con ese objeto y solo pasan si lo coges (la maldición del ídolo dorado).
 */
export function conObjetosSinSitio(estado: Estado, cambios: readonly Cambio[], alCogerlo: (objeto: string) => string[] = () => []): Estado {
  const objetos = cambios.flatMap(c => (c.tipo === 'objeto_no_cabe' ? [c.objeto] : []));
  if (objetos.length === 0 || estado.mundo.finPartida) return estado;
  const marcos: MarcoEvento[] = objetos.map(objeto => {
    const eventos = alCogerlo(objeto);
    return { evento: EVENTO_OBJETO_SIN_SITIO, paso: PASO_INICIAL, lectura: null, siguiente: null, objetoSinSitio: objeto, ...(eventos.length > 0 ? { alCogerlo: eventos } : {}) };
  });
  return { ...estado, mundo: { ...estado.mundo, pilaEventos: [...estado.mundo.pilaEventos, ...marcos] } };
}
