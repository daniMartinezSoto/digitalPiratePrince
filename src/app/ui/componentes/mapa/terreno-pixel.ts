import type { CasillaPintable } from './casillas-para-pintar';
import { COLORES_PIXEL } from './dibujos-pixel';
import { hash, vn } from './ruido';

// CUENTAS DEL MAPA EN PÍXEL: el suelo, los charquitos y las líneas hechas de píxeles.
// Solo dibujo: nada de reglas del juego.

const R3 = Math.sqrt(3);

/** '#rrggbb' → [r, g, b] (0 a 255). */
export function rgb(color: string): [number, number, number] {
  const n = parseInt(color.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}

/**
 * Quita de la silueta (1 = tierra, 0 = agua) los charcos y los trocitos de tierra de menos de `minimo`
 * píxeles: tan pequeños no se entienden (un charquito se llenaba entero de espuma). Cambia `mascara`.
 */
export function quitarMotas(mascara: Uint8Array, ancho: number, alto: number, minimo: number): void {
  const visto = new Uint8Array(mascara.length);
  for (let inicio = 0; inicio < mascara.length; inicio++) {
    if (visto[inicio]) continue;
    const valor = mascara[inicio], grupo = [inicio];
    visto[inicio] = 1;
    for (let k = 0; k < grupo.length; k++) {
      const i = grupo[k], x = i % ancho, y = (i - x) / ancho;
      const mirar = (j: number) => {
        if (visto[j] || mascara[j] !== valor) return;
        visto[j] = 1;
        grupo.push(j);
      };
      if (x > 0) mirar(i - 1);
      if (x < ancho - 1) mirar(i + 1);
      if (y > 0) mirar(i - ancho);
      if (y < alto - 1) mirar(i + ancho);
    }
    if (grupo.length < minimo) for (const i of grupo) mascara[i] = valor ? 0 : 1;
  }
}

/** Los píxeles de una línea recta de (x0, y0) a (x1, y1), sin el último (así se encadenan sin repetir). */
export function linea(x0: number, y0: number, x1: number, y1: number): [number, number][] {
  const pasos = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)), puntos: [number, number][] = [];
  for (let i = 0; i < pasos; i++) puntos.push([Math.round(x0 + ((x1 - x0) * i) / pasos), Math.round(y0 + ((y1 - y0) * i) / pasos)]);
  return puntos;
}

/** Los píxeles del contorno de un hexágono de lado plano arriba. */
export function contornoDeHexagono(cx: number, cy: number, radio: number): [number, number][] {
  const v = [0, 1, 2, 3, 4, 5].map(k => {
    const a = (k * Math.PI) / 3;
    return [Math.round(cx + Math.cos(a) * radio), Math.round(cy + Math.sin(a) * radio)];
  });
  return v.flatMap((p, k) => linea(p[0], p[1], v[(k + 1) % 6][0], v[(k + 1) % 6][1]));
}

/** Los píxeles del borde de una elipse, sin repetir ninguno. */
export function elipse(cx: number, cy: number, rx: number, ry: number): [number, number][] {
  const vistos = new Set<string>(), puntos: [number, number][] = [], pasos = Math.ceil(rx * 8);
  for (let i = 0; i < pasos; i++) {
    const a = (i / pasos) * Math.PI * 2, x = Math.round(cx + Math.cos(a) * rx), y = Math.round(cy + Math.sin(a) * ry);
    if (vistos.has(`${x},${y}`)) continue;
    vistos.add(`${x},${y}`);
    puntos.push([x, y]);
  }
  return puntos;
}

/** El terreno de la tierra en un punto del mundo: el de la casilla de tierra más cercana. */
function terrenoEn(wx: number, wz: number, cols: number, filas: number, casillas: CasillaPintable[]): 'playa' | 'jungla' | 'jungla_profunda' {
  const c0 = Math.round(wx / 1.5);
  let mejor: CasillaPintable | null = null, dMejor = 1e9;
  for (let c = Math.max(0, c0 - 2); c <= Math.min(cols - 1, c0 + 2); c++) {
    const r0 = Math.round(wz / R3 - (c & 1) * 0.5);
    for (let r = Math.max(0, r0 - 2); r <= Math.min(filas - 1, r0 + 2); r++) {
      const t = casillas[r * cols + c];
      if (t.agua) continue;
      const d = (t.wx - wx) ** 2 + (t.wz - wz) ** 2;
      if (d < dMejor) {
        dMejor = d;
        mejor = t;
      }
    }
  }
  const terreno = mejor?.terreno;
  return terreno === 'jungla' || terreno === 'jungla_profunda' ? terreno : 'playa';
}

/**
 * Pinta el suelo píxel a píxel. `distancia` es la distancia a la costa en píxeles (negativa en tierra).
 * El agua se deja lisa: la pinta y la anima el sombreador (sombreador-pixel.ts).
 */
export function pintarSuelo(
  pixeles: Uint8ClampedArray,
  ancho: number,
  alto: number,
  distancia: (x: number, y: number) => number,
  mundo: { ox: number; oy: number; escala: number; cols: number; filas: number; casillas: CasillaPintable[] },
): void {
  const suelo = {
    playa: COLORES_PIXEL.playa.map(rgb),
    jungla: COLORES_PIXEL.jungla.map(rgb),
    jungla_profunda: COLORES_PIXEL.jungla_profunda.map(rgb),
  };
  const orilla = rgb(COLORES_PIXEL.orilla), arena = rgb(COLORES_PIXEL.arena), agua = rgb(COLORES_PIXEL.costa);
  for (let y = 0; y < alto; y++)
    for (let x = 0; x < ancho; x++) {
      const dentro = -distancia(x, y);
      let color = agua;
      if (dentro > 0) {
        if (dentro < 1.5) color = orilla;
        else if (dentro < 2.6) color = arena;
        else {
          // los cambios de terreno no siguen el hexágono: se tuercen un poco con ruido
          const wx = (x - mundo.ox) / mundo.escala + (vn(x / 8 + 31, y / 8) - 0.5) * 0.8;
          const wz = (y - mundo.oy) / mundo.escala + (vn(x / 8, y / 8 + 57) - 0.5) * 0.8;
          const mota = vn(x / 6 + 9, y / 6 + 4) * 0.6 + hash(x, y, 3) * 0.4 < 0.28;
          color = suelo[terrenoEn(wx, wz, mundo.cols, mundo.filas, mundo.casillas)][mota ? 0 : 1];
        }
      }
      const o = (y * ancho + x) * 4;
      pixeles[o] = color[0];
      pixeles[o + 1] = color[1];
      pixeles[o + 2] = color[2];
      pixeles[o + 3] = 255;
    }
}

/** Cuánto se amplía la letra para leerla: cada punto de la letra pasa a medir 10×10. */
const AMPLIACION = 10;

/**
 * Un texto hecho de píxeles enteros, con un borde oscuro de un píxel alrededor. No se dibuja a su tamaño:
 * cada sistema (Windows, Mac...) suaviza la letra pequeña a su manera y en algunos se rellenaban los
 * huecos. Se dibuja 10 veces más grande y se mira el centro de cada punto, que sale igual en todos.
 */
export function textoEnPixeles(texto: string, letra: { nombre: string; alto: number }): HTMLCanvasElement | null {
  const grande = document.createElement('canvas');
  let gg = grande.getContext('2d');
  if (!gg) return null;
  const fuente = `${letra.alto * AMPLIACION}px '${letra.nombre}'`;
  gg.font = fuente;
  const w = Math.ceil(gg.measureText(texto).width / AMPLIACION) + 4, h = 14;
  grande.width = w * AMPLIACION;
  grande.height = h * AMPLIACION;
  gg = grande.getContext('2d', { willReadFrequently: true });
  if (!gg) return null;
  gg.font = fuente; // al cambiar el tamaño del lienzo se olvida
  gg.textBaseline = 'alphabetic';
  gg.fillStyle = '#fff';
  gg.fillText(texto, 2 * AMPLIACION, 10 * AMPLIACION);
  const puntos = gg.getImageData(0, 0, grande.width, grande.height).data, medio = AMPLIACION / 2;
  const lleno = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) lleno[y * w + x] = puntos[((y * AMPLIACION + medio) * grande.width + x * AMPLIACION + medio) * 4 + 3] >= 128 ? 1 : 0;

  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (!g) return null;
  const img = g.createImageData(w, h), d = img.data;
  const letraRgb = rgb(COLORES_PIXEL.letra), bordeRgb = rgb(COLORES_PIXEL.borde);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let cerca = false;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const X = x + dx, Y = y + dy;
          if (X >= 0 && Y >= 0 && X < w && Y < h && lleno[Y * w + X]) cerca = true;
        }
      const i = y * w + x, color = lleno[i] ? letraRgb : bordeRgb;
      d[i * 4] = color[0];
      d[i * 4 + 1] = color[1];
      d[i * 4 + 2] = color[2];
      d[i * 4 + 3] = cerca ? 255 : 0;
    }
  g.putImageData(img, 0, 0);
  return c;
}
