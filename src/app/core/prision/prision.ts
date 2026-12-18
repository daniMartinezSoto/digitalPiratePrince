import { OBJETOS } from '../catalogos/cargar-objetos';
import type { Dados } from '../dados/dados';
import { aplicarEfectos } from '../efectos/aplicar-efectos';
import type { Cambio } from '../efectos/cambio';
import type { Estado } from '../estado/estado';
import { mapaDeLaPartida, vasABordo } from '../mapa/donde-estas';
import { distancia, mismaCasilla, sonVecinas, vecinas } from '../mapa/hexagonos';
import { casillaEn, type Coordenada } from '../mapa/mapa';
import { casillaBloqueada, mapaActual, rasgoEn, sitioEn } from '../mapa/sitio-actual';
import { esAgua } from '../turno/lugar';
import { llegar } from '../viaje/llegar';

// LA CÁRCEL (E023, 18-dic). Todo ocurre dentro del evento "arrestado": mientras está abierto no se puede hacer nada
// más, así que los días de cárcel los pasa el propio evento. No hay amanecer, comida ni descanso normales: las
// condiciones (tormenta, escorbuto, el mal a bordo...) se paran, la comida la pone la cárcel y no se recupera vida.
//
//   encarcelar:             te meten en la cárcel de un puerto: en el que estés a pie; si te cogen en otro sitio de tierra
//                           (una guarida, la jungla), en el más cercano; y en el mar, en uno al azar. El barco acaba en el
//                           agua, junto a ese puerto, y el jugador cuenta como a bordo: así en el mapa solo se mueve el
//                           barco (si no, el monigote cruzaba el mar andando).
//   condenar:               te confiscan el oro y los objetos (se guardan en mundo.prision, por si los recuperas).
//   condenar_baja_seguridad: lo mismo, en una prisión de la que es más fácil escapar.
//   pasar_la_noche:         un día más.
//   devolver:               recuperas lo confiscado, tal como estaba (con sus usos).
//   salir:                  apareces a bordo, junto al puerto, y empieza un día nuevo. Has pasado por el puerto: cuenta
//                           como llegar (queda visitado, se cura el escorbuto, puede ser la victoria...). Lo que no se
//                           haya devuelto se pierde.
export const PASOS_DE_PRISION = ['encarcelar', 'condenar', 'condenar_baja_seguridad', 'pasar_la_noche', 'devolver', 'salir'] as const;
export type PasoDePrision = (typeof PASOS_DE_PRISION)[number];

export interface ResultadoPrision {
  estado: Estado;
  cambios: Cambio[];
  eventos: string[]; // los que saltan al llegar al puerto (solo al salir)
}

const CONDICION_HAMBRE = 'hambre';

export function aplicarPrision(estado: Estado, paso: PasoDePrision, dados: Dados): ResultadoPrision {
  if (paso === 'encarcelar') return encarcelar(estado, dados);
  if (!estado.mundo.prision) throw new Error(`prisión: "${paso}" sin estar en la cárcel`);
  switch (paso) {
    case 'condenar':
      return condenar(estado, false, dados);
    case 'condenar_baja_seguridad':
      return condenar(estado, true, dados);
    case 'pasar_la_noche':
      return pasarLaNoche(estado, dados);
    case 'devolver':
      return devolver(estado, dados);
    case 'salir':
      return salir(estado, dados);
  }
}

/** El nombre del puerto donde está la cárcel. */
export function nombreDelPuertoDeLaCarcel(estado: Estado): string | undefined {
  if (!estado.mundo.prision) return undefined;
  const { col, fila } = estado.mundo.prision.puerto;
  return casillaEn(mapaActual(estado), col, fila)?.nombre;
}

function hayAlgo(confiscado: { oro: number; objetos: readonly unknown[] }): boolean {
  return confiscado.oro > 0 || confiscado.objetos.length > 0;
}

/** ¿Hay algo tuyo en el almacén de la prisión? (La huida: arriesgarse a recuperarlo o salir corriendo.) */
export function hayCosasConfiscadas(estado: Estado): boolean {
  const confiscado = estado.mundo.prision?.confiscado;
  return confiscado !== undefined && hayAlgo(confiscado);
}

function encarcelar(estado: Estado, dados: Dados): ResultadoPrision {
  const puerto = puertoDeLaCarcel(estado, dados);
  const posicionBarco = barcoJuntoA(estado, puerto, dados);
  const preso: Estado = { ...estado, mundo: { ...estado.mundo, posicion: { ...posicionBarco }, posicionBarco, accionEnCurso: null, prision: { puerto, dias: 1 } } };
  return { estado: preso, cambios: [], eventos: [] };
}

function aguaJuntoA(estado: Estado, c: Coordenada): Coordenada[] {
  const mapa = mapaDeLaPartida(estado);
  return vecinas(mapa, c).filter(v => esAgua(casillaEn(mapa, v.col, v.fila)!.terreno) && !casillaBloqueada(estado, v));
}

function puertoDeLaCarcel(estado: Estado, dados: Dados): Coordenada {
  const aqui = estado.mundo.posicion;
  if (rasgoEn(estado, aqui) === 'puerto' && aguaJuntoA(estado, aqui).length > 0) return { ...aqui };
  const puertos = mapaDeLaPartida(estado).casillas
    .map(c => ({ col: c.col, fila: c.fila }))
    .filter(c => rasgoEn(estado, c) === 'puerto' && aguaJuntoA(estado, c).length > 0);
  if (puertos.length === 0) throw new Error('prisión: este mapa no tiene ningún puerto con agua al lado');
  if (vasABordo(estado)) return puertos[dados.entero(0, puertos.length - 1)];
  // En tierra, el más cercano (si empatan varios, uno de ellos al azar).
  const menor = Math.min(...puertos.map(p => distancia(p, aqui)));
  const cercanos = puertos.filter(p => distancia(p, aqui) === menor);
  return cercanos[dados.entero(0, cercanos.length - 1)];
}

/** Si el barco ya está junto al puerto, se queda. Si no, a una casilla de agua vecina, mejor sin nada señalado en ella. */
function barcoJuntoA(estado: Estado, puerto: Coordenada, dados: Dados): Coordenada {
  const barco = estado.mundo.posicionBarco;
  if (sonVecinas(barco, puerto)) return { ...barco };
  const agua = aguaJuntoA(estado, puerto);
  const libres = agua.filter(c => !estado.mundo.marcas.some(m => m.tipo === 'evento' && mismaCasilla(m, c)));
  const donde = libres.length > 0 ? libres : agua;
  const { col, fila } = donde[dados.entero(0, donde.length - 1)];
  return { col, fila };
}

function condenar(estado: Estado, bajaSeguridad: boolean, dados: Dados): ResultadoPrision {
  const { oro, inventario } = estado.jugador;
  const antes = estado.mundo.prision!;
  const efectos = [
    { tipo: 'oro' as const, operacion: 'todo' as const },
    ...inventario.map(o => ({ tipo: 'perder_objeto' as const, objeto: o.id })),
  ];
  const sinNada = aplicarEfectos(estado, efectos, dados);
  // Una sola línea con todo lo que te quitan (y, aparte, la fama de lo que la daba: el loro).
  const otros = sinNada.cambios.filter(c => c.tipo !== 'objeto_perdido' && !(c.tipo === 'recurso' && c.recurso === 'oro'));
  const confiscado = {
    oro: (antes.confiscado?.oro ?? 0) + oro,
    objetos: [...(antes.confiscado?.objetos ?? []), ...inventario.map(o => ({ ...o }))],
  };
  const { bajaSeguridad: _antes, ...resto } = antes;
  const prision = { ...resto, confiscado, ...(bajaSeguridad ? { bajaSeguridad: true as const } : {}) };
  return {
    estado: { ...sinNada.estado, mundo: { ...sinNada.estado.mundo, prision } },
    cambios: [{ tipo: 'confiscado', oro, objetos: inventario.map(o => o.id) }, ...otros],
    eventos: [],
  };
}

/** En la cárcel dan de comer: se acaba el hambre que trajeras. */
function comerEnLaCarcel(estado: Estado, dados: Dados): { estado: Estado; cambios: Cambio[] } {
  const tieneHambre = estado.jugador.condiciones.some(c => c.id === CONDICION_HAMBRE);
  const { estado: tras, cambios } = tieneHambre
    ? aplicarEfectos(estado, [{ tipo: 'quitar_condicion', condicion: CONDICION_HAMBRE }], dados)
    : { estado, cambios: [] };
  return { estado: { ...tras, jugador: { ...tras.jugador, diasSinComer: 0 } }, cambios };
}

function pasarLaNoche(estado: Estado, dados: Dados): ResultadoPrision {
  const comido = comerEnLaCarcel(estado, dados);
  const { mundo } = comido.estado;
  return {
    estado: { ...comido.estado, mundo: { ...mundo, dia: mundo.dia + 1, prision: { ...mundo.prision!, dias: mundo.prision!.dias + 1 } } },
    cambios: comido.cambios,
    eventos: [],
  };
}

function devolver(estado: Estado, dados: Dados): ResultadoPrision {
  const { confiscado, ...prision } = estado.mundo.prision!;
  if (!confiscado) return { estado, cambios: [], eventos: [] };
  // Los objetos vuelven tal como estaban: no es ganarlos (los mágicos no dan otra vez su punto de fama).
  let actual: Estado = {
    ...estado,
    jugador: { ...estado.jugador, oro: estado.jugador.oro + confiscado.oro, inventario: [...estado.jugador.inventario, ...confiscado.objetos] },
    mundo: { ...estado.mundo, prision },
  };
  const cambios: Cambio[] = hayAlgo(confiscado) ? [{ tipo: 'devuelto', oro: confiscado.oro, objetos: confiscado.objetos.map(o => o.id) }] : [];
  // Los que dan fama mientras los llevas (el loro, la lira) la vuelven a dar.
  for (const { id } of confiscado.objetos) {
    const fama = OBJETOS.find(o => o.id === id)?.fama;
    if (!fama) continue;
    const otraVez = aplicarEfectos(actual, [{ tipo: 'fama', cantidad: fama, motivoDelJuego: 'objeto_famoso' }], dados);
    actual = otraVez.estado;
    cambios.push(...otraVez.cambios.map(c => (c.tipo === 'recurso' ? { ...c, objeto: id } : c)));
  }
  return { estado: actual, cambios, eventos: [] };
}

function salir(estado: Estado, dados: Dados): ResultadoPrision {
  const comido = comerEnLaCarcel(estado, dados);
  const puerto = nombreDelPuertoDeLaCarcel(comido.estado);
  const sitio = sitioEn(comido.estado, comido.estado.mundo.prision!.puerto, false);
  const llegada = llegar(comido.estado, { lugar: sitio.lugar, rasgo: sitio.rasgo, puertoPrincipal: sitio.puertoPrincipal }, dados);
  const cambios: Cambio[] = [
    ...comido.cambios,
    ...(llegada.puertoNuevo && puerto !== undefined ? [{ tipo: 'puerto_visitado' as const, puerto }] : []),
    ...llegada.cambios,
  ];
  const { prision: _cumplida, ...mundo } = llegada.estado.mundo;
  if (mundo.finPartida) return { estado: { ...llegada.estado, mundo }, cambios, eventos: [] };
  return {
    estado: {
      ...llegada.estado,
      mundo: { ...mundo, posicion: { ...mundo.posicionBarco }, dia: mundo.dia + 1, fase: 'inicio', nochePagada: false, comidaGratis: false },
    },
    cambios,
    eventos: llegada.eventos,
  };
}
