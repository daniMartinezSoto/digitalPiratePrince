import { aplicarFilaDeBuscarInformacion } from '../acciones/buscar-informacion';
import { adivinar, empezarMano, fijarProximaCarta, nuevaMesaDeCartas, plantarse } from '../cartas/mayor-o-menor';
import { seguidorQueSeOfrece, unirSeguidorPagando } from '../contratar/contratar';
import type { Dados } from '../dados/dados';
import { aplicarEfectos } from '../efectos/aplicar-efectos';
import type { Estado } from '../estado/estado';
import type { EleccionMayorOMenor } from '../estado/mundo';
import type { ActividadDeTaberna, MarcoEvento, TabernaEnCurso } from '../estado/pila-eventos';
import { cantidadApostada, type Apuesta } from '../guarida/apuestas';
import { pulsoContraUnRival } from '../guarida/pulso';
import { motivoEnLaTaberna } from '../locales/taberna';
import { calcularModificador } from '../modificadores/calcular-modificador';
import { obtenerTabla } from '../tablas/rangos/cargar-tablas';
import { resolverTabla } from '../tablas/rangos/resolver-tabla';
import type { ResultadoTabla } from '../tablas/rangos/resultado-tabla';
import { EVENTOS } from './cargar-eventos';
import type { Evento } from './evento';
import { avanzarElMotor, cimaDeLaPila, salirDelLocal, trabajoEsperando, type ResultadoMotor, type TrabajoDelMotor } from './motor';

// LA TABERNA CLANDESTINA (E081, 30-nov): los botones de dentro. La taberna es un paso de evento
// ("local": "taberna"), así que todo va por el motor: mientras se está dentro, el evento sigue en marcha,
// se guarda a mitad, y lo que salga dentro (beber y bailar, un evento de buscar información, el cartógrafo)
// se juega encima y vuelve aquí. Lo que se puede hacer y por qué no: core/locales/taberna.ts.
// Las reglas de cada cosa son las de siempre (las mismas funciones que la guarida y el puerto):
//   cartas → core/cartas/mayor-o-menor.ts · pulso → pulsoContraUnRival · contratar → seguidorQueSeOfrece y
//   unirSeguidorPagando · información → la tabla del puerto y aplicarFilaDeBuscarInformacion.

const EVENTO_BEBER_Y_BAILAR = 'beber_y_bailar';
const EVENTO_TABERNA = 'taberna_clandestina';
const TIRADAS_MAXIMAS_DE_INFORMACION = 20;

/** Hace una de las 5 cosas de la taberna. "apuesta" solo hace falta para el pulso. */
export function hacerEnLaTaberna(
  estado: Estado,
  actividad: ActividadDeTaberna,
  dados: Dados,
  apuesta?: Apuesta,
  eventos: readonly Evento[] = EVENTOS,
): ResultadoMotor {
  const { t, marco, local } = enLaTaberna(estado, eventos, 'hacerEnLaTaberna');
  sinNadaAMedias(local, 'hacerEnLaTaberna');
  const motivo = motivoEnLaTaberna(t.estado, local, actividad);
  if (motivo) throw new Error(`hacerEnLaTaberna: no se puede "${actividad}" (${motivo})`);
  local.hechas.push(actividad);

  switch (actividad) {
    case 'cartas':
      local.mesa = nuevaMesaDeCartas(dados);
      marco.lectura = null;
      break;
    case 'pulso': {
      if (apuesta === undefined) throw new Error('hacerEnLaTaberna: el pulso necesita una apuesta');
      const apostado = cantidadApostada(t.estado, apuesta, 'hacerEnLaTaberna');
      const jugado = pulsoContraUnRival(t.estado, apostado, dados);
      t.estado = jugado.estado;
      t.cambios.push(...jugado.cambios);
      marco.lectura = {
        cambios: jugado.cambios,
        chequeo: jugado.chequeo,
        local: { actividad: 'pulso', rival: jugado.rival, dadoRival: jugado.dadoRival, apostado, gana: jugado.chequeo.superado },
      };
      break;
    }
    case 'contratar': {
      const { tirada, oferta } = seguidorQueSeOfrece(t.estado, dados);
      if (oferta) local.seguidor = oferta;
      marco.lectura = {
        cambios: [],
        tirada: paraEnsenar(tirada),
        local: oferta ? { actividad: 'contratar', ...oferta } : { actividad: 'contratar', ...(tirada.evento ? { evento: tirada.evento } : {}) },
      };
      // El cartógrafo es un evento: se juega encima y se vuelve a la taberna.
      if (!oferta && tirada.evento) marco.siguiente = { tipo: 'llamar', eventos: [tirada.evento], despues: { tipo: 'repetir' } };
      break;
    }
    case 'informacion': {
      const modificador = calcularModificador(t.estado.jugador, 'buscar_info_puerto');
      let tirada = resolverTabla(obtenerTabla('buscar_informacion'), modificador, dados);
      // Si sale la taberna clandestina, se vuelve a tirar: ya estás en ella. Igual con cualquier evento que ya esté
      // en marcha (14-dic: el alguacil que te lleva ante el gobernador, si has llegado aquí desde su palacio).
      const enMarcha = (id: string | undefined) => id === EVENTO_TABERNA || (id !== undefined && t.pila.some(m => m.evento === id));
      for (let i = 0; enMarcha(tirada.evento) && i < TIRADAS_MAXIMAS_DE_INFORMACION; i++) {
        tirada = resolverTabla(obtenerTabla('buscar_informacion'), modificador, dados);
      }
      const fila = aplicarFilaDeBuscarInformacion(t.estado, tirada, t.estado.mundo.posicion, dados);
      t.estado = fila.estado;
      t.cambios.push(...fila.cambios);
      marco.lectura = { ...(fila.texto ? { texto: fila.texto } : {}), cambios: fila.cambios, tirada: paraEnsenar(tirada), local: { actividad: 'informacion' } };
      if (tirada.evento && tirada.evento !== EVENTO_TABERNA) marco.siguiente = { tipo: 'llamar', eventos: [tirada.evento], despues: { tipo: 'repetir' } };
      break;
    }
    case 'beber':
      local.bebido = true;
      marco.lectura = null;
      marco.siguiente = { tipo: 'llamar', eventos: [EVENTO_BEBER_Y_BAILAR], despues: { tipo: 'repetir' } };
      break;
  }
  return avanzarElMotor(t, dados);
}

// --- La mesa de cartas de la taberna (las mismas reglas que en la guarida) ---

/** Apuesta y empieza una mano de Mayor o menor. */
export function apostarEnLaTaberna(estado: Estado, apuesta: Apuesta, dados: Dados, eventos: readonly Evento[] = EVENTOS): ResultadoMotor {
  const { t, marco, local } = enLaTaberna(estado, eventos, 'apostarEnLaTaberna');
  const mesa = mesaDe(local, 'apostarEnLaTaberna');
  const apostado = cantidadApostada(t.estado, apuesta, 'apostarEnLaTaberna');
  local.mesa = empezarMano(mesa, apostado, dados);
  marco.lectura = { cambios: [], local: { actividad: 'cartas', apostado, carta: local.mesa.mano!.carta, ganancia: 0 } };
  return avanzarElMotor(t, dados);
}

/** "Mayor" o "Menor". */
export function elegirEnLaTaberna(estado: Estado, eleccion: EleccionMayorOMenor, dados: Dados, eventos: readonly Evento[] = EVENTOS): ResultadoMotor {
  const { t, marco, local } = enLaTaberna(estado, eventos, 'elegirEnLaTaberna');
  const resultado = adivinar(mesaDe(local, 'elegirEnLaTaberna'), eleccion, dados, calcularModificador(t.estado.jugador, 'mayor_o_menor') > 0);
  local.mesa = resultado.mesa;
  marco.lectura = { cambios: cobrar(t, resultado.ganancia, dados), local: { actividad: 'cartas', jugada: resultado.jugada, ganancia: resultado.ganancia } };
  return avanzarElMotor(t, dados);
}

/** Se planta y cobra el bote. */
export function plantarseEnLaTaberna(estado: Estado, dados: Dados, eventos: readonly Evento[] = EVENTOS): ResultadoMotor {
  const { t, marco, local } = enLaTaberna(estado, eventos, 'plantarseEnLaTaberna');
  const resultado = plantarse(mesaDe(local, 'plantarseEnLaTaberna'));
  local.mesa = resultado.mesa;
  marco.lectura = { cambios: cobrar(t, resultado.ganancia, dados), local: { actividad: 'cartas', ganancia: resultado.ganancia } };
  return avanzarElMotor(t, dados);
}

/** Se levanta de la mesa (sin una mano a medias) y vuelve a la taberna. */
export function levantarseEnLaTaberna(estado: Estado, dados: Dados, eventos: readonly Evento[] = EVENTOS): ResultadoMotor {
  const { t, marco, local } = enLaTaberna(estado, eventos, 'levantarseEnLaTaberna');
  if (mesaDe(local, 'levantarseEnLaTaberna').mano) throw new Error('levantarseEnLaTaberna: hay una mano a medias (plántate o acábala)');
  delete local.mesa;
  marco.lectura = null;
  return avanzarElMotor(t, dados);
}

/** PANTALLA DE PRUEBAS: la próxima carta de la mesa de la taberna. */
export function fijarProximaCartaEnLaTaberna(estado: Estado, carta: string, dados: Dados, eventos: readonly Evento[] = EVENTOS): ResultadoMotor {
  const { t, local } = enLaTaberna(estado, eventos, 'fijarProximaCartaEnLaTaberna');
  local.mesa = fijarProximaCarta(mesaDe(local, 'fijarProximaCartaEnLaTaberna'), carta);
  return avanzarElMotor(t, dados);
}

// --- El seguidor que se ofrece ---

/** Lo contrata a su precio (con el grupo lleno, despidiendo a "despedir"). */
export function contratarEnLaTaberna(estado: Estado, dados: Dados, despedir?: string, eventos: readonly Evento[] = EVENTOS): ResultadoMotor {
  const { t, marco, local } = enLaTaberna(estado, eventos, 'contratarEnLaTaberna');
  const oferta = local.seguidor;
  if (!oferta) throw new Error('contratarEnLaTaberna: no hay nadie esperando');
  const unido = unirSeguidorPagando(t.estado, oferta, dados, despedir);
  t.estado = unido.estado;
  t.cambios.push(...unido.cambios);
  if (unido.entro) delete local.seguidor;
  marco.lectura = { cambios: unido.cambios, local: { actividad: 'contratar', seguidor: oferta.seguidor, nombre: oferta.nombre, contratado: unido.entro } };
  return avanzarElMotor(t, dados);
}

/** No lo contrata. */
export function rechazarEnLaTaberna(estado: Estado, dados: Dados, eventos: readonly Evento[] = EVENTOS): ResultadoMotor {
  const { t, marco, local } = enLaTaberna(estado, eventos, 'rechazarEnLaTaberna');
  const oferta = local.seguidor;
  if (!oferta) throw new Error('rechazarEnLaTaberna: no hay nadie esperando');
  delete local.seguidor;
  marco.lectura = { cambios: [], local: { actividad: 'contratar', seguidor: oferta.seguidor, nombre: oferta.nombre, rechazado: true } };
  return avanzarElMotor(t, dados);
}

/** Sale de la taberna (sin nada a medias) y el evento termina (si bebió, quizá con resaca: E077). */
export function salirDeLaTaberna(estado: Estado, dados: Dados, eventos: readonly Evento[] = EVENTOS): ResultadoMotor {
  const { t, marco, local } = enLaTaberna(estado, eventos, 'salirDeLaTaberna');
  sinNadaAMedias(local, 'salirDeLaTaberna');
  marco.lectura = null;
  salirDelLocal(t, marco, dados);
  return avanzarElMotor(t, dados);
}

// ---------------------------------------------------------------------------

function enLaTaberna(estado: Estado, eventos: readonly Evento[], quien: string): { t: TrabajoDelMotor; marco: MarcoEvento; local: TabernaEnCurso } {
  const t = trabajoEsperando(estado, eventos, quien);
  const marco = cimaDeLaPila(t);
  if (marco.local?.tipo !== 'taberna') throw new Error(`${quien}: no estás en la taberna`);
  return { t, marco, local: marco.local };
}

function sinNadaAMedias(local: TabernaEnCurso, quien: string): void {
  if (local.mesa) throw new Error(`${quien}: estás sentado a la mesa de cartas (primero levántate)`);
  if (local.seguidor) throw new Error(`${quien}: hay un seguidor esperando respuesta`);
}

function mesaDe(local: TabernaEnCurso, quien: string) {
  if (!local.mesa) throw new Error(`${quien}: no estás sentado a la mesa de cartas`);
  return local.mesa;
}

/** Cobra (+) o paga (−) lo de las cartas. */
function cobrar(t: TrabajoDelMotor, ganancia: number, dados: Dados) {
  if (ganancia === 0) return [];
  const pagado = aplicarEfectos(t.estado, [{ tipo: 'oro', cantidad: ganancia }], dados);
  t.estado = pagado.estado;
  t.cambios.push(...pagado.cambios);
  return pagado.cambios;
}

function paraEnsenar(tirada: ResultadoTabla) {
  return { dados: tirada.dados, modificador: tirada.modificador, total: tirada.total };
}
