import { Dados } from '../dados/dados';
import type { Estado } from '../estado/estado';
import { crearPartida } from '../partida/crear-partida';
import { comprarEnLaTienda, salirDeLaTienda, venderEnLaTienda } from './local-tienda';
import type { ResultadoMotor } from './motor';
import { lanzarEventos, vistaDelEvento } from './motor';
import type { VistaDeLaTienda } from '../tiendas/consultas';
import { obtenerTienda } from '../tiendas/cargar-tiendas';
import { banderaDeUnicoComprado } from '../tiendas/tienda';

// LAS TIENDAS (30-nov): el emporio de Bob (E017) y el mercante. Paso "tienda" del motor (un local).
// Bob: comida a 1 (lotes de 1 y 5), su lista a los precios del libro, uno de cada por visita; el loro, una
// sola vez en toda la partida; no compra nada. Mercante: comida a 3 (lotes de 5 y 10), las tres mejoras del
// barco (una de cada) y te compra objetos a 1,5 veces su precio de venta.

type Donde = 'barco' | 'puerto' | 'otro';

function estadoEn(donde: Donde = 'barco', cambios: Partial<Estado['jugador']> = {}): Estado {
  const { estado } = crearPartida(1, 'Prueba');
  const posicion = donde === 'barco' ? { ...estado.mundo.posicionBarco } : donde === 'puerto' ? { col: 6, fila: 2 } : estado.mundo.posicion;
  return {
    ...estado,
    jugador: { ...estado.jugador, oro: 500, comida: 0, inventario: [], seguidores: [], condiciones: [], ...cambios },
    mundo: { ...estado.mundo, fase: 'accion', posicion },
  };
}

const vista = (r: ResultadoMotor) => vistaDelEvento(r.estado)!;
const tienda = (r: ResultadoMotor) => vista(r).local as VistaDeLaTienda;
const entrarEnBob = (estado: Estado = estadoEn(), semilla = 1) => lanzarEventos(estado, ['bob_vendedor_ambulante'], new Dados(semilla));

/** Bob con estos objetos en el surtido de la visita (para probar uno concreto sin depender del azar). */
function conSurtido(r: ResultadoMotor, ids: string[]): ResultadoMotor {
  const pila = structuredClone(r.estado.mundo.pilaEventos);
  const local = pila[pila.length - 1].local!;
  if (local.tipo !== 'tienda') throw new Error('no es una tienda');
  local.surtido = obtenerTienda('bob').vende.flatMap((a, i) => (a.tipo === 'objeto' && ids.includes(a.objeto) ? [i] : []));
  return { ...r, estado: { ...r.estado, mundo: { ...r.estado.mundo, pilaEventos: pila } } };
}
const TODO_BOB = ['medicina', 'bigote_falso', 'loro_parlante', 'ron', 'mapa_misterioso', 'kit_de_reparaciones'];
const bob = (estado: Estado = estadoEn()) => conSurtido(entrarEnBob(estado), TODO_BOB);
const mercante = (estado: Estado = estadoEn()) => lanzarEventos(estado, ['tienda_del_mercante'], new Dados(1));
const indiceDe = (r: ResultadoMotor, id: string) => tienda(r).articulos.find(a => a.articulo.tipo === 'objeto' ? a.articulo.objeto === id : a.articulo.tipo === 'mejora' && a.articulo.condicion === id)!.indice;
const dados = () => new Dados(1);

describe('el emporio de Bob (E017)', () => {
  it('la entrada según dónde estés; luego, su tienda: la comida siempre y 6 objetos de su surtido', () => {
    for (const [donde, frase] of [['barco', 'Abarloáis'], ['puerto', 'muelle'], ['otro', 'tenderete']] as const) {
      const r = entrarEnBob(estadoEn(donde));
      expect(JSON.stringify(vista(r)), donde).toContain(frase);
      expect(tienda(r)).toMatchObject({ tipo: 'tienda', tienda: 'bob', ventas: [] });
      expect(tienda(r).articulos).toHaveLength(7);
      expect(tienda(r).articulos[0].articulo.tipo).toBe('comida');
    }
  });

  it('el surtido cambia de una visita a otra (sorteado al entrar)', () => {
    const surtidos = new Set([1, 2, 3, 4, 5, 6, 7, 8].map(s => tienda(entrarEnBob(estadoEn(), s)).articulos.map(a => a.indice).join(',')));
    expect(surtidos.size).toBeGreaterThan(1);
  });

  it('un artículo que no ha salido en el surtido no se puede comprar', () => {
    const r = conSurtido(entrarEnBob(), ['ron']);
    const medicina = obtenerTienda('bob').vende.findIndex(a => a.tipo === 'objeto' && a.objeto === 'medicina');
    expect(() => comprarEnLaTienda(r.estado, medicina, dados())).toThrow(/no está a la venta/);
  });

  it('el loro, ya comprado, no entra en el sorteo', () => {
    const comprado = estadoEn();
    comprado.mundo.banderas = { ...comprado.mundo.banderas, [banderaDeUnicoComprado('loro_parlante')]: true };
    for (let s = 1; s <= 20; s++) {
      expect(tienda(entrarEnBob(comprado, s)).articulos.some(a => a.articulo.tipo === 'objeto' && a.articulo.objeto === 'loro_parlante')).toBe(false);
    }
  });

  it('comida a 1 de oro, en lotes de 1 y de 5; con la bodega llena, no', () => {
    const r = comprarEnLaTienda(bob().estado, 0, dados(), 5);
    expect(r.estado.jugador).toMatchObject({ oro: 495, comida: 5 });
    expect(tienda(r).articulos[0].lotes!.map(l => [l.lote, l.precio])).toEqual([[1, 1], [5, 5]]);
    const llena = bob(estadoEn('barco', { comida: 20 }));
    expect(tienda(llena).articulos[0]).toMatchObject({ disponible: false });
    expect(() => comprarEnLaTienda(llena.estado, 0, dados(), 1)).toThrow(/comida_llena/);
  });

  it('un objeto: se paga, va al inventario y no se puede comprar otro igual en la misma visita', () => {
    let r = bob();
    const ron = indiceDe(r, 'ron');
    r = comprarEnLaTienda(r.estado, ron, dados());
    expect(r.estado.jugador.oro).toBe(488);
    expect(r.estado.jugador.inventario.map(o => o.id)).toEqual(['ron']);
    expect(tienda(r).articulos.find(a => a.indice === ron)).toMatchObject({ disponible: false, motivo: 'ya_comprado' });
    // En otra visita, sí.
    const otra = conSurtido(entrarEnBob(salirDeLaTienda(r.estado, dados()).estado), ['ron']);
    expect(tienda(otra).articulos.find(a => a.indice === ron)?.disponible).toBe(true);
  });

  it('el loro es único: comprado una vez, no vuelve a salir en ninguna visita', () => {
    let r = bob();
    r = comprarEnLaTienda(r.estado, indiceDe(r, 'loro_parlante'), dados());
    expect(r.estado.jugador.inventario.map(o => o.id)).toEqual(['loro_parlante']);
    expect(tienda(r).articulos.some(a => a.articulo.tipo === 'objeto' && a.articulo.objeto === 'loro_parlante')).toBe(false);
    const otra = conSurtido(entrarEnBob(salirDeLaTienda(r.estado, dados()).estado), ['loro_parlante']);
    expect(tienda(otra).articulos.some(a => a.articulo.tipo === 'objeto' && a.articulo.objeto === 'loro_parlante')).toBe(false);
  });

  it('sin oro o sin sitio en el inventario, no deja', () => {
    const pobre = bob(estadoEn('barco', { oro: 5 }));
    expect(tienda(pobre).articulos.find(a => a.indice === indiceDe(pobre, 'ron'))).toMatchObject({ disponible: false, motivo: 'sin_oro' });
    const lleno = bob(estadoEn('barco', { inventario: Array.from({ length: 6 }, () => ({ id: 'biblia' })) }));
    expect(tienda(lleno).articulos.find(a => a.indice === indiceDe(lleno, 'ron'))).toMatchObject({ disponible: false, motivo: 'no_cabe' });
  });

  it('el mapa misterioso se compra como objeto (al usarlo lanzará E024)', () => {
    const r = bob();
    expect(comprarEnLaTienda(r.estado, indiceDe(r, 'mapa_misterioso'), dados()).estado.jugador.inventario.map(o => o.id)).toEqual(['mapa_misterioso']);
  });

  it('salir: el evento termina', () => {
    expect(salirDeLaTienda(bob().estado, dados()).terminado).toBe(true);
  });
});

describe('la tienda del mercante', () => {
  it('víveres a 3 en lotes de 5 y de 10', () => {
    const r = comprarEnLaTienda(mercante().estado, 0, dados(), 10);
    expect(r.estado.jugador).toMatchObject({ oro: 470, comida: 10 });
    expect(() => comprarEnLaTienda(mercante().estado, 0, dados(), 1)).toThrow(/lotes/);
  });

  it('mejoras del barco: se pone la condición y, si ya la tienes, no se vuelve a comprar', () => {
    let r = mercante();
    const velas = indiceDe(r, 'velas_nuevas');
    r = comprarEnLaTienda(r.estado, velas, dados());
    expect(r.estado.jugador.condiciones.map(c => c.id)).toEqual(['velas_nuevas']);
    expect(r.estado.jugador.oro).toBe(400);
    expect(tienda(r).articulos.find(a => a.indice === velas)).toMatchObject({ disponible: false, motivo: 'ya_la_tienes' });
  });

  it('compra cualquier objeto a 1,5 veces su precio de venta', () => {
    const r = mercante(estadoEn('barco', { inventario: [{ id: 'amuleto_kalinago' }] }));
    expect(tienda(r).ventas).toEqual([{ posicion: 0, objeto: 'amuleto_kalinago', precio: 60, disponible: true }]);
    const vendido = venderEnLaTienda(r.estado, 0, dados());
    expect(vendido.estado.jugador.inventario).toEqual([]);
    expect(vendido.estado.jugador.oro).toBe(560);
  });

  it('Bob no compra nada', () => {
    const r = entrarEnBob(estadoEn('barco', { inventario: [{ id: 'biblia' }] }));
    expect(tienda(r).ventas).toEqual([]);
    expect(() => venderEnLaTienda(r.estado, 0, dados())).toThrow(/no compra/);
  });
});
