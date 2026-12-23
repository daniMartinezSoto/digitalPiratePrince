import type { Retrato } from '../../../core/personaje/retrato';
import type { LugarPintable } from './casillas-para-pintar';

// EL MAPA EN PÍXEL: qué dibujos y qué colores usa (el otro estilo, el pergamino, tiene los suyos en
// pintor-del-mapa.ts). Aquí se cambia el aspecto sin tocar nada más.
//
// CAMBIAR UN DIBUJO: sustituir su PNG en public/mapaPixel/ por otro con el mismo nombre. Tiene que ser
//   cuadrado y con fondo transparente. Lo normal es 32×32 (el ancho de una casilla); si es más grande
//   (64×64, 96×96 o 128×128) también vale: se verá con más detalle, ocupando lo mismo.
// AÑADIR UNA VARIANTE: meter el PNG en public/mapaPixel/, poner su nombre (sin .png) en la lista que
//   toque de aquí abajo y reiniciar "ng serve". Se reparten solas entre las casillas.

/** Píxeles del mapa por cada radio de casilla: una casilla mide el doble (32) de ancho. */
export const PIXELES_POR_RADIO = 16;
/** Lado de un dibujo normal, en píxeles del mapa. */
export const LADO_DEL_DIBUJO = 32;

export const PLANTAS_PIXEL = {
  jungla: ['jungla_1', 'jungla_2', 'jungla_3'],
  jungla_profunda: ['jungla_profunda_1', 'jungla_profunda_2'],
  hierba: ['hierba'], // en muy pocas casillas de jungla normal, en lugar de árboles
  playa: ['palmeras_1', 'palmeras_2'], // en algo más de la mitad de las casillas de playa
};

export const LUGARES_PIXEL: Record<LugarPintable, string[]> = {
  puerto: ['puerto_1', 'puerto_2', 'puerto_3'],
  puerto_principal: ['puerto_1', 'puerto_2', 'puerto_3'],
  aldea: ['aldea_1', 'aldea_2', 'aldea_3'],
  ruinas: ['ruinas'],
  naufragio: ['naufragio'],
  monasterio: ['monasterio'],
  guarida_pirata: ['guarida_pirata'],
  ciudad_perdida: ['ciudad_perdida'],
  isla_misteriosa: ['isla_misteriosa'],
};

export const BLOQUEADA_PIXEL = 'roca';
/** De perfil, con la proa a la IZQUIERDA (el mapa le da la vuelta cuando navega a la derecha). */
export const BARCO_PIXEL = 'barco';
/** El jugador a pie, mirando a la derecha y con los pies en la fila 26 de 32. */
export const MONIGOTE_PIXEL: Record<Retrato, string> = { hombre: 'pirata_hombre', mujer: 'pirata_mujer' };

export const NOMBRES_DE_DIBUJOS_PIXEL: string[] = [
  ...new Set([...Object.values(PLANTAS_PIXEL).flat(), ...Object.values(LUGARES_PIXEL).flat(), BLOQUEADA_PIXEL, BARCO_PIXEL, ...Object.values(MONIGOTE_PIXEL)]),
];

/** Letra de los nombres de los puertos (Google Fonts, se carga en index.html). Con ese alto, cada punto de la letra es un píxel del mapa. */
export const LETRA_PIXEL = { nombre: 'Tiny5', alto: 8 };

/** Los colores del suelo y del agua. En el suelo, el primero es el de las motitas y el segundo el normal. */
export const COLORES_PIXEL = {
  playa: ['#dcc07c', '#e6cc8a'],
  jungla: ['#74ac50', '#7eb658'],
  jungla_profunda: ['#3a7a40', '#41844a'],
  orilla: '#7a5a34', // la línea marrón de la costa
  arena: '#ecd596', // el borde de arena pegado a la costa
  costa: '#3f98b8', // agua clara
  altaMar: '#245c90', // agua oscura
  brillo: '#59b6d2', // los brillos del agua
  brilloAltaMar: '#3e7aaa',
  espuma: '#e9f5e6',
  ola: '#a9dcdc',
  rejilla: 'rgba(20,25,30,.27)',
  borde: '#2a2020', // el borde oscuro de los nombres
  letra: '#faf0d4',
  viajar: '#e03c2c', // casillas a las que se puede viajar
  embarcar: '#f8d038', // casillas donde embarcar o desembarcar
};
