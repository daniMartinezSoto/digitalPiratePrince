import type { AccionDisponible, MotivoNoDisponible } from '../../core/acciones/acciones-disponibles';
import type { Direccion, Rumbo } from '../../core/mapa/hexagonos';
import type { IdAccion, TiradaDeAccion } from '../../core/acciones/accion';
import { CONDICIONES } from '../../core/catalogos/cargar-condiciones';
import { HABILIDADES } from '../../core/catalogos/cargar-habilidades';
import { OBJETOS } from '../../core/catalogos/cargar-objetos';
import type { MotivoMercado } from '../../core/mercado/mercado';
import type { MotivoParaNoTirar, MotivoParaNoUsar } from '../../core/objetos/vista-inventario';
import type { RivalDePulso } from '../../core/guarida/pulso';
import type { Apuesta } from '../../core/guarida/apuestas';
import { TIPOS_SEGUIDOR } from '../../core/catalogos/cargar-seguidores';
import type { Cambio } from '../../core/efectos/cambio';
import type { Fase } from '../../core/estado/fase';
import type { Retrato } from '../../core/personaje/retrato';
import { nombreDeSobrenombre } from '../../core/personaje/hoja-de-personaje';
import type { TipoRecurso } from '../../core/tablas/efecto';
import type { EleccionDeComida } from '../../core/turno/comer';
import type { EleccionDeDescanso } from '../../core/turno/descansar';
import type { Lugar, Rasgo, Terreno } from '../../core/turno/lugar';
import type { FinPartida, MotivoDeFin } from '../../core/estado/fin-partida';
import { ENEMIGOS } from '../../core/catalogos/cargar-enemigos';
import { BARCOS } from '../../core/catalogos/cargar-barcos';
import { paloDe, rangoDe, type Palo } from '../../core/cartas/baraja';
import { EVENTOS } from '../../core/eventos/cargar-eventos';

// TEXTOS DE LA PANTALLA (pantalla de pruebas): traducen los datos que devuelven las reglas
// (cambios, motivos, ids...) a frases para el jugador. Son textos de pantalla, por eso van en ui/
// y no en core/ (las reglas devuelven datos, no mensajes). Servirán también para la interfaz bonita.

export const NOMBRE_DE_ACCION: Record<IdAccion, string> = {
  pescar: 'Pescar',
  cazar: 'Cazar',
  reposar: 'Reposar',
  ir_al_mercado: 'Ir al mercado',
  dar_discurso: 'Dar un discurso',
  contratar_marineros: 'Contratar marineros',
  buscar_seguidor: 'Buscar seguidor',
  rezar: 'Rezar',
  descansar_en_monasterio: 'Descansar en el monasterio',
  enterrar_tesoro: 'Enterrar tesoro',
  buscar_informacion: 'Buscar información',
  solicitar_audiencia: 'Solicitar audiencia',
  jugar_a_los_dados: 'Jugar a los dados',
  jugar_a_las_cartas: 'Jugar a las cartas',
  echar_un_pulso: 'Echar un pulso',
  investigar_naufragio: 'Investigar naufragio',
  registrar_ruinas: 'Registrar ruinas',
  mendigar: 'Mendigar',
  reparar: 'Reparar el barco',
  dibujar_mapa: 'Dibujar un mapa (30 de oro)',
};

export const NOMBRE_DE_LUGAR: Record<Lugar, string> = {
  barco: 'A bordo (mar)',
  puerto: 'Puerto',
  guarida: 'Guarida pirata (neutral)',
  aldea: 'Aldea',
  monasterio: 'Monasterio',
  intemperie: 'Al raso (tierra salvaje)',
};

export const NOMBRE_DE_FASE: Record<Fase, string> = {
  inicio: 'inicio del día',
  accion: 'acción',
  comida: 'comida',
  descanso: 'descanso',
};

export const NOMBRE_DE_TERRENO: Record<Terreno, string> = {
  alta_mar: 'Alta mar',
  costa: 'Costa',
  playa: 'Playa',
  jungla: 'Jungla',
  jungla_profunda: 'Jungla profunda',
};

const TEXTO_DE_FIN: Record<MotivoDeFin, string> = {
  vida: 'te has quedado sin vida',
  tripulacion: 'te has quedado sin tripulación',
  seguidor: 'ha muerto tu seguidor vital',
  evento: 'por un evento',
  abandono: 'has abandonado',
  fama_y_puertos: '¡fama y los cuatro puertos: eres una leyenda pirata!',
};

/** "VICTORIA: ¡fama y los cuatro puertos...!", "DERROTA: te has quedado sin vida". */
export function textoDeFin(fin: FinPartida): string {
  return `${fin.resultado === 'victoria' ? 'VICTORIA' : 'DERROTA'}: ${TEXTO_DE_FIN[fin.motivo]}`;
}

/**
 * POR QUÉ has muerto (22-nov, pedido por el autor), o null si no se sabe. Los eventos pueden traer su
 * propio mensaje escrito; si no, se escribe aquí según la causa.
 */
export function textoDeMuerte(fin: FinPartida): string | null {
  const causa = fin.causa;
  if (!causa) return null;
  const sinTripulacion = fin.motivo === 'tripulacion';
  switch (causa.tipo) {
    case 'evento': {
      if (causa.texto) return causa.texto;
      const titulo = EVENTOS.find(e => e.id === causa.evento)?.titulo ?? causa.evento;
      return sinTripulacion ? `Pierdes a tu última tripulación durante «${titulo}».` : `Tu aventura termina durante «${titulo}».`;
    }
    case 'combate': {
      const nombres = causa.enemigos.map(id => ENEMIGOS.find(e => e.id === id)?.nombre ?? id);
      return `Caes en combate contra ${unirConY(nombres.map(n => n.toLowerCase()))}. Tu aventura termina aquí.`;
    }
    case 'combate_naval': {
      const barco = BARCOS.find(b => b.id === causa.barco)?.nombre ?? causa.barco;
      return `Los cañones de ${barco.toLowerCase()} barren tu cubierta hasta que no queda nadie en pie.`;
    }
    case 'hambre':
      return sinTripulacion ? 'Tu tripulación muere de hambre.' : 'El hambre puede contigo: mueres de inanición.';
    case 'condicion': {
      const nombre = CONDICIONES.find(c => c.id === causa.condicion)?.nombre ?? causa.condicion;
      return sinTripulacion ? `«${nombre}» acaba con tu tripulación: no queda nadie a bordo.` : `«${nombre}» acaba contigo.`;
    }
    case 'accion': {
      const accion = (NOMBRE_DE_ACCION as Record<string, string>)[causa.accion] ?? causa.accion;
      return `Mueres al ${accion.charAt(0).toLowerCase()}${accion.slice(1)}.`;
    }
  }
}

function unirConY(nombres: readonly string[]): string {
  if (nombres.length <= 1) return nombres.join('');
  return `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}`;
}

export const NOMBRE_DE_RASGO: Record<Rasgo, string> = {
  naufragio: 'Naufragio',
  ruinas: 'Ruinas',
};

export const NOMBRE_DE_COMIDA: Record<EleccionDeComida, string> = {
  reservas: 'Comer de las reservas',
  pagar: 'Pagar la comida con oro',
  invitado: 'Comer invitado',
  superviviente: 'Conseguir comida (Superviviente)',
};

export const NOMBRE_DE_DESCANSO: Record<EleccionDeDescanso, string> = {
  a_bordo: 'Dormir a bordo',
  techo_solo: 'Dormir bajo techo (solo tú)',
  techo_todos: 'Dormir bajo techo (todo el grupo)',
  intemperie: 'Dormir al raso',
  tienda: 'Dormir en la tienda de campaña',
  convencer_nativos: 'Convencer a los nativos para dormir en la aldea',
};

export const NOMBRE_DE_RECURSO: Record<TipoRecurso, string> = {
  oro: 'oro',
  comida: 'comida',
  tripulacion: 'tripulación',
  vida: 'vida',
  fama: 'fama',
  fuerza: 'fuerza',
  ingenio: 'ingenio',
  vidaMax: 'vida máxima',
};

const TEXTO_DE_MOTIVO: Record<MotivoNoDisponible, string> = {
  sin_agua: 'Hay que estar a bordo o junto al agua',
  solo_salvaje: 'Solo en tierra salvaje',
  sin_vinculo_nativo: 'En una aldea, solo con vínculo nativo o si eres su amigo',
  solo_puerto: 'Solo en puertos y guaridas',
  prohibido: 'No puedes',
  tripulacion_al_maximo: 'Ya tienes toda la tripulación',
  sin_oro: 'No te llega el oro',
  grupo_lleno: 'El grupo está lleno',
  solo_monasterio: 'Solo en un monasterio',
  sin_maldiciones: 'No tienes ninguna maldición',
  nadie_herido: 'Nadie necesita descansar',
  tesoro_ya_enterrado: 'Ya has enterrado un tesoro aquí',
  solo_puerto_o_aldea: 'Solo en puertos, guaridas y aldeas',
  espera: 'Tienes que esperar',
  solo_puerto_aldea_o_guarida: 'Solo en puertos, aldeas y guaridas',
  audiencia_ya_concedida: 'Ya te concedieron audiencia aquí',
  audiencia_vetada: 'Aquí no quieren volver a verte',
  solo_guarida: 'Solo en guaridas piratas',
  sin_naufragio: 'Aquí no hay ningún naufragio',
  sin_ruinas: 'Aquí no hay ruinas',
  ya_explorado: 'Ya lo has explorado',
  sin_artista: 'Necesitas un artista en el grupo',
  sin_kit: 'Necesitas el kit de cabos, tablones y herramientas',
  solo_a_bordo: 'Solo a bordo de tu barco',
  sin_cartografo: 'Necesitas un cartógrafo en tu grupo',
  no_es_momento: 'No es el momento',
  combate_en_curso: 'Hay un combate en curso',
  evento_en_curso: 'Hay un evento en curso',
  accion_a_medias: 'Termina antes lo que has empezado',
  debes_salir: 'Aquí no te quieren: tienes que irte (viaja a otra casilla)',
};

/** "el_afortunado" con retrato de mujer → "La afortunada" (para la crónica). */
export function textoDeSobrenombre(id: string, retrato: Retrato): string {
  return nombreDeSobrenombre(id, retrato);
}

// Por qué no se puede usar o tirar un objeto (el inventario, 6-dic).
export const TEXTO_DE_MOTIVO_PARA_NO_USAR: Record<MotivoParaNoUsar, string> = {
  pasivo: 'No hace falta usarlo: funciona solo',
  se_usa_en_combate: 'Se usa en los combates',
  se_usa_en_evento: 'Se usa en los eventos',
  fin_partida: 'La partida ha terminado',
  combate: 'Estás en pleno combate',
  evento_en_curso: 'Primero termina lo que está pasando',
  no_es_fase_accion: 'Solo se usa en la fase de acción',
  accion_en_curso: 'Primero termina lo que estás haciendo',
  solo_en_puerto: 'Solo se puede usar en un puerto',
  audiencia_ya_concedida: 'El gobernador ya te recibió aquí',
  audiencia_vetada: 'Aquí no quieren volver a verte',
  vida_llena: 'Tienes la vida llena',
  sin_maldicion: 'No tienes ninguna maldición',
  sin_bendicion: 'No tienes ninguna bendición',
  sin_enfermedad: 'No tienes ninguna enfermedad',
  sin_clima: 'No hay ningún temporal',
  sin_mejora: 'No tienes ninguna mejora',
  sin_otra: 'Ahora no te sirve',
};

export const TEXTO_DE_MOTIVO_PARA_NO_TIRAR: Record<MotivoParaNoTirar, string> = {
  fin_partida: 'La partida ha terminado',
  combate: 'Estás en pleno combate',
  mochila_llena: 'Sin la mochila no te cabe lo que llevas: vacíala antes',
};

/** El contador de usos del cuadrado: "1 uso", "3 usos". */
export function textoDeUsos(usos: number): string {
  return `${usos} ${usos === 1 ? 'uso' : 'usos'}`;
}

export const TEXTO_DE_MOTIVO_DEL_MERCADO: Record<MotivoMercado, string> = {
  sin_oro: 'No te llega el oro',
  comida_al_maximo: 'Ya tienes toda la comida que cabe',
  sin_comida: 'No tienes comida',
  ya_comprado: 'Ya lo has comprado',
  no_cabe: 'No te cabe: tira algo del inventario para hacerle sitio',
};

export const NOMBRE_DEL_RIVAL: Record<RivalDePulso, string> = {
  borracho: 'un borracho (−1 al dado)',
  parroquiano: 'un parroquiano',
  campeon: 'el campeón de pulsos (+1 al dado)',
};

/** "10", "25"... o "Todo (73)". */
export function textoDeApuesta(apuesta: Apuesta, cantidad: number): string {
  return apuesta === 'todo' ? `Todo (${cantidad})` : `${cantidad}`;
}

const NOMBRE_DE_PALO: Record<Palo, string> = { clubs: 'tréboles', diamonds: 'diamantes', hearts: 'corazones', spades: 'picas' };

/** "hearts_Q" → "Q de corazones"; "spades_A" → "As de picas" (30-nov). */
export function nombreDeCarta(carta: string): string {
  const rango = rangoDe(carta);
  return `${rango === 'A' ? 'As' : rango} de ${NOMBRE_DE_PALO[paloDe(carta)]}`;
}

/** El dibujo de una carta, dentro de public/ (las reducidas de public/cartas/). */
export function imagenDeCarta(carta: string): string {
  return `cartas/${carta}.webp`;
}

/** El dorso de las cartas (boca abajo). */
export const DORSO_DE_CARTA = 'cartas/back_red.webp';

export function nombreDeTipoDeSeguidor(id: string): string {
  return TIPOS_SEGUIDOR.find(t => t.id === id)?.nombre ?? id;
}

export function nombreDeHabilidad(id: string): string {
  return HABILIDADES.find(h => h.id === id)?.nombre ?? id;
}

export function nombreDeObjeto(id: string): string {
  return OBJETOS.find(o => o.id === id)?.nombre ?? id;
}

/** Lo que hace un objeto (su descripción del catálogo): sale al pasar el ratón por encima. */
export function descripcionDeObjeto(id: string): string {
  return OBJETOS.find(o => o.id === id)?.descripcion ?? '';
}

export function nombreDeCondicion(id: string): string {
  return CONDICIONES.find(c => c.id === id)?.nombre ?? id;
}

/** "taberna_clandestina" → "taberna clandestina" (los eventos aún no tienen ficha con nombre). */
/** Lo que sale al hacer clic en una casilla con una marca dibujada (la carta de una cita, E035). */
/**
 * El texto de una marca con dibujo al hacer clic. Las de un mapa misterioso (E024) dicen adónde llevan solo si
 * llevas un cartógrafo AHORA (veDestino): "Mapa misterioso: Ruinas antiguas".
 */
export function textoDeMarca(condicion: string | undefined, evento?: string, veDestino = false): string {
  if (condicion === CONDICION_VISION) return `${nombreDeCondicion(condicion)}: un lugar señalado`;
  if (condicion === CONDICION_MAPA_MISTERIOSO) {
    return veDestino && evento !== undefined ? `${nombreDeCondicion(condicion)}: ${nombreDeDestinoDelMapa(evento)}` : `${nombreDeCondicion(condicion)}: un lugar señalado`;
  }
  return condicion !== undefined ? `${nombreDeCondicion(condicion)}: aquí debes reunirte con alguien` : 'Aquí hay algo señalado';
}

const CONDICION_MAPA_MISTERIOSO = 'mapa_misterioso';
// La visión de la bruja vudú (E066): como el mapa, pero el cartógrafo no sabe leerla.
const CONDICION_VISION = 'vision_de_los_espiritus';

// Adónde puede llevar un mapa misterioso (E024), con el nombre que le pone el cartógrafo.
const DESTINOS_DEL_MAPA: Record<string, string> = {
  escondite: 'Escondite entre las rocas',
  cofre: 'Un cofre escondido',
  ruinas: 'Ruinas antiguas',
  guarida_pirata: 'Una cueva pirata',
  cueva: 'Una cueva natural',
  ciudad_perdida: 'La ciudad perdida',
  isla_misteriosa: 'La isla misteriosa',
};

export function nombreDeDestinoDelMapa(evento: string): string {
  return DESTINOS_DEL_MAPA[evento] ?? nombreDeEvento(evento);
}

/** Lo que hay en una isla nueva de "tierra a la vista" (E028). */
const QUE_HAY_EN_LA_ISLA: Partial<Record<string, string>> = {
  puerto: 'un puerto',
  aldea: 'una aldea nativa',
  naufragio: 'los restos de un naufragio',
  ruinas: 'unas ruinas antiguas',
  guarida_pirata: 'una guarida pirata',
  monasterio: 'un monasterio',
};

/** Las seis direcciones del mapa, para los botones ("Hacia el nordeste"). Elegir dirección, E010. */
export const NOMBRE_DE_DIRECCION: Record<Direccion, string> = { N: 'el norte', NE: 'el nordeste', SE: 'el sudeste', S: 'el sur', SO: 'el suroeste', NO: 'el noroeste' };

const NOMBRE_DE_RUMBO: Record<Rumbo, string> = { N: 'norte', NE: 'noreste', E: 'este', SE: 'sureste', S: 'sur', SO: 'suroeste', O: 'oeste', NO: 'noroeste' };

/** "Apuntas el mapa en tu carta: a unas 5 casillas al noreste. En mitad del mar: debe de ser un islote. Tu cartógrafo lo reconoce: Ruinas antiguas." */
function textoDeMapaApuntado(cambio: { distancia?: number; rumbo?: Rumbo; enElAgua?: boolean; destinoVisible?: boolean; evento?: string }): string {
  const donde = `Apuntas el lugar en tu carta: a unas ${cambio.distancia} casillas al ${NOMBRE_DE_RUMBO[cambio.rumbo!]}.`;
  const islote = cambio.enElAgua ? ' Está en mitad del mar: debe de ser un islote.' : '';
  const destino = cambio.destinoVisible && cambio.evento !== undefined ? ` Tu cartógrafo lo reconoce: ${nombreDeDestinoDelMapa(cambio.evento)}.` : '';
  return donde + islote + destino;
}

export function nombreDeEvento(id: string): string {
  return id.replaceAll('_', ' ');
}

/** Por qué no se puede: "No puedes: Hedor nauseabundo", "Tienes que esperar (falta 1 día)". */
export function textoDeMotivo(accion: AccionDisponible): string {
  if (!accion.motivo) {
    return '';
  }
  const base = TEXTO_DE_MOTIVO[accion.motivo];
  if (accion.motivo === 'prohibido' && accion.condiciones?.length) {
    return `${base}: ${accion.condiciones.map(nombreDeCondicion).join(', ')}`;
  }
  if (accion.motivo === 'espera' && accion.faltanDias !== undefined) {
    return `${base} (falta${accion.faltanDias === 1 ? '' : 'n'} ${accion.faltanDias} día${accion.faltanDias === 1 ? '' : 's'})`;
  }
  return base;
}

/** "dados 3 + 4 (+1) = 8 · Buena pesca." */
export function describirTirada(tirada: Pick<TiradaDeAccion, 'dados' | 'modificador' | 'total' | 'texto'>): string {
  const modificador = tirada.modificador === 0 ? '' : ` (${tirada.modificador > 0 ? '+' : ''}${tirada.modificador})`;
  const texto = tirada.texto ? ` · ${tirada.texto}` : '';
  return `dados ${tirada.dados.join(' + ')}${modificador} = ${tirada.total}${texto}`;
}

function conSigno(numero: number): string {
  return numero > 0 ? `+${numero}` : `${numero}`;
}

/**
 * Los nombres de los seguidores por su id ("forzudo_1" → "Rufus"), ANTES y DESPUÉS del cambio.
 * Hace falta separarlos porque un id se puede reutilizar: si despides a forzudo_1 y entra otro
 * forzudo, el nuevo vuelve a ser forzudo_1. Quien se va se nombra con lo de antes; quien llega, con lo de después.
 */
export interface NombresDeSeguidores {
  antes: Record<string, string>;
  despues: Record<string, string>;
}

/** Un cambio en una frase: "+5 comida (de 2 a 7)", "Ganas: Ungüento", "Ahora tienes: Tormenta (3 turnos)". */
/**
 * Por qué ha cambiado un recurso, si se sabe. En la fama, siempre (27-nov): "· Por derrotar a la criatura de
 * tu barco", "· Por conseguir un objeto mágico: Lira de las sirenas"...
 */
function porQueCambia(cambio: Extract<Cambio, { tipo: 'recurso' }>): string {
  if (cambio.porque !== undefined) return ` · ${cambio.porque}`;
  const objeto = cambio.objeto !== undefined ? nombreDeObjeto(cambio.objeto) : undefined;
  switch (cambio.motivo) {
    case 'contable':
      return ' (el contable)';
    case 'objeto_magico':
      return objeto ? ` · Por conseguir un objeto mágico: ${objeto}` : ' (objeto mágico)';
    case 'objeto_famoso':
      if (!objeto) return ' (objeto)';
      return cambio.despues > cambio.antes ? ` · Por llevar contigo: ${objeto}` : ` · Ya no llevas: ${objeto}`;
    case 'tesoro_enterrado':
      return ' · Por enterrar un tesoro';
    case 'campeon_de_pulsos':
      return ' · Por vencer al campeón de pulsos';
    case 'tres_aldeas_amigas':
      return ' · Por hacerte amigo de tres aldeas';
    default:
      return '';
  }
}

/** "50 monedas de oro, Loro parlante y Biblia" (lo que confiscan o devuelven en la cárcel). */
function listaDeCosas(oro: number, objetos: readonly string[]): string {
  const cosas = [...(oro > 0 ? [oro === 1 ? '1 moneda de oro' : `${oro} monedas de oro`] : []), ...objetos.map(nombreDeObjeto)];
  return cosas.length < 2 ? cosas.join('') : `${cosas.slice(0, -1).join(', ')} y ${cosas[cosas.length - 1]}`;
}

export function describirCambio(cambio: Cambio, nombres: NombresDeSeguidores = { antes: {}, despues: {} }): string {
  const deAntes = (id: string) => nombres.antes[id] ?? nombres.despues[id] ?? id;
  const deDespues = (id: string) => nombres.despues[id] ?? nombres.antes[id] ?? id;
  switch (cambio.tipo) {
    case 'recurso': {
      return `${conSigno(cambio.despues - cambio.antes)} ${NOMBRE_DE_RECURSO[cambio.recurso]} (de ${cambio.antes} a ${cambio.despues})${porQueCambia(cambio)}`;
    }
    case 'resistencia_seguidor':
      return `${deDespues(cambio.seguidor)}: ${conSigno(cambio.despues - cambio.antes)} resistencia (de ${cambio.antes} a ${cambio.despues})`;
    case 'seguidor_muerto':
      return `${cambio.nombre ?? deAntes(cambio.seguidor)} ha muerto`;
    case 'seguidor_se_marcha':
      return `${cambio.nombre ?? deAntes(cambio.seguidor)} se marcha`;
    case 'seguidor_se_une':
      return `${deDespues(cambio.seguidor)} se une al grupo`;
    case 'seguidor_no_se_une': {
      const tipo = TIPOS_SEGUIDOR.find(t => t.id === cambio.tipoSeguidor)?.nombre ?? cambio.tipoSeguidor;
      return `${tipo} no se une (${cambio.motivo === 'grupo_lleno' ? 'el grupo está lleno' : 'no puedes tener seguidores nuevos'})`;
    }
    case 'seguidor_despedido':
      return `Despides a ${cambio.nombre ?? deAntes(cambio.seguidor)}`;
    case 'objeto_ganado':
      return `Ganas: ${nombreDeObjeto(cambio.objeto)}`;
    case 'objeto_no_cabe':
      return `No te cabe: ${nombreDeObjeto(cambio.objeto)}`;
    case 'objeto_perdido':
      return `Pierdes: ${nombreDeObjeto(cambio.objeto)}`;
    case 'objeto_tirado':
      return `Tiras: ${nombreDeObjeto(cambio.objeto)}`;
    case 'objeto_usado':
      return `Usas: ${nombreDeObjeto(cambio.objeto)} (quedan ${cambio.usosRestantes} usos)`;
    case 'objeto_agotado':
      return OBJETOS.find(o => o.id === cambio.objeto)?.textoAlAgotarse ?? `Se agota: ${nombreDeObjeto(cambio.objeto)}`;
    case 'objeto_vendido':
      return `Vendes: ${nombreDeObjeto(cambio.objeto)}`;
    case 'condicion_puesta': {
      const turnos = cambio.turnos === undefined ? '' : ` (${cambio.turnos} turnos)`;
      // Las partes (el amuleto maldito), con lo que hace cada una: "Carisma (Puedes llevar 1 seguidor más.)".
      const partes = cambio.partes?.length
        ? ` [${cambio.partes.map(p => `${nombreDeCondicion(p)} (${CONDICIONES.find(c => c.id === p)?.descripcion ?? ''})`).join(' + ')}]`
        : '';
      const veces = cambio.veces === undefined ? '' : ` ×${cambio.veces}`;
      return `Ahora tienes: ${nombreDeCondicion(cambio.condicion)}${veces}${turnos}${partes}`;
    }
    case 'cita_marcada':
      if (cambio.distancia !== undefined && cambio.rumbo !== undefined) return textoDeMapaApuntado(cambio);
      return `${nombreDeCondicion(cambio.condicion)}: la cita está marcada en el mapa (casilla ${cambio.col},${cambio.fila})`;
    case 'isla_creada':
      if (cambio.rasgo === 'isla_misteriosa') return 'Es una isla cubierta de selva y rodeada de leyendas: ¡la isla misteriosa! Queda apuntada en tu carta; desembarca en ella si te atreves.';
      if (cambio.rasgo === 'ciudad_perdida') return 'Entre la selva de la isla asoman las torres de una ciudad olvidada: ¡la ciudad perdida! Queda apuntada en tu carta.';
      return `En la isla hay ${QUE_HAY_EN_LA_ISLA[cambio.rasgo] ?? 'algo'}${cambio.nombre ? ` (${cambio.nombre})` : ''}. Queda apuntada en tu carta para el resto de la partida.`;
    case 'lugar_revelado':
      return `Apuntas el lugar en tu carta: ${QUE_HAY_EN_LA_ISLA[cambio.rasgo] ?? 'algo'}, a unas ${cambio.distancia} casillas al ${NOMBRE_DE_RUMBO[cambio.rumbo]}.`;
    case 'lugar_sin_sitio':
      return 'Pero por más que preguntas, nadie sabe decirte dónde están: los ancianos se pierden en sus recuerdos.';
    case 'confiscado':
      return cambio.oro === 0 && cambio.objetos.length === 0 ? 'No llevas nada que puedan confiscarte' : `Te confiscan: ${listaDeCosas(cambio.oro, cambio.objetos)}`;
    case 'devuelto':
      return cambio.oro === 0 && cambio.objetos.length === 0 ? 'No había nada tuyo que recuperar' : `Recuperas: ${listaDeCosas(cambio.oro, cambio.objetos)}`;
    case 'puerto_visitado':
      return `Has pasado por ${cambio.puerto}: cuenta como puerto visitado`;
    case 'aldea_amiga':
      return 'Te has hecho amigo de esta aldea: a partir de ahora podrás descansar aquí siempre que quieras.';
    case 'hospitalidad':
      return 'Esta noche comes y duermes gratis.';
    case 'isla_sin_sitio':
      return 'Pero al acercaros, la isla se desvanece entre la bruma: no era más que un espejismo.';
    case 'desvio_bloqueado':
      return cambio.aBordo ? 'La costa os corta el paso en esa dirección: conseguís mantener el barco donde estaba.' : 'No hay por dónde seguir en esa dirección: te quedas donde estabas.';
    case 'condicion_quitada':
      if (cambio.quedan !== undefined) return `Gastas uno: ${nombreDeCondicion(cambio.condicion)} (te quedan ${cambio.quedan})`;
      return `Ya no tienes: ${nombreDeCondicion(cambio.condicion)}`;
    case 'condicion_no_puesta':
      return `No puedes recibir otro: ${nombreDeCondicion(cambio.condicion)} (ya lo llevas)`;
    case 'turnos_perdidos':
      return `Pierdes ${cambio.cantidad} fase${cambio.cantidad === 1 ? '' : 's'} de acción`;
    case 'bandera':
      return `(se apunta: ${cambio.bandera})`;
    case 'fin_partida':
      return `FIN DE LA PARTIDA · ${textoDeFin(cambio.fin)}`;
  }
}
