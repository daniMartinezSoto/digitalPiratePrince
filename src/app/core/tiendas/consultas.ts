import { AJUSTES } from '../ajustes/ajustes';
import { OBJETOS } from '../catalogos/cargar-objetos';
import { tieneCondicion } from '../condiciones/condiciones-vigentes';
import type { Dados } from '../dados/dados';
import type { Estado } from '../estado/estado';
import type { TiendaEnCurso } from '../estado/pila-eventos';
import { cabeObjeto, motivoParaNoSoltar } from '../objetos/consultas';
import { obtenerTienda } from './cargar-tiendas';
import { banderaDeUnicoComprado, type Articulo, type Tienda } from './tienda';

// LO QUE SE VE DENTRO DE UNA TIENDA (30-nov; solo lee): qué se puede comprar y vender, a qué precio, y
// por qué no. Las compras y ventas: core/eventos/local-tienda.ts.

export type MotivoEnLaTienda = 'sin_oro' | 'ya_comprado' | 'no_cabe' | 'ya_la_tienes' | 'comida_llena';

export interface LoteVisible {
  lote: number;
  precio: number;
  disponible: boolean;
  motivo?: MotivoEnLaTienda;
}

export interface ArticuloVisible {
  // Su número en "vende" (lo que se pasa al comprar).
  indice: number;
  articulo: Articulo;
  disponible: boolean;
  motivo?: MotivoEnLaTienda;
  // Solo la comida: un botón por lote.
  lotes?: LoteVisible[];
}

export interface VentaVisible {
  // Su posición en el inventario (lo que se pasa al vender).
  posicion: number;
  objeto: string;
  precio: number;
  disponible: boolean;
  motivo?: 'mochila_llena';
}

export interface VistaDeLaTienda {
  tipo: 'tienda';
  tienda: string;
  nombre: string;
  articulos: ArticuloVisible[];
  // Lo que te compra (vacío si la tienda no compra objetos).
  ventas: VentaVisible[];
}

export function vistaDeLaTienda(estado: Estado, local: TiendaEnCurso): VistaDeLaTienda {
  const tienda = obtenerTienda(local.tienda);
  return {
    tipo: 'tienda',
    tienda: tienda.id,
    nombre: tienda.nombre,
    // Los únicos ya comprados no vuelven a salir, y del surtido solo lo que ha salido en esta visita.
    articulos: tienda.vende.flatMap((articulo, indice) => (seVende(estado, local, articulo, indice) ? [articuloVisible(estado, local, articulo, indice)] : [])),
    ventas: ventasVisibles(estado, tienda),
  };
}

/** ¿Está a la venta en esta visita? (No agotado y, si es del surtido, que haya salido.) */
export function seVende(estado: Estado, local: TiendaEnCurso, articulo: Articulo, indice: number): boolean {
  return !articuloAgotado(estado, articulo) && (!articulo.surtido || (local.surtido ?? []).includes(indice));
}

/** Sortea el surtido de una visita: "surtidoPorVisita" artículos al azar de los que llevan "surtido" (sin los agotados). */
export function sortearSurtido(estado: Estado, tienda: Tienda, dados: Dados): number[] {
  const candidatos = tienda.vende.flatMap((a, i) => (a.surtido && !articuloAgotado(estado, a) ? [i] : []));
  const cuantos = Math.min(tienda.surtidoPorVisita ?? 0, candidatos.length);
  const elegidos: number[] = [];
  for (let n = 0; n < cuantos; n++) {
    const [uno] = candidatos.splice(dados.entero(0, candidatos.length - 1), 1);
    elegidos.push(uno);
  }
  return elegidos.sort((a, b) => a - b);
}

/** Un artículo "unico" que ya se compró alguna vez en la partida: ya no sale. */
export function articuloAgotado(estado: Estado, articulo: Articulo): boolean {
  return articulo.tipo === 'objeto' && articulo.unico === true && estado.mundo.banderas[banderaDeUnicoComprado(articulo.objeto)] === true;
}

/** Por qué no se puede comprar (con la comida, ese lote). undefined = se puede. */
export function motivoParaNoComprar(estado: Estado, local: TiendaEnCurso, articulo: Articulo, indice: number, lote = 1): MotivoEnLaTienda | undefined {
  switch (articulo.tipo) {
    case 'comida':
      if (estado.jugador.comida >= AJUSTES.comidaMaxima) return 'comida_llena';
      return estado.jugador.oro < articulo.precio * lote ? 'sin_oro' : undefined;
    case 'objeto':
      if (local.compradas.includes(indice)) return 'ya_comprado';
      if (!cabeObjeto(estado.jugador, articulo.objeto)) return 'no_cabe';
      return estado.jugador.oro < articulo.precio ? 'sin_oro' : undefined;
    case 'mejora':
      if (tieneCondicion(estado.jugador, articulo.condicion)) return 'ya_la_tienes';
      return estado.jugador.oro < articulo.precio ? 'sin_oro' : undefined;
  }
}

/** Lo que paga la tienda por un objeto: su precio de venta × "compraObjetos", redondeado. */
export function precioDeCompraDeLaTienda(tienda: Tienda, idObjeto: string): number {
  const ficha = OBJETOS.find(o => o.id === idObjeto);
  if (!ficha || tienda.compraObjetos === undefined) return 0;
  return Math.round(ficha.precioVenta * tienda.compraObjetos);
}

function articuloVisible(estado: Estado, local: TiendaEnCurso, articulo: Articulo, indice: number): ArticuloVisible {
  if (articulo.tipo === 'comida') {
    const lotes = articulo.lotes.map(lote => {
      const motivo = motivoParaNoComprar(estado, local, articulo, indice, lote);
      return motivo ? { lote, precio: articulo.precio * lote, disponible: false, motivo } : { lote, precio: articulo.precio * lote, disponible: true };
    });
    return { indice, articulo, disponible: lotes.some(l => l.disponible), lotes };
  }
  const motivo = motivoParaNoComprar(estado, local, articulo, indice);
  return motivo ? { indice, articulo, disponible: false, motivo } : { indice, articulo, disponible: true };
}

function ventasVisibles(estado: Estado, tienda: Tienda): VentaVisible[] {
  if (tienda.compraObjetos === undefined) return [];
  return estado.jugador.inventario.map((llevado, posicion) => {
    const precio = precioDeCompraDeLaTienda(tienda, llevado.id);
    const motivo = motivoParaNoSoltar(estado.jugador, posicion, OBJETOS);
    return motivo ? { posicion, objeto: llevado.id, precio, disponible: false, motivo } : { posicion, objeto: llevado.id, precio, disponible: true };
  });
}
