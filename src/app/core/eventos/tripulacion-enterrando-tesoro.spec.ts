import { Dados } from '../dados/dados';
import { ponerTrampaOculta } from '../dados/trampa-oculta';
import type { Estado } from '../estado/estado';
import { casillaInicialDelBarco, mapaDeLaPartida } from '../mapa/donde-estas';
import { rasgoEn } from '../mapa/sitio-actual';
import { crearPartida } from '../partida/crear-partida';
import { esAgua } from '../turno/lugar';
import { CONDICIONES } from '../catalogos/cargar-condiciones';
import { cerrarCombateDelEvento, elegirOpcion, empezarCombateDelEvento, lanzarEventos, vistaDelEvento, type ResultadoMotor } from './motor';

// PIRATAS ENTERRANDO UN TESORO (E074; decidido por el autor el 11-dic). Al entrar, 1d6 oculto: 1-3 tres piratas ·
// 4-6 tres piratas y un grumete (1/2); la entrada lo dice. Todos los piratas 1/6, con huida, 2d6 de oro cada uno.
//   - Espiar (Ingenio): superado, desentierras el cofre; fallado, pelea.
//   - Negociar (1d6 + tu fama, insinuado): 1-3 pelea · 4-6 marcharte o pelear · 7-8 1d6×10 · 9+ +1d6 trip. y el cofre.
//   - Emboscar: pelea atacando por sorpresa.
//   - El cofre (1d6): 1 "el poder de la amistad" (condición: en el próximo puerto, un seguidor gratis) · 2-5 cofre (E021)
//     · 6 el ídolo antediluviano (si ya lo tienes o lo vendiste, el cofre).

const ESPIAR = 0;
const NEGOCIAR = 1;
const EMBOSCAR = 2;

function enTierra(cambios: Partial<Estado['jugador']> = {}, banderas: Record<string, boolean> = {}): Estado {
  const { estado } = crearPartida(1, 'Prueba');
  const mapa = mapaDeLaPartida(estado);
  const tierra = mapa.casillas.find(c => !esAgua(c.terreno) && rasgoEn(estado, c) === undefined)!;
  return {
    ...estado,
    jugador: { ...estado.jugador, sobrenombre: 'el_fuerte', oro: 0, fama: 0, ingenio: 3, tripulacion: 20, inventario: [], seguidores: [], condiciones: [], ...cambios },
    mundo: { ...estado.mundo, fase: 'accion', banderas, marcas: [], posicion: { col: tierra.col, fila: tierra.fila }, posicionBarco: casillaInicialDelBarco(mapa)! },
  };
}

function conDados(numeros: number[] | number): Dados {
  const dados = new Dados(1);
  ponerTrampaOculta(dados, numeros);
  return dados;
}
const leido = (r: ResultadoMotor) => JSON.stringify(r.estado.mundo.pilaEventos) + JSON.stringify(vistaDelEvento(r.estado));
const opciones = (r: ResultadoMotor) => vistaDelEvento(r.estado)!.opciones!.map(o => o.texto);
const llevaEvento = (r: ResultadoMotor, id: string) =>
  r.estado.mundo.pilaEventos.some(m => m.evento === id || (m.siguiente?.tipo === 'evento' && m.siguiente.evento === id));
const enterrando = (cuantos: number, e: Estado = enTierra()) => lanzarEventos(e, ['tripulacion_enterrando_tesoro'], conDados(cuantos));
const elegir = (r: ResultadoMotor, i: number, numeros: number[] | number = []) => elegirOpcion(r.estado, i, conDados(numeros));

function pelear(r: ResultadoMotor, resultado: 'victoria' | 'huida', cofre: number[] | number = []) {
  const enCombate = empezarCombateDelEvento(r.estado, new Dados(1)).estado;
  const combate = enCombate.mundo.combate!;
  const cerrado = cerrarCombateDelEvento(
    { ...enCombate, mundo: { ...enCombate.mundo, combate: { ...combate, resultado, enemigos: combate.enemigos.map(x => ({ ...x, resistencia: resultado === 'victoria' ? 0 : x.resistencia })) } } },
    conDados(cofre),
  );
  return { r: cerrado, combate };
}

describe('piratas enterrando un tesoro (E074)', () => {
  it('la entrada dice cuántos son: tres piratas, o tres y un grumete', () => {
    expect(leido(enterrando(2))).toContain('Cuentas tres piratas, armados');
    expect(leido(enterrando(5))).toContain('un grumete escuálido');
    expect(opciones(enterrando(2))).toEqual(['Espiarlos desde la maleza (chequeo de Ingenio)', 'Negociar con ellos', 'Emboscarlos (atacas por sorpresa)']);
  });

  it('emboscar: pelea atacando por sorpresa contra 3 piratas 1/6 (y el grumete 1/2); si ganas, 2d6 por cada uno y el cofre', () => {
    const tres = pelear(elegir(enterrando(1), EMBOSCAR), 'victoria', 3);
    expect(tres.combate.sorpresa).toBe('nuestra');
    expect(tres.combate.enemigos.map(e => [e.tipo, e.ataque, e.resistencia])).toEqual([['pirata_enterrador', 1, 6], ['pirata_enterrador', 1, 6], ['pirata_enterrador', 1, 6]]);
    expect(tres.r.estado.jugador.oro).toBeGreaterThanOrEqual(6);
    expect(llevaEvento(tres.r, 'cofre')).toBe(true);
    const cuatro = pelear(elegir(enterrando(6), EMBOSCAR), 'victoria', 3);
    expect(cuatro.combate.enemigos.map(e => e.tipo)).toEqual(['pirata_enterrador', 'pirata_enterrador', 'pirata_enterrador', 'grumete']);
    expect(cuatro.combate.enemigos.at(-1)!.resistencia).toBe(2);
    expect(cuatro.r.estado.jugador.oro).toBeGreaterThanOrEqual(8);
    const huido = pelear(elegir(enterrando(1), EMBOSCAR), 'huida');
    expect(huido.r.estado.jugador.oro).toBe(0);
    expect(llevaEvento(huido.r, 'cofre')).toBe(false);
  });

  it('espiar: superado, desentierras el cofre sin pelear; fallado, pelea normal (sin sorpresa)', () => {
    const visto = elegir(enterrando(1), ESPIAR, [1, 4]);
    expect(leido(visto)).toContain('desentierras el cofre');
    expect(llevaEvento(visto, 'cofre')).toBe(true);
    expect(visto.estado.mundo.combate ?? null).toBeNull();
    const pillado = elegir(enterrando(1), ESPIAR, 6);
    expect(leido(pillado)).toContain('Te han visto');
    expect(pelear(pillado, 'victoria').combate.sorpresa).toBeNull();
  });

  it('negociar insinúa la fama y suma toda la fama: 1-3 pelea · 4-6 marcharte o pelear · 7-8 oro · 9+ se unen y el cofre', () => {
    const pelea = elegir(enterrando(1), NEGOCIAR, 2);
    expect(leido(pelea)).toContain('dónde han oído tu nombre');
    expect(vistaDelEvento(pelea.estado)!.modo).toBe('combate');
    const marcharte = elegir(enterrando(1), NEGOCIAR, 5);
    expect(opciones(marcharte)).toEqual(['Marcharte', 'Luchar con ellos por el cofre']);
    const oro = elegir(enterrando(1, enTierra({ fama: 3 })), NEGOCIAR, 5); // 5 + 3 = 8
    expect(oro.estado.jugador.oro).toBeGreaterThanOrEqual(10);
    const legendario = elegir(enterrando(1, enTierra({ fama: 8 })), NEGOCIAR, [1, 3]); // 1 + 8 = 9
    expect(legendario.estado.jugador.tripulacion).toBeGreaterThan(20);
    expect(llevaEvento(legendario, 'cofre')).toBe(true);
    // con fama 3, un 1 ya no es pelea (1 + 3 = 4)
    expect(opciones(elegir(enterrando(1, enTierra({ fama: 3 })), NEGOCIAR, 1))).toEqual(['Marcharte', 'Luchar con ellos por el cofre']);
  });

  it('el cofre: 1 el poder de la amistad · 2-5 cofre · 6 el ídolo antediluviano (si ya lo tienes o lo vendiste, cofre)', () => {
    const amistad = elegir(enterrando(1), ESPIAR, [1, 1]);
    expect(amistad.estado.jugador.condiciones.map(c => c.id)).toEqual(['poder_de_la_amistad']);
    expect(llevaEvento(elegir(enterrando(1), ESPIAR, [1, 5]), 'cofre')).toBe(true);
    const idolo = elegir(enterrando(1), ESPIAR, [1, 6]);
    expect(idolo.estado.jugador.inventario.map(o => o.id)).toEqual(['idolo_antediluviano']);
    const yaLoTiene = elegir(enterrando(1, enTierra({ inventario: [{ id: 'idolo_antediluviano' }] })), ESPIAR, [1, 6]);
    expect(yaLoTiene.estado.jugador.inventario.map(o => o.id)).toEqual(['idolo_antediluviano']);
    expect(llevaEvento(yaLoTiene, 'cofre')).toBe(true);
    const vendido = elegir(enterrando(1, enTierra({}, { idolo_antediluviano_vendido: true })), ESPIAR, [1, 6]);
    expect(vendido.estado.jugador.inventario).toEqual([]);
    expect(llevaEvento(vendido, 'cofre')).toBe(true);
  });

  it('el poder de la amistad: al llegar a un puerto, alguien quiere unirse gratis (se pregunta)', () => {
    expect(CONDICIONES.find(c => c.id === 'poder_de_la_amistad')!.alLlegar).toEqual({ lugar: 'puerto', evento: 'poder_de_la_amistad' });
    const r = lanzarEventos(enTierra(), ['poder_de_la_amistad'], new Dados(3));
    const v = vistaDelEvento(r.estado)!;
    expect(v.opciones!.map(o => o.texto).at(-1)).toBe('Mejor no');
    const unido = elegirOpcion(r.estado, 0, new Dados(3));
    expect(unido.estado.jugador.seguidores).toHaveLength(1);
    expect(unido.estado.jugador.oro).toBe(0);
  });
});
