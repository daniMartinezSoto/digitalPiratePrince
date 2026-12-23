import type { ResultadoChequeo } from '../chequeos/chequeo';
import type { EnemigoPedido } from '../combate/combate';
import type { Cambio } from '../efectos/cambio';
import type { ResultadoCombate } from './combate';
import type { JugadaDeMayorOMenor, MesaDeCartas } from './mundo';

// LA PILA DE EVENTOS (Sprint 10, paso 2). Va dentro del estado (mundo.pilaEventos), así que un
// guardado a mitad de un evento lo conserva: al volver, la ventana sale exactamente donde estaba.
//
// Cada nivel de la pila es un MARCO: un evento y el paso en el que va. El de arriba es el que se
// está jugando. Los de debajo esperan:
//   - un evento que ha LLAMADO a otro ("llamar") y volverá cuando ese termine;
//   - eventos que el juego ha lanzado a la vez (al viajar: la marca de la casilla y el del terreno)
//     y que todavía no han empezado ("porEmpezar"): salen uno detrás de otro.
// Pila vacía = no hay ningún evento en marcha.
//
// Solo datos (se guarda tal cual): nada de funciones ni clases.

/** Lo que el jugador tiene que leer ahora: un texto, lo que ha cambiado, los dados... */
export interface Lectura {
  texto?: string;

  // Los cambios reales (el "chivato" de aplicarEfectos), para enseñarlos: "+200 de oro".
  cambios: Cambio[];

  // Si ha habido tirada: los dados, el bonificador y el total. elegida = la eligió el amuleto del destino;
  // trucada = la fijó una trampa de la pantalla de pruebas.
  tirada?: { dados: number[]; modificador: number; total: number; elegida?: boolean; trucada?: boolean };

  // Si ha habido chequeo de Fuerza o Ingenio.
  chequeo?: ResultadoChequeo;

  // Si se viene de un combate (normal o naval): cómo acabó.
  combate?: ResultadoCombate;

  // true = el evento se ha evitado con la mano de mono (no llega a ocurrir).
  evitado?: boolean;

  // Lo que ha pasado en un LOCAL (la taberna, 30-nov), como datos: la pantalla escribe las frases.
  local?: ResultadoEnElLocal;
}

// LOCALES (30-nov): un paso de evento que abre un sitio con varias cosas que hacer, como la taberna
// clandestina (E081: elige 2 de 5). Mientras se está dentro, el evento sigue en marcha (todo lo demás,
// bloqueado; se guarda a mitad) y los eventos que salgan dentro se juegan encima y vuelven aquí.
export type ActividadDeTaberna = 'cartas' | 'pulso' | 'contratar' | 'informacion' | 'beber';

/** Un seguidor que se ofrece en el local (la tabla de buscar seguidor): se contrata a su precio o no. */
export interface OfertaDeSeguidor {
  seguidor: string; // id del tipo ("forzudo")
  nombre: string;
  precio: number;
}

export type LocalEnCurso = TabernaEnCurso | TiendaEnCurso;

// Dentro de una tienda (30-nov): "tienda" = su id (data/tiendas/); "compradas" = los artículos (por su
// número en "vende") que ya ha comprado en esta visita (los objetos, uno por visita).
export interface TiendaEnCurso {
  tipo: 'tienda';
  tienda: string;
  compradas: number[];
  // Los artículos del surtido que han salido en esta visita (sorteados al entrar).
  surtido?: number[];
  cerrada?: boolean;
}

export interface TabernaEnCurso {
  tipo: 'taberna';
  // Lo que ya ha hecho (en la taberna, 2 distintas como mucho).
  hechas: ActividadDeTaberna[];
  // Sentado a la mesa de cartas (hasta levantarse).
  mesa?: MesaDeCartas;
  // Un seguidor esperando a que lo contrate o no.
  seguidor?: OfertaDeSeguidor;
  // Ha bebido y bailado: al salir, 1d6 oculto y con un 1, borracho (E077).
  bebido?: boolean;
  // Le han echado (o se lo ha llevado la guardia): la visita se acaba en cuanto vuelva aquí.
  cerrada?: boolean;
}

export type ResultadoEnElLocal =
  | { actividad: 'pulso'; rival: 'borracho' | 'parroquiano' | 'campeon'; dadoRival: number; apostado: number; gana: boolean }
  | { actividad: 'cartas'; apostado?: number; carta?: string; jugada?: JugadaDeMayorOMenor; ganancia: number }
  | { actividad: 'contratar'; seguidor?: string; nombre?: string; precio?: number; evento?: string; contratado?: boolean; rechazado?: boolean }
  | { actividad: 'informacion' }
  | { actividad: 'compra'; que: 'comida' | 'objeto' | 'mejora'; id?: string; cantidad?: number; precio: number }
  | { actividad: 'venta'; objeto: string; precio: number };

/**
 * Por dónde se sigue al pulsar "Continuar" (o solo, si no hay nada que leer):
 *   paso:    a otro paso del mismo evento. Sin "pausa", sin pulsar "Continuar": lo leído se queda arriba
 *            (en "anteriores") y debajo sale el paso siguiente (decidido por el autor el 22-nov).
 *   evento:  este evento termina y en su lugar empieza otro (sin volver).
 *   llamar:  se juegan estos eventos, uno detrás de otro, y al acabar se sigue por "despues".
 *   repetir: "vuelve a tirar": otra vez la misma tirada del mismo paso.
 *   fin:     el evento termina.
 */
export type Siguiente =
  | { tipo: 'paso'; paso: string; pausa?: boolean }
  | { tipo: 'evento'; evento: string; tiradaOculta?: boolean; empezarEn?: string }
  | { tipo: 'llamar'; eventos: string[]; despues: Siguiente }
  | { tipo: 'repetir' }
  | { tipo: 'fin' };

export interface MarcoEvento {
  evento: string;
  paso: string;

  // true = aún no ha empezado (espera su turno). Al llegarle, se entra en su paso "inicio".
  porEmpezar?: boolean;

  // Cuántas veces se juntaron en este marco (eventos con "juntarRepetidos", a partir de 2): sus efectos se
  // aplican tantas veces. Dos barcos piratas derrotados = dos pagos en la misma ventana (29-nov).
  veces?: number;

  // true = lo lanzó el juego (viajar, una acción, la noche...), no otro evento. Solo estos se
  // pueden evitar con la mano de mono (decidido por el autor: los encadenados, no).
  raiz?: boolean;

  // Lo que se enseña ahora (null = nada que leer).
  lectura: Lectura | null;

  // null = el paso espera al jugador (elegir, tirar, hacer el chequeo, luchar).
  // Si no es null, sale "Continuar" (o se sigue solo si no hay nada que leer).
  siguiente: Siguiente | null;

  // Hay un combate lanzado por este paso: la partida enseña el combate y, al terminar, se sigue aquí.
  esperando?: 'combate' | 'combate_naval';

  // Si el combate del paso es un ENCUENTRO: los enemigos que han salido al tirar (falta pulsar "Luchar").
  // Sin esto, el paso espera a que se tire el dado del encuentro.
  enemigosDelEncuentro?: EnemigoPedido[];

  // Se ha usado el amuleto del destino en la tirada de este paso (ya gastado): el jugador ve los
  // resultados de la tabla y tiene que elegir uno. Va en el estado para que recargar no sirva de escape.
  eligiendoResultado?: boolean;

  // Una tirada con "eligeEntreDosCon" (el navegante en los vientos fuertes, E009): los dos números que han
  // salido (sin bonificadores). El jugador tiene que elegir uno; recargar no sirve para volver a tirar.
  dosResultados?: number[];

  // El jugador ha elegido "hacer sitio" (la opción con este número del paso): ve la lista de seguidores
  // que puede despedir y "Mejor no".
  despidiendo?: number;

  // "No te cabe" (6-dic): el objeto que este paso te iba a dar y no te cabe. El evento se para con
  // "Cogerlo" (solo cuando ya cabe: mientras, puedes tirar cosas del inventario) y "Dejarlo estar".
  // Lo pone el motor solo, para cualquier objeto de cualquier evento; también una acción (explorar unas
  // ruinas...) con el evento "objeto_sin_sitio", que solo sirve para esto.
  objetoSinSitio?: string;

  // Eventos que vienen con ese objeto y que solo pasan si lo coges (el ídolo dorado de las ruinas trae
  // su maldición, E049 → E022: si lo dejas estar, no te maldice). Se juegan tras "Cogerlo".
  alCogerlo?: string[];

  // true = la primera tirada de este evento se tira sola, sin enseñarla (el 2 del tesoro mágico: "pensabas
  // que era mágico, pero no" → un tesoro normal, sin otra tirada que ver). Se borra al usarla.
  tiradaOculta?: boolean;

  // La cantidad del evento (el soborno del guardia), si algún paso la ha tirado. Dura lo que dure el evento.
  cantidad?: number;

  // El nombre del seguidor que ha encontrado un "siTiene" (el barbero de la pandemia, E020). Los textos
  // lo usan con {seguidor}. Dura lo que dure el evento.
  seguidor?: string;
  // Y su tipo ("bruja_vudu"), para "perder_seguidor" con "seguidor": "{seguidor}".
  tipoSeguidor?: string;

  // El sospechoso de la traición (E030, 21-dic), para los textos con {sospechoso}: uno de tus seguidores (con su id, para
  // "perder_seguidor" con "{sospechoso}") o, si no hay ninguno que pueda serlo, alguien sin ficha ("tu contramaestre").
  sospechoso?: { nombre: string; id?: string; tipo?: string };

  // "opcionesAlAzar" (22-dic): los números de las opciones sorteadas en este paso (las de "siempre" no se apuntan).
  opcionesSorteadas?: number[];
  // Y lo sorteado en cada paso, para "sinRepetirDe" (dura lo que dure el evento).
  sorteos?: Record<string, number[]>;

  // La cárcel (E023): el nombre de su puerto y qué día de prisión es, para los textos con {puerto} y {dias}.
  puerto?: string;
  diasPreso?: number;

  // La imagen que puso un paso (en lugar de la del evento): la de cada barco en E008.
  imagen?: string;

  // Lo que han sumado los chequeos con "sumaAlDado" (+1 superado, −1 fallado) a las tiradas de este evento
  // (14-dic: el secuestro del gobernador, E042). Dura lo que dure el evento.
  bonoAlDado?: number;

  // Dentro de un local (la taberna): lo que lleva hecho y lo que tiene a medias.
  local?: LocalEnCurso;

  // Lo leído en pasos anteriores que todavía se enseña encima del actual (al pasar de un paso a otro del
  // mismo evento no hace falta "Continuar"). Se borra en cuanto el jugador pulsa un botón.
  anteriores?: Lectura[];
}
