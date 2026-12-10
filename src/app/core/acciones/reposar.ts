import { AJUSTES } from '../ajustes/ajustes';
import type { Dados } from '../dados/dados';
import { aplicarEfectos } from '../efectos/aplicar-efectos';
import type { Estado } from '../estado/estado';
import type { Jugador } from '../estado/jugador';
import { hayMarca } from '../estado/marcas';
import { tieneVinculoNativo } from '../personaje/vinculo-nativo';
import { ajusteDeSeguidores } from '../seguidores/consultas';
import { obtenerListaEventos } from '../tablas/listas-eventos/cargar-listas-eventos';
import { eventoAleatorio } from '../tablas/listas-eventos/elegir-evento';
import { sinEventosYaOcurridos } from '../eventos/una-vez';
import type { ListaEventos } from '../tablas/listas-eventos/lista-eventos';
import { TERRENO_POR_DEFECTO, type Lugar, type Terreno } from '../turno/lugar';
import { cerrarFaseDeAccion, comprobarQueSePuedeActuar, type ResultadoAccion, type Sitio } from './accion';

// REPOSAR es una ACCIÓN: gastar el día en recuperarse. No confundir con descansar() de
// core/turno/descansar.ts, que es la FASE de descanso (dormir por la noche, todos los días).
//
// Reglas del autor (27-nov):
//   - Primero se mira si pasa algo. Si pasa, salta ese evento y NO te curas (no has podido descansar).
//     Si no pasa nada, te curas.
//   - Riesgo (AJUSTES.probabilidadEventoAlReposar), según el terreno: a bordo, alta mar 25 % y costa 20 %;
//     en tierra, jungla profunda 35 %, jungla y playa 30 %. En puerto, guarida y monasterio no pasa nada.
//   - En una aldea solo se puede reposar con vínculo nativo o siendo amigo de esa aldea (7-dic) (y allí no pasa nada).

// Textos que ve el jugador (van en la ventana de resultado, encima de los PV recuperados).
export const TEXTO_REPOSO_TRANQUILO = 'Pasas el día descansando sin que nada te moleste.';
const TERRENO_DE_MAR_POR_DEFECTO: Terreno = 'alta_mar';
export const TEXTO_REPOSO_INTERRUMPIDO = 'Intentas descansar, pero bajas la guardia en el peor momento… Hoy no habrá descanso.';

/**
 * Qué puede pasar mientras reposas, según dónde estés:
 *   barco:      lista "descuido_a_bordo" (dejas el mando de lado: el barco deriva, se cuela un polizón...).
 *   intemperie: la lista de eventos nocturnos (te pillan desprevenido).
 *   puerto, guarida, aldea y monasterio: nada. Donde hay gente se reposa tranquilo.
 */
export function listaDeEventosAlReposar(lugar: Lugar): ListaEventos | null {
  if (lugar === 'barco') {
    return obtenerListaEventos('descuido_a_bordo');
  }
  if (lugar === 'intemperie') {
    return obtenerListaEventos('nocturnos');
  }
  return null;
}

/**
 * Porcentaje de que pase algo al reposar, según el terreno de la casilla. Sin terreno (o uno que no
 * encaja con el lugar): a bordo, el de alta mar; a la intemperie, el de TERRENO_POR_DEFECTO. En sitio seguro, 0.
 */
export function probabilidadDeEventoAlReposar(lugar: Lugar, terreno?: Terreno): number {
  const tabla = AJUSTES.probabilidadEventoAlReposar;
  if (lugar === 'barco') return tabla[terreno === 'costa' ? 'costa' : TERRENO_DE_MAR_POR_DEFECTO] ?? 0;
  if (lugar === 'intemperie') return tabla[terreno ?? TERRENO_POR_DEFECTO] ?? tabla[TERRENO_POR_DEFECTO] ?? 0;
  return 0;
}

/** En una aldea solo se puede reposar con vínculo nativo o si eres amigo de esa aldea (7-dic). En cualquier otro sitio, siempre. */
export function sePuedeReposar(estado: Estado, sitio: Sitio): boolean {
  return sitio.lugar !== 'aldea' || tieneVinculoNativo(estado.jugador) || hayMarca(estado, 'aldea_amiga', sitio.hex);
}

/** PV que recupera el grupo con la acción: AJUSTES.curaAlReposar, +1 por cada barbero-cirujano. */
export function curaAlReposar(estado: Estado): number {
  return AJUSTES.curaAlReposar + ajusteDeSeguidores(estado.jugador, 'curaAlReposar');
}

/**
 * ACCIÓN: REPOSAR. Pasar el día recuperándose.
 *   1. En el barco o a la intemperie se mira si pasa algo (probabilidadDeEventoAlReposar). Si pasa,
 *      se devuelve ese evento y NO se cura nada.
 *   2. Si no pasa nada (o es un sitio seguro), el jugador y todos sus seguidores recuperan PV
 *      (ver curaAlReposar), sin pasar de su máximo.
 * Después, la partida pasa a la fase de comida.
 * Error si está en una aldea sin vínculo nativo ni ser su amigo (la interfaz la enseña desactivada).
 *
 * "sitio.terreno" (lo da el mapa) decide el riesgo a la intemperie; sin él, jungla.
 * NO toca el estado que recibe: devuelve uno nuevo.
 * Dados: en el barco o a la intemperie, 1 número si no pasa nada y 2 si hay evento. En sitio seguro, ninguno.
 */
export function reposar(estado: Estado, sitio: Sitio & { terreno?: Terreno }, dados: Dados): ResultadoAccion {
  comprobarQueSePuedeActuar(estado, 'reposar');
  if (!sePuedeReposar(estado, sitio)) {
    throw new Error('reposar: en una aldea solo se puede reposar con vínculo nativo o siendo amigo de la aldea');
  }

  const lista = listaDeEventosAlReposar(sitio.lugar);
  if (lista) {
    const evento = eventoAleatorio(sinEventosYaOcurridos(lista, estado), probabilidadDeEventoAlReposar(sitio.lugar, sitio.terreno), dados);
    if (evento !== null) {
      return { estado: cerrarFaseDeAccion(estado, dados), cambios: [], eventos: [evento], mensaje: TEXTO_REPOSO_INTERRUMPIDO };
    }
  }

  const resultado = aplicarEfectos(estado, [{ tipo: 'vida', cantidad: curaAlReposar(estado), destino: 'todos' }], dados);
  return { estado: cerrarFaseDeAccion(resultado.estado, dados), cambios: resultado.cambios, eventos: [], mensaje: TEXTO_REPOSO_TRANQUILO };
}
