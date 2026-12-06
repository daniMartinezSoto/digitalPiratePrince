import { Dados } from '../dados/dados';
import type { Estado } from '../estado/estado';
import { ponerTrampaOculta } from '../dados/trampa-oculta';
import { crearPartida } from '../partida/crear-partida';
import { continuarEvento, elegirOpcion, lanzarEventos, vistaDelEvento, type ResultadoMotor } from './motor';

// PEQUEÑO ISLOTE (E002), decidido por el autor el 4-dic:
//   Acercarte (el 2d6 sale solo) o seguir rumbo. 2 monstruo · 3 nada y una roca daña el barco (bodega) ·
//   4 piratas enterrando un tesoro (E074, en lugar de perdidos) · 5 sirenas · 6-7 el náufrago · 8-10 alguien
//   (1d6 por detrás) · 11 fruta · 12 mapa misterioso. Con 5 o más, UNA vez más: zarpar o seguir explorando
//   (pierdes la próxima acción). El náufrago: convencerlo (1 = pelea 2/7, 1 en 1d6 de tesoro), darle 5 de comida
//   para que te guíe (1-2 sus cocos · 3 escondite · 4 cofre · 5 mapa · 6 tesoro mágico) o dejarlo en paz.

function estadoInicial(cambios: Partial<Estado['jugador']> = {}): Estado {
  const { estado } = crearPartida(1, 'Prueba');
  return {
    ...estado,
    jugador: { ...estado.jugador, tripulacion: 30, comida: 10, seguidores: [], inventario: [], condiciones: [], ...cambios },
    mundo: { ...estado.mundo, fase: 'accion' },
  };
}

const vista = (r: ResultadoMotor) => vistaDelEvento(r.estado)!;
const lanzar = (e: Estado) => lanzarEventos(e, ['islote'], new Dados(1));
function elegirConDado(r: ResultadoMotor, opcion: number, dado: number | number[]): ResultadoMotor {
  const dados = new Dados(1);
  ponerTrampaOculta(dados, dado);
  return elegirOpcion(r.estado, opcion, dados);
}
const textos = (r: ResultadoMotor) => vista(r).opciones!.map(o => o.texto);
const SEGUIR = ['Volver al barco y zarpar', 'Seguir explorando (pierdes la próxima acción)'];

describe('pequeño islote (E002)', () => {
  it('se elige acercarse o seguir rumbo', () => {
    expect(textos(lanzar(estadoInicial()))).toEqual(['Acercarte a explorarlo', 'Seguir rumbo']);
    expect(elegirOpcion(lanzar(estadoInicial()).estado, 1, new Dados(1)).estado.jugador.comida).toBe(10);
  });

  it('con 5 o más se puede seguir explorando una sola vez, perdiendo la próxima acción', () => {
    const e = estadoInicial();
    let r = elegirConDado(lanzar(e), 0, 11);
    expect(r.estado.jugador.comida).toBeGreaterThan(10);
    expect(textos(r)).toEqual(SEGUIR);
    r = elegirConDado(r, 1, 11);
    expect(r.estado.jugador.fasesAccionPerdidas).toBe(e.jugador.fasesAccionPerdidas + 1);
    expect(vista(r).opciones).toBeFalsy();
  });

  it('con menos de 5 no se puede seguir explorando (3: daño en la bodega)', () => {
    const r = elegirConDado(lanzar(estadoInicial()), 0, 3);
    expect(r.estado.mundo.pilaEventos[0].siguiente).toEqual({ tipo: 'evento', evento: 'dano_en_la_bodega' });
  });

  it('después del náufrago se vuelve al islote para elegir si seguir explorando', () => {
    let r = elegirConDado(lanzar(estadoInicial()), 0, 6);
    for (let i = 0; i < 3 && vista(r).modo === 'continuar'; i++) r = continuarEvento(r.estado, new Dados(1));
    expect(textos(r)[2]).toBe('Dejarlo en paz');
    r = elegirOpcion(r.estado, 2, new Dados(1));
    for (let i = 0; i < 3 && vista(r).modo === 'continuar'; i++) r = continuarEvento(r.estado, new Dados(1));
    expect(textos(r)).toEqual(SEGUIR);
  });
});

describe('el náufrago del islote (E002)', () => {
  const lanzarNaufrago = (e: Estado) => lanzarEventos(e, ['naufrago_del_islote'], new Dados(1));

  it('convencerlo con 3-4: +1 de tripulación', () => {
    const r = elegirConDado(lanzarNaufrago(estadoInicial()), 0, 3);
    expect(r.estado.jugador.tripulacion).toBe(31);
  });

  it('pagarle 5 de comida para que te guíe; con 1-2 solo te enseña sus cocos', () => {
    const r = elegirConDado(lanzarNaufrago(estadoInicial()), 1, 2);
    expect(r.estado.jugador.comida).toBe(5);
    expect(r.estado.jugador.tripulacion).toBe(30);
  });

  it('con menos de 5 de comida no se le puede pagar', () => {
    expect(vista(lanzarNaufrago(estadoInicial({ comida: 4 }))).opciones![1].motivo).toBe('sin_comida');
  });

  it('si lo ofendes, pelea contra un náufrago furioso', () => {
    const r = elegirConDado(lanzarNaufrago(estadoInicial()), 0, 1);
    expect(vista(r).modo).toBe('combate');
  });
});
