import type { Dados } from '../dados/dados';
import { aplicarEfectos } from '../efectos/aplicar-efectos';
import type { Estado } from '../estado/estado';
import { HABILIDAD_CARTOGRAFIA } from '../mapa/citas';
import { cerrarFaseDeAccion, comprobarQueSePuedeActuar, type ResultadoAccion, type Sitio } from './accion';

// ACCIÓN: DIBUJAR UN MAPA (E024 / E079, decidido por el autor el 1-dic). La da el cartógrafo (un seguidor con la
// habilidad "cartografia"): pagas 30 de oro, gasta la acción del día y lanza el mapa misterioso (E024). Se puede en
// cualquier sitio, también en el mar. Después hay que esperar DIAS_ENTRE_MAPAS días, como el kit de reparar: el día
// desde el que vuelve a estar listo se apunta en el propio cartógrafo ("listoElDia"); otro cartógrafo nuevo, listo.

export const PRECIO_DEL_MAPA = 30;
export const DIAS_ENTRE_MAPAS = 3;
export const EVENTO_DEL_MAPA = 'mapa_misterioso';

/** Por qué no se puede dibujar un mapa: sin cartógrafo, sin oro o esperando (y cuántos días faltan). */
export type NoSePuedeDibujarMapa = { motivo: 'sin_cartografo' | 'sin_oro' } | { motivo: 'espera'; faltanDias: number };

export function motivoParaNoDibujarMapa(estado: Estado): NoSePuedeDibujarMapa | undefined {
  const cartografos = estado.jugador.seguidores.filter(s => s.habilidades.includes(HABILIDAD_CARTOGRAFIA));
  if (cartografos.length === 0) {
    return { motivo: 'sin_cartografo' };
  }
  // Con varios cartógrafos, vale el que antes esté listo.
  const listo = Math.min(...cartografos.map(s => s.listoElDia ?? 0));
  if (estado.mundo.dia < listo) {
    return { motivo: 'espera', faltanDias: listo - estado.mundo.dia };
  }
  if (estado.jugador.oro < PRECIO_DEL_MAPA) {
    return { motivo: 'sin_oro' };
  }
  return undefined;
}

/** ACCIÓN: DIBUJAR UN MAPA. −30 de oro, el cartógrafo espera 3 días y salta el mapa misterioso. Después, toca comer. */
export function dibujarMapa(estado: Estado, _sitio: Sitio, dados: Dados): ResultadoAccion {
  comprobarQueSePuedeActuar(estado, 'dibujar_mapa');
  const noSePuede = motivoParaNoDibujarMapa(estado);
  if (noSePuede) {
    throw new Error(`dibujarMapa: no se puede (${noSePuede.motivo})`);
  }

  const aplicado = aplicarEfectos(estado, [{ tipo: 'oro', cantidad: -PRECIO_DEL_MAPA }], dados);
  // Se apunta en el cartógrafo listo (el primero) desde qué día puede volver a dibujar.
  const dibuja = aplicado.estado.jugador.seguidores.find(s => s.habilidades.includes(HABILIDAD_CARTOGRAFIA) && (s.listoElDia ?? 0) <= estado.mundo.dia)!;
  const seguidores = aplicado.estado.jugador.seguidores.map(s => (s === dibuja ? { ...s, listoElDia: estado.mundo.dia + DIAS_ENTRE_MAPAS } : s));
  const actual: Estado = { ...aplicado.estado, jugador: { ...aplicado.estado.jugador, seguidores } };

  return { estado: cerrarFaseDeAccion(actual, dados), cambios: aplicado.cambios, eventos: [EVENTO_DEL_MAPA] };
}
