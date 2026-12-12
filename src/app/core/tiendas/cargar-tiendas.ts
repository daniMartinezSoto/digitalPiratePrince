import type { Tienda } from './tienda';

import bob from '../../data/tiendas/bob.json';
import mercante from '../../data/tiendas/mercante.json';
import nativos from '../../data/tiendas/nativos.json';

// Los JSON llegan sin tipos. Aquí, y solo aquí, le decimos que son tiendas; el test del cargador
// comprueba con el revisor que de verdad lo sean. Para añadir una tienda: su import y ponerla en la lista.
export const TIENDAS: readonly Tienda[] = [bob as Tienda, mercante as Tienda, nativos as Tienda];

export function obtenerTienda(id: string): Tienda {
  const tienda = TIENDAS.find(t => t.id === id);
  if (!tienda) throw new Error(`No existe la tienda "${id}". Tiendas: ${TIENDAS.map(t => t.id).join(', ')}`);
  return tienda;
}
