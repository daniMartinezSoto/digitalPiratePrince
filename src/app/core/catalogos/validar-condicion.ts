import { validarModificadores } from '../modificadores/validar-modificadores';
import { TABLAS } from '../tablas/rangos/cargar-tablas';
import { validarEfecto } from '../tablas/rangos/validar-tabla';
import { AJUSTES_DE_CONDICION, CATEGORIAS_CONDICION, LUGARES_DE_CITA, LUGARES_DE_LLEGADA, PROHIBICIONES, type Condicion } from './condicion';

// Formato de los ids: minúsculas, números y guiones bajos ("el_mal").
const FORMATO_ID = /^[a-z][a-z0-9_]*$/;
const CATEGORIAS: readonly string[] = CATEGORIAS_CONDICION;
const PROHIBICIONES_VALIDAS: readonly string[] = PROHIBICIONES;
const AJUSTES_VALIDOS: readonly string[] = AJUSTES_DE_CONDICION;
const LUGARES_VALIDOS: readonly string[] = LUGARES_DE_LLEGADA;

/**
 * Revisa el catálogo de condiciones completo y devuelve la lista de errores, en castellano.
 * Lista vacía = el catálogo está bien. Se usa en los tests, no durante la partida.
 */
export function validarCondiciones(condiciones: Condicion[]): string[] {
  const seVanConAlgoQueNoExiste = condiciones
    .filter(c => c.seVaCon !== undefined && !condiciones.some(otra => otra.id === c.seVaCon))
    .map(c => `Condición "${c.id}": "seVaCon" dice "${c.seVaCon}", y esa condición no existe.`);
  return [...seVanConAlgoQueNoExiste, ...validarCondicionesUnaAUna(condiciones)];
}

function validarCondicionesUnaAUna(condiciones: Condicion[]): string[] {
  const errores: string[] = [];

  const vistos = new Set<string>();
  for (const condicion of condiciones) {
    if (vistos.has(condicion.id)) {
      errores.push(`El id "${condicion.id}" está repetido.`);
    }
    vistos.add(condicion.id);
  }

  for (const condicion of condiciones) {
    errores.push(...validarCondicion(condicion));
  }

  return errores;
}

/** Revisa una condición suelta. La miramos como objeto genérico: en el JSON puede venir cualquier cosa. */
function validarCondicion(condicion: Condicion): string[] {
  const errores: string[] = [];
  const c = condicion as unknown as Record<string, unknown>;
  const nombre = `Condición "${String(c['id'])}"`;

  if (typeof c['id'] !== 'string' || !FORMATO_ID.test(c['id'])) {
    errores.push(`${nombre}: el id debe ir en minúsculas y con guiones bajos (p. ej. "el_mal").`);
  }
  if (!esTextoConContenido(c['nombre'])) {
    errores.push(`${nombre}: le falta el nombre.`);
  }
  if (!esTextoConContenido(c['descripcion'])) {
    errores.push(`${nombre}: le falta la descripción.`);
  }
  if (c['imagen'] !== undefined && !esTextoConContenido(c['imagen'])) {
    errores.push(`${nombre}: la imagen debe ser la ruta del dibujo (un texto).`);
  }
  if (typeof c['categoria'] !== 'string' || !CATEGORIAS.includes(c['categoria'])) {
    errores.push(`${nombre}: la categoría "${String(c['categoria'])}" no existe (válidas: ${CATEGORIAS_CONDICION.join(', ')}).`);
  }

  errores.push(...validarModificadores(c['modificadores'], nombre));
  errores.push(...validarProhibe(c['prohibe'], nombre));
  errores.push(...validarAjustes(c['ajustes'], nombre));
  errores.push(...validarCadaTurno(c['cadaTurno'], nombre));
  errores.push(...validarAlLlegar(c['alLlegar'], nombre));
  errores.push(...validarCita(c['cita'], nombre));
  if (c['seVaCon'] !== undefined && (typeof c['seVaCon'] !== 'string' || !FORMATO_ID.test(c['seVaCon']))) {
    errores.push(`${nombre}: "seVaCon" debe ser el id de otra condición.`);
  }
  if (c['acumulable'] !== undefined && c['acumulable'] !== true) {
    errores.push(`${nombre}: "acumulable" solo puede ser true (si no se acumula, no se pone).`);
  }
  if (c['seGastaAlUsar'] !== undefined && c['seGastaAlUsar'] !== true) {
    errores.push(`${nombre}: "seGastaAlUsar" solo puede ser true (si no se gasta, no se pone).`);
  }
  if (c['seGastaAlUsar'] === true && c['modificadores'] === undefined) {
    errores.push(`${nombre}: "seGastaAlUsar" necesita "modificadores" (se gasta al contar en una tirada).`);
  }

  return errores;
}

/** "prohibe": una lista de prohibiciones que existen, sin repetir. */
function validarProhibe(prohibe: unknown, nombre: string): string[] {
  if (prohibe === undefined) {
    return [];
  }
  if (!Array.isArray(prohibe) || prohibe.length === 0) {
    return [`${nombre}: "prohibe" debe ser una lista con al menos una prohibición (si no prohíbe nada, quita el campo).`];
  }

  const errores: string[] = [];
  const vistas = new Set<unknown>();
  for (const prohibicion of prohibe) {
    if (!PROHIBICIONES_VALIDAS.includes(prohibicion)) {
      errores.push(`${nombre}: la prohibición "${String(prohibicion)}" no existe (válidas: ${PROHIBICIONES.join(', ')}).`);
    } else if (vistas.has(prohibicion)) {
      errores.push(`${nombre}: la prohibición "${prohibicion}" está repetida.`);
    }
    vistas.add(prohibicion);
  }
  return errores;
}

/** "ajustes": reglas que existen, cada una con un número entero distinto de 0. */
function validarAjustes(ajustes: unknown, nombre: string): string[] {
  if (ajustes === undefined) {
    return [];
  }
  if (typeof ajustes !== 'object' || ajustes === null || Array.isArray(ajustes)) {
    return [`${nombre}: "ajustes" debe ser una lista de reglas con su número, p. ej. { "famaObjetivo": 2 }.`];
  }

  const errores: string[] = [];
  for (const [regla, valor] of Object.entries(ajustes)) {
    if (!AJUSTES_VALIDOS.includes(regla)) {
      errores.push(`${nombre}: el ajuste "${regla}" no existe (válidos: ${AJUSTES_DE_CONDICION.join(', ')}).`);
    } else if (!Number.isInteger(valor) || valor === 0) {
      errores.push(`${nombre}: el ajuste "${regla}" debe ser un número entero distinto de 0.`);
    }
  }
  return errores;
}

function esTextoConContenido(valor: unknown): boolean {
  return typeof valor === 'string' && valor.trim() !== '';
}

/** "cadaTurno": efectos, una tabla que existe, o las dos cosas. */
function validarCadaTurno(cadaTurno: unknown, nombre: string): string[] {
  if (cadaTurno === undefined) {
    return [];
  }
  if (!esFicha(cadaTurno)) {
    return [`${nombre}: "cadaTurno" debe llevar "efectos", "tabla" o las dos cosas.`];
  }

  const donde = `${nombre}, cadaTurno`;
  const errores: string[] = [...camposQueSobran(cadaTurno, ['efectos', 'tabla', 'primerDia'], donde)];

  if (cadaTurno['efectos'] === undefined && cadaTurno['tabla'] === undefined) {
    errores.push(`${donde}: está vacío (necesita "efectos", "tabla" o las dos cosas).`);
  }
  errores.push(...validarEfectos(cadaTurno['efectos'], donde));

  const tabla = cadaTurno['tabla'];
  if (tabla !== undefined && !TABLAS.some(t => t.id === tabla)) {
    errores.push(`${donde}: la tabla "${String(tabla)}" no existe (data/tablas/ y cargar-tablas.ts).`);
  }
  const primerDia = cadaTurno['primerDia'];
  if (primerDia !== undefined && (!esFicha(primerDia) || !esTextoConContenido(primerDia['texto']) || Object.keys(primerDia).length !== 1)) {
    errores.push(`${donde}: "primerDia" debe ser { "texto": "..." }.`);
  }
  if (primerDia !== undefined && tabla === undefined) {
    errores.push(`${donde}: "primerDia" solo tiene sentido con una "tabla" (es el día en que no se tira).`);
  }
  return errores;
}

/** "alLlegar": un lugar que existe y, si quiere, efectos y un evento. */
function validarAlLlegar(alLlegar: unknown, nombre: string): string[] {
  if (alLlegar === undefined) {
    return [];
  }
  if (!esFicha(alLlegar)) {
    return [`${nombre}: "alLlegar" debe llevar el "lugar" (p. ej. { "lugar": "tierra" }).`];
  }

  const donde = `${nombre}, alLlegar`;
  const errores: string[] = [...camposQueSobran(alLlegar, ['lugar', 'efectos', 'evento'], donde)];

  const lugar = alLlegar['lugar'];
  if (typeof lugar !== 'string' || !LUGARES_VALIDOS.includes(lugar)) {
    errores.push(`${donde}: el lugar "${String(lugar)}" no existe (válidos: ${LUGARES_DE_LLEGADA.join(', ')}).`);
  }
  errores.push(...validarEfectos(alLlegar['efectos'], donde));

  const evento = alLlegar['evento'];
  if (evento !== undefined && (typeof evento !== 'string' || !FORMATO_ID.test(evento))) {
    errores.push(`${donde}: el evento "${String(evento)}" debe ir en minúsculas y con guiones bajos.`);
  }
  return errores;
}

/** "cita": un tipo de casilla que existe y el evento que salta al llegar. (Que el evento exista lo mira el test de eventos.) */
function validarCita(cita: unknown, nombre: string): string[] {
  if (cita === undefined) {
    return [];
  }
  const donde = `${nombre}, cita`;
  if (!esFicha(cita)) {
    return [`${donde}: debe ser { "lugar": "aldea", "evento": "..." }.`];
  }
  const errores: string[] = [...camposQueSobran(cita, ['lugar', 'evento', 'distancia'], donde)];
  if (typeof cita['lugar'] !== 'string' || !(LUGARES_DE_CITA as readonly string[]).includes(cita['lugar'])) {
    errores.push(`${donde}: el lugar "${String(cita['lugar'])}" no vale (válidos: ${LUGARES_DE_CITA.join(', ')}).`);
  }
  const lejos = cita['lugar'] === 'lejos';
  // "lejos": el evento lo pone cada mapa (opcional aquí); en los demás lugares es obligatorio.
  if ((!lejos || cita['evento'] !== undefined) && (typeof cita['evento'] !== 'string' || !FORMATO_ID.test(cita['evento']))) {
    errores.push(`${donde}: falta el "evento" (en minúsculas y con guiones bajos).`);
  }
  const d = cita['distancia'];
  if (lejos) {
    const valida = Array.isArray(d) && d.length === 2 && d.every(n => Number.isInteger(n)) && (d[0] as number) >= 1 && (d[0] as number) <= (d[1] as number);
    if (!valida) errores.push(`${donde}: "lejos" necesita "distancia": [mínima, máxima] (enteros, la mínima 1 o más y no mayor que la máxima).`);
  } else if (d !== undefined) {
    errores.push(`${donde}: "distancia" solo vale con el lugar "lejos".`);
  }
  return errores;
}

/** Una lista de efectos escrita en la ficha: se revisa igual que los efectos de una tabla. */
function validarEfectos(efectos: unknown, donde: string): string[] {
  if (efectos === undefined) {
    return [];
  }
  if (!Array.isArray(efectos) || efectos.length === 0) {
    return [`${donde}: "efectos" debe ser una lista con al menos un efecto (si no hay ninguno, quita el campo).`];
  }
  return efectos.flatMap(efecto => validarEfecto(efecto, donde));
}

function camposQueSobran(ficha: Record<string, unknown>, permitidos: string[], donde: string): string[] {
  const sobran = Object.keys(ficha).filter(campo => !permitidos.includes(campo));
  return sobran.length === 0 ? [] : [`${donde}: sobra ${sobran.map(c => `"${c}"`).join(', ')}.`];
}

function esFicha(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}
