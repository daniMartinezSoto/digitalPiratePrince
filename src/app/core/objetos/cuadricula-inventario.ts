import { OBJETOS } from '../catalogos/cargar-objetos';
import type { Objeto } from '../catalogos/objeto';
import type { Jugador } from '../estado/jugador';
import { capacidadInventarioActual } from './consultas';

// DÓNDE VA CADA OBJETO EN LA CUADRÍCULA DEL INVENTARIO. Es una CONSULTA: no cambia nada.
// La cuadrícula tiene siempre 2 filas y tantas columnas como haga falta: 6 huecos = 3×2,
// 8 (el fuerte) = 4×2, 10 (mochila sin fondo) = 5×2, 12 = 6×2.
// Forma de cada objeto según sus "espacios": 1 = un cuadrado; 2 = de pie (1 ancho × 2 alto, la tienda
// de campaña); 4 = un cuadrado grande de 2×2 (el ídolo dorado). Otros números (no hay ninguno hoy):
// 2 de alto y lo ancho que haga falta. Los de 0 espacios no se pintan.
// Se colocan solos: primero los grandes y luego los pequeños, en el orden en que los ganaste, cada
// uno en el primer sitio libre mirando columna a columna. Como todo mide 2 de alto o 1, si los
// objetos suman lo que cabe, caben siempre (por eso la tienda va de pie y no tumbada).
// Columnas y filas empiezan en 0. "posicion" es su sitio en jugador.inventario (para Usar y Tirar).

export const FILAS_INVENTARIO = 2;

export interface ObjetoEnCuadricula {
  posicion: number;
  id: string;
  columna: number;
  fila: number;
  ancho: number;
  alto: number;
}

export interface CuadriculaInventario {
  columnas: number;
  filas: number;
  objetos: ObjetoEnCuadricula[];
}

/** El tamaño que ocupa en la cuadrícula un objeto de esos espacios. */
export function formaDeObjeto(espacios: number): { ancho: number; alto: number } {
  if (espacios <= 1) return { ancho: 1, alto: 1 };
  return { ancho: Math.ceil(espacios / FILAS_INVENTARIO), alto: FILAS_INVENTARIO };
}

export function cuadriculaInventario(jugador: Jugador, objetos: readonly Objeto[] = OBJETOS): CuadriculaInventario {
  const columnasMinimas = Math.ceil(capacidadInventarioActual(jugador, objetos) / FILAS_INVENTARIO);

  const porColocar = jugador.inventario
    .map((llevado, posicion) => ({ posicion, id: llevado.id, espacios: objetos.find(o => o.id === llevado.id)?.espacios ?? 1 }))
    .filter(o => o.espacios > 0)
    // Los grandes primero; con el mismo tamaño, en el orden del inventario.
    .sort((a, b) => b.espacios - a.espacios || a.posicion - b.posicion);

  // ocupado[columna][fila]. Crece si hiciera falta (no debería: nunca llevas más de lo que cabe).
  const ocupado: boolean[][] = [];
  const libre = (columna: number, fila: number) => !ocupado[columna]?.[fila];
  const cabeEn = (columna: number, fila: number, ancho: number, alto: number) => {
    if (fila + alto > FILAS_INVENTARIO) return false;
    for (let c = columna; c < columna + ancho; c++) {
      for (let f = fila; f < fila + alto; f++) {
        if (!libre(c, f)) return false;
      }
    }
    return true;
  };

  const colocados: ObjetoEnCuadricula[] = [];
  for (const objeto of porColocar) {
    const { ancho, alto } = formaDeObjeto(objeto.espacios);
    let sitio: { columna: number; fila: number } | undefined;
    for (let columna = 0; !sitio; columna++) {
      for (let fila = 0; fila < FILAS_INVENTARIO && !sitio; fila++) {
        if (cabeEn(columna, fila, ancho, alto)) sitio = { columna, fila };
      }
    }
    for (let c = sitio.columna; c < sitio.columna + ancho; c++) {
      ocupado[c] ??= [];
      for (let f = sitio.fila; f < sitio.fila + alto; f++) ocupado[c][f] = true;
    }
    colocados.push({ posicion: objeto.posicion, id: objeto.id, ...sitio, ancho, alto });
  }

  return {
    columnas: Math.max(columnasMinimas, ocupado.length),
    filas: FILAS_INVENTARIO,
    // En el orden del inventario, para que la pantalla los recorra igual que la lista.
    objetos: colocados.sort((a, b) => a.posicion - b.posicion),
  };
}
