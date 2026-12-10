import { Dados } from '../dados/dados';
import type { Estado } from '../estado/estado';
import type { Seguidor } from '../estado/seguidor';
import { enMarAbierto } from '../mapa/citas';
import { mapaDeLaPartida } from '../mapa/donde-estas';
import { distancia, vecinas } from '../mapa/hexagonos';
import { rasgoEn } from '../mapa/sitio-actual';
import { ponerTrampaOculta } from '../dados/trampa-oculta';
import { crearPartida } from '../partida/crear-partida';
import { esAgua } from '../turno/lugar';
import { continuarEvento, elegirOpcion, lanzarEventos, tirarDadosDelEvento, usarAmuletoDelDestino, vistaDelEvento, type ResultadoMotor } from './motor';

// ¡PERDIDOS! (E013), decidido por el autor el 2-dic:
//   1d6 (+1 con cartógrafo): 1 toda la comida y la próxima acción · 2 −10 de comida y la próxima acción ·
//   3-4 pierdes la próxima acción (no con cartógrafo o navegación) · 5-6 la visión de una isla.
//   Ya no se pierde la partida, ni hay monstruo ni rocas (menos cadenas de eventos).
//   La visión: ir (1d6) o dejarla. 1-4 se esfuma (sin volver a tirar) · 5 tierra a la vista (E028) · 6 la isla
//   misteriosa surge al lado, si aún no existe (si ya existe, cuenta como 5).

const CARTOGRAFO: Seguidor = { id: 'cartografo_1', tipo: 'cartografo', nombre: 'Mercator', ataque: 1, resistencia: 8, resistenciaMaxima: 8, habilidades: ['cartografia'] };

/** A bordo en alta mar, con mar abierto alrededor (para que pueda surgir una isla). */
function enAltaMar(cambios: Partial<Estado['jugador']> = {}, banderas: Estado['mundo']['banderas'] = {}): Estado {
  const { estado } = crearPartida(1, 'Prueba');
  const mapa = mapaDeLaPartida(estado);
  const c = mapa.casillas.find(x => esAgua(x.terreno) && vecinas(mapa, x).filter(v => enMarAbierto(mapa, v)).length >= 2)!;
  const donde = { col: c.col, fila: c.fila };
  return {
    ...estado,
    jugador: { ...estado.jugador, comida: 15, sobrenombre: 'el_fuerte', seguidores: [], condiciones: [], ...cambios },
    mundo: { ...estado.mundo, fase: 'accion', posicion: donde, posicionBarco: donde, marcas: [], banderas },
  };
}

const vista = (r: ResultadoMotor) => vistaDelEvento(r.estado)!;
const lanzar = (e: Estado) => lanzarEventos(e, ['perdidos'], new Dados(1));
const tirar = (r: ResultadoMotor, n: number) => tirarDadosDelEvento(r.estado, new Dados(1), { resultadoTrucado: n });
/** Elige esa opción con el dado ya fijado: la tirada que viene detrás sale sola ("alEntrar", 4-dic). */
function elegirConDado(r: ResultadoMotor, opcion: number, dado: number | number[], dados: Dados = new Dados(1)): ResultadoMotor {
  ponerTrampaOculta(dados, dado);
  return elegirOpcion(r.estado, opcion, dados);
}


describe('¡perdidos! (E013)', () => {
  it('se busca el rumbo con 1d6; el cartógrafo suma +1', () => {
    expect(vista(lanzar(enAltaMar())).tirada).toMatchObject({ boton: 'Buscar el rumbo entre la niebla', modificador: 0 });
    expect(vista(lanzar(enAltaMar({ seguidores: [CARTOGRAFO] }))).tirada!.modificador).toBe(1);
  });

  it('1: el barco consume toda la comida y pierdes la próxima acción', () => {
    const e = enAltaMar();
    const r = tirar(lanzar(e), 1);
    expect(r.estado.jugador.comida).toBe(0);
    expect(r.estado.jugador.fasesAccionPerdidas).toBe(e.jugador.fasesAccionPerdidas + 1);
    expect(r.estado.mundo.finPartida).toBeFalsy();
    expect(r.estado.mundo.pilaEventos[0].siguiente).toMatchObject({ tipo: 'fin' });
  });

  it('2: diez días perdidos, −10 de comida y la próxima acción', () => {
    const e = enAltaMar();
    const r = tirar(lanzar(e), 2);
    expect(r.estado.jugador.comida).toBe(5);
    expect(r.estado.jugador.fasesAccionPerdidas).toBe(e.jugador.fasesAccionPerdidas + 1);
  });

  describe('3-4: un día buscando el norte', () => {
    it('pierdes la próxima acción (sin volver a tirar)', () => {
      const e = enAltaMar();
      const r = tirar(lanzar(e), 3);
      expect(r.estado.jugador.fasesAccionPerdidas).toBe(e.jugador.fasesAccionPerdidas + 1);
      expect(vista(r).modo).toBe('continuar');
    });

    it.each([
      ['con un cartógrafo', { seguidores: [CARTOGRAFO] }],
      ['con el sobrenombre de navegante', { sobrenombre: 'el_navegante' }],
    ])('%s recuperáis el rumbo y no pierdes la acción', (_, cambios) => {
      // Con cartógrafo el dado suma +1: un 3 trucado es un 4, sigue en 3-4.
      const e = enAltaMar(cambios);
      const r = tirar(lanzar(e), 3);
      expect(r.estado.jugador.fasesAccionPerdidas).toBe(e.jugador.fasesAccionPerdidas);
      expect(vista(r).lectura?.texto).toMatch(/recuperáis el rumbo/);
    });

    it('si te salva el cartógrafo, se dice por su nombre', () => {
      const r = tirar(lanzar(enAltaMar({ seguidores: [CARTOGRAFO] })), 3);
      expect(vista(r).lectura?.texto).toMatch(/Mercator, tu cartógrafo/);
    });
  });

  describe('5-6: la visión de una isla', () => {
    const vision = (e: Estado) => tirar(lanzar(e), 5);

    it('con el amuleto del destino, el 5 y el 6 dicen qué son (no "no pasa nada", 7-dic)', () => {
      const r = elegirOpcion(vision(enAltaMar({ inventario: [{ id: 'amuleto_del_destino', usosRestantes: 1 }] })).estado, 0, new Dados(1));
      const resultados = vistaDelEvento(usarAmuletoDelDestino(r.estado, new Dados(1)).estado)!.resultados!;
      expect(resultados.map(x => x.resumen)).toEqual([undefined, undefined, 'Tierra: la isla es real', 'La isla misteriosa surge de la bruma (si ya existe, como el 5)']);
    });

    it('dejarla pasar: la niebla se disipa y no pasa nada', () => {
      const e = enAltaMar();
      const r = elegirOpcion(vision(e).estado, 1, new Dados(1));
      expect(r.estado.jugador).toEqual(e.jugador);
      expect(vista(r).lectura?.texto).toMatch(/seguís vuestro viaje/);
    });

    it.each([1, 2, 4])('ir hacia ella con un %i: se esfuma (sin volver a tirar)', n => {
      const r = elegirConDado(vision(enAltaMar()), 0, n);
      expect(vista(r).modo).toBe('continuar');
      expect(r.estado.mundo.marcas).toEqual([]);
    });

    it('con un 5: tierra a la vista (E028)', () => {
      const r = elegirConDado(vision(enAltaMar()), 0, 5);
      expect(r.estado.mundo.pilaEventos[0].siguiente).toEqual({ tipo: 'evento', evento: 'tierra', empezarEn: 'acercarse' });
      // Sin la presentación de tierra a la vista ("Tus cálculos eran incorrectos..."): perdidos ya ha contado la isla.
      const enTierra = continuarEvento(r.estado, new Dados(1));
      expect(JSON.stringify(vistaDelEvento(enTierra.estado))).not.toContain('Tus cálculos');
    });

    it('con un 6: la isla misteriosa surge al lado, en mar abierto; al desembarcar saltará E025', () => {
      const e = enAltaMar();
      const r = elegirConDado(vision(e), 0, 6);
      const isla = r.estado.mundo.marcas.find(m => m.tipo === 'rasgo_cambiado')!;
      expect(isla).toMatchObject({ rasgo: 'isla_misteriosa', terreno: 'jungla' });
      expect(distancia(isla, e.mundo.posicion)).toBe(1);
      expect(rasgoEn(r.estado, isla)).toBe('isla_misteriosa');
      expect(r.estado.mundo.marcas).toContainEqual({ col: isla.col, fila: isla.fila, tipo: 'evento', evento: 'isla_misteriosa' });
      expect(r.estado.mundo.banderas['isla_misteriosa_en_el_mapa']).toBe(true);
    });

    it('con un 6 y la isla misteriosa ya en la partida: cuenta como un 5 (tierra a la vista)', () => {
      const e = enAltaMar({}, { isla_misteriosa_en_el_mapa: true });
      const r = elegirConDado(vision(e), 0, 6);
      expect(r.estado.mundo.pilaEventos[0].siguiente).toMatchObject({ evento: 'tierra' });
      expect(r.estado.mundo.marcas.some(m => m.rasgo === 'isla_misteriosa')).toBe(false);
    });

    it('con las 3 islas de "tierra a la vista" ya salidas, el 5 (y el 6 que cuenta como 5) lleva al pequeño islote (E002)', () => {
      const agotado = { evento_veces_tierra: 3 };
      const con5 = elegirConDado(vision(enAltaMar({}, agotado)), 0, 5);
      expect(con5.estado.mundo.pilaEventos[0].siguiente).toMatchObject({ evento: 'islote' });
      const con6 = elegirConDado(vision(enAltaMar({}, { ...agotado, isla_misteriosa_en_el_mapa: true })), 0, 6);
      expect(con6.estado.mundo.pilaEventos[0].siguiente).toMatchObject({ evento: 'islote' });
    });

    it('el islote ya no pregunta si te acercas: empieza explorándolo, con su 2d6 hecho (7-dic)', () => {
      const r = elegirConDado(vision(enAltaMar({}, { evento_veces_tierra: 3 })), 0, 5);
      expect(r.estado.mundo.pilaEventos[0].siguiente).toEqual({ tipo: 'evento', evento: 'islote', empezarEn: 'explorar' });
      const dados = new Dados(1);
      ponerTrampaOculta(dados, 11);
      const enElIslote = continuarEvento(r.estado, dados);
      expect(enElIslote.estado.mundo.pilaEventos.at(-1)!.evento).toBe('islote');
      expect(vista(enElIslote).opciones!.map(o => o.texto)).toEqual(['Volver al barco y zarpar', 'Seguir explorando (pierdes la próxima acción)']);
    });

    it('con la ciudad perdida ya en la partida, la isla surge igual (y el mapa misterioso ya no dará leyendas)', () => {
      const e = enAltaMar({}, { ciudad_perdida_en_el_mapa: true });
      const r = elegirConDado(vision(e), 0, 6);
      expect(r.estado.mundo.banderas['isla_misteriosa_en_el_mapa']).toBe(true);
    });

    it('sin sitio para una isla a tu lado, el 5 y el 6 llevan al islote (no a un espejismo) y no gastan "tierra a la vista" (7-dic)', () => {
      const base = enAltaMar();
      const mapa = mapaDeLaPartida(base);
      // Todas las vecinas ocupadas por marcas de evento: ninguna vale para una isla nueva.
      const ocupadas = vecinas(mapa, base.mundo.posicion).map(c => ({ col: c.col, fila: c.fila, tipo: 'evento' as const, evento: 'cofre' }));
      const e: Estado = { ...base, mundo: { ...base.mundo, marcas: [...base.mundo.marcas, ...ocupadas] } };
      for (const dado of [5, 6]) {
        const r = elegirConDado(vision(e), 0, dado);
        expect(r.estado.mundo.pilaEventos[0].siguiente).toEqual({ tipo: 'evento', evento: 'islote', empezarEn: 'explorar' });
        expect(r.estado.mundo.banderas['isla_misteriosa_en_el_mapa']).toBeUndefined();
      }
    });
  });
});
