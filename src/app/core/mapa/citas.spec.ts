import { Dados } from '../dados/dados';
import { aplicarEfectos } from '../efectos/aplicar-efectos';
import type { Estado } from '../estado/estado';
import { crearPartida } from '../partida/crear-partida';
import { saltarMarcasDeEvento } from '../viaje/marcas-de-evento';
import { casillasParaCita } from './citas';
import { mapaDeLaPartida } from './donde-estas';
import { rasgoEn } from './sitio-actual';

// Las citas de los mensajes de la botella (E035, 27-nov): al ponerse la condición, una marca con la carta en
// una casilla al azar de su tipo; al entrar ahí, salta su evento y se van la marca y la condición.

function partida(): Estado {
  const { estado } = crearPartida(1, 'Prueba');
  return { ...estado, jugador: { ...estado.jugador, condiciones: [] }, mundo: { ...estado.mundo, marcas: [] } };
}

const poner = (estado: Estado, condicion: string, semilla = 1) => aplicarEfectos(estado, [{ tipo: 'poner_condicion', condicion }], new Dados(semilla));

describe('citas (E035)', () => {
  it.each([
    ['mensaje_del_nativo', 'aldea', 'nativo_de_la_botella'],
    ['mensaje_del_naufrago', 'naufragio', 'naufrago_de_la_botella'],
    ['carta_de_la_hija_del_gobernador', 'puerto', 'carta_de_la_hija'],
  ])('%s: marca con la carta en una casilla de tipo %s, que lanza %s', (condicion, lugar, evento) => {
    for (let semilla = 1; semilla <= 20; semilla++) {
      const r = poner(partida(), condicion, semilla);
      const [marca] = r.estado.mundo.marcas;
      expect(r.estado.mundo.marcas).toHaveLength(1);
      expect(marca).toMatchObject({ tipo: 'evento', evento, condicion, icono: 'iconosCondiciones/carta.svg' });
      expect(rasgoEn(r.estado, marca)).toBe(lugar);
      expect(r.cambios).toContainEqual({ tipo: 'cita_marcada', condicion, col: marca.col, fila: marca.fila });
    }
  });

  it('si ya tienes ese mensaje, no se pone otra marca', () => {
    const una = poner(partida(), 'mensaje_del_nativo').estado;
    expect(poner(una, 'mensaje_del_nativo', 2).estado.mundo.marcas).toHaveLength(1);
  });

  it('se pueden tener los tres mensajes a la vez, cada uno con su marca', () => {
    let e = partida();
    for (const c of ['mensaje_del_nativo', 'mensaje_del_naufrago', 'carta_de_la_hija_del_gobernador']) e = poner(e, c).estado;
    expect(e.mundo.marcas.map(m => m.condicion)).toEqual(['mensaje_del_nativo', 'mensaje_del_naufrago', 'carta_de_la_hija_del_gobernador']);
  });

  it('nunca cae en tu casilla, ni en una bloqueada, ni en una que ya tiene otra marca de evento', () => {
    const base = partida();
    const [primera, segunda, tercera] = casillasParaCita(base, 'puerto');
    const e: Estado = {
      ...base,
      mundo: {
        ...base.mundo,
        posicion: primera,
        marcas: [
          { ...segunda, tipo: 'casilla_bloqueada' },
          { ...tercera, tipo: 'evento', evento: 'cofre' },
        ],
      },
    };
    const libres = casillasParaCita(e, 'puerto');
    for (const ocupada of [primera, segunda, tercera]) expect(libres).not.toContainEqual(ocupada);
    expect(libres.length).toBe(casillasParaCita(base, 'puerto').length - 3);
  });

  it('nunca en una aldea que te ha echado', () => {
    const base = partida();
    const aldeas = casillasParaCita(base, 'aldea');
    const e: Estado = { ...base, mundo: { ...base.mundo, marcas: [{ ...aldeas[0], tipo: 'echado_de_la_aldea' }] } };
    expect(casillasParaCita(e, 'aldea')).not.toContainEqual(aldeas[0]);
  });

  it('el mapa de la partida tiene aldeas, naufragios y puertos para las citas', () => {
    const mapa = mapaDeLaPartida(partida());
    for (const rasgo of ['aldea', 'naufragio', 'puerto']) expect(mapa.casillas.some(c => c.rasgo === rasgo)).toBe(true);
  });

  it('si la condición se quita por otro lado, su marca también se va', () => {
    const con = poner(partida(), 'mensaje_del_naufrago').estado;
    const sin = aplicarEfectos(con, [{ tipo: 'quitar_condicion', condicion: 'mensaje_del_naufrago' }], new Dados(1)).estado;
    expect(sin.mundo.marcas).toEqual([]);
  });

  it('al entrar en la casilla: salta el evento, y se van la marca y la condición (las demás se quedan)', () => {
    let e = poner(partida(), 'mensaje_del_nativo').estado;
    e = poner(e, 'mensaje_del_naufrago').estado;
    const nativo = e.mundo.marcas.find(m => m.condicion === 'mensaje_del_nativo')!;
    const r = saltarMarcasDeEvento(e, nativo, new Dados(1));
    expect(r.eventos).toEqual(['nativo_de_la_botella']);
    expect(r.estado.mundo.marcas.map(m => m.condicion)).toEqual(['mensaje_del_naufrago']);
    expect(r.estado.jugador.condiciones.map(c => c.id)).toEqual(['mensaje_del_naufrago']);
  });

  it('en una casilla sin marcas no pasa nada', () => {
    const e = partida();
    const r = saltarMarcasDeEvento(e, { col: 0, fila: 0 }, new Dados(1));
    expect(r).toEqual({ estado: e, eventos: [], cambios: [] });
  });
});
