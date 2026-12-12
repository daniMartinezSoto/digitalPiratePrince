import { Dados } from '../dados/dados';
import { ponerTrampaOculta } from '../dados/trampa-oculta';
import type { Estado } from '../estado/estado';
import { casillaInicialDelBarco, mapaDeLaPartida } from '../mapa/donde-estas';
import { rasgoEn } from '../mapa/sitio-actual';
import { crearPartida } from '../partida/crear-partida';
import { esAgua } from '../turno/lugar';
import { cerrarCombateDelEvento, continuarEvento, elegirOpcion, empezarCombateDelEvento, lanzarEventos, vistaDelEvento, type ResultadoMotor } from './motor';

// NATIVOS HOSTILES (E046; decidido por el autor el 10-dic): un encuentro, una línea y el combate. 1d6 oculto:
// 1-2 guerrero 2/7 · 3-5 chamán 1/7 · 6 jefe guerrero 3/9. Se puede huir. Cada uno deja un objeto que se vende:
// ornamentos nativos (25), tocado de chamán (30), tocado de plumas del jefe (50). Con vínculo nativo (el
// sobrenombre "el nativo" o el amuleto kalinago) no hay pelea: te reconocen como amigo y vas con los nativos amistosos.

function enTierra(cambios: Partial<Estado['jugador']> = {}): Estado {
  const { estado } = crearPartida(1, 'Prueba');
  const mapa = mapaDeLaPartida(estado);
  const tierra = mapa.casillas.find(c => !esAgua(c.terreno) && rasgoEn(estado, c) === undefined)!;
  return {
    ...estado,
    jugador: { ...estado.jugador, oro: 0, inventario: [], seguidores: [], condiciones: [], ...cambios },
    mundo: { ...estado.mundo, fase: 'accion', banderas: {}, marcas: [], posicion: { col: tierra.col, fila: tierra.fila }, posicionBarco: casillaInicialDelBarco(mapa)! },
  };
}

const vista = (r: ResultadoMotor) => vistaDelEvento(r.estado)!;
function seguir(r: ResultadoMotor): ResultadoMotor {
  for (let i = 0; i < 6 && vistaDelEvento(r.estado)?.modo === 'continuar'; i++) r = continuarEvento(r.estado, new Dados(1));
  return r;
}

function nativosCon(dado: number, e: Estado = enTierra()): ResultadoMotor {
  const dados = new Dados(1);
  ponerTrampaOculta(dados, dado);
  return seguir(lanzarEventos(e, ['nativos_hostiles'], dados));
}

function pelear(r: ResultadoMotor, resultado: 'victoria' | 'huida'): { r: ResultadoMotor; enemigos: string[] } {
  const enCombate = empezarCombateDelEvento(r.estado, new Dados(1)).estado;
  const combate = enCombate.mundo.combate!;
  const cerrado = cerrarCombateDelEvento(
    { ...enCombate, mundo: { ...enCombate.mundo, combate: { ...combate, resultado, enemigos: combate.enemigos.map(x => ({ ...x, resistencia: resultado === 'victoria' ? 0 : x.resistencia })) } } },
    new Dados(1),
  );
  return { r: seguir(cerrado), enemigos: combate.enemigos.map(x => x.tipo) };
}

describe('nativos hostiles (E046)', () => {
  it('1-2 guerrero, 3-5 chamán, 6 jefe guerrero; cada uno deja su objeto', () => {
    const casos: [number, string, string][] = [
      [1, 'guerrero_nativo', 'ornamentos_nativos'],
      [2, 'guerrero_nativo', 'ornamentos_nativos'],
      [3, 'chaman', 'tocado_de_chaman'],
      [5, 'chaman', 'tocado_de_chaman'],
      [6, 'jefe_guerrero_nativo', 'tocado_de_plumas_del_jefe'],
    ];
    for (const [dado, enemigo, objeto] of casos) {
      const { r, enemigos } = pelear(nativosCon(dado), 'victoria');
      expect(enemigos).toEqual([enemigo]);
      expect(r.estado.jugador.inventario.map(o => o.id)).toEqual([objeto]);
    }
  });

  it('se puede huir, y huir no da nada', () => {
    const { r } = pelear(nativosCon(6), 'huida');
    expect(r.estado.jugador.inventario).toEqual([]);
  });

  it('con vínculo nativo no hay pelea: te reconocen como amigo y vas con los nativos amistosos', () => {
    const r = nativosCon(6, enTierra({ condiciones: [{ id: 'vinculo_nativo' }] }));
    const v = vista(r);
    expect(v.texto).toContain('amigo');
    expect(v.opciones!.map(o => o.texto)).toEqual(['Ir con ellos (amigo de los nativos)']);
    const despues = elegirOpcion(r.estado, 0, new Dados(1));
    expect(despues.estado.mundo.combate).toBeFalsy();
    expect(JSON.stringify(despues)).toContain('"nativos"');
  });

  it('el sobrenombre "el nativo" también da el vínculo', () => {
    const r = nativosCon(6, enTierra({ sobrenombre: 'el_nativo' }));
    expect(vista(r).opciones!.map(o => o.texto)).toEqual(['Ir con ellos (amigo de los nativos)']);
  });
});
