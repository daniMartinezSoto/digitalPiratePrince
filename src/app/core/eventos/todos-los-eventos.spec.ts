import { AJUSTES } from '../ajustes/ajustes';
import { fuerzaActual, ingenioActual, vidaMaxActual } from '../condiciones/consultas';
import { Dados } from '../dados/dados';
import { ponerTrampaOculta, quitarTrampaOculta } from '../dados/trampa-oculta';
import type { Estado } from '../estado/estado';
import type { Seguidor } from '../estado/seguidor';
import { guardarPartida } from '../guardado/guardar-partida';
import { leerPartida } from '../guardado/leer-partida';
import { crearPartida } from '../partida/crear-partida';
import { EVENTOS, existeEvento } from './cargar-eventos';
import { seguidoresDespedibles } from '../seguidores/consultas';
import {
  apostarEnLaTaberna,
  contratarEnLaTaberna,
  elegirEnLaTaberna,
  hacerEnLaTaberna,
  levantarseEnLaTaberna,
  plantarseEnLaTaberna,
  rechazarEnLaTaberna,
  salirDeLaTaberna,
} from './local-taberna';
import { comprarEnLaTienda, salirDeLaTienda, venderEnLaTienda } from './local-tienda';
import {
  cerrarCombateDelEvento,
  cogerObjetoDelEvento,
  dejarObjetoDelEvento,
  continuarEvento,
  elegirOpcion,
  empezarCombateDelEvento,
  evitarEvento,
  elegirDireccionDelEvento,
  hacerChequeo,
  lanzarEventos,
  seguirConElEvento,
  tirarDadosDelEvento,
  usarAmuletoDelDestino,
  vistaDelEvento,
  type ResultadoMotor,
} from './motor';

// ═══════════════════════════════════════════════════════════════════════════════════════════════
// TODOS LOS EVENTOS, PROBADOS SOLOS (Sprint 10, paso 8; pedido por el autor el 23-nov).
//
// No hay que escribir nada por cada evento: este test coge la lista de eventos (cargar-eventos.ts) y
// juega cada uno muchas veces, eligiendo al azar en cada botón (cada opción, cada fila de cada tirada,
// éxito y fallo en cada chequeo, ganar / huir / perder en cada combate), en distintas situaciones
// (a bordo, en un puerto o en otro sitio; con mucho oro o sin nada; con la vida llena o con 1; con la
// mano de mono, el amuleto del destino, la lira de las sirenas y un barbero-cirujano, o sin ellos). Siempre con las mismas semillas: si falla, falla
// siempre igual.
//
// En cada paso comprueba que:
//   - el evento siempre espera algo que se puede pulsar, y termina (nunca se atasca ni da vueltas);
//   - las opciones desactivadas de verdad no se pueden elegir;
//   - guardar y leer a mitad del evento deja la partida idéntica (y se sigue jugando con lo leído);
//   - vida, oro, comida, tripulación, fuerza e ingenio no se salen de sus topes;
//   - los eventos pendientes son solo los que aún no existen;
//   - al morir, siempre se sabe por qué.
// Y al final, que todos los pasos de todos los eventos se han jugado alguna vez (si no, o hay un paso al
// que no se llega, o hace falta otra situación aquí abajo).
//
// Lo que NO comprueba es que el evento haga lo que dice el libro (que el soborno sea 1d6×5): para eso
// están los tests escritos a mano de cada evento (deseo, guardia, borracho...).
// ═══════════════════════════════════════════════════════════════════════════════════════════════

type Donde = 'barco' | 'puerto' | 'otro';

interface Situacion {
  donde: Donde;
  oro: number;
  vidaUno: boolean;
  objetos: boolean; // la mano de mono, el amuleto del destino, la lira, un barbero-cirujano (la pandemia, E020) y un cartógrafo (perdidos, E013), el mal, el amuleto maldito (el barco fantasma, E008) y la patente de corso (la fragata, E008)
  //                    a bordo y el escorbuto ya puestos (si te vuelven a salir, empeoran: E018, E033)
}

const SITUACIONES: Situacion[] = (['barco', 'puerto', 'otro'] as Donde[]).flatMap(donde =>
  [0, 500].flatMap(oro => [false, true].flatMap(vidaUno => [false, true].map(objetos => ({ donde, oro, vidaUno, objetos })))),
);
const PARTIDAS_POR_SITUACION = 12;
// Eventos con muchos caminos sorteados (23-dic: la subasta, E084, con dos lotes de quince), que necesitan más partidas para
// pasar por todos sus pasos.
const PARTIDAS_EXTRA: Record<string, number> = { subasta_secreta: 4 };
const PASOS_MAXIMOS = 300;

const BARBERO: Seguidor = {
  id: 'barbero_cirujano_1', tipo: 'barbero_cirujano', nombre: 'Tomás', ataque: 1, resistencia: 10, resistenciaMaxima: 10, habilidades: ['cirujano'],
};
// El cartógrafo (2-dic): en "perdidos" (E013) te salva por su nombre.
const CARTOGRAFO: Seguidor = {
  id: 'cartografo_1', tipo: 'cartografo', nombre: 'Mercator', ataque: 1, resistencia: 8, resistenciaMaxima: 8, habilidades: ['cartografia'],
};

// El diplomático (18-dic): negocia el soborno del guardia (E057). Va en la mitad de las partidas: con objetos, en lugar del
// cartógrafo (con patente de corso); sin objetos y con oro, él solo (sin patente).
const DIPLOMATICO: Seguidor = {
  id: 'diplomatico_1', tipo: 'diplomatico', nombre: 'Don Cosme', ataque: 1, resistencia: 8, resistenciaMaxima: 8, habilidades: ['diplomacia'],
};

// Un viejo pirata (18-dic): habla por ti ante los piratas de una guarida hostil (E038). Sin objetos ni oro, en la mitad.
const PIRATA: Seguidor = {
  id: 'pirata_anciano_1', tipo: 'pirata_anciano', nombre: 'Barbacana', ataque: 1, resistencia: 8, resistenciaMaxima: 8, habilidades: [],
};

function estadoEn(s: Situacion, semilla: number): Estado {
  const { estado } = crearPartida(semilla, 'Prueba');
  // La partida de prueba empieza en 6,0 (jungla); 6,2 es La Habana (puerto).
  const posicion = s.donde === 'barco' ? { ...estado.mundo.posicionBarco } : s.donde === 'puerto' ? { col: 6, fila: 2 } : estado.mundo.posicion;
  return {
    ...estado,
    jugador: {
      ...estado.jugador,
      oro: s.oro,
      vida: s.vidaUno ? 1 : estado.jugador.vida,
      // Con objetos, tripulación a 20: hueco para comprar los 3 lotes de esclavos (E082, 30-nov).
      tripulacion: s.objetos ? 20 : estado.jugador.tripulacion,
      // Con objetos, 18 de comida: para poder aceptar el trueque de la aldea (7-dic: piden 15-20).
      comida: s.objetos ? 18 : estado.jugador.comida,
      inventario: s.objetos ? [{ id: 'mano_de_mono', usosRestantes: 3 }, { id: 'amuleto_del_destino', usosRestantes: 1 }, { id: 'lira_de_las_sirenas' }, ...(semilla % 3 === 0 ? [{ id: 'bigote_falso' }] : [])] : [],
      seguidores: s.objetos ? [BARBERO, semilla % 2 === 0 ? DIPLOMATICO : CARTOGRAFO] : semilla % 2 === 0 ? [s.oro > 0 ? DIPLOMATICO : PIRATA] : [],
      // Distintas famas (18-dic): la guarida pirata hostil (E038) te trata según la tuya.
      fama: [0, 0, 0, 4, 0, 0, 0, 9][semilla % 8],
      condiciones: s.objetos ? [...estado.jugador.condiciones, { id: 'el_mal' }, { id: 'escorbuto' }, { id: 'amuleto_maldito', partes: ['carisma', 'manos_torpes'] }, { id: 'patente_de_corso' }, { id: 'invitado_por_la_hija' }] : estado.jugador.condiciones,
    },
    // Con objetos, también la hazaña del paso rocoso ya hecha (E012, 3-dic: su otra elección).
    // Con objetos, la hija del gobernador de aquí ya enamorada (E044, 14-dic: la próxima vez quiere escaparse contigo).
    mundo: {
      ...estado.mundo, fase: 'accion', posicion,
      banderas: s.objetos ? { ...estado.mundo.banderas, hazana_en_las_rocas: true, ...(semilla % 3 === 1 ? { escarmiento_del_cabecilla: true } : {}), ...(semilla % 2 === 0 ? { escapo_sin_ayuda: true, motin_en_la_carcel: true } : {}) } : semilla % 4 === 0 ? { ...estado.mundo.banderas, motin_en_la_carcel: true } : estado.mundo.banderas,
      marcas: s.objetos ? [...estado.mundo.marcas, { ...posicion, tipo: 'hija_enamorada' }] : estado.mundo.marcas,
    },
  };
}

/** Lo que tiene que cumplirse siempre, después de cada botón. */
function comprobar(estado: Estado, donde: string): Estado {
  const j = estado.jugador;
  const fallos: string[] = [];
  if (j.vida < 0 || j.vida > vidaMaxActual(j)) fallos.push(`vida ${j.vida} fuera de 0-${vidaMaxActual(j)}`);
  if (j.oro < 0) fallos.push(`oro ${j.oro}`);
  if (j.comida < 0 || j.comida > AJUSTES.comidaMaxima) fallos.push(`comida ${j.comida}`);
  if (j.tripulacion < 0) fallos.push(`tripulación ${j.tripulacion}`);
  if (fuerzaActual(j) > AJUSTES.caracteristicaMaxima) fallos.push(`fuerza ${fuerzaActual(j)}`);
  if (ingenioActual(j) > AJUSTES.caracteristicaMaxima) fallos.push(`ingenio ${ingenioActual(j)}`);
  if (fallos.length) throw new Error(`${donde}: ${fallos.join(', ')}`);

  // Guardar y leer a mitad del evento: idéntico. Se sigue con lo leído.
  const leido = leerPartida(guardarPartida(estado));
  if (!leido.ok) throw new Error(`${donde}: no se puede leer lo guardado (${leido.motivo})`);
  expect(leido.estado, `${donde}: guardar y leer cambia la partida`).toEqual(estado);
  return leido.estado;
}

/** Simula cómo acaba el combate en curso (el combate en sí se prueba en sus propios tests). */
function acabarCombate(estado: Estado, azar: Dados): Estado {
  const naval = estado.mundo.combateNaval;
  if (naval) {
    const resultado = azar.entero(0, 1) === 0 ? 'victoria' : 'huida';
    return { ...estado, mundo: { ...estado.mundo, combateNaval: { ...naval, resultado, resistencia: resultado === 'victoria' ? 0 : naval.resistencia } } };
  }
  const combate = estado.mundo.combate!;
  const posibles: ('victoria' | 'huida' | 'derrota')[] = ['victoria'];
  if (combate.puedeHuir) posibles.push('huida');
  if (combate.noMortal) posibles.push('derrota'); // perder sin morir: te quedas con 1 PV
  const resultado = posibles[azar.entero(0, posibles.length - 1)];
  return {
    ...estado,
    jugador: resultado === 'derrota' ? { ...estado.jugador, vida: 1 } : estado.jugador,
    mundo: {
      ...estado.mundo,
      combate: { ...combate, resultado, enemigos: resultado === 'victoria' ? combate.enemigos.map(e => ({ ...e, resistencia: 0 })) : combate.enemigos },
    },
  };
}

/** Pulsa un botón al azar de los que ofrece la ventana. */
function pulsarAlAzar(estado: Estado, dados: Dados, azar: Dados, donde: string): ResultadoMotor {
  const vista = vistaDelEvento(estado);
  if (!vista) throw new Error(`${donde}: hay un evento en la pila pero la ventana no enseña nada`);

  switch (vista.modo) {
    case 'empezar':
      return azar.entero(1, 4) === 1 ? evitarEvento(estado, dados) : seguirConElEvento(estado, dados);

    case 'opciones': {
      const opciones = vista.opciones!;
      opciones.forEach((o, i) => {
        if (!o.disponible) expect(() => elegirOpcion(estado, i, dados), `${donde}: la opción desactivada «${o.texto}» se puede elegir`).toThrow();
      });
      const disponibles = opciones.flatMap((o, i) => (o.disponible ? [i] : []));
      if (disponibles.length === 0) throw new Error(`${donde}: ninguna opción se puede elegir (el evento se atasca)`);
      return elegirOpcion(estado, disponibles[azar.entero(0, disponibles.length - 1)], dados);
    }

    case 'tirada': {
      const t = vista.tirada!;
      if (t.puedeElegir && azar.entero(1, 3) === 1) return usarAmuletoDelDestino(estado, dados);
      return tirarDadosDelEvento(estado, dados, { resultadoTrucado: azar.entero(t.minimo, t.maximo) });
    }

    case 'elegir_resultado': {
      const resultados = vista.resultados!;
      if (resultados.length === 0) throw new Error(`${donde}: el amuleto no ofrece ningún resultado`);
      return tirarDadosDelEvento(estado, dados, { resultadoElegido: resultados[azar.entero(0, resultados.length - 1)].numero });
    }

    case 'elegir_direccion': {
      const direcciones = vista.direcciones!;
      return elegirDireccionDelEvento(estado, direcciones.length === 0 ? null : direcciones[azar.entero(0, direcciones.length - 1)].direccion, dados);
    }

    case 'chequeo':
      return hacerChequeo(estado, dados, { dadoTrucado: azar.entero(1, 6) });

    case 'combate':
    case 'combate_naval': {
      const empezado = empezarCombateDelEvento(estado, dados);
      if (!empezado.estado.mundo.combate && !empezado.estado.mundo.combateNaval) throw new Error(`${donde}: «Luchar» no empieza ningún combate`);
      return cerrarCombateDelEvento(acabarCombate(empezado.estado, azar), dados);
    }

    case 'en_combate':
      return cerrarCombateDelEvento(acabarCombate(estado, azar), dados);

    case 'continuar':
      return continuarEvento(estado, dados);

    case 'objeto_sin_sitio': {
      // "No te cabe" (6-dic): sin sitio, "Cogerlo" no se puede; se deja estar (o se coge si ya cabe).
      const { faltan } = vista.objetoSinSitio!;
      if (faltan > 0) {
        expect(() => cogerObjetoDelEvento(estado, dados), `${donde}: «Cogerlo» funciona sin sitio`).toThrow();
        return dejarObjetoDelEvento(estado, dados);
      }
      return azar.entero(0, 1) === 0 ? cogerObjetoDelEvento(estado, dados) : dejarObjetoDelEvento(estado, dados);
    }

    case 'local':
      return pulsarEnLaTabernaAlAzar(estado, vista, dados, azar, donde);

    case 'muerte':
      throw new Error(`${donde}: la partida ya ha terminado`);
  }
}

/** Dentro de la taberna (30-nov): la mesa de cartas, el seguidor que espera o una de las 5 cosas (o salir). */
function pulsarEnLaTabernaAlAzar(estado: Estado, vista: NonNullable<ReturnType<typeof vistaDelEvento>>, dados: Dados, azar: Dados, donde: string): ResultadoMotor {
  const local = vista.local;
  if (!local) throw new Error(`${donde}: modo "local" sin local`);
  if (local.tipo === 'tienda') {
    // Una tienda (30-nov): comprar algo al azar de lo que se puede, vender algo, o salir.
    const compras = local.articulos.flatMap(a =>
      a.lotes ? a.lotes.filter(l => l.disponible).map(l => () => comprarEnLaTienda(estado, a.indice, dados, l.lote)) : a.disponible ? [() => comprarEnLaTienda(estado, a.indice, dados)] : [],
    );
    local.articulos.filter(a => !a.disponible && !a.lotes).forEach(a => {
      expect(() => comprarEnLaTienda(estado, a.indice, dados), `${donde}: el artículo ${a.indice} desactivado se puede comprar`).toThrow();
    });
    const ventas = local.ventas.filter(v => v.disponible).map(v => () => venderEnLaTienda(estado, v.posicion, dados));
    const botones = [...compras, ...ventas];
    if (botones.length === 0 || azar.entero(1, 4) === 1) return salirDeLaTienda(estado, dados);
    return botones[azar.entero(0, botones.length - 1)]();
  }
  const apuestas = local.apuestas.filter(b => b.disponible);
  const unaApuesta = () => apuestas[azar.entero(0, apuestas.length - 1)].apuesta;

  if (local.mesa) {
    const mano = local.mesa.mano;
    if (mano) {
      if (mano.aciertos > 0 && azar.entero(1, 3) === 1) return plantarseEnLaTaberna(estado, dados);
      return elegirEnLaTaberna(estado, azar.entero(0, 1) === 0 ? 'mayor' : 'menor', dados);
    }
    if (apuestas.length > 0 && azar.entero(1, 2) === 1) return apostarEnLaTaberna(estado, unaApuesta(), dados);
    return levantarseEnLaTaberna(estado, dados);
  }
  if (local.seguidor) {
    if (!local.seguidor.disponible || azar.entero(1, 3) === 1) return rechazarEnLaTaberna(estado, dados);
    const despedibles = seguidoresDespedibles(estado.jugador);
    if (local.seguidor.hayQueDespedir) {
      return despedibles.length > 0 ? contratarEnLaTaberna(estado, dados, despedibles[azar.entero(0, despedibles.length - 1)].id) : rechazarEnLaTaberna(estado, dados);
    }
    return contratarEnLaTaberna(estado, dados);
  }
  local.actividades.forEach(a => {
    if (!a.disponible) expect(() => hacerEnLaTaberna(estado, a.actividad, dados, 10), `${donde}: «${a.actividad}» desactivada se puede hacer`).toThrow();
  });
  const disponibles = local.actividades.filter(a => a.disponible);
  if (disponibles.length === 0 || azar.entero(1, 6) === 1) return salirDeLaTaberna(estado, dados);
  const elegida = disponibles[azar.entero(0, disponibles.length - 1)].actividad;
  return hacerEnLaTaberna(estado, elegida, dados, elegida === 'pulso' ? unaApuesta() : undefined);
}

/** Juega un evento entero al azar. Devuelve los pasos por los que ha pasado ("evento › paso"). */
function jugarUnaVez(id: string, situacion: Situacion, semilla: number): Set<string> {
  const donde = `${id} (${situacion.donde}, ${situacion.oro} de oro, vida ${situacion.vidaUno ? '1' : 'llena'}${situacion.objetos ? ', con objetos' : ''}, semilla ${semilla})`;
  const dados = new Dados(semilla);
  const azar = new Dados(semilla * 7919 + 1);
  const pasos = new Set<string>();
  const apuntar = (estado: Estado) => estado.mundo.pilaEventos.forEach(m => pasos.add(`${m.evento} › ${m.paso}`));

  // Las tiradas OCULTAS también salen por igual (29-nov): sin esto, el barco fantasma (un 2 en 2d6)
  // saldría 1 vez de cada 36 y sus pasos casi nunca se jugarían. Si el número no cabe en el dado
  // (un 9 en 1d6), esa tirada la deciden los dados de verdad.
  const conOcultasAlAzar = (boton: () => ResultadoMotor): ResultadoMotor => {
    ponerTrampaOculta(dados, azar.entero(1, 12));
    try {
      return boton();
    } finally {
      quitarTrampaOculta(dados);
    }
  };

  let r = conOcultasAlAzar(() => lanzarEventos(estadoEn(situacion, semilla), [id], dados));
  for (let paso = 0; ; paso++) {
    const estado = comprobar(r.estado, `${donde}, botón ${paso}`);
    apuntar(estado);
    for (const pendiente of r.pendientes) {
      if (existeEvento(pendiente)) throw new Error(`${donde}: "${pendiente}" sale como pendiente, pero ese evento ya existe`);
    }

    if (estado.mundo.finPartida) {
      expect(vistaDelEvento(estado)?.modo ?? 'muerte', `${donde}: al morir la ventana no enseña la muerte`).toBe('muerte');
      if (estado.mundo.finPartida.resultado === 'derrota') {
        expect(estado.mundo.finPartida.causa, `${donde}: has muerto y no se sabe por qué`).toBeDefined();
      }
      return pasos;
    }
    if (estado.mundo.pilaEventos.length === 0) {
      expect(r.terminado, `${donde}: la pila está vacía pero el motor no dice "terminado"`).toBe(true);
      return pasos;
    }
    expect(r.terminado, `${donde}: el motor dice "terminado" con eventos en la pila`).toBe(false);
    if (paso >= PASOS_MAXIMOS) throw new Error(`${donde}: tras ${PASOS_MAXIMOS} botones el evento no termina (¿un bucle?)`);

    r = conOcultasAlAzar(() => pulsarAlAzar(estado, dados, azar, `${donde}, botón ${paso}`));
  }
}

describe('todos los eventos, probados solos', () => {
  const vistos = new Set<string>();

  for (const evento of EVENTOS) {
    it(`${evento.id} (${evento.titulo}): termina siempre, sin romper nada, en todas las situaciones`, () => {
      let semilla = 1;
      for (const situacion of SITUACIONES) {
        for (let i = 0; i < PARTIDAS_POR_SITUACION * (PARTIDAS_EXTRA[evento.id] ?? 1); i++) {
          jugarUnaVez(evento.id, situacion, semilla++).forEach(p => vistos.add(p));
        }
      }
    });
  }

  it('todos los pasos de todos los eventos se han jugado alguna vez', () => {
    // Un paso que solo decide por dónde seguir ("siTiene", "segun" o una tirada oculta, sin nada que pulsar) no se queda nunca
    // esperando, así que no se le ve en la pila: cuenta como jugado si se ha llegado a alguno de sus pasos
    // de destino (29-nov: la fragata de E008, según lleves o no la patente de corso).
    const deDestinos = (e: (typeof EVENTOS)[number], nombre: string): string[] => {
      const paso = e.pasos[nombre];
      // Las tiradas ocultas tampoco esperan: se tiran solas (si es neutral u hostil, el barco pirata).
      // Tampoco una "alEntrar" sin amuleto del destino (18-dic: el regateo del diplomático, E057; su test a mano lo juega).
      // Y cualquier "alEntrar" (23-dic: las pujas de la subasta, E084): sin el amuleto se tira sola.
      if (paso.tirada?.oculta || paso.tirada?.alEntrar) return paso.tirada.filas.flatMap(f => (f.paso ? [`${e.id} › ${f.paso}`] : []));
      // Igual el chequeo "alEntrar" que sigue a otro paso sin pausa (10-dic: ganarse a los nativos amistosos, E055,
      // y a la tienda): se tira solo y no se ve en la pila; su test a mano (nativos-amistosos.spec.ts) lo juega.
      if (paso.chequeo?.alEntrar) return [paso.chequeo.exito, paso.chequeo.fallo].flatMap(r => (r?.paso ? [`${e.id} › ${r.paso}`] : []));
      if (paso.opciones || paso.tirada || paso.chequeo || paso.combate || paso.combateNaval) return [];
      // Un paso que solo lleva texto y sigue por "paso" tampoco espera (14-dic: el consuelo de la hija del gobernador, E044).
      const ramas = [paso, paso.siTiene?.si, paso.siTiene?.no, paso.segun?.barco, paso.segun?.puerto, paso.segun?.otro];
      return ramas.flatMap(r => (r?.paso ? [`${e.id} › ${r.paso}`] : []));
    };
    // Y si el destino tampoco espera (7-dic: dos "siTiene" seguidos en el mapa misterioso), se sigue la cadena.
    const jugado = (e: (typeof EVENTOS)[number], nombre: string, camino: string[] = []): boolean =>
      vistos.has(`${e.id} › ${nombre}`) ||
      (!camino.includes(nombre) && deDestinos(e, nombre).some(d => jugado(e, d.split(' › ')[1], [...camino, nombre])));
    const sinJugar = EVENTOS.flatMap(e =>
      Object.keys(e.pasos)
        .filter(p => !jugado(e, p))
        .map(p => `${e.id} › ${p}`),
    );
    expect(sinJugar, 'pasos a los que nunca se ha llegado (¿inalcanzables, o falta una situación en este test?)').toEqual([]);
  });
});
