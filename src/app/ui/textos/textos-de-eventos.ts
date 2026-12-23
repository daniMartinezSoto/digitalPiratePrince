import type { ActividadDeTaberna, Lectura, ResultadoEnElLocal } from '../../core/estado/pila-eventos';
import type { MotivoEnLaTaberna } from '../../core/locales/taberna';
import type { MotivoEnLaTienda } from '../../core/tiendas/consultas';
import type { Articulo } from '../../core/tiendas/tienda';
import { ENEMIGOS } from '../../core/catalogos/cargar-enemigos';
import type { OpcionVisible, ResultadoPosible, VistaDelEvento } from '../../core/eventos/motor';
import { RECURSOS, type EfectoDefinicion, type TipoRecurso } from '../../core/tablas/efecto';
import { describirCambio, NOMBRE_DE_RECURSO, NOMBRE_DEL_RIVAL, nombreDeCarta, nombreDeCondicion, nombreDeEvento, nombreDeObjeto, nombreDeTipoDeSeguidor, type NombresDeSeguidores } from './textos';

// TEXTOS DE LOS EVENTOS (pantalla de pruebas, Sprint 10): lo que se lee en la ventana de eventos y
// lo que se apunta en el registro. Solo traducen lo que devuelve el motor a frases.

/** Por qué una opción sale desactivada. */
/** Lo que pone el botón de una opción. En la lista de "hacer sitio": "Despedir a Bruno (Forzudo)" o "Mejor no". */
export function textoDeOpcion(opcion: OpcionVisible): string {
  if (opcion.despide) return `Despedir a ${opcion.despide.nombre} (${nombreDeTipoDeSeguidor(opcion.despide.tipo)})`;
  if (opcion.volver) return 'Mejor no';
  return opcion.texto;
}

export const TEXTO_DE_MOTIVO_DE_OPCION: Record<NonNullable<OpcionVisible['motivo']>, string> = {
  sin_maldicion: 'No tienes ninguna maldición',
  ya_lo_tienes: 'Ya lo tienes',
  grupo_lleno: 'Tu grupo está lleno',
  prohibido: 'No puedes tener más seguidores',
  al_maximo: 'Ya está al máximo',
  ya_ocurrio: 'Eso ya ocurrió',
  sin_oro: 'No tienes suficiente oro',
  demasiada_fama: 'Tu fama te precede: no te dejarán marchar',
  tripulacion_completa: 'Tu tripulación está completa',
  comida_llena: 'Tu bodega de comida está llena',
  sin_comida: 'No tienes suficiente comida',
  falta_condicion: 'Te falta lo necesario',
  no_cabe: 'No te cabe: tira algo para hacerle sitio',
};

export const NOMBRE_DE_CARACTERISTICA: Record<'fuerza' | 'ingenio', string> = { fuerza: 'Fuerza', ingenio: 'Ingenio' };

const NOMBRE_DE_RESULTADO: Record<NonNullable<Lectura['combate']>, string> = {
  victoria: 'has vencido',
  huida: 'has huido',
  derrota: 'has caído',
};

/** "🎲 4 (+1) = 5" (con "elegido con el amuleto del destino" si toca). */
export function describirTiradaDeEvento(tirada: NonNullable<Lectura['tirada']>): string {
  // Con el amuleto del destino no se tira: se elige el resultado.
  if (tirada.elegida) return `Resultado elegido con el amuleto del destino: ${tirada.total}`;
  const modificador = tirada.modificador === 0 ? '' : ` (${tirada.modificador > 0 ? '+' : ''}${tirada.modificador})`;
  const elegida = tirada.elegida ? ' (elegido con el amuleto del destino)' : tirada.trucada ? ' (trampa de prueba)' : '';
  return `Dados: ${tirada.dados.join(' + ')}${modificador} = ${tirada.total}${elegida}`;
}

/** "Chequeo de Fuerza: sacas 2 (necesitas 3 o menos): superado". */
export function describirChequeo(chequeo: NonNullable<Lectura['chequeo']>): string {
  const modificador = chequeo.modificador === 0 ? '' : ` ${chequeo.modificador > 0 ? '+' : '−'} ${Math.abs(chequeo.modificador)} = ${chequeo.total}`;
  const nombre = NOMBRE_DE_CARACTERISTICA[chequeo.caracteristica];
  return `Chequeo de ${nombre}: sacas ${chequeo.dado}${modificador} (necesitas ${chequeo.valor} o menos): ${chequeo.superado ? 'superado' : 'fallado'}`;
}

/** Cómo acabó el combate que lanzó el evento. */
export function describirResultadoDeCombate(resultado: NonNullable<Lectura['combate']>): string {
  return `Combate: ${NOMBRE_DE_RESULTADO[resultado]}`;
}

/** Todas las líneas de una lectura: dados, chequeo, combate, texto y cambios (sin sangría). */
export function lineasDeLectura(lectura: Lectura | null, nombres: NombresDeSeguidores): string[] {
  if (!lectura) return [];
  return [
    ...(lectura.tirada ? [describirTiradaDeEvento(lectura.tirada)] : []),
    ...(lectura.chequeo ? [describirChequeo(lectura.chequeo)] : []),
    ...(lectura.combate ? [describirResultadoDeCombate(lectura.combate)] : []),
    ...(lectura.evitado ? ['Usas la mano de mono: el evento no llega a ocurrir.'] : []),
    ...(lectura.local ? describirLoDelLocal(lectura.local) : []),
    ...(lectura.texto ? [lectura.texto] : []),
    ...sinUsoRepetido(lectura.cambios).map(c => describirCambio(c, nombres)),
  ];
}

/** Si un objeto se agota, sobra el "Usas: X (quedan 0 usos)" de justo antes: ya lo dice el texto de agotarse. */
function sinUsoRepetido(cambios: Lectura['cambios']): Lectura['cambios'] {
  return cambios.filter(c => !(c.tipo === 'objeto_usado' && c.usosRestantes === 0 && cambios.some(o => o.tipo === 'objeto_agotado' && o.objeto === c.objeto)));
}

/** Para el registro: el título y lo que ha pasado, con sangría, más los eventos pendientes. */
export function lineasDeEvento(titulo: string, lecturas: readonly Lectura[], pendientes: readonly string[], nombres: NombresDeSeguidores): string[] {
  return [titulo, ...lecturas.flatMap(l => lineasDeLectura(l, nombres)).map(l => '  ' + l), ...pendientes.map(e => `  Evento pendiente: ${nombreDeEvento(e)}`)];
}

/**
 * Todo lo que enseña ahora la ventana, en orden: lo de los pasos anteriores (que se queda arriba, sin
 * "Continuar") y lo de ahora. Para el registro.
 */
export function lecturasDeLaVista(vista: VistaDelEvento | null): Lectura[] {
  if (!vista) return [];
  return [...vista.anteriores, ...(vista.lectura ? [vista.lectura] : [])];
}

/**
 * La etiqueta de un resultado al elegir con el amuleto del destino: "1: Un tentáculo se desploma...",
 * "4: Cofre" (el título del evento al que lleva), "3-4: +1d6x10 oro" (sus efectos) o sus enemigos.
 */
export function etiquetaDeResultado(resultado: ResultadoPosible): string {
  const rango = resultado.min === resultado.max ? `${resultado.min}` : `${resultado.min}-${resultado.max}`;
  return `${rango}: ${contenidoDeResultado(resultado)}`;
}

function contenidoDeResultado(r: ResultadoPosible): string {
  if (r.resumen) return r.resumen;
  if (r.texto) return r.texto;
  if (r.evento) return r.evento.titulo ?? nombreDeEvento(r.evento.id);
  if (r.efectos?.length) return r.efectos.map(describirEfectoDefinicion).join(', ');
  if (r.enemigos?.length) return r.enemigos.map(e => `${e.cantidad ?? 1} × ${ENEMIGOS.find(x => x.id === e.enemigo)?.nombre ?? e.enemigo}`).join(', ');
  return 'no pasa nada';
}

/** Un efecto tal como se escribe en el JSON, resumido: "+1d6x10 oro", "vida al máximo", "Ganas: Ungüento". */
export function describirEfectoDefinicion(efecto: EfectoDefinicion): string {
  const e = efecto as Record<string, unknown>;
  const tipo = String(e['tipo']);
  if ((RECURSOS as readonly string[]).includes(tipo)) {
    const recurso = NOMBRE_DE_RECURSO[tipo as TipoRecurso];
    switch (e['operacion']) {
      case 'maximo':
        return `${recurso} al máximo`;
      case 'mitad':
        return `pierdes la mitad de ${recurso}`;
      case 'todo':
        return `pierdes todo ${recurso}`;
      case 'fijar':
        return `${recurso} a ${String(e['cantidad'])}`;
      case 'tope':
        return `${recurso} a ${String(e['cantidad'])} como mucho`;
      default: {
        const cantidad = String(e['cantidad']);
        return `${cantidad.startsWith('-') ? cantidad : '+' + cantidad} ${recurso}`;
      }
    }
  }
  if (tipo === 'ganar_objeto') return e['objeto'] === 'al_azar' ? 'Ganas un objeto al azar' : `Ganas: ${nombreDeObjeto(String(e['objeto']))}`;
  if (tipo === 'perder_objeto') return `Pierdes: ${nombreDeObjeto(String(e['objeto']))}`;
  return tipo.replaceAll('_', ' ');
}

// --- La taberna clandestina (30-nov) ---

export const NOMBRE_DE_ACTIVIDAD_DE_TABERNA: Record<ActividadDeTaberna, string> = {
  cartas: 'Jugar a las cartas (Mayor o menor)',
  pulso: 'Echar un pulso',
  contratar: 'Buscar a alguien que se una a ti',
  informacion: 'Buscar información',
  beber: 'Beber y bailar',
};

export const TEXTO_DE_MOTIVO_EN_LA_TABERNA: Record<MotivoEnLaTaberna, string> = {
  ya_hecha: 'Ya lo has hecho',
  no_quedan: 'Ya has hecho dos cosas',
  sin_oro: 'No tienes oro',
  grupo_lleno: 'Tu grupo está lleno',
  prohibido: 'No puedes tener más seguidores',
};

const RESULTADO_DE_LA_JUGADA = { acierto: '¡aciertas!', fallo: 'fallas', empate: 'empate: sigue la mano' } as const;

/** Lo que ha pasado dentro de la taberna, en frases. */
export function describirLoDelLocal(local: ResultadoEnElLocal): string[] {
  switch (local.actividad) {
    case 'pulso':
      return [`Pulso (apuestas ${local.apostado}): se sienta ${NOMBRE_DEL_RIVAL[local.rival]} (dado ${local.dadoRival}) → ${local.gana ? '¡GANAS!' : 'pierdes'}`];
    case 'cartas':
      if (local.jugada) {
        const j = local.jugada;
        return [`Cartas: ${nombreDeCarta(j.anterior)} → ${nombreDeCarta(j.nueva)} (dijiste ${j.eleccion}): ${RESULTADO_DE_LA_JUGADA[j.resultado]}`];
      }
      if (local.carta) return [`Cartas: apuestas ${local.apostado} y sale el ${nombreDeCarta(local.carta)}`];
      return local.ganancia > 0 ? [`Te plantas y cobras ${local.ganancia}`] : [];
    case 'contratar':
      if (local.contratado) return [`${local.nombre} se une a ti.`];
      if (local.rechazado) return [`Le dices a ${local.nombre} que no.`];
      if (local.seguidor) return [`Se ofrece ${local.nombre} (${nombreDeTipoDeSeguidor(local.seguidor)}), por ${local.precio} de oro.`];
      return [];
    case 'informacion':
      return [];
    case 'compra':
      if (local.que === 'comida') return [`Compras ${local.cantidad} de comida por ${local.precio} de oro.`];
      if (local.que === 'mejora') return [`Compras ${nombreDeCondicion(local.id!)} por ${local.precio} de oro.`];
      return [`Compras ${nombreDeObjeto(local.id!)} por ${local.precio} de oro.`];
    case 'venta':
      return [`Vendes ${nombreDeObjeto(local.objeto)} por ${local.precio} de oro.`];
  }
}

// --- Las tiendas (30-nov) ---

export const TEXTO_DE_MOTIVO_EN_LA_TIENDA: Record<MotivoEnLaTienda, string> = {
  sin_oro: 'No tienes suficiente oro',
  ya_comprado: 'Ya lo has comprado',
  no_cabe: 'No te cabe en el inventario',
  ya_la_tienes: 'Ya la tienes',
  comida_llena: 'Tu bodega de comida está llena',
};

/** El nombre de un artículo de una tienda ("Ron", "Cañones buenos", "Comida"). */
export function nombreDeArticulo(articulo: Articulo): string {
  if (articulo.tipo === 'comida') return 'Comida';
  if (articulo.tipo === 'mejora') return nombreDeCondicion(articulo.condicion);
  return nombreDeObjeto(articulo.objeto);
}
