import type { CategoriaCondicion } from '../catalogos/condicion';
import type { IdTirada } from '../modificadores/id-tirada';
import type { Caracteristica } from '../chequeos/chequeo';
import type { EnemigoPedido, OpcionesDeCombate } from '../combate/combate';
import type { EfectoDefinicion } from '../tablas/efecto';
import type { Direccion } from '../mapa/hexagonos';
import type { PasoDePrision } from '../prision/prision';
import type { ResultadoDeGuarida } from '../guarida/explorada';

// FORMATO DE UN EVENTO (Sprint 10, paso 1). Cada evento vive en su propio archivo,
// data/eventos/<id>.json, y se carga en core/eventos/cargar-eventos.ts.
//
// Un evento es una mini-historia hecha de PASOS CON NOMBRE. Se empieza por el paso "inicio".
// Cada paso puede tener un texto y unos efectos, y luego UNA forma de seguir:
//
//   (nada)          → el evento termina (si hay algo que leer, sale "Continuar" antes).
//   "paso"          → continuar en otro paso de este evento:      "paso": "huida"
//   "evento"        → saltar a OTRO evento, sin volver:           "evento": "piratas_hostiles"
//   "llamar"        → resolver otro evento y VOLVER aquí; al volver se sigue en "paso" (si lo hay)
//                     o se termina:                                "llamar": "dano_en_la_bodega", "paso": "nada"
//   "opciones"      → el jugador elige (botones).
//   "tirada"        → se tiran dados y la fila que sale decide.
//   "chequeo"       → chequeo de Fuerza o Ingenio, con una salida si lo superas y otra si no.
//   "combate"       → combate normal; según cómo acabe (victoria, huida, derrota) se sigue por un lado u otro.
//   "combateNaval"  → combate naval contra un barco del catálogo.
//   "segun"         → según DÓNDE estés (a bordo, en un puerto o en otro sitio) se sigue por una rama u
//                     otra. Lo decide el juego solo: no hay botón.
//
// CANTIDAD DEL EVENTO (paso 7b): un paso puede llevar "cantidad": "1d6x5". Al entrar en él se tira y
// el número se guarda mientras dure el evento (cada vez que sale el evento, se vuelve a tirar). Se usa:
//   - en los textos (del paso, de las ramas y de los botones), escribiendo {cantidad};
//   - en los efectos, con "cantidad": "cantidad" (ganar esa cantidad) o "-cantidad" (perderla);
//   - en el requisito "oro": "cantidad" (tener al menos ese oro).
// Ejemplo (el guardia, E057): "Aceptará un soborno de {cantidad} monedas de oro".
//
// "opciones", "tirada", "chequeo", "combate" y "combateNaval" ya llevan dentro por dónde se sigue, así
// que no se pueden mezclar entre sí ni con "paso", "evento" o "llamar". El revisor lo comprueba.
//
// Las RAMAS (cada fila de una tirada, el éxito y el fallo de un chequeo, cómo acaba un combate) se
// escriben igual que un paso sencillo: texto, efectos y paso / evento / llamar.
//
// Ejemplo (un trozo del islote, E002):
//   "inicio": { "texto": "Navegando, descubres un pequeño islote...",
//               "opciones": [ { "texto": "Acercarte a explorarlo", "paso": "explorar" },
//                             { "texto": "Seguir navegando" } ] },
//   "explorar": { "tirada": { "dado": "2d6", "filas": [
//       { "min": 2, "max": 2, "texto": "Uy, parece que no es un islote...", "evento": "monstruo" },
//       { "min": 3, "max": 3, "texto": "Dañas tu embarcación.", "llamar": "dano_en_la_bodega", "paso": "nada" },
//       { "min": 11, "max": 11, "texto": "Un montón de fruta.", "efectos": [{ "tipo": "comida", "cantidad": "1d6x2" }] },
//       ... ] } },
//   "nada": { "texto": "En el islote no había nada." }

/** Lo que pasa al llegar a una rama: texto, efectos y por dónde se sigue. */
export interface Rama {
  // Lo que se cuenta al jugador ("El guardia te atrapa y te lleva a la prisión").
  texto?: string;

  // Efectos, escritos como en las tablas: [{ "tipo": "oro", "cantidad": "1d6x10" }].
  efectos?: EfectoDefinicion[];

  // true = recibes un amuleto maldito (E027), después de los efectos: tira bendición y maldición
  // (recibirAmuletoMaldito). Si ya llevas uno, no pasa nada. Si sale el deseo, se resuelve antes de seguir.
  amuletoMaldito?: boolean;

  // Mueve al jugador (con el barco, si va a bordo) en línea recta, después de los efectos (E011, las
  // velas dañadas: { "direccion": "NE", "pasos": 3 }). Usa desviar (core/viaje/mover.ts): a bordo solo
  // por agua y a pie solo por tierra; se para antes de lo que no valga o del borde. Lo que salte al
  // llegar (una condición que termina, una marca del mapa) se juega antes de seguir. "Al azar" = una
  // tirada de 1d6 con una fila por dirección (libro: 1 SE · 2 S · 3 NE · 4 SO · 5 NO · 6 N).
  desviar?: { direccion: Direccion; pasos: number };

  // Continuar en este paso del mismo evento.
  paso?: string;

  // Saltar a otro evento sin volver (el evento actual termina y lo sustituye el nuevo).
  evento?: string;

  // Solo con "evento": la primera tirada de ese evento se tira sola y no se enseña; se ve directamente
  // lo que toca (el 2 del tesoro mágico → un tesoro normal, decidido por el autor el 25-nov).
  tiradaOculta?: boolean;

  // Solo con "evento": empezar ese evento en este paso en vez de en "inicio" (7-dic). Perdidos lleva al
  // islote ya decidido a explorarlo: { "evento": "islote", "empezarEn": "explorar" }, sin volver a preguntar.
  empezarEn?: string;

  // Resolver otro evento y volver: al volver se sigue en "paso" o, sin "paso", se termina.
  llamar?: string;

  // El mensaje si los efectos de aquí te matan ("Das un último traspié..."). Si no lo tiene, se usa el
  // del evento; si tampoco, uno general según la causa.
  muerte?: string;

  // true = te echan de la casilla donde estás (a pie): queda BLOQUEADA para siempre (no puedes volver a
  // entrar) y te mandan a una casilla de tierra vecina al azar. A bordo no hace nada. Lo que salte al
  // llegar se juega antes de seguir. La audiencia con el capitán pirata (E045, 30-nov), en su guarida.
  echarDeLaCasilla?: true;

  // true = si este evento se juega DENTRO de un local (la taberna), la visita se acaba al volver a él:
  // te echan a patadas, se te lleva la guardia (beber y bailar, 30-nov).
  cerrarLocal?: true;

  // La cárcel (E023, 18-dic; qué hace cada uno, en core/prision/prision.ts): "encarcelar", "condenar"... Se aplica después
  // de los efectos. "encarcelar" cierra además los eventos que esperaban debajo (te sacan de la taberna, del palacio...).
  // En los textos, {puerto} es el puerto de la cárcel y {dias}, el día de prisión.
  prision?: PasoDePrision;

  // Qué pasa con la casilla de una guarida pirata al explorarla (E038, 18-dic): "neutral", "abandonada", "hostil",
  // "bloqueada" o "al_lado" (core/guarida/explorada.ts). Se aplica después de los efectos.
  guarida?: ResultadoDeGuarida;

  // Suma al dado de TODAS las tiradas que queden en este evento (14-dic). La carta de la hija del gobernador
  // (E044): +1 mientras dure la conversación. Se acumula con el de los chequeos con "sumaAlDado".
  bonoAlDado?: number;

  // Suma este número a la cantidad del evento (23-dic, la subasta, E084): cada puja fallida, el precio sube 10.
  subirCantidad?: number;

  // true = al ir a otro paso, se para en "Continuar" antes de enseñarlo. Sin esto, lo leído se queda
  // arriba y el paso siguiente sale debajo, en la misma pantalla (decidido por el autor el 22-nov).
  pausa?: boolean;
}

/** Un paso del evento: una rama que, además, puede pedir algo al jugador. */
export interface Paso extends Rama {
  opciones?: Opcion[];
  tirada?: TiradaDeEvento;
  chequeo?: ChequeoDeEvento;
  combate?: CombateDeEvento;
  combateNaval?: CombateNavalDeEvento;
  segun?: SegunDondeEstes;

  // Según si LLEVAS algo (un objeto del inventario, una condición o un seguidor de ese tipo, como en la
  // pandemia E020 con el barbero-cirujano; "saltarSiTiene" igual): se sigue solo
  // por "si" o por "no" (la que no está escrita = termina). Las sirenas (E015, decidido por el autor el
  // 26-nov): con la lira de las sirenas, te ofrecen curarte o llevarte hasta un cofre.
  //   "siTiene": { "id": "lira_de_las_sirenas", "si": { "paso": "la_lira" }, "no": { "paso": "el_canto" } }
  // "id" puede ser una lista: "si" en cuanto lleves cualquiera de ellos (la pandemia, E020: barbero-cirujano
  // o bruja vudú). Si lo encontrado es un seguidor, su nombre queda para los textos con {seguidor}, y
  // "perder_seguidor" con "seguidor": "{seguidor}" hace que se marche justo ese tipo.
  //   "siTiene": { "id": ["barbero_cirujano", "bruja_vudu"], "si": { "paso": "remedio" }, "no": { "paso": "la_enfermedad" } }
  // "bandera:<nombre>" mira una bandera de la partida (algo que ya pasó). La fama de liberar esclavos, solo
  // la primera vez (E008, 29-nov): "siTiene": { "id": "bandera:esclavos_liberados", "no": { ...fama y bandera } }
  siTiene?: { id: string | string[]; si?: Rama; no?: Rama };

  // Se tira al entrar en el paso y se guarda mientras dure el evento (ver arriba).
  cantidad?: string;

  // Un seguidor que se ofrece (3-dic): al entrar en el paso se sortea su tipo ("al_azar" o un id) y su
  // nombre, y quedan para los textos ({seguidor}, {tipoSeguidor}) y para "ganar_seguidor" con "{seguidor}".
  // Así el jugador sabe quién es antes de decidir si despide a otro (el polizón curado, E016).
  ofreceSeguidor?: string;

  // Abre un LOCAL (30-nov): un sitio con varias cosas que hacer, cada una con sus propias reglas (ver
  // core/eventos/local-taberna.ts). El paso espera hasta que el jugador sale; entonces el evento termina.
  //   "taberna": la taberna clandestina (E081): elige 2 de 5 (cartas, pulso, contratar un seguidor,
  //              buscar información y beber y bailar). No gasta el día.
  local?: TipoDeLocal;

  // Abre una TIENDA (30-nov): su id en data/tiendas/ ("bob", "mercante"). Como el local, el paso espera
  // hasta que el jugador sale; entonces el evento termina. Ver core/tiendas/tienda.ts.
  tienda?: string;

  // ELEGIR DIRECCIÓN (E010, decidido por el autor el 1-dic): el jugador elige hacia dónde avanzar exactamente
  // "pasos" casillas en línea recta (en el mapa o con botones). Solo se ofrecen las direcciones en las que
  // caben enteras; una isla por descubrir en el camino también vale (se para al lado y la avista). No se
  // puede rechazar. Tras moverse sigue su rama (texto, efectos, paso...). Si no cabe en ninguna dirección,
  // "sinSalida" (sin ella, termina sin más).
  //   "elegirDireccion": { "pasos": 3, "texto": "Avanzáis a toda vela.", "sinSalida": { "texto": "…" } }
  elegirDireccion?: ElegirDireccion;

  // Otra imagen desde este paso (ruta en public/), en lugar de la del evento. Se queda para los pasos
  // siguientes del mismo evento. Barco a la vista (E008, 30-nov): una imagen por barco.
  imagen?: string;

  // BUSCAR INFORMACIÓN desde un evento (14-dic): al entrar en el paso se tira UNA vez en la tabla de buscar
  // información del puerto (con los bonos del jugador y este "modificador") y se juega la fila: su texto y sus
  // efectos se leen aquí, y si la fila lleva a un evento (Bob, la taberna...), se juega encima y se vuelve para
  // seguir por "paso". Si sale un evento que ya está en marcha (el gobernador dentro del gobernador), se vuelve
  // a tirar. Para tirar dos veces, dos pasos seguidos. Escuchar tras una puerta en palacio (E042): +4.
  //   "buscarInformacion": { "modificador": 4 }, "paso": "siguiente"
  buscarInformacion?: { modificador?: number };

  // Una frase más según el SOBRENOMBRE del personaje (14-dic): se lee detrás del texto del paso. Si el tuyo no está,
  // no se añade nada. El gobernador y su hija (E042, E044) reconocen al personaje.
  //   "textoSegunSobrenombre": { "el_fuerte": "Dos escoltas se colocan a tu lado...", "el_maldito": "..." }
  textoSegunSobrenombre?: Record<string, string>;

  // UN SOSPECHOSO (21-dic, la traición, E030): al entrar en el paso se elige al azar a uno de tus seguidores que pueda
  // traicionarte (ni inseparables, ni el hermano, ni el mono). Su nombre sale en los textos con {sospechoso}, y
  // "perder_seguidor" con "{sospechoso}" hace que se marche justo él. Sin ninguno, {sospechoso} es este texto
  // ("tu contramaestre") y "perder_seguidor" no hace nada. "siTiene" con "sospechoso_es_seguidor" dice cuál de los dos es.
  // Mientras dure el evento, el sospechoso no cuenta en los "siTiene" de seguidores (no te ayuda: el diplomático).
  //   "sospechoso": "tu contramaestre"
  sospechoso?: string;

  // OPCIONES AL AZAR (22-dic, la bruja vudú, E066): al entrar en el paso se sortean este número de opciones de entre las
  // que se pueden elegir ahora (las que no llevan "siempre"), y solo se enseñan esas y las de "siempre". Cada vez que se
  // entra en el paso, otro sorteo. Los rituales de la bruja: tres de seis, y "Ninguno, gracias".
  opcionesAlAzar?: number;

  // Con "opcionesAlAzar" (23-dic, la subasta, E084): no sortear las que ya salieron en ese otro paso del mismo evento (con
  // las mismas opciones). Dos lotes seguidos, nunca el mismo.
  sinRepetirDe?: string;
}

export const TIPOS_DE_LOCAL = ['taberna'] as const;
export type TipoDeLocal = (typeof TIPOS_DE_LOCAL)[number];

/**
 * Según dónde estés: a bordo de tu barco, en un puerto (la guarida cuenta como puerto) o en cualquier
 * otro sitio. La rama que no se escriba es "no pasa nada": el evento termina.
 */
export interface SegunDondeEstes {
  barco?: Rama;
  puerto?: Rama;
  otro?: Rama;
}

/** Lo que se escribe en efectos y requisitos para usar la cantidad del evento. */
export const CANTIDAD_DEL_EVENTO = 'cantidad';
// El hueco del seguidor que ha encontrado un "siTiene": en los textos ("{seguidor} cumple") y en "perder_seguidor".
export const SEGUIDOR_DEL_EVENTO = '{seguidor}';
// El sospechoso de la traición (21-dic): en los textos y en "perder_seguidor". Y, en siTiene, si es uno de tus seguidores.
export const SOSPECHOSO_DEL_EVENTO = '{sospechoso}';
export const SOSPECHOSO_ES_SEGUIDOR = 'sospechoso_es_seguidor';
// Los que nunca son sospechosos (además de inseparables y vitales).
export const NUNCA_SOSPECHOSOS: readonly string[] = ['mono', 'zombi_pirata'];
// El tipo de ese seguidor, con su nombre de catálogo ("Navegante"), para los textos (3-dic).
export const TIPO_DE_SEGUIDOR_DEL_EVENTO = '{tipoSeguidor}';

/** Un botón de una elección. Al pulsarlo se aplican sus efectos y se sigue por donde diga. */
export interface Opcion {
  // Lo que pone el botón ("Deseo de riqueza. +200 monedas de oro").
  texto: string;

  // Condiciones para poder elegirla. Si no se cumplen, el botón sale desactivado con el motivo.
  requiere?: Requisitos;

  // true = "Hacerle sitio despidiendo a alguien" (decidido por el autor el 26-nov). Solo sale con el
  // grupo lleno y alguien a quien se pueda despedir (los inseparables no). Al elegirla, el jugador ve
  // sus seguidores ("Despedir a Bruno") y "Mejor no" (vuelve a las opciones). Al despedir a uno, se
  // aplican los efectos con ese "despedir" en el ganar_seguidor (lleva uno, y solo uno) y se sigue.
  hacerSitio?: boolean;

  // Con "opcionesAlAzar" en el paso (22-dic): esta sale siempre, no entra en el sorteo ("Ninguno, gracias").
  siempre?: true;

  efectos?: EfectoDefinicion[];
  paso?: string;
  evento?: string;
  llamar?: string;
  muerte?: string;
  pausa?: boolean;
}

/**
 * Lo que hace falta para elegir una opción. Todas las que se escriban se tienen que cumplir.
 * Se irán añadiendo según las pidan los eventos (lista cerrada: el revisor rechaza las que no existen).
 */
export interface Requisitos {
  // No llevar este objeto ("Obtén el ídolo antediluviano": si ya lo tienes, no se puede elegir).
  sinObjeto?: string;

  // Poder ganar un seguidor: que el grupo no esté lleno y que nada lo prohíba (hedor nauseabundo).
  // Decidido por el autor (22-nov) para el deseo de amistad: si no puede entrar, la opción sale desactivada.
  puedeGanarSeguidor?: true;

  // Que esa característica no esté ya al máximo (5, con el amuleto incluido): "+1 a fuerza" no se
  // puede elegir con fuerza 5 (decidido por el autor el 22-nov).
  puedeSubir?: 'fuerza' | 'ingenio';

  // Tener al menos este oro: un número fijo o "cantidad" (la cantidad del evento: el soborno del guardia).
  oro?: number | typeof CANTIDAD_DEL_EVENTO;

  // No tener más fama que esta (29-nov). La fragata de la marina (E008): con más de 2 de fama no te deja
  // saludarla ni ignorarla: esas opciones salen desactivadas ("Tu fama te precede") y solo queda luchar.
  famaMaxima?: number;

  // Que ese recurso no esté ya al máximo (29-nov): comprar esclavos (E082) con la tripulación completa, o
  // comida (la chalupa de E008) con la bodega llena, sale desactivado. Si falta poco, se puede comprar y
  // lo que no cabe se pierde (decidido por el autor).
  noLleno?: 'tripulacion' | 'comida';

  // Tener al menos esta comida (3-dic): bordear el paso rocoso (E012) cuesta 5; con menos, sale
  // desactivada y solo queda cruzarlo.
  comida?: number;

  // No tener ya esta condición (3-dic): elegir una mejora del barco (el capitán pirata, E045) que ya
  // llevas sale desactivada ("Ya lo tienes").
  sinCondicion?: string;

  // Tener esta condición (7-dic), también las que te dan el sobrenombre, un objeto o un seguidor: disculparte
  // en su lengua en el tabú sagrado pide "vinculo_nativo". Sin ella, sale desactivada.
  conCondicion?: string;

  // Que este objeto te quepa en el inventario (7-dic): el trueque de la aldea cobra la comida al aceptar, así que
  // si no cabe la opción sale desactivada ("tira algo para hacerle sitio"; tirar se puede con el evento abierto).
  cabeObjeto?: string;

  // Tener alguna condición de esta categoría (22-dic): anular maldiciones con la bruja vudú (E066) pide "maldicion".
  // Sin ninguna, sale desactivada ("No tienes ninguna maldición").
  conCategoria?: CategoriaCondicion;
}

export const REQUISITOS = ['sinObjeto', 'puedeGanarSeguidor', 'puedeSubir', 'oro', 'famaMaxima', 'noLleno', 'comida', 'sinCondicion', 'conCondicion', 'cabeObjeto', 'conCategoria'] as const;

/** Una tirada del evento: se tira "dado" (más el bonificador) y manda la fila que sale. */
/** Un paso de "elegir dirección": cuántas casillas, lo que pasa después (su rama) y si no hay salida. */
export interface ElegirDireccion extends Rama {
  pasos: number;
  sinSalida?: Rama;
}

/** Lo que deja tirar dos veces y elegir en una tirada de evento ("eligeEntreDosCon"). */
export const VENTAJAS_DE_TIRADA = ['navegacion'] as const;
export type VentajaDeTirada = (typeof VENTAJAS_DE_TIRADA)[number];

export interface TiradaDeEvento {
  dado: string;

  // Lo que pone el botón, con sabor (pedido por el autor el 22-nov: nunca "Tirar dados"):
  // "¿Aquel mentecato te está mirando mal?". La pantalla añade el dado: "(1d6)". Obligatorio.
  boton: string;

  // Número fijo que se suma ("+1 si vienes de la visión de la isla" se escribirá en su rama).
  modificador?: number;

  // Nombre de la tirada (los de IDS_TIRADA): suma además los bonificadores del jugador para esa tirada
  // (sobrenombre, objetos, seguidores, condiciones). El tesoro: "tesoro" (la muy mala suerte, −3).
  idTirada?: IdTirada;

  // Lo que pasa si, con los bonificadores, el total queda por debajo de 1 (0 o negativo). Sin él,
  // cuenta la primera fila. El tesoro con muy mala suerte: { "evento": "trampa" } (E029).
  siSaleMenosDe1?: Rama;

  // La tirada decide la CANTIDAD del evento, a la vista: el total por este número se guarda como
  // {cantidad} (el soborno del guardia: "1d6" con 5 = 5 a 30 monedas). Así se ve rodar el dado.
  guardarCantidad?: number;

  // La tirada se RESTA de la cantidad del evento, que nunca baja de 1 (18-dic). El diplomático regatea con el
  // guardia (E057): el soborno ya se ha tirado y él lo rebaja 1d6.
  restarCantidad?: true;

  // true = se tira sola al llegar a este paso, sin botón ni dados a la vista: se ve directamente lo que
  // toca (la fiesta, E007: después, 1d6 y con 5-6 aparece el borracho; decidido por el autor el 26-nov).
  // El "boton" se escribe igual (lo pide el revisor y lo usa la pantalla de pruebas si hiciera falta).
  oculta?: boolean;

  // true = se tira sola al llegar al paso, sin botón, pero con el dado a la vista (3-dic): la opción que
  // lleva aquí ya es la decisión ("Cruzar el paso", E012). Con el amuleto del destino, o con la ventaja
  // de "eligeEntreDosCon", espera al botón, para poder usarlos. El "boton" se escribe igual (es el que sale entonces).
  alEntrar?: true;

  // true = aquí no se puede usar el amuleto del destino (elegir el resultado). El amuleto maldito
  // (E027): sus dos dados son la bendición y la maldición; elegir un total no tiene sentido (26-nov).
  sinAmuletoDelDestino?: boolean;

  // Con esta ventaja, al pulsar el botón se tiran DOS dados y el jugador elige cuál vale (los vientos
  // fuertes, E009, decidido por el autor el 1-dic: con navegación eliges entre dos rumbos). Sin ella, la
  // tirada es normal. Los valores, en VENTAJAS_DE_TIRADA.
  eligeEntreDosCon?: VentajaDeTirada;

  // Las filas, como en las tablas: sin huecos ni solapes y cubriendo lo que saca el dado.
  // Si el resultado se sale (con bonificadores), cuenta la primera o la última fila.
  filas: FilaDeEvento[];
}

/** Una fila de una tirada: un rango del dado y su rama. */
export interface FilaDeEvento extends Rama {
  min: number;
  max: number;

  // Frase corta que solo se ve en la lista del amuleto del destino (7-dic). Obligatoria en las tiradas que
  // se ven cuando la fila no tiene texto, evento, efectos ni enemigos (si no, la lista diría "no pasa nada").
  resumen?: string;

  // "Vuelve a tirar": tras enseñar esta fila (y aplicar sus efectos), se tira otra vez en la misma tirada.
  volverATirar?: boolean;

  // Id de una condición o de un objeto: si el jugador YA lo tiene, esta fila no cuenta y pasa a la
  // siguiente (y así hasta una que valga; si es la última, a la anterior). La maldición (E022): si ya
  // tienes el maleficio del pirata y sale el 1, cuenta el 2. El tesoro mágico: el ídolo y la lira, uno solo.
  // También "bandera:<nombre>" (E024: si la ciudad perdida ya tiene su mapa, cuenta la isla, y al revés).
  saltarSiTiene?: string;

  // Un seguidor te libra de esta fila (E011, decidido por el autor el 26-nov: siempre, y si valen
  // varios, el primero de tu grupo). Si llevas uno de estos tipos, se lee el texto de la fila (el
  // problema que venía) y después el de "salvaSi", con {seguidor} cambiado por su nombre; y ahí se
  // termina: nada de los efectos, el movimiento ni por dónde seguía la fila.
  //   "salvaSi": { "seguidores": ["navegante", "cartografo"],
  //                "texto": "Pero {seguidor} mira las estrellas... {seguidor} te ha librado de «¡Perdidos!»." }
  salvaSi?: { seguidores: string[]; texto: string };

  // true = esta fila solo cuenta si el DADO, sin bonificadores, cae en ella; si se llega con ellos,
  // cuenta la fila anterior. El paso rocoso (E012, decidido por el autor el 26-nov): la fama, solo con
  // un 6 natural; un 5 con +1 cuenta como 5.
  soloNatural?: boolean;
}

/** Chequeo: 1d6 (+ modificador) ≤ la característica actual. */
export interface ChequeoDeEvento {
  caracteristica: Caracteristica;

  // Lo que pone el botón. Sin él: "Chequeo de Fuerza" / "Chequeo de Ingenio".
  boton?: string;

  // Se suma AL DADO: −1 lo hace más fácil, +1 más difícil (como en el pulso).
  modificador?: number;

  // true = se hace SOLO al llegar al paso, sin botón (30-nov): la opción que lleva aquí ya es la decisión
  // ("Intentar escaquearte" del impuesto del capitán pirata, E045). El dado se ve igual. Vale la trampa de
  // las tiradas ocultas.
  alEntrar?: true;

  // true = el chequeo SUMA AL DADO de la próxima tirada del evento (14-dic): +1 si lo superas, −1 si no.
  // Se acumula mientras dure el evento. Secuestrar al gobernador (E042): un chequeo de Fuerza y otro de
  // Ingenio, y después la tirada con lo que hayan sumado.
  sumaAlDado?: true;

  // true = se hace solo al llegar al paso y NO se enseña el dado (21-dic): el jugador solo lee lo que pasa. Los
  // piratas perdidos (E072): si lo superas, se unen a tu tripulación; si no, se despiden sin más.
  oculto?: true;

  exito: Rama;
  fallo: Rama;
}

/**
 * Un combate normal con enemigos del bestiario (o un encuentro). Se puede ajustar cada enemigo (ataque, resistencia,
 * cuántos, recompensa por cada uno) y el combate (si se puede huir, si es no mortal, sorpresa).
 * Si una salida no se escribe, el evento termina por ahí.
 */
export interface CombateDeEvento extends OpcionesDeCombate {
  // Contra quién se lucha: una lista fija de enemigos o un ENCUENTRO (una tablita de enemigos posibles,
  // data/encuentros.json: se tira el dado y sale con quién). Uno de los dos, nunca ambos.
  enemigos?: EnemigoPedido[];
  encuentro?: string;

  // Lo que pone el botón de luchar (sin él: "Luchar") y el de la tirada del encuentro (sin él:
  // "¿Contra quién luchas?"; la pantalla añade el dado).
  boton?: string;
  botonDelEncuentro?: string;

  victoria?: Rama;
  huida?: Rama;

  // Solo en combates no mortales ("noMortal": true): si caes, te quedas con 1 PV y sigues por aquí.
  // En uno normal, caer es perder la partida y no hay por dónde seguir.
  derrota?: Rama;
}

/** Un combate naval contra un barco del catálogo (data/barcos.json). */
export interface CombateNavalDeEvento {
  barco: string;
  // Lo que pone el botón de luchar (sin él: "Luchar").
  boton?: string;
  victoria?: Rama;

  // Huir de un combate naval ya lanza el daño en la bodega (E006) él solo; aquí, lo que pase después.
  huida?: Rama;
}

export interface Evento {
  // Identificador con nombre ("deseo"), el mismo que usan las tablas y las listas de terreno.
  id: string;

  // Lo que sale arriba de la ventana ("Deseo").
  titulo: string;

  // Ruta del dibujo. Opcional mientras no haya dibujos.
  imagen?: string;

  // true = solo puede salir una vez por partida. Después desaparece de las listas de terreno y
  // de las tiradas de otros eventos.
  unaVez?: boolean;
  // Como "unaVez", pero puede salir hasta este número de veces por partida (E028, tierra a la vista: 3 islas
  // nuevas como mucho, decidido por el autor el 1-dic). Se cuenta al empezar el evento.
  maxVeces?: number;

  // true = si sale varias veces seguidas a la vez, se juega UNA sola vez con sus efectos repetidos (29-nov):
  // dos barcos piratas derrotados = una ventana de "Recompensa del gobernador" con dos pagos de 1d6×10,
  // cada uno con su tirada. Para las llegadas de las condiciones acumulables.
  juntarRepetidos?: boolean;

  // Otros pasos por los que se puede entrar desde otro evento ("empezarEn"), si no se llega a ellos desde "inicio"
  // (18-dic: "arrestado" empieza distinto si te entregan unos piratas).
  entradas?: string[];

  // Los pasos, por su nombre. Tiene que haber uno llamado "inicio".
  pasos: Record<string, Paso>;

  // Solo para cotejar con el libro de papel ("E041").
  libro?: string;

  // El mensaje si mueres en este evento y la rama no trae el suyo.
  muerte?: string;
}

/** El paso por el que empieza todo evento. */
export const PASO_INICIAL = 'inicio';

/** En "siTiene", un id que empieza así mira una bandera de la partida: "bandera:esclavos_liberados". */
export const PREFIJO_BANDERA = 'bandera:';
// En "siTiene": "ventaja:navegacion" = ¿tiene navegación? (sobrenombre o seguidor navegante; E013, 2-dic).
export const PREFIJO_VENTAJA = 'ventaja:';
// En "siTiene": "agotado:tierra" = ese evento ya no puede salir (de una vez o con "maxVeces" llegado al tope; E013, 2-dic).
export const PREFIJO_AGOTADO = 'agotado:';
// "siTiene" con este id (7-dic): ¿NO cabe aquí una isla nueva? (ninguna casilla vecina de mar abierto libre, como
// pide crear_isla). Perdidos (E013): sin sitio, la visión lleva al islote en vez de a un espejismo.
export const SIN_SITIO_PARA_ISLA = 'sin_sitio_para_isla';
// "siTiene" con este id (10-dic): ¿la casilla donde estás puede pasar a ser un lugar nuevo? (tierra, sin rasgo, sin el
// barco, sin bloquear: lo que pide "cambiar_rasgo_aqui"). Los nativos amistosos (E055) solo te llevan a su aldea si cabe.
export const SITIO_LIBRE_AQUI = 'sitio_libre_aqui';
// En "siTiene" y "saltarSiTiene" (11-dic): "en_curso:ruinas" = ese evento está abierto DEBAJO de este (te ha llamado y
// espera a que acabes). El explorador perdido (E051) no te indica unas ruinas si vienes de unas ruinas.
export const PREFIJO_EN_CURSO = 'en_curso:';
// En "siTiene" (11-dic): "sobrenombre:el_nativo" = ¿es ese tu sobrenombre? (el explorador te ve como un salvaje).
export const PREFIJO_SOBRENOMBRE = 'sobrenombre:';
// "lugar:<lugar>" en siTiene (14-dic): qué hay en la casilla donde estás, a pie (aunque vayas a bordo): "lugar:puerto",
// "lugar:guarida"... (los de core/turno/lugar.ts). El gobernador: en su palacio, o de incógnito en una guarida.
export const PREFIJO_LUGAR = 'lugar:';
// "marca:<tipo>" en siTiene (14-dic): hay una marca de ese tipo en la casilla donde estás (core/estado/mundo.ts).
// La hija del gobernador de este puerto ya está enamorada (E044): "marca:hija_enamorada".
export const PREFIJO_MARCA = 'marca:';
// "algun_seguidor" en siTiene (14-dic): llevas algún seguidor, el que sea (también un inseparable o el hermano: pueden
// morir aunque no puedan marcharse). El secuestro del gobernador (E042): muere uno al azar; sin ninguno, te atrapan a ti.
export const ALGUN_SEGUIDOR = 'algun_seguidor';
// La cárcel (E023, 18-dic), en siTiene: "dias_preso:4" = hoy es tu cuarto día; y si es una prisión de baja seguridad.
export const PREFIJO_DIAS_PRESO = 'dias_preso:';
export const PRISION_DE_BAJA_SEGURIDAD = 'prision_de_baja_seguridad';
// Y si hay algo tuyo en el almacén de la prisión (la huida).
export const COSAS_CONFISCADAS = 'cosas_confiscadas';
// En siTiene (18-dic): la tripulación ya está al máximo. La huida de la cárcel: el motín se esconde si no da nada.
export const TRIPULACION_COMPLETA = 'tripulacion_completa';
// "tripulacion_hasta:10" en siTiene (18-dic): te quedan 10 marineros o menos. El motín (E019, 3) quita menos: un ajuste de
// dificultad que no se le dice al jugador.
export const PREFIJO_TRIPULACION_HASTA = 'tripulacion_hasta:';
// "fama_minima:6" en siTiene (18-dic): tienes 6 de fama o más. Y "guarida_en_el_mapa": aquí hay una guarida apuntada en el
// mapa (E038: si no entras, sigue ahí; una de un evento al azar se olvida).
export const PREFIJO_FAMA_MINIMA = 'fama_minima:';
// "oro_minimo:50" en siTiene (22-dic): llevas al menos ese oro. La deuda del contrabandista (E083): si no la pagas, arrestado.
export const PREFIJO_ORO_MINIMO = 'oro_minimo:';
export const GUARIDA_EN_EL_MAPA = 'guarida_en_el_mapa';
// En siTiene (21-dic): hay una casilla libre pegada a la tuya para la guarida de los piratas perdidos (E072).
export const SITIO_PARA_GUARIDA_AL_LADO = 'sitio_para_guarida_al_lado';
// En siTiene (22-dic): vas a bordo de tu barco (también atracado en un puerto). La ofrenda a Agwé (E066).
export const A_BORDO = 'a_bordo';
