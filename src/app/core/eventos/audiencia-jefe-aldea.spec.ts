import { Dados } from '../dados/dados';
import { ponerTrampaOculta } from '../dados/trampa-oculta';
import type { Estado } from '../estado/estado';
import { hayMarca } from '../estado/marcas';
import { crearPartida } from '../partida/crear-partida';
import { mapaDeLaPartida } from '../mapa/donde-estas';
import { crearSeguidor } from '../seguidores/crear-seguidor';
import { opcionesDeComida } from '../turno/comer';
import type { ResultadoMotor } from './motor';
import { continuarEvento, elegirOpcion, lanzarEventos, vistaDelEvento } from './motor';

// AUDIENCIA CON EL JEFE DE LA ALDEA (E043, 14-dic). Eliges cómo presentarte.
// Con respeto (1d6; con vínculo nativo +1): 1 le ofendes: te echan (aldea ofendida) y un nativo hostil te persigue
// (E046 sin la amistad del vínculo) · 2 nada · 3 comes y duermes gratis esta noche · 4 viaje astral (E060, pendiente) ·
// 5 ritual, +1 fama y viaje astral · 6 se une a tu causa, +1 fama y tesoro mágico.
// Como un ser superior (1d6): 1 la olla: un chequeo al azar de Fuerza o de Ingenio; superado, escapas (aldea ofendida);
// fallado, mueres · 2 te torturan: vida a 1 y te echan · 3 se ríen de ti, −1 fama · 4 concurso de Fuerza: superado,
// como el 5; fallado, como el 3 · 5 el elegido: +1 fama, comes gratis aquí siempre y eres amigo de la aldea · 6 igual y deseo.

const base = crearPartida(1, 'Prueba').estado;
const ALDEA = mapaDeLaPartida(base).casillas.find(c => c.rasgo === 'aldea')!;
const HEX = { col: ALDEA.col, fila: ALDEA.fila };
const enAldea = (j: Partial<Estado['jugador']> = {}): Estado => ({
  ...base,
  jugador: { ...base.jugador, sobrenombre: 'el_fuerte', fuerza: 3, ingenio: 3, vida: 18, fama: 2, inventario: [], seguidores: [], condiciones: [], ...j },
  mundo: { ...base.mundo, fase: 'accion', posicion: { ...HEX } },
});
const vista = (r: ResultadoMotor) => vistaDelEvento(r.estado)!;
const textos = (r: ResultadoMotor) => [...vista(r).anteriores, ...(vista(r).lectura ? [vista(r).lectura!] : [])].map(l => l.texto ?? '').join(' | ');
const empezar = (e: Estado) => lanzarEventos(e, ['audiencia_jefe_aldea'], new Dados(1));
function elegir(r: ResultadoMotor, indice: number, fijados: number[]): ResultadoMotor {
  const dados = new Dados(3);
  ponerTrampaOculta(dados, fijados);
  return elegirOpcion(r.estado, indice, dados);
}
function hastaElFinal(r: ResultadoMotor): { r: ResultadoMotor; pendientes: string[] } {
  const pendientes = [...r.pendientes];
  for (let i = 0; i < 10 && !r.terminado && vista(r).modo === 'continuar'; i++) {
    r = continuarEvento(r.estado, new Dados(1));
    pendientes.push(...r.pendientes);
  }
  return { r, pendientes };
}
const respeto = (e: Estado, ...d: number[]) => elegir(empezar(e), 0, d);
const superior = (e: Estado, ...d: number[]) => elegir(empezar(e), 1, d);

describe('audiencia con el jefe de la aldea (E043)', () => {
  it('dos formas de presentarte; la arriesgada lo avisa; con un seguidor nativo, te lo susurra por su nombre', () => {
    expect(vista(empezar(enAldea())).opciones!.map(o => o.texto)[1]).toContain('olla');
    const nativo = crearSeguidor('nativo', [], new Dados(1));
    expect(textos(empezar(enAldea({ seguidores: [nativo] })))).toContain(`${nativo.nombre} se inclina`);
    expect(textos(empezar(enAldea({ sobrenombre: 'el_navegante' })))).toContain('vientos');
  });

  describe('con respeto', () => {
    it('con vínculo nativo, +1 al dado (solo aquí)', () => {
      const r = respeto(enAldea({ sobrenombre: 'el_nativo' }), 2);
      expect(vista(r).anteriores.concat(vista(r).lectura ?? []).find(l => l.tirada)!.tirada).toMatchObject({ modificador: 1, total: 3 });
    });

    it('1: te echan (aldea ofendida) y un nativo hostil te persigue, aunque tengas vínculo', () => {
      const r = hastaElFinal(respeto(enAldea(), 1)).r;
      expect(hayMarca(r.estado, 'echado_de_la_aldea', HEX)).toBe(true);
      expect(r.estado.mundo.posicion).not.toEqual(HEX);
      expect(r.estado.mundo.pilaEventos.at(-1)!.evento).toBe('nativos_hostiles');
      expect(['combate', 'tirada']).toContain(vista(r).modo);
    });

    it('3: esta noche comes y duermes gratis', () => {
      const r = respeto(enAldea(), 3);
      expect(r.estado.mundo).toMatchObject({ comidaGratis: true, nochePagada: true });
    });

    it('4 y 5: viaje astral (pendiente); el 5, +1 fama', () => {
      expect(hastaElFinal(respeto(enAldea(), 4)).pendientes).toContain('viaje_astral');
      const cinco = hastaElFinal(respeto(enAldea(), 5));
      expect(cinco.r.estado.jugador.fama).toBe(3);
      expect(cinco.pendientes).toContain('viaje_astral');
    });

    it('6: +1 fama y un tesoro mágico', () => {
      const r = hastaElFinal(respeto(enAldea(), 6)).r;
      expect(r.estado.jugador.fama).toBe(3);
      expect(r.estado.mundo.pilaEventos.at(-1)!.evento).toBe('tesoro_magico');
    });
  });

  describe('como un ser superior', () => {
    it('1, la olla: superas el chequeo (Fuerza o Ingenio, al azar) y escapas con la aldea ofendida', () => {
      for (const cual of [2, 5]) {
        const r = superior(enAldea(), 1, cual, 1);
        expect(r.estado.mundo.finPartida).toBeFalsy();
        expect(hayMarca(r.estado, 'echado_de_la_aldea', HEX)).toBe(true);
        expect(vista(r).anteriores.concat(vista(r).lectura ?? []).find(l => l.chequeo)!.chequeo!.caracteristica).toBe(cual === 2 ? 'fuerza' : 'ingenio');
      }
    });

    it('1, la olla: si fallas, mueres (y se sabe por qué)', () => {
      const r = superior(enAldea(), 1, 2, 6);
      expect(r.estado.mundo.finPartida).toMatchObject({ resultado: 'derrota' });
      expect(vista(r).modo).toBe('muerte');
      expect(textos(r)).toContain('olla');
    });

    it('2: vida a 1 y te echan', () => {
      const r = superior(enAldea(), 2);
      expect(r.estado.jugador.vida).toBe(1);
      expect(hayMarca(r.estado, 'echado_de_la_aldea', HEX)).toBe(true);
    });

    it('3: −1 fama', () => {
      expect(superior(enAldea(), 3).estado.jugador.fama).toBe(1);
    });

    it('4: concurso de Fuerza: superado, el elegido; fallado, se ríen (−1 fama)', () => {
      expect(superior(enAldea(), 4, 1).estado.jugador.fama).toBe(3);
      expect(superior(enAldea(), 4, 6).estado.jugador.fama).toBe(1);
    });

    it('5: el elegido: +1 fama, amigo de la aldea y aquí comes gratis para siempre', () => {
      const r = superior(enAldea(), 5);
      expect(r.estado.jugador.fama).toBe(3);
      expect(hayMarca(r.estado, 'elegido', HEX)).toBe(true);
      expect(hayMarca(r.estado, 'aldea_amiga', HEX)).toBe(true);
      const otroDia: Estado = { ...r.estado, mundo: { ...r.estado.mundo, pilaEventos: [], comidaGratis: false } };
      expect(opcionesDeComida(otroDia, 'aldea').invitado).toBe(true);
    });

    it('6: el elegido y además el deseo (E041)', () => {
      const r = hastaElFinal(superior(enAldea(), 6)).r;
      expect(hayMarca(r.estado, 'elegido', HEX)).toBe(true);
      expect(r.estado.mundo.pilaEventos.at(-1)!.evento).toBe('deseo');
    });
  });
});
