import { Dados } from '../dados/dados';
import type { Estado } from '../estado/estado';
import { ponerTrampaOculta } from '../dados/trampa-oculta';
import { crearPartida } from '../partida/crear-partida';
import type { ResultadoMotor } from './motor';
import { continuarEvento, elegirOpcion, lanzarEventos, tirarDadosDelEvento, vistaDelEvento } from './motor';

// Paso rocoso (E012), rediseñado por el autor el 3-dic (repaso de decisiones):
//   Dos opciones: cruzar "temeraria pero heroicamente" o bordearlo (−5 comida; con menos de 5, desactivada).
//   Cruzar: 1d6 + bonos (navegante, cartógrafo, sobrenombre). 1: −1d6 trip. y perdidos · 2: −1d6 trip. y
//   daño en la bodega · 3-4: daño en la bodega · 5-6: +1 fama, una vez por partida (bandera
//   "hazana_en_las_rocas"); con la bandera, 5-6 = escondite. Ya no hay "pasas sin nada".

function estadoInicial(cambios: Partial<Estado['jugador']> = {}, banderas: Estado['mundo']['banderas'] = {}): Estado {
  const { estado } = crearPartida(1, 'Prueba');
  return {
    ...estado,
    jugador: { ...estado.jugador, tripulacion: 30, comida: 10, fama: 0, seguidores: [], inventario: [], condiciones: [], ...cambios },
    mundo: { ...estado.mundo, fase: 'accion', banderas },
  };
}

const vista = (r: ResultadoMotor) => vistaDelEvento(r.estado)!;
const lanzar = (estado: Estado) => lanzarEventos(estado, ['rocas'], new Dados(1));
/** "Cruzar el paso": la tirada sale sola, sin otro botón (alEntrar); la trampa fija el dado. */
function cruzar(estado: Estado, resultado: number): ResultadoMotor {
  const dados = new Dados(1);
  ponerTrampaOculta(dados, resultado);
  return elegirOpcion(lanzar(estado).estado, 0, dados);
}
/** Tras la tirada, "Continuar": ¿ha saltado a ese evento? */
const saltaA = (r: ResultadoMotor, id: string) => continuarEvento(r.estado, new Dados(1)).estado.mundo.pilaEventos.some(m => m.evento === id);

describe('paso rocoso (E012)', () => {
  it('al cruzar no hay otro botón: el dado sale solo y se ve', () => {
    const r = cruzar(estadoInicial(), 4);
    expect(vista(r).modo).not.toBe('tirada');
    expect(vista(r).lectura!.tirada!.total).toBe(4);
  });

  it('con el amuleto del destino, cruzar espera al botón para poder usarlo', () => {
    const estado = estadoInicial({ inventario: [{ id: 'amuleto_del_destino', usosRestantes: 1 }] });
    const r = elegirOpcion(lanzar(estado).estado, 0, new Dados(1));
    expect(vista(r).modo).toBe('tirada');
    expect(vista(tirarDadosDelEvento(r.estado, new Dados(1), { resultadoTrucado: 4 })).lectura!.tirada!.total).toBe(4);
  });

  it('empieza preguntando: cruzar o bordear', () => {
    const v = vista(lanzar(estadoInicial()));
    expect(v.modo).toBe('opciones');
    expect(v.opciones!.length).toBe(2);
    expect(v.opciones!.every(o => o.disponible)).toBe(true);
    expect(v.texto).toContain('se hablará de ti');
  });

  it('bordear: −5 comida y nada más', () => {
    const r = elegirOpcion(lanzar(estadoInicial()).estado, 1, new Dados(1));
    expect(r.estado.jugador.comida).toBe(5);
    expect(r.estado.jugador.tripulacion).toBe(30);
    expect(r.estado.jugador.fama).toBe(0);
  });

  it('con menos de 5 de comida no se puede bordear', () => {
    const v = vista(lanzar(estadoInicial({ comida: 4 })));
    expect(v.opciones![1].disponible).toBe(false);
    expect(v.opciones![1].motivo).toBe('sin_comida');
    expect(v.opciones![0].disponible).toBe(true);
  });

  it('con 5 justas sí se puede bordear', () => {
    const v = vista(lanzar(estadoInicial({ comida: 5 })));
    expect(v.opciones![1].disponible).toBe(true);
  });

  it('cruzar con 1: −1d6 de tripulación y perdidos', () => {
    const r = cruzar(estadoInicial(), 1);
    expect(r.estado.jugador.tripulacion).toBeLessThan(30);
    expect(r.estado.jugador.tripulacion).toBeGreaterThanOrEqual(24);
    expect(saltaA(r, 'perdidos')).toBe(true);
  });

  it('cruzar con 2: −1d6 de tripulación y daño en la bodega', () => {
    const r = cruzar(estadoInicial(), 2);
    expect(r.estado.jugador.tripulacion).toBeLessThan(30);
    expect(saltaA(r, 'dano_en_la_bodega')).toBe(true);
  });

  it.each([3, 4])('cruzar con %i: daño en la bodega, sin perder tripulación', resultado => {
    const r = cruzar(estadoInicial(), resultado);
    expect(r.estado.jugador.tripulacion).toBe(30);
    expect(saltaA(r, 'dano_en_la_bodega')).toBe(true);
  });

  it.each([5, 6])('cruzar con %i la primera vez: +1 fama con motivo y la bandera', resultado => {
    let r = cruzar(estadoInicial(), resultado);
    for (let i = 0; i < 5 && !r.terminado; i++) r = continuarEvento(r.estado, new Dados(1));
    expect(r.estado.jugador.fama).toBe(1);
    expect(r.estado.mundo.banderas['hazana_en_las_rocas']).toBe(true);
  });

  it('con la hazaña ya hecha, el texto lo dice y 5-6 da el escondite, sin fama', () => {
    const estado = estadoInicial({}, { hazana_en_las_rocas: true });
    expect(vista(lanzar(estado)).texto).toContain('no te dará más fama');
    const r = cruzar(estado, 6);
    expect(r.estado.jugador.fama).toBe(0);
    expect(saltaA(r, 'escondite')).toBe(true);
  });
});
