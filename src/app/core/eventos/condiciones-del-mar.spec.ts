import { Dados } from '../dados/dados';
import type { CondicionActiva } from '../estado/condicion-activa';
import type { Estado } from '../estado/estado';
import { crearPartida } from '../partida/crear-partida';
import type { ResultadoMotor } from './motor';
import { continuarEvento, lanzarEventos, tirarDadosDelEvento, vistaDelEvento } from './motor';

// Los eventos que ponen una condición del mar, decididos por el autor el 27-nov:
//   E018 el mal a bordo: texto del libro, −1 de tripulación y la condición (sin que te libre nadie).
//   E033 escorbuto: texto del libro y la condición.
//   E034 tormenta: −1d6 de tripulación, la condición y, por detrás, 1d6: con 1-2 también daño en la bodega.
//   El mal y el escorbuto, si ya los tienes: empeoran (−1d6 de tripulación), sin duplicarse.
//   E011 fila 1 (problemas imprevistos) ahora lanza el evento del mal: si ya lo tienes, también empeora.

function estadoCon(condiciones: CondicionActiva[] = []): Estado {
  const { estado } = crearPartida(1, 'Prueba');
  return { ...estado, jugador: { ...estado.jugador, tripulacion: 30, seguidores: [], inventario: [], condiciones }, mundo: { ...estado.mundo, fase: 'accion' } };
}

const vista = (r: ResultadoMotor) => vistaDelEvento(r.estado)!;

function hastaElFinal(r: ResultadoMotor): { r: ResultadoMotor; pendientes: string[] } {
  const pendientes = [...r.pendientes];
  for (let i = 0; i < 10 && !r.terminado && vista(r).modo === 'continuar'; i++) {
    r = continuarEvento(r.estado, new Dados(1));
    pendientes.push(...r.pendientes);
  }
  return { r, pendientes };
}

const jugar = (id: string, estado = estadoCon(), semilla = 1) => hastaElFinal(lanzarEventos(estado, [id], new Dados(semilla)));
const ids = (e: Estado) => e.jugador.condiciones.map(c => c.id);

describe('el mal está a bordo (E018)', () => {
  it('−1 de tripulación y la condición', () => {
    const { r } = jugar('el_mal');
    expect(r.terminado).toBe(true);
    expect(r.estado.jugador.tripulacion).toBe(29);
    expect(ids(r.estado)).toEqual(['el_mal']);
  });

  it('con un nativo o una bruja no te libras (solo dan +1 en su tabla)', () => {
    const conBruja = { ...estadoCon(), jugador: { ...estadoCon().jugador, seguidores: [{ id: 'b', tipo: 'bruja_vudu', nombre: 'b', ataque: 1, resistencia: 8, resistenciaMaxima: 8, habilidades: ['magia_vudu'] }] } };
    expect(ids(jugar('el_mal', conBruja).r.estado)).toEqual(['el_mal']);
  });

  it('si ya lo tienes: la criatura se cobra más víctimas (−1d6), sin duplicarse', () => {
    const { r } = jugar('el_mal', estadoCon([{ id: 'el_mal' }]));
    expect(vista(lanzarEventos(estadoCon([{ id: 'el_mal' }]), ['el_mal'], new Dados(1))).texto ?? '').not.toContain('marcas');
    expect(r.estado.jugador.tripulacion).toBeGreaterThanOrEqual(24);
    expect(r.estado.jugador.tripulacion).toBeLessThanOrEqual(29);
    expect(ids(r.estado)).toEqual(['el_mal']);
  });

  it('problemas imprevistos (E011), fila 1, lanza el evento del mal', () => {
    const lanzado = lanzarEventos(estadoCon(), ['imprevisto'], new Dados(1));
    const { r } = hastaElFinal(tirarDadosDelEvento(lanzado.estado, new Dados(1), { resultadoTrucado: 1 }));
    expect(ids(r.estado)).toEqual(['el_mal']);
    expect(r.estado.jugador.tripulacion).toBe(29);
  });
});

describe('escorbuto (E033)', () => {
  it('la condición, sin más', () => {
    const { r } = jugar('escorbuto');
    expect(ids(r.estado)).toEqual(['escorbuto']);
    expect(r.estado.jugador.tripulacion).toBe(30);
  });

  it('si ya lo tienes: empeora, −1d6 de tripulación', () => {
    const { r } = jugar('escorbuto', estadoCon([{ id: 'escorbuto' }]));
    expect(ids(r.estado)).toEqual(['escorbuto']);
    expect(r.estado.jugador.tripulacion).toBeGreaterThanOrEqual(24);
    expect(r.estado.jugador.tripulacion).toBeLessThanOrEqual(29);
  });
});

describe('tormenta (E034)', () => {
  it('−1d6 de tripulación y la condición, marcada como "primer día"', () => {
    const { r } = jugar('tormenta');
    expect(r.estado.jugador.condiciones).toEqual([{ id: 'tormenta', primerDia: true }]);
    expect(r.estado.jugador.tripulacion).toBeGreaterThanOrEqual(24);
    expect(r.estado.jugador.tripulacion).toBeLessThanOrEqual(29);
  });

  it('la tirada de la bodega va por detrás: unas veces hay daño en la bodega y otras no', () => {
    const conBodega = new Set<boolean>();
    for (let semilla = 1; semilla <= 40; semilla++) {
      const lanzado = lanzarEventos(estadoCon(), ['tormenta'], new Dados(semilla));
      expect(vista(lanzado).modo).not.toBe('tirada'); // no hay botón: se tira sola
      const { r } = hastaElFinal(lanzado);
      conBodega.add(r.estado.mundo.pilaEventos.some(m => m.evento === 'dano_en_la_bodega'));
    }
    expect([...conBodega].sort()).toEqual([false, true]);
  });
});
