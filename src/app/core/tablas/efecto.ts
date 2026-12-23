import type { CategoriaCondicion } from '../catalogos/condicion';
import type { MotivoDeRecurso } from '../efectos/cambio';
import type { RasgoDelMapa } from '../mapa/mapa';

// Valores numéricos del jugador que una tabla (o un evento) puede modificar:
// recursos (oro, comida...) y características (fuerza, ingenio, vida máxima).
// Es un array (y de él sale el tipo) para poder recorrerlo en el test que valida las tablas.
export const RECURSOS = ['oro', 'comida', 'tripulacion', 'vida', 'fama', 'fuerza', 'ingenio', 'vidaMax'] as const;
export type TipoRecurso = (typeof RECURSOS)[number];

// Características: nunca bajan de 1 (con fuerza 0 nunca pasarías un chequeo). Por eso
// no admiten "todo" (dejarlas a 0) ni fijarlas por debajo de 1. El resto de recursos baja como mucho a 0.
export const CARACTERISTICAS: readonly TipoRecurso[] = ['fuerza', 'ingenio', 'vidaMax'];

// Qué se hace con el recurso. Si no se escribe, es "sumar".
//   sumar  → suma la cantidad (negativa = perder):        { "tipo": "oro", "cantidad": 20 }
//   fijar  → deja el recurso en ese valor:                 { "tipo": "vida", "operacion": "fijar", "cantidad": 1 }
//   mitad  → lo deja en la mitad (te roban medio oro):     { "tipo": "oro", "operacion": "mitad" }
//   maximo → lo sube a su máximo (curarse del todo):       { "tipo": "vida", "operacion": "maximo" }
//   todo   → lo pierde entero (te lo quitan todo):         { "tipo": "comida", "operacion": "todo" }
//   tope   → lo baja a ese valor si tiene más (nunca sube): { "tipo": "tripulacion", "operacion": "tope", "cantidad": 5 }
// mitad, maximo y todo dependen de cuánto tienes, así que los resuelve aplicarEfectos (Sprint 4).
export const OPERACIONES = ['sumar', 'fijar', 'mitad', 'maximo', 'todo', 'tope'] as const;
export type Operacion = (typeof OPERACIONES)[number];

// Los únicos recursos que tienen máximo (y por tanto admiten "maximo").
export const RECURSOS_CON_MAXIMO: readonly TipoRecurso[] = ['vida', 'tripulacion', 'comida'];

// A quién afecta. Si no se escribe, es "jugador". Solo tiene sentido para la vida
// (los seguidores no tienen oro, comida ni fama).
//   todos             → el jugador y todos los seguidores ("todo el grupo pierde 2 PV")
//   seguidor_azar     → un seguidor al azar
//   seguidor_elegido  → un seguidor que elige el jugador
// Con "seguidor_azar" se puede añadir "siNoHay": los efectos que pasan EN SU LUGAR si no hay
// ningún seguidor (escorbuto: muere un seguidor; si no tienes, pierdes 1d6 de tripulación):
//   { "tipo": "vida", "operacion": "todo", "destino": "seguidor_azar",
//     "siNoHay": [{ "tipo": "tripulacion", "cantidad": "-1d6" }] }
export const DESTINOS = ['jugador', 'todos', 'seguidor_azar', 'seguidor_elegido'] as const;
export type Destino = (typeof DESTINOS)[number];

// MOTIVO DE LA FAMA (decidido por el autor el 27-nov): SIEMPRE que se gana fama, el jugador tiene que saber
// por qué. Todo efecto de fama que suma lleva "motivo" (lo exige el revisor; en los que restan es opcional):
//   { "tipo": "fama", "cantidad": 1, "motivo": "Por derrotar a la criatura de tu barco" }
// La fama que da el propio juego (objetos mágicos, enterrar un tesoro...) lleva "motivoDelJuego", que NO se
// escribe en el JSON. Las dos cosas acaban en el cambio, para la ventana (y la futura notificación de fama).

// Efectos que terminan la partida: muertes, "pierdes la partida" y las victorias
// alternativas (la isla misteriosa, la ciudad perdida).
export const FINES_DE_PARTIDA = ['ganar_partida', 'perder_partida'] as const;
export type FinDePartida = (typeof FINES_DE_PARTIDA)[number];

// Efectos que no son números del jugador: objetos, condiciones, turnos perdidos y banderas.
//   { "tipo": "ganar_objeto", "objeto": "mano_de_mono" }
//   { "tipo": "ganar_objeto", "objeto": "al_azar", "entre": ["ron", "biblia"] }   (uno de la lista, al azar)
//   { "tipo": "perder_objeto", "objeto": "idolo_dorado" }
//   { "tipo": "poner_condicion", "condicion": "tormenta", "turnos": 2 }   (turnos opcional: sin él, dura hasta que algo la quite)
//   { "tipo": "poner_condicion", "condicion": "amuleto_maldito", "partes": ["fuerza_letal", "hambre_insaciable"] }
//   { "tipo": "poner_condicion", "condicion": "mapa_misterioso", "evento": "ruinas" }   (E024: una condición con cita
//        "lejos" sin evento fijo; cada mapa dice adónde lleva. "rasgoAlDescubrir": "isla_misteriosa" = la casilla
//        tendrá ese dibujo al descubrirla, y si está en el mar se avista antes de desembarcar; "enMarAbierto": true =
//        solo en el agua y sin costa alrededor, la isla misteriosa; si no hay mar abierto en todo el mapa, el mapa
//        se pierde (un espejismo); "sinCosta": true = en tierra o en mar abierto, nunca en agua pegada a la costa
//        (la ciudad perdida, 7-dic: al descubrirla se vuelve tierra y no debe cerrar un paso de mar))
//                                                                          (partes: las condiciones que lleva DENTRO; se van con ella)
//   { "tipo": "quitar_condicion", "condicion": "escorbuto" }              (una condición concreta)
//   { "tipo": "quitar_condicion", "categoria": "maldicion" }              (una de esa categoría, la que sea)
//   { "tipo": "perder_turnos", "cantidad": 1 }                            (fases de acción perdidas)
//   { "tipo": "bandera", "bandera": "emporio_bob_derrotado" }              (un hecho general que el juego recuerda)
//   { "tipo": "ganar_seguidor", "seguidor": "nativo" }                     (se une un seguidor de ese tipo del catálogo)
//   { "tipo": "ganar_seguidor", "seguidor": "bruja_vudu", "inseparable": true }   (uno que nunca se marchará por su cuenta)
//   { "tipo": "ganar_seguidor", "seguidor": "al_azar" }                    (de un tipo al azar entre TODOS los del catálogo;
//                                                                            el deseo de amistad, como el seguidor del hermano)
//   { "tipo": "perder_seguidor", "seguidor": "barbero_cirujano" }       (se marcha uno de ese tipo; los inseparables y el
//                                                                            vital no se van; si no hay ninguno, no pasa nada. E020)
//   { "tipo": "crear_isla", "rasgo": "aldea" }   (E028, 1-dic: una isla nueva para el resto de la partida en una casilla
//        de mar abierto vecina, con ese rasgo; si no hay sitio, un espejismo. Los puertos nuevos llevan nombre)
// Aquí solo se describen; quien los aplica al estado es aplicarEfectos.
// Lo que se escribe en "seguidor" para que el tipo salga al azar entre todos los del catálogo.
export const SEGUIDOR_AL_AZAR = 'al_azar';
export const OBJETO_AL_AZAR = 'al_azar';

// audiencia_concedida / audiencia_vetada (14-dic): el gobernador ya te ha recibido aquí / no quiere volver a verte
// (si llegas a él por las cartas de recomendación, el alguacil o su hija, el evento lo apunta él mismo).
export const MARCAS_DE_EFECTO = ['amigos', 'audiencia_concedida', 'audiencia_vetada', 'hija_enamorada', 'hija_fugada', 'elegido'] as const;
// Lo que puede aparecer en tierra con "poner_lugar" (7-dic).
export const RASGOS_DE_LUGAR_NUEVO = ['ruinas'] as const;
// Los rasgos que puede poner "cambiar_rasgo_aqui" en la casilla donde estás (10-dic: la aldea de los nativos amistosos).
export const RASGOS_AQUI = ['aldea'] as const;

export const OTROS_EFECTOS = [
  'ganar_objeto',
  'perder_objeto',
  'poner_condicion',
  'quitar_condicion',
  'perder_turnos',
  'bandera',
  'quitar_bandera',
  'ganar_seguidor',
  'perder_seguidor',
  'crear_isla',
  'amigo_de_la_aldea',
  'marcar_casilla',
  'poner_lugar',
  'cambiar_rasgo_aqui',
  'hospitalidad',
] as const;

// En el JSON la cantidad es un número fijo (8, -1) o una expresión de dados
// ("2d6", "1d6x10", "1d6+1", "-1d6"). El signo menos delante = se pierde.
export type CantidadDefinicion = number | string;

// Efectos INTERNOS: los usa el propio juego cuando el jugador hace algo con su inventario.
// NO se escriben en el JSON (el revisor los rechaza). "posicion" = el lugar del objeto en el
// inventario (0 = el primero) en el momento de aplicar el efecto.
//   gastar_uso:   gasta un uso de ese objeto; a 0 usos se tira solo (core/objetos/usar-objeto.ts).
//   tirar_objeto: el jugador tira ese objeto (core/objetos/tirar-objeto.ts).
//   vender_objeto: el jugador lo vende en el mercado: sale del inventario (el oro va en otro efecto).
//   herir_seguidor: el combate le quita "cantidad" de resistencia a un seguidor concreto (su id en la partida).
//   victoria_normal: la partida se gana por fama y puertos (al llegar a un puerto con todo cumplido).
export const EFECTOS_INTERNOS = ['gastar_uso', 'tirar_objeto', 'vender_objeto', 'herir_seguidor', 'victoria_normal'] as const;

// Efectos que son iguales en el JSON y ya resueltos (no llevan dados).
type EfectoSinDados =
  | { tipo: FinDePartida }
  // tirar NO se escribe en el JSON: lo añade el juego cuando el objeto no cabe y el jugador elige
  // qué tira para hacerle sitio (posiciones en el inventario; pueden ser varias: el ídolo ocupa 4).
  | { tipo: 'ganar_objeto'; objeto: string; entre?: string[]; tirar?: number[] }
  | { tipo: 'perder_objeto'; objeto: string }
  // soloUna NO se escribe en el JSON: al llegar a una cita de una condición acumulable (un mapa misterioso de
  // varios), se gasta solo uno ("veces" baja en 1) y las demás citas se quedan.
  | { tipo: 'quitar_condicion'; condicion: string; soloUna?: boolean }
  // todas: true = todas las de esa categoría, no solo una (22-dic: la bruja vudú, E066, como rezar en el monasterio).
  | { tipo: 'quitar_condicion'; categoria: CategoriaCondicion; todas?: true }
  // oculta: true = no se le dice al jugador (18-dic: tras tirar al cabecilla por la borda, el próximo motín no ocurre).
  | { tipo: 'bandera'; bandera: string; oculta?: true }
  // Borra una bandera (18-dic); nunca se le dice al jugador. La del cabecilla solo evita UN motín.
  | { tipo: 'quitar_bandera'; bandera: string }
  // La aldea donde estás te hace su amigo (la cacería, 7-dic): duermes allí gratis y sin chequeo, como al
  // convencerlos dos veces; con 3 aldeas amigas, +1 fama una vez (core/efectos/aldeas-amigas.ts).
  | { tipo: 'amigo_de_la_aldea' }
  // Esta noche comes y duermes gratis donde estás (14-dic: el jefe de la aldea te escucha, E043, 3).
  | { tipo: 'hospitalidad' }
  // Pone una marca en la casilla donde estás (7-dic). Solo las de MARCAS_DE_EFECTO: "amigos" = +1 la próxima
  // vez que busques información aquí (como el niño curioso; ganar el duelo del tabú sagrado).
  | { tipo: 'marcar_casilla'; marca: (typeof MARCAS_DE_EFECTO)[number] }
  // Un lugar nuevo para el resto de la partida en una casilla de tierra libre a esa distancia (7-dic: las ruinas
  // de las historias junto al fuego; luego se registran con su acción). Sin sitio, no pasa nada (y se dice).
  | { tipo: 'poner_lugar'; rasgo: (typeof RASGOS_DE_LUGAR_NUEVO)[number]; distancia: [number, number] }
  // La casilla donde estás pasa a ser ese lugar para el resto de la partida (10-dic: los nativos amistosos te
  // llevan a su aldea, E055). Solo en tierra y en una casilla sin nada (ni ruinas, ni puerto...); si no, nada.
  | { tipo: 'cambiar_rasgo_aqui'; rasgo: (typeof RASGOS_AQUI)[number] }
  // seguidor = id del TIPO en el catálogo ("forzudo"), o "al_azar". El nombre propio se le pone al unirse.
  // despedir NO se escribe en el JSON: lo añade el juego cuando el grupo está lleno y el jugador
  // elige a quién despide para hacer sitio (es el id del seguidor en la partida, p. ej. "forzudo_1").
  // nombre TAMPOCO se escribe en el JSON: es el nombre propio ya elegido al buscar seguidor en un puerto.
  | { tipo: 'ganar_seguidor'; seguidor: string; inseparable?: boolean; despedir?: string; nombre?: string }
  // seguidor = id del TIPO en el catálogo ("bruja_vudu"). Nada de "al_azar".
  // idSeguidor NO se escribe en el JSON: lo pone el motor con "{sospechoso}" (E030), para que se marche justo ese.
  | { tipo: 'perder_seguidor'; seguidor: string; idSeguidor?: string }
  // Una isla nueva junto al barco, con ese rasgo (E028). Ver casillasParaIslaNueva.
  // evento: además, al desembarcar en ella salta ese evento (la isla misteriosa de E013: E025).
  // bandera: se apunta solo si la isla llega a surgir (la isla misteriosa: una por partida).
  | { tipo: 'crear_isla'; rasgo: RasgoDelMapa; evento?: string; bandera?: string };

// Efecto tal como se escribe en el JSON.
export type EfectoDefinicion =
  | EfectoSinDados
  | { tipo: TipoRecurso; operacion: 'mitad' | 'maximo' | 'todo'; destino?: Destino; siNoHay?: EfectoDefinicion[]; motivo?: string }
  | { tipo: TipoRecurso; operacion?: 'sumar' | 'fijar' | 'tope'; cantidad: CantidadDefinicion; destino?: Destino; siNoHay?: EfectoDefinicion[]; motivo?: string }
  | { tipo: 'poner_condicion'; condicion: string; turnos?: CantidadDefinicion; partes?: string[]; evento?: string; rasgoAlDescubrir?: RasgoDelMapa; enMarAbierto?: boolean; sinCosta?: boolean }
  | { tipo: 'perder_turnos'; cantidad: CantidadDefinicion };

// Efecto ya resuelto por resolverTabla: igual que en el JSON, pero las cantidades y los turnos
// son siempre números concretos (en los recursos: positivo = ganar, negativo = perder).
// Incluye los efectos internos, que solo crea el juego.
export type Efecto =
  | EfectoSinDados
  | { tipo: 'gastar_uso'; posicion: number }
  | { tipo: 'tirar_objeto'; posicion: number }
  | { tipo: 'vender_objeto'; posicion: number }
  | { tipo: 'herir_seguidor'; seguidor: string; cantidad: number }
  | { tipo: 'victoria_normal' }
  | { tipo: TipoRecurso; operacion: 'mitad' | 'maximo' | 'todo'; destino?: Destino; siNoHay?: Efecto[]; motivo?: string; motivoDelJuego?: MotivoDeRecurso }
  | { tipo: TipoRecurso; operacion?: 'sumar' | 'fijar' | 'tope'; cantidad: number; destino?: Destino; siNoHay?: Efecto[]; motivo?: string; motivoDelJuego?: MotivoDeRecurso }
  | { tipo: 'poner_condicion'; condicion: string; turnos?: number; partes?: string[]; evento?: string; rasgoAlDescubrir?: RasgoDelMapa; enMarAbierto?: boolean; sinCosta?: boolean }
  | { tipo: 'perder_turnos'; cantidad: number };
