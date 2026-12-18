// Identificadores de las tiradas que pueden recibir bonificadores.
// Sobrenombres (y más adelante seguidores y objetos) declaran sus +1 en el JSON
// usando estos nombres. Es un array para poder recorrerlo en el test que valida los datos.
export const IDS_TIRADA = [
  'buscar_info_puerto',
  'buscar_info_aldea',
  'buscar_info_guarida', // buscar información en una guarida pirata neutral
  'audiencia_puerto',
  'audiencia_aldea',
  'audiencia_guarida',
  'audiencia_gobernador', // la tirada DENTRO de la audiencia con el gobernador (E042): el diplomático, +1 (14-dic)
  'pesca',
  'caza',
  'el_mal', // la tabla diaria de "el mal está a bordo"
  'discurso', // contratar: dar un discurso a los marineros del puerto
  'contratar_seguidor', // contratar: buscar un seguidor (2d6)
  'mendigar', // la acción del artista
  'ataque', // tu ataque en combate: se SUMA AL DAÑO si aciertas (el dado sigue decidiendo el fallo y el 6)
  'ataque_no_humano', // además de "ataque", contra enemigos que no son humanos (la lanza kalinago)
  'disparo_naval', // tu dado en el duelo de cañones del combate naval (las mejoras del barco; el minijuego)
  'huida_naval', // huir de un combate naval (1d6, con 3-6 huyes)
  'tesoro', // la tirada del tesoro (E036): muy mala suerte, −3
  'tesoro_magico', // la tirada del tesoro mágico (E037): muy mala suerte, −3
  'repetir_dados', // NO se suma a ningún dado: cuántas veces puedes repetir tu dado en cada sesión de dados (el kit de tahúr: 2; 30-nov)
  'mayor_o_menor', // Mayor o menor: con un bonificador (el kit de tahúr), una carta igual cuenta como acierto (30-nov)
  'rocas', // el paso rocoso (E012): navegante y cartógrafo, +1 cada uno (decidido por el autor el 26-nov)
  'perdidos', // perdidos en la niebla (E013): el cartógrafo, +1
  'negociar_piratas', // negociar con los piratas que entierran un tesoro (E074, 11-dic): +1 por cada punto de fama
  'juicio', // el juicio al ser arrestado (E023, 18-dic): el diplomático, +2; tras intentar secuestrar a un gobernador, −1
] as const;

export type IdTirada = (typeof IDS_TIRADA)[number];

// Lo que se escribe en el JSON: { "buscar_info_puerto": 1, "audiencia_puerto": 1 }.
// Partial = no hace falta poner todas las tiradas, solo las que dan bonificador.
export type Modificadores = Partial<Record<IdTirada, number>>;
