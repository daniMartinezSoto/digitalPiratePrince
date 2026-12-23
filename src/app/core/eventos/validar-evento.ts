import { CONDICIONES } from '../catalogos/cargar-condiciones';
import { IDS_TIRADA } from '../modificadores/id-tirada';
import { BARCOS } from '../catalogos/cargar-barcos';
import { OBJETOS } from '../catalogos/cargar-objetos';
import { validarPedidosDeEnemigos } from '../catalogos/validar-barco';
import { ENCUENTROS } from '../encuentros/cargar-encuentros';
import { rangoDeTirada } from '../dados/tirada';
import { validarEfecto } from '../tablas/rangos/validar-tabla';
import { DIRECCIONES } from '../mapa/hexagonos';
import { TIPOS_SEGUIDOR } from '../catalogos/cargar-seguidores';
import { LUGARES } from '../turno/lugar';
import { TIPOS_DE_MARCA } from '../estado/mundo';
import { TIENDAS } from '../tiendas/cargar-tiendas';
import sobrenombresJson from '../../data/personaje/sobrenombres.json';
import { PASOS_DE_PRISION } from '../prision/prision';
import { CATEGORIAS_CONDICION } from '../catalogos/condicion';
import { RESULTADOS_DE_GUARIDA } from '../guarida/explorada';
import { ALGUN_SEGUIDOR, COSAS_CONFISCADAS, TRIPULACION_COMPLETA, GUARIDA_EN_EL_MAPA, SITIO_PARA_GUARIDA_AL_LADO, A_BORDO, SOSPECHOSO_ES_SEGUIDOR, PREFIJO_DIAS_PRESO, PREFIJO_FAMA_MINIMA, PREFIJO_ORO_MINIMO, PREFIJO_TRIPULACION_HASTA, PRISION_DE_BAJA_SEGURIDAD, CANTIDAD_DEL_EVENTO, PASO_INICIAL, PREFIJO_AGOTADO, PREFIJO_BANDERA, PREFIJO_VENTAJA, REQUISITOS, SIN_SITIO_PARA_ISLA, SITIO_LIBRE_AQUI, PREFIJO_EN_CURSO, PREFIJO_LUGAR, PREFIJO_MARCA, PREFIJO_SOBRENOMBRE, TIPOS_DE_LOCAL, VENTAJAS_DE_TIRADA, type Evento } from './evento';

// REVISOR DE EVENTOS (Sprint 10, paso 1). Revisa lo que se escribe en data/eventos/ y devuelve
// los errores en castellano, todos a la vez. Lista vacía = está bien. No lanza errores.
// Se usa en los tests (el del cargador revisa TODOS los eventos), no durante la partida.
//
// Qué comprueba:
//   - el evento: id, título, "inicio", campos que sobran, ids repetidos;
//   - cada paso: que no esté vacío, que tenga UNA sola forma de seguir, que los pasos a los que
//     salta existan y que se pueda llegar a él desde "inicio";
//   - opciones, tiradas (sin huecos ni solapes, como las tablas), chequeos y combates;
//   - los efectos, con el revisor de siempre (objetos, condiciones y seguidores del catálogo);
//   - la cantidad del evento: que su dado sea válido y que nadie use {cantidad} / "cantidad" sin que
//     ningún paso la tire;
//   - los pasos "segun" (barco, puerto, otro).
// Lo que NO puede comprobar todavía: que los eventos a los que se salta existan. Mientras falten,
// el juego los enseña como "pendientes". La lista de los que faltan la da eventosQueFaltan.

const FORMATO_ID = /^[a-z][a-z0-9_]*$/;
const FORMATO_LIBRO = /^E\d{3}$/;

const CAMPOS_EVENTO = ['id', 'titulo', 'imagen', 'unaVez', 'maxVeces', 'juntarRepetidos', 'entradas', 'pasos', 'libro', 'muerte'];
const CAMPOS_RAMA = ['texto', 'efectos', 'amuletoMaldito', 'desviar', 'paso', 'evento', 'tiradaOculta', 'empezarEn', 'llamar', 'muerte', 'pausa', 'cerrarLocal', 'echarDeLaCasilla', 'bonoAlDado', 'subirCantidad', 'prision', 'guarida'];
// Las formas de seguir que llevan dentro sus propias salidas ("segun" no espera al jugador, pero
// también lleva dentro por dónde se sigue).
const SALIDAS_CON_ELECCION = ['opciones', 'tirada', 'chequeo', 'combate', 'combateNaval', 'segun', 'siTiene', 'local', 'tienda', 'elegirDireccion'];
const CAMPOS_PASO = [...CAMPOS_RAMA, ...SALIDAS_CON_ELECCION, 'cantidad', 'imagen', 'ofreceSeguidor', 'buscarInformacion', 'textoSegunSobrenombre', 'sospechoso', 'opcionesAlAzar', 'sinRepetirDe'];
const LUGARES_DE_SEGUN = ['barco', 'puerto', 'otro'];
const MARCA_DE_CANTIDAD = `{${CANTIDAD_DEL_EVENTO}}`;
const CAMPOS_OPCION = ['texto', 'requiere', 'hacerSitio', 'siempre', 'efectos', 'paso', 'evento', 'llamar', 'muerte', 'pausa', 'cerrarLocal'];
const CAMPOS_TIRADA = ['dado', 'boton', 'modificador', 'idTirada', 'siSaleMenosDe1', 'guardarCantidad', 'restarCantidad', 'oculta', 'alEntrar', 'sinAmuletoDelDestino', 'eligeEntreDosCon', 'filas'];
const CAMPOS_FILA = ['min', 'max', 'resumen', 'volverATirar', 'saltarSiTiene', 'salvaSi', 'soloNatural', ...CAMPOS_RAMA];
const CAMPOS_CHEQUEO = ['caracteristica', 'boton', 'modificador', 'alEntrar', 'sumaAlDado', 'oculto', 'exito', 'fallo'];
const CAMPOS_COMBATE = ['enemigos', 'encuentro', 'boton', 'botonDelEncuentro', 'puedeHuir', 'noMortal', 'sorpresa', 'victoria', 'huida', 'derrota'];
const CAMPOS_COMBATE_NAVAL = ['barco', 'boton', 'victoria', 'huida'];
const SORPRESAS = ['nuestra', 'suya'];
const CARACTERISTICAS = ['fuerza', 'ingenio'];

type Objeto = Record<string, unknown>;

/** Revisa una lista de eventos completa (ids repetidos y cada evento). */
export function validarEventos(eventos: readonly Evento[]): string[] {
  const errores: string[] = [];
  const vistos = new Set<string>();
  for (const evento of eventos) {
    if (vistos.has(evento.id)) {
      errores.push(`El evento "${evento.id}" está repetido.`);
    }
    vistos.add(evento.id);
  }
  for (const evento of eventos) {
    errores.push(...validarEvento(evento));
  }
  // "empezarEn": el paso tiene que existir en el evento al que se salta (si ese evento ya está escrito).
  const porId = new Map(eventos.map(e => [e.id, e]));
  for (const evento of eventos) {
    recorrer(evento.pasos, valor => {
      if (!esObjeto(valor) || typeof valor['empezarEn'] !== 'string' || typeof valor['evento'] !== 'string') return;
      const destino = porId.get(valor['evento']);
      if (destino && !(valor['empezarEn'] in destino.pasos)) {
        errores.push(`${evento.id}: "empezarEn": el paso "${valor['empezarEn']}" no existe en "${destino.id}".`);
      }
    });
  }
  return errores;
}

/** Revisa un evento suelto. Lo mira como objeto genérico: en el JSON puede venir cualquier cosa. */
export function validarEvento(evento: Evento): string[] {
  const e = evento as unknown as Objeto;
  const nombre = `Evento "${String(e['id'])}"`;
  const errores: string[] = [];

  if (typeof e['id'] !== 'string' || !FORMATO_ID.test(e['id'])) {
    errores.push(`${nombre}: el id debe ir en minúsculas y con guiones bajos (p. ej. "taberna_clandestina").`);
  }
  if (!esTexto(e['titulo'])) {
    errores.push(`${nombre}: le falta el título.`);
  }
  if (e['imagen'] !== undefined && !esTexto(e['imagen'])) {
    errores.push(`${nombre}: la imagen debe ser la ruta del dibujo (un texto).`);
  }
  if (e['juntarRepetidos'] !== undefined && e['juntarRepetidos'] !== true) {
    errores.push(`${nombre}: "juntarRepetidos" solo puede ser true (si no, no se pone).`);
  }
  if (e['unaVez'] !== undefined && typeof e['unaVez'] !== 'boolean') {
    errores.push(`${nombre}: "unaVez" debe ser true o false.`);
  }
  if (e['maxVeces'] !== undefined) {
    if (!Number.isInteger(e['maxVeces']) || (e['maxVeces'] as number) < 2) errores.push(`${nombre}: "maxVeces" es un entero de 2 o más (para una sola vez, "unaVez").`);
    if (e['unaVez'] !== undefined) errores.push(`${nombre}: "unaVez" y "maxVeces" no van juntos.`);
  }
  if (e['libro'] !== undefined && (typeof e['libro'] !== 'string' || !FORMATO_LIBRO.test(e['libro']))) {
    errores.push(`${nombre}: "libro" debe ser el código del libro de papel (p. ej. "E041").`);
  }
  if (e['muerte'] !== undefined && !esTexto(e['muerte'])) {
    errores.push(`${nombre}: "muerte" debe ser el mensaje si mueres en el evento (un texto con algo escrito).`);
  }
  errores.push(...camposQueSobran(e, CAMPOS_EVENTO, nombre));

  const pasos = e['pasos'];
  if (!esObjeto(pasos) || Object.keys(pasos).length === 0) {
    errores.push(`${nombre}: le faltan los pasos.`);
    return errores;
  }
  if (!(PASO_INICIAL in pasos)) {
    errores.push(`${nombre}: no tiene el paso "${PASO_INICIAL}" (todo evento empieza por ahí).`);
  }

  const tieneCantidad = Object.values(pasos).some(
    p => esObjeto(p) && (p['cantidad'] !== undefined || (esObjeto(p['tirada']) && p['tirada']['guardarCantidad'] !== undefined)),
  );
  const contexto: Contexto = { idEvento: String(e['id']), nombresDePasos: new Set(Object.keys(pasos)), tieneCantidad, pasos: pasos as Record<string, unknown> };
  if (!tieneCantidad && JSON.stringify(pasos).includes(MARCA_DE_CANTIDAD)) {
    errores.push(`${nombre}: algún texto usa ${MARCA_DE_CANTIDAD}, pero ningún paso tira la cantidad (falta "cantidad" en algún paso).`);
  }
  for (const [nombreDelPaso, paso] of Object.entries(pasos)) {
    const donde = `${nombre}, paso "${nombreDelPaso}"`;
    if (!FORMATO_ID.test(nombreDelPaso)) {
      errores.push(`${donde}: el nombre del paso debe ir en minúsculas y con guiones bajos.`);
    }
    errores.push(...validarPaso(paso, donde, contexto));
  }

  // "entradas": pasos que existen, por los que entran otros eventos con "empezarEn".
  const entradas = Array.isArray(e['entradas']) ? e['entradas'] : [];
  if (e['entradas'] !== undefined && (entradas.length === 0 || !entradas.every(p => typeof p === 'string' && p !== PASO_INICIAL && p in pasos))) {
    errores.push(`${nombre}: "entradas" debe ser una lista de pasos de este evento (sin "${PASO_INICIAL}").`);
  }

  // Pasos a los que nunca se llega: casi siempre, un salto mal escrito.
  if (PASO_INICIAL in pasos) {
    const alcanzables = pasosAlcanzables(pasos as Record<string, unknown>, entradas as string[]);
    for (const nombreDelPaso of Object.keys(pasos)) {
      if (!alcanzables.has(nombreDelPaso)) {
        errores.push(`${nombre}, paso "${nombreDelPaso}": no se llega a él desde "${PASO_INICIAL}" (¿falta un "paso" que lleve aquí?).`);
      }
    }
  }

  return errores;
}

/**
 * Los eventos a los que saltan los eventos escritos ("evento" o "llamar") y que todavía no existen.
 * No es un error: el juego los enseña como pendientes. Sirve para saber qué falta por escribir.
 */
export function eventosQueFaltan(eventos: readonly Evento[]): string[] {
  const existentes = new Set(eventos.map(e => e.id));
  const faltan = new Set<string>();
  for (const evento of eventos) {
    for (const id of eventosALosQueSalta(evento)) {
      if (!existentes.has(id)) faltan.add(id);
    }
  }
  return [...faltan].sort();
}

/** Todos los ids de evento que aparecen en "evento" o "llamar" dentro de un evento, sin repetir. */
export function eventosALosQueSalta(evento: Evento): string[] {
  const ids = new Set<string>();
  recorrer(evento.pasos, valor => {
    if (esObjeto(valor)) {
      for (const campo of ['evento', 'llamar']) {
        if (typeof valor[campo] === 'string') ids.add(valor[campo] as string);
      }
    }
  });
  return [...ids];
}

// ---------------------------------------------------------------------------
// Pasos y ramas
// ---------------------------------------------------------------------------

interface Contexto {
  idEvento: string;
  nombresDePasos: Set<string>;
  // Algún paso tira la cantidad del evento: entonces se puede usar en efectos y requisitos.
  tieneCantidad: boolean;
  // Los pasos del evento, para las comprobaciones que miran otro paso ("sinRepetirDe").
  pasos?: Record<string, unknown>;
}

/** Los textos de las opciones que entran en un sorteo (las que no llevan "siempre"). */
function sorteables(opciones: unknown): unknown[] {
  return Array.isArray(opciones) ? opciones.filter(o => esObjeto(o) && o['siempre'] === undefined).map(o => (o as Record<string, unknown>)['texto']) : [];
}

function validarPaso(paso: unknown, donde: string, contexto: Contexto): string[] {
  if (!esObjeto(paso)) {
    return [`${donde}: debe ser un objeto con texto, efectos y por dónde se sigue.`];
  }
  const errores: string[] = [...camposQueSobran(paso, CAMPOS_PASO, donde)];
  const segunSobrenombre = paso['textoSegunSobrenombre'];
  if (segunSobrenombre !== undefined) {
    if (!esObjeto(segunSobrenombre) || Object.keys(segunSobrenombre).length === 0) {
      errores.push(`${donde}: "textoSegunSobrenombre" debe ser { "<sobrenombre>": "frase", ... } con al menos uno.`);
    } else {
      for (const [id, frase] of Object.entries(segunSobrenombre)) {
        if (!esSobrenombre(id)) errores.push(`${donde}: "textoSegunSobrenombre": el sobrenombre "${id}" no existe.`);
        if (!esTexto(frase)) errores.push(`${donde}: "textoSegunSobrenombre": la frase de "${id}" debe ser un texto.`);
      }
    }
  }
  const ofrece = paso['ofreceSeguidor'];
  if (ofrece !== undefined && (typeof ofrece !== 'string' || (ofrece !== 'al_azar' && !TIPOS_SEGUIDOR.some(t => t.id === ofrece)))) {
    errores.push(`${donde}: "ofreceSeguidor" debe ser "al_azar" o el id de un tipo de seguidor (data/seguidores.json).`);
  }
  if (paso['opcionesAlAzar'] !== undefined) {
    const opciones = Array.isArray(paso['opciones']) ? (paso['opciones'] as Record<string, unknown>[]) : [];
    const sorteables = opciones.filter(o => esObjeto(o) && o['siempre'] === undefined).length;
    if (!Number.isInteger(paso['opcionesAlAzar']) || (paso['opcionesAlAzar'] as number) < 1) errores.push(`${donde}: "opcionesAlAzar" debe ser un número entero mayor que 0.`);
    else if (opciones.length === 0) errores.push(`${donde}: "opcionesAlAzar" solo vale en un paso con "opciones".`);
    else if ((paso['opcionesAlAzar'] as number) >= sorteables) errores.push(`${donde}: "opcionesAlAzar" sortea ${String(paso['opcionesAlAzar'])}, pero solo hay ${sorteables} opciones sin "siempre": no hace falta sortear.`);
    if (opciones.length > 0 && !opciones.some(o => esObjeto(o) && o['siempre'] === true)) errores.push(`${donde}: con "opcionesAlAzar", alguna opción tiene que llevar "siempre" (para poder no elegir ninguna).`);
  }
  if (Array.isArray(paso['opciones']) && paso['opcionesAlAzar'] === undefined && (paso['opciones'] as unknown[]).some(o => esObjeto(o) && o['siempre'] !== undefined)) {
    errores.push(`${donde}: "siempre" solo tiene sentido con "opcionesAlAzar" en el paso.`);
  }
  if (paso['sinRepetirDe'] !== undefined) {
    const otro = contexto.pasos?.[String(paso['sinRepetirDe'])] as Record<string, unknown> | undefined;
    if (paso['opcionesAlAzar'] === undefined) errores.push(`${donde}: "sinRepetirDe" solo vale con "opcionesAlAzar".`);
    else if (!otro || otro['opcionesAlAzar'] === undefined) errores.push(`${donde}: "sinRepetirDe" debe ser otro paso de este evento con "opcionesAlAzar".`);
    else if (JSON.stringify(sorteables(otro['opciones'])) !== JSON.stringify(sorteables(paso['opciones']))) {
      errores.push(`${donde}: "sinRepetirDe" pide las mismas opciones para sortear (en el mismo orden) que el paso "${String(paso['sinRepetirDe'])}".`);
    }
  }
  if (paso['sospechoso'] !== undefined && (typeof paso['sospechoso'] !== 'string' || paso['sospechoso'].trim() === '')) {
    errores.push(`${donde}: "sospechoso" debe ser el texto para cuando no hay ningún seguidor ("tu contramaestre").`);
  }
  const pide = ['opciones', 'tirada', 'chequeo', 'combate', 'combateNaval', 'local', 'tienda', 'elegirDireccion'].some(campo => paso[campo] !== undefined);
  if (paso['amuletoMaldito'] !== undefined && (paso['amuletoMaldito'] !== true || pide)) {
    errores.push(`${donde}: "amuletoMaldito" solo puede ser true, y no en un paso que pide algo al jugador (ponlo en la rama).`);
  }

  const conEleccion = SALIDAS_CON_ELECCION.filter(campo => paso[campo] !== undefined);
  if (conEleccion.length > 1) {
    errores.push(`${donde}: tiene ${conEleccion.map(c => `"${c}"`).join(' y ')}; un paso solo puede tener una de ellas (separa el resto en otro paso).`);
  }
  if (conEleccion.length > 0) {
    const sueltos = ['paso', 'evento', 'llamar'].filter(campo => paso[campo] !== undefined);
    if (sueltos.length > 0) {
      errores.push(
        `${donde}: "${conEleccion[0]}" ya dice por dónde se sigue, así que sobra ${sueltos.map(c => `"${c}"`).join(' y ')} (ponlo dentro de cada salida).`,
      );
    }
  }

  if (paso['bonoAlDado'] !== undefined && (!Number.isInteger(paso['bonoAlDado']) || paso['bonoAlDado'] === 0)) {
    errores.push(`${donde}: "bonoAlDado" debe ser un número entero distinto de 0.`);
  }
  const busca = paso['buscarInformacion'];
  if (busca !== undefined) {
    if (!esObjeto(busca) || (busca['modificador'] !== undefined && !Number.isInteger(busca['modificador']))) {
      errores.push(`${donde}: "buscarInformacion" debe ser { "modificador": un número entero } (o { } sin bonificador).`);
    } else {
      errores.push(...camposQueSobran(busca, ['modificador'], `${donde}, buscar información`));
    }
    if (conEleccion.length > 0) errores.push(`${donde}: "buscarInformacion" no se puede mezclar con "${conEleccion[0]}" (sepáralo en otro paso).`);
  }

  if (paso['texto'] === undefined && paso['efectos'] === undefined && busca === undefined && conEleccion.length === 0 && paso['paso'] === undefined && paso['evento'] === undefined && paso['llamar'] === undefined) {
    errores.push(`${donde}: está vacío (necesita al menos texto, efectos o por dónde se sigue).`);
  }

  errores.push(...validarRama(paso, donde, contexto, false));

  if (paso['opciones'] !== undefined) errores.push(...validarOpciones(paso['opciones'], donde, contexto));
  if (paso['tirada'] !== undefined) errores.push(...validarTirada(paso['tirada'], `${donde}, tirada`, contexto));
  if (paso['chequeo'] !== undefined) errores.push(...validarChequeo(paso['chequeo'], `${donde}, chequeo`, contexto));
  if (paso['combate'] !== undefined) errores.push(...validarCombate(paso['combate'], `${donde}, combate`, contexto));
  if (paso['combateNaval'] !== undefined) errores.push(...validarCombateNaval(paso['combateNaval'], `${donde}, combate naval`, contexto));
  if (paso['segun'] !== undefined) errores.push(...validarSegun(paso['segun'], `${donde}, según dónde estés`, contexto));
  if (paso['siTiene'] !== undefined) errores.push(...validarSiTiene(paso['siTiene'], `${donde}, si tiene`, contexto));
  if (paso['elegirDireccion'] !== undefined) errores.push(...validarElegirDireccion(paso['elegirDireccion'], `${donde}, elegir dirección`, contexto));
  if (paso['imagen'] !== undefined && !esTexto(paso['imagen'])) {
    errores.push(`${donde}: la imagen debe ser la ruta del dibujo (un texto).`);
  }
  if (paso['tienda'] !== undefined && !TIENDAS.some(t => t.id === paso['tienda'])) {
    errores.push(`${donde}: la tienda "${String(paso['tienda'])}" no existe (están en data/tiendas/: ${TIENDAS.map(t => t.id).join(', ')}).`);
  }
  if (paso['local'] !== undefined && !(TIPOS_DE_LOCAL as readonly unknown[]).includes(paso['local'])) {
    errores.push(`${donde}: el local "${String(paso['local'])}" no existe (válidos: ${TIPOS_DE_LOCAL.join(', ')}).`);
  }

  if (paso['cantidad'] !== undefined) {
    try {
      rangoDeTirada(String(paso['cantidad']));
    } catch {
      errores.push(`${donde}: la cantidad "${String(paso['cantidad'])}" no es un dado válido (ejemplos: "1d6x5", "2d6", "1d6+1").`);
    }
  }

  return errores;
}

/** "siTiene": un objeto, una condición o un tipo de seguidor que existen, y la rama "si", la "no" o las dos. */
function validarSiTiene(siTiene: unknown, donde: string, contexto: Contexto): string[] {
  const ids = esObjeto(siTiene) ? [siTiene['id']].flat() : [];
  const idsBien = ids.length > 0 && ids.every(id => typeof id === 'string');
  if (!esObjeto(siTiene) || !idsBien || (siTiene['si'] === undefined && siTiene['no'] === undefined)) {
    return [`${donde}: "siTiene" debe ser { "id": un objeto, una condición o un tipo de seguidor (o una lista de ellos), "si": rama, "no": rama } (al menos una de las dos).`];
  }
  const errores: string[] = [...camposQueSobran(siTiene, ['id', 'si', 'no'], donde)];
  for (const id of ids) {
    if (id === SIN_SITIO_PARA_ISLA || id === SITIO_LIBRE_AQUI || id === ALGUN_SEGUIDOR || id === PRISION_DE_BAJA_SEGURIDAD || id === COSAS_CONFISCADAS || id === GUARIDA_EN_EL_MAPA || id === TRIPULACION_COMPLETA || id === SITIO_PARA_GUARIDA_AL_LADO || id === A_BORDO || id === SOSPECHOSO_ES_SEGUIDOR) continue;
    if (id.startsWith(PREFIJO_BANDERA)) {
      if (!/^[a-z0-9_]+$/.test(id.slice(PREFIJO_BANDERA.length))) errores.push(`${donde}: "${id}" debe ser "bandera:" y el nombre de la bandera en minúsculas con guiones bajos.`);
    } else if (id.startsWith(PREFIJO_DIAS_PRESO)) {
      if (!/^[1-9][0-9]*$/.test(id.slice(PREFIJO_DIAS_PRESO.length))) errores.push(`${donde}: "${id}" debe ser "dias_preso:" y un número de días.`);
    } else if (id.startsWith(PREFIJO_ORO_MINIMO)) {
      if (!/^[1-9][0-9]*$/.test(id.slice(PREFIJO_ORO_MINIMO.length))) errores.push(`${donde}: "${id}" debe ser "oro_minimo:" y un número.`);
    } else if (id.startsWith(PREFIJO_FAMA_MINIMA)) {
      if (!/^[1-9][0-9]*$/.test(id.slice(PREFIJO_FAMA_MINIMA.length))) errores.push(`${donde}: "${id}" debe ser "fama_minima:" y un número.`);
    } else if (id.startsWith(PREFIJO_TRIPULACION_HASTA)) {
      if (!/^[1-9][0-9]*$/.test(id.slice(PREFIJO_TRIPULACION_HASTA.length))) errores.push(`${donde}: "${id}" debe ser "tripulacion_hasta:" y un número.`);
    } else if (id.startsWith(PREFIJO_AGOTADO)) {
      if (!/^[a-z][a-z0-9_]*$/.test(id.slice(PREFIJO_AGOTADO.length))) errores.push(`${donde}: "${id}" debe ser "agotado:" y el id de un evento.`);
    } else if (id.startsWith(PREFIJO_EN_CURSO)) {
      if (!/^[a-z][a-z0-9_]*$/.test(id.slice(PREFIJO_EN_CURSO.length))) errores.push(`${donde}: "${id}" debe ser "en_curso:" y el id de un evento.`);
    } else if (id.startsWith(PREFIJO_SOBRENOMBRE)) {
      if (!esSobrenombre(id.slice(PREFIJO_SOBRENOMBRE.length))) errores.push(`${donde}: "${id}": ese sobrenombre no existe.`);
    } else if (id.startsWith(PREFIJO_MARCA)) {
      if (!(TIPOS_DE_MARCA as readonly string[]).includes(id.slice(PREFIJO_MARCA.length))) errores.push(`${donde}: "${id}": esa marca no existe (core/estado/mundo.ts).`);
    } else if (id.startsWith(PREFIJO_LUGAR)) {
      if (!(LUGARES as readonly string[]).includes(id.slice(PREFIJO_LUGAR.length))) errores.push(`${donde}: "${id}": los lugares son ${LUGARES.map(l => PREFIJO_LUGAR + l).join(', ')}.`);
    } else if (id.startsWith(PREFIJO_VENTAJA)) {
      if (!(VENTAJAS_DE_TIRADA as readonly string[]).includes(id.slice(PREFIJO_VENTAJA.length))) errores.push(`${donde}: "${id}": las ventajas son ${VENTAJAS_DE_TIRADA.map(v => PREFIJO_VENTAJA + v).join(', ')}.`);
    } else if (!OBJETOS.some(o => o.id === id) && !CONDICIONES.some(c => c.id === id) && !TIPOS_SEGUIDOR.some(t => t.id === id)) {
      errores.push(`${donde}: "${id}" no es ningún objeto, ni condición, ni tipo de seguidor (ni "bandera:<nombre>").`);
    }
  }
  errores.push(...validarSalida(siTiene['si'], `${donde}, si`, contexto, false));
  errores.push(...validarSalida(siTiene['no'], `${donde}, no`, contexto, false));
  return errores;
}

/** "elegirDireccion": cuántas casillas (de 1 a 10), su rama (sin "desviar": el movimiento es la elección) y "sinSalida". */
function validarElegirDireccion(elegir: unknown, donde: string, contexto: Contexto): string[] {
  if (!esObjeto(elegir)) return [`${donde}: debe ser { "pasos": 3, ...lo que pasa después }.`];
  const errores: string[] = [...camposQueSobran(elegir, [...CAMPOS_RAMA.filter(c => c !== 'desviar'), 'pasos', 'sinSalida'], donde)];
  if (!Number.isInteger(elegir['pasos']) || (elegir['pasos'] as number) < 1 || (elegir['pasos'] as number) > 10) {
    errores.push(`${donde}: "pasos" son las casillas que se avanzan (un entero de 1 a 10).`);
  }
  errores.push(...validarRama(elegir, donde, contexto, false));
  if (elegir['sinSalida'] !== undefined) errores.push(...validarSalida(elegir['sinSalida'], `${donde}, sin salida`, contexto, false));
  return errores;
}

function validarSegun(segun: unknown, donde: string, contexto: Contexto): string[] {
  if (!esObjeto(segun) || Object.keys(segun).length === 0) {
    return [`${donde}: debe ser un objeto con al menos una de estas ramas: ${LUGARES_DE_SEGUN.join(', ')}.`];
  }
  const errores: string[] = [...camposQueSobran(segun, LUGARES_DE_SEGUN, donde)];
  for (const lugar of LUGARES_DE_SEGUN) {
    errores.push(...validarSalida(segun[lugar], `${donde}, ${lugar}`, contexto, false));
  }
  return errores;
}

/**
 * Lo común de pasos, ramas y opciones: texto, efectos y paso / evento / llamar.
 * conCampos = revisar también los campos que sobran (los pasos y las filas lo hacen ellos, con su lista).
 */
function validarRama(rama: Objeto, donde: string, contexto: Contexto, conCampos: boolean): string[] {
  const errores: string[] = conCampos ? camposQueSobran(rama, CAMPOS_RAMA, donde) : [];
  if (rama['subirCantidad'] !== undefined) {
    if (!Number.isInteger(rama['subirCantidad']) || (rama['subirCantidad'] as number) < 1) errores.push(`${donde}: "subirCantidad" debe ser un número entero mayor que 0.`);
    if (!contexto.tieneCantidad) errores.push(`${donde}: "subirCantidad" sube la cantidad del evento, pero ningún paso la tira.`);
  }

  if (rama['tiradaOculta'] !== undefined && (rama['tiradaOculta'] !== true || rama['evento'] === undefined)) {
    errores.push(`${donde}: "tiradaOculta" solo puede ser true y solo sirve con "evento" (la tirada de ese evento se tira sola).`);
  }
  if (rama['empezarEn'] !== undefined && (typeof rama['empezarEn'] !== 'string' || rama['evento'] === undefined)) {
    errores.push(`${donde}: "empezarEn" es el nombre de un paso y solo sirve con "evento".`);
  }
  if (rama['desviar'] !== undefined) {
    const desviar = rama['desviar'];
    const bien = esObjeto(desviar)
      && (DIRECCIONES as readonly unknown[]).includes(desviar['direccion'])
      && Number.isInteger(desviar['pasos']) && (desviar['pasos'] as number) >= 1
      && Object.keys(desviar).every(k => k === 'direccion' || k === 'pasos');
    if (!bien) {
      errores.push(`${donde}: "desviar" debe ser { "direccion": una de ${DIRECCIONES.join(', ')}, "pasos": 1 o más }.`);
    }
  }
  if (rama['echarDeLaCasilla'] !== undefined && rama['echarDeLaCasilla'] !== true) {
    errores.push(`${donde}: "echarDeLaCasilla" solo puede ser true (si no hace falta, no lo pongas).`);
  }
  if (rama['prision'] !== undefined && !(PASOS_DE_PRISION as readonly unknown[]).includes(rama['prision'])) {
    errores.push(`${donde}: "prision" debe ser una de: ${PASOS_DE_PRISION.join(', ')}.`);
  }
  if (rama['guarida'] !== undefined && !(RESULTADOS_DE_GUARIDA as readonly unknown[]).includes(rama['guarida'])) {
    errores.push(`${donde}: "guarida" debe ser una de: ${RESULTADOS_DE_GUARIDA.join(', ')}.`);
  }
  if (rama['cerrarLocal'] !== undefined && rama['cerrarLocal'] !== true) {
    errores.push(`${donde}: "cerrarLocal" solo puede ser true (si no hace falta, no lo pongas).`);
  }
  if (rama['pausa'] !== undefined && (rama['pausa'] !== true || rama['paso'] === undefined)) {
    errores.push(`${donde}: "pausa" solo puede ser true y solo sirve con "paso" (para parar en "Continuar" antes del paso siguiente).`);
  }
  if (rama['muerte'] !== undefined && !esTexto(rama['muerte'])) {
    errores.push(`${donde}: "muerte" debe ser el mensaje si mueres aquí (un texto con algo escrito).`);
  }
  if (rama['texto'] !== undefined && !esTexto(rama['texto'])) {
    errores.push(`${donde}: el texto debe ser un texto con algo escrito (si no tiene, no lo pongas).`);
  }

  const efectos = rama['efectos'];
  if (efectos !== undefined) {
    if (!Array.isArray(efectos) || efectos.length === 0) {
      errores.push(`${donde}: "efectos" debe ser una lista de efectos (si no tiene ninguno, no la pongas).`);
    } else {
      efectos.forEach((efecto, i) => {
        const dondeEfecto = `${donde}, efecto ${i + 1}`;
        const usaCantidad = esObjeto(efecto) && (efecto['cantidad'] === CANTIDAD_DEL_EVENTO || efecto['cantidad'] === `-${CANTIDAD_DEL_EVENTO}`);
        if (usaCantidad && !contexto.tieneCantidad) {
          errores.push(`${dondeEfecto}: usa la cantidad del evento, pero ningún paso la tira (falta "cantidad" en algún paso).`);
          return;
        }
        // Con la cantidad del evento, el resto del efecto se revisa como si fuera un número.
        errores.push(...validarEfecto(usaCantidad ? { ...efecto, cantidad: 1 } : efecto, dondeEfecto));
      });
    }
  }

  const paso = rama['paso'];
  if (paso !== undefined) {
    if (typeof paso !== 'string' || !contexto.nombresDePasos.has(paso)) {
      errores.push(`${donde}: el paso "${String(paso)}" no existe en este evento.`);
    } else if (rama['evento'] !== undefined) {
      errores.push(`${donde}: "evento" salta a otro evento sin volver, así que no puede llevar también "paso" (¿querías "llamar"?).`);
    }
  }

  if (rama['evento'] !== undefined && rama['llamar'] !== undefined) {
    errores.push(`${donde}: lleva "evento" y "llamar"; elige uno (evento = sin volver, llamar = y volver).`);
  }
  for (const campo of ['evento', 'llamar']) {
    const id = rama[campo];
    if (id === undefined) continue;
    if (typeof id !== 'string' || !FORMATO_ID.test(id)) {
      errores.push(`${donde}: el evento "${String(id)}" debe ir en minúsculas y con guiones bajos.`);
    } else if (id === contexto.idEvento) {
      errores.push(`${donde}: salta a su propio evento; para repetir algo, usa "paso".`);
    }
  }

  return errores;
}

function validarOpciones(opciones: unknown, donde: string, contexto: Contexto): string[] {
  if (!Array.isArray(opciones) || opciones.length === 0) {
    return [`${donde}: "opciones" debe ser una lista con al menos una opción.`];
  }
  const errores: string[] = [];
  opciones.forEach((opcion, i) => {
    const dondeOpcion = `${donde}, opción ${i + 1}`;
    if (!esObjeto(opcion)) {
      errores.push(`${dondeOpcion}: debe ser un objeto con su "texto".`);
      return;
    }
    errores.push(...camposQueSobran(opcion, CAMPOS_OPCION, dondeOpcion));
    if (!esTexto(opcion['texto'])) {
      errores.push(`${dondeOpcion}: le falta el texto del botón.`);
    }
    // El texto de una opción es el del botón; el resto se revisa como una rama.
    errores.push(...validarRama({ ...opcion, texto: undefined }, dondeOpcion, contexto, false));
    if (opcion['requiere'] !== undefined) {
      errores.push(...validarRequisitos(opcion['requiere'], dondeOpcion, contexto));
    }
    if (opcion['hacerSitio'] !== undefined) {
      const efectos = Array.isArray(opcion['efectos']) ? opcion['efectos'] : [];
      const ganar = efectos.filter(e => esObjeto(e) && e['tipo'] === 'ganar_seguidor');
      if (opcion['hacerSitio'] !== true || ganar.length !== 1) {
        errores.push(`${dondeOpcion}: "hacerSitio" solo puede ser true y la opción tiene que llevar un "ganar_seguidor" (uno solo).`);
      }
    }
  });
  return errores;
}

function validarRequisitos(requiere: unknown, donde: string, contexto: Contexto): string[] {
  if (!esObjeto(requiere) || Object.keys(requiere).length === 0) {
    return [`${donde}: "requiere" debe tener al menos un requisito (si no tiene, no lo pongas).`];
  }
  const errores: string[] = [];
  for (const [clave, valor] of Object.entries(requiere)) {
    if (!(REQUISITOS as readonly string[]).includes(clave)) {
      errores.push(`${donde}: el requisito "${clave}" no existe (válidos: ${REQUISITOS.join(', ')}).`);
    } else if ((clave === 'sinObjeto' || clave === 'cabeObjeto') && (typeof valor !== 'string' || !OBJETOS.some(o => o.id === valor))) {
      errores.push(`${donde}: el objeto "${String(valor)}" de "${clave}" no existe en el catálogo de objetos (data/objetos.json).`);
    } else if (clave === 'puedeSubir' && valor !== 'fuerza' && valor !== 'ingenio') {
      errores.push(`${donde}: "puedeSubir" debe ser "fuerza" o "ingenio".`);
    } else if (clave === 'noLleno' && valor !== 'tripulacion' && valor !== 'comida') {
      errores.push(`${donde}: "noLleno" debe ser "tripulacion" o "comida".`);
    } else if ((clave === 'sinCondicion' || clave === 'conCondicion') && (typeof valor !== 'string' || !CONDICIONES.some(c => c.id === valor))) {
      errores.push(`${donde}: la condición "${String(valor)}" de "${clave}" no existe en data/condiciones.json.`);
    } else if (clave === 'conCategoria' && !(CATEGORIAS_CONDICION as readonly unknown[]).includes(valor)) {
      errores.push(`${donde}: "conCategoria" debe ser una categoría de condición (${CATEGORIAS_CONDICION.join(', ')}).`);
    } else if (clave === 'comida' && (!Number.isInteger(valor) || (valor as number) < 1)) {
      errores.push(`${donde}: "comida" debe ser un número entero mayor que 0.`);
    } else if (clave === 'famaMaxima' && (!Number.isInteger(valor) || (valor as number) < 0)) {
      errores.push(`${donde}: "famaMaxima" debe ser un número entero de 0 o más.`);
    } else if (clave === 'puedeGanarSeguidor' && valor !== true) {
      errores.push(`${donde}: "puedeGanarSeguidor" solo puede ser true (si no hace falta, no lo pongas).`);
    } else if (clave === 'oro') {
      if (valor === CANTIDAD_DEL_EVENTO) {
        if (!contexto.tieneCantidad) errores.push(`${donde}: "oro": "cantidad" usa la cantidad del evento, pero ningún paso la tira.`);
      } else if (!Number.isInteger(valor) || (valor as number) < 1) {
        errores.push(`${donde}: "oro" debe ser un número entero mayor que 0 o "cantidad".`);
      }
    }
  }
  return errores;
}

function validarTirada(tirada: unknown, donde: string, contexto: Contexto): string[] {
  if (!esObjeto(tirada)) {
    return [`${donde}: debe ser un objeto con "dado" y "filas".`];
  }
  const errores: string[] = [...camposQueSobran(tirada, CAMPOS_TIRADA, donde)];

  let rango: { min: number; max: number } | null = null;
  try {
    rango = rangoDeTirada(String(tirada['dado']));
  } catch {
    errores.push(`${donde}: el dado "${String(tirada['dado'])}" no es válido (ejemplos: "1d6", "2d6", "1d6+1").`);
  }
  if (!esTexto(tirada['boton'])) {
    errores.push(`${donde}: le falta "boton", lo que pone el botón de tirar ("¿Aquel mentecato te está mirando mal?"; el dado se añade solo).`);
  }
  if (tirada['modificador'] !== undefined && !Number.isInteger(tirada['modificador'])) {
    errores.push(`${donde}: el modificador debe ser un número entero.`);
  }
  if (tirada['guardarCantidad'] !== undefined && !(Number.isInteger(tirada['guardarCantidad']) && (tirada['guardarCantidad'] as number) >= 1)) {
    errores.push(`${donde}: "guardarCantidad" es el número por el que se multiplica el total (1 o más).`);
  }
  if (tirada['restarCantidad'] !== undefined) {
    if (tirada['restarCantidad'] !== true) errores.push(`${donde}: "restarCantidad" solo puede ser true.`);
    if (tirada['guardarCantidad'] !== undefined) errores.push(`${donde}: una tirada no puede fijar la cantidad ("guardarCantidad") y restarla ("restarCantidad") a la vez.`);
    if (!contexto.tieneCantidad) errores.push(`${donde}: "restarCantidad" rebaja la cantidad del evento, pero ningún paso la tira.`);
  }
  if (tirada['sinAmuletoDelDestino'] !== undefined && tirada['sinAmuletoDelDestino'] !== true) {
    errores.push(`${donde}: "sinAmuletoDelDestino" solo puede ser true.`);
  }
  if (tirada['eligeEntreDosCon'] !== undefined) {
    if (!(VENTAJAS_DE_TIRADA as readonly unknown[]).includes(tirada['eligeEntreDosCon'])) {
      errores.push(`${donde}: "eligeEntreDosCon" debe ser una de: ${VENTAJAS_DE_TIRADA.join(', ')}.`);
    }
    if (tirada['oculta'] === true) errores.push(`${donde}: una tirada oculta no puede tener "eligeEntreDosCon" (el jugador tiene que ver los dos dados para elegir).`);
  }
  if (tirada['alEntrar'] !== undefined) {
    if (tirada['alEntrar'] !== true) errores.push(`${donde}: "alEntrar" solo puede ser true.`);
    if (tirada['oculta'] === true) errores.push(`${donde}: una tirada no puede ser "oculta" y "alEntrar" a la vez.`);
  }
  if (tirada['oculta'] !== undefined && tirada['oculta'] !== true) {
    errores.push(`${donde}: "oculta" solo puede ser true (la tirada se tira sola, sin enseñarla).`);
  }
  if (tirada['idTirada'] !== undefined && !(IDS_TIRADA as readonly unknown[]).includes(tirada['idTirada'])) {
    errores.push(`${donde}: "idTirada" debe ser uno de los nombres de tirada (core/modificadores/id-tirada.ts).`);
  }
  if (tirada['siSaleMenosDe1'] !== undefined) {
    if (!esObjeto(tirada['siSaleMenosDe1'])) {
      errores.push(`${donde}: "siSaleMenosDe1" debe ser una rama (texto, efectos, evento...).`);
    } else {
      errores.push(...camposQueSobran(tirada['siSaleMenosDe1'], CAMPOS_RAMA, `${donde}, si sale menos de 1`));
      errores.push(...validarRama(tirada['siSaleMenosDe1'], `${donde}, si sale menos de 1`, contexto, false));
    }
  }

  const filas = tirada['filas'];
  if (!Array.isArray(filas) || filas.length === 0) {
    errores.push(`${donde}: no tiene filas.`);
    return errores;
  }

  // Lista del amuleto del destino (7-dic): cada fila tiene que decir algo, o saldría "no pasa nada".
  const conAmuleto = tirada['oculta'] !== true && tirada['sinAmuletoDelDestino'] !== true;
  for (const fila of filas) {
    if (!esObjeto(fila)) continue;
    if (fila['resumen'] !== undefined && !esTexto(fila['resumen'])) {
      errores.push(`${donde}, fila ${String(fila['min'])}: "resumen" debe ser un texto.`);
    }
    const diceAlgo = ['texto', 'evento', 'llamar', 'efectos', 'resumen'].some(c => fila[c] !== undefined);
    if (conAmuleto && !diceAlgo) {
      errores.push(`${donde}, fila ${String(fila['min'])}: sin texto, evento ni efectos necesita "resumen" (lo que se ve al elegir con el amuleto del destino), o la tirada "sinAmuletoDelDestino".`);
    }
  }

  const buenas: { min: number; max: number }[] = [];
  for (const fila of filas) {
    if (!esObjeto(fila)) {
      errores.push(`${donde}: cada fila debe ser un objeto con "min" y "max".`);
      continue;
    }
    const dondeFila = `${donde}, fila ${String(fila['min'])}-${String(fila['max'])}`;
    errores.push(...camposQueSobran(fila, CAMPOS_FILA, dondeFila));
    if (!Number.isInteger(fila['min']) || !Number.isInteger(fila['max'])) {
      errores.push(`${dondeFila}: "min" y "max" deben ser números enteros.`);
    } else if ((fila['min'] as number) > (fila['max'] as number)) {
      errores.push(`${dondeFila}: "min" es mayor que "max".`);
    } else {
      buenas.push({ min: fila['min'] as number, max: fila['max'] as number });
    }
    if (fila['soloNatural'] !== undefined && fila['soloNatural'] !== true) {
      errores.push(`${dondeFila}: "soloNatural" solo puede ser true (la fila solo cuenta con el dado sin bonificadores).`);
    }
    if (fila['salvaSi'] !== undefined) {
      const salva = fila['salvaSi'];
      const tipos = esObjeto(salva) ? salva['seguidores'] : undefined;
      const bien = esObjeto(salva)
        && Array.isArray(tipos) && tipos.length > 0
        && esTexto(salva['texto'])
        && Object.keys(salva).every(k => k === 'seguidores' || k === 'texto');
      if (!bien) {
        errores.push(`${dondeFila}: "salvaSi" debe ser { "seguidores": [tipos de seguidor], "texto": "Pero {seguidor}..." }.`);
      } else {
        for (const tipo of tipos as unknown[]) {
          if (!TIPOS_SEGUIDOR.some(s => s.id === tipo)) errores.push(`${dondeFila}: "salvaSi": el seguidor "${String(tipo)}" no existe.`);
        }
      }
    }
    if (fila['texto'] === undefined && fila['efectos'] === undefined && fila['desviar'] === undefined && fila['paso'] === undefined && fila['evento'] === undefined && fila['llamar'] === undefined && fila['volverATirar'] === undefined) {
      errores.push(`${dondeFila}: está vacía (necesita al menos texto, efectos o por dónde se sigue).`);
    }
    if (fila['volverATirar'] !== undefined) {
      if (fila['volverATirar'] !== true) {
        errores.push(`${dondeFila}: "volverATirar" solo puede ser true (si no se vuelve a tirar, no lo pongas).`);
      } else if (fila['paso'] !== undefined || fila['evento'] !== undefined || fila['llamar'] !== undefined) {
        errores.push(`${dondeFila}: si se vuelve a tirar, no puede saltar a otro sitio ("paso", "evento" o "llamar").`);
      }
    }
    // También "bandera:<nombre>" (E024: si la ciudad perdida ya tiene su mapa, sale la isla).
    const saltar = fila['saltarSiTiene'];
    const esBandera = typeof saltar === 'string' && saltar.startsWith(PREFIJO_BANDERA) && /^[a-z][a-z0-9_]*$/.test(saltar.slice(PREFIJO_BANDERA.length));
    // Y "en_curso:<evento>" (11-dic: el explorador perdido llamado desde las ruinas).
    const esEnCurso = typeof saltar === 'string' && saltar.startsWith(PREFIJO_EN_CURSO) && /^[a-z][a-z0-9_]*$/.test(saltar.slice(PREFIJO_EN_CURSO.length));
    if (saltar !== undefined && !esBandera && !esEnCurso && !CONDICIONES.some(c => c.id === saltar) && !OBJETOS.some(o => o.id === saltar)) {
      errores.push(`${dondeFila}: "saltarSiTiene" debe ser el id de una condición o de un objeto del catálogo, o "bandera:<nombre>".`);
    }
    errores.push(...validarRama(fila, dondeFila, contexto, false));
  }

  // Las filas juntas: sin huecos ni solapes y cubriendo exactamente lo que saca el dado.
  const ordenadas = [...buenas].sort((a, b) => a.min - b.min);
  for (let i = 1; i < ordenadas.length; i++) {
    const anterior = ordenadas[i - 1];
    const actual = ordenadas[i];
    if (actual.min > anterior.max + 1) {
      errores.push(`${donde}: hay un hueco entre ${anterior.max} y ${actual.min}.`);
    }
    if (actual.min <= anterior.max) {
      errores.push(`${donde}: las filas ${anterior.min}-${anterior.max} y ${actual.min}-${actual.max} se pisan.`);
    }
  }
  if (rango && ordenadas.length > 0) {
    const primera = ordenadas[0].min;
    const ultima = Math.max(...ordenadas.map(f => f.max));
    if (primera !== rango.min) {
      errores.push(`${donde}: "${String(tirada['dado'])}" saca como mínimo ${rango.min}, pero la primera fila empieza en ${primera}.`);
    }
    // Con bonos ("idTirada" o "modificador") el total puede pasar del dado: la última fila puede acabar más arriba
    // (11-dic: negociar con los piratas de E074, 1d6 + la fama, con filas hasta 9). Lo que se pase, a la última.
    const conBonos = tirada['idTirada'] !== undefined || (tirada['modificador'] !== undefined && tirada['modificador'] !== 0);
    if (ultima !== rango.max && !(conBonos && ultima > rango.max)) {
      errores.push(`${donde}: "${String(tirada['dado'])}" saca como máximo ${rango.max}, pero la última fila acaba en ${ultima}.`);
    }
  }

  return errores;
}

/** Los botones opcionales (chequeo, luchar, tirada del encuentro): si están, un texto con algo escrito. */
function validarBotones(objeto: Objeto, campos: string[], donde: string): string[] {
  return campos
    .filter(campo => objeto[campo] !== undefined && !esTexto(objeto[campo]))
    .map(campo => `${donde}: "${campo}" debe ser el texto del botón (si no lo quieres, no lo pongas).`);
}

function validarChequeo(chequeo: unknown, donde: string, contexto: Contexto): string[] {
  if (!esObjeto(chequeo)) {
    return [`${donde}: debe ser un objeto con "caracteristica", "exito" y "fallo".`];
  }
  const errores: string[] = [...camposQueSobran(chequeo, CAMPOS_CHEQUEO, donde), ...validarBotones(chequeo, ['boton'], donde)];
  if (typeof chequeo['caracteristica'] !== 'string' || !CARACTERISTICAS.includes(chequeo['caracteristica'])) {
    errores.push(`${donde}: la característica debe ser "fuerza" o "ingenio".`);
  }
  if (chequeo['sumaAlDado'] !== undefined && chequeo['sumaAlDado'] !== true) errores.push(`${donde}: "sumaAlDado" solo puede ser true.`);
  if (chequeo['oculto'] !== undefined && chequeo['oculto'] !== true) errores.push(`${donde}: "oculto" solo puede ser true.`);
  if (chequeo['oculto'] === true && chequeo['alEntrar'] === true) errores.push(`${donde}: un chequeo no puede ser "oculto" y "alEntrar" a la vez.`);
  if (chequeo['modificador'] !== undefined && !Number.isInteger(chequeo['modificador'])) {
    errores.push(`${donde}: el modificador debe ser un número entero.`);
  }
  for (const salida of ['exito', 'fallo']) {
    errores.push(...validarSalida(chequeo[salida], `${donde}, ${salida === 'exito' ? 'éxito' : 'fallo'}`, contexto, true));
  }
  return errores;
}

function validarCombate(combate: unknown, donde: string, contexto: Contexto): string[] {
  if (!esObjeto(combate)) {
    return [`${donde}: debe ser un objeto con sus "enemigos".`];
  }
  const errores: string[] = [...camposQueSobran(combate, CAMPOS_COMBATE, donde), ...validarBotones(combate, ['boton', 'botonDelEncuentro'], donde)];

  const enemigos = combate['enemigos'];
  const encuentro = combate['encuentro'];
  if (enemigos !== undefined && encuentro !== undefined) {
    errores.push(`${donde}: tiene "enemigos" y "encuentro"; pon solo uno (enemigos fijos o un encuentro al azar).`);
  } else if (encuentro !== undefined) {
    if (typeof encuentro !== 'string' || !ENCUENTROS.some(e => e.id === encuentro)) {
      errores.push(`${donde}: el encuentro "${String(encuentro)}" no existe (data/encuentros.json).`);
    }
  } else if (!Array.isArray(enemigos) || enemigos.length === 0) {
    errores.push(`${donde}: le faltan los enemigos (o un "encuentro").`);
  } else {
    errores.push(...validarPedidosDeEnemigos(enemigos, `${donde}, enemigo`));
  }
  for (const campo of ['puedeHuir', 'noMortal']) {
    if (combate[campo] !== undefined && typeof combate[campo] !== 'boolean') {
      errores.push(`${donde}: "${campo}" debe ser true o false.`);
    }
  }
  if (combate['sorpresa'] !== undefined && !SORPRESAS.includes(String(combate['sorpresa']))) {
    errores.push(`${donde}: la sorpresa debe ser "nuestra" (emboscáis vosotros) o "suya" (¡emboscada!).`);
  }
  if (combate['huida'] !== undefined && combate['puedeHuir'] === false) {
    errores.push(`${donde}: tiene "huida", pero de este combate no se puede huir ("puedeHuir": false).`);
  }
  if (combate['derrota'] !== undefined && combate['noMortal'] !== true) {
    errores.push(`${donde}: tiene "derrota", pero caer en un combate normal es perder la partida; solo vale con "noMortal": true.`);
  }
  for (const salida of ['victoria', 'huida', 'derrota']) {
    errores.push(...validarSalida(combate[salida], `${donde}, ${salida}`, contexto, false));
  }
  return errores;
}

function validarCombateNaval(combate: unknown, donde: string, contexto: Contexto): string[] {
  if (!esObjeto(combate)) {
    return [`${donde}: debe ser un objeto con su "barco".`];
  }
  const errores: string[] = [...camposQueSobran(combate, CAMPOS_COMBATE_NAVAL, donde), ...validarBotones(combate, ['boton'], donde)];
  if (typeof combate['barco'] !== 'string' || !BARCOS.some(b => b.id === combate['barco'])) {
    errores.push(`${donde}: el barco "${String(combate['barco'])}" no existe en el catálogo de barcos (data/barcos.json).`);
  }
  for (const salida of ['victoria', 'huida']) {
    errores.push(...validarSalida(combate[salida], `${donde}, ${salida}`, contexto, false));
  }
  return errores;
}

/** Una salida (éxito, fallo, victoria...): una rama. obligatoria = tiene que estar (puede ser {}). */
function validarSalida(salida: unknown, donde: string, contexto: Contexto, obligatoria: boolean): string[] {
  if (salida === undefined) {
    return obligatoria ? [`${donde}: falta (si no pasa nada, escribe {} o un texto).`] : [];
  }
  if (!esObjeto(salida)) {
    return [`${donde}: debe ser un objeto con texto, efectos y por dónde se sigue.`];
  }
  return validarRama(salida, donde, contexto, true);
}

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------

/** Los pasos a los que se puede llegar desde "inicio", siguiendo todos los "paso" que hay dentro. */
function pasosAlcanzables(pasos: Record<string, unknown>, entradas: readonly string[] = []): Set<string> {
  const alcanzables = new Set<string>();
  const pendientes = [PASO_INICIAL, ...entradas];
  while (pendientes.length > 0) {
    const actual = pendientes.pop()!;
    if (alcanzables.has(actual) || !(actual in pasos)) continue;
    alcanzables.add(actual);
    recorrer(pasos[actual], valor => {
      if (esObjeto(valor) && typeof valor['paso'] === 'string') pendientes.push(valor['paso']);
    });
  }
  return alcanzables;
}

/** Visita un valor y todo lo que lleva dentro (objetos y listas), en cualquier profundidad. */
function recorrer(valor: unknown, visitar: (valor: unknown) => void): void {
  visitar(valor);
  if (Array.isArray(valor)) {
    valor.forEach(v => recorrer(v, visitar));
  } else if (esObjeto(valor)) {
    // Los efectos no tienen saltos dentro: no hace falta mirarlos (y "siNoHay" no es un paso).
    for (const [clave, v] of Object.entries(valor)) {
      if (clave !== 'efectos') recorrer(v, visitar);
    }
  }
}

function camposQueSobran(objeto: Objeto, validos: string[], donde: string): string[] {
  return Object.keys(objeto)
    .filter(campo => !validos.includes(campo))
    .map(campo => `${donde}: el campo "${campo}" no existe (válidos: ${validos.join(', ')}).`);
}

function esObjeto(valor: unknown): valor is Objeto {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function esTexto(valor: unknown): boolean {
  return typeof valor === 'string' && valor.trim() !== '';
}

/** ¿Existe ese sobrenombre? (para "sobrenombre:<id>" en "siTiene"). */
function esSobrenombre(id: string): boolean {
  return (sobrenombresJson as { id: string }[]).some(s => s.id === id);
}
