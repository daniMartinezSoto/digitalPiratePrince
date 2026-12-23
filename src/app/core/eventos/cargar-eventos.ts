import type { Evento } from './evento';

import deseo from '../../data/eventos/deseo.json';
import piratasHostiles from '../../data/eventos/piratas_hostiles.json';
import guardia from '../../data/eventos/guardia.json';
import borracho from '../../data/eventos/borracho.json';
import cofre from '../../data/eventos/cofre.json';
import tesoro from '../../data/eventos/tesoro.json';
import tesoroMagico from '../../data/eventos/tesoro_magico.json';
import trampa from '../../data/eventos/trampa.json';
import maldicion from '../../data/eventos/maldicion.json';
import amuletoMaldito from '../../data/eventos/amuleto_maldito.json';
import danoEnLaBodega from '../../data/eventos/dano_en_la_bodega.json';
import fiesta from '../../data/eventos/fiesta.json';
import imprevisto from '../../data/eventos/imprevisto.json';
import rocas from '../../data/eventos/rocas.json';
import objeto from '../../data/eventos/objeto.json';
import sirenas from '../../data/eventos/sirenas.json';
import polizon from '../../data/eventos/polizon.json';
import pandemia from '../../data/eventos/pandemia.json';
import monstruo from '../../data/eventos/monstruo.json';
import escondite from '../../data/eventos/escondite.json';
import botella from '../../data/eventos/botella.json';
import nativoDeLaBotella from '../../data/eventos/nativo_de_la_botella.json';
import naufragoDeLaBotella from '../../data/eventos/naufrago_de_la_botella.json';
import cartaDeLaHija from '../../data/eventos/carta_de_la_hija.json';
import mapaMisterioso from '../../data/eventos/mapa_misterioso.json';
import islaAvistada from '../../data/eventos/isla_avistada.json';
import vientosFuertes from '../../data/eventos/vientos_fuertes.json';
import vientosFavorables from '../../data/eventos/vientos_favorables.json';
import tierra from '../../data/eventos/tierra.json';
import perdidos from '../../data/eventos/perdidos.json';
import islote from '../../data/eventos/islote.json';
import naufragoDelIslote from '../../data/eventos/naufrago_del_islote.json';
import cofreDelMapa from '../../data/eventos/cofre_del_mapa.json';
import caceria from '../../data/eventos/caceria.json';
import tabuSagrado from '../../data/eventos/tabu_sagrado.json';
import historiasJuntoAlFuego from '../../data/eventos/historias_junto_al_fuego.json';
import trueque from '../../data/eventos/trueque.json';
import esqueleto from '../../data/eventos/esqueleto.json';
import esqueletos from '../../data/eventos/esqueletos.json';
import restosAntiguos from '../../data/eventos/restos_antiguos.json';
import botinPirataMaldito from '../../data/eventos/botin_pirata_maldito.json';
import pirataMaldito from '../../data/eventos/pirata_maldito.json';
import ruinasPirataMaldito from '../../data/eventos/ruinas_pirata_maldito.json';
import piratasEsqueleto from '../../data/eventos/piratas_esqueleto.json';
import barcoMaldito from '../../data/eventos/barco_maldito.json';
import cueva from '../../data/eventos/cueva.json';
import nativosHostiles from '../../data/eventos/nativos_hostiles.json';
import nativos from '../../data/eventos/nativos.json';
import ritual from '../../data/eventos/ritual.json';
import explorador from '../../data/eventos/explorador.json';
import tripulacionEnterrandoTesoro from '../../data/eventos/tripulacion_enterrando_tesoro.json';
import piratasPerdidos from '../../data/eventos/piratas_perdidos.json';
import traicion from '../../data/eventos/traicion.json';
import cartografo from '../../data/eventos/cartografo.json';
import brujaVudu from '../../data/eventos/bruja_vudu.json';
import visionDeLosEspiritus from '../../data/eventos/vision_de_los_espiritus.json';
import contrabandista from '../../data/eventos/contrabandista.json';
import cobroDeLaDeuda from '../../data/eventos/cobro_de_la_deuda.json';
import subastaSecreta from '../../data/eventos/subasta_secreta.json';
import poderDeLaAmistad from '../../data/eventos/poder_de_la_amistad.json';
import ruinas from '../../data/eventos/ruinas.json';
import ruinasMasAntiguas from '../../data/eventos/ruinas_mas_antiguas.json';
import objetoSinSitio from '../../data/eventos/objeto_sin_sitio.json';
import elMal from '../../data/eventos/el_mal.json';
import escorbuto from '../../data/eventos/escorbuto.json';
import tormenta from '../../data/eventos/tormenta.json';
import jovenGuerrero from '../../data/eventos/joven_guerrero.json';
import escorbutoCurado from '../../data/eventos/escorbuto_curado.json';
import marinerosEnElPuerto from '../../data/eventos/marineros_en_el_puerto.json';
import barco from '../../data/eventos/barco.json';
import mercadoDeEsclavos from '../../data/eventos/mercado_de_esclavos.json';
import tabernaClandestina from '../../data/eventos/taberna_clandestina.json';
import beberYBailar from '../../data/eventos/beber_y_bailar.json';
import audienciaCapitanPirata from '../../data/eventos/audiencia_capitan_pirata.json';
import arrestado from '../../data/eventos/arrestado.json';
import motin from '../../data/eventos/motin.json';
import guaridaPirata from '../../data/eventos/guarida_pirata.json';
import ciudadPirata from '../../data/eventos/ciudad_pirata.json';
import marinerosPorTuMando from '../../data/eventos/marineros_por_tu_mando.json';
import marinerosPorTuClemencia from '../../data/eventos/marineros_por_tu_clemencia.json';
import audienciaGobernador from '../../data/eventos/audiencia_gobernador.json';
import hijaDelGobernador from '../../data/eventos/hija_del_gobernador.json';
import audienciaJefeAldea from '../../data/eventos/audiencia_jefe_aldea.json';
import bobVendedorAmbulante from '../../data/eventos/bob_vendedor_ambulante.json';
import tiendaDelMercante from '../../data/eventos/tienda_del_mercante.json';
import esclavosVendidos from '../../data/eventos/esclavos_vendidos.json';
import recompensaDelGobernador from '../../data/eventos/recompensa_del_gobernador.json';

// Los JSON llegan sin tipos. Aquí, y solo aquí, le decimos que son eventos.
// El test del cargador comprueba con el revisor que de verdad lo sean.

/**
 * Todos los eventos programados (Sprint 10).
 * PARA AÑADIR UN EVENTO:
 *   1. Escribe data/eventos/<id>.json (el formato está explicado en core/eventos/evento.ts).
 *   2. Añade aquí su import y ponlo en la lista de abajo.
 * Nada más: el test del cargador lo revisa automáticamente. Mientras un evento no esté aquí,
 * el juego lo enseña como "pendiente".
 */
export const EVENTOS: readonly Evento[] = [
  deseo as Evento, piratasHostiles as Evento, guardia as Evento, borracho as Evento,
  // Sprint 12, bloque 1 (tesoros)
  cofre as Evento, tesoro as Evento, tesoroMagico as Evento, trampa as Evento, maldicion as Evento, amuletoMaldito as Evento,
  // Sprint 12, bloque 2 (mar con tablas)
  danoEnLaBodega as Evento, fiesta as Evento, imprevisto as Evento, rocas as Evento, objeto as Evento, sirenas as Evento, polizon as Evento,
  pandemia as Evento, monstruo as Evento, escondite as Evento, botella as Evento,
  // Las citas de los mensajes de la botella (E035): saltan al entrar en la casilla marcada (27-nov).
  nativoDeLaBotella as Evento, naufragoDeLaBotella as Evento, cartaDeLaHija as Evento,
  mapaMisterioso as Evento, islaAvistada as Evento,
  // Sprint 12, bloque 4 (mar con mapa)
  vientosFuertes as Evento, vientosFavorables as Evento, tierra as Evento, perdidos as Evento,
  islote as Evento, naufragoDelIslote as Evento, cofreDelMapa as Evento, caceria as Evento, tabuSagrado as Evento, historiasJuntoAlFuego as Evento, trueque as Evento, esqueleto as Evento, esqueletos as Evento, restosAntiguos as Evento, botinPirataMaldito as Evento, pirataMaldito as Evento, ruinasPirataMaldito as Evento, piratasEsqueleto as Evento, barcoMaldito as Evento, cueva as Evento, ruinas as Evento, ruinasMasAntiguas as Evento,
  // Sprint 12, bloque 5b (los del islote)
  nativosHostiles as Evento, nativos as Evento, ritual as Evento, explorador as Evento, tripulacionEnterrandoTesoro as Evento, piratasPerdidos as Evento, traicion as Evento, cartografo as Evento, brujaVudu as Evento, visionDeLosEspiritus as Evento, contrabandista as Evento, cobroDeLaDeuda as Evento, subastaSecreta as Evento, poderDeLaAmistad as Evento,
  // Sprint 12, bloque 7 (cárcel, guarida y motín)
  arrestado as Evento, guaridaPirata as Evento, ciudadPirata as Evento, motin as Evento, marinerosPorTuMando as Evento, marinerosPorTuClemencia as Evento,
  // Sprint 12, bloque 6 (audiencias)
  audienciaGobernador as Evento, hijaDelGobernador as Evento, audienciaJefeAldea as Evento,
  // "No te cabe" de las acciones (registrar ruinas...): ver core/eventos/objeto-sin-sitio.ts (6-dic)
  objetoSinSitio as Evento,
  // Los que ponen una condición (si ya la tienes, empeora: −1d6 de tripulación; 27-nov)
  elMal as Evento, escorbuto as Evento, tormenta as Evento,
  // Seguidores que llegan: siempre se pregunta y se puede despedir a uno (26-nov)
  jovenGuerrero as Evento,
  // Avisos al llegar: las condiciones que se quitan al llegar lo cuentan con su propio evento (26-nov).
  escorbutoCurado as Evento, marinerosEnElPuerto as Evento,
  // Sprint 12, bloque 3: el encuentro con un barco (E008), un paso por barco (29-nov)
  barco as Evento, esclavosVendidos as Evento, recompensaDelGobernador as Evento,
  // Sprint 12, bloque 3b: las cadenas del barco (29-nov)
  mercadoDeEsclavos as Evento, tabernaClandestina as Evento, beberYBailar as Evento, audienciaCapitanPirata as Evento,
  // Las tiendas (paso "tienda": data/tiendas/), 30-nov
  bobVendedorAmbulante as Evento, tiendaDelMercante as Evento,
];

/** ¿Está programado este evento? (Si no, el juego lo enseña como pendiente.) */
export function existeEvento(id: string): boolean {
  return EVENTOS.some(e => e.id === id);
}

/** Devuelve el evento con ese id. Si no existe, avisa con un error que lista los disponibles. */
export function obtenerEvento(id: string): Evento {
  const evento = EVENTOS.find(e => e.id === id);
  if (!evento) {
    const disponibles = EVENTOS.map(e => e.id).join(', ');
    throw new Error(`No existe el evento "${id}". Eventos programados: ${disponibles}`);
  }
  return evento;
}
