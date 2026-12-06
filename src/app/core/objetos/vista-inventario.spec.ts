import { OBJETOS } from '../catalogos/cargar-objetos';
import type { Estado } from '../estado/estado';
import type { Jugador } from '../estado/jugador';
import { crearPartida } from '../partida/crear-partida';
import { objetosUsablesAhora } from './consultas';
import { motivoParaNoTirar, motivoParaNoUsar, vistaInventario } from './vista-inventario';

/** Una partida en la fase de acción, con lo que se le pida al jugador. */
function estadoCon(ids: string[], cambios: Partial<Jugador> = {}): Estado {
  const { estado } = crearPartida(1, 'Prueba');
  const inventario = ids.map(id => {
    const usos = OBJETOS.find(o => o.id === id)?.usosMaximos;
    return usos === undefined ? { id } : { id, usosRestantes: usos };
  });
  return {
    ...estado,
    jugador: { ...estado.jugador, inventario, ...cambios },
    mundo: { ...estado.mundo, fase: 'accion', accionEnCurso: null },
  };
}

describe('vista del inventario', () => {
  it('los que no se usan con "Usar" lo dicen: pasivo, de combate, de evento', () => {
    const estado = estadoCon(['bigote_falso', 'ron', 'mano_de_mono']);
    expect([0, 1, 2].map(p => motivoParaNoUsar(estado, p))).toEqual(['pasivo', 'se_usa_en_combate', 'se_usa_en_evento']);
  });

  it('la medicina: con la vida llena no; herido sí', () => {
    expect(motivoParaNoUsar(estadoCon(['medicina']), 0)).toBe('vida_llena');
    expect(motivoParaNoUsar(estadoCon(['medicina'], { vida: 5 }), 0)).toBeUndefined();
  });

  it('fuera de la fase de acción: no_es_fase_accion', () => {
    const estado = estadoCon(['medicina'], { vida: 5 });
    expect(motivoParaNoUsar({ ...estado, mundo: { ...estado.mundo, fase: 'comida' } }, 0)).toBe('no_es_fase_accion');
  });

  it('la biblia sin maldiciones y los limones sin enfermedad', () => {
    const estado = estadoCon(['biblia', 'limones_en_salmuera']);
    expect(motivoParaNoUsar(estado, 0)).toBe('sin_maldicion');
    expect(motivoParaNoUsar(estado, 1)).toBe('sin_enfermedad');
  });

  it('dice lo mismo que objetosUsablesAhora con todos los objetos del catálogo', () => {
    for (const vida of [5, 18]) {
      const estado = estadoCon(OBJETOS.map(o => o.id), { vida, capacidadInventario: 100 });
      const usables = objetosUsablesAhora(estado);
      const sinMotivo = estado.jugador.inventario.flatMap((_, p) => (motivoParaNoUsar(estado, p) === undefined ? [p] : []));
      expect(sinMotivo).toEqual(usables);
    }
  });

  it('el contador de usos solo en los de la fase de acción (la medicina sí, la mano de mono y el ron no)', () => {
    const { objetos } = vistaInventario(estadoCon(['medicina', 'mano_de_mono', 'ron', 'bigote_falso']));
    expect(objetos.map(o => [o.id, o.mostrarUsos])).toEqual([
      ['medicina', true],
      ['mano_de_mono', false],
      ['ron', false],
      ['bigote_falso', false],
    ]);
  });

  it('nombre, icono y cuadrados vacíos', () => {
    const vista = vistaInventario(estadoCon(['idolo_dorado', 'bigote_falso']));
    expect(vista.espacios).toEqual({ ocupados: 5, total: 6 });
    expect(vista.objetos[0]).toMatchObject({ nombre: 'Ídolo dorado', imagen: 'iconosObjetos/idoloDorado.svg', ancho: 2, alto: 2 });
    expect(vista.vacios).toEqual([{ columna: 2, fila: 1 }]);
  });

  it('tirar: la mochila no, si sin ella no cabe lo demás; con la partida acabada, nada', () => {
    const muchos = ['bigote_falso', 'bigote_falso', 'bigote_falso', 'bigote_falso', 'bigote_falso', 'bigote_falso', 'bigote_falso'];
    const estado = estadoCon(['mochila_sin_fondo', ...muchos]);
    expect(motivoParaNoTirar(estado, 0)).toBe('mochila_llena');
    expect(motivoParaNoTirar(estado, 1)).toBeUndefined();
    expect(motivoParaNoTirar({ ...estado, mundo: { ...estado.mundo, finPartida: { resultado: 'derrota', motivo: 'vida' } } }, 1)).toBe('fin_partida');
  });
});
