import { Dados } from '../dados/dados';
import { ponerTrampaOculta } from '../dados/trampa-oculta';
import type { Estado } from '../estado/estado';
import { crearPartida } from '../partida/crear-partida';
import type { ResultadoMotor } from './motor';
import { continuarEvento, elegirOpcion, lanzarEventos, tirarDadosDelEvento, vistaDelEvento } from './motor';

// Polizón (E016), cambiado por el autor el 3-dic (repaso de decisiones):
//   1d6: 1 dos polizones (pelea) · 2-3 un enfermo (sin el loco que hería y huía) · 4 náufrago · 5 nativo · 6 fugitivo.
//   El enfermo: aislarlo y cuidarlo (1d6 a la vista: 1-3 muere y pandemia; 4-6 seguidor al azar inseparable,
//   o a la tripulación si no cabe) · darle un bote (−2 comida) · arrojarlo por la borda (1d6 oculto: 1-3 te
//   abandonan unos cuantos con un bote y −5 comida; 4-6 −1 tripulación).

function estadoInicial(): Estado {
  const { estado } = crearPartida(1, 'Prueba');
  return { ...estado, jugador: { ...estado.jugador, tripulacion: 30, comida: 10, seguidores: [], inventario: [], condiciones: [] }, mundo: { ...estado.mundo, fase: 'accion' } };
}

const vista = (r: ResultadoMotor) => vistaDelEvento(r.estado)!;
const alEnfermo = (dado = 2) => tirarDadosDelEvento(lanzarEventos(estadoInicial(), ['polizon'], new Dados(1)).estado, new Dados(1), { resultadoTrucado: dado });
function elegir(r: ResultadoMotor, opcion: number, dado?: number): ResultadoMotor {
  const dados = new Dados(1);
  if (dado !== undefined) ponerTrampaOculta(dados, dado);
  return elegirOpcion(r.estado, opcion, dados);
}
const saltaA = (r: ResultadoMotor, id: string) => continuarEvento(r.estado, new Dados(1)).estado.mundo.pilaEventos.some(m => m.evento === id);

describe('polizón (E016)', () => {
  it.each([2, 3])('con %i sale el enfermo y hay que decidir qué hacer con él', dado => {
    const v = vista(alEnfermo(dado));
    expect(v.modo).toBe('opciones');
    expect(v.opciones!.map(o => o.texto)).toEqual(['Aislarlo en la bodega y cuidarlo', 'Darle un bote y provisiones (−2 de comida)', 'Arrojarlo por la borda']);
  });

  it('cuidarlo, 1-3: muere y llama a la pandemia (el dado se ve, sin otro botón)', () => {
    const r = elegir(alEnfermo(), 0, 3);
    expect(vista(r).lectura!.tirada!.total).toBe(3);
    expect(saltaA(r, 'pandemia')).toBe(true);
  });

  it('cuidarlo, 4-6: se recupera y puede unirse como seguidor inseparable', () => {
    const r = elegir(alEnfermo(), 0, 5);
    expect(vista(r).modo).toBe('opciones');
    // Su nombre y su tipo se ven antes de decidir, y es ese el que se une.
    const { seguidor: nombre, tipoSeguidor } = r.estado.mundo.pilaEventos.at(-1)!;
    expect(vista(r).texto).toContain(`Se llama ${nombre} (`);
    expect(vista(r).opciones![0].texto).toBe(`Que ${nombre} te acompañe como seguidor`);
    const elegido = elegirOpcion(r.estado, 0, new Dados(1));
    expect(elegido.estado.jugador.seguidores.length).toBe(1);
    expect(elegido.estado.jugador.seguidores[0]).toMatchObject({ nombre, tipo: tipoSeguidor });
    expect(elegido.estado.jugador.seguidores[0].inseparable).toBe(true);
  });

  it('darle un bote: −2 de comida; sin 2 de comida, desactivada', () => {
    expect(elegir(alEnfermo(), 1).estado.jugador.comida).toBe(8);
    const sinComida = tirarDadosDelEvento(lanzarEventos({ ...estadoInicial(), jugador: { ...estadoInicial().jugador, comida: 1 } }, ['polizon'], new Dados(1)).estado, new Dados(1), { resultadoTrucado: 2 });
    expect(vista(sinComida).opciones![1]).toMatchObject({ disponible: false, motivo: 'sin_comida' });
  });

  it('por la borda, 1-3: te abandonan unos cuantos con un bote y −5 de comida', () => {
    const r = elegir(alEnfermo(), 2, 2);
    expect(r.estado.jugador.comida).toBe(5);
    expect(r.estado.jugador.tripulacion).toBe(30);
  });

  it('por la borda, 4-6: −1 de tripulación', () => {
    const r = elegir(alEnfermo(), 2, 6);
    expect(r.estado.jugador.tripulacion).toBe(29);
    expect(r.estado.jugador.comida).toBe(10);
  });

  it('el loco ya no existe: del 4 al 6, como antes', () => {
    expect(vista(alEnfermo(4)).lectura!.texto).toContain('náufrago');
  });
});
