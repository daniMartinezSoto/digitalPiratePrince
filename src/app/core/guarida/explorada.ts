import type { Dados } from '../dados/dados';
import type { Cambio } from '../efectos/cambio';
import type { Estado } from '../estado/estado';
import { conMarca, hayMarca } from '../estado/marcas';
import type { Marca } from '../estado/mundo';
import { casillasParaIslaNueva, casillasParaLugarNuevo, enMarAbierto } from '../mapa/citas';
import { mapaDeLaPartida, vasABordo } from '../mapa/donde-estas';
import { vecinas } from '../mapa/hexagonos';
import { casillaEn, type Coordenada, type RasgoDelMapa } from '../mapa/mapa';
import { casillaBloqueada, rasgoEn } from '../mapa/sitio-actual';
import { esAgua, type Terreno } from '../turno/lugar';
import { llegar } from '../viaje/llegar';
import { echarAVecinaAlAzar } from '../viaje/mover';

// QUÉ PASA CON LA CASILLA AL EXPLORAR UNA GUARIDA PIRATA (E038, 18-dic). La del mapa está siempre ahí hasta que entras; la
// que sale en un evento al azar solo se apunta si entras y resulta neutral u hostil.
//   neutral:    la casilla es una guarida neutral para el resto de la partida (un puerto pirata) y te quedas dentro, a pie.
//               En el MAR, pasa a ser tierra (un islote) y el barco queda amarrado en una casilla de agua pegada.
//   abandonada: si estaba en el mapa, desaparece: queda solo su terreno.
//   hostil:     no te quieren ver más: bloqueada para siempre, con una X como las aldeas, y te echan a una casilla vecina.
//   bloqueada:  como hostil, pero sin moverte (te llevan preso y la cárcel ya te mueve).
//   al_lado:    unos piratas te llevan a la suya (E072, 21-dic): neutral en una casilla libre PEGADA a la tuya, y tú dentro.
//               A bordo, en la costa de al lado o, sin ella, en un islote nuevo; el barco no se mueve. Sin sitio, nada
//               (se pregunta antes con "siTiene": "sitio_para_guarida_al_lado").
// En el mar nunca se bloquea nada (podría cerrar el paso del barco). Donde ya hay otro sitio (un puerto, una aldea, una
// guarida que ya es neutral...) no se toca: la neutral se pone en la casilla libre más cercana, y las demás no dejan rastro.
export const RESULTADOS_DE_GUARIDA = ['neutral', 'abandonada', 'hostil', 'bloqueada', 'al_lado'] as const;
export type ResultadoDeGuarida = (typeof RESULTADOS_DE_GUARIDA)[number];

export interface ResultadoExplorada {
  estado: Estado;
  cambios: Cambio[];
  eventos: string[];
}

// Sitios que una guarida nunca sustituye. (Un naufragio o unas ruinas, sí: la ciudad pirata escondida entre las ruinas.)
const SITIOS_INTOCABLES: readonly RasgoDelMapa[] = ['puerto', 'aldea', 'monasterio', 'ciudad_perdida', 'isla_misteriosa'];
const TERRENO_DEL_ISLOTE: Terreno = 'jungla';

/** ¿Hay aquí una guarida apuntada en el mapa? (Si no entras, sigue ahí; una de un evento al azar se olvida.) */
export function hayGuaridaEnElMapa(estado: Estado): boolean {
  const aqui = estado.mundo.posicion;
  return !vasABordo(estado) && rasgoEn(estado, aqui) === 'guarida_pirata' && !hayMarca(estado, 'guarida_neutral', aqui);
}

export function explorarGuarida(estado: Estado, resultado: ResultadoDeGuarida, dados: Dados): ResultadoExplorada {
  const igual: ResultadoExplorada = { estado, cambios: [], eventos: [] };
  const aBordo = vasABordo(estado);
  const aqui = { ...estado.mundo.posicion };
  const rasgo = rasgoEn(estado, aqui);
  const intocable = (rasgo !== undefined && SITIOS_INTOCABLES.includes(rasgo)) || (!aBordo && hayMarca(estado, 'guarida_neutral', aqui));

  switch (resultado) {
    case 'neutral':
      if (aBordo) return neutralEnElMar(estado, dados);
      if (!intocable) return { ...igual, estado: ponerNeutral(estado, aqui) };
      return neutralCerca(estado, dados) ?? igual;
    case 'abandonada':
      return hayGuaridaEnElMapa(estado) ? { ...igual, estado: conRasgo(estado, aqui, 'ninguno') } : igual;
    case 'hostil':
    case 'bloqueada': {
      if (aBordo || intocable) return igual;
      const bloqueada = conMarca(conRasgo(estado, aqui, 'guarida_pirata'), 'casilla_bloqueada', aqui);
      if (resultado === 'bloqueada') return { ...igual, estado: bloqueada };
      const fuera = echarAVecinaAlAzar(bloqueada, dados);
      return { estado: fuera.estado, cambios: fuera.cambios, eventos: fuera.eventos };
    }
    case 'al_lado': {
      const sitios = casillasParaGuaridaAlLado(estado);
      if (sitios.length === 0) return igual;
      const donde = sitios[dados.entero(0, sitios.length - 1)];
      const enElAgua = esAgua(casillaEn(mapaDeLaPartida(estado), donde.col, donde.fila)!.terreno);
      const con = ponerNeutral(estado, donde, enElAgua ? TERRENO_DEL_ISLOTE : undefined);
      const dentro: Estado = { ...con, mundo: { ...con.mundo, posicion: donde } };
      if (!aBordo) return { ...igual, estado: dentro };
      // Has bajado a tierra: cuenta como llegar (el escorbuto se cura).
      const llegada = llegar(dentro, { lugar: 'guarida' }, dados);
      return { estado: llegada.estado, cambios: llegada.cambios, eventos: llegada.eventos };
    }
  }
}

/**
 * Las casillas pegadas a la tuya donde cabe la guarida a la que te llevan (E072): tierra libre; a bordo, sin jungla
 * profunda (el barco no puede atracar junto a ella) y, si no hay tierra, mar abierto donde surja un islote.
 */
export function casillasParaGuaridaAlLado(estado: Estado): Coordenada[] {
  const tierra = casillasParaLugarNuevo(estado, [1, 1]);
  if (!vasABordo(estado)) return tierra;
  const mapa = mapaDeLaPartida(estado);
  const atracable = tierra.filter(c => casillaEn(mapa, c.col, c.fila)!.terreno !== 'jungla_profunda');
  return atracable.length > 0 ? atracable : casillasParaIslaNueva(estado).map(({ col, fila }) => ({ col, fila }));
}

function conRasgo(estado: Estado, { col, fila }: Coordenada, rasgo: RasgoDelMapa | 'ninguno', terreno?: Terreno): Estado {
  if (terreno === undefined && rasgoEn(estado, { col, fila }) === rasgo) return estado;
  const marca: Marca = { col, fila, tipo: 'rasgo_cambiado', rasgo, ...(terreno !== undefined ? { terreno } : {}) };
  return { ...estado, mundo: { ...estado.mundo, marcas: [...estado.mundo.marcas, marca] } };
}

function ponerNeutral(estado: Estado, c: Coordenada, terreno?: Terreno): Estado {
  const conGuarida = conRasgo(estado, c, 'guarida_pirata', terreno);
  return hayMarca(conGuarida, 'guarida_neutral', c) ? conGuarida : conMarca(conGuarida, 'guarida_neutral', c);
}

/** En un puerto, una aldea...: la guarida queda en la casilla de tierra libre más cercana (a 1 o 2), y tú en ella. */
function neutralCerca(estado: Estado, dados: Dados): ResultadoExplorada | null {
  const libres = [1, 2].map(d => casillasParaLugarNuevo(estado, [d, d])).find(l => l.length > 0);
  if (!libres) return null;
  const { col, fila } = libres[dados.entero(0, libres.length - 1)];
  const con = ponerNeutral(estado, { col, fila });
  return { estado: { ...con, mundo: { ...con.mundo, posicion: { col, fila } } }, cambios: [], eventos: [] };
}

/**
 * En el mar: si estás en mar abierto, el islote es tu casilla y el barco se aparta a una de agua pegada. Cerca de la costa,
 * mejor una casilla vecina de mar abierto (para no cerrar un paso estrecho), y el barco no se mueve.
 */
function neutralEnElMar(estado: Estado, dados: Dados): ResultadoExplorada {
  const mapa = mapaDeLaPartida(estado);
  const aqui = { ...estado.mundo.posicion };
  const alLado = enMarAbierto(mapa, aqui) ? [] : casillasParaIslaNueva(estado);
  let islote = aqui;
  let barco = aqui;
  if (alLado.length > 0) {
    const c = alLado[dados.entero(0, alLado.length - 1)];
    islote = { col: c.col, fila: c.fila };
  } else {
    const conAgua = vecinas(mapa, aqui).filter(c => esAgua(casillaEn(mapa, c.col, c.fila)!.terreno) && !casillaBloqueada(estado, c));
    if (conAgua.length === 0) return { estado, cambios: [], eventos: [] };
    const sinNada = conAgua.filter(c => !estado.mundo.marcas.some(m => m.tipo === 'evento' && m.col === c.col && m.fila === c.fila));
    const donde = sinNada.length > 0 ? sinNada : conAgua;
    const c = donde[dados.entero(0, donde.length - 1)];
    barco = { col: c.col, fila: c.fila };
  }
  const con = ponerNeutral(estado, islote, TERRENO_DEL_ISLOTE);
  const dentro: Estado = { ...con, mundo: { ...con.mundo, posicion: { ...islote }, posicionBarco: { ...barco } } };
  // Has bajado a tierra: cuenta como llegar (el escorbuto se cura).
  const llegada = llegar(dentro, { lugar: 'guarida' }, dados);
  return { estado: llegada.estado, cambios: llegada.cambios, eventos: llegada.eventos };
}
