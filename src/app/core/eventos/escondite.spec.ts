import { Dados } from '../dados/dados';
import type { Estado } from '../estado/estado';
import { crearPartida } from '../partida/crear-partida';
import type { ResultadoMotor } from './motor';
import { continuarEvento, lanzarEventos, tirarDadosDelEvento, vistaDelEvento } from './motor';

// Escondite entre las rocas (E031), decidido por el autor el 26-nov: no pregunta, se entra y se tira 1d6.
//   1: culebra, −1 PV (solo tú) · 2: nada · 3: botella (E035) · 4: cofre · 5: tesoro · 6: tesoro mágico.

function estadoInicial(): Estado {
  const { estado } = crearPartida(1, 'Prueba');
  return { ...estado, jugador: { ...estado.jugador, vida: 18, seguidores: [], inventario: [], condiciones: [] }, mundo: { ...estado.mundo, fase: 'accion' } };
}

const vista = (r: ResultadoMotor) => vistaDelEvento(r.estado)!;
const tirar = (resultado: number) =>
  tirarDadosDelEvento(lanzarEventos(estadoInicial(), ['escondite'], new Dados(1)).estado, new Dados(1), { resultadoTrucado: resultado });

/** Pulsa "Continuar" mientras haga falta; junta los pendientes. */
function continuar(r: ResultadoMotor): { r: ResultadoMotor; pendientes: string[] } {
  const pendientes = [...r.pendientes];
  for (let i = 0; i < 10 && !r.terminado && vista(r).modo === 'continuar'; i++) {
    r = continuarEvento(r.estado, new Dados(1));
    pendientes.push(...r.pendientes);
  }
  return { r, pendientes };
}

describe('escondite entre las rocas (E031)', () => {
  it('no pregunta: empieza directamente con la tirada', () => {
    const r = lanzarEventos(estadoInicial(), ['escondite'], new Dados(1));
    expect(vista(r).modo).toBe('tirada');
    expect(vista(r).tirada!.boton).toBe('Meter la mano');
  });

  it('1: la culebra, −1 PV', () => {
    const { r } = continuar(tirar(1));
    expect(r.terminado).toBe(true);
    expect(r.estado.jugador.vida).toBe(17);
  });

  it('2: no hay nada', () => {
    const { r } = continuar(tirar(2));
    expect(r.terminado).toBe(true);
    expect(r.estado.jugador).toEqual(estadoInicial().jugador);
  });

  it.each([
    [3, 'botella'],
    [4, 'cofre'],
    [5, 'tesoro'],
    [6, 'tesoro_magico'],
  ])('%i: salta a %s', (resultado, evento) => {
    const { r } = continuar(tirar(resultado));
    expect(r.estado.mundo.pilaEventos.some(m => m.evento === evento)).toBe(true);
  });
});
