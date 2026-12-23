import { Dados } from '../dados/dados';
import { casillaInicialDelBarco, mapaDeLaPartida } from '../mapa/donde-estas';
import { vecinas } from '../mapa/hexagonos';
import { crearPartida } from '../partida/crear-partida';
import { embarcar, sePuedeAtracar } from './embarcar';

// LA OFRENDA A AGWÉ (E066, 22-dic): una condición que espera al barco. Al subir a él, vientos favorables, y se va.
describe('la ofrenda a Agwé', () => {
  it('al subir al barco salta "vientos_favorables" y la condición se quita', () => {
    const { estado } = crearPartida(1, 'Prueba');
    const barco = casillaInicialDelBarco(mapaDeLaPartida(estado))!;
    const tierra = vecinas(mapaDeLaPartida(estado), barco).find(c => sePuedeAtracar(estado, c))!;
    const enTierra = {
      ...estado,
      jugador: { ...estado.jugador, condiciones: [{ id: 'ofrenda_a_agwe' }] },
      mundo: { ...estado.mundo, fase: 'accion' as const, posicion: { col: tierra.col, fila: tierra.fila }, posicionBarco: { ...barco } },
    };
    const r = embarcar(enTierra, new Dados(1));
    expect(r.eventos).toEqual(['vientos_favorables']);
    expect(r.estado.jugador.condiciones).toEqual([]);
    const sin = embarcar({ ...enTierra, jugador: { ...enTierra.jugador, condiciones: [] } }, new Dados(1));
    expect(sin.eventos).toEqual([]);
  });
});
