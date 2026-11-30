import { CONDICIONES } from '../catalogos/cargar-condiciones';
import { OBJETOS } from '../catalogos/cargar-objetos';

// EL REVISOR DE TIENDAS: dice qué está mal en una tienda (lista vacía = está bien).
export function validarTienda(t: unknown): string[] {
  if (typeof t !== 'object' || t === null) return ['La tienda debe ser un objeto.'];
  const tienda = t as Record<string, unknown>;
  const nombre = `Tienda "${String(tienda['id'])}"`;
  const errores: string[] = [];
  for (const campo of Object.keys(tienda)) {
    if (!['id', 'nombre', 'vende', 'compraObjetos', 'surtidoPorVisita'].includes(campo)) errores.push(`${nombre}: el campo "${campo}" no existe.`);
  }
  if (typeof tienda['id'] !== 'string' || !/^[a-z][a-z0-9_]*$/.test(tienda['id'])) errores.push(`${nombre}: el id debe ir en minúsculas y con guiones bajos.`);
  if (typeof tienda['nombre'] !== 'string' || tienda['nombre'].trim() === '') errores.push(`${nombre}: falta el nombre.`);
  const compra = tienda['compraObjetos'];
  if (compra !== undefined && (typeof compra !== 'number' || compra <= 0)) errores.push(`${nombre}: "compraObjetos" debe ser un número mayor que 0 (1.5 = paga 1,5 veces el precio de venta).`);
  const porVisita = tienda['surtidoPorVisita'];
  const conSurtido = Array.isArray(tienda['vende']) && tienda['vende'].some(a => typeof a === 'object' && a !== null && (a as Record<string, unknown>)['surtido'] === true);
  if (porVisita !== undefined && (!Number.isInteger(porVisita) || (porVisita as number) < 1)) errores.push(`${nombre}: "surtidoPorVisita" debe ser un número entero mayor que 0.`);
  if (conSurtido && porVisita === undefined) errores.push(`${nombre}: hay artículos con "surtido" pero falta "surtidoPorVisita" (cuántos salen cada visita).`);
  if (!conSurtido && porVisita !== undefined) errores.push(`${nombre}: tiene "surtidoPorVisita" pero ningún artículo lleva "surtido": true.`);
  const vende = tienda['vende'];
  if (!Array.isArray(vende)) return [...errores, `${nombre}: "vende" debe ser una lista de artículos.`];
  vende.forEach((a, i) => {
    const donde = `${nombre}, artículo ${i + 1}`;
    if (typeof a !== 'object' || a === null) {
      errores.push(`${donde}: debe ser un objeto.`);
      return;
    }
    const articulo = a as Record<string, unknown>;
    if (articulo['surtido'] !== undefined && articulo['surtido'] !== true) errores.push(`${donde}: "surtido" solo puede ser true.`);
    if (!Number.isInteger(articulo['precio']) || (articulo['precio'] as number) < 0) errores.push(`${donde}: el precio debe ser un número entero de 0 o más.`);
    switch (articulo['tipo']) {
      case 'comida': {
        const lotes = articulo['lotes'];
        if (!Array.isArray(lotes) || lotes.length === 0 || lotes.some(l => !Number.isInteger(l) || l < 1)) errores.push(`${donde}: "lotes" debe ser una lista de cantidades (p. ej. [1, 5]).`);
        break;
      }
      case 'objeto':
        if (!OBJETOS.some(o => o.id === articulo['objeto'])) errores.push(`${donde}: el objeto "${String(articulo['objeto'])}" no existe en data/objetos.json.`);
        if (articulo['unico'] !== undefined && articulo['unico'] !== true) errores.push(`${donde}: "unico" solo puede ser true.`);
        break;
      case 'mejora': {
        const condicion = CONDICIONES.find(c => c.id === articulo['condicion']);
        if (!condicion) errores.push(`${donde}: la condición "${String(articulo['condicion'])}" no existe.`);
        else if (condicion.categoria !== 'mejora') errores.push(`${donde}: "${condicion.id}" no es una mejora del barco (categoría "mejora").`);
        break;
      }
      default:
        errores.push(`${donde}: el tipo "${String(articulo['tipo'])}" no existe (válidos: comida, objeto, mejora).`);
    }
  });
  return errores;
}
