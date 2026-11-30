// LAS TIENDAS (30-nov). Cada tienda es un archivo en data/tiendas/<id>.json y la abre un paso de evento
// con "tienda": "<id>" (como la taberna, es un "local": mientras estás dentro el evento sigue en marcha).
// PARA AÑADIR UNA TIENDA: escribe su archivo y añade su import en core/tiendas/cargar-tiendas.ts. El
// revisor (validar-tienda.ts) comprueba que todo exista. Precios ORIENTATIVOS: se ajustarán con las pruebas
// de economía (decidido por el autor).
//
// Lo que se vende ("vende"), cada artículo con su "precio":
//   { "tipo": "comida", "precio": 1, "lotes": [1, 5] }      comida a ese precio la reserva, por lotes (sin
//                                                            límite; con la bodega llena, no deja)
//   { "tipo": "objeto", "objeto": "ron", "precio": 12 }      un objeto del catálogo: UNO por visita; con
//                                                            "unico": true, una sola vez en toda la partida
//                                                            (el loro de Bob)
//   { "tipo": "mejora", "condicion": "velas_nuevas", ... }   una mejora del barco (condición de la categoría
//                                                            "mejora"): si ya la tienes, no se puede
// Lo que compra: "compraObjetos": 1.5 = te compra cualquier objeto a su precio de venta × 1,5 (redondeado).
//
// EL SURTIDO (30-nov, pedido por el autor: Bob tiene demasiadas cosas): los artículos con "surtido": true
// no salen siempre. Cada visita salen al azar "surtidoPorVisita" de ellos (los únicos ya comprados no
// cuentan); los demás artículos salen siempre (la comida de Bob).

interface ArticuloBase {
  // true = entra en el sorteo del surtido de cada visita (ver arriba).
  surtido?: true;
}

export interface ArticuloComida extends ArticuloBase {
  tipo: 'comida';
  precio: number;
  lotes: number[];
}

export interface ArticuloObjeto extends ArticuloBase {
  tipo: 'objeto';
  objeto: string;
  precio: number;
  unico?: true;
}

export interface ArticuloMejora extends ArticuloBase {
  tipo: 'mejora';
  condicion: string;
  precio: number;
}

export type Articulo = ArticuloComida | ArticuloObjeto | ArticuloMejora;

export interface Tienda {
  id: string;
  nombre: string;
  vende: Articulo[];
  compraObjetos?: number;
  // Cuántos artículos del surtido salen en cada visita.
  surtidoPorVisita?: number;
}

/** La bandera que recuerda que un artículo "unico" ya se compró (no vuelve a salir en ninguna tienda). */
export function banderaDeUnicoComprado(idObjeto: string): string {
  return `comprado_${idObjeto}`;
}
