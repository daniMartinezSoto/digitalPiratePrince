import { Dados } from '../dados/dados';
import { ponerTrampaOculta } from '../dados/trampa-oculta';
import type { Estado } from '../estado/estado';
import type { Seguidor } from '../estado/seguidor';
import { mapaDeLaPartida } from '../mapa/donde-estas';
import { rasgoEn } from '../mapa/sitio-actual';
import { crearPartida } from '../partida/crear-partida';
import { esAgua } from '../turno/lugar';
import { continuarEvento, elegirOpcion, lanzarEventos, vistaDelEvento, type ResultadoMotor } from './motor';

// CARTÓGRAFO (E079, 22-dic). En puerto (buscar información) o en tierra. Comprarle un mapa (30; 20 si ya llevas un
// cartógrafo, que sale por su nombre), intentar que se una (Ingenio; fallado, nada) o seguir tu camino. Superado, 1d6:
// 1 −20 de oro, mapa defectuoso · 2 te ignora · 3 se une por 40 · 4 te regala un mapa · 5-6 se une gratis.
const COMPRAR = 0, CONVENCER = 1, MARCHARTE = 2;
const base = crearPartida(1, 'Prueba').estado;
const mapa = mapaDeLaPartida(base);
const SELVA = mapa.casillas.find(c => !esAgua(c.terreno) && rasgoEn(base, c) === undefined)!;
const PUERTO = { col: 6, fila: 2 };
const MERCATOR: Seguidor = { id: 'cartografo_1', tipo: 'cartografo', nombre: 'Mercator', ataque: 1, resistencia: 8, resistenciaMaxima: 8, habilidades: ['cartografia'] };
const OTRO = (n: string): Seguidor => ({ id: `forzudo_${n}`, tipo: 'forzudo', nombre: n, ataque: 2, resistencia: 10, resistenciaMaxima: 10, habilidades: [] });

function en(donde: { col: number; fila: number } = SELVA, cambios: Partial<Estado['jugador']> = {}): Estado {
  return {
    ...base,
    jugador: { ...base.jugador, ingenio: 3, oro: 100, inventario: [], seguidores: [], condiciones: [], ...cambios },
    mundo: { ...base.mundo, fase: 'accion', marcas: [], posicion: { col: donde.col, fila: donde.fila } },
  };
}
function conDados(fijados: number[]): Dados {
  const dados = new Dados(3);
  ponerTrampaOculta(dados, fijados);
  return dados;
}
const empezar = (e: Estado = en()) => lanzarEventos(e, ['cartografo'], new Dados(1));
const elegir = (r: ResultadoMotor, i: number, ...fijados: number[]) => elegirOpcion(r.estado, i, conDados(fijados));
const vista = (r: ResultadoMotor) => vistaDelEvento(r.estado)!;
const leido = (r: ResultadoMotor) => [...vista(r).anteriores.map(a => a.texto), vista(r).texto].join(' | ');
const opciones = (r: ResultadoMotor) => vista(r).opciones!.map(o => `${o.texto}${o.disponible ? '' : ' [no]'}`);
const siguiente = (r: ResultadoMotor) => JSON.stringify(r.estado.mundo.pilaEventos);
const convencido = (dado: number, e: Estado = en()) => elegir(empezar(e), CONVENCER, 1, dado);

describe('cartógrafo (E079)', () => {
  it('en puerto, en la taberna; en tierra, bajo un toldo', () => {
    expect(leido(empezar(en(PUERTO)))).toContain('rincón de la taberna');
    expect(leido(empezar())).toContain('toldo improvisado');
    expect(opciones(empezar())).toEqual(['Comprarle un mapa (30 monedas de oro)', 'Intentar que se una a ti (chequeo de Ingenio)', 'Seguir tu camino']);
  });

  it('comprar: −30 y el mapa misterioso; sin oro, no se puede', () => {
    const r = elegir(empezar(), COMPRAR);
    expect(r.estado.jugador.oro).toBe(70);
    expect(leido(continuarEvento(r.estado, new Dados(1)))).toContain('Estudias el mapa');
    expect(opciones(empezar(en(SELVA, { oro: 29 })))[COMPRAR]).toContain('[no]');
  });

  it('con un cartógrafo en el grupo, sale por su nombre y el mapa cuesta 20', () => {
    const r = empezar(en(SELVA, { seguidores: [MERCATOR] }));
    expect(leido(r)).toContain('Mercator se pone enseguida a discutir');
    expect(elegir(r, COMPRAR).estado.jugador.oro).toBe(80);
  });

  it('seguir tu camino no cuesta nada; fallar el Ingenio, tampoco', () => {
    expect(elegir(empezar(), MARCHARTE).estado.jugador).toEqual(en().jugador);
    const fallo = elegir(empezar(), CONVENCER, 6);
    expect(leido(fallo)).toContain('tengo mucho trabajo');
    expect(fallo.estado.jugador).toEqual(en().jugador);
  });

  it('1: −20 de oro (con menos, lo que tengas) · 2: nada · 4: un mapa regalado', () => {
    expect(convencido(1).estado.jugador.oro).toBe(80);
    expect(convencido(1, en(SELVA, { oro: 5 })).estado.jugador.oro).toBe(0);
    expect(convencido(2).estado.jugador).toEqual(en().jugador);
    expect(siguiente(convencido(4))).toContain('"mapa_misterioso"');
    expect(convencido(4).estado.jugador.oro).toBe(100);
  });

  it('3: se une por 40, con su nombre a la vista; sin oro no; "mejor no" no cuesta nada', () => {
    const r = convencido(3);
    const nombre = /Se llama ([^.]+)\./.exec(leido(r))![1];
    expect(leido(r)).toContain('una vez cada tres días');
    expect(opciones(r)).toEqual([`Que ${nombre} se una a ti (40 monedas de oro)`, 'Mejor no']);
    const unido = elegir(r, 0);
    expect(unido.estado.jugador.oro).toBe(60);
    expect(unido.estado.jugador.seguidores.map(s => [s.nombre, s.tipo])).toEqual([[nombre, 'cartografo']]);
    expect(opciones(convencido(3, en(SELVA, { oro: 39 })))[0]).toContain('[no]');
    expect(elegir(r, 1).estado.jugador).toEqual(en().jugador);
  });

  it('5-6: se une gratis; con el grupo lleno, hacerle sitio despidiendo a alguien', () => {
    const unido = elegir(convencido(5), 0);
    expect(unido.estado.jugador.seguidores.map(s => s.tipo)).toEqual(['cartografo']);
    expect(unido.estado.jugador.oro).toBe(100);
    const lleno = convencido(6, en(SELVA, { seguidores: [OTRO('Ana'), OTRO('Luis')] }));
    expect(opciones(lleno)[0]).toContain('[no]');
    expect(opciones(lleno)[1]).toMatch(/^Hacerle sitio a .+ despidiendo a alguien$/);
  });
});
