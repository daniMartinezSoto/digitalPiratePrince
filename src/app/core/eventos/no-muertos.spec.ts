import { Dados } from '../dados/dados';
import { ponerTrampaOculta } from '../dados/trampa-oculta';
import type { Estado } from '../estado/estado';
import { crearPartida } from '../partida/crear-partida';
import { cerrarCombateDelEvento, continuarEvento, elegirOpcion, empezarCombateDelEvento, lanzarEventos, vistaDelEvento, type ResultadoMotor } from './motor';

// PIRATA MALDITO (E078) Y PIRATAS ESQUELETO (E085), decidido por el autor el 7-8 dic: en digital son encuentros
// (una línea y el combate). Vencer al pirata maldito da SIEMPRE 1d6×10 de oro y, la primera vez en la partida
// (suelto, en las ruinas o en el barco maldito), +1 fama y un amuleto: ponértelo (E027) o dejarlo.
// Piratas esqueleto: 1d6×10 y 1d6 a la vista (1-2 más oro · 3-4 el amuleto · 5 tesoro · 6 tesoro mágico).
// Ruinas 5: el pirata maldito y, si ganas, un cofre. Barco maldito (naufragio 1-2): 1d6 oculto, 1-3 el pirata
// maldito · 4-6 tres piratas esqueleto; si ganas, 1d6×10 y un tesoro de la bodega.

function partida(banderas: Record<string, boolean> = {}): Estado {
  const { estado } = crearPartida(1, 'Prueba');
  return { ...estado, jugador: { ...estado.jugador, oro: 0, fama: 0, inventario: [], seguidores: [], condiciones: [] }, mundo: { ...estado.mundo, fase: 'accion', banderas } };
}

const vista = (r: ResultadoMotor) => vistaDelEvento(r.estado)!;
const cima = (r: ResultadoMotor) => r.estado.mundo.pilaEventos.at(-1)!;
function seguir(r: ResultadoMotor): ResultadoMotor {
  for (let i = 0; i < 6 && vistaDelEvento(r.estado)?.modo === 'continuar'; i++) r = continuarEvento(r.estado, new Dados(1));
  return r;
}

/** Empieza el combate del paso actual, apunta contra quién es y lo gana (el dado de lo que venga después, si se da). */
function ganar(r: ResultadoMotor, dado?: number): { r: ResultadoMotor; enemigos: string[] } {
  const enCombate = empezarCombateDelEvento(r.estado, new Dados(1)).estado;
  const combate = enCombate.mundo.combate!;
  const dados = new Dados(1);
  if (dado !== undefined) ponerTrampaOculta(dados, dado);
  const ganado = cerrarCombateDelEvento(
    { ...enCombate, mundo: { ...enCombate.mundo, combate: { ...combate, resultado: 'victoria', enemigos: combate.enemigos.map(x => ({ ...x, resistencia: 0 })) } } },
    dados,
  );
  return { r: ganado, enemigos: combate.enemigos.map(e => e.tipo) };
}

describe('pirata maldito (E078)', () => {
  it('es un encuentro directo: una línea y el combate; si ganas, su botín', () => {
    const r = lanzarEventos(partida(), ['pirata_maldito'], new Dados(1));
    expect(vista(r).modo).toBe('combate');
    const { r: ganado, enemigos } = ganar(r);
    expect(enemigos).toEqual(['pirata_maldito']);
    expect(ganado.estado.mundo.pilaEventos[0].siguiente).toEqual({ tipo: 'evento', evento: 'botin_pirata_maldito' });
  });

  it('la primera vez: oro, +1 fama con su motivo y el amuleto (ponértelo = E027, o dejarlo)', () => {
    const r = lanzarEventos(partida(), ['botin_pirata_maldito'], new Dados(1));
    const v = seguir(r);
    expect(v.estado.jugador.oro).toBeGreaterThanOrEqual(10);
    expect(v.estado.jugador.fama).toBe(1);
    expect(v.estado.mundo.banderas['pirata_maldito_vencido']).toBe(true);
    expect(vista(v).opciones!.map(o => o.texto)).toEqual(['Ponértelo (puede traerte una bendición… o una maldición)', 'Dejarlo donde está']);
    expect(seguir(elegirOpcion(v.estado, 0, new Dados(1))).estado.mundo.pilaEventos.some(m => m.evento === 'amuleto_maldito')).toBe(true);
    expect(elegirOpcion(v.estado, 1, new Dados(1)).estado.jugador.condiciones).toEqual([]);
  });

  it('las siguientes veces: solo el oro (ni fama ni amuleto)', () => {
    const r = seguir(lanzarEventos(partida({ pirata_maldito_vencido: true }), ['botin_pirata_maldito'], new Dados(1)));
    expect(r.estado.jugador.oro).toBeGreaterThanOrEqual(10);
    expect(r.estado.jugador.fama).toBe(0);
    expect(vistaDelEvento(r.estado)?.opciones).toBeFalsy();
  });

  it('en las ruinas: si ganas, su botín y después el cofre', () => {
    const { r } = ganar(lanzarEventos(partida({ pirata_maldito_vencido: true }), ['ruinas_pirata_maldito'], new Dados(1)));
    const despues = seguir(r);
    expect(cima(despues).evento).toBe('cofre');
    expect(despues.estado.jugador.oro).toBeGreaterThanOrEqual(10);
  });
});

describe('piratas esqueleto (E085)', () => {
  const ganarCon = (dado: number) => ganar(lanzarEventos(partida(), ['piratas_esqueleto'], new Dados(1)), dado);

  it('combate contra 3 piratas esqueleto', () => {
    expect(ganarCon(5).enemigos).toEqual(['pirata_esqueleto', 'pirata_esqueleto', 'pirata_esqueleto']);
  });

  it('si ganas: 1d6×10 de oro y su tabla (1-2 más oro · 3-4 amuleto · 5 tesoro · 6 tesoro mágico)', () => {
    const conOro = seguir(ganarCon(1).r);
    expect(conOro.estado.jugador.oro).toBeGreaterThanOrEqual(20);
    expect(vista(seguir(ganarCon(3).r)).opciones!.map(o => o.texto)[0]).toContain('Ponértelo');
    expect(seguir(ganarCon(5).r).estado.mundo.pilaEventos.some(m => m.evento === 'tesoro' || m.siguiente?.tipo === 'evento' && m.siguiente.evento === 'tesoro')).toBe(true);
    expect(seguir(ganarCon(6).r).estado.mundo.pilaEventos.some(m => m.evento === 'tesoro_magico' || m.siguiente?.tipo === 'evento' && m.siguiente.evento === 'tesoro_magico')).toBe(true);
  });
});

describe('barco maldito (naufragio 1-2)', () => {
  function enLaBodega(dado: number): ResultadoMotor {
    const dados = new Dados(1);
    ponerTrampaOculta(dados, dado);
    return lanzarEventos(partida({ pirata_maldito_vencido: true }), ['barco_maldito'], dados);
  }

  it('1-3: el pirata maldito (con su botín) · 4-6: tres piratas esqueleto', () => {
    expect(ganar(seguir(enLaBodega(2))).enemigos).toEqual(['pirata_maldito']);
    expect(ganar(seguir(enLaBodega(5))).enemigos).toEqual(['pirata_esqueleto', 'pirata_esqueleto', 'pirata_esqueleto']);
  });

  it('si ganas: 1d6×10 de oro y un tesoro de la bodega', () => {
    const despues = seguir(ganar(seguir(enLaBodega(5))).r);
    expect(despues.estado.jugador.oro).toBeGreaterThanOrEqual(10);
    expect(despues.estado.mundo.pilaEventos.some(m => m.evento === 'tesoro')).toBe(true);
  });
});
