import { Dados } from '../dados/dados';
import { ponerTrampaOculta } from '../dados/trampa-oculta';
import type { Estado } from '../estado/estado';
import { crearPartida } from '../partida/crear-partida';
import { llegar } from '../viaje/llegar';
import { continuarEvento, elegirOpcion, lanzarEventos, vistaDelEvento, type ResultadoMotor } from './motor';

// MOTÍN A BORDO (E019, 18-dic). Sale en alta mar, en un descuido a bordo y al pasar hambre (también en tierra: la
// tripulación te ha ido a buscar). Eliges: el cabecilla (Fuerza: +1 a la tirada; fallar, −4 de vida) · hablar (Ingenio:
// +1 / −1) · repartir 50 de oro (se acaba) · observar (la tirada, sin más). 1d6: 1 la quilla, 1 PV y a la cárcel · 2 la
// mitad de la vida y a la cárcel · 3 −2d6 trip. (1d6 si te quedan 10 o menos) y bodega · 4 acuerdo · 5 fiesta si quieres · 6 +1 fama (una vez por
// partida; luego, 2d6 marineros en el próximo puerto). Con 5-6, qué haces con el cabecilla: perdonarle (1d6 marineros en
// el próximo puerto) o librarte de él (−1 trip., y el próximo motín no ocurre: bandera que el jugador no ve).
const [CABECILLA, HABLAR, ORO, OBSERVAR] = [0, 1, 2, 3];
const base = crearPartida(1, 'Prueba').estado;

function estadoCon(cambios: Partial<Estado['jugador']> = {}, enTierra = false, banderas: Estado['mundo']['banderas'] = {}): Estado {
  return {
    ...base,
    jugador: { ...base.jugador, sobrenombre: 'el_fuerte', fuerza: 3, ingenio: 3, vida: 18, oro: 50, fama: 2, tripulacion: 20, inventario: [], seguidores: [], condiciones: [], ...cambios },
    mundo: { ...base.mundo, fase: 'comida', posicion: enTierra ? { ...base.mundo.posicion } : { ...base.mundo.posicionBarco }, banderas },
  };
}
const empezar = (e: Estado = estadoCon()) => lanzarEventos(e, ['motin'], new Dados(1));
const vista = (r: ResultadoMotor) => vistaDelEvento(r.estado)!;
const leido = (r: ResultadoMotor) => [...vista(r).anteriores.map(a => a.texto), vista(r).texto].join(' | ');
function elegir(r: ResultadoMotor, i: number, fijados: number[] = []): ResultadoMotor {
  const dados = new Dados(7);
  ponerTrampaOculta(dados, fijados);
  return elegirOpcion(r.estado, i, dados);
}
const observar = (dado: number, e?: Estado) => elegir(empezar(e), OBSERVAR, [dado]);
const bonoDe = (r: ResultadoMotor) => [...vista(r).anteriores, ...(vista(r).lectura ? [vista(r).lectura!] : [])].find(l => l.tirada)!.tirada!.modificador;
const seguir = (r: ResultadoMotor) => continuarEvento(r.estado, new Dados(7));

describe('motín a bordo (E019)', () => {
  it('a bordo y en tierra, la misma historia con otra entrada', () => {
    expect(leido(empezar())).toContain('la cubierta del barco');
    expect(leido(empezar(estadoCon({}, true)))).toContain('ha salido a buscarte');
    expect(vista(empezar()).opciones).toHaveLength(4);
    expect(leido(empezar())).toContain('a menos de un brazo'); // el fuerte
  });

  it('ir a por el cabecilla: superado, +1 a la tirada; fallado, −4 de vida (que puede matarte) y sin −1', () => {
    expect(bonoDe(elegir(empezar(), CABECILLA, [1, 4]))).toBe(1);
    const mal = elegir(empezar(), CABECILLA, [6, 4]);
    expect(bonoDe(mal)).toBe(0);
    expect(mal.estado.jugador.vida).toBe(14);
    expect(elegir(empezar(estadoCon({ vida: 4 })), CABECILLA, [6, 4]).estado.mundo.finPartida).toMatchObject({ resultado: 'derrota' });
  });

  it('hablar: superado, +1 a la tirada; fallado, −1', () => {
    expect(bonoDe(elegir(empezar(), HABLAR, [1, 4]))).toBe(1);
    expect(bonoDe(elegir(empezar(), HABLAR, [6, 4]))).toBe(-1);
  });

  it('repartir 50 de oro: se acaba sin tirada; sin ellas, desactivado', () => {
    const r = elegir(empezar(), ORO);
    expect(r.estado.jugador).toEqual({ ...estadoCon().jugador, oro: 0 });
    expect(seguir(r).terminado).toBe(true);
    expect(vista(empezar(estadoCon({ oro: 49 }))).opciones![ORO]).toMatchObject({ disponible: false, motivo: 'sin_oro' });
  });

  it('1 y 2: a la cárcel, sin morir: con 1 PV o con la mitad de la vida', () => {
    for (const [dado, vida, queda] of [[1, 18, 1], [2, 18, 9], [1, 1, 1], [2, 1, 1]]) {
      const r = observar(dado, estadoCon({ vida }));
      expect(r.estado.jugador.vida).toBe(queda);
      expect(r.estado.mundo.finPartida).toBeNull();
      expect(seguir(r).estado.mundo.prision).toBeDefined();
    }
  });

  it('3: ganas a un alto precio (−2d6 de tripulación) y la bodega', () => {
    const r = observar(3);
    expect(r.estado.jugador.tripulacion).toBeLessThanOrEqual(18);
    expect(seguir(r).estado.mundo.pilaEventos.at(-1)!.evento).toBe('dano_en_la_bodega');
  });

  it('3 con 10 o menos de tripulación: las bajas son 1d6 (ajuste de dificultad, sin decirlo)', () => {
    const bajas = (tripulacion: number) => Array.from({ length: 200 }, (_, i) => {
      const dados = new Dados(i + 1);
      ponerTrampaOculta(dados, [3]);
      return tripulacion - elegirOpcion(empezar(estadoCon({ tripulacion })).estado, OBSERVAR, dados).estado.jugador.tripulacion;
    });
    expect(Math.max(...bajas(10))).toBe(6);
    expect(Math.max(...bajas(11))).toBeGreaterThan(6);
  });

  it('4: un acuerdo, de momento; no pasa nada', () => {
    const r = observar(4);
    expect(r.estado.jugador).toEqual(estadoCon().jugador);
    expect(seguir(r).terminado).toBe(true);
  });

  it('5: a bordo puedes dar una fiesta y después decides sobre el cabecilla; en tierra, directo al cabecilla', () => {
    const fiesta = elegir(observar(5), 0);
    expect(fiesta.estado.mundo.pilaEventos.map(m => m.evento)).toEqual(['motin', 'fiesta']);
    expect(leido(elegir(observar(5), 1))).toContain('Queda el cabecilla');
    expect(leido(observar(5, estadoCon({}, true)))).toContain('Queda el cabecilla');
  });

  it('6: +1 fama la primera vez; después, 2d6 marineros en el próximo puerto', () => {
    const primera = observar(6);
    expect(primera.estado.jugador.fama).toBe(3);
    expect(leido(primera)).toContain('Solo el cabecilla sigue en sus trece');
    const otra = observar(6, estadoCon({}, false, primera.estado.mundo.banderas));
    expect(otra.estado.jugador.fama).toBe(2);
    const enPuerto = llegar(otra.estado, { lugar: 'puerto' }, new Dados(1));
    expect(enPuerto.eventos).toEqual(['marineros_por_tu_mando']);
    const tras = lanzarEventos({ ...enPuerto.estado, mundo: { ...enPuerto.estado.mundo, pilaEventos: [] } }, enPuerto.eventos, new Dados(1));
    expect(tras.estado.jugador.tripulacion).toBeGreaterThanOrEqual(22);
  });

  it('perdonar al cabecilla: 1d6 marineros en el próximo puerto', () => {
    const r = elegir(observar(6), 0);
    expect(r.estado.jugador.tripulacion).toBe(20);
    expect(llegar(r.estado, { lugar: 'puerto' }, new Dados(1)).eventos).toEqual(['marineros_por_tu_clemencia']);
    expect(seguir(r).terminado).toBe(true);
  });

  it('librarte de él: −1 de tripulación y el próximo motín no ocurre (solo ese); no se le dice al jugador', () => {
    const r = elegir(observar(6), 1);
    expect(r.estado.jugador.tripulacion).toBe(19);
    expect(r.cambios.map(c => c.tipo)).toEqual(['recurso']);
    const libre = seguir(r).estado;
    const siguiente = lanzarEventos(libre, ['motin'], new Dados(1));
    expect(leido(siguiente)).toContain('cómo acabó el último cabecilla');
    const despues = seguir(siguiente);
    expect(despues).toMatchObject({ terminado: true });
    expect(despues.estado.jugador).toEqual(libre.jugador);
    expect(vista(lanzarEventos(despues.estado, ['motin'], new Dados(1))).opciones).toHaveLength(4); // y vuelve a la normalidad
  });

  it('en tierra no hay borda: lo abandonas', () => {
    const r = observar(6, estadoCon({}, true));
    expect(vista(r).opciones!.map(o => o.texto)).toEqual(['Perdonarle', 'Abandonarlo aquí a su suerte (−1 de tripulación)']);
  });
});
