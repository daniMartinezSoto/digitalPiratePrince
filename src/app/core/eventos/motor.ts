import { cerrarCombate, iniciarCombate } from '../combate/combate';
import { cerrarCombateNaval, EVENTO_FIESTA, iniciarCombateNaval } from '../combate-naval/combate-naval';
import { chequeo } from '../chequeos/chequeo';
import { AJUSTES } from '../ajustes/ajustes';
import { estaProhibido, fuerzaActual, ingenioActual, tripulacionMaxActual } from '../condiciones/consultas';
import { tieneCondicion } from '../condiciones/condiciones-vigentes';
import { calcularModificador } from '../modificadores/calcular-modificador';
import type { Dados } from '../dados/dados';
import { rangoDeTirada } from '../dados/tirada';
import { gastarTrampaOculta } from '../dados/trampa-oculta';
import { aplicarEfectos } from '../efectos/aplicar-efectos';
import { cabeObjeto, espaciosQueFaltan } from '../objetos/consultas';
import type { Cambio } from '../efectos/cambio';
import type { ResultadoCombate } from '../estado/combate';
import type { Estado } from '../estado/estado';
import type { Lectura, MarcoEvento, Siguiente } from '../estado/pila-eventos';
import { resolverEfecto } from '../tablas/rangos/resolver-tabla';
import type { EfectoDefinicion } from '../tablas/efecto';
import { grupoLleno, seguidorDeTipo, seguidoresDespedibles } from '../seguidores/consultas';
import { crearSeguidor } from '../seguidores/crear-seguidor';
import { TIPOS_SEGUIDOR, TIPOS_SEGUIDOR_AL_AZAR } from '../catalogos/cargar-seguidores';
import { CONDICIONES } from '../catalogos/cargar-condiciones';
import { vasABordo } from '../mapa/donde-estas';
import { SEGUIDOR_AL_AZAR } from '../tablas/efecto';
import { EVENTOS } from './cargar-eventos';
import { ENCUENTROS } from '../encuentros/cargar-encuentros';
import type { Encuentro } from '../encuentros/encuentro';
import type { EnemigoPedido } from '../combate/combate';
import { banderaDeEventoOcurrido, banderaDeVecesDelEvento, eventoYaOcurrido, vecesDelEvento } from './una-vez';
import { rasgoEn, sitioActual, sitioEn } from '../mapa/sitio-actual';
import { aplicarFilaDeBuscarInformacion } from '../acciones/buscar-informacion';
import { efectosDeGastarAlUsar } from '../condiciones/gastar-al-usar';
import { obtenerTabla } from '../tablas/rangos/cargar-tablas';
import { resolverTabla } from '../tablas/rangos/resolver-tabla';
import { casillaLibreAqui, casillasParaIslaNueva } from '../mapa/citas';
import { esPuerto } from '../turno/lugar';
import { conCausaDeMuerte } from '../efectos/causa-de-muerte';
import { recibirAmuletoMaldito } from '../amuleto-maldito/recibir-amuleto-maldito';
import { desviar, direccionesParaAvanzar, echarAVecinaAlAzar, type DireccionPosible } from '../viaje/mover';
import type { Direccion } from '../mapa/hexagonos';
import { tieneNavegacion } from '../viaje/navegacion';
import { conMarca, hayMarca } from '../estado/marcas';
import type { TipoDeMarca } from '../estado/mundo';
import { vistaDeLaTaberna, type VistaDeLaTaberna } from '../locales/taberna';
import { sortearSurtido, vistaDeLaTienda, type VistaDeLaTienda } from '../tiendas/consultas';
import { obtenerTienda } from '../tiendas/cargar-tiendas';
import { casillasParaGuaridaAlLado, explorarGuarida, hayGuaridaEnElMapa } from '../guarida/explorada';
import { aplicarPrision, hayCosasConfiscadas, nombreDelPuertoDeLaCarcel } from '../prision/prision';
import { ALGUN_SEGUIDOR, COSAS_CONFISCADAS, TRIPULACION_COMPLETA, GUARIDA_EN_EL_MAPA, SITIO_PARA_GUARIDA_AL_LADO, A_BORDO, PREFIJO_DIAS_PRESO, PREFIJO_FAMA_MINIMA, PREFIJO_ORO_MINIMO, PREFIJO_TRIPULACION_HASTA, PRISION_DE_BAJA_SEGURIDAD, CANTIDAD_DEL_EVENTO, PASO_INICIAL, PREFIJO_AGOTADO, PREFIJO_BANDERA, PREFIJO_VENTAJA, SEGUIDOR_DEL_EVENTO, SOSPECHOSO_DEL_EVENTO, SOSPECHOSO_ES_SEGUIDOR, NUNCA_SOSPECHOSOS, SIN_SITIO_PARA_ISLA, SITIO_LIBRE_AQUI, PREFIJO_EN_CURSO, PREFIJO_LUGAR, PREFIJO_MARCA, PREFIJO_SOBRENOMBRE, TIPO_DE_SEGUIDOR_DEL_EVENTO, type Evento, type FilaDeEvento, type Opcion, type Paso, type Rama, type TiradaDeEvento, type VentajaDeTirada } from './evento';

// EL MOTOR DE EVENTOS (Sprint 10, paso 2). Solo reglas: no sabe nada de la pantalla.
//
// Cómo funciona, en pocas palabras:
//   1. Alguien lanza uno o varios eventos (lanzarEventos): se meten en la pila del estado.
//   2. La pantalla pregunta qué enseñar (vistaDelEvento): título, texto, lo que ha cambiado y los
//      botones (opciones, "Tirar dados", "Hacer el chequeo", "Luchar" o "Continuar").
//   3. Cada botón es una función de aquí (elegirOpcion, tirarDadosDelEvento, hacerChequeo,
//      empezarCombateDelEvento, continuarEvento...). Todas devuelven el estado nuevo; nunca tocan
//      el que reciben.
//   4. Después de cada botón, el motor avanza solo todo lo que no necesita al jugador (pasos sin
//      nada que leer, saltos a otros eventos...) y se para en cuanto hay algo que leer o decidir.
//   5. Cuando la pila se vacía, se acabaron los eventos ("terminado").
//
// Regla de oro (decidida por el autor el 21-nov): el jugador SIEMPRE ve qué ha pasado antes de
// que el juego le lleve a otro sitio. Por eso, si hay algo que leer, se espera a "Continuar".
//
// Eventos que todavía no existen: no rompen nada. Se saltan como si hubieran terminado en el acto
// y se devuelven en "pendientes" para que la pantalla apunte "Evento: X (pendiente)".
//
// Qué NO hace todavía (pasos siguientes): enganchar con las acciones, el viaje, la noche, etc. (paso 4);
// mientras haya un evento, impedir todo lo demás (paso 4); la pantalla (paso 5).

/** Más eventos encadenados que esto es casi seguro un bucle mal escrito. */
export const PROFUNDIDAD_MAXIMA = 20;

/** Más pasos automáticos seguidos que esto es un bucle (p. ej. dos pasos que se mandan entre sí sin texto). */
const PASOS_AUTOMATICOS_MAXIMOS = 500;

/** El objeto que evita un evento (al empezar) y el que deja elegir el resultado del dado. */
export const OBJETO_EVITAR_EVENTO = 'mano_de_mono';
export const OBJETO_ELEGIR_RESULTADO = 'amuleto_del_destino';

/** Lo que devuelve cada botón del motor. */
export interface ResultadoMotor {
  estado: Estado;

  // Todos los cambios reales que han pasado con este botón (también los de pasos automáticos).
  cambios: Cambio[];

  // Eventos a los que se ha intentado ir y todavía no están programados.
  pendientes: string[];

  // true = la pila ha quedado vacía: no queda ningún evento en marcha.
  terminado: boolean;
}

// ---------------------------------------------------------------------------
// Consultas
// ---------------------------------------------------------------------------

// hayEventoEnCurso, banderaDeEventoOcurrido y eventoYaOcurrido viven en una-vez.ts (no dependen del
// motor y así los pueden usar las acciones sin importar todo esto); se reexportan aquí por comodidad.
export { banderaDeEventoOcurrido, eventoYaOcurrido, hayEventoEnCurso } from './una-vez';

/** ¿El evento de arriba está esperando a que termine un combate que él lanzó? (Entonces el combate se cierra con cerrarCombateDelEvento.) */
export function eventoEsperaUnCombate(estado: Estado): boolean {
  const pila = estado.mundo.pilaEventos;
  return pila.length > 0 && pila[pila.length - 1].esperando !== undefined;
}

/** Una opción tal como la enseña la pantalla. */
export interface OpcionVisible {
  // Vacío en la lista de "hacer sitio": la pantalla escribe "Despedir a {nombre}" o "Mejor no".
  texto: string;
  disponible: boolean;
  // En la lista de "hacer sitio": a quién despide esta opción (nombre y tipo de seguidor) o "volver".
  despide?: { nombre: string; tipo: string };
  volver?: true;
  // Por qué no se puede elegir: ya llevas ese objeto, el grupo está lleno, algo prohíbe nuevos
  // seguidores (hedor nauseabundo), ya estás al máximo, ese evento (de una sola vez) ya ocurrió o no
  // tienes oro suficiente.
  motivo?: 'sin_maldicion' | 'ya_lo_tienes' | 'grupo_lleno' | 'prohibido' | 'al_maximo' | 'ya_ocurrio' | 'sin_oro' | 'demasiada_fama' | 'tripulacion_completa' | 'comida_llena' | 'sin_comida' | 'falta_condicion' | 'no_cabe';
}

/**
 * Lo que la ventana de eventos tiene que enseñar ahora. Qué botones salen lo dice "modo":
 *   empezar:          el evento acaba de aparecer y llevas la mano de mono: "Evitar el evento" o "Seguir".
 *   opciones:         los botones de "opciones" (los que no se pueden, desactivados con su motivo).
 *   tirada:           "Tirar dados" (y, con el amuleto del destino, "Usar el amuleto del destino").
 *   elegir_resultado: el amuleto ya se ha gastado: se ven los resultados de la tabla y hay que elegir uno.
 *   chequeo:          "Hacer el chequeo de Fuerza / Ingenio".
 *   combate:          "Luchar" (empieza el combate normal).
 *   combate_naval:    "Luchar" (empieza el combate naval).
 *   en_combate:       la ventana se aparta: se está jugando el combate que lanzó el evento.
 *   local:            dentro de un local (30-nov): la taberna (sus cosas que hacer, la mesa de cartas, el
 *                     seguidor que se ofrece...) o una tienda (comprar y vender); y "Salir" (ver "local").
 *   continuar:        hay algo que leer; "Continuar".
 *   objeto_sin_sitio: te iba a dar un objeto y no te cabe (6-dic): "Cogerlo" (solo si ya cabe: mientras,
 *                     se pueden tirar cosas del inventario) y "Dejarlo estar".
 *   muerte:           la partida ha terminado en mitad del evento (has muerto): se lee lo que ha pasado
 *                     y por qué has muerto; la pantalla pone "Ver el final".
 */
export interface VistaDelEvento {
  modo: 'muerte' | 'objeto_sin_sitio' | 'empezar' | 'opciones' | 'tirada' | 'elegir_resultado' | 'elegir_direccion' | 'chequeo' | 'combate' | 'combate_naval' | 'en_combate' | 'continuar' | 'local';
  titulo: string;
  imagen?: string;

  // La miga de pan: los títulos de los eventos en marcha, del primero al actual
  // ("Taberna clandestina › Pelea con un borracho").
  miga: string[];

  // El texto del paso (o de la rama a la que se ha llegado) y lo que ha pasado.
  texto?: string;
  lectura: Lectura | null;

  // Lo leído en los pasos anteriores, que se enseña encima (del más antiguo al más nuevo). Va antes que
  // el texto y la lectura de ahora.
  anteriores: Lectura[];

  opciones?: OpcionVisible[];

  // Con el amuleto del destino: los resultados posibles de la tabla, para elegir uno. Con "eligeEntreDosCon"
  // (el navegante, E009): solo los dos que han salido. "eleccion" dice cuál de las dos cosas es.
  resultados?: ResultadoPosible[];
  eleccion?: 'amuleto' | 'navegacion';
  // "elegir_direccion" (E010): las direcciones en las que se puede avanzar, con su casilla de llegada. Vacía =
  // no cabe en ninguna: un botón para seguir (elegirDireccionDelEvento con null).
  direcciones?: DireccionPosible[];
  // paraEncuentro = la tirada es la del encuentro de un combate (para ver contra quién se lucha).
  // boton = el texto del botón escrito en el evento (sin él, la pantalla pone el suyo).
  tirada?: { dado: string; modificador: number; minimo: number; maximo: number; puedeElegir: boolean; paraEncuentro?: boolean; boton?: string; multiplicador?: number };
  chequeo?: { caracteristica: 'fuerza' | 'ingenio'; modificador: number; boton?: string };
  combate?: { enemigos: { enemigo: string; cantidad?: number | string }[]; boton?: string };
  combateNaval?: { barco: string; boton?: string };

  // Dentro de un local: qué se puede hacer y lo que hay a medias.
  local?: VistaDeLaTaberna | VistaDeLaTienda;

  // Usos que le quedan a la mano de mono (solo en el modo "empezar").
  manoDeMono?: number;

  // "No te cabe" (modo "objeto_sin_sitio"): qué objeto y cuántos huecos faltan (0 = ya cabe: "Cogerlo" activo).
  objetoSinSitio?: { objeto: string; faltan: number };
}

/**
 * Un resultado de la tabla, tal como se enseña al elegir con el amuleto del destino. La pantalla
 * escribe la etiqueta con lo que haya: el texto de la fila; si no tiene, el evento al que lleva
 * (su título si ya existe); si no, sus efectos o sus enemigos.
 */
export interface ResultadoPosible {
  // El número que se elige (el primero del rango) y el rango ("2-3").
  numero: number;
  min: number;
  max: number;
  texto?: string;
  // La frase corta de la fila para esta lista ("resumen" en el JSON); manda sobre lo demás.
  resumen?: string;
  evento?: { id: string; titulo?: string };
  efectos?: EfectoDefinicion[];
  enemigos?: EnemigoPedido[];
}

/** Qué enseñar ahora; null si no hay ningún evento en marcha. */
export function vistaDelEvento(estado: Estado, eventos: readonly Evento[] = EVENTOS): VistaDelEvento | null {
  const pila = estado.mundo.pilaEventos;
  const marco = pila[pila.length - 1];
  if (!marco) return null;

  const evento = buscarEvento(eventos, marco.evento);
  const base = {
    titulo: evento.titulo,
    ...((marco.imagen ?? evento.imagen) !== undefined ? { imagen: marco.imagen ?? evento.imagen } : {}),
    miga: pila.filter((m, i) => !m.porEmpezar || i === pila.length - 1).map(m => buscarEvento(eventos, m.evento).titulo),
    lectura: marco.lectura,
    anteriores: marco.anteriores ?? [],
  };

  if (marco.porEmpezar) {
    // Solo se para aquí un evento lanzado por el juego cuando llevas la mano de mono.
    // La cantidad todavía no se ha tirado (se tira al empezar de verdad).
    const inicio = evento.pasos[PASO_INICIAL];
    return { ...base, modo: 'empezar', texto: conHuecos(inicio.texto, undefined), manoDeMono: usosDe(estado, OBJETO_EVITAR_EVENTO) };
  }

  if (estado.mundo.finPartida) {
    // Has muerto (o ganado) en mitad del evento: se lee lo que ha pasado y "Ver el final".
    return { ...base, modo: 'muerte', texto: marco.lectura?.texto };
  }

  const paso = pasoDe(evento, marco.paso);
  const texto = textoDelPaso(estado, paso, marco);
  if (marco.objetoSinSitio) {
    const objeto = marco.objetoSinSitio;
    const leido = marco.lectura?.texto ?? texto;
    return { ...base, modo: 'objeto_sin_sitio', ...(leido !== undefined ? { texto: leido } : {}), objetoSinSitio: { objeto, faltan: espaciosQueFaltan(estado.jugador, objeto) } };
  }
  if (marco.esperando) {
    return { ...base, modo: 'en_combate', texto };
  }
  if (marco.siguiente !== null) {
    return { ...base, modo: 'continuar', texto: marco.lectura?.texto };
  }

  // El paso espera al jugador.
  if (marco.local) {
    const local = marco.local.tipo === 'taberna' ? vistaDeLaTaberna(estado, marco.local) : vistaDeLaTienda(estado, marco.local);
    return { ...base, modo: 'local', texto, local };
  }
  if (marco.dosResultados && paso.tirada) {
    return { ...base, modo: 'elegir_resultado', texto, resultados: losDosResultados(estado, paso.tirada, marco.dosResultados, eventos), eleccion: paso.tirada.eligeEntreDosCon };
  }
  if (marco.eligiendoResultado) {
    return { ...base, modo: 'elegir_resultado', texto, resultados: resultadosPosibles(paso, eventos), eleccion: 'amuleto' };
  }
  if (paso.elegirDireccion) {
    return { ...base, modo: 'elegir_direccion', texto, direcciones: direccionesParaAvanzar(estado, paso.elegirDireccion.pasos) };
  }
  if (paso.opciones && marco.despidiendo !== undefined) {
    const despide = seguidoresDespedibles(estado.jugador).map(s => ({ texto: '', disponible: true, despide: { nombre: s.nombre, tipo: s.tipo } }));
    return { ...base, modo: 'opciones', texto, opciones: [...despide, { texto: '', disponible: true, volver: true as const }] };
  }
  if (paso.opciones) {
    const opciones = paso.opciones;
    return { ...base, modo: 'opciones', texto, opciones: indicesVisibles(estado, opciones, marco.opcionesSorteadas).map(i => opcionVisible(estado, opciones[i], eventos, marco)) };
  }
  if (paso.tirada) {
    const rango = rangoDeTirada(paso.tirada.dado);
    return {
      ...base,
      modo: 'tirada',
      texto,
      tirada: {
        dado: paso.tirada.dado,
        modificador: modificadorDeTirada(estado, paso.tirada, marco),
        minimo: rango.min,
        maximo: rango.max,
        puedeElegir: !paso.tirada.sinAmuletoDelDestino && usosDe(estado, OBJETO_ELEGIR_RESULTADO) > 0,
        boton: paso.tirada.boton,
        // La tirada que fija la cantidad (el soborno): el botón enseña "(1d6×5)" para que no confunda.
        ...(paso.tirada.guardarCantidad !== undefined && paso.tirada.guardarCantidad > 1 ? { multiplicador: paso.tirada.guardarCantidad } : {}),
      },
    };
  }
  if (paso.chequeo) {
    const { caracteristica, modificador, boton } = paso.chequeo;
    return { ...base, modo: 'chequeo', texto, chequeo: { caracteristica, modificador: modificador ?? 0, ...(boton !== undefined ? { boton } : {}) } };
  }
  if (paso.combate) {
    // Un encuentro: primero hay que tirar para ver contra quién se lucha.
    if (paso.combate.encuentro !== undefined && !marco.enemigosDelEncuentro) {
      const encuentro = buscarEncuentro(paso.combate.encuentro);
      const rango = rangoDeTirada(encuentro.dado);
      return {
        ...base,
        modo: 'tirada',
        texto,
        tirada: { dado: encuentro.dado, modificador: 0, minimo: rango.min, maximo: rango.max, puedeElegir: usosDe(estado, OBJETO_ELEGIR_RESULTADO) > 0, paraEncuentro: true, ...(paso.combate.botonDelEncuentro !== undefined ? { boton: paso.combate.botonDelEncuentro } : {}) },
      };
    }
    // Ya se sabe contra quién: el texto del paso y el de la fila del encuentro, y "Luchar".
    const enemigos = marco.enemigosDelEncuentro ?? paso.combate.enemigos ?? [];
    const textoConEncuentro = [texto, marco.enemigosDelEncuentro ? marco.lectura?.texto : undefined].filter(t => t !== undefined).join('\n\n');
    return {
      ...base,
      modo: 'combate',
      ...(textoConEncuentro !== '' ? { texto: textoConEncuentro } : {}),
      combate: {
        enemigos: enemigos.map(e => ({ enemigo: e.enemigo, ...(e.cantidad !== undefined ? { cantidad: e.cantidad } : {}) })),
        ...(paso.combate.boton !== undefined ? { boton: paso.combate.boton } : {}),
      },
    };
  }
  if (paso.combateNaval) {
    return { ...base, modo: 'combate_naval', texto, combateNaval: { barco: paso.combateNaval.barco, ...(paso.combateNaval.boton !== undefined ? { boton: paso.combateNaval.boton } : {}) } };
  }
  // No debería pasar: un paso sin elección siempre tiene "siguiente".
  throw new Error(`vistaDelEvento: el paso "${marco.paso}" de "${marco.evento}" no espera nada`);
}

// ---------------------------------------------------------------------------
// Botones
// ---------------------------------------------------------------------------

/**
 * Lanza uno o varios eventos (en ese orden: el primero se juega primero). Los usa el juego (viajar,
 * una acción, la noche...), así que cuentan como eventos "raíz" (se pueden evitar con la mano de mono).
 * Si ya había eventos en marcha, los nuevos se juegan antes que los que esperaban su turno.
 * Los que no existen salen en "pendientes"; los de una sola vez que ya ocurrieron se ignoran.
 */
export function lanzarEventos(estado: Estado, ids: readonly string[], dados: Dados, eventos: readonly Evento[] = EVENTOS): ResultadoMotor {
  comprobarQueSigueLaPartida(estado, 'lanzarEventos');
  const t = trabajo(estado, eventos);
  const nuevos = juntarRepetidos(t, filtrarEventos(t, ids));
  for (const { id, veces } of [...nuevos].reverse()) {
    apilar(t, { evento: id, paso: PASO_INICIAL, porEmpezar: true, raiz: true, lectura: null, siguiente: null, ...(veces > 1 ? { veces } : {}) });
  }
  return avanzar(t, dados);
}

/**
 * Elige hacia dónde avanzar en un paso "elegirDireccion" (E010): el barco avanza sus casillas en esa dirección
 * (con desviar: saltan los mapas, se avista la isla...) y sigue la rama del paso. Solo valen las direcciones que
 * ofrece la vista; "null" solo cuando no hay ninguna (entonces, "sinSalida").
 */
export function elegirDireccionDelEvento(estado: Estado, direccion: Direccion | null, dados: Dados, eventos: readonly Evento[] = EVENTOS): ResultadoMotor {
  const t = trabajoEsperando(estado, eventos, 'elegirDireccionDelEvento');
  const elegir = pasoActual(t).elegirDireccion;
  if (!elegir) throw new Error('elegirDireccionDelEvento: este paso no pide elegir dirección');
  const { pasos, sinSalida, ...despues } = elegir;
  const posibles = direccionesParaAvanzar(t.estado, pasos);
  if (direccion === null) {
    if (posibles.length > 0) throw new Error('elegirDireccionDelEvento: hay direcciones posibles: elige una');
    llegarARama(t, sinSalida ?? {}, dados);
    return avanzar(t, dados);
  }
  if (!posibles.some(p => p.direccion === direccion)) {
    throw new Error(`elegirDireccionDelEvento: hacia ${direccion} no se pueden avanzar ${pasos} casillas (valen: ${posibles.map(p => p.direccion).join(', ') || 'ninguna'})`);
  }
  llegarARama(t, { ...despues, desviar: { direccion, pasos } }, dados);
  return avanzar(t, dados);
}

/** Pulsa la opción número "indice" (0 = la primera) del paso actual. */
export function elegirOpcion(estado: Estado, indice: number, dados: Dados, eventos: readonly Evento[] = EVENTOS): ResultadoMotor {
  const t = trabajoEsperando(estado, eventos, 'elegirOpcion');
  const paso = pasoActual(t);
  const marco = cima(t);
  if (!paso.opciones) throw new Error('elegirOpcion: este paso no tiene opciones');

  // En la lista de "hacer sitio": despedir a uno (y seguir con la opción) o "Mejor no" (volver).
  if (marco.despidiendo !== undefined) {
    const despedibles = seguidoresDespedibles(t.estado.jugador);
    const opcionDeSitio = paso.opciones[marco.despidiendo];
    delete marco.despidiendo;
    if (indice === despedibles.length) return terminar(t, dados);
    const despedido = despedibles[indice];
    if (!despedido) throw new Error(`elegirOpcion: no hay opción ${indice}`);
    const efectos = (opcionDeSitio.efectos ?? []).map(e => (e.tipo === 'ganar_seguidor' ? { ...e, despedir: despedido.id } : e));
    llegarARama(t, { ...opcionDeSitio, efectos, texto: undefined }, dados);
    return avanzar(t, dados);
  }

  const real = indicesVisibles(t.estado, paso.opciones, marco.opcionesSorteadas)[indice];
  const opcion = real === undefined ? undefined : paso.opciones[real];
  if (!opcion || real === undefined) throw new Error(`elegirOpcion: no hay opción ${indice}`);
  const visible = opcionVisible(t.estado, opcion, eventos, marco);
  if (!visible.disponible) throw new Error(`elegirOpcion: la opción "${opcion.texto}" no se puede elegir (${visible.motivo})`);
  if (opcion.hacerSitio) {
    marco.despidiendo = real;
    return terminar(t, dados);
  }

  llegarARama(t, { ...opcion, texto: undefined }, dados);
  return avanzar(t, dados);
}

/**
 * Pulsa "Tirar dados" en el paso actual. "resultadoElegido" = el que se elige tras usar el amuleto del
 * destino (usarAmuletoDelDestino, que ya lo ha gastado): el dado saca ese número (entre el mínimo y el
 * máximo del dado).
 * "resultadoTrucado" es lo mismo, pero SOLO para la trampa de prueba "fijar la próxima tirada":
 * no gasta nada. El bonificador de la tirada se suma igual.
 */
export function tirarDadosDelEvento(
  estado: Estado,
  dados: Dados,
  opciones: { resultadoElegido?: number; resultadoTrucado?: number } = {},
  eventos: readonly Evento[] = EVENTOS,
): ResultadoMotor {
  const t = trabajoEsperando(estado, eventos, 'tirarDadosDelEvento');
  const paso = pasoActual(t);
  const marcoActual = cima(t);
  // Eligiendo entre los dos dados del navegante (E009): solo vale uno de esos dos números.
  const dos = marcoActual.dosResultados;
  if (dos) {
    if (opciones.resultadoElegido === undefined || !dos.includes(opciones.resultadoElegido)) {
      throw new Error(`tirarDadosDelEvento: han salido ${dos.join(' y ')}: elige uno de los dos`);
    }
    delete marcoActual.dosResultados;
  } else {
    if (opciones.resultadoElegido !== undefined && !marcoActual.eligiendoResultado) {
      throw new Error('tirarDadosDelEvento: para elegir el resultado primero hay que usar el amuleto del destino');
    }
    if (opciones.resultadoElegido === undefined && marcoActual.eligiendoResultado) {
      throw new Error('tirarDadosDelEvento: el amuleto del destino ya está gastado: elige uno de los resultados');
    }
  }
  // Con el amuleto se elige la FILA (sin bonificador); con el navegante se elige un DADO (el bonificador se suma).
  const porAmuleto = opciones.resultadoElegido !== undefined && !dos;
  delete marcoActual.eligiendoResultado;
  if (paso.combate?.encuentro !== undefined && !marcoActual.enemigosDelEncuentro) {
    tirarEncuentro(t, buscarEncuentro(paso.combate.encuentro), dados, opciones);
    return terminar(t, dados);
  }
  const tirada = paso.tirada;
  if (!tirada) throw new Error('tirarDadosDelEvento: este paso no tiene tirada');

  // "eligeEntreDosCon": con esa ventaja se tiran dos dados y se espera a que el jugador elija (vista
  // "elegir_resultado"). Con la trampa de prueba o un resultado ya elegido, no.
  if (!dos && tirada.eligeEntreDosCon && opciones.resultadoElegido === undefined && opciones.resultadoTrucado === undefined && tieneVentaja(t.estado, tirada.eligeEntreDosCon)) {
    marcoActual.dosResultados = [dados.tirar(tirada.dado).total, dados.tirar(tirada.dado).total];
    return terminar(t, dados);
  }

  tirarALaVista(t, tirada, dados, opciones, porAmuleto);
  return avanzar(t, dados);
}

/**
 * La tirada a la vista: tira (o usa el resultado elegido o trucado), busca la fila y llega a su rama.
 * La usan el botón de tirar y las tiradas "alEntrar" (se tiran solas al llegar al paso, 3-dic).
 */
function tirarALaVista(
  t: Trabajo,
  tirada: TiradaDeEvento,
  dados: Dados,
  opciones: { resultadoElegido?: number; resultadoTrucado?: number },
  porAmuleto: boolean,
): void {
  const marcoActual = cima(t);
  const elegido = opciones.resultadoElegido ?? opciones.resultadoTrucado;
  if (elegido !== undefined) {
    const rango = rangoDeTirada(tirada.dado);
    // Con el amuleto del destino se elige una FILA, que puede estar por encima del dado si la tirada lleva bonos
    // (11-dic: negociar con los piratas de E074, filas hasta 9). La trampa de pruebas sigue fijando el dado.
    const filaElegible = porAmuleto && opciones.resultadoElegido !== undefined && tirada.filas.some(f => f.min === elegido);
    if (!filaElegible && (!Number.isInteger(elegido) || elegido < rango.min || elegido > rango.max)) {
      throw new Error(`tirarDadosDelEvento: con "${tirada.dado}" solo se puede elegir del ${rango.min} al ${rango.max}`);
    }
  }

  const modificador = modificadorDeTirada(t.estado, tirada, marcoActual);
  gastarCondicionesDeLaTirada(t, tirada, dados);
  // Si la fila lleva a un evento de una sola vez que ya ocurrió, se vuelve a tirar (con un tope).
  // Con el resultado elegido no: el jugador ha elegido esa fila.
  let sacados: number[] = [];
  let total = 0;
  let fila: FilaDeEvento;
  for (let intento = 0; ; intento++) {
    sacados = elegido !== undefined ? [elegido] : dados.tirar(tirada.dado).dados;
    const suma = elegido !== undefined ? elegido : sacados.reduce((a, b) => a + b, 0);
    // Con el amuleto del destino se elige la FILA: sale esa, sin sumar el bonificador.
    total = porAmuleto ? suma : suma + modificador;
    // Por debajo de 1 con los bonificadores (la muy mala suerte en el tesoro): su rama, si la tiene.
    // Con el amuleto del destino no: se elige una fila de verdad.
    fila = total < 1 && tirada.siSaleMenosDe1 && !porAmuleto
      ? { min: total, max: total, ...tirada.siSaleMenosDe1 }
      : saltarFilasQueYaTiene(conLaPila(t), tirada.filas, conDadoNatural(tirada.filas, filaDe(tirada.filas, total), suma));
    if (elegido !== undefined || intento >= 20 || !llevaAEventoYaOcurrido(t, fila)) break;
  }

  // La tirada que decide la cantidad del evento (el soborno del guardia), a la vista.
  guardarLaCantidad(marcoActual, tirada, total);
  const marca = porAmuleto ? { elegida: true } : opciones.resultadoTrucado !== undefined ? { trucada: true } : {};
  const tiradaLeida = { dados: sacados, modificador: porAmuleto ? 0 : modificador, total, ...marca };
  llegarARama(t, fila, dados, { tirada: tiradaLeida }, fila.volverATirar ? { tipo: 'repetir' } : undefined);
}

/** La cantidad del evento, si esta tirada la fija ("guardarCantidad") o la rebaja ("restarCantidad": nunca menos de 1). */
function guardarLaCantidad(marco: MarcoEvento, tirada: TiradaDeEvento, total: number): void {
  if (tirada.guardarCantidad !== undefined) marco.cantidad = total * tirada.guardarCantidad;
  if (tirada.restarCantidad && marco.cantidad !== undefined) marco.cantidad = Math.max(1, marco.cantidad - total);
}

/**
 * Lo que se suma a una tirada: su número fijo, si tiene nombre los bonificadores del jugador para ella, y lo que
 * hayan sumado los chequeos del evento con "sumaAlDado" (el secuestro del gobernador, E042).
 */
function modificadorDeTirada(estado: Estado, tirada: TiradaDeEvento, marco?: MarcoEvento): number {
  return (tirada.modificador ?? 0) + (tirada.idTirada !== undefined ? calcularModificador(estado.jugador, tirada.idTirada) : 0) + (marco?.bonoAlDado ?? 0);
}

/** Las condiciones que se gastan al usarlas ("seGastaAlUsar") y cuentan en esta tirada se quitan ya (14-dic). */
function gastarCondicionesDeLaTirada(t: Trabajo, tirada: TiradaDeEvento, dados: Dados): void {
  if (tirada.idTirada === undefined) return;
  const efectos = efectosDeGastarAlUsar(t.estado.jugador, tirada.idTirada);
  if (efectos.length === 0) return;
  const aplicado = aplicarEfectos(t.estado, efectos, dados);
  t.estado = aplicado.estado;
  t.cambios.push(...aplicado.cambios);
}

/** Un chequeo con "sumaAlDado": +1 a las próximas tiradas del evento si se supera, −1 si no (14-dic). */
function sumarAlDado(marco: MarcoEvento, definicion: { sumaAlDado?: true }, superado: boolean): void {
  if (definicion.sumaAlDado) marco.bonoAlDado = (marco.bonoAlDado ?? 0) + (superado ? 1 : -1);
}

/**
 * ¿Lleva este objeto, tiene esta condición o lleva un seguidor de este tipo? ("saltarSiTiene" y "siTiene".)
 * "bandera:<nombre>" = ¿está puesta esa bandera de la partida? (E008: la fama de liberar esclavos, una vez).
 */
/**
 * El estado con la pila de eventos de AHORA (la del trabajo en curso): "en_curso:<evento>" tiene que ver también los
 * eventos que se han llamado en este mismo botón (14-dic: robar en palacio llama a la hija del gobernador, E042 → E044,
 * y ella tiene que saber que su padre sigue ahí).
 */
function conLaPila(t: Trabajo): Estado {
  return { ...t.estado, mundo: { ...t.estado.mundo, pilaEventos: t.pila } };
}

function llevaOTiene(estado: Estado, id: string): boolean {
  if (id.startsWith(PREFIJO_BANDERA)) return estado.mundo.banderas[id.slice(PREFIJO_BANDERA.length)] !== undefined;
  if (id.startsWith(PREFIJO_VENTAJA)) return tieneVentaja(estado, id.slice(PREFIJO_VENTAJA.length) as VentajaDeTirada);
  if (id.startsWith(PREFIJO_AGOTADO)) return eventoYaOcurrido(estado, id.slice(PREFIJO_AGOTADO.length));
  // Debajo del evento de arriba (el que pregunta), ¿está abierto ese evento?
  if (id.startsWith(PREFIJO_EN_CURSO)) return estado.mundo.pilaEventos.slice(0, -1).some(m => m.evento === id.slice(PREFIJO_EN_CURSO.length));
  if (id.startsWith(PREFIJO_SOBRENOMBRE)) return estado.jugador.sobrenombre === id.slice(PREFIJO_SOBRENOMBRE.length);
  if (id.startsWith(PREFIJO_MARCA)) return hayMarca(estado, id.slice(PREFIJO_MARCA.length) as TipoDeMarca, estado.mundo.posicion);
  if (id.startsWith(PREFIJO_DIAS_PRESO)) return estado.mundo.prision?.dias === Number(id.slice(PREFIJO_DIAS_PRESO.length));
  if (id === COSAS_CONFISCADAS) return hayCosasConfiscadas(estado);
  if (id.startsWith(PREFIJO_TRIPULACION_HASTA)) return estado.jugador.tripulacion <= Number(id.slice(PREFIJO_TRIPULACION_HASTA.length));
  if (id.startsWith(PREFIJO_ORO_MINIMO)) return estado.jugador.oro >= Number(id.slice(PREFIJO_ORO_MINIMO.length));
  if (id.startsWith(PREFIJO_FAMA_MINIMA)) return estado.jugador.fama >= Number(id.slice(PREFIJO_FAMA_MINIMA.length));
  if (id === GUARIDA_EN_EL_MAPA) return hayGuaridaEnElMapa(estado);
  if (id === A_BORDO) return vasABordo(estado);
  if (id === SITIO_PARA_GUARIDA_AL_LADO) return casillasParaGuaridaAlLado(estado).length > 0;
  if (id === TRIPULACION_COMPLETA) return estado.jugador.tripulacion >= tripulacionMaxActual(estado.jugador);
  if (id === PRISION_DE_BAJA_SEGURIDAD) return estado.mundo.prision?.bajaSeguridad === true;
  if (id === ALGUN_SEGUIDOR) return estado.jugador.seguidores.length > 0;
  if (id.startsWith(PREFIJO_LUGAR)) return sitioEn(estado, estado.mundo.posicion, false).lugar === id.slice(PREFIJO_LUGAR.length);
  if (id === SIN_SITIO_PARA_ISLA) return casillasParaIslaNueva(estado).length === 0;
  if (id === SITIO_LIBRE_AQUI) return casillaLibreAqui(estado);
  const jugador = estado.jugador;
  return tieneCondicion(jugador, id) || jugador.inventario.some(o => o.id === id) || seguidorDeTipo(jugador, [id]) !== undefined;
}

/**
 * Filas con "soloNatural": solo cuentan si el dado, SIN bonificadores, cae en ellas. Si se llega con
 * bonificadores, cuenta la fila anterior (y así hacia atrás). El paso rocoso (E012): la fama, solo con un 6.
 */
function conDadoNatural(filas: readonly FilaDeEvento[], fila: FilaDeEvento, natural: number): FilaDeEvento {
  let i = filas.indexOf(fila);
  while (i > 0 && filas[i].soloNatural && (natural < filas[i].min || natural > filas[i].max)) i--;
  return filas[i];
}

/**
 * Filas con "saltarSiTiene": si el jugador ya tiene esa condición o ese objeto, cuenta la fila siguiente
 * (y así hasta una que valga). Si no queda ninguna por delante, se busca hacia atrás.
 */
function saltarFilasQueYaTiene(estado: Estado, filas: readonly FilaDeEvento[], fila: FilaDeEvento): FilaDeEvento {
  const yaLaTiene = (f: FilaDeEvento): boolean => f.saltarSiTiene !== undefined && llevaOTiene(estado, f.saltarSiTiene);
  const inicio = filas.indexOf(fila);
  for (let i = inicio; i < filas.length; i++) if (!yaLaTiene(filas[i])) return filas[i];
  for (let i = inicio - 1; i >= 0; i--) if (!yaLaTiene(filas[i])) return filas[i];
  return fila;
}

/**
 * Pulsa "Usar el amuleto del destino" en una tirada (decidido por el autor el 22-nov): el amuleto SE
 * GASTA YA y el paso pasa a enseñar los resultados de la tabla para elegir uno (tirarDadosDelEvento con
 * resultadoElegido). Queda apuntado en el estado: recargar no sirve para verlos y no usarlo.
 */
export function usarAmuletoDelDestino(estado: Estado, dados: Dados, eventos: readonly Evento[] = EVENTOS): ResultadoMotor {
  const t = trabajoEsperando(estado, eventos, 'usarAmuletoDelDestino');
  const paso = pasoActual(t);
  const marco = cima(t);
  const tieneTirada = paso.tirada !== undefined || (paso.combate?.encuentro !== undefined && !marco.enemigosDelEncuentro);
  if (!tieneTirada) throw new Error('usarAmuletoDelDestino: este paso no tiene ninguna tirada');
  if (paso.tirada?.sinAmuletoDelDestino) throw new Error('usarAmuletoDelDestino: en esta tirada no se puede usar');
  if (marco.eligiendoResultado) throw new Error('usarAmuletoDelDestino: el amuleto ya está gastado en esta tirada');
  gastarUso(t, OBJETO_ELEGIR_RESULTADO, dados);
  marco.eligiendoResultado = true;
  return terminar(t, dados);
}

/**
 * Pulsa "Hacer el chequeo" en el paso actual. "dadoTrucado" (1-6) es SOLO para la trampa de prueba
 * "fijar la próxima tirada": el dado del chequeo saca ese número.
 */
export function hacerChequeo(
  estado: Estado,
  dados: Dados,
  opciones: { dadoTrucado?: number } = {},
  eventos: readonly Evento[] = EVENTOS,
): ResultadoMotor {
  const t = trabajoEsperando(estado, eventos, 'hacerChequeo');
  const definicion = pasoActual(t).chequeo;
  if (!definicion) throw new Error('hacerChequeo: este paso no tiene chequeo');
  const trucado = opciones.dadoTrucado;
  if (trucado !== undefined && (!Number.isInteger(trucado) || trucado < 1 || trucado > 6)) {
    throw new Error('hacerChequeo: el dado de un chequeo solo puede sacar del 1 al 6');
  }

  const resultado = chequeo(t.estado.jugador, definicion.caracteristica, definicion.modificador ?? 0, dados, trucado);
  sumarAlDado(cima(t), definicion, resultado.superado);
  llegarARama(t, resultado.superado ? definicion.exito : definicion.fallo, dados, { chequeo: resultado });
  return avanzar(t, dados);
}

/** Pulsa "Luchar": empieza el combate (normal o naval) del paso actual. La ventana se aparta. */
export function empezarCombateDelEvento(estado: Estado, dados: Dados, eventos: readonly Evento[] = EVENTOS): ResultadoMotor {
  const t = trabajoEsperando(estado, eventos, 'empezarCombateDelEvento');
  const paso = pasoActual(t);
  const marco = cima(t);
  if (paso.combate) {
    const { puedeHuir, noMortal, sorpresa } = paso.combate;
    if (paso.combate.encuentro !== undefined && !marco.enemigosDelEncuentro) {
      throw new Error('empezarCombateDelEvento: primero hay que tirar el dado del encuentro');
    }
    const enemigos = marco.enemigosDelEncuentro ?? paso.combate.enemigos ?? [];
    t.estado = iniciarCombate(t.estado, enemigos, dados, {
      ...(puedeHuir !== undefined ? { puedeHuir } : {}),
      ...(noMortal !== undefined ? { noMortal } : {}),
      ...(sorpresa !== undefined ? { sorpresa } : {}),
    });
    marco.esperando = 'combate';
  } else if (paso.combateNaval) {
    t.estado = iniciarCombateNaval(t.estado, paso.combateNaval.barco, dados);
    marco.esperando = 'combate_naval';
  } else {
    throw new Error('empezarCombateDelEvento: este paso no tiene combate');
  }
  marco.lectura = null;
  return terminar(t, dados);
}

/**
 * Cuando el combate que lanzó el evento ha terminado: lo cierra (cerrarCombate o cerrarCombateNaval:
 * recompensas, etc.) y sigue por la salida que toque (victoria, huida o derrota). Si el combate
 * lanza sus propios eventos (la maldición del chamán, los cofres de un barco, el daño en la bodega
 * al huir), se juegan antes de seguir. La FIESTA en tu honor tras ganar un combate naval no: va al
 * final, cuando el evento ha terminado del todo (decidido por el autor el 29-nov: en el barco de esclavos salía antes
 * de elegir qué hacer con los esclavos).
 */
export function cerrarCombateDelEvento(estado: Estado, dados: Dados, eventos: readonly Evento[] = EVENTOS): ResultadoMotor {
  comprobarQueSigueLaPartida(estado, 'cerrarCombateDelEvento');
  const t = trabajo(estado, eventos);
  const marco = t.pila[t.pila.length - 1];
  if (!marco?.esperando) throw new Error('cerrarCombateDelEvento: el evento no está esperando ningún combate');

  const paso = pasoActual(t);
  let resultado: ResultadoCombate;
  let eventosDelCombate: string[];
  if (marco.esperando === 'combate') {
    const cierre = cerrarCombate(t.estado, dados);
    t.estado = cierre.estado;
    t.cambios.push(...cierre.cambios);
    resultado = cierre.resultado;
    eventosDelCombate = cierre.eventos;
  } else {
    const cierre = cerrarCombateNaval(t.estado, dados);
    t.estado = cierre.estado;
    t.cambios.push(...cierre.cambios);
    resultado = cierre.resultado;
    eventosDelCombate = cierre.eventos;
  }
  delete marco.esperando;
  delete marco.enemigosDelEncuentro;
  // Los cambios del cierre (recompensas) también se enseñan.
  const cambiosDelCierre = [...t.cambios];

  if (t.estado.mundo.finPartida) {
    marco.lectura = { combate: resultado, cambios: cambiosDelCierre };
    return terminar(t, dados);
  }

  // La salida que toca según cómo acabó (en un combate naval no hay "derrota": perderlo es perder la partida).
  const salidas: { victoria?: Rama; huida?: Rama; derrota?: Rama } = paso.combate ?? paso.combateNaval ?? {};
  const rama: Rama = salidas[resultado] ?? {};
  const fiesta = eventosDelCombate.includes(EVENTO_FIESTA);
  llegarARama(t, rama, dados, { combate: resultado, cambios: cambiosDelCierre }, undefined, eventosDelCombate.filter(id => id !== EVENTO_FIESTA));
  if (fiesta) dejarParaElFinal(t, EVENTO_FIESTA);
  return avanzar(t, dados);
}

/**
 * Mete un evento para cuando termine del todo la cadena en curso: justo debajo del evento raíz (el que
 * lanzó el juego), así sale después de él y antes de los que ya esperaban su turno. La fiesta (29-nov).
 */
function dejarParaElFinal(t: Trabajo, id: string): void {
  let raiz = t.pila.length - 1;
  while (raiz > 0 && !t.pila[raiz].raiz) raiz--;
  if (t.pila.length >= PROFUNDIDAD_MAXIMA) {
    throw new Error(`Motor de eventos: más de ${PROFUNDIDAD_MAXIMA} eventos encadenados (¿un bucle entre eventos?)`);
  }
  t.pila.splice(Math.max(raiz, 0), 0, { evento: id, paso: PASO_INICIAL, porEmpezar: true, raiz: true, lectura: null, siguiente: null });
}

/** Pulsa "Continuar": sigue por donde toque tras leer el resultado. */
export function continuarEvento(estado: Estado, dados: Dados, eventos: readonly Evento[] = EVENTOS): ResultadoMotor {
  comprobarQueSigueLaPartida(estado, 'continuarEvento');
  const t = trabajo(estado, eventos);
  const marco = t.pila[t.pila.length - 1];
  if (!marco || marco.porEmpezar || marco.esperando || marco.siguiente === null || marco.objetoSinSitio) {
    throw new Error('continuarEvento: ahora no hay nada que continuar');
  }
  marco.lectura = null;
  delete marco.anteriores;
  return avanzar(t, dados);
}

/** Mano de mono: evita el evento que acaba de aparecer (gasta un uso). */
export function evitarEvento(estado: Estado, dados: Dados, eventos: readonly Evento[] = EVENTOS): ResultadoMotor {
  const t = trabajoEmpezando(estado, eventos, 'evitarEvento');
  const antes = t.cambios.length;
  gastarUso(t, OBJETO_EVITAR_EVENTO, dados);
  // No se cierra de golpe: se enseña que se ha evitado (y, si era el último uso, el texto de la mano
  // de mono) y, al continuar, el evento termina sin haber ocurrido.
  const marco = cima(t);
  delete marco.porEmpezar;
  marco.lectura = { evitado: true, cambios: t.cambios.slice(antes) };
  marco.siguiente = { tipo: 'fin' };
  return avanzar(t, dados);
}

/** Con la mano de mono en la mano, el jugador decide NO evitar el evento: empieza normal. */
export function seguirConElEvento(estado: Estado, dados: Dados, eventos: readonly Evento[] = EVENTOS): ResultadoMotor {
  const t = trabajoEmpezando(estado, eventos, 'seguirConElEvento');
  entrarEnEvento(t, cima(t), dados);
  return avanzar(t, dados);
}

/**
 * "No te cabe" (6-dic): "Cogerlo". Solo si ya cabe (el jugador ha tirado algo mientras); si no, error:
 * la interfaz lo enseña desactivado. Se gana como siempre (el mágico da su +1 de fama) y el evento sigue.
 */
export function cogerObjetoDelEvento(estado: Estado, dados: Dados, eventos: readonly Evento[] = EVENTOS): ResultadoMotor {
  const { t, marco, objeto } = trabajoSinSitio(estado, eventos, 'cogerObjetoDelEvento');
  if (!cabeObjeto(t.estado.jugador, objeto)) {
    throw new Error(`cogerObjetoDelEvento: "${objeto}" todavía no cabe (faltan ${espaciosQueFaltan(t.estado.jugador, objeto)} huecos)`);
  }
  const aplicado = aplicarEfectos(t.estado, [{ tipo: 'ganar_objeto', objeto }], dados);
  t.estado = aplicado.estado;
  t.cambios.push(...aplicado.cambios);
  const alCogerlo = marco.alCogerlo;
  seguirTrasElObjeto(t, marco, { cambios: aplicado.cambios });
  // Lo que venía con el objeto (la maldición del ídolo dorado) pasa ahora, tras leer que lo has cogido.
  if (alCogerlo && alCogerlo.length > 0) marco.siguiente = { tipo: 'llamar', eventos: alCogerlo, despues: marco.siguiente ?? { tipo: 'fin' } };
  return avanzar(t, dados);
}

/** "No te cabe": "Dejarlo estar". El objeto se pierde y el evento sigue. */
export function dejarObjetoDelEvento(estado: Estado, dados: Dados, eventos: readonly Evento[] = EVENTOS): ResultadoMotor {
  const { t, marco } = trabajoSinSitio(estado, eventos, 'dejarObjetoDelEvento');
  seguirTrasElObjeto(t, marco, null);
  return avanzar(t, dados);
}

function trabajoSinSitio(estado: Estado, eventos: readonly Evento[], quien: string): { t: Trabajo; marco: MarcoEvento; objeto: string } {
  comprobarQueSigueLaPartida(estado, quien);
  const t = trabajo(estado, eventos);
  const marco = t.pila[t.pila.length - 1];
  if (!marco?.objetoSinSitio) throw new Error(`${quien}: ahora no hay ningún objeto que no te quepa`);
  return { t, marco, objeto: marco.objetoSinSitio };
}

/**
 * Tras coger o dejar el objeto: lo que se leyó se queda arriba y se sigue por donde iba el evento. Si el
 * paso no espera nada (el evento "objeto_sin_sitio" de las acciones), se termina.
 */
function seguirTrasElObjeto(t: Trabajo, marco: MarcoEvento, lectura: Lectura | null): void {
  delete marco.objetoSinSitio;
  delete marco.alCogerlo;
  if (hayAlgoQueLeer(marco.lectura)) marco.anteriores = [...(marco.anteriores ?? []), marco.lectura!];
  marco.lectura = lectura;
  if (marco.siguiente === null && !esperaAlJugador(pasoActual(t))) marco.siguiente = { tipo: 'fin' };
}

// ---------------------------------------------------------------------------
// Por dentro
// ---------------------------------------------------------------------------

/** Lo que se va modificando durante un botón: una copia del estado, de la pila y lo que pasa. */
interface Trabajo {
  estado: Estado;
  pila: MarcoEvento[];
  cambios: Cambio[];
  pendientes: string[];
  eventos: readonly Evento[];
}

function trabajo(estado: Estado, eventos: readonly Evento[]): Trabajo {
  // Copia profunda de la pila: así nunca se toca la del estado recibido.
  return { estado, pila: structuredClone(estado.mundo.pilaEventos), cambios: [], pendientes: [], eventos };
}

/** Para los botones de un paso que espera al jugador (elegir, tirar, chequeo, luchar). */
function trabajoEsperando(estado: Estado, eventos: readonly Evento[], quien: string): Trabajo {
  comprobarQueSigueLaPartida(estado, quien);
  const t = trabajo(estado, eventos);
  const marco = t.pila[t.pila.length - 1];
  if (!marco || marco.porEmpezar || marco.esperando || marco.siguiente !== null || marco.objetoSinSitio) {
    throw new Error(`${quien}: ahora el evento no espera eso`);
  }
  // El jugador ya ha leído lo de antes: al pulsar se borra.
  delete marco.anteriores;
  return t;
}

/** Para los botones de la mano de mono (el evento acaba de aparecer). */
function trabajoEmpezando(estado: Estado, eventos: readonly Evento[], quien: string): Trabajo {
  comprobarQueSigueLaPartida(estado, quien);
  const t = trabajo(estado, eventos);
  const marco = t.pila[t.pila.length - 1];
  if (!marco?.porEmpezar || !marco.raiz) {
    throw new Error(`${quien}: no hay ningún evento esperando a empezar`);
  }
  return t;
}

/**
 * Avanza todo lo que no necesita al jugador y se para en cuanto hay algo que leer o decidir,
 * un combate, o la pila se vacía.
 */
function avanzar(t: Trabajo, dados: Dados): ResultadoMotor {
  for (let vueltas = 0; ; vueltas++) {
    if (vueltas > PASOS_AUTOMATICOS_MAXIMOS) {
      throw new Error('Motor de eventos: demasiados pasos seguidos sin parar (¿un bucle entre pasos?)');
    }
    if (t.estado.mundo.finPartida) break;
    const marco = t.pila[t.pila.length - 1];
    if (!marco) break;

    if (marco.porEmpezar) {
      // Un evento lanzado por el juego se puede evitar con la mano de mono: se espera la decisión.
      if (marco.raiz && usosDe(t.estado, OBJETO_EVITAR_EVENTO) > 0) break;
      entrarEnEvento(t, marco, dados);
      continue;
    }
    // "No te cabe": se espera a que el jugador coja o deje el objeto.
    if (marco.objetoSinSitio) break;
    if (marco.siguiente === null && marco.local?.cerrada) {
      // Le han echado del local (o se lo ha llevado la guardia) en un evento de dentro: la visita se acaba.
      salirDelLocal(t, marco, dados);
      continue;
    }
    if (marco.esperando || marco.siguiente === null) break;
    if (hayAlgoQueLeer(marco.lectura) || (marco.anteriores?.length ?? 0) > 0) {
      // Al pasar a otro paso del mismo evento no hace falta "Continuar": lo leído se queda arriba.
      // A otro evento, al final o con "pausa", sí (la regla de oro: siempre se ve qué ha pasado).
      if (!seSigueSinParar(marco.siguiente)) break;
      if (hayAlgoQueLeer(marco.lectura)) marco.anteriores = [...(marco.anteriores ?? []), marco.lectura!];
    }

    const siguiente = marco.siguiente;
    marco.lectura = null;
    seguir(t, marco, siguiente, dados);
  }
  return terminar(t, dados);
}

/** ¿Se sigue sin pulsar "Continuar"? Sí al ir a otro paso del mismo evento (sin "pausa") o al volver a tirar. */
function seSigueSinParar(siguiente: Siguiente): boolean {
  return (siguiente.tipo === 'paso' && !siguiente.pausa) || siguiente.tipo === 'repetir';
}

/** Ejecuta un "siguiente" sobre el marco de arriba. */
function seguir(t: Trabajo, marco: MarcoEvento, siguiente: Siguiente, dados: Dados): void {
  switch (siguiente.tipo) {
    case 'paso':
      entrarEnPaso(t, marco, siguiente.paso, dados);
      return;
    case 'repetir':
      // Otra vez la misma tirada: el paso vuelve a esperar al jugador (sin volver a aplicar sus efectos).
      marco.siguiente = null;
      return;
    case 'fin':
      t.pila.pop();
      return;
    case 'evento': {
      // Este evento termina y lo sustituye el nuevo (la pila no crece).
      t.pila.pop();
      const [nuevo] = filtrarEventos(t, [siguiente.evento]);
      if (nuevo) apilar(t, { evento: nuevo, paso: siguiente.empezarEn ?? PASO_INICIAL, porEmpezar: true, lectura: null, siguiente: null, ...(siguiente.tiradaOculta ? { tiradaOculta: true } : {}) });
      return;
    }
    case 'llamar': {
      // El evento se queda esperando (seguirá por "despues") y encima se ponen los llamados.
      marco.siguiente = siguiente.despues;
      for (const id of [...filtrarEventos(t, siguiente.eventos)].reverse()) {
        apilar(t, { evento: id, paso: PASO_INICIAL, porEmpezar: true, lectura: null, siguiente: null });
      }
      return;
    }
  }
}

/** Empieza un evento: apunta que ha ocurrido (si es de una sola vez) y entra en su paso ("inicio" o el de "empezarEn"). */
function entrarEnEvento(t: Trabajo, marco: MarcoEvento, dados: Dados): void {
  delete marco.porEmpezar;
  const evento = buscarEvento(t.eventos, marco.evento);
  if (evento.unaVez) {
    t.estado = {
      ...t.estado,
      mundo: { ...t.estado.mundo, banderas: { ...t.estado.mundo.banderas, [banderaDeEventoOcurrido(evento.id)]: true } },
    };
  }
  // "maxVeces": se cuenta una vez más (al llegar al tope, ya no sale: eventoYaOcurrido).
  if (evento.maxVeces !== undefined) {
    const veces = vecesDelEvento(t.estado, evento.id) + 1;
    t.estado = { ...t.estado, mundo: { ...t.estado.mundo, banderas: { ...t.estado.mundo.banderas, [banderaDeVecesDelEvento(evento.id)]: veces } } };
  }
  entrarEnPaso(t, marco, marco.paso, dados);
}

/** Entra en un paso: aplica sus efectos y deja preparado lo que se lee y por dónde se sigue. */
function entrarEnPaso(t: Trabajo, marco: MarcoEvento, nombre: string, dados: Dados): void {
  marco.paso = nombre;
  delete marco.enemigosDelEncuentro;
  delete marco.opcionesSorteadas;
  const paso = pasoDe(buscarEvento(t.eventos, marco.evento), nombre);
  // La cantidad del evento se tira al entrar en el paso que la define (antes de sus efectos y su texto).
  if (paso.cantidad !== undefined) marco.cantidad = dados.tirar(paso.cantidad).total;
  // "sospechoso" (E030): uno de tus seguidores al azar, o alguien sin ficha.
  if (paso.sospechoso !== undefined) {
    const posibles = t.estado.jugador.seguidores.filter(s => !s.inseparable && !s.vital && !NUNCA_SOSPECHOSOS.includes(s.tipo));
    const elegido = posibles.length > 0 ? posibles[dados.entero(0, posibles.length - 1)] : undefined;
    marco.sospechoso = elegido ? { nombre: elegido.nombre, id: elegido.id, tipo: elegido.tipo } : { nombre: paso.sospechoso };
  }
  // "siTiene" con un tipo de seguidor: se recuerda a quién ha encontrado, para los textos con {seguidor}. El sospechoso
  // no cuenta: no va a ayudarte.
  const idsSiTiene = paso.siTiene ? [paso.siTiene.id].flat() : [];
  // (Se mira en el momento: los efectos del paso, como la noche en la cárcel, cambian lo que llevas.)
  const sinElSospechoso = (): Estado => {
    const ahora = conLaPila(t);
    const id = marco.sospechoso?.id;
    return id === undefined ? ahora : { ...ahora, jugador: { ...ahora.jugador, seguidores: ahora.jugador.seguidores.filter(s => s.id !== id) } };
  };
  const encontrado = seguidorDeTipo(sinElSospechoso().jugador, idsSiTiene);
  if (encontrado) {
    marco.seguidor = encontrado.nombre;
    marco.tipoSeguidor = encontrado.tipo;
  }
  // "ofreceSeguidor": se sortean ya su tipo y su nombre, para enseñarlos antes de decidir.
  if (paso.ofreceSeguidor !== undefined) {
    const tipo = paso.ofreceSeguidor === SEGUIDOR_AL_AZAR ? TIPOS_SEGUIDOR_AL_AZAR[dados.entero(0, TIPOS_SEGUIDOR_AL_AZAR.length - 1)].id : paso.ofreceSeguidor;
    marco.seguidor = crearSeguidor(tipo, t.estado.jugador.seguidores, dados).nombre;
    marco.tipoSeguidor = tipo;
  }
  const { cambios, llamarAntes } = aplicarConAmuleto(t, paso, dados, paso.muerte);
  // "opcionesAlAzar": se sortean entre las que se pueden elegir ahora (después de los efectos del paso).
  if (paso.opcionesAlAzar !== undefined && paso.opciones) {
    const yaSalieron = paso.sinRepetirDe !== undefined ? (marco.sorteos?.[paso.sinRepetirDe] ?? []) : [];
    const posibles = paso.opciones.flatMap((o, i) => (!o.siempre && !yaSalieron.includes(i) && opcionVisible(t.estado, o, t.eventos, marco).disponible ? [i] : []));
    const sorteadas: number[] = [];
    while (sorteadas.length < paso.opcionesAlAzar && posibles.length > 0) sorteadas.push(...posibles.splice(dados.entero(0, posibles.length - 1), 1));
    marco.opcionesSorteadas = sorteadas.sort((x, y) => x - y);
    marco.sorteos = { ...(marco.sorteos ?? {}), [nombre]: [...sorteadas] };
  }
  const texto = textoDelPaso(t.estado, paso, marco);
  if (paso.cerrarLocal) cerrarLocalDeDebajo(t);
  if (paso.local) marco.local = { tipo: paso.local, hechas: [] };
  if (paso.tienda) {
    // El surtido de esta visita se sortea al entrar (Bob: 6 de su lista).
    const surtido = sortearSurtido(t.estado, obtenerTienda(paso.tienda), dados);
    marco.local = { tipo: 'tienda', tienda: paso.tienda, compradas: [], ...(surtido.length > 0 ? { surtido } : {}) };
  }
  if (paso.imagen) marco.imagen = paso.imagen;

  if (paso.segun || paso.siTiene) {
    // Según dónde estés, o según si llevas algo: se sigue solo por la rama que toque (la que no está
    // escrita = termina). Se lee el texto del paso y el de la rama, juntos.
    const rama: Rama = paso.segun
      ? paso.segun[dondeEstas(t.estado)] ?? {}
      : (idsSiTiene.some(id => (id === SOSPECHOSO_ES_SEGUIDOR ? marco.sospechoso?.id !== undefined : llevaOTiene(sinElSospechoso(), id))) ? paso.siTiene!.si : paso.siTiene!.no) ?? {};
    const deLaRama = aplicarConAmuleto(t, rama, dados, rama.muerte ?? paso.muerte);
    if (rama.cerrarLocal) cerrarLocalDeDebajo(t);
    const textos = [texto, conHuecos(rama.texto, marco)].filter((x): x is string => x !== undefined);
    marco.lectura = { ...(textos.length > 0 ? { texto: textos.join('\n\n') } : {}), cambios: [...cambios, ...deLaRama.cambios] };
    marco.siguiente = conLlamadas([...llamarAntes, ...deLaRama.llamarAntes], siguienteDe(rama));
    return;
  }

  if (paso.buscarInformacion) {
    buscarInformacionEnElPaso(t, marco, paso, texto, cambios, llamarAntes, dados);
    return;
  }

  marco.lectura = { ...(texto !== undefined ? { texto } : {}), cambios };
  // (Un paso que espera al jugador no lleva amuleto: lo impide el revisor.)
  marco.siguiente = esperaAlJugador(paso) ? null : conLlamadas(llamarAntes, siguienteDe(paso));

  // Tirada oculta (la pide quien salta aquí o la propia tirada con "oculta"): se tira ya, sin botón
  // ni dados a la vista, y se llega a la fila que toque.
  if ((marco.tiradaOculta || paso.tirada?.oculta) && paso.tirada) {
    delete marco.tiradaOculta;
    guardarLoLeido(marco);
    tirarAOcultas(t, paso.tirada, dados);
  }
  // Tirada "alEntrar" (3-dic): se tira ya, sin botón, y el dado se enseña. Si llevas el amuleto del
  // destino, o tienes la ventaja de elegir entre dos dados (el navegante, E009), espera al botón como
  // siempre, para que puedas usarlos.
  else if (
    paso.tirada?.alEntrar &&
    (paso.tirada.sinAmuletoDelDestino || usosDe(t.estado, OBJETO_ELEGIR_RESULTADO) === 0) &&
    !(paso.tirada.eligeEntreDosCon && tieneVentaja(t.estado, paso.tirada.eligeEntreDosCon))
  ) {
    const rango = rangoDeTirada(paso.tirada.dado);
    const trampa = gastarTrampaOculta(dados, rango.min, rango.max);
    guardarLoLeido(marco);
    tirarALaVista(t, paso.tirada, dados, trampa !== null ? { resultadoTrucado: trampa } : {}, false);
  }
  // Chequeo "alEntrar": se hace ya, sin botón (el dado sí se enseña; con "oculto", tampoco).
  if (paso.chequeo?.alEntrar || paso.chequeo?.oculto) {
    const definicion = paso.chequeo;
    guardarLoLeido(marco);
    const resultado = chequeo(t.estado.jugador, definicion.caracteristica, definicion.modificador ?? 0, dados, gastarTrampaOculta(dados, 1, 6) ?? undefined);
    sumarAlDado(marco, definicion, resultado.superado);
    llegarARama(t, resultado.superado ? definicion.exito : definicion.fallo, dados, definicion.oculto ? {} : { chequeo: resultado });
  }
}

/** Cuántas veces se vuelve a tirar en buscar información si sale un evento que ya está en marcha. */
const TIRADAS_MAXIMAS_DE_INFORMACION = 20;

/**
 * "buscarInformacion" (14-dic): una tirada en la tabla de buscar información del puerto, con los bonos del jugador y
 * el modificador del paso. Su texto y sus efectos se leen en el paso; si lleva a un evento, se juega encima y se
 * sigue por el paso. Si sale un evento que ya está en marcha (el gobernador, estando con él), se vuelve a tirar.
 */
function buscarInformacionEnElPaso(t: Trabajo, marco: MarcoEvento, paso: Paso, texto: string | undefined, cambios: Cambio[], llamarAntes: string[], dados: Dados): void {
  const idTirada = 'buscar_info_puerto';
  const modificador = (paso.buscarInformacion?.modificador ?? 0) + calcularModificador(t.estado.jugador, idTirada);
  const enMarcha = (id: string | undefined) => id !== undefined && t.pila.some(m => m.evento === id);
  let tirada = resolverTabla(obtenerTabla('buscar_informacion'), modificador, dados);
  for (let i = 0; enMarcha(tirada.evento) && i < TIRADAS_MAXIMAS_DE_INFORMACION; i++) {
    tirada = resolverTabla(obtenerTabla('buscar_informacion'), modificador, dados);
  }
  const gastadas = efectosDeGastarAlUsar(t.estado.jugador, idTirada);
  const antes = gastadas.length > 0 ? aplicarEfectos(t.estado, gastadas, dados) : { estado: t.estado, cambios: [] };
  const fila = aplicarFilaDeBuscarInformacion(antes.estado, tirada, t.estado.mundo.posicion, dados);
  t.estado = fila.estado;
  t.cambios.push(...antes.cambios, ...fila.cambios);
  const textos = [texto, fila.texto].filter((x): x is string => x !== undefined);
  marco.lectura = {
    ...(textos.length > 0 ? { texto: textos.join('\n\n') } : {}),
    cambios: [...cambios, ...antes.cambios, ...fila.cambios],
    tirada: { dados: tirada.dados, modificador: tirada.modificador, total: tirada.total },
  };
  const evento = tirada.evento !== undefined && !enMarcha(tirada.evento) ? [tirada.evento] : [];
  marco.siguiente = conLlamadas([...llamarAntes, ...evento], siguienteDe(paso));
}

/**
 * Lo leído al entrar en un paso que se tira solo (tirada oculta, tirada o chequeo "alEntrar") pasa arriba, a lo
 * leído antes: si no, el resultado lo pisaba y el texto del paso no se veía nunca (12-dic: la presentación del
 * barco, del trueque, del barco maldito... y de los piratas que entierran un tesoro, E074).
 */
function guardarLoLeido(marco: MarcoEvento): void {
  if (hayAlgoQueLeer(marco.lectura)) marco.anteriores = [...(marco.anteriores ?? []), marco.lectura!];
  marco.lectura = null;
}

/** La tirada oculta: los dados (con los bonificadores) deciden la fila, pero no se enseñan. */
function tirarAOcultas(t: Trabajo, tirada: TiradaDeEvento, dados: Dados): void {
  // La trampa de la pantalla de pruebas (fijar la próxima tirada), si la hay y cabe en el dado.
  const rango = rangoDeTirada(tirada.dado);
  const natural = gastarTrampaOculta(dados, rango.min, rango.max) ?? dados.tirar(tirada.dado).total;
  const total = natural + modificadorDeTirada(t.estado, tirada, cima(t));
  gastarCondicionesDeLaTirada(t, tirada, dados);
  guardarLaCantidad(cima(t), tirada, total);
  const fila: FilaDeEvento = total < 1 && tirada.siSaleMenosDe1
    ? { min: total, max: total, ...tirada.siSaleMenosDe1 }
    : saltarFilasQueYaTiene(conLaPila(t), tirada.filas, conDadoNatural(tirada.filas, filaDe(tirada.filas, total), natural));
  llegarARama(t, fila, dados, {}, fila.volverATirar ? { tipo: 'repetir' } : undefined);
}

/** Si hay eventos que llamar antes (el deseo del amuleto), se llaman y luego se sigue por "despues". */
function conLlamadas(eventos: string[], despues: Siguiente): Siguiente {
  return eventos.length > 0 ? { tipo: 'llamar', eventos, despues } : despues;
}

/**
 * Aplica los efectos de una rama (o de un paso) y, si lleva "amuletoMaldito", da el amuleto (E027):
 * sus dos tiradas. Si sale el deseo, lo devuelve en "llamarAntes" para resolverlo antes de seguir.
 */
function aplicarConAmuleto(
  t: Trabajo,
  rama: Rama,
  dados: Dados,
  muerte?: string,
  dadosDeLaTirada?: readonly number[],
): { cambios: Cambio[]; llamarAntes: string[] } {
  // Un evento que juntó varias salidas iguales ("juntarRepetidos"): sus efectos, una vez por cada una.
  const veces = cima(t).veces ?? 1;
  const efectos = veces > 1 && rama.efectos ? Array.from({ length: veces }, () => rama.efectos!).flat() : rama.efectos;
  const cambios = aplicar(t, efectos, dados, muerte);
  if (rama.bonoAlDado) cima(t).bonoAlDado = (cima(t).bonoAlDado ?? 0) + rama.bonoAlDado;
  if (rama.subirCantidad) {
    const marco = cima(t);
    if (marco.cantidad === undefined) throw new Error('Motor de eventos: "subirCantidad" sube la cantidad del evento, pero ningún paso la ha tirado');
    marco.cantidad += rama.subirCantidad;
  }
  // "desviar": moverse en línea recta; lo que salte al llegar se juega antes de seguir.
  const alLlegar: string[] = [];
  if (rama.desviar && !t.estado.mundo.finPartida) {
    const movimiento = desviar(t.estado, rama.desviar.direccion, rama.desviar.pasos, dados);
    t.estado = movimiento.estado;
    t.cambios.push(...movimiento.cambios);
    cambios.push(...movimiento.cambios);
    alLlegar.push(...movimiento.eventos);
  }
  // "echarDeLaCasilla": la casilla queda bloqueada y te mandan a una vecina (solo a pie).
  if (rama.echarDeLaCasilla && !t.estado.mundo.finPartida && dondeEstas(t.estado) !== 'barco') {
    // En una aldea, la aldea queda ofendida (la X roja del mapa, 7-dic); en otro sitio, casilla bloqueada.
    const enAldea = rasgoEn(t.estado, t.estado.mundo.posicion) === 'aldea';
    const bloqueada = conMarca(t.estado, enAldea ? 'echado_de_la_aldea' : 'casilla_bloqueada', { ...t.estado.mundo.posicion });
    const movimiento = echarAVecinaAlAzar(bloqueada, dados);
    t.estado = movimiento.estado;
    t.cambios.push(...movimiento.cambios);
    cambios.push(...movimiento.cambios);
    alLlegar.push(...movimiento.eventos);
  }
  // "guarida": la casilla de una guarida pirata recién explorada (E038).
  if (rama.guarida && !t.estado.mundo.finPartida) {
    const explorada = explorarGuarida(t.estado, rama.guarida, dados);
    t.estado = explorada.estado;
    t.cambios.push(...explorada.cambios);
    cambios.push(...explorada.cambios);
    alLlegar.push(...explorada.eventos);
  }
  // "prision": la cárcel (E023). Al encarcelarte se acaba lo que esperaba debajo: ya no estás allí.
  if (rama.prision && !t.estado.mundo.finPartida) {
    const marco = cima(t);
    if (rama.prision === 'encarcelar') t.pila.splice(0, t.pila.length - 1);
    const carcel = aplicarPrision(t.estado, rama.prision, dados);
    t.estado = carcel.estado;
    t.cambios.push(...carcel.cambios);
    cambios.push(...carcel.cambios);
    alLlegar.push(...carcel.eventos);
    if (t.estado.mundo.prision) {
      marco.puerto = nombreDelPuertoDeLaCarcel(t.estado) ?? 'un puerto';
      marco.diasPreso = t.estado.mundo.prision.dias;
    }
  }
  if (!rama.amuletoMaldito || t.estado.mundo.finPartida) {
    return { cambios, llamarAntes: alLlegar };
  }
  // Si la rama viene de una tirada de 2 dados (el evento del amuleto), el primero es la bendición y el
  // segundo la maldición: lo que se ve rodar es lo que sale. Si no, el amuleto tira los suyos.
  const vistos = dadosDeLaTirada?.length === 2 ? { bendicion: dadosDeLaTirada[0], maldicion: dadosDeLaTirada[1] } : undefined;
  const amuleto = recibirAmuletoMaldito(t.estado, dados, undefined, undefined, vistos);
  t.estado = amuleto.estado;
  return { cambios: [...cambios, ...amuleto.cambios], llamarAntes: [...alLlegar, ...amuleto.eventos] };
}

/** Para los pasos "segun": a bordo de tu barco, en un puerto (o la guarida) o en otro sitio. */
function dondeEstas(estado: Estado): 'barco' | 'puerto' | 'otro' {
  const lugar = sitioActual(estado).lugar;
  if (lugar === 'barco') return 'barco';
  return esPuerto(lugar) ? 'puerto' : 'otro';
}

/**
 * El texto de un paso, con sus huecos rellenos y, detrás, la frase de tu sobrenombre si el paso la tiene
 * ("textoSegunSobrenombre", 14-dic: el gobernador y su hija reconocen al personaje).
 */
function textoDelPaso(estado: Estado, paso: Paso, marco: Huecos): string | undefined {
  const textos = [conHuecos(paso.texto, marco), conHuecos(paso.textoSegunSobrenombre?.[estado.jugador.sobrenombre], marco)];
  const hay = textos.filter((x): x is string => x !== undefined);
  return hay.length > 0 ? hay.join('\n\n') : undefined;
}

/** Cambia {cantidad} por la cantidad del evento (o por "unas cuantas" si todavía no se ha tirado). */
/** Lo que rellena los huecos de los textos: {cantidad} y {seguidor}. Lo guarda el marco del evento. */
type Huecos = Pick<MarcoEvento, 'cantidad' | 'seguidor' | 'tipoSeguidor' | 'puerto' | 'diasPreso' | 'sospechoso'>;

/** Rellena los huecos de un texto: {cantidad} (el soborno del guardia) y {seguidor} (el barbero de la pandemia). */
function conHuecos(texto: string | undefined, huecos: Huecos | undefined): string | undefined {
  if (texto === undefined) return undefined;
  const cantidad = huecos?.cantidad;
  return texto
    .split(`{${CANTIDAD_DEL_EVENTO}} monedas`).join(cantidad === 1 ? '1 moneda' : `{${CANTIDAD_DEL_EVENTO}} monedas`)
    .split(`{${CANTIDAD_DEL_EVENTO}}`).join(cantidad !== undefined ? String(cantidad) : 'unas cuantas')
    .split('{puerto}').join(huecos?.puerto ?? 'un puerto')
    .split('{dias}').join(String(huecos?.diasPreso ?? 1))
    .split(SEGUIDOR_DEL_EVENTO).join(huecos?.seguidor ?? 'tu seguidor')
    .split(SOSPECHOSO_DEL_EVENTO).join(huecos?.sospechoso?.nombre ?? 'alguien')
    .split(TIPO_DE_SEGUIDOR_DEL_EVENTO).join(TIPOS_SEGUIDOR.find(x => x.id === huecos?.tipoSeguidor)?.nombre ?? 'seguidor');
}

/**
 * Se ha llegado a una rama (una opción, una fila de la tirada, el éxito o el fallo de un chequeo,
 * la salida de un combate): se aplican sus efectos, se apunta lo que hay que leer y por dónde seguir.
 * extra = lo que se añade a la lectura (los dados, el chequeo, el combate y sus cambios).
 * forzado = un "siguiente" que manda sobre el de la rama ("vuelve a tirar").
 * antes = eventos que se juegan primero, antes de seguir (los que lanza el combate).
 */
function llegarARama(
  t: Trabajo,
  rama: Rama,
  dados: Dados,
  extra: Partial<Lectura> = {},
  forzado?: Siguiente,
  antes: string[] = [],
): void {
  const marco = cima(t);
  // "salvaSi": si llevas un seguidor de esos tipos, te libra de la fila (solo se leen los dos textos).
  const salva = (rama as FilaDeEvento).salvaSi;
  const salvador = salva ? seguidorDeTipo(t.estado.jugador, salva.seguidores) : undefined;
  if (salva && salvador) {
    const textos = [conHuecos(rama.texto, marco), salva.texto.split('{seguidor}').join(salvador.nombre)]
      .filter((x): x is string => x !== undefined);
    marco.lectura = { ...extra, texto: textos.join('\n\n'), cambios: [...(extra.cambios ?? [])] };
    marco.siguiente = conLlamadas(antes, { tipo: 'fin' });
    return;
  }
  const aplicado = aplicarConAmuleto(t, rama, dados, rama.muerte, extra.tirada?.dados);
  if (rama.cerrarLocal) cerrarLocalDeDebajo(t);
  const cambios = [...(extra.cambios ?? []), ...aplicado.cambios];
  const texto = conHuecos(rama.texto, marco);
  marco.lectura = { ...extra, ...(texto !== undefined ? { texto } : {}), cambios };
  marco.siguiente = conLlamadas([...antes, ...aplicado.llamarAntes], forzado ?? siguienteDe(rama));
}

/** Por dónde se sigue después de una rama (o de un paso que no espera al jugador). */
function siguienteDe(rama: Rama): Siguiente {
  if (rama.evento !== undefined) {
    return { tipo: 'evento', evento: rama.evento, ...(rama.tiradaOculta ? { tiradaOculta: true } : {}), ...(rama.empezarEn !== undefined ? { empezarEn: rama.empezarEn } : {}) };
  }
  const despues: Siguiente = rama.paso !== undefined ? { tipo: 'paso', paso: rama.paso, ...(rama.pausa ? { pausa: true } : {}) } : { tipo: 'fin' };
  if (rama.llamar !== undefined) return { tipo: 'llamar', eventos: [rama.llamar], despues };
  return despues;
}

function esperaAlJugador(paso: Paso): boolean {
  return (
    paso.opciones !== undefined || paso.tirada !== undefined || paso.chequeo !== undefined || paso.combate !== undefined || paso.combateNaval !== undefined || paso.local !== undefined || paso.tienda !== undefined ||
    paso.elegirDireccion !== undefined
  );
}

/** "cerrarLocal": el local más cercano de debajo (la taberna donde se está bebiendo) se cierra al volver a él. */
function cerrarLocalDeDebajo(t: Trabajo): void {
  for (let i = t.pila.length - 2; i >= 0; i--) {
    const local = t.pila[i].local;
    if (local) {
      local.cerrada = true;
      return;
    }
  }
}

/**
 * Sale del local y el evento termina. De la taberna: si bebió y bailó, 1d6 oculto (vale la trampa de las
 * tiradas ocultas): con un 1, la borrachera (E077) ocupa el lugar de la taberna.
 */
function salirDelLocal(t: Trabajo, marco: MarcoEvento, dados: Dados): void {
  const local = marco.local;
  delete marco.local;
  const borracho = local?.tipo === 'taberna' && local.bebido === true && (gastarTrampaOculta(dados, 1, 6) ?? dados.tirar('1d6').total) === 1;
  marco.siguiente = borracho ? { tipo: 'evento', evento: EVENTO_BORRACHO } : { tipo: 'fin' };
}

const EVENTO_BORRACHO = 'borracho';

/**
 * Resuelve los dados de los efectos y los aplica. Devuelve los cambios reales.
 * muerte = el mensaje si estos efectos te matan (el de la rama; si no tiene, se usa el del evento).
 */
function aplicar(t: Trabajo, efectos: readonly EfectoDefinicion[] | undefined, dados: Dados, muerte?: string): Cambio[] {
  if (!efectos || efectos.length === 0) return [];
  const marco = cima(t);
  const cantidad = marco?.cantidad;
  // "perder_seguidor" con "{sospechoso}" sin un seguidor de verdad (tu contramaestre): no hace nada.
  const sinFantasmas = efectos.filter(e => !(e.tipo === 'perder_seguidor' && e.seguidor === SOSPECHOSO_DEL_EVENTO && marco?.sospechoso?.id === undefined));
  const resueltos = sinFantasmas.map(e => resolverEfecto(conSeguidorEnEfecto(conCantidadEnEfecto(e, cantidad), marco), dados));
  const aplicado = aplicarEfectos(t.estado, resueltos, dados);
  t.estado = aplicado.estado;
  if (t.estado.mundo.finPartida && marco) {
    const texto = muerte ?? buscarEvento(t.eventos, marco.evento).muerte;
    t.estado = conCausaDeMuerte(t.estado, { tipo: 'evento', evento: marco.evento, ...(texto !== undefined ? { texto } : {}) });
  }
  t.cambios.push(...aplicado.cambios);
  // "No te cabe" (6-dic): el evento se parará para que lo cojas (haciendo sitio) o lo dejes.
  const sinSitio = aplicado.cambios.find(c => c.tipo === 'objeto_no_cabe');
  if (sinSitio && marco && !t.estado.mundo.finPartida) marco.objetoSinSitio = sinSitio.objeto;
  return aplicado.cambios;
}

/** "cantidad": "cantidad" / "-cantidad" → el número de la cantidad del evento (en positivo o en negativo). */
/**
 * "perder_seguidor" con "seguidor": "{seguidor}" → el tipo del seguidor que encontró el "siTiene" (E020).
 * "ganar_seguidor" con "{seguidor}" → el que se ofreció ("ofreceSeguidor"), con su tipo y su nombre (3-dic).
 */
function conSeguidorEnEfecto(efecto: EfectoDefinicion, huecos: Huecos | undefined): EfectoDefinicion {
  const tipoSeguidor = huecos?.tipoSeguidor;
  if (efecto.tipo === 'ganar_seguidor' && efecto.seguidor === SEGUIDOR_DEL_EVENTO) {
    if (tipoSeguidor === undefined) throw new Error('Motor de eventos: "ganar_seguidor" usa {seguidor}, pero ningún paso lo ha ofrecido ("ofreceSeguidor")');
    return { ...efecto, seguidor: tipoSeguidor, ...(huecos?.seguidor !== undefined ? { nombre: huecos.seguidor } : {}) };
  }
  if (efecto.tipo === 'perder_seguidor' && efecto.seguidor === SOSPECHOSO_DEL_EVENTO) {
    const sospechoso = huecos?.sospechoso;
    if (sospechoso?.id === undefined || sospechoso.tipo === undefined) throw new Error('Motor de eventos: "perder_seguidor" usa {sospechoso}, pero ningún paso lo ha elegido');
    return { ...efecto, seguidor: sospechoso.tipo, idSeguidor: sospechoso.id };
  }
  if (efecto.tipo !== 'perder_seguidor' || efecto.seguidor !== SEGUIDOR_DEL_EVENTO) return efecto;
  if (tipoSeguidor === undefined) throw new Error('Motor de eventos: "perder_seguidor" usa {seguidor}, pero ningún "siTiene" ha encontrado un seguidor');
  return { ...efecto, seguidor: tipoSeguidor };
}

function conCantidadEnEfecto(efecto: EfectoDefinicion, cantidad: number | undefined): EfectoDefinicion {
  if (!('cantidad' in efecto) || typeof efecto.cantidad !== 'string') return efecto;
  const signo = efecto.cantidad === CANTIDAD_DEL_EVENTO ? 1 : efecto.cantidad === `-${CANTIDAD_DEL_EVENTO}` ? -1 : 0;
  if (signo === 0) return efecto;
  if (cantidad === undefined) throw new Error('Motor de eventos: un efecto usa la cantidad del evento, pero ningún paso la ha tirado');
  return { ...efecto, cantidad: signo * cantidad } as EfectoDefinicion;
}

/**
 * Tira el dado de un encuentro: la fila que sale dice contra quién se lucha. Se guardan sus enemigos
 * en el marco (con la recompensa del encuentro si el pedido no trae otra) y su texto en la lectura.
 * El paso sigue esperando al jugador: ahora, "Luchar".
 */
function tirarEncuentro(t: Trabajo, encuentro: Encuentro, dados: Dados, opciones: { resultadoElegido?: number; resultadoTrucado?: number }): void {
  const elegido = opciones.resultadoElegido ?? opciones.resultadoTrucado;
  const rango = rangoDeTirada(encuentro.dado);
  if (elegido !== undefined && (!Number.isInteger(elegido) || elegido < rango.min || elegido > rango.max)) {
    throw new Error(`tirarDadosDelEvento: con "${encuentro.dado}" solo se puede elegir del ${rango.min} al ${rango.max}`);
  }

  const sacados = elegido !== undefined ? [elegido] : dados.tirar(encuentro.dado).dados;
  const total = sacados.reduce((a, b) => a + b, 0);
  const fila = filaDe(encuentro.filas, total);
  const marca = opciones.resultadoElegido !== undefined ? { elegida: true } : opciones.resultadoTrucado !== undefined ? { trucada: true } : {};

  const marco = cima(t);
  marco.enemigosDelEncuentro = fila.enemigos.map(
    (pedido): EnemigoPedido => (pedido.recompensa === undefined && encuentro.recompensaPorEnemigo ? { ...pedido, recompensa: encuentro.recompensaPorEnemigo } : { ...pedido }),
  );
  marco.lectura = { texto: fila.texto, cambios: [...(marco.lectura?.cambios ?? [])], tirada: { dados: sacados, modificador: 0, total, ...marca } };
}

/** Los resultados de la tirada del paso (o de su encuentro), para elegir con el amuleto del destino. */
/** ¿Tiene el jugador esa ventaja de tirada? (La navegación: sobrenombre o seguidor navegante.) */
function tieneVentaja(estado: Estado, ventaja: VentajaDeTirada): boolean {
  switch (ventaja) {
    case 'navegacion':
      return tieneNavegacion(estado.jugador);
  }
}

/**
 * Los dos dados del navegante (E009), como resultados para elegir: cada uno con la fila que le toca (con el
 * bonificador sumado). "numero" es el dado tal como salió. Si los dos son iguales, sale uno solo.
 */
function losDosResultados(estado: Estado, tirada: TiradaDeEvento, dos: readonly number[], eventos: readonly Evento[]): ResultadoPosible[] {
  const modificador = modificadorDeTirada(estado, tirada);
  return [...new Set(dos)].map(n => {
    const f = saltarFilasQueYaTiene(estado, tirada.filas, conDadoNatural(tirada.filas, filaDe(tirada.filas, n + modificador), n));
    const destino = f.evento ?? f.llamar;
    const titulo = destino !== undefined ? eventos.find(e => e.id === destino)?.titulo : undefined;
    return {
      numero: n,
      min: n,
      max: n,
      ...(f.texto !== undefined ? { texto: f.texto } : {}),
      ...(f.resumen !== undefined ? { resumen: f.resumen } : {}),
      ...(destino !== undefined ? { evento: { id: destino, ...(titulo !== undefined ? { titulo } : {}) } } : {}),
      ...(f.efectos !== undefined ? { efectos: f.efectos } : {}),
    };
  });
}

function resultadosPosibles(paso: Paso, eventos: readonly Evento[]): ResultadoPosible[] {
  if (paso.combate?.encuentro !== undefined) {
    return buscarEncuentro(paso.combate.encuentro).filas.map(f => ({ numero: f.min, min: f.min, max: f.max, texto: f.texto, enemigos: f.enemigos }));
  }
  return (paso.tirada?.filas ?? []).map(f => {
    const destino = f.evento ?? f.llamar;
    const titulo = destino !== undefined ? eventos.find(e => e.id === destino)?.titulo : undefined;
    return {
      numero: f.min,
      min: f.min,
      max: f.max,
      ...(f.texto !== undefined ? { texto: f.texto } : {}),
      ...(f.resumen !== undefined ? { resumen: f.resumen } : {}),
      ...(destino !== undefined ? { evento: { id: destino, ...(titulo !== undefined ? { titulo } : {}) } } : {}),
      ...(f.efectos !== undefined ? { efectos: f.efectos } : {}),
    };
  });
}

function buscarEncuentro(id: string): Encuentro {
  const encuentro = ENCUENTROS.find(e => e.id === id);
  if (!encuentro) throw new Error(`Motor de eventos: el encuentro "${id}" no existe`);
  return encuentro;
}

/** Gasta un uso de un objeto de evento (mano de mono, amuleto del destino). */
function gastarUso(t: Trabajo, idObjeto: string, dados: Dados): void {
  const posicion = t.estado.jugador.inventario.findIndex(o => o.id === idObjeto && (o.usosRestantes ?? 0) > 0);
  if (posicion === -1) throw new Error(`Motor de eventos: no llevas "${idObjeto}" (o no le quedan usos)`);
  const aplicado = aplicarEfectos(t.estado, [{ tipo: 'gastar_uso', posicion }], dados);
  t.estado = aplicado.estado;
  t.cambios.push(...aplicado.cambios);
}

/** Quita de una lista los eventos que no existen (a "pendientes") y los de una sola vez que ya ocurrieron. */
function filtrarEventos(t: Trabajo, ids: readonly string[]): string[] {
  const quedan: string[] = [];
  for (const id of ids) {
    if (!t.eventos.some(e => e.id === id)) {
      t.pendientes.push(id);
    } else if (!eventoYaOcurrido(t.estado, id, t.eventos) && !yaEnLaPilaDeUnaVez(t, id)) {
      quedan.push(id);
    }
  }
  return quedan;
}

/** Los eventos con "juntarRepetidos" que salen seguidos se quedan en uno, con cuántas veces (29-nov). */
function juntarRepetidos(t: Trabajo, ids: readonly string[]): { id: string; veces: number }[] {
  const juntos: { id: string; veces: number }[] = [];
  for (const id of ids) {
    const anterior = juntos[juntos.length - 1];
    if (anterior?.id === id && t.eventos.find(e => e.id === id)?.juntarRepetidos) anterior.veces++;
    else juntos.push({ id, veces: 1 });
  }
  return juntos;
}

/** Un evento de una sola vez que ya está en la pila esperando su turno tampoco se repite. */
function yaEnLaPilaDeUnaVez(t: Trabajo, id: string): boolean {
  const evento = t.eventos.find(e => e.id === id);
  return (evento?.unaVez === true || evento?.maxVeces !== undefined) && t.pila.some(m => m.evento === id);
}

function apilar(t: Trabajo, marco: MarcoEvento): void {
  if (t.pila.length >= PROFUNDIDAD_MAXIMA) {
    throw new Error(`Motor de eventos: más de ${PROFUNDIDAD_MAXIMA} eventos encadenados (¿un bucle entre eventos?)`);
  }
  t.pila.push(marco);
}

/** Mete la pila en el estado, apunta los dados y monta el resultado. */
function terminar(t: Trabajo, dados: Dados): ResultadoMotor {
  // Si la partida ha terminado (has muerto, has ganado), la pila se queda como estaba: la ventana
  // enseña lo que ha pasado y por qué has muerto (modo "muerte") hasta que el jugador pulsa "Ver el final".
  const pila = t.pila;
  const estado: Estado = { ...t.estado, mundo: { ...t.estado.mundo, pilaEventos: pila, estadoDados: dados.obtenerEstado() } };
  return { estado, cambios: t.cambios, pendientes: t.pendientes, terminado: pila.length === 0 || t.estado.mundo.finPartida !== null };
}

function hayAlgoQueLeer(lectura: Lectura | null): boolean {
  if (!lectura) return false;
  return (
    lectura.texto !== undefined ||
    lectura.cambios.length > 0 ||
    lectura.tirada !== undefined ||
    lectura.chequeo !== undefined ||
    lectura.combate !== undefined ||
    lectura.evitado === true
  );
}

/**
 * Qué opciones del paso se enseñan (sus números en el paso). Todas, menos "hacer sitio" cuando no
 * toca: solo sale con el grupo lleno, sin nada que prohíba nuevos seguidores y alguien despedible.
 */
function indicesVisibles(estado: Estado, opciones: readonly Opcion[], sorteadas?: readonly number[]): number[] {
  const tocaHacerSitio = grupoLleno(estado.jugador) && !estaProhibido(estado.jugador, 'nuevos_seguidores') && seguidoresDespedibles(estado.jugador).length > 0;
  // Con "opcionesAlAzar", solo las sorteadas y las de "siempre".
  return opciones.flatMap((o, i) => ((o.hacerSitio && !tocaHacerSitio) || (sorteadas !== undefined && !o.siempre && !sorteadas.includes(i)) ? [] : [i]));
}

function opcionVisible(estado: Estado, opcionOriginal: Opcion, eventos: readonly Evento[], huecos: Huecos | undefined): OpcionVisible {
  const opcion = { ...opcionOriginal, texto: conHuecos(opcionOriginal.texto, huecos) ?? opcionOriginal.texto };
  const sinObjeto = opcion.requiere?.sinObjeto;
  if (sinObjeto !== undefined && estado.jugador.inventario.some(o => o.id === sinObjeto)) {
    return { texto: opcion.texto, disponible: false, motivo: 'ya_lo_tienes' };
  }
  const oro = opcion.requiere?.oro;
  if (oro !== undefined) {
    const necesario = oro === CANTIDAD_DEL_EVENTO ? (huecos?.cantidad ?? 0) : oro;
    if (estado.jugador.oro < necesario) return { texto: opcion.texto, disponible: false, motivo: 'sin_oro' };
  }
  const sinCondicion = opcion.requiere?.sinCondicion;
  if (sinCondicion !== undefined && tieneCondicion(estado.jugador, sinCondicion)) return { texto: opcion.texto, disponible: false, motivo: 'ya_lo_tienes' };
  const cabe = opcion.requiere?.cabeObjeto;
  if (cabe !== undefined && !cabeObjeto(estado.jugador, cabe)) return { texto: opcion.texto, disponible: false, motivo: 'no_cabe' };
  const conCategoria = opcion.requiere?.conCategoria;
  if (conCategoria !== undefined && !estado.jugador.condiciones.some(c => CONDICIONES.find(x => x.id === c.id)?.categoria === conCategoria)) {
    return { texto: opcion.texto, disponible: false, motivo: conCategoria === 'maldicion' ? 'sin_maldicion' : 'falta_condicion' };
  }
  const conCondicion = opcion.requiere?.conCondicion;
  if (conCondicion !== undefined && !tieneCondicion(estado.jugador, conCondicion)) return { texto: opcion.texto, disponible: false, motivo: 'falta_condicion' };
  const comida = opcion.requiere?.comida;
  if (comida !== undefined && estado.jugador.comida < comida) return { texto: opcion.texto, disponible: false, motivo: 'sin_comida' };
  const noLleno = opcion.requiere?.noLleno;
  if (noLleno === 'tripulacion' && estado.jugador.tripulacion >= tripulacionMaxActual(estado.jugador)) {
    return { texto: opcion.texto, disponible: false, motivo: 'tripulacion_completa' };
  }
  if (noLleno === 'comida' && estado.jugador.comida >= AJUSTES.comidaMaxima) {
    return { texto: opcion.texto, disponible: false, motivo: 'comida_llena' };
  }
  const famaMaxima = opcion.requiere?.famaMaxima;
  if (famaMaxima !== undefined && estado.jugador.fama > famaMaxima) return { texto: opcion.texto, disponible: false, motivo: 'demasiada_fama' };
  const puedeSubir = opcion.requiere?.puedeSubir;
  if (puedeSubir !== undefined) {
    const actual = puedeSubir === 'fuerza' ? fuerzaActual(estado.jugador) : ingenioActual(estado.jugador);
    if (actual >= AJUSTES.caracteristicaMaxima) return { texto: opcion.texto, disponible: false, motivo: 'al_maximo' };
  }
  if (opcion.requiere?.puedeGanarSeguidor) {
    if (estaProhibido(estado.jugador, 'nuevos_seguidores')) return { texto: opcion.texto, disponible: false, motivo: 'prohibido' };
    if (grupoLleno(estado.jugador)) return { texto: opcion.texto, disponible: false, motivo: 'grupo_lleno' };
  }
  const destino = opcion.evento ?? opcion.llamar;
  if (destino !== undefined && eventoYaOcurrido(estado, destino, eventos)) {
    return { texto: opcion.texto, disponible: false, motivo: 'ya_ocurrio' };
  }
  return { texto: opcion.texto, disponible: true };
}

function llevaAEventoYaOcurrido(t: Trabajo, fila: FilaDeEvento): boolean {
  const destino = fila.evento ?? fila.llamar;
  return destino !== undefined && eventoYaOcurrido(t.estado, destino, t.eventos);
}

/** La fila que corresponde a un total; si se sale por arriba o por abajo, la última o la primera. */
function filaDe<F extends { min: number; max: number }>(filas: readonly F[], total: number): F {
  const ordenadas = [...filas].sort((a, b) => a.min - b.min);
  if (total < ordenadas[0].min) return ordenadas[0];
  const ultima = ordenadas[ordenadas.length - 1];
  if (total > ultima.max) return ultima;
  const fila = ordenadas.find(f => total >= f.min && total <= f.max);
  if (!fila) throw new Error(`Motor de eventos: ninguna fila para el ${total} (¿un hueco en la tirada?)`);
  return fila;
}

function usosDe(estado: Estado, idObjeto: string): number {
  return estado.jugador.inventario.filter(o => o.id === idObjeto).reduce((suma, o) => suma + (o.usosRestantes ?? 0), 0);
}

function cima(t: Trabajo): MarcoEvento {
  return t.pila[t.pila.length - 1];
}

function pasoActual(t: Trabajo): Paso {
  const marco = cima(t);
  return pasoDe(buscarEvento(t.eventos, marco.evento), marco.paso);
}

function buscarEvento(eventos: readonly Evento[], id: string): Evento {
  const evento = eventos.find(e => e.id === id);
  if (!evento) throw new Error(`Motor de eventos: el evento "${id}" no existe`);
  return evento;
}

function pasoDe(evento: Evento, nombre: string): Paso {
  const paso = evento.pasos[nombre];
  if (!paso) throw new Error(`Motor de eventos: el evento "${evento.id}" no tiene el paso "${nombre}"`);
  return paso;
}

function comprobarQueSigueLaPartida(estado: Estado, quien: string): void {
  if (estado.mundo.finPartida) throw new Error(`${quien}: la partida ya ha terminado`);
}

// ---------------------------------------------------------------------------
// Para los locales (core/eventos/local-taberna.ts), que son parte del motor pero viven en su archivo.
// No usar desde fuera de core/eventos/.
// ---------------------------------------------------------------------------

export type { Trabajo as TrabajoDelMotor };
export { avanzar as avanzarElMotor, cima as cimaDeLaPila, salirDelLocal, terminar as terminarElTrabajo, trabajoEsperando };
