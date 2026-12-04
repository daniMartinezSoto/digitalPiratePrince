import { Dados } from '../dados/dados';
import type { Estado } from '../estado/estado';
import type { Seguidor } from '../estado/seguidor';
import { ponerTrampaOculta } from '../dados/trampa-oculta';
import { crearPartida } from '../partida/crear-partida';
import type { ResultadoMotor } from './motor';
import { continuarEvento, elegirOpcion, lanzarEventos, tirarDadosDelEvento, vistaDelEvento } from './motor';

// Pandemia (E020), decidido por el autor el 26-nov:
//   - Con barbero-cirujano o bruja vudú, antes de tirar: pagarle 25 de oro, obligarle (se marcha) o tirar.
//   - 1: todo el grupo se queda a 1 PV y −2d6 de tripulación (no se pierde la partida; el "8" era errata).
//   - 2: −2d6 de tripulación y −3 PV a todo el grupo · 3: −2 PV a todos y muere un seguidor al azar.
//   - 4: −1d6 de tripulación (el antídoto es solo texto) · 5: toda la comida · 6: −2 de tripulación.

function estadoCon(seguidores: Seguidor[] = [], oro = 50): Estado {
  const { estado } = crearPartida(1, 'Prueba');
  return {
    ...estado,
    jugador: { ...estado.jugador, sobrenombre: 'el_fuerte', vida: 18, oro, tripulacion: 20, comida: 6, inventario: [], seguidores, condiciones: [] },
    mundo: { ...estado.mundo, fase: 'accion' },
  };
}

const seguidor = (id: string, tipo = 'forzudo', extra: Partial<Seguidor> = {}): Seguidor =>
  ({ id, tipo, nombre: id, ataque: 2, resistencia: 10, resistenciaMaxima: 10, habilidades: [], ...extra });
const vista = (r: ResultadoMotor) => vistaDelEvento(r.estado)!;
const lanzar = (estado: Estado) => lanzarEventos(estado, ['pandemia'], new Dados(1));
const tirar = (r: ResultadoMotor, resultado: number) => tirarDadosDelEvento(r.estado, new Dados(1), { resultadoTrucado: resultado });

function hastaElFinal(r: ResultadoMotor): ResultadoMotor {
  for (let i = 0; i < 10 && !r.terminado; i++) {
    expect(vista(r).modo).toBe('continuar');
    r = continuarEvento(r.estado, new Dados(1));
  }
  expect(r.terminado).toBe(true);
  return r;
}

/** Sin barbero ni bruja: directo a la tirada. */
function tirada(resultado: number, estado = estadoCon()): Estado {
  const r = lanzar(estado);
  expect(vista(r).modo).toBe('tirada');
  expect(vista(r).tirada!.boton).toBe('Rezar por la tripulación');
  return hastaElFinal(tirar(r, resultado)).estado;
}

describe('pandemia (E020)', () => {
  describe('la tabla', () => {
    it('1: todo el grupo se queda a 1 PV y −2d6 de tripulación, pero NO se pierde la partida', () => {
      const e = tirada(1, estadoCon([seguidor('a')]));
      expect(e.jugador.vida).toBe(1);
      expect(e.jugador.seguidores[0].resistencia).toBe(1);
      expect(e.jugador.tripulacion).toBeGreaterThanOrEqual(8);
      expect(e.jugador.tripulacion).toBeLessThanOrEqual(18);
      expect(e.mundo.finPartida).toBeFalsy();
    });

    it('2: −2d6 de tripulación y −3 PV a todo el grupo', () => {
      const e = tirada(2, estadoCon([seguidor('a')]));
      expect(e.jugador.vida).toBe(15);
      expect(e.jugador.seguidores[0].resistencia).toBe(7);
      expect(e.jugador.tripulacion).toBeLessThanOrEqual(18);
    });

    it('3: −2 PV a todos y muere un seguidor al azar', () => {
      const e = tirada(3, estadoCon([seguidor('a'), seguidor('b')]));
      expect(e.jugador.vida).toBe(16);
      expect(e.jugador.seguidores).toHaveLength(1);
      expect(e.jugador.seguidores[0].resistencia).toBe(8);
    });

    it('3 sin seguidores: solo los 2 PV', () => {
      const e = tirada(3);
      expect(e.jugador.vida).toBe(16);
      expect(e.jugador.tripulacion).toBe(20);
    });

    it('4: −1d6 de tripulación (el antídoto es solo texto)', () => {
      const e = tirada(4);
      expect(e.jugador.tripulacion).toBeGreaterThanOrEqual(14);
      expect(e.jugador.tripulacion).toBeLessThanOrEqual(19);
      expect(e.jugador.inventario).toEqual([]);
    });

    it('5: se pierde toda la comida', () => {
      expect(tirada(5).jugador.comida).toBe(0);
    });

    it('6: −2 de tripulación', () => {
      expect(tirada(6).jugador.tripulacion).toBe(18);
    });
  });

  describe('con barbero-cirujano o bruja vudú', () => {
    const conBarbero = () => estadoCon([seguidor('barbero', 'barbero_cirujano')]);

    it('antes de tirar sale su oferta con tres opciones', () => {
      const r = lanzar(conBarbero());
      expect(vista(r).modo).toBe('opciones');
      expect(vista(r).texto).toContain('barbero asegura tener la clave');
      expect(vista(r).opciones!.map(o => o.texto)).toEqual([
        'Pagarle 25 monedas de oro',
        'Obligarle a hacerlo (barbero se marchará después)',
        'Dejarlo en manos del destino',
      ]);
    });

    it('pagar: −25 de oro y no pasa nada más', () => {
      const e = hastaElFinal(elegirOpcion(lanzar(conBarbero()).estado, 0, new Dados(1))).estado;
      expect(e.jugador.oro).toBe(25);
      expect(e.jugador.tripulacion).toBe(20);
      expect(e.jugador.seguidores).toHaveLength(1);
    });

    it('sin 25 de oro, pagar sale desactivado', () => {
      const r = lanzar(estadoCon([seguidor('barbero', 'barbero_cirujano')], 24));
      expect(vista(r).opciones![0].disponible).toBe(false);
    });

    it('obligarle: no pasa nada, pero el barbero se marcha (y el cambio lleva su nombre)', () => {
      const r = elegirOpcion(lanzar(estadoCon([seguidor('barbero', 'barbero_cirujano', { nombre: 'Tomás' }), seguidor('a')])).estado, 1, new Dados(1));
      expect(vista(r).lectura!.texto).toContain('Tomás cumple');
      expect(vista(r).lectura!.cambios).toContainEqual({ tipo: 'seguidor_se_marcha', seguidor: 'barbero', nombre: 'Tomás' });
      const e = hastaElFinal(r).estado;
      expect(e.jugador.seguidores.map(s => s.id)).toEqual(['a']);
      expect(e.jugador.oro).toBe(50);
      expect(e.jugador.tripulacion).toBe(20);
    });

    it('obligarle a un inseparable: cumple, pero no se va', () => {
      const e = hastaElFinal(elegirOpcion(lanzar(estadoCon([seguidor('barbero', 'barbero_cirujano', { inseparable: true })])).estado, 1, new Dados(1))).estado;
      expect(e.jugador.seguidores).toHaveLength(1);
    });

    it('dejarlo en manos del destino: se tira en la tabla', () => {
      // La tabla sale sola al elegirlo (alEntrar, 4-dic): la trampa fija el dado.
      const dados = new Dados(1);
      ponerTrampaOculta(dados, 6);
      const r = elegirOpcion(lanzar(conBarbero()).estado, 2, dados);
      expect(vista(r).lectura!.tirada!.total).toBe(6);
      expect(hastaElFinal(r).estado.jugador.tripulacion).toBe(18);
    });

    it('con los dos, la oferta la hace el primero del grupo, y es ese el que se marcha', () => {
      const r = lanzar(estadoCon([seguidor('bruja', 'bruja_vudu'), seguidor('barbero', 'barbero_cirujano')]));
      expect(vista(r).texto).toContain('bruja asegura');
      const e = hastaElFinal(elegirOpcion(r.estado, 1, new Dados(1))).estado;
      expect(e.jugador.seguidores.map(s => s.id)).toEqual(['barbero']);
    });

    it('la bruja vudú hace lo mismo (y es ella la que se marcha)', () => {
      const r = lanzar(estadoCon([seguidor('bruja', 'bruja_vudu')]));
      expect(vista(r).modo).toBe('opciones');
      const e = hastaElFinal(elegirOpcion(r.estado, 1, new Dados(1))).estado;
      expect(e.jugador.seguidores).toEqual([]);
    });
  });
});
