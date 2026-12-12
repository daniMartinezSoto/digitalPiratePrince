import { Dados } from '../dados/dados';
import { ponerTrampaOculta } from '../dados/trampa-oculta';
import type { Estado } from '../estado/estado';
import { casillaInicialDelBarco, mapaDeLaPartida } from '../mapa/donde-estas';
import { rasgoEn } from '../mapa/sitio-actual';
import { crearPartida } from '../partida/crear-partida';
import { esAgua } from '../turno/lugar';
import { OBJETOS } from '../catalogos/cargar-objetos';
import type { VistaDeLaTienda } from '../tiendas/consultas';
import { comprarEnLaTienda } from './local-tienda';
import { continuarEvento, lanzarEventos, vistaDelEvento, type ResultadoMotor } from './motor';

// NATIVOS AMISTOSOS (E055; decidido por el autor el 10-dic): siempre se puede comerciar con ellos (tienda "nativos":
// comida a 3, ungüento 6, lanza kalinago 50, ayahuasca 20, joyas kalinago 40 que se venden por 90). En tierra, en una
// casilla libre, chequeo de Ingenio al entrar: superado, te llevan a su aldea y la casilla pasa a ser aldea para
// siempre ("cambiar_rasgo_aqui"). Con vínculo nativo, sin chequeo. A bordo (el islote) o en una casilla con algo
// (ruinas, puerto...), solo comerciar. No compran objetos.

function enTierra(cambios: Partial<Estado['jugador']> = {}, conRasgo = false): Estado {
  const { estado } = crearPartida(1, 'Prueba');
  const mapa = mapaDeLaPartida(estado);
  const barco = casillaInicialDelBarco(mapa)!;
  const tierra = mapa.casillas.find(c => !esAgua(c.terreno) && (rasgoEn(estado, c) !== undefined) === conRasgo && (c.col !== barco.col || c.fila !== barco.fila))!;
  return {
    ...estado,
    jugador: { ...estado.jugador, oro: 100, ingenio: 3, inventario: [], seguidores: [], condiciones: [], ...cambios },
    mundo: { ...estado.mundo, fase: 'accion', banderas: {}, marcas: [], posicion: { col: tierra.col, fila: tierra.fila }, posicionBarco: barco },
  };
}

function seguir(r: ResultadoMotor): ResultadoMotor {
  for (let i = 0; i < 6 && vistaDelEvento(r.estado)?.modo === 'continuar'; i++) r = continuarEvento(r.estado, new Dados(1));
  return r;
}

function nativos(e: Estado, dado = 1): ResultadoMotor {
  const dados = new Dados(1);
  ponerTrampaOculta(dados, dado);
  return seguir(lanzarEventos(e, ['nativos'], dados));
}

const aqui = (r: ResultadoMotor) => rasgoEn(r.estado, r.estado.mundo.posicion);
const texto = (r: ResultadoMotor) => JSON.stringify(vistaDelEvento(r.estado));

describe('nativos amistosos (E055)', () => {
  it('en tierra, superando el Ingenio, te llevan a su aldea: la casilla pasa a ser aldea; y se abre la tienda', () => {
    const r = nativos(enTierra(), 1);
    expect(aqui(r)).toBe('aldea');
    expect(texto(r)).toContain('Te llevan a su aldea');
    expect(vistaDelEvento(r.estado)!.modo).toBe('local');
  });

  it('fallando el Ingenio no hay aldea, pero se comercia igual', () => {
    const r = nativos(enTierra(), 6);
    expect(aqui(r)).toBeUndefined();
    expect(texto(r)).toContain('el oro lo entiende todo el mundo');
    expect(vistaDelEvento(r.estado)!.modo).toBe('local');
  });

  it('con vínculo nativo, sin chequeo: te reconocen como amigo y te llevan a la aldea', () => {
    const r = nativos(enTierra({ condiciones: [{ id: 'vinculo_nativo' }] }), 6);
    expect(aqui(r)).toBe('aldea');
    expect(texto(r)).toContain('amigo de su pueblo');
  });

  it('a bordo (el islote) o en una casilla que ya tiene algo: solo comerciar, sin chequeo ni aldea', () => {
    const base = enTierra();
    const aBordo: Estado = { ...base, mundo: { ...base.mundo, posicion: { ...base.mundo.posicionBarco } } };
    const enElMar = nativos(aBordo, 1);
    expect(vistaDelEvento(enElMar.estado)!.modo).toBe('local');
    expect(enElMar.estado.mundo.marcas.filter(m => m.tipo === 'rasgo_cambiado')).toEqual([]);
    const ocupada = enTierra({}, true);
    const antes = rasgoEn(ocupada, ocupada.mundo.posicion);
    const r = nativos(ocupada, 1);
    expect(aqui(r)).toBe(antes);
    expect(r.estado.mundo.marcas.filter(m => m.tipo === 'rasgo_cambiado')).toEqual([]);
  });

  it('venden lo del libro (las joyas kalinago por 40, se venden por 90) y no compran objetos', () => {
    const r = nativos(enTierra({ inventario: [{ id: 'ron' }] }), 6);
    const tienda = vistaDelEvento(r.estado)!.local as VistaDeLaTienda;
    expect(tienda.articulos.map(a => (a.articulo.tipo === 'objeto' ? a.articulo.objeto : a.articulo.tipo))).toEqual(['comida', 'unguento', 'lanza_kalinago', 'ayahuasca', 'joyas_kalinago']);
    expect(tienda.ventas).toEqual([]);
    const joyas = tienda.articulos.find(a => a.articulo.tipo === 'objeto' && a.articulo.objeto === 'joyas_kalinago')!;
    const comprado = comprarEnLaTienda(r.estado, joyas.indice, new Dados(1));
    expect(comprado.estado.jugador.oro).toBe(60);
    expect(comprado.estado.jugador.inventario.map(o => o.id)).toEqual(['ron', 'joyas_kalinago']);
    expect(OBJETOS.find(o => o.id === 'joyas_kalinago')!.precioVenta).toBe(90);
  });
});
