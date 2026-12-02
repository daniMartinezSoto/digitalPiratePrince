import { Dados } from '../dados/dados';
import { dadosTrucados } from '../dados/dados-trucados';
import type { Estado } from '../estado/estado';
import type { Marca } from '../estado/mundo';
import { mapaDeLaPartida } from '../mapa/donde-estas';
import { avanzar, distancia, vecinaEn, vecinas, type Direccion } from '../mapa/hexagonos';
import { casillaEn, type Coordenada } from '../mapa/mapa';
import { rasgoEn } from '../mapa/sitio-actual';
import { crearPartida } from '../partida/crear-partida';
import { esAgua } from '../turno/lugar';
import { elegirOpcion, lanzarEventos, tirarDadosDelEvento, vistaDelEvento, type ResultadoMotor } from './motor';

// VIENTOS FUERTES (E009), decidido por el autor el 1-dic:
//   - Arriar las velas: pierdes la próxima fase de acción (sin comida extra).
//   - Dejarse llevar: 1d6 a la vista, 3 casillas (el autor, 1-dic: 3, no 2) en una de las seis direcciones (1 SE · 2 S · 3 NE · 4 SO ·
//     5 NO · 6 N). Sin vientos favorables. Si la costa o el borde lo impiden, se dice.
//   - Con navegación (sobrenombre o seguidor navegante): se tiran dos dados y eliges cuál vale.
//   - Si el viento te lleva contra la isla o la ciudad sin descubrir (E024), se para al lado y se avista.
//   - Llegar empujado a una casilla con un mapa o una cita: salta (antes no saltaba).

const SEIS: Direccion[] = ['SE', 'S', 'NE', 'SO', 'NO', 'N'];

/** Una casilla de agua con agua en todo lo que hay a 3 casillas: el viento puede llevarte a cualquier lado. */
function marAbiertoGrande(e: Estado): Coordenada {
  const mapa = mapaDeLaPartida(e);
  const agua = (c: Coordenada) => esAgua(casillaEn(mapa, c.col, c.fila)?.terreno ?? 'jungla');
  const c = mapa.casillas.find(x => agua(x) && SEIS.every(d => distancia(avanzar(mapa, x, d, 3, agua), x) === 3))!;
  return { col: c.col, fila: c.fila };
}

function aBordoEn(c: Coordenada, cambios: Partial<Estado['jugador']> = {}, marcas: Marca[] = []): Estado {
  const { estado } = crearPartida(1, 'Prueba');
  return {
    ...estado,
    jugador: { ...estado.jugador, sobrenombre: 'el_fuerte', seguidores: [], condiciones: [], ...cambios },
    mundo: { ...estado.mundo, fase: 'accion', posicion: c, posicionBarco: c, marcas },
  };
}

const vista = (r: ResultadoMotor) => vistaDelEvento(r.estado)!;
const conElViento = (e: Estado) => elegirOpcion(lanzarEventos(e, ['vientos_fuertes'], new Dados(1)).estado, 1, new Dados(1));

describe('vientos fuertes (E009)', () => {
  it('arriar las velas: pierdes la próxima acción y no te mueves', () => {
    const e = aBordoEn(marAbiertoGrande(aBordoEn({ col: 0, fila: 0 })));
    const r = elegirOpcion(lanzarEventos(e, ['vientos_fuertes'], new Dados(1)).estado, 0, new Dados(1));
    expect(r.estado.jugador.fasesAccionPerdidas).toBe(e.jugador.fasesAccionPerdidas + 1);
    expect(r.estado.jugador.comida).toBe(e.jugador.comida);
    expect(r.estado.mundo.posicion).toEqual(e.mundo.posicion);
  });

  it.each(SEIS.map((d, i) => [i + 1, d] as const))('dejarse llevar con un %i: 3 casillas hacia %s, con la tirada a la vista', (dado, direccion) => {
    const mar = marAbiertoGrande(aBordoEn({ col: 0, fila: 0 }));
    const r1 = conElViento(aBordoEn(mar));
    expect(vista(r1).modo).toBe('tirada');
    expect(vista(r1).tirada!.boton).toBe('Dejarse llevar por el viento');
    const r = tirarDadosDelEvento(r1.estado, new Dados(1), { resultadoTrucado: dado });
    expect(r.estado.mundo.posicion).toEqual(vecinaEn(vecinaEn(vecinaEn(mar, direccion), direccion), direccion));
    expect(r.estado.mundo.posicionBarco).toEqual(r.estado.mundo.posicion);
  });

  it('si la costa corta el paso desde el principio, no te mueves y se dice', () => {
    const base = aBordoEn({ col: 0, fila: 0 });
    const mapa = mapaDeLaPartida(base);
    const agua = (c: Coordenada) => esAgua(casillaEn(mapa, c.col, c.fila)?.terreno ?? 'jungla');
    const costa = mapa.casillas.find(c => agua(c) && casillaEn(mapa, vecinaEn(c, 'S').col, vecinaEn(c, 'S').fila) && !agua(vecinaEn(c, 'S')))!;
    const r = tirarDadosDelEvento(conElViento(aBordoEn({ col: costa.col, fila: costa.fila })).estado, new Dados(1), { resultadoTrucado: 2 });
    expect(r.estado.mundo.posicion).toEqual({ col: costa.col, fila: costa.fila });
    expect(r.cambios).toContainEqual({ tipo: 'desvio_bloqueado', aBordo: true });
  });

  describe('con navegación: dos dados y eliges', () => {
    it('salen dos dados, eliges uno y el viento te lleva hacia ese', () => {
      const mar = marAbiertoGrande(aBordoEn({ col: 0, fila: 0 }));
      const r1 = conElViento(aBordoEn(mar, { sobrenombre: 'el_navegante' }));
      const r2 = tirarDadosDelEvento(r1.estado, dadosTrucados([2, 5]));
      expect(vista(r2).modo).toBe('elegir_resultado');
      expect(vista(r2).eleccion).toBe('navegacion');
      expect(vista(r2).resultados!.map(x => x.numero)).toEqual([2, 5]);
      // A mitad de la elección, guardar y leer deja la partida igual (y recargar no vuelve a tirar).
      const leido: Estado = JSON.parse(JSON.stringify(r2.estado));
      expect(() => tirarDadosDelEvento(leido, new Dados(1))).toThrow(/elige uno de los dos/);
      expect(() => tirarDadosDelEvento(leido, new Dados(1), { resultadoElegido: 3 })).toThrow(/elige uno de los dos/);
      const r = tirarDadosDelEvento(leido, new Dados(1), { resultadoElegido: 5 });
      expect(r.estado.mundo.posicion).toEqual(vecinaEn(vecinaEn(vecinaEn(mar, 'NO'), 'NO'), 'NO'));
    });

    it('también con un seguidor navegante; y si salen dos iguales, una sola opción', () => {
      const mar = marAbiertoGrande(aBordoEn({ col: 0, fila: 0 }));
      const navegante = { id: 'navegante_1', tipo: 'navegante', nombre: 'Juan', ataque: 1, resistencia: 10, resistenciaMaxima: 10, habilidades: ['navegacion'] };
      const r1 = conElViento(aBordoEn(mar, { seguidores: [navegante] }));
      const r2 = tirarDadosDelEvento(r1.estado, dadosTrucados([3, 3]));
      expect(vista(r2).resultados!.map(x => x.numero)).toEqual([3]);
    });

    it('sin navegación, la tirada es normal (un dado)', () => {
      const mar = marAbiertoGrande(aBordoEn({ col: 0, fila: 0 }));
      const r = tirarDadosDelEvento(conElViento(aBordoEn(mar)).estado, dadosTrucados([6]));
      expect(r.estado.mundo.posicion).toEqual(vecinaEn(vecinaEn(vecinaEn(mar, 'N'), 'N'), 'N'));
    });
  });

  describe('lo que hay donde te lleva el viento', () => {
    const islaEn = (c: Coordenada): Marca => ({ ...c, tipo: 'evento', evento: 'isla_misteriosa', condicion: 'mapa_misterioso', rasgoAlDescubrir: 'isla_misteriosa' });

    it('la isla sin descubrir en el camino: el barco se para al lado y la avista', () => {
      const mar = marAbiertoGrande(aBordoEn({ col: 0, fila: 0 }));
      const isla = vecinaEn(vecinaEn(mar, 'S'), 'S');
      const r = tirarDadosDelEvento(conElViento(aBordoEn(mar, { condiciones: [{ id: 'mapa_misterioso' }] }, [islaEn(isla)])).estado, new Dados(1), { resultadoTrucado: 2 });
      expect(r.estado.mundo.posicion).toEqual(vecinaEn(mar, 'S'));
      expect(rasgoEn(r.estado, isla)).toBe('isla_misteriosa');
      expect(casillaEn(mapaDeLaPartida(r.estado), isla.col, isla.fila)!.terreno).toBe('jungla');
      expect(r.estado.mundo.marcas.some(m => m.tipo === 'evento' && m.evento === 'isla_misteriosa')).toBe(true); // salta al desembarcar
    });

    it('la isla pegada en esa dirección: no te mueves, pero la avistas', () => {
      const mar = marAbiertoGrande(aBordoEn({ col: 0, fila: 0 }));
      const isla = vecinaEn(mar, 'N');
      const r = tirarDadosDelEvento(conElViento(aBordoEn(mar, {}, [islaEn(isla)])).estado, new Dados(1), { resultadoTrucado: 6 });
      expect(r.estado.mundo.posicion).toEqual(mar);
      expect(rasgoEn(r.estado, isla)).toBe('isla_misteriosa');
    });

    it('un mapa normal donde acabas: salta y se gasta', () => {
      const mar = marAbiertoGrande(aBordoEn({ col: 0, fila: 0 }));
      const destino = vecinaEn(vecinaEn(vecinaEn(mar, 'SE'), 'SE'), 'SE');
      const cofre: Marca = { ...destino, tipo: 'evento', evento: 'cofre', condicion: 'mapa_misterioso', icono: 'iconosCondiciones/mapaMisterioso.svg' };
      const r = tirarDadosDelEvento(conElViento(aBordoEn(mar, { condiciones: [{ id: 'mapa_misterioso' }] }, [cofre])).estado, new Dados(1), { resultadoTrucado: 1 });
      expect(r.estado.mundo.posicion).toEqual(destino);
      expect(r.estado.mundo.marcas.filter(m => m.tipo === 'evento')).toEqual([]);
      expect(r.estado.jugador.condiciones).toEqual([]);
      // Tras "Continuar", se juega el cofre.
      expect(r.estado.mundo.pilaEventos[0].siguiente).toMatchObject({ tipo: 'llamar', eventos: ['cofre'] });
    });
  });

  it('las vecinas de la casilla de prueba existen (el mapa tiene mar abierto de sobra)', () => {
    const mar = marAbiertoGrande(aBordoEn({ col: 0, fila: 0 }));
    expect(vecinas(mapaDeLaPartida(aBordoEn(mar)), mar)).toHaveLength(6);
  });
});
