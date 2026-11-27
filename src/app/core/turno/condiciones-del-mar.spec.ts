import { Dados } from '../dados/dados';
import { aplicarEfectos } from '../efectos/aplicar-efectos';
import type { CondicionActiva } from '../estado/condicion-activa';
import type { Estado } from '../estado/estado';
import { crearPartida } from '../partida/crear-partida';
import { iniciarTurno } from './iniciar-turno';

// El amanecer con las condiciones del mar de verdad (las del juego), decidido por el autor el 27-nov:
//   - Tormenta: el primer amanecer no amaina seguro (no se tira); desde el segundo, 1-2 sigue y 3-6 amaina.
//   - Las pistas sobre la criatura se van con el mal a bordo, se quite como se quite (también rezando).
//   - Pedido: probar un amanecer con el mal a bordo y la tormenta a la vez.

function alAmanecer(condiciones: CondicionActiva[]): Estado {
  const { estado } = crearPartida(1, 'Prueba');
  return { ...estado, jugador: { ...estado.jugador, tripulacion: 30, condiciones }, mundo: { ...estado.mundo, fase: 'inicio' } };
}

/** Pasa el día hasta el siguiente amanecer (solo cambia la fase: lo que importa aquí son las condiciones). */
const otroAmanecer = (estado: Estado): Estado => ({ ...estado, mundo: { ...estado.mundo, fase: 'inicio' } });

describe('tormenta: el primer día no amaina', () => {
  it('al ponerse queda marcada como "primer día"', () => {
    const e = aplicarEfectos(alAmanecer([]), [{ tipo: 'poner_condicion', condicion: 'tormenta' }], new Dados(1)).estado;
    expect(e.jugador.condiciones).toEqual([{ id: 'tormenta', primerDia: true }]);
  });

  it('primer amanecer: no se tira, sale su texto y sigue la tormenta; el segundo, ya se tira', () => {
    for (let semilla = 1; semilla <= 30; semilla++) {
      const primero = iniciarTurno(alAmanecer([{ id: 'tormenta', primerDia: true }]), new Dados(semilla));
      expect(primero.parte).toEqual([{ condicion: 'tormenta', texto: 'La tormenta ruge con toda su fuerza: hoy no hay forma de zarpar.', cambios: [] }]);
      expect(primero.estado.jugador.condiciones).toEqual([{ id: 'tormenta' }]);

      const segundo = iniciarTurno(otroAmanecer(primero.estado), new Dados(semilla));
      expect(segundo.parte[0].tirada?.tabla).toBe('tormenta_continua');
    }
  });

  it('una tormenta de antes (sin la marca) tira como siempre', () => {
    expect(iniciarTurno(alAmanecer([{ id: 'tormenta' }]), new Dados(1)).parte[0].tirada).toBeDefined();
  });
});

describe('las pistas sobre la criatura se van con el mal', () => {
  it('al quitar el mal (rezando, o como sea), se van también las pistas', () => {
    const e = alAmanecer([{ id: 'el_mal' }, { id: 'pistas_criatura' }]);
    const r = aplicarEfectos(e, [{ tipo: 'quitar_condicion', categoria: 'maldicion' }], new Dados(1));
    expect(r.estado.jugador.condiciones).toEqual([]);
    expect(r.cambios).toEqual([
      { tipo: 'condicion_quitada', condicion: 'el_mal' },
      { tipo: 'condicion_quitada', condicion: 'pistas_criatura' },
    ]);
  });

  it('quitar las pistas solas no quita el mal', () => {
    const r = aplicarEfectos(alAmanecer([{ id: 'el_mal' }, { id: 'pistas_criatura' }]), [{ tipo: 'quitar_condicion', condicion: 'pistas_criatura' }], new Dados(1));
    expect(r.estado.jugador.condiciones).toEqual([{ id: 'el_mal' }]);
  });
});

describe('un amanecer con el mal a bordo y la tormenta (pedido por el autor)', () => {
  it('actúan las dos, por orden: el mal (−1 y su tabla) y la tormenta (primer día, sin tirada)', () => {
    for (let semilla = 1; semilla <= 30; semilla++) {
      const r = iniciarTurno(alAmanecer([{ id: 'el_mal' }, { id: 'tormenta', primerDia: true }]), new Dados(semilla));
      expect(r.parte.map(p => p.condicion)).toEqual(['el_mal', 'tormenta']);
      expect(r.parte[0].cambios[0]).toEqual({ tipo: 'recurso', recurso: 'tripulacion', antes: 30, despues: 29 });
      expect(r.parte[0].tirada?.tabla).toBe('el_mal');
      expect(r.parte[1].texto).toContain('tormenta');
      expect(r.estado.mundo.fase).toBe('accion');
    }
  });

  it('y al día siguiente, el mal otra vez y la tormenta ya tira para ver si amaina', () => {
    const primero = iniciarTurno(alAmanecer([{ id: 'el_mal' }, { id: 'tormenta', primerDia: true }]), new Dados(3));
    const segundo = iniciarTurno(otroAmanecer(primero.estado), new Dados(4));
    const tormenta = segundo.parte.find(p => p.condicion === 'tormenta');
    if (segundo.estado.jugador.condiciones.some(c => c.id === 'el_mal')) expect(segundo.parte[0].condicion).toBe('el_mal');
    expect(tormenta?.tirada?.tabla).toBe('tormenta_continua');
  });
});
