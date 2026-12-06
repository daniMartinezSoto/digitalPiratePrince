import { crearPartida } from '../partida/crear-partida';
import type { Jugador } from '../estado/jugador';
import { cuadriculaInventario, formaDeObjeto } from './cuadricula-inventario';

function jugadorCon(ids: string[], capacidadInventario = 6): Jugador {
  const { estado } = crearPartida(1, 'Prueba');
  return { ...estado.jugador, capacidadInventario, inventario: ids.map(id => ({ id })) };
}

describe('cuadrícula del inventario', () => {
  it('formas: 1 = un cuadrado, 2 = de pie, 4 = 2×2', () => {
    expect(formaDeObjeto(1)).toEqual({ ancho: 1, alto: 1 });
    expect(formaDeObjeto(2)).toEqual({ ancho: 1, alto: 2 });
    expect(formaDeObjeto(4)).toEqual({ ancho: 2, alto: 2 });
  });

  it('6 huecos = 3×2; 8 (el fuerte) = 4×2', () => {
    expect(cuadriculaInventario(jugadorCon([]))).toEqual({ columnas: 3, filas: 2, objetos: [] });
    expect(cuadriculaInventario(jugadorCon([], 8)).columnas).toBe(4);
  });

  it('con la mochila sin fondo: 5×2 (o 6×2 siendo el fuerte), y ella ocupa un cuadrado', () => {
    const conMochila = cuadriculaInventario(jugadorCon(['mochila_sin_fondo']));
    expect(conMochila.columnas).toBe(5);
    expect(conMochila.objetos).toEqual([{ posicion: 0, id: 'mochila_sin_fondo', columna: 0, fila: 0, ancho: 1, alto: 1 }]);
    expect(cuadriculaInventario(jugadorCon(['mochila_sin_fondo'], 8)).columnas).toBe(6);
  });

  it('los grandes van primero aunque se ganaran después, y los pequeños rellenan columna a columna', () => {
    const { objetos } = cuadriculaInventario(jugadorCon(['ron', 'tienda_de_campana', 'idolo_dorado', 'medicina']));
    expect(objetos).toEqual([
      { posicion: 0, id: 'ron', columna: 3, fila: 0, ancho: 1, alto: 1 },
      { posicion: 1, id: 'tienda_de_campana', columna: 2, fila: 0, ancho: 1, alto: 2 },
      { posicion: 2, id: 'idolo_dorado', columna: 0, fila: 0, ancho: 2, alto: 2 },
      { posicion: 3, id: 'medicina', columna: 3, fila: 1, ancho: 1, alto: 1 },
    ]);
  });

  it('el caso justo: 6 huecos con el ídolo y la tienda caben exactos en 3×2', () => {
    const cuadricula = cuadriculaInventario(jugadorCon(['tienda_de_campana', 'idolo_dorado']));
    expect(cuadricula.columnas).toBe(3);
    expect(cuadricula.objetos.map(o => [o.id, o.columna])).toEqual([['tienda_de_campana', 2], ['idolo_dorado', 0]]);
  });

  it('dos objetos de 1 en la misma columna, uno arriba y otro abajo', () => {
    const { objetos } = cuadriculaInventario(jugadorCon(['ron', 'medicina', 'ron']));
    expect(objetos.map(o => [o.columna, o.fila])).toEqual([[0, 0], [0, 1], [1, 0]]);
  });
});
