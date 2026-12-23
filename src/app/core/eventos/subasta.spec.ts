import { Dados } from '../dados/dados';
import { ponerTrampaOculta } from '../dados/trampa-oculta';
import type { Estado } from '../estado/estado';
import { crearPartida } from '../partida/crear-partida';
import { elegirOpcion, lanzarEventos, seguirConElEvento, vistaDelEvento, type ResultadoMotor } from './motor';
import { validarEvento } from './validar-evento';
import type { Evento } from './evento';

// SUBASTA CLANDESTINA (E084, 23-dic). Dos lotes seguidos, al azar entre quince (solo los que te sirven, nunca el mismo dos
// veces). En cada uno: dejarlo pasar, o ver su precio de salida (baratos 1d6×10, buenos +30, legendarios +60) y pujar: 1d6,
// 5-6 te lo llevas; si no, sube 10 y decides otra vez; o plantarte. Entradas: almacén (puerto, taberna), gobernador y guarida.
const base = crearPartida(1, 'Prueba').estado;
const PUERTO = { col: 6, fila: 2 };
const en = (cambios: Partial<Estado['jugador']> = {}): Estado => ({
  ...base,
  jugador: { ...base.jugador, sobrenombre: 'el_fuerte', oro: 500, inventario: [], seguidores: [], condiciones: [], ...cambios },
  mundo: { ...base.mundo, fase: 'accion', marcas: [], banderas: {}, posicion: { ...PUERTO }, posicionBarco: { ...PUERTO } },
});
function conDados(fijados: number[], semilla = 3): Dados {
  const dados = new Dados(semilla);
  ponerTrampaOculta(dados, fijados);
  return dados;
}
const vista = (r: ResultadoMotor) => vistaDelEvento(r.estado)!;
const leido = (r: ResultadoMotor) => [...vista(r).anteriores.map(a => a.texto), vista(r).texto].join(' | ');
const lote = (r: ResultadoMotor) => vista(r).opciones![0].texto;
const elegir = (r: ResultadoMotor, i: number, fijados: number[] = []) => elegirOpcion(r.estado, i, conDados(fijados));
const empezar = (e: Estado = en(), semilla = 1) => lanzarEventos(e, ['subasta_secreta'], new Dados(semilla));
/** Una subasta cuyo primer lote empieza así. */
function conLote(empieza: string, e: Estado = en()): ResultadoMotor {
  for (let s = 1; s <= 400; s++) {
    const r = empezar(e, s);
    if (lote(r).startsWith(empieza)) return r;
  }
  throw new Error(`nunca sale «${empieza}»`);
}
const precio = (r: ResultadoMotor) => Number(/en (\d+) monedas/.exec(leido(r))![1]);

describe('subasta clandestina (E084)', () => {
  it('entradas: el almacén; en palacio con el gobernador; en la guarida abandonada', () => {
    expect(leido(empezar())).toContain('almacén abandonado');
  });

  it('dos lotes, nunca el mismo, y solo de los que te sirven', () => {
    const vistos = new Set<string>();
    for (let s = 1; s <= 80; s++) {
      const r = empezar(en(), s);
      expect(vista(r).opciones!.map(o => o.texto)[1]).toBe('Dejar pasar este lote');
      const primero = lote(r);
      const segundo = elegir(r, 1);
      expect(lote(segundo)).not.toBe(primero);
      expect(vista(segundo).opciones![1].texto).toBe('Dejar pasar este lote y marcharte');
      vistos.add(primero);
    }
    expect(vistos.size).toBe(15);
    const lleno: Partial<Estado['jugador']> = {
      condiciones: [{ id: 'amuleto_maldito', partes: ['carisma', 'manos_torpes'] }, { id: 'canones_buenos' }, { id: 'velas_nuevas' }, { id: 'patente_de_corso' }],
      inventario: [{ id: 'idolo_antediluviano' }, { id: 'mano_de_mono', usosRestantes: 2 }, { id: 'amuleto_del_destino', usosRestantes: 1 }],
    };
    for (let s = 1; s <= 60; s++) {
      // (Con la mano de mono, antes te pregunta si quieres evitar el evento.)
      const r = seguirConElEvento(empezar(en(lleno), s).estado, new Dados(s));
      for (const t of [lote(r), lote(elegir(r, 1))]) expect(t).not.toMatch(/amuleto vudú|Cañones|Velas|patente|ídolo|mano de mono|amuleto del destino/);
    }
  });

  it('precios de salida por tramos', () => {
    const rango = (empieza: string) => {
      const precios = new Set<number>();
      for (let s = 1; s <= 30; s++) precios.add(precio(elegirOpcion(conLote(empieza).estado, 0, new Dados(s))));
      return [Math.min(...precios), Math.max(...precios)];
    };
    expect(rango('Un lote de mapas')).toEqual([10, 60]);
    expect(rango('Una pistola')).toEqual([40, 90]);
    expect(rango('El ídolo')).toEqual([70, 120]);
  });

  it('pujar: con 1-4 alguien da más (+10) y vuelves a decidir; con 5-6 lo pagas y es tuyo; plantarte, al segundo lote', () => {
    const salida = elegir(conLote('Una pistola'), 0);
    const p = precio(salida);
    const sube = elegir(salida, 0, [3]);
    expect(leido(sube)).toContain(`El precio sube a ${p + 10} monedas`);
    expect(vista(sube).opciones!.map(o => o.texto)).toEqual([`Pujar: ${p + 10} monedas de oro`, 'Plantarte']);
    const gana = elegir(sube, 0, [6]);
    expect(gana.estado.jugador.oro).toBe(500 - p - 10);
    expect(gana.estado.jugador.inventario.map(o => o.id)).toEqual(['pistola_de_gran_calidad']);
    expect(leido(gana)).toContain('Sale a subasta el segundo lote');
    const plantado = elegir(salida, 1);
    expect(leido(plantado)).toContain('Que se lo lleve otro');
    expect(plantado.estado.jugador.oro).toBe(500);
  });

  it('sin oro para el precio, o sin sitio para el objeto, no se puede pujar', () => {
    const pobre = elegir(conLote('Una pistola', en({ oro: 39 })), 0);
    expect(vista(pobre).opciones!.map(o => o.disponible)).toEqual([false, true]);
    const lleno = elegir(conLote('Una pistola', en({ inventario: Array.from({ length: 6 }, () => ({ id: 'ron' })) })), 0);
    expect(vista(lleno).opciones![0]).toMatchObject({ disponible: false, motivo: 'no_cabe' });
  });

  it('un seguidor: se une con su nombre, o le dejas marchar (el oro ya está pagado)', () => {
    const gana = elegir(elegir(conLote('Un navegante'), 0), 0, [5]);
    const nombre = /Se llama ([^,]+),/.exec(leido(gana))![1];
    expect(elegir(gana, 0).estado.jugador.seguidores.map(s => [s.nombre, s.tipo])).toEqual([[nombre, 'navegante']]);
    const suelto = elegir(gana, 1);
    expect(leido(suelto)).toContain('es libre de irse');
    expect(suelto.estado.jugador.seguidores).toEqual([]);
  });

  it('las mejoras del barco y los lotes a ciegas', () => {
    expect(elegir(elegir(conLote('Cañones'), 0), 0, [5]).estado.jugador.condiciones.map(c => c.id)).toEqual(['canones_buenos']);
    expect(JSON.stringify(elegir(elegir(conLote('Un cofre'), 0), 0, [5]).estado.mundo.pilaEventos)).toContain('"cofre"');
    const mapas = elegir(elegir(conLote('Un lote de mapas'), 0), 0, [5]);
    expect(JSON.stringify(mapas.estado.mundo.pilaEventos)).toContain('mapa_misterioso');
  });

  it('al acabar el segundo lote, se acaba', () => {
    expect(leido(elegir(elegir(empezar(), 1), 1))).toContain('La subasta termina');
  });

  it('el revisor: "sinRepetirDe" pide otro paso con el mismo sorteo, y "subirCantidad" pide una cantidad', () => {
    const tres = [{ texto: 'a' }, { texto: 'b' }, { texto: 'c' }, { texto: 'n', siempre: true }];
    const evento = (pasos: object) => validarEvento({ id: 'prueba', titulo: 'Prueba', pasos } as unknown as Evento).join(' ');
    expect(evento({ inicio: { opcionesAlAzar: 1, opciones: tres.map(o => ({ ...o, paso: 'otro' })) }, otro: { opcionesAlAzar: 1, sinRepetirDe: 'inicio', opciones: tres } })).toBe('');
    expect(evento({ inicio: { opcionesAlAzar: 1, opciones: tres.map(o => ({ ...o, paso: 'otro' })) }, otro: { opcionesAlAzar: 1, sinRepetirDe: 'inicio', opciones: tres.slice(1) } })).toContain('las mismas opciones');
    expect(evento({ inicio: { texto: 'x', subirCantidad: 10 } })).toContain('ningún paso la tira');
  });
});
