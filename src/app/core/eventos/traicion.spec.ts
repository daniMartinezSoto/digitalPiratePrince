import { Dados } from '../dados/dados';
import { ponerTrampaOculta } from '../dados/trampa-oculta';
import type { Estado } from '../estado/estado';
import type { Seguidor } from '../estado/seguidor';
import { casillaInicialDelBarco, mapaDeLaPartida } from '../mapa/donde-estas';
import { crearPartida } from '../partida/crear-partida';
import { cerrarCombateDelEvento, continuarEvento, elegirOpcion, empezarCombateDelEvento, lanzarEventos, vistaDelEvento, type ResultadoMotor } from './motor';

// TRAICIÓN (E030, 22-dic). Te avisan de que no te fíes de un seguidor al azar (ni inseparables, ni el hermano, ni el mono;
// sin ninguno, tu contramaestre). Eliges:
//   - Deshacerte de él: se va (el contramaestre se lleva 2d6 de tripulación). Sin tirada.
//   - Hablar (Ingenio; con un diplomático que no sea el sospechoso, −1 al dado y sale su nombre): superado, se arregla;
//     fallado, la tirada con −1.
//   - Esperar: la tirada tal cual.
// 1d6: 1 motín (el sospechoso se va) · 2 motín con +1 (se va) · 3 veneno, −1d6 de vida, puede matar (se va) · 4 un asesino
// a sueldo 2/8, sin huida · 5 falsa alarma · 6 fiesta en tu honor. Con el escarmiento del cabecilla, no hay motín.
const DESHACERTE = 0, HABLAR = 1, ESPERAR = 2;
const base = crearPartida(1, 'Prueba').estado;
const barco = casillaInicialDelBarco(mapaDeLaPartida(base))!;
const seguidor = (tipo: string, nombre: string, extra: Partial<Seguidor> = {}): Seguidor => ({ id: `${tipo}_${nombre}`, tipo, nombre, ataque: 1, resistencia: 8, resistenciaMaxima: 8, habilidades: [], ...extra });
const BRUNO = seguidor('forzudo', 'Bruno');

function aBordo(seguidores: Seguidor[] = [BRUNO], cambios: Partial<Estado['jugador']> = {}, banderas: Record<string, boolean> = {}): Estado {
  return {
    ...base,
    jugador: { ...base.jugador, sobrenombre: 'el_fuerte', ingenio: 3, vida: 18, tripulacion: 30, inventario: [], condiciones: [], seguidores, ...cambios },
    mundo: { ...base.mundo, fase: 'accion', banderas, marcas: [], posicion: { ...barco }, posicionBarco: { ...barco } },
  };
}
function conDados(fijados: number[]): Dados {
  const dados = new Dados(3);
  ponerTrampaOculta(dados, fijados);
  return dados;
}
const empezar = (e: Estado = aBordo()) => lanzarEventos(e, ['traicion'], new Dados(1));
const elegir = (r: ResultadoMotor, i: number, ...fijados: number[]) => elegirOpcion(r.estado, i, conDados(fijados));
const vista = (r: ResultadoMotor) => vistaDelEvento(r.estado)!;
const leido = (r: ResultadoMotor) => [...vista(r).anteriores.map(a => a.texto), vista(r).texto].join(' | ');
const nombres = (r: ResultadoMotor) => r.estado.jugador.seguidores.map(s => s.nombre);
const seguir = (r: ResultadoMotor) => continuarEvento(r.estado, new Dados(1));
const pila = (r: ResultadoMotor) => r.estado.mundo.pilaEventos.map(m => `${m.evento}:${m.paso}`);

describe('traición (E030)', () => {
  it('el sospechoso tiene nombre, y es uno de los que pueden traicionarte', () => {
    expect(leido(empezar())).toContain('no te fíes de Bruno');
    const intocables = [seguidor('mono', 'Coco'), seguidor('nativo', 'Yaruma', { inseparable: true }), seguidor('forzudo', 'Hermano', { vital: true })];
    for (let s = 1; s <= 30; s++) {
      const r = lanzarEventos(aBordo([...intocables, BRUNO]), ['traicion'], new Dados(s));
      expect(leido(r)).toContain('no te fíes de Bruno');
    }
    expect(leido(empezar(aBordo(intocables)))).toContain('no te fíes de tu contramaestre');
    expect(vista(empezar()).opciones!.map(o => o.texto)).toEqual(['No correr riesgos: deshacerte de Bruno', 'Hablar con Bruno (chequeo de Ingenio)', 'Esperar a ver qué pasa']);
  });

  it('deshacerte de él: se va justo él (aunque haya otro del mismo tipo); el contramaestre se lleva marineros', () => {
    const dos = [BRUNO, seguidor('forzudo', 'Otro')];
    const r = lanzarEventos(aBordo(dos), ['traicion'], new Dados(1));
    const quien = /no te fíes de (\w+)/.exec(leido(r))![1];
    expect(nombres(elegir(r, DESHACERTE))).toEqual(dos.map(s => s.nombre).filter(n => n !== quien));
    const contramaestre = elegir(empezar(aBordo([])), DESHACERTE);
    expect(leido(contramaestre)).toContain('unos cuantos se han marchado');
    expect(contramaestre.estado.jugador.tripulacion).toBeLessThan(30);
  });

  it('hablar: superado, se arregla y Bruno se queda; fallado, la tirada con −1 (un 2 es un motín sin apoyo)', () => {
    const bien = elegir(empezar(), HABLAR, 1);
    expect(leido(bien)).toContain('no había nada que no se pudiera arreglar');
    expect(nombres(bien)).toEqual(['Bruno']);
    const mal = elegir(empezar(), HABLAR, 6, 2);
    expect(leido(mal)).toContain('lo niega todo');
    expect(leido(mal)).toContain('media tripulación');
  });

  it('con un diplomático, sale su nombre y el chequeo es más fácil; si el sospechoso es él, no ayuda', () => {
    const cosme = seguidor('diplomatico', 'Cosme');
    const r = lanzarEventos(aBordo([cosme, seguidor('mono', 'Coco')]), ['traicion'], new Dados(1));
    expect(leido(r)).toContain('no te fíes de Cosme');
    expect(vista(r).opciones![HABLAR].texto).toBe('Hablar con Cosme (chequeo de Ingenio)');
    const conAyuda = lanzarEventos(aBordo([BRUNO, cosme]), ['traicion'], new Dados(4));
    const sospechoso = /no te fíes de (\w+)/.exec(leido(conAyuda))![1];
    if (sospechoso === 'Bruno') {
      expect(leido(conAyuda)).toContain('Cosme se ofrece a acompañarte');
      expect(vista(conAyuda).opciones![HABLAR].texto).toBe('Hablar con Bruno, con ayuda de Cosme (chequeo de Ingenio, más fácil)');
      expect(leido(elegir(conAyuda, HABLAR, 4))).toContain('Con Cosme a tu lado');
    }
    let vistoConAyuda = false;
    for (let s = 1; s <= 20; s++) {
      const x = lanzarEventos(aBordo([BRUNO, cosme]), ['traicion'], new Dados(s));
      if (leido(x).includes('no te fíes de Bruno')) {
        vistoConAyuda = true;
        expect(leido(elegir(x, HABLAR, 4))).toContain('Con Cosme a tu lado');
        expect(leido(elegir(x, HABLAR, 5, 5))).toContain('Ni con la ayuda de Cosme');
      } else expect(leido(x)).not.toContain('se ofrece a acompañarte');
    }
    expect(vistoConAyuda).toBe(true);
    expect(leido(elegir(empezar(), HABLAR, 4, 5))).toContain('lo niega todo');
  });

  it('1 y 2: Bruno huye y empieza el motín (con el 2, con +1 al dado del motín)', () => {
    const uno = elegir(empezar(), ESPERAR, 1);
    expect(nombres(uno)).toEqual([]);
    expect(leido(uno)).toContain('deja el motín en marcha');
    expect(pila(seguir(uno))).toEqual(['motin:que_haces']);
    expect(leido(seguir(uno))).toContain('Con el motín al descubierto');
    const sinApoyo = elegirOpcion(seguir(uno).estado, 3, conDados([5]));
    expect(leido(sinApoyo)).toContain('Los indecisos se ponen de tu parte');
    const dos = elegir(empezar(), ESPERAR, 2);
    expect(nombres(dos)).toEqual([]);
    const conApoyo = elegirOpcion(seguir(dos).estado, 3, conDados([5]));
    expect(leido(conApoyo)).toContain('Contra todo pronóstico');
  });

  it('con el escarmiento del cabecilla, no hay motín (y se gasta)', () => {
    const r = seguir(elegir(empezar(aBordo([BRUNO], {}, { escarmiento_del_cabecilla: true })), ESPERAR, 2));
    expect(leido(r)).toContain('cómo acabó el último cabecilla');
    expect(r.estado.mundo.banderas['escarmiento_del_cabecilla']).toBeUndefined();
    expect(nombres(r)).toEqual([]);
  });

  it('3: veneno; Bruno se va, −1d6 de vida, y puede matarte', () => {
    const r = elegir(empezar(), ESPERAR, 3);
    expect(nombres(r)).toEqual([]);
    expect(r.estado.jugador.vida).toBeLessThan(18);
    const muerto = elegir(empezar(aBordo([BRUNO], { vida: 1 })), ESPERAR, 3);
    expect(muerto.estado.mundo.finPartida).toMatchObject({ resultado: 'derrota' });
  });

  it('4: un asesino a sueldo 2/8, sin huida; Bruno se queda', () => {
    const r = elegir(empezar(), ESPERAR, 4);
    expect(leido(r)).toContain('No era Bruno');
    const lucha = empezarCombateDelEvento(r.estado, new Dados(1)).estado;
    const c = lucha.mundo.combate!;
    expect([c.puedeHuir, c.enemigos.map(e => [e.tipo, e.ataque, e.resistencia])]).toEqual([false, [['asesino_a_sueldo', 2, 8]]]);
    const fin = cerrarCombateDelEvento({ ...lucha, mundo: { ...lucha.mundo, combate: { ...c, resultado: 'victoria', enemigos: c.enemigos.map(e => ({ ...e, resistencia: 0 })) } } }, new Dados(1));
    expect(leido(fin)).toContain('adelanto del encargo');
    expect(nombres(fin)).toEqual(['Bruno']);
  });

  it('5 falsa alarma y 6 la fiesta; Bruno se queda', () => {
    expect(nombres(elegir(empezar(), ESPERAR, 5))).toEqual(['Bruno']);
    const fiesta = elegir(empezar(), ESPERAR, 6);
    expect(leido(fiesta)).toContain('quien lo organizaba todo era Bruno');
    expect(nombres(fiesta)).toEqual(['Bruno']);
  });
});
