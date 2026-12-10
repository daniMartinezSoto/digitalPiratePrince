import { Dados } from '../dados/dados';
import { ponerTrampaOculta } from '../dados/trampa-oculta';
import type { Estado } from '../estado/estado';
import { crearPartida } from '../partida/crear-partida';
import { elegirOpcion, lanzarEventos, vistaDelEvento, type ResultadoMotor } from './motor';

// TRUEQUE (buscar información en una aldea, 12-13; decidido por el autor el 7-dic): los nativos te ofrecen UN
// objeto que han encontrado (2d6 oculto) a cambio de 15-20 de comida. Aceptas o no. Si no te cabe, "Aceptar" sale
// desactivado (tirar algo para hacerle sitio se puede con el evento abierto): nunca se cobra sin dártelo.

const ACEPTAR = 0;
const RECHAZAR = 1;

function partida(cambios: Partial<Estado['jugador']> = {}): Estado {
  const { estado } = crearPartida(1, 'Prueba');
  return { ...estado, jugador: { ...estado.jugador, comida: 20, inventario: [], seguidores: [], condiciones: [], ...cambios }, mundo: { ...estado.mundo, fase: 'accion' } };
}

/** Lanza el trueque con este 2d6 en la tirada oculta (qué te ofrecen). */
function ofrecen(e: Estado, dado: number): ResultadoMotor {
  const dados = new Dados(1);
  ponerTrampaOculta(dados, dado);
  return lanzarEventos(e, ['trueque'], dados);
}
const vista = (r: ResultadoMotor) => vistaDelEvento(r.estado)!;

describe('trueque', () => {
  it('te ofrecen un solo objeto, con su precio en comida: aceptar o rechazar', () => {
    const v = vista(ofrecen(partida(), 12));
    expect(v.texto).toContain('Pistola de chispa');
    expect(v.opciones!.map(o => o.texto)).toEqual(['Aceptar el trato (20 de comida)', 'Rechazarlo']);
  });

  it('aceptar: te dan el objeto y pagas la comida', () => {
    const r = elegirOpcion(ofrecen(partida(), 7).estado, ACEPTAR, new Dados(1));
    expect(r.estado.jugador.inventario.map(o => o.id)).toEqual(['ropajes_de_pirata']);
    expect(r.estado.jugador.comida).toBe(5);
  });

  it('rechazar: no pasa nada', () => {
    const r = elegirOpcion(ofrecen(partida(), 7).estado, RECHAZAR, new Dados(1));
    expect(r.estado.jugador.inventario).toEqual([]);
    expect(r.estado.jugador.comida).toBe(20);
  });

  it('sin comida suficiente, "Aceptar" sale desactivado', () => {
    expect(vista(ofrecen(partida({ comida: 14 }), 6)).opciones![ACEPTAR]).toMatchObject({ disponible: false, motivo: 'sin_comida' });
    expect(vista(ofrecen(partida({ comida: 15 }), 6)).opciones![ACEPTAR].disponible).toBe(true);
  });

  it('si no te cabe, "Aceptar" sale desactivado (y no se cobra nada): hay que hacer sitio primero', () => {
    // El ídolo dorado ocupa 4 y el inventario se llena con otros objetos.
    const lleno = partida({ inventario: [{ id: 'idolo_dorado' }, { id: 'ron' }, { id: 'ron' }] });
    const v = vista(ofrecen(lleno, 7));
    expect(v.opciones![ACEPTAR]).toMatchObject({ disponible: false, motivo: 'no_cabe' });
  });
});
