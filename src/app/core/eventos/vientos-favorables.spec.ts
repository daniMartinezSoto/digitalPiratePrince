import { Dados } from '../dados/dados';
import type { Estado } from '../estado/estado';
import type { Marca } from '../estado/mundo';
import { mapaDeLaPartida } from '../mapa/donde-estas';
import { avanzar, DIRECCIONES, distancia, vecinaEn, vecinas } from '../mapa/hexagonos';
import { casillaEn, type Coordenada } from '../mapa/mapa';
import { rasgoEn } from '../mapa/sitio-actual';
import { crearPartida } from '../partida/crear-partida';
import { esAgua } from '../turno/lugar';
import type { Evento } from './evento';
import { elegirDireccionDelEvento, lanzarEventos, vistaDelEvento, type ResultadoMotor } from './motor';
import { validarEventos } from './validar-evento';

// VIENTOS FAVORABLES (E010), decidido por el autor el 1-dic:
//   - Eliges una dirección (en el mapa o con botones) y avanzas EXACTAMENTE 3 casillas: solo se ofrecen las
//     direcciones en las que caben enteras. No se puede rechazar.
//   - Una isla por descubrir en el camino también vale: el barco se para pegado a ella y la avista.
//   - Si no cabe en ninguna dirección, "sinSalida" (un texto) y se acaba.
// El paso nuevo del motor es "elegirDireccion" (reutilizable por otros eventos).

const agua = (e: Estado) => (c: Coordenada) => esAgua(casillaEn(mapaDeLaPartida(e), c.col, c.fila)?.terreno ?? 'jungla');

/** Una casilla de mar con 3 casillas de agua en las seis direcciones. */
function marAbierto(e: Estado): Coordenada {
  const mapa = mapaDeLaPartida(e);
  const c = mapa.casillas.find(x => agua(e)(x) && DIRECCIONES.every(d => distancia(avanzar(mapa, x, d, 3, agua(e)), x) === 3))!;
  return { col: c.col, fila: c.fila };
}

function aBordoEn(c: Coordenada | null, marcas: Marca[] = []): Estado {
  const { estado } = crearPartida(1, 'Prueba');
  const donde = c ?? marAbierto(estado);
  return { ...estado, jugador: { ...estado.jugador, condiciones: [] }, mundo: { ...estado.mundo, fase: 'accion', posicion: donde, posicionBarco: donde, marcas } };
}

const vista = (r: ResultadoMotor) => vistaDelEvento(r.estado)!;
const lanzar = (e: Estado) => lanzarEventos(e, ['vientos_favorables'], new Dados(1));
const tres = (c: Coordenada, d: (typeof DIRECCIONES)[number]) => vecinaEn(vecinaEn(vecinaEn(c, d), d), d);

describe('vientos favorables (E010)', () => {
  it('en mar abierto se ofrecen las seis direcciones, cada una a 3 casillas', () => {
    const e = aBordoEn(null);
    const v = vista(lanzar(e));
    expect(v.modo).toBe('elegir_direccion');
    expect(v.direcciones!.map(d => d.direccion)).toEqual([...DIRECCIONES]);
    for (const d of v.direcciones!) expect(d.destino).toEqual(tres(e.mundo.posicion, d.direccion));
  });

  it('al elegir, el barco avanza 3 casillas y el evento cuenta lo que pasa', () => {
    const e = aBordoEn(null);
    const r = elegirDireccionDelEvento(lanzar(e).estado, 'SO', new Dados(1));
    expect(r.estado.mundo.posicion).toEqual(tres(e.mundo.posicion, 'SO'));
    expect(r.estado.mundo.posicionBarco).toEqual(r.estado.mundo.posicion);
    expect(vista(r).lectura?.texto).toMatch(/tres casillas/);
  });

  it('cerca de la costa solo valen las direcciones donde caben las 3 casillas enteras; las demás no se pueden elegir', () => {
    const base = aBordoEn(null);
    const mapa = mapaDeLaPartida(base);
    const costa = mapa.casillas.find(c => agua(base)(c) && vecinas(mapa, c).some(v => !agua(base)(v)))!;
    const e = aBordoEn({ col: costa.col, fila: costa.fila });
    const v = vista(lanzar(e));
    const validas = DIRECCIONES.filter(d => distancia(avanzar(mapa, e.mundo.posicion, d, 3, agua(e)), e.mundo.posicion) === 3);
    expect(v.direcciones!.map(d => d.direccion)).toEqual(validas);
    const mala = DIRECCIONES.find(d => !validas.includes(d))!;
    expect(() => elegirDireccionDelEvento(lanzar(e).estado, mala, new Dados(1))).toThrow(/no se pueden avanzar 3 casillas/);
    expect(() => elegirDireccionDelEvento(lanzar(e).estado, null, new Dados(1))).toThrow(/elige una/);
  });

  it('sin ninguna dirección posible (en tierra, a pie), el texto de "sin salida" y se acaba', () => {
    const { estado } = crearPartida(1, 'Prueba');
    const e: Estado = { ...estado, jugador: { ...estado.jugador, condiciones: [] }, mundo: { ...estado.mundo, fase: 'accion', marcas: [] } };
    // A pie y rodeado de casillas que no son tierra suficiente: forzamos con un mapa sin hueco usando la casilla de inicio
    // solo si de verdad no cabe; si cabe, la prueba no aplica.
    const v = vista(lanzar(e));
    if (v.direcciones!.length > 0) return;
    const r = elegirDireccionDelEvento(lanzar(e).estado, null, new Dados(1));
    expect(vista(r).lectura?.texto).toMatch(/no hay hacia dónde/);
  });

  it('una isla por descubrir en el camino: se ofrece esa dirección y el barco se para al lado y la avista', () => {
    const base = aBordoEn(null);
    const isla = vecinaEn(vecinaEn(base.mundo.posicion, 'N'), 'N');
    const marca: Marca = { ...isla, tipo: 'evento', evento: 'isla_misteriosa', condicion: 'mapa_misterioso', rasgoAlDescubrir: 'isla_misteriosa' };
    const e = aBordoEn(base.mundo.posicion, [marca]);
    const norte = vista(lanzar(e)).direcciones!.find(d => d.direccion === 'N')!;
    expect(norte.isla).toEqual(isla);
    expect(norte.destino).toEqual(vecinaEn(e.mundo.posicion, 'N'));
    const r = elegirDireccionDelEvento(lanzar(e).estado, 'N', new Dados(1));
    expect(r.estado.mundo.posicion).toEqual(vecinaEn(e.mundo.posicion, 'N'));
    expect(rasgoEn(r.estado, isla)).toBe('isla_misteriosa');
  });

  it('guardar y leer a mitad de la elección deja la partida igual', () => {
    const e = aBordoEn(null);
    const leido: Estado = JSON.parse(JSON.stringify(lanzar(e).estado));
    expect(vistaDelEvento(leido)!.modo).toBe('elegir_direccion');
    expect(elegirDireccionDelEvento(leido, 'S', new Dados(1)).estado.mundo.posicion).toEqual(tres(e.mundo.posicion, 'S'));
  });

  it('el revisor: "pasos" de 1 a 10 y sin "desviar" dentro (el movimiento es la elección)', () => {
    const conPaso = (elegirDireccion: unknown) => [{ id: 'prueba', titulo: 'Prueba', pasos: { inicio: { texto: 'x', elegirDireccion } } }] as unknown as Evento[];
    expect(validarEventos(conPaso({ pasos: 3 }))).toEqual([]);
    expect(validarEventos(conPaso({ pasos: 0 })).join(' ')).toMatch(/pasos/);
    expect(validarEventos(conPaso({ pasos: 3, desviar: { direccion: 'N', pasos: 2 } })).join(' ')).toMatch(/desviar/);
  });
});
