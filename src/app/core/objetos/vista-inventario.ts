import { OBJETOS } from '../catalogos/cargar-objetos';
import type { Objeto } from '../catalogos/objeto';
import type { CategoriaCondicion } from '../catalogos/condicion';
import { hayCombate } from '../combate/hay-combate';
import type { Estado } from '../estado/estado';
import { hayEventoEnCurso } from '../eventos/una-vez';
import { vidaMaxActual } from '../condiciones/consultas';
import { audienciaGastadaAqui, capacidadInventarioActual, espaciosOcupados, estaDondeLoPide, motivoParaNoSoltar, tieneLoQuePide } from './consultas';
import { cuadriculaInventario, type ObjetoEnCuadricula } from './cuadricula-inventario';

// EL INVENTARIO, LISTO PARA PINTAR (6-dic). Es una CONSULTA: no cambia nada.
// Lo usa la pantalla de pruebas y lo usará la definitiva (Sprint 14): todo lo que hace falta para
// dibujar la cuadrícula viene ya calculado, para que la pantalla no tenga reglas.
//   - La cuadrícula (2 filas): dónde va cada objeto y qué cuadrados quedan vacíos.
//   - De cada objeto: nombre, icono (sin "imagen" en el catálogo, la pantalla pone el genérico),
//     usos que le quedan y si se enseña el contador, y POR QUÉ no se puede usar o tirar ahora
//     (regla de la interfaz: lo imposible, desactivado y con motivo). Sin motivo = se puede.
// Los textos de los motivos los pone ui/textos.

/** Por qué no se puede usar ahora un objeto con el botón "Usar" (fase de acción). */
export type MotivoParaNoUsar =
  | 'pasivo' // no se usa: funciona solo (el bigote falso, el loro...)
  | 'se_usa_en_combate' // el ron, las pistolas...
  | 'se_usa_en_evento' // la mano de mono, el amuleto del destino
  | 'fin_partida'
  | 'combate'
  | 'evento_en_curso'
  | 'no_es_fase_accion'
  | 'accion_en_curso'
  | 'solo_en_puerto' // las cartas de recomendación
  | 'audiencia_ya_concedida' // las cartas de recomendación, donde ya te recibió el gobernador
  | 'audiencia_vetada' // las cartas de recomendación, donde no quieren volver a verte
  | 'vida_llena' // la medicina, el ungüento
  | `sin_${CategoriaCondicion}`; // pide una condición que no tienes: la biblia, una maldición; los limones, una enfermedad

/** Por qué no se puede tirar ahora un objeto. Con un evento abierto sí se puede (para hacer sitio). */
export type MotivoParaNoTirar = 'fin_partida' | 'combate' | 'mochila_llena';

export interface ObjetoEnVista extends ObjetoEnCuadricula {
  nombre: string;
  imagen?: string;
  usosRestantes?: number;
  // El contador "1 uso / 2 usos" sale solo en los que se usan en la fase de acción: así el
  // jugador ve de un vistazo qué se puede "usar". Los de combate o de evento, sin contador.
  mostrarUsos: boolean;
  motivoParaNoUsar?: MotivoParaNoUsar;
  motivoParaNoTirar?: MotivoParaNoTirar;
}

export interface VistaInventario {
  espacios: { ocupados: number; total: number };
  columnas: number;
  filas: number;
  objetos: ObjetoEnVista[];
  vacios: { columna: number; fila: number }[];
}

export function vistaInventario(estado: Estado, objetos: readonly Objeto[] = OBJETOS): VistaInventario {
  const jugador = estado.jugador;
  const cuadricula = cuadriculaInventario(jugador, objetos);
  return {
    espacios: { ocupados: espaciosOcupados(jugador, objetos), total: capacidadInventarioActual(jugador, objetos) },
    columnas: cuadricula.columnas,
    filas: cuadricula.filas,
    objetos: cuadricula.objetos.map(o => {
      const ficha = objetos.find(f => f.id === o.id);
      const usos = jugador.inventario[o.posicion].usosRestantes;
      const noUsar = motivoParaNoUsar(estado, o.posicion, objetos);
      const noTirar = motivoParaNoTirar(estado, o.posicion, objetos);
      return {
        ...o,
        nombre: ficha?.nombre ?? o.id,
        ...(ficha?.imagen === undefined ? {} : { imagen: ficha.imagen }),
        ...(usos === undefined ? {} : { usosRestantes: usos }),
        mostrarUsos: usos !== undefined && ficha?.cuandoSeUsa === 'accion',
        ...(noUsar === undefined ? {} : { motivoParaNoUsar: noUsar }),
        ...(noTirar === undefined ? {} : { motivoParaNoTirar: noTirar }),
      };
    }),
    vacios: huecosVacios(cuadricula),
  };
}

/**
 * Por qué no puede usar ahora (botón "Usar") el objeto de esa posición. undefined = puede.
 * Primero lo que es del objeto (pasivo, de combate, de evento: esos nunca se usan con "Usar"),
 * después lo que depende del momento (la fase, un evento...) y por último lo que pide el objeto.
 */
export function motivoParaNoUsar(estado: Estado, posicion: number, objetos: readonly Objeto[] = OBJETOS): MotivoParaNoUsar | undefined {
  const llevado = estado.jugador.inventario[posicion];
  const ficha = llevado && objetos.find(o => o.id === llevado.id);
  if (!ficha) throw new Error(`motivoParaNoUsar: no hay ningún objeto en la posición ${posicion}`);

  if (ficha.cuandoSeUsa === undefined) return 'pasivo';
  if (ficha.cuandoSeUsa === 'combate') return 'se_usa_en_combate';
  if (ficha.cuandoSeUsa === 'evento') return 'se_usa_en_evento';
  if (estado.mundo.finPartida) return 'fin_partida';
  if (hayCombate(estado)) return 'combate';
  if (hayEventoEnCurso(estado)) return 'evento_en_curso';
  if (estado.mundo.fase !== 'accion') return 'no_es_fase_accion';
  if (estado.mundo.accionEnCurso) return 'accion_en_curso';
  if (!estaDondeLoPide(estado, ficha)) return 'solo_en_puerto';
  const gastada = audienciaGastadaAqui(estado, ficha);
  if (gastada) return gastada;
  if (!tieneLoQuePide(estado.jugador, ficha)) {
    const vidaLlena = estado.jugador.vida >= vidaMaxActual(estado.jugador);
    return ficha.soloSiHerido && vidaLlena ? 'vida_llena' : `sin_${ficha.soloConCategoria ?? 'maldicion'}`;
  }
  return undefined;
}

/** Por qué no puede tirar ahora el objeto de esa posición. undefined = puede. */
export function motivoParaNoTirar(estado: Estado, posicion: number, objetos: readonly Objeto[] = OBJETOS): MotivoParaNoTirar | undefined {
  if (estado.mundo.finPartida) return 'fin_partida';
  if (hayCombate(estado)) return 'combate';
  return motivoParaNoSoltar(estado.jugador, posicion, objetos);
}

/** Los cuadrados que no tapa ningún objeto (para pintarlos vacíos). */
function huecosVacios(c: { columnas: number; filas: number; objetos: ObjetoEnCuadricula[] }): { columna: number; fila: number }[] {
  const tapa = (columna: number, fila: number) =>
    c.objetos.some(o => columna >= o.columna && columna < o.columna + o.ancho && fila >= o.fila && fila < o.fila + o.alto);
  const vacios: { columna: number; fila: number }[] = [];
  for (let columna = 0; columna < c.columnas; columna++) {
    for (let fila = 0; fila < c.filas; fila++) {
      if (!tapa(columna, fila)) vacios.push({ columna, fila });
    }
  }
  return vacios;
}
