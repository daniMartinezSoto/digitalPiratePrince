import { TIENDAS } from './cargar-tiendas';
import { validarTienda } from './validar-tienda';

describe('las tiendas (data/tiendas/)', () => {
  it('todas pasan el revisor y no hay dos con el mismo id', () => {
    for (const tienda of TIENDAS) expect(validarTienda(tienda), tienda.id).toEqual([]);
    expect(new Set(TIENDAS.map(t => t.id)).size).toBe(TIENDAS.length);
  });

  it('el revisor encuentra lo que está mal', () => {
    expect(validarTienda({ id: 'x', nombre: 'X', vende: [{ tipo: 'objeto', objeto: 'no_existe', precio: 5 }, { tipo: 'mejora', condicion: 'escorbuto', precio: 5 }, { tipo: 'comida', precio: 1, lotes: [] }] })).toHaveLength(3);
  });
});
