import { Dados } from '../dados/dados';
import { ponerTrampaOculta } from '../dados/trampa-oculta';
import type { Estado } from '../estado/estado';
import { crearPartida } from '../partida/crear-partida';
import { llegar } from '../viaje/llegar';
import { continuarEvento, elegirOpcion, lanzarEventos, vistaDelEvento, type ResultadoMotor } from './motor';

// CONTRABANDISTA (E083, 22-dic). Inviertes 10, 25, 50, 100 o 150 (o nada) y 1d6: 1 lo pierdes y debes 50 a sus socios, que te
// esperan en el próximo puerto (si no los tienes, arrestado) · 2 lo pierdes · 3 la mitad · 4 lo recuperas · 5 el doble · 6 el triple.
const base = crearPartida(1, 'Prueba').estado;
const PUERTO = { col: 6, fila: 2 };
const en = (oro: number, cambios: Partial<Estado['jugador']> = {}): Estado => ({
  ...base,
  jugador: { ...base.jugador, sobrenombre: 'el_fuerte', oro, inventario: [], seguidores: [], condiciones: [], ...cambios },
  mundo: { ...base.mundo, fase: 'accion', marcas: [], banderas: {}, posicion: { ...PUERTO }, posicionBarco: { ...PUERTO } },
});
function conDados(fijados: number[]): Dados {
  const dados = new Dados(3);
  ponerTrampaOculta(dados, fijados);
  return dados;
}
const empezar = (e: Estado) => lanzarEventos(e, ['contrabandista'], new Dados(1));
const vista = (r: ResultadoMotor) => vistaDelEvento(r.estado)!;
const leido = (r: ResultadoMotor) => [...vista(r).anteriores.map(a => a.texto), vista(r).texto].join(' | ');
const INVERSIONES = [10, 25, 50, 100, 150];
const invertir = (oro: number, cuanto: number, dado: number) => elegirOpcion(empezar(en(oro)).estado, INVERSIONES.indexOf(cuanto), conDados([dado]));

describe('contrabandista (E083)', () => {
  it('se invierte 10, 25, 50, 100 o 150, solo lo que tengas; no meterte no cuesta nada', () => {
    expect(vista(empezar(en(60))).opciones!.map(o => [o.texto, o.disponible])).toEqual([
      ['Invertir 10 monedas de oro', true], ['Invertir 25 monedas de oro', true], ['Invertir 50 monedas de oro', true],
      ['Invertir 100 monedas de oro', false], ['Invertir 150 monedas de oro', false], ['No meterte en negocios', true],
    ]);
    expect(elegirOpcion(empezar(en(60)).estado, 5, new Dados(1)).estado.jugador.oro).toBe(60);
  });

  it.each([[2, 0], [3, 25], [4, 50], [5, 100], [6, 150]])('con un %i, de 50 invertidos vuelven %i', (dado, vuelven) => {
    expect(invertir(200, 50, dado).estado.jugador.oro).toBe(150 + vuelven);
  });

  it('la mitad de 25 es 12', () => {
    expect(invertir(100, 25, 3).estado.jugador.oro).toBe(87);
  });

  it('con un 1: lo pierdes y debes 50, que te cobran en el próximo puerto', () => {
    const r = invertir(200, 100, 1);
    expect(r.estado.jugador.oro).toBe(100);
    expect(r.estado.jugador.condiciones.map(c => c.id)).toEqual(['deuda_del_contrabandista']);
    const llegada = llegar(r.estado, { lugar: 'puerto' }, new Dados(1));
    expect(llegada.eventos).toEqual(['cobro_de_la_deuda']);
    expect(llegada.estado.jugador.condiciones).toEqual([]);
  });

  it('el cobro: con 50 pagas; sin ellos, a la cárcel por la entrada de las deudas', () => {
    const paga = lanzarEventos(en(60), ['cobro_de_la_deuda'], new Dados(1));
    expect(paga.estado.jugador.oro).toBe(10);
    expect(leido(paga)).toContain('Se marchan sin despedirse');
    const sin = lanzarEventos(en(49), ['cobro_de_la_deuda'], new Dados(1));
    expect(sin.estado.jugador.oro).toBe(49);
    const carcel = continuarEvento(sin.estado, new Dados(1));
    expect(leido(carcel)).toContain('Los socios del contrabandista no perdonan las deudas');
    expect(carcel.estado.mundo.prision).toBeDefined();
  });

  it('con el bigote falso, los matones no te encuentran', () => {
    const sin = lanzarEventos(en(0, { inventario: [{ id: 'bigote_falso' }] }), ['cobro_de_la_deuda'], new Dados(1));
    const bigote = continuarEvento(sin.estado, new Dados(1));
    const libre = elegirOpcion(bigote.estado, 0, new Dados(1));
    expect(leido(libre)).toContain('buscan a su deudor por todo el muelle');
    expect(libre.estado.mundo.prision).toBeUndefined();
  });
});
