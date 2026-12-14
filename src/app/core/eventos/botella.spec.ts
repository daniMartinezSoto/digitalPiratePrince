import { Dados } from '../dados/dados';
import type { Estado } from '../estado/estado';
import { crearPartida } from '../partida/crear-partida';
import type { ResultadoMotor } from './motor';
import { continuarEvento, elegirOpcion, lanzarEventos, tirarDadosDelEvento, vistaDelEvento } from './motor';

// Mensaje en una botella (E035), decidido por el autor el 27-nov:
//   1: ilegible · 2-3: mapa misterioso (E024) · 4: mensaje del nativo · 5: del náufrago · 6: carta de la hija.
//   Cada mensaje es una condición con cita: marca con la carta en una aldea / naufragio / puerto al azar.
//   Nunca dos del mismo tipo: si ya lo tienes, cuenta la fila siguiente (el 6, la anterior).
//   Al llegar a la cita: +1 de fama y el nativo (joven guerrero), el náufrago (seguidor inseparable) o la hija (E044).

const MENSAJES = ['mensaje_del_nativo', 'mensaje_del_naufrago', 'carta_de_la_hija_del_gobernador'];

function estadoCon(condiciones: string[] = []): Estado {
  const { estado } = crearPartida(1, 'Prueba');
  return {
    ...estado,
    jugador: { ...estado.jugador, fama: 0, tripulacion: 30, seguidores: [], inventario: [], condiciones: condiciones.map(id => ({ id })) },
    mundo: { ...estado.mundo, fase: 'accion', marcas: [] },
  };
}

const vista = (r: ResultadoMotor) => vistaDelEvento(r.estado)!;

function continuar(r: ResultadoMotor): { r: ResultadoMotor; pendientes: string[] } {
  const pendientes = [...r.pendientes];
  for (let i = 0; i < 10 && !r.terminado && vista(r).modo === 'continuar'; i++) {
    r = continuarEvento(r.estado, new Dados(1));
    pendientes.push(...r.pendientes);
  }
  return { r, pendientes };
}

/** Abre la botella con ese resultado y termina. */
function abrir(resultado: number, estado = estadoCon()) {
  const lanzado = lanzarEventos(estado, ['botella'], new Dados(1));
  expect(vista(lanzado).tirada!.boton).toBe('Abrir la botella');
  return continuar(tirarDadosDelEvento(lanzado.estado, new Dados(1), { resultadoTrucado: resultado }));
}

const mensajes = (e: Estado) => e.jugador.condiciones.map(c => c.id).filter(id => MENSAJES.includes(id));

describe('mensaje en una botella (E035)', () => {
  it('1: ilegible, no pasa nada', () => {
    const { r } = abrir(1);
    expect(r.terminado).toBe(true);
    expect(r.estado.jugador).toEqual(estadoCon().jugador);
    expect(r.estado.mundo.marcas).toEqual([]);
  });

  it('2-3: el mapa misterioso (E024): apunta un mapa en la carta', () => {
    for (const resultado of [2, 3]) {
      const { r, pendientes } = abrir(resultado);
      expect(pendientes).toEqual([]);
      expect(r.estado.jugador.condiciones.map(c => c.id)).toEqual(['mapa_misterioso']);
    }
  });

  it.each([
    [4, 'mensaje_del_nativo'],
    [5, 'mensaje_del_naufrago'],
    [6, 'carta_de_la_hija_del_gobernador'],
  ])('%i: %s, con su carta marcada en el mapa', (resultado, condicion) => {
    const { r } = abrir(resultado);
    expect(mensajes(r.estado)).toEqual([condicion]);
    expect(r.estado.mundo.marcas).toEqual([expect.objectContaining({ tipo: 'evento', condicion })]);
  });

  it('nunca dos del mismo tipo: con el del nativo, el 4 da el del náufrago', () => {
    const { r } = abrir(4, estadoCon(['mensaje_del_nativo']));
    expect(mensajes(r.estado)).toEqual(['mensaje_del_nativo', 'mensaje_del_naufrago']);
  });

  it('con la carta de la hija (la última fila), el 6 da la anterior: el del náufrago', () => {
    const { r } = abrir(6, estadoCon(['carta_de_la_hija_del_gobernador']));
    expect(mensajes(r.estado)).toEqual(['carta_de_la_hija_del_gobernador', 'mensaje_del_naufrago']);
  });

  it('con los tres mensajes ya, no se repite ninguno (acaba en el mapa misterioso)', () => {
    const { r, pendientes } = abrir(5, estadoCon(MENSAJES));
    expect(mensajes(r.estado)).toEqual(MENSAJES);
    expect(pendientes).toEqual([]);
    expect(r.estado.jugador.condiciones.map(c => c.id)).toContain('mapa_misterioso');
  });
});

describe('las citas de la botella', () => {
  const lanzar = (id: string) => lanzarEventos(estadoCon(), [id], new Dados(1));

  it('el nativo: +1 de fama y después el joven guerrero', () => {
    const { r } = continuar(lanzar('nativo_de_la_botella'));
    expect(r.estado.jugador.fama).toBe(1);
    expect(r.estado.mundo.pilaEventos.some(m => m.evento === 'joven_guerrero')).toBe(true);
  });

  it('el náufrago: +1 de fama y se une un seguidor al azar, inseparable', () => {
    const r = lanzar('naufrago_de_la_botella');
    expect(r.estado.jugador.fama).toBe(1);
    expect(vista(r).opciones!.map(o => o.texto)).toEqual(['Que te acompañe como seguidor', 'Que se una a la tripulación']);
    const e = elegirOpcion(r.estado, 0, new Dados(1)).estado;
    expect(e.jugador.seguidores).toHaveLength(1);
    expect(e.jugador.seguidores[0].inseparable).toBe(true);
  });

  it('el náufrago: o que se una a la tripulación', () => {
    const e = elegirOpcion(lanzar('naufrago_de_la_botella').estado, 1, new Dados(1)).estado;
    expect(e.jugador.seguidores).toEqual([]);
    expect(e.jugador.tripulacion).toBe(31);
  });

  it('la hija del gobernador: +1 de fama y la audiencia con ella, con +1 al dado (E044, 14-dic)', () => {
    const { r } = continuar(lanzar('carta_de_la_hija'));
    expect(r.estado.jugador.fama).toBe(1);
    expect(r.estado.mundo.pilaEventos.at(-1)!.evento).toBe('hija_del_gobernador');
    expect(vistaDelEvento(r.estado)!.tirada!.modificador).toBe(1);
  });
});
