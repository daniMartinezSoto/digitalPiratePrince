import { Dados } from '../dados/dados';
import { ponerTrampaOculta } from '../dados/trampa-oculta';
import type { Estado } from '../estado/estado';
import { crearPartida } from '../partida/crear-partida';
import {
  apostarEnLaTaberna,
  contratarEnLaTaberna,
  elegirEnLaTaberna,
  fijarProximaCartaEnLaTaberna,
  hacerEnLaTaberna,
  levantarseEnLaTaberna,
  plantarseEnLaTaberna,
  rechazarEnLaTaberna,
  salirDeLaTaberna,
} from './local-taberna';
import type { ResultadoMotor } from './motor';
import type { VistaDeLaTaberna } from '../locales/taberna';
import { continuarEvento, elegirOpcion, lanzarEventos, tirarDadosDelEvento, vistaDelEvento } from './motor';

// TABERNA CLANDESTINA (E081, 30-nov). Un solo evento (la llaman Pit, buscar información en puerto y la
// jungla): según dónde estés cambia la entrada y después se abre la taberna ("local": "taberna"):
// 2 cosas distintas de 5 (cartas, pulso, contratar, información, beber y bailar), sin gastar el día.
// Beber y bailar: 1 multa (sin pagar: en puerto la guardia; si no, te echan con −1 PV, y la visita se
// acaba) · 2 subasta · 3 contrabandista · 4 un amigo · 5 la hija del gobernador · 6 una canción (+1 fama).
// Al salir, si bebiste, 1d6 oculto: con un 1, borracho (E077).

type Donde = 'barco' | 'puerto' | 'otro';

function estadoEn(donde: Donde = 'puerto', cambios: Partial<Estado['jugador']> = {}): Estado {
  const { estado } = crearPartida(1, 'Prueba');
  const posicion = donde === 'barco' ? { ...estado.mundo.posicionBarco } : donde === 'puerto' ? { col: 6, fila: 2 } : estado.mundo.posicion;
  return {
    ...estado,
    jugador: { ...estado.jugador, sobrenombre: 'el_fuerte', fuerza: 3, oro: 200, vida: 10, inventario: [], seguidores: [], condiciones: [], ...cambios },
    mundo: { ...estado.mundo, fase: 'accion', posicion },
  };
}

const vista = (r: ResultadoMotor) => vistaDelEvento(r.estado)!;
const entrar = (estado: Estado = estadoEn()) => lanzarEventos(estado, ['taberna_clandestina'], new Dados(1));
const dados = (n = 1) => new Dados(n);

function continuar(r: ResultadoMotor): ResultadoMotor {
  for (let i = 0; i < 10 && !r.terminado && vista(r).modo === 'continuar'; i++) r = continuarEvento(r.estado, dados());
  return r;
}

/** Bebe y la tirada de beber y bailar saca ese número. */
function beber(r: ResultadoMotor, numero: number): ResultadoMotor {
  const bebiendo = hacerEnLaTaberna(r.estado, 'beber', dados());
  expect(vista(bebiendo).titulo).toBe('Beber y bailar');
  return tirarDadosDelEvento(bebiendo.estado, dados(), { resultadoTrucado: numero });
}

describe('taberna clandestina (E081)', () => {
  it('la entrada cambia según dónde estés; después, la taberna con sus 5 cosas', () => {
    const frases: [Donde, string][] = [['barco', 'barco-taberna de Pit'], ['puerto', 'sótano del puerto'], ['otro', 'choza de contrabandistas']];
    for (const [donde, frase] of frases) {
      const r = entrar(estadoEn(donde));
      expect(JSON.stringify(vista(r)), donde).toContain(frase);
      expect(vista(r).modo).toBe('local');
      expect((vista(r).local as VistaDeLaTaberna).actividades.map(a => [a.actividad, a.disponible])).toEqual([['cartas', true], ['pulso', true], ['contratar', true], ['informacion', true], ['beber', true]]);
      expect((vista(r).local as VistaDeLaTaberna).quedan).toBe(2);
    }
  });

  it('2 cosas distintas: la hecha y, tras dos, todas desactivadas; no gasta el día', () => {
    let r = hacerEnLaTaberna(entrar().estado, 'pulso', dados(), 10);
    expect((vista(r).local as VistaDeLaTaberna).actividades.find(a => a.actividad === 'pulso')).toMatchObject({ disponible: false, motivo: 'ya_hecha' });
    r = hacerEnLaTaberna(r.estado, 'informacion', dados());
    r = continuar(r);
    if (vista(r)?.modo === 'local') {
      expect((vista(r).local as VistaDeLaTaberna).quedan).toBe(0);
      expect((vista(r).local as VistaDeLaTaberna).actividades.filter(a => a.disponible)).toEqual([]);
      expect(() => hacerEnLaTaberna(r.estado, 'cartas', dados())).toThrow(/no_quedan/);
    }
    expect(r.estado.mundo.fase).toBe('accion');
    expect(r.estado.mundo.accionEnCurso).toBeNull();
  });

  it('sin oro, cartas y pulso desactivados', () => {
    const r = entrar(estadoEn('puerto', { oro: 0 }));
    const local = (vista(r).local as VistaDeLaTaberna);
    expect(local.actividades.filter(a => !a.disponible).map(a => [a.actividad, a.motivo])).toEqual([['cartas', 'sin_oro'], ['pulso', 'sin_oro']]);
  });

  it('pulso: la apuesta se gana o se pierde y se ve el dado del chequeo', () => {
    const r = hacerEnLaTaberna(entrar().estado, 'pulso', dados(8), 25);
    expect(vista(r).lectura?.chequeo).toBeDefined();
    expect(vista(r).lectura?.local).toMatchObject({ actividad: 'pulso', apostado: 25 });
    expect([175, 225]).toContain(r.estado.jugador.oro);
  });

  it('cartas: sentarse, una mano (acierto y plantarse) y levantarse; con la mesa no se puede salir', () => {
    let r = hacerEnLaTaberna(entrar().estado, 'cartas', dados());
    expect((vista(r).local as VistaDeLaTaberna).mesa).toMatchObject({ tipo: 'cartas', mano: null });
    expect(() => salirDeLaTaberna(r.estado, dados())).toThrow(/mesa/);
    r = fijarProximaCartaEnLaTaberna(r.estado, 'hearts_3', dados());
    r = apostarEnLaTaberna(r.estado, 10, dados());
    r = fijarProximaCartaEnLaTaberna(r.estado, 'clubs_K', dados());
    r = elegirEnLaTaberna(r.estado, 'mayor', dados());
    expect(vista(r).lectura?.local).toMatchObject({ actividad: 'cartas', jugada: { resultado: 'acierto' } });
    r = plantarseEnLaTaberna(r.estado, dados());
    expect(r.estado.jugador.oro).toBe(210);
    r = levantarseEnLaTaberna(r.estado, dados());
    expect((vista(r).local as VistaDeLaTaberna).mesa).toBeUndefined();
    expect((vista(r).local as VistaDeLaTaberna).hechas).toEqual(['cartas']);
  });

  it('contratar: sale alguien de la tabla de buscar seguidor; se contrata pagando, o se rechaza', () => {
    // Con esta semilla sale un seguidor (no el cartógrafo).
    let semilla = 1;
    let r = hacerEnLaTaberna(entrar().estado, 'contratar', dados(semilla));
    while (!(vista(r)?.local as VistaDeLaTaberna | undefined)?.seguidor && semilla < 50) r = hacerEnLaTaberna(entrar().estado, 'contratar', dados(++semilla));
    const oferta = (vista(r).local as VistaDeLaTaberna).seguidor!;
    const contratado = contratarEnLaTaberna(r.estado, dados());
    expect(contratado.estado.jugador.seguidores.map(s => s.tipo)).toEqual([oferta.seguidor]);
    expect(contratado.estado.jugador.oro).toBe(200 - oferta.precio);
    expect((vista(contratado).local as VistaDeLaTaberna).seguidor).toBeUndefined();

    const rechazado = rechazarEnLaTaberna(r.estado, dados());
    expect(rechazado.estado.jugador.seguidores).toEqual([]);
    expect((vista(rechazado).local as VistaDeLaTaberna).hechas).toEqual(['contratar']);
  });

  it('buscar información: la tabla del puerto, sin sobornos; nunca vuelve a salir la taberna', () => {
    for (let semilla = 1; semilla <= 40; semilla++) {
      const r = hacerEnLaTaberna(entrar().estado, 'informacion', dados(semilla));
      expect(vista(r).lectura?.tirada?.dados).toHaveLength(3);
      expect(r.estado.mundo.pilaEventos.filter(m => m.evento === 'taberna_clandestina')).toHaveLength(1);
      expect(r.estado.mundo.ultimaBusquedaInformacion).toBe(estadoEn().mundo.ultimaBusquedaInformacion);
    }
  });

  describe('beber y bailar', () => {
    it('al acabar, vuelve a la taberna (la canción: +1 fama)', () => {
      const r = continuar(beber(entrar(), 6));
      expect(r.estado.jugador.fama).toBe(1);
      expect(vista(r)).toMatchObject({ titulo: 'Taberna clandestina', modo: 'local' });
      expect((vista(r).local as VistaDeLaTaberna).hechas).toEqual(['beber']);
    });

    it('la multa: pagarla y seguir en la taberna', () => {
      const r = continuar(elegirOpcion(beber(entrar(), 1).estado, 0, dados()));
      expect(r.estado.jugador.oro).toBe(190);
      expect(vista(r).modo).toBe('local');
    });

    it('no pagar fuera del puerto: te echan a patadas (−1 PV) y la visita se acaba', () => {
      for (const donde of ['barco', 'otro'] as const) {
        const r = continuar(elegirOpcion(beber(entrar(estadoEn(donde)), 1).estado, 1, dados()));
        expect(r.estado.jugador.vida, donde).toBe(9);
        expect(r.estado.mundo.pilaEventos.some(m => m.evento === 'taberna_clandestina'), donde).toBe(false);
      }
    });

    it('no pagar en el puerto: la guardia (E057); al acabar con ella, la taberna se ha cerrado', () => {
      const r = continuar(elegirOpcion(beber(entrar(), 1).estado, 1, dados()));
      expect(vista(r).titulo).toBe('Guardia');
      expect(r.estado.mundo.pilaEventos.find(m => m.evento === 'taberna_clandestina')?.local?.cerrada).toBe(true);
    });

    it('la hija del gobernador: te cita en un puerto (si ya te había citado, nada más)', () => {
      const r = continuar(beber(entrar(), 5));
      expect(r.estado.jugador.condiciones.map(c => c.id)).toEqual(['carta_de_la_hija_del_gobernador']);
      const yaCitado = beber(entrar(estadoEn('puerto', { condiciones: [{ id: 'carta_de_la_hija_del_gobernador' }] })), 5);
      expect(JSON.stringify(vista(yaCitado))).toContain('la cita sigue en pie');
    });

    it('al salir habiendo bebido: 1d6 oculto, con un 1 borracho (E077); con otro número, nada', () => {
      const bebido = continuar(beber(entrar(), 6));
      const conUno = dados();
      ponerTrampaOculta(conUno, 1);
      expect(vista(salirDeLaTaberna(bebido.estado, conUno)).titulo).toBe('Borracho');
      const conDos = dados();
      ponerTrampaOculta(conDos, 2);
      expect(salirDeLaTaberna(bebido.estado, conDos).terminado).toBe(true);
    });
  });

  it('salir sin haber bebido: el evento termina sin más', () => {
    const r = salirDeLaTaberna(entrar().estado, dados());
    expect(r.terminado).toBe(true);
    expect(r.estado.jugador).toEqual(estadoEn().jugador);
  });
});
