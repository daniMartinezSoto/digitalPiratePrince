import { Dados } from '../dados/dados';
import { ponerTrampaOculta } from '../dados/trampa-oculta';
import type { Estado } from '../estado/estado';
import { crearPartida } from '../partida/crear-partida';
import type { ResultadoMotor } from './motor';
import { elegirOpcion, lanzarEventos, vistaDelEvento } from './motor';

// Sirenas (E015), cambiado por el autor el 3-dic (repaso de decisiones): sin la lira, antes de la tabla
// eliges "Taparos los oídos con cera" (no pasa nada) o "Escuchar el canto" (la tabla de siempre, que se
// tira sola al elegirlo). El texto deja entrever que escuchar también puede salir bien.

function estadoInicial(cambios: Partial<Estado['jugador']> = {}): Estado {
  const { estado } = crearPartida(1, 'Prueba');
  return { ...estado, jugador: { ...estado.jugador, vida: 10, tripulacion: 30, seguidores: [], inventario: [], condiciones: [], ...cambios }, mundo: { ...estado.mundo, fase: 'accion' } };
}

const vista = (r: ResultadoMotor) => vistaDelEvento(r.estado)!;
const lanzar = (estado = estadoInicial()) => lanzarEventos(estado, ['sirenas'], new Dados(1));
function escuchar(dado: number): ResultadoMotor {
  const dados = new Dados(1);
  ponerTrampaOculta(dados, dado);
  return elegirOpcion(lanzar().estado, 1, dados);
}

describe('sirenas (E015)', () => {
  it('sin la lira: taparos los oídos o escuchar, y el texto avisa de que puede salir bien', () => {
    const v = vista(lanzar());
    expect(v.opciones!.map(o => o.texto)).toEqual(['Taparos los oídos con cera', 'Escuchar el canto']);
    expect(v.texto).toContain('regalos');
  });

  it('taparos los oídos: no pasa nada', () => {
    const r = elegirOpcion(lanzar().estado, 0, new Dados(1));
    expect(r.estado.jugador).toEqual(estadoInicial().jugador);
  });

  it('escuchar: la tabla se tira sola (5: os curáis por completo)', () => {
    const r = escuchar(5);
    expect(vista(r).lectura!.tirada!.total).toBe(5);
    expect(r.estado.jugador.vida).toBe(18);
  });

  it('escuchar con 2-3: la tripulación quiere saltar y eliges', () => {
    expect(vista(escuchar(2)).opciones!.length).toBe(2);
  });

  it('con la lira, como antes: curaros o un cofre', () => {
    const v = vista(lanzar(estadoInicial({ inventario: [{ id: 'lira_de_las_sirenas' }] })));
    expect(v.opciones!.map(o => o.texto)).toEqual(['Que os curen con su canto', 'Que os guíen hasta un cofre']);
  });
});
