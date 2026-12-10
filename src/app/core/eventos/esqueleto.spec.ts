import { Dados } from '../dados/dados';
import { ponerTrampaOculta } from '../dados/trampa-oculta';
import type { Estado } from '../estado/estado';
import { crearPartida } from '../partida/crear-partida';
import { cerrarCombateDelEvento, continuarEvento, elegirOpcion, empezarCombateDelEvento, lanzarEventos, vistaDelEvento, type ResultadoMotor } from './motor';

// ESQUELETO ESCONDIDO (E053; decidido por el autor el 7-dic): registrarlo (1d6, sale solo) o dejarlo en paz.
//   1-3 se levanta: combate contra un esqueleto (con huida); si ganas, tesoro · 4 mapa misterioso ·
//   5 amuleto kalinago (si ya lo llevas, como el 6) · 6 tesoro.
// Compuestos: "dos esqueletos" (ruinas 4) = dos seguidos; "restos antiguos" (naufragio 6) = esqueleto y cofre.

const REGISTRAR = 0;
const DEJARLO = 1;

function partida(inventario: Estado['jugador']['inventario'] = []): Estado {
  const { estado } = crearPartida(1, 'Prueba');
  return { ...estado, jugador: { ...estado.jugador, inventario, seguidores: [], condiciones: [] }, mundo: { ...estado.mundo, fase: 'accion' } };
}

const vista = (r: ResultadoMotor) => vistaDelEvento(r.estado)!;
const cima = (r: ResultadoMotor) => r.estado.mundo.pilaEventos.at(-1)!;

function registrarCon(e: Estado, dado: number): ResultadoMotor {
  const dados = new Dados(1);
  ponerTrampaOculta(dados, dado);
  return elegirOpcion(lanzarEventos(e, ['esqueleto'], new Dados(1)).estado, REGISTRAR, dados);
}

/** Pulsa "Continuar" mientras toque. */
function seguir(r: ResultadoMotor): ResultadoMotor {
  for (let i = 0; i < 5 && vistaDelEvento(r.estado)?.modo === 'continuar'; i++) r = continuarEvento(r.estado, new Dados(1));
  return r;
}

describe('esqueleto escondido (E053)', () => {
  it('avisa de que algo no va bien y deja elegir: registrarlo o dejarlo en paz', () => {
    const v = vista(lanzarEventos(partida(), ['esqueleto'], new Dados(1)));
    expect(v.texto).toContain('demasiado entero');
    expect(v.opciones!.map(o => o.texto)).toEqual(['Registrarlo', 'Dejarlo en paz']);
    const dejado = elegirOpcion(lanzarEventos(partida(), ['esqueleto'], new Dados(1)).estado, DEJARLO, new Dados(1));
    expect(dejado.estado.jugador.inventario).toEqual([]);
  });

  it('1-3: se levanta y toca luchar; si lo vences, tesoro', () => {
    for (const dado of [1, 2, 3]) expect(vista(registrarCon(partida(), dado)).modo).toBe('combate');
    const r = registrarCon(partida(), 2);
    const enCombate = empezarCombateDelEvento(r.estado, new Dados(1)).estado;
    const combate = enCombate.mundo.combate!;
    const ganado = cerrarCombateDelEvento(
      { ...enCombate, mundo: { ...enCombate.mundo, combate: { ...combate, resultado: 'victoria', enemigos: combate.enemigos.map(x => ({ ...x, resistencia: 0 })) } } },
      new Dados(1),
    );
    expect(ganado.estado.mundo.pilaEventos[0].siguiente).toEqual({ tipo: 'evento', evento: 'tesoro' });
  });

  it('4: un mapa misterioso · 6: un tesoro', () => {
    expect(registrarCon(partida(), 4).estado.mundo.pilaEventos[0].siguiente).toEqual({ tipo: 'evento', evento: 'mapa_misterioso' });
    expect(registrarCon(partida(), 6).estado.mundo.pilaEventos[0].siguiente).toEqual({ tipo: 'evento', evento: 'tesoro' });
  });

  it('5: un amuleto kalinago; si ya llevas uno, cuenta como el 6 (tesoro)', () => {
    expect(registrarCon(partida(), 5).estado.jugador.inventario.map(o => o.id)).toEqual(['amuleto_kalinago']);
    const conAmuleto = registrarCon(partida([{ id: 'amuleto_kalinago' }]), 5);
    expect(conAmuleto.estado.jugador.inventario.map(o => o.id)).toEqual(['amuleto_kalinago']);
    expect(conAmuleto.estado.mundo.pilaEventos[0].siguiente).toEqual({ tipo: 'evento', evento: 'tesoro' });
  });

  it('dos esqueletos (ruinas): uno detrás de otro, cada uno con su decisión', () => {
    let r = seguir(lanzarEventos(partida(), ['esqueletos'], new Dados(1)));
    expect(cima(r).evento).toBe('esqueleto');
    r = seguir(elegirOpcion(r.estado, DEJARLO, new Dados(1)));
    expect(cima(r).evento).toBe('esqueleto');
    expect(vista(r).opciones!.map(o => o.texto)).toEqual(['Registrarlo', 'Dejarlo en paz']);
  });

  it('restos antiguos (naufragio): el esqueleto y después un cofre', () => {
    let r = seguir(lanzarEventos(partida(), ['restos_antiguos'], new Dados(1)));
    expect(cima(r).evento).toBe('esqueleto');
    r = seguir(elegirOpcion(r.estado, DEJARLO, new Dados(1)));
    expect(cima(r).evento).toBe('cofre');
  });
});
