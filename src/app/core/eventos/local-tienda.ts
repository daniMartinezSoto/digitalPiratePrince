import { OBJETOS } from '../catalogos/cargar-objetos';
import type { Dados } from '../dados/dados';
import { aplicarEfectos } from '../efectos/aplicar-efectos';
import type { Estado } from '../estado/estado';
import type { MarcoEvento, TiendaEnCurso } from '../estado/pila-eventos';
import type { Efecto } from '../tablas/efecto';
import { obtenerTienda } from '../tiendas/cargar-tiendas';
import { motivoParaNoComprar, precioDeCompraDeLaTienda, seVende } from '../tiendas/consultas';
import { banderaDeUnicoComprado } from '../tiendas/tienda';
import { motivoParaNoSoltar } from '../objetos/consultas';
import { EVENTOS } from './cargar-eventos';
import type { Evento } from './evento';
import { avanzarElMotor, cimaDeLaPila, salirDelLocal, trabajoEsperando, type ResultadoMotor, type TrabajoDelMotor } from './motor';

// DENTRO DE UNA TIENDA (30-nov): comprar, vender y salir. Como la taberna, la tienda es un paso de evento
// ("tienda": "bob"), así que todo va por el motor. Qué se puede comprar y por qué no:
// core/tiendas/consultas.ts. Todo pasa por aplicarEfectos (topes, el contable al ganar oro...).

/** Compra el artículo número "indice" de la tienda (con la comida, un lote de "lote" reservas). */
export function comprarEnLaTienda(estado: Estado, indice: number, dados: Dados, lote?: number, eventos: readonly Evento[] = EVENTOS): ResultadoMotor {
  const { t, marco, local } = enLaTienda(estado, eventos, 'comprarEnLaTienda');
  const articulo = obtenerTienda(local.tienda).vende[indice];
  if (!articulo || !seVende(t.estado, local, articulo, indice)) throw new Error(`comprarEnLaTienda: el artículo ${indice} no está a la venta`);
  if (articulo.tipo === 'comida' && (lote === undefined || !articulo.lotes.includes(lote))) {
    throw new Error(`comprarEnLaTienda: la comida se compra en lotes de ${articulo.lotes.join(', ')}`);
  }
  const cantidad = articulo.tipo === 'comida' ? lote! : 1;
  const motivo = motivoParaNoComprar(t.estado, local, articulo, indice, cantidad);
  if (motivo) throw new Error(`comprarEnLaTienda: no se puede (${motivo})`);

  const precio = articulo.precio * cantidad;
  const efectos: Efecto[] = [{ tipo: 'oro', cantidad: -precio }];
  if (articulo.tipo === 'comida') efectos.push({ tipo: 'comida', cantidad });
  if (articulo.tipo === 'objeto') efectos.push({ tipo: 'ganar_objeto', objeto: articulo.objeto });
  if (articulo.tipo === 'mejora') efectos.push({ tipo: 'poner_condicion', condicion: articulo.condicion });
  if (articulo.tipo === 'objeto' && articulo.unico) efectos.push({ tipo: 'bandera', bandera: banderaDeUnicoComprado(articulo.objeto) });
  const aplicado = aplicarEfectos(t.estado, efectos, dados);
  t.estado = aplicado.estado;
  t.cambios.push(...aplicado.cambios);
  if (articulo.tipo === 'objeto') local.compradas.push(indice);

  const id = articulo.tipo === 'objeto' ? articulo.objeto : articulo.tipo === 'mejora' ? articulo.condicion : undefined;
  marco.lectura = {
    cambios: aplicado.cambios,
    local: { actividad: 'compra', que: articulo.tipo, ...(id ? { id } : {}), ...(articulo.tipo === 'comida' ? { cantidad } : {}), precio },
  };
  return avanzarElMotor(t, dados);
}

/** Le vende a la tienda el objeto de esa posición del inventario (si la tienda compra objetos). */
export function venderEnLaTienda(estado: Estado, posicion: number, dados: Dados, eventos: readonly Evento[] = EVENTOS): ResultadoMotor {
  const { t, marco, local } = enLaTienda(estado, eventos, 'venderEnLaTienda');
  const tienda = obtenerTienda(local.tienda);
  if (tienda.compraObjetos === undefined) throw new Error(`venderEnLaTienda: ${tienda.nombre} no compra objetos`);
  const llevado = t.estado.jugador.inventario[posicion];
  if (!llevado) throw new Error(`venderEnLaTienda: no hay ningún objeto en la posición ${posicion}`);
  if (motivoParaNoSoltar(t.estado.jugador, posicion, OBJETOS)) throw new Error('venderEnLaTienda: sin la mochila sin fondo no te cabe lo que llevas');
  const precio = precioDeCompraDeLaTienda(tienda, llevado.id);
  const ficha = OBJETOS.find(o => o.id === llevado.id);
  const efectos: Efecto[] = [{ tipo: 'vender_objeto', posicion }, { tipo: 'oro', cantidad: precio }];
  if (ficha?.banderaAlVender) efectos.push({ tipo: 'bandera', bandera: ficha.banderaAlVender });
  const aplicado = aplicarEfectos(t.estado, efectos, dados);
  t.estado = aplicado.estado;
  t.cambios.push(...aplicado.cambios);
  marco.lectura = { cambios: aplicado.cambios, local: { actividad: 'venta', objeto: llevado.id, precio } };
  return avanzarElMotor(t, dados);
}

/** Sale de la tienda y el evento termina. */
export function salirDeLaTienda(estado: Estado, dados: Dados, eventos: readonly Evento[] = EVENTOS): ResultadoMotor {
  const { t, marco } = enLaTienda(estado, eventos, 'salirDeLaTienda');
  marco.lectura = null;
  salirDelLocal(t, marco, dados);
  return avanzarElMotor(t, dados);
}

function enLaTienda(estado: Estado, eventos: readonly Evento[], quien: string): { t: TrabajoDelMotor; marco: MarcoEvento; local: TiendaEnCurso } {
  const t = trabajoEsperando(estado, eventos, quien);
  const marco = cimaDeLaPila(t);
  if (marco.local?.tipo !== 'tienda') throw new Error(`${quien}: no estás en una tienda`);
  return { t, marco, local: marco.local };
}
