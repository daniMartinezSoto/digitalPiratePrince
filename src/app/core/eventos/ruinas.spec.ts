import { Dados } from '../dados/dados';
import { ponerTrampaOculta } from '../dados/trampa-oculta';
import type { Estado } from '../estado/estado';
import { casillaInicialDelBarco, mapaDeLaPartida } from '../mapa/donde-estas';
import { rasgoEn } from '../mapa/sitio-actual';
import { crearPartida } from '../partida/crear-partida';
import { esAgua } from '../turno/lugar';
import { cerrarCombateDelEvento, continuarEvento, elegirOpcion, empezarCombateDelEvento, lanzarEventos, vistaDelEvento, type ResultadoMotor } from './motor';

// RUINAS ANTIGUAS (E040; decidido por el autor el 9-dic): si llevas el ídolo antediluviano, brilla y apunta la
// ciudad perdida (si aún no está). Acercarte o marcharte. Alrededores (1d6): 1 te pierdes (−1 acción, se acaba) ·
// 2 trampa · 3 dos guerreros nativos · 4 esqueleto (E053) · 5-6 explorador perdido (E051; al acabar, vuelve aquí). Después, la
// losa: entrar (chequeo de Fuerza al elegirlo) o no; superado, el interior (1d6): 1 trampa · 2-3 gólem (si ganas,
// tesoro mágico o 50 % mapa de la ciudad perdida, como en la cueva) · 4 cofre · 5 tesoro · 6 tesoro mágico.

const ACERCARTE = 0;
const MARCHARTE = 1;
const ENTRAR = 0;

function enTierra(cambios: Partial<Estado['jugador']> = {}, banderas: Record<string, boolean> = {}): Estado {
  const { estado } = crearPartida(1, 'Prueba');
  const mapa = mapaDeLaPartida(estado);
  const tierra = mapa.casillas.find(c => !esAgua(c.terreno) && rasgoEn(estado, c) === undefined)!;
  return {
    ...estado,
    jugador: { ...estado.jugador, fuerza: 3, inventario: [], seguidores: [], condiciones: [], ...cambios },
    mundo: { ...estado.mundo, fase: 'accion', banderas, marcas: [], posicion: { col: tierra.col, fila: tierra.fila }, posicionBarco: casillaInicialDelBarco(mapa)! },
  };
}

const vista = (r: ResultadoMotor) => vistaDelEvento(r.estado)!;
const cima = (r: ResultadoMotor) => r.estado.mundo.pilaEventos.at(-1)!;
const textos = (r: ResultadoMotor) => vista(r).opciones!.map(o => o.texto);
function seguir(r: ResultadoMotor): ResultadoMotor {
  for (let i = 0; i < 6 && vistaDelEvento(r.estado)?.modo === 'continuar'; i++) r = continuarEvento(r.estado, new Dados(1));
  return r;
}
function elegirCon(r: ResultadoMotor, opcion: number, dados: number | number[] = []): ResultadoMotor {
  const d = new Dados(1);
  ponerTrampaOculta(d, dados);
  return seguir(elegirOpcion(r.estado, opcion, d));
}
function ganar(r: ResultadoMotor, despues: number | number[] = []): { r: ResultadoMotor; enemigos: string[] } {
  const enCombate = empezarCombateDelEvento(r.estado, new Dados(1)).estado;
  const combate = enCombate.mundo.combate!;
  const d = new Dados(1);
  ponerTrampaOculta(d, despues);
  const ganado = cerrarCombateDelEvento(
    { ...enCombate, mundo: { ...enCombate.mundo, combate: { ...combate, resultado: 'victoria', enemigos: combate.enemigos.map(x => ({ ...x, resistencia: 0 })) } } },
    d,
  );
  return { r: seguir(ganado), enemigos: combate.enemigos.map(x => x.tipo) };
}
const lanzar = (e: Estado = enTierra()) => seguir(lanzarEventos(e, ['ruinas'], new Dados(1)));
const llevaEvento = (r: ResultadoMotor, id: string) =>
  r.estado.mundo.pilaEventos.some(m => m.evento === id || (m.siguiente?.tipo === 'evento' && m.siguiente.evento === id));
/** Hasta la losa, por el camino de los nativos (3) ganando el combate. */
const hastaLaLosa = (e: Estado = enTierra()) => ganar(elegirCon(lanzar(e), ACERCARTE, 3)).r;

describe('ruinas antiguas (E040)', () => {
  it('en tierra, cubiertas de vegetación; en el mar, salen del agua; acercarte o marcharte', () => {
    expect(JSON.stringify(vista(lanzar()))).toContain('cubiertas por la vegetación');
    const base = enTierra();
    expect(JSON.stringify(vista(lanzar({ ...base, mundo: { ...base.mundo, posicion: { ...base.mundo.posicionBarco } } })))).toContain('salir del agua');
    expect(textos(lanzar())).toEqual(['Acercarte a investigar', 'Marcharte']);
    expect(elegirCon(lanzar(), MARCHARTE).estado.jugador.condiciones).toEqual([]);
  });

  it('con el ídolo antediluviano: brilla y apunta la ciudad perdida (si ya está, solo brilla)', () => {
    const conIdolo = lanzar(enTierra({ inventario: [{ id: 'idolo_antediluviano' }] }));
    expect(conIdolo.estado.mundo.banderas['ciudad_perdida_en_el_mapa']).toBe(true);
    expect(conIdolo.estado.mundo.marcas).toContainEqual(expect.objectContaining({ evento: 'ciudad_perdida' }));
    expect(textos(conIdolo)).toEqual(['Acercarte a investigar', 'Marcharte']);
    const yaEsta = lanzar(enTierra({ inventario: [{ id: 'idolo_antediluviano' }] }, { ciudad_perdida_en_el_mapa: true }));
    expect(yaEsta.estado.mundo.marcas).toEqual([]);
  });

  it('alrededores 1: te pierdes un día y se acaba (sin losa)', () => {
    const e = enTierra();
    const r = elegirCon(lanzar(e), ACERCARTE, 1);
    expect(r.estado.jugador.fasesAccionPerdidas).toBe(e.jugador.fasesAccionPerdidas + 1);
    expect(vistaDelEvento(r.estado)?.opciones).toBeFalsy();
  });

  it('alrededores 2: trampa · 4: esqueleto · 5-6: explorador perdido (11-dic: ya existe; al acabar, la losa)', () => {
    expect(cima(elegirCon(lanzar(), ACERCARTE, 2)).evento).toBe('trampa');
    expect(cima(elegirCon(lanzar(), ACERCARTE, 4)).evento).toBe('esqueleto');
    const explorador = elegirCon(lanzar(), ACERCARTE, 5);
    expect(cima(explorador).evento).toBe('explorador');
    expect(textos(explorador)).toEqual(['Hablar con él (chequeo de Ingenio)', 'Atacarle para robarle']);
  });

  it('alrededores 3: dos guerreros nativos; si ganas, la losa', () => {
    const { r, enemigos } = ganar(elegirCon(lanzar(), ACERCARTE, 3));
    expect(enemigos).toEqual(['guerrero_nativo', 'guerrero_nativo']);
    expect(textos(r)).toEqual(['Entrar (mover la losa: chequeo de Fuerza)', 'No entrar']);
  });

  it('la losa: fallas el chequeo de Fuerza y no entras; lo superas y vas directo al interior', () => {
    const d = new Dados(1);
    ponerTrampaOculta(d, 6);
    const fallo = elegirOpcion(hastaLaLosa().estado, ENTRAR, d);
    expect(JSON.stringify(vista(fallo))).toContain('no se mueve');
    expect(seguir(fallo).estado.mundo.pilaEventos).toEqual([]);
    expect(llevaEvento(elegirCon(hastaLaLosa(), ENTRAR, [1, 4]), 'cofre')).toBe(true);
    expect(llevaEvento(elegirCon(hastaLaLosa(), ENTRAR, [1, 5]), 'tesoro')).toBe(true);
    expect(llevaEvento(elegirCon(hastaLaLosa(), ENTRAR, [1, 6]), 'tesoro_magico')).toBe(true);
    expect(llevaEvento(elegirCon(hastaLaLosa(), ENTRAR, [1, 1]), 'trampa')).toBe(true);
  });

  it('interior 2-3: el gólem; si ganas, tesoro mágico o (4-6) el mapa de la ciudad perdida', () => {
    const golem = elegirCon(hastaLaLosa(), ENTRAR, [1, 2]);
    const { enemigos } = ganar(golem, 2);
    expect(enemigos).toEqual(['golem_guardian']);
    expect(llevaEvento(ganar(elegirCon(hastaLaLosa(), ENTRAR, [1, 3]), 2).r, 'tesoro_magico')).toBe(true);
    expect(ganar(elegirCon(hastaLaLosa(), ENTRAR, [1, 3]), 5).r.estado.mundo.banderas['ciudad_perdida_en_el_mapa']).toBe(true);
  });

  it('en el mar, la losa no habla de vegetación; las trampas no se anuncian dos veces (9-dic)', () => {
    const base = enTierra();
    const enElMar = { ...base, mundo: { ...base.mundo, posicion: { ...base.mundo.posicionBarco } } };
    const losa = ganar(elegirCon(lanzar(enElMar), ACERCARTE, 3)).r;
    expect(vista(losa).texto).not.toContain('vegetación');
    expect(JSON.stringify(vista(elegirCon(lanzar(), ACERCARTE, 2)))).not.toContain('Pisas una piedra');
  });

  it('desde "registrar ruinas" (8-9): un puente que se salta la presentación y va al ídolo y a la elección', () => {
    const r = lanzarEventos(enTierra(), ['ruinas_mas_antiguas'], new Dados(1));
    expect(vista(r).texto).toContain('parte aún más antigua');
    const v = vista(seguir(r));
    expect(JSON.stringify(v)).not.toContain('asoman entre los árboles');
    expect(v.opciones!.map(o => o.texto)).toEqual(['Acercarte a investigar', 'Marcharte']);
  });
});
