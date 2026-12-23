import { Dados } from '../dados/dados';
import { ponerTrampaOculta } from '../dados/trampa-oculta';
import type { Estado } from '../estado/estado';
import type { Seguidor } from '../estado/seguidor';
import { mapaDeLaPartida } from '../mapa/donde-estas';
import { rasgoEn } from '../mapa/sitio-actual';
import { crearPartida } from '../partida/crear-partida';
import { esAgua } from '../turno/lugar';
import { elegirOpcion, lanzarEventos, vistaDelEvento, type ResultadoMotor } from './motor';
import { validarEvento } from './validar-evento';
import { aplicarEfectos } from '../efectos/aplicar-efectos';

// BRUJA VUDÚ (E066, 22-dic). Dos favores de tres (o marcharte): anular UNA maldición (−2d6 de vida; sin ninguna, desactivado),
// un ritual (tres al azar de siete, de los que puedes hacer, pagados con sangre) o charlar (1d6: 1 maldición · 2 nada ·
// 3 una visión (1: te maldice y se acaba) · 4-5 el gallo negro: un ritual al azar con un dado menos de sangre · 6 se une; con una bruja en el grupo,
// +1 y el 6 es el gallo). «Ninguno, gracias» gasta el favor. La sangre puede matar.
const base = crearPartida(1, 'Prueba').estado;
const SELVA = mapaDeLaPartida(base).casillas.find(c => !esAgua(c.terreno) && rasgoEn(base, c) === undefined)!;
const PUERTO = { col: 6, fila: 2 };
const LUCIA: Seguidor = { id: 'bruja_vudu_1', tipo: 'bruja_vudu', nombre: 'Lucía', ataque: 2, resistencia: 10, resistenciaMaxima: 10, habilidades: ['magia_vudu'] };
const RITUALES = ['Amuleto de sangre', 'Piel curtida', 'Visión de los espíritus', 'Pacto con los loas', 'Ofrenda a Agwé, el loa del mar', 'El muerto que camina', 'Viaje astral'];

function en(donde: { col: number; fila: number } = SELVA, cambios: Partial<Estado['jugador']> = {}): Estado {
  return {
    ...base,
    jugador: { ...base.jugador, sobrenombre: 'el_fuerte', fuerza: 3, ingenio: 3, vida: 18, vidaMax: 18, inventario: [], seguidores: [], condiciones: [], ...cambios },
    mundo: { ...base.mundo, fase: 'accion', marcas: [], banderas: {}, posicion: { col: donde.col, fila: donde.fila } },
  };
}
function conDados(fijados: number[], semilla = 3): Dados {
  const dados = new Dados(semilla);
  ponerTrampaOculta(dados, fijados);
  return dados;
}
const empezar = (e: Estado = en()) => lanzarEventos(e, ['bruja_vudu'], new Dados(1));
const elegir = (r: ResultadoMotor, i: number, fijados: number[] = [], semilla = 3) => elegirOpcion(r.estado, i, conDados(fijados, semilla));
const vista = (r: ResultadoMotor) => vistaDelEvento(r.estado)!;
const leido = (r: ResultadoMotor) => [...vista(r).anteriores.map(a => a.texto), vista(r).texto].join(' | ');
const opciones = (r: ResultadoMotor) => vista(r).opciones!.map(o => `${o.texto}${o.disponible ? '' : ` [${o.motivo}]`}`);
const pulsar = (r: ResultadoMotor, empieza: string, fijados: number[] = [], semilla = 3) => {
  const i = vista(r).opciones!.findIndex(o => o.texto.startsWith(empieza));
  if (i === -1) throw new Error(`no hay «${empieza}» en ${opciones(r).join(' / ')}`);
  return elegir(r, i, fijados, semilla);
};
const ANULAR = 'Anular', RITUAL = 'Pedirle un ritual', CHARLAR = 'Charlar';
const maldito = (e: Estado = en()) => ({ ...e, jugador: { ...e.jugador, condiciones: [{ id: 'maleficio_del_pirata' }, { id: 'amuleto_maldito', partes: ['carisma', 'manos_torpes'] }] } });

describe('bruja vudú (E066)', () => {
  it('en puerto, un callejón; en tierra, su cabaña. Solo el maldito tiene frase', () => {
    expect(leido(empezar(en(PUERTO)))).toContain('Al fondo de un callejón');
    expect(leido(empezar())).toContain('es el hogar de una bruja vudú');
    expect(leido(empezar({ ...en(), jugador: { ...en().jugador, sobrenombre: 'el_maldito' } }))).toContain('Tú y las maldiciones os conocéis bien');
    expect(opciones(empezar())).toEqual(['Anular una maldición (pagas con tu sangre: −2d6 de vida) [sin_maldicion]', 'Charlar con ella', 'Pedirle un ritual', 'Marcharte']);
  });

  it('dos favores, y se acaba', () => {
    const uno = pulsar(empezar(), CHARLAR, [2]);
    expect(opciones(uno)).toEqual(['Anular una maldición (pagas con tu sangre: −2d6 de vida) [sin_maldicion]', 'Pedirle un ritual', 'Marcharte']);
    const dos = pulsar(uno, RITUAL);
    const fin = pulsar(dos, 'Ninguno');
    expect(leido(fin)).toContain('Ya tienes tus dos favores');
  });

  it('anular: se lleva UNA maldición (la más antigua) y cuesta 2d6 de vida, que puede matarte', () => {
    const r = pulsar(empezar(maldito()), ANULAR);
    expect(r.estado.jugador.condiciones.map(c => c.id)).toEqual(['amuleto_maldito']);
    expect(r.estado.jugador.vida).toBeLessThan(18);
    expect(pulsar(empezar(maldito(en(SELVA, { vida: 1 }))), ANULAR).estado.mundo.finPartida).toMatchObject({ resultado: 'derrota' });
  });

  it('el efecto "quitar todas" de una categoría deja las de otras categorías', () => {
    const e = maldito(en());
    const conOtra = { ...e, jugador: { ...e.jugador, condiciones: [...e.jugador.condiciones, { id: 'escorbuto' }] } };
    const r = aplicarEfectos(conOtra, [{ tipo: 'quitar_condicion', categoria: 'maldicion', todas: true }], new Dados(1));
    expect(r.estado.jugador.condiciones.map(c => c.id)).toEqual(['escorbuto']);
  });

  it('rituales: tres de los siete, distintos según la visita, y "Ninguno, gracias" siempre', () => {
    const vistos = new Set<string>();
    for (let s = 1; s <= 40; s++) {
      const r = pulsar(empezar(), RITUAL, [], s);
      const ops = opciones(r);
      expect(ops).toHaveLength(4);
      expect(ops.at(-1)).toBe('Ninguno, gracias');
      ops.slice(0, 3).forEach(o => vistos.add(o.split(':')[0]));
    }
    expect([...vistos].sort()).toEqual([...RITUALES].sort());
  });

  it('no salen rituales que no puedes hacer: con un amuleto, nunca el Amuleto de sangre', () => {
    for (let s = 1; s <= 40; s++) expect(opciones(pulsar(empezar(maldito()), RITUAL, [], s)).join()).not.toContain('Amuleto de sangre');
  });

  const hacer = (nombre: string, e: Estado = en(), fijados: number[] = [3]) => {
    for (let s = 1; s <= 300; s++) {
      const r = pulsar(empezar(e), RITUAL, [], s);
      if (opciones(r).some(o => o.startsWith(nombre))) return pulsar(r, nombre, fijados);
    }
    throw new Error(`nunca sale ${nombre}`);
  };
  const pila = (r: ResultadoMotor) => JSON.stringify(r.estado.mundo.pilaEventos);

  it('todos cuestan al menos 2d6 de vida (el pacto, 3d6), y se ven en el botón', () => {
    const botones = new Set<string>();
    for (let s = 1; s <= 60; s++) opciones(pulsar(empezar(), RITUAL, [], s)).slice(0, 3).forEach(o => botones.add(o));
    for (const b of botones) expect(b).toMatch(b.startsWith('Pacto') ? /\(−3d6 de vida\)$/ : /\(−2d6 de vida\)$/);
  });

  it('cada ritual cobra su sangre y da lo suyo', () => {
    const piel = hacer('Piel curtida');
    expect(piel.estado.jugador.vidaMax).toBe(20);
    expect(piel.estado.jugador.vida).toBeLessThanOrEqual(16);
    expect(hacer('Visión de los espíritus').estado.jugador.vida).toBeLessThanOrEqual(16);
    expect(pila(hacer('Visión de los espíritus'))).toContain('vision_de_los_espiritus');
    expect(pila(hacer('Amuleto de sangre'))).toContain('amuleto_maldito');
    expect(pila(hacer('Pacto con los loas'))).toContain('"deseo"');
    expect(hacer('Pacto con los loas', en(SELVA, { vida: 2 })).estado.mundo.finPartida).toMatchObject({ resultado: 'derrota' });
    expect(pila(hacer('Viaje astral'))).toContain('viaje_astral');
  });

  it('Agwé: en tierra, una condición que espera al barco', () => {
    const tierra = hacer('Ofrenda a Agwé');
    expect(leido(tierra)).toContain('el viento te estará esperando');
    expect(tierra.estado.jugador.condiciones.map(c => c.id)).toEqual(['ofrenda_a_agwe']);
  });

  it('el muerto que camina: un zombi pirata con nombre de muerto, o devolverlo a su tumba', () => {
    const r = hacer('El muerto que camina');
    const nombre = /Le llaman (Zombi [^.]+)\./.exec(leido(r))![1];
    expect(opciones(r)).toEqual([`Que ${nombre} se una a ti`, 'Devolverlo a su tumba']);
    expect(elegir(r, 0).estado.jugador.seguidores.map(s => [s.nombre, s.tipo, s.ataque, s.resistencia])).toEqual([[nombre, 'zombi_pirata', 2, 7]]);
    expect(elegir(r, 1).estado.jugador.seguidores).toEqual([]);
  });

  it('charlar: 1 te maldice y se acaba · 2 nada · 3 una visión · 4-5 el gallo negro (un ritual al azar, un dado menos) · 6 se une', () => {
    const ofendida = pulsar(empezar(), CHARLAR, [1]);
    expect(leido(ofendida)).toContain('se acabaron los favores');
    expect(ofendida.estado.mundo.pilaEventos.map(m => m.siguiente)).toEqual([{ tipo: 'evento', evento: 'maldicion' }]);
    expect(leido(pulsar(empezar(), CHARLAR, [2]))).toContain('los espíritus no quieren hablar');
    expect(pila(pulsar(empezar(), CHARLAR, [3]))).toContain('vision_de_los_espiritus');
    const vistos = new Set<string>();
    for (let s = 1; s <= 60; s++) {
      const gallo = pulsar(empezar(), CHARLAR, [4], s);
      expect(leido(gallo)).toContain('gallo negro');
      const ops = opciones(gallo);
      expect(ops).toHaveLength(2);
      expect(ops[1]).toBe('Ninguno, gracias');
      vistos.add(ops[0]);
    }
    expect([...vistos].sort()).toEqual([
      'Amuleto de sangre: un amuleto con poder, y con su precio (−1d6 de vida: el gallo pone el resto)',
      'El muerto que camina: un zombi pirata a tu servicio (−1d6 de vida: el gallo pone el resto)',
      'Ofrenda a Agwé, el loa del mar: viento a favor (−1d6 de vida: el gallo pone el resto)',
      'Pacto con los loas: un deseo (−2d6 de vida: el gallo pone el resto)',
      'Piel curtida: +2 de vida máxima (−1d6 de vida: el gallo pone el resto)',
      'Viaje astral: un viaje más allá de tu cuerpo (−1d6 de vida: el gallo pone el resto)',
      'Visión de los espíritus: te muestran un lugar (−1d6 de vida: el gallo pone el resto)',
    ]);
    const une = pulsar(empezar(), CHARLAR, [6]);
    const nombre = /Se llama ([^,]+),/.exec(leido(une))![1];
    expect(elegir(une, 0).estado.jugador.seguidores.map(s => [s.nombre, s.tipo])).toEqual([[nombre, 'bruja_vudu']]);
  });

  it('con una bruja en el grupo: se saludan por su nombre, +1 al charlar y nunca se une otra', () => {
    const conLucia = en(SELVA, { seguidores: [LUCIA] });
    expect(leido(empezar(conLucia))).toContain('Lucía y la bruja se saludan');
    expect(leido(pulsar(empezar(conLucia), CHARLAR, [1]))).toContain('los espíritus no quieren hablar');
    for (const dado of [5, 6]) {
      const r = pulsar(empezar(conLucia), CHARLAR, [dado]);
      expect(leido(r)).toContain('gallo negro');
      expect(leido(r)).not.toContain('Se llama');
    }
  });

  it('el revisor: "opcionesAlAzar" pide una opción con "siempre", y "siempre" pide "opcionesAlAzar"', () => {
    const evento = (inicio: object) => validarEvento({ id: 'prueba', titulo: 'Prueba', pasos: { inicio } });
    const tres = [{ texto: 'a' }, { texto: 'b' }, { texto: 'c' }];
    expect(evento({ opcionesAlAzar: 2, opciones: tres }).join()).toContain('"siempre"');
    expect(evento({ opciones: [...tres, { texto: 'n', siempre: true }] }).join()).toContain('"opcionesAlAzar"');
    expect(evento({ opcionesAlAzar: 2, opciones: [...tres, { texto: 'n', siempre: true }] })).toEqual([]);
  });
});
