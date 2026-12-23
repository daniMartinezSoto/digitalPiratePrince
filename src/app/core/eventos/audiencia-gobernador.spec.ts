import { Dados } from '../dados/dados';
import { ponerTrampaOculta } from '../dados/trampa-oculta';
import type { Estado } from '../estado/estado';
import { conMarca, hayMarca } from '../estado/marcas';
import { crearPartida } from '../partida/crear-partida';
import { mapaDeLaPartida } from '../mapa/donde-estas';
import { crearSeguidor } from '../seguidores/crear-seguidor';
import { tieneCondicion } from '../condiciones/condiciones-vigentes';
import type { ResultadoMotor } from './motor';
import { continuarEvento, elegirOpcion, hacerChequeo, lanzarEventos, tirarDadosDelEvento, vistaDelEvento } from './motor';

// AUDIENCIA CON EL GOBERNADOR (E042, 14-dic). Llegan aquí: solicitar audiencia en un puerto (5-6), las cartas de
// recomendación de Bob, el alguacil de buscar información (18; también en la guarida o en la taberna, con el
// gobernador de incógnito) y su hija (E044, 3-4). En su palacio apunta él mismo la audiencia concedida.
// Elige: seguir con la audiencia (1d6, el diplomático +1; cambiada el 14-dic para que no frustre: 1 insolente, 1d6 oculto:
// 1-3 arrestado, 4-6 te despacha con 2d6x2 · 2 subasta · 3-4 patente de corso (+1 fama solo la primera vez; si ya la
// llevas, como el 5) · 5 +100 oro y +10 comida · 6 +1 fama y +70), robar o espiar
// (1 arrestado · 2 guardia · 3 su hija · 4 2d6x2 de oro · 5-6 secretos de palacio: 1 nada · 2 chantaje 1d6x10 ·
// 3 mapa misterioso · 4 patente en blanco (sin fama; si ya la llevas, +50) · 5 tesoro · 6 papeles falsos, +1 fama) o secuestrarlo
// (Fuerza e Ingenio suman ±1 al dado; aquí ya no te recibirá: 1-2 arrestado · 3 capturan a un seguidor, sin
// ninguno te arrestan · 4 escapas · 5 cicatriz +1 fama · 6 rehén +1 fama: rescate +200 o acabar con él +1 fama).

const base = crearPartida(1, 'Prueba').estado;
const mapa = mapaDeLaPartida(base);
const PUERTO = mapa.casillas.find(c => c.rasgo === 'puerto')!;
const GUARIDA = { col: 18, fila: 2 };
const JUNGLA = mapa.casillas.find(c => !c.rasgo && c.terreno === 'jungla')!;

function estadoEn(donde: 'puerto' | 'guarida' | 'jungla', cambios: Partial<Estado['jugador']> = {}): Estado {
  const casilla = donde === 'puerto' ? PUERTO : donde === 'guarida' ? GUARIDA : JUNGLA;
  const estado: Estado = {
    ...base,
    jugador: { ...base.jugador, sobrenombre: 'el_fuerte', fuerza: 3, ingenio: 3, oro: 100, comida: 5, fama: 0, inventario: [], seguidores: [], condiciones: [], ...cambios },
    mundo: { ...base.mundo, fase: 'accion', posicion: { col: casilla.col, fila: casilla.fila } },
  };
  return donde === 'guarida' ? conMarca(estado, 'guarida_neutral', GUARIDA) : estado;
}

const vista = (r: ResultadoMotor) => vistaDelEvento(r.estado)!;
const textos = (r: ResultadoMotor) => [...vista(r).anteriores, ...(vista(r).lectura ? [vista(r).lectura!] : [])].map(l => l.texto ?? '').join(' | ');
const empezar = (e: Estado) => lanzarEventos(e, ['audiencia_gobernador'], new Dados(1));

/** Elige la opción con los dados ocultos fijados (las tiradas y chequeos que salen solos los usan en orden). */
function elegir(r: ResultadoMotor, indice: number, fijados: number[] = []): ResultadoMotor {
  const dados = new Dados(7);
  ponerTrampaOculta(dados, fijados);
  return elegirOpcion(r.estado, indice, dados);
}

/** El secuestro, paso a paso (14-dic: cada tirada con su botón, para que se vea cada dado): Fuerza, Ingenio y el golpe. */
function secuestrar(r: ResultadoMotor, fuerza: number, ingenio: number, golpe: number): ResultadoMotor {
  r = elegir(r, 2);
  r = hacerChequeo(r.estado, new Dados(5), { dadoTrucado: fuerza });
  r = hacerChequeo(r.estado, new Dados(5), { dadoTrucado: ingenio });
  return tirarDadosDelEvento(r.estado, new Dados(5), { resultadoTrucado: golpe });
}

function hastaElFinal(r: ResultadoMotor): { r: ResultadoMotor; pendientes: string[] } {
  const pendientes = [...r.pendientes];
  for (let i = 0; i < 10 && !r.terminado && vista(r).modo === 'continuar'; i++) {
    r = continuarEvento(r.estado, new Dados(1));
    pendientes.push(...r.pendientes);
  }
  return { r, pendientes };
}

describe('audiencia con el gobernador (E042)', () => {
  describe('la entrada, según dónde estés', () => {
    it('en su puerto: el palacio, y apunta la audiencia concedida (por si llegas con las cartas o el alguacil)', () => {
      const r = empezar(estadoEn('puerto'));
      expect(vista(r).modo).toBe('opciones');
      expect(textos(r)).toContain('palacio');
      expect(hayMarca(r.estado, 'audiencia_concedida', PUERTO)).toBe(true);
      expect(vista(r).opciones!.map(o => o.texto)).toHaveLength(3);
    });

    it('en su puerto, si ya te recibió (llegas con el alguacil) o no quiere verte (lo secuestraste): te quedas en la puerta', () => {
      for (const marca of ['audiencia_concedida', 'audiencia_vetada'] as const) {
        const r = empezar(conMarca(estadoEn('puerto'), marca, PUERTO));
        expect(vista(r).modo).toBe('continuar');
        expect(textos(r)).toContain('puertas del palacio');
      }
    });

    it('en una guarida: de incógnito, sin apuntar nada (allí manda el capitán pirata)', () => {
      const r = empezar(estadoEn('guarida'));
      expect(textos(r)).toContain('de incógnito');
      expect(textos(r)).toContain('guarida');
      expect(r.estado.mundo.marcas.some(m => m.tipo === 'audiencia_concedida')).toBe(false);
    });

    it('en otro sitio (la taberna de la jungla): en un reservado, de incógnito', () => {
      const r = empezar(estadoEn('jungla'));
      expect(textos(r)).toContain('reservado');
    });

    it('de incógnito no se limita (14-dic): fuera del puerto no apunta nada y puede volver a salir', () => {
      const primera = empezar(estadoEn('guarida'));
      expect(primera.estado.mundo.marcas.some(m => m.tipo.startsWith('audiencia'))).toBe(false);
      expect(vista(empezar({ ...estadoEn('jungla'), mundo: { ...estadoEn('jungla').mundo, banderas: primera.estado.mundo.banderas } })).modo).toBe('opciones');
    });

    it('con un diplomático: te presenta por su nombre y suma +1 al dado de la audiencia', () => {
      const diplomatico = crearSeguidor('diplomatico', [], new Dados(1));
      const r = empezar(estadoEn('puerto', { seguidores: [diplomatico] }));
      expect(textos(r)).toContain(diplomatico.nombre);
      const tirada = elegir(r, 0, [1]);
      expect(tirada.estado.mundo.pilaEventos.at(-1)!.lectura!.tirada).toMatchObject({ modificador: 1, total: 2 });
    });

    it('cada sobrenombre tiene su frase (14-dic); también de incógnito', () => {
      expect(textos(empezar(estadoEn('puerto', { sobrenombre: 'el_influyente' })))).toContain('tabernas');
      expect(textos(empezar(estadoEn('puerto', { sobrenombre: 'el_heredero' })))).toContain('tu familia');
      expect(textos(empezar(estadoEn('jungla', { sobrenombre: 'el_maldito' })))).toContain('maldición');
      expect(textos(empezar(estadoEn('puerto', { sobrenombre: 'el_fuerte' })))).toContain('bruto');
    });

    it('con la hija de otro gobernador como seguidora: la mira de reojo, por su nombre', () => {
      const hija = crearSeguidor('hija_del_gobernador', [], new Dados(1));
      expect(textos(empezar(estadoEn('puerto', { seguidores: [hija] })))).toContain(`mira de reojo a ${hija.nombre}`);
    });

    it('con su propia hija (la que se fugó de este puerto) como seguidora: se pone blanco', () => {
      const hija = crearSeguidor('hija_del_gobernador', [], new Dados(1));
      const suya = conMarca(estadoEn('puerto', { seguidores: [hija] }), 'hija_fugada', PUERTO);
      expect(textos(empezar(suya))).toContain(`se pone blanco al ver a ${hija.nombre}`);
    });
  });

  describe('seguir con la audiencia', () => {
    it('1: le pareces un insolente; 1d6 oculto: 1-3 arrestado (E023) · 4-6 te despacha con 2d6x2 de oro', () => {
      expect(vista(hastaElFinal(elegir(empezar(estadoEn('puerto')), 0, [1, 3])).r).titulo).toBe('¡Arrestado!');
      const despachado = elegir(empezar(estadoEn('puerto')), 0, [1, 4]);
      expect(despachado.estado.jugador.oro).toBeGreaterThanOrEqual(104);
      expect(despachado.estado.jugador.oro).toBeLessThanOrEqual(124);
    });

    it('2: la subasta (E084), en palacio', () => {
      const r = hastaElFinal(elegir(empezar(estadoEn('puerto')), 0, [2])).r;
      expect(vista(r).titulo).toBe('Subasta clandestina');
      expect(JSON.stringify(vista(r))).toContain('Nobles con máscaras de terciopelo');
    });

    it('5: +100 de oro y +10 de comida', () => {
      const r = elegir(empezar(estadoEn('puerto')), 0, [5]);
      expect(r.estado.jugador).toMatchObject({ oro: 200, comida: 15 });
    });

    it('6: +1 fama (con su motivo) y +70 de oro', () => {
      const r = elegir(empezar(estadoEn('puerto')), 0, [6]);
      expect(r.estado.jugador).toMatchObject({ oro: 170, fama: 1 });
    });

    it('3-4: la patente de corso; aceptarla da +1 fama solo la primera vez en la partida', () => {
      let r = elegir(empezar(estadoEn('puerto')), 0, [4]);
      expect(vista(r).modo).toBe('opciones');
      expect(textos(r)).toContain('perro de la corona');
      r = elegir(r, 0);
      expect(tieneCondicion(r.estado.jugador, 'patente_de_corso')).toBe(true);
      expect(r.estado.jugador.fama).toBe(1);
      expect(r.estado.mundo.banderas['patente_del_gobernador']).toBe(true);
      // Otra vez (en otro puerto: aquí ya te recibió), sin la patente (se la quedó un guardia): ya no da fama.
      const despues = hastaElFinal(r).r.estado;
      const sinPatente: Estado = { ...despues, jugador: { ...despues.jugador, condiciones: [] }, mundo: { ...despues.mundo, marcas: [] } };
      const otra = elegir(elegir(empezar(sinPatente), 0, [4]), 0);
      expect(otra.estado.jugador.fama).toBe(1);
    });

    it('3-4: rechazarla, sin nada', () => {
      const r = elegir(elegir(empezar(estadoEn('puerto')), 0, [4]), 1);
      expect(tieneCondicion(r.estado.jugador, 'patente_de_corso')).toBe(false);
      expect(r.estado.jugador.fama).toBe(0);
    });

    it('3-4 con la patente ya puesta: pasa al 5 (+100 de oro y +10 de comida)', () => {
      const r = elegir(empezar(estadoEn('puerto', { condiciones: [{ id: 'patente_de_corso' }] })), 0, [3]);
      expect(r.estado.jugador).toMatchObject({ oro: 200, comida: 15 });
    });
  });

  describe('robar o espiar', () => {
    it('4: 2d6x2 de oro', () => {
      const r = elegir(empezar(estadoEn('puerto')), 1, [4]);
      expect(r.estado.jugador.oro).toBeGreaterThanOrEqual(104);
      expect(r.estado.jugador.oro).toBeLessThanOrEqual(124);
    });

    it('5-6: secretos de palacio (1d6): 2 chantaje · 4 patente en blanco (sin fama) · 6 papeles falsos +1 fama', () => {
      expect(elegir(empezar(estadoEn('puerto')), 1, [5, 2]).estado.jugador.oro).toBeGreaterThan(100);
      const patente = elegir(empezar(estadoEn('puerto')), 1, [6, 4]);
      expect(tieneCondicion(patente.estado.jugador, 'patente_de_corso')).toBe(true);
      expect(patente.estado.jugador.fama).toBe(0);
      expect(elegir(empezar(estadoEn('puerto', { condiciones: [{ id: 'patente_de_corso' }] })), 1, [6, 4]).estado.jugador.oro).toBe(150);
      expect(elegir(empezar(estadoEn('puerto')), 1, [5, 6]).estado.jugador.fama).toBe(1);
      expect(hastaElFinal(elegir(empezar(estadoEn('puerto')), 1, [5, 5])).r.estado.mundo.pilaEventos.some(m => m.evento === 'tesoro')).toBe(true);
    });

    it('2: el guardia (E057); 3: su hija (E044)', () => {
      expect(continuarEvento(elegir(empezar(estadoEn('puerto')), 1, [2]).estado, new Dados(1)).estado.mundo.pilaEventos.some(m => m.evento === 'guardia')).toBe(true);
      expect(hastaElFinal(elegir(empezar(estadoEn('puerto')), 1, [3])).r.estado.mundo.pilaEventos.map(m => m.evento)).toEqual(['audiencia_gobernador', 'hija_del_gobernador']);
    });
  });

  describe('de incógnito (14-dic): registrar su equipaje en vez de robar, y el secuestro con +1', () => {
    it('las opciones', () => {
      expect(vista(empezar(estadoEn('guarida'))).opciones!.map(o => o.texto)).toEqual([
        'Seguir adelante con la audiencia',
        'Registrar su equipaje mientras su escolta se distrae (podrían pillarte)',
        'Secuestrarlo (Fuerza e Ingenio; de incógnito lleva poca escolta: +1 al dado)',
      ]);
    });

    it('registrar: la tabla de secretos, pero el 1 es que su escolta te pilla (el guardia)', () => {
      const r = hastaElFinal(elegir(empezar(estadoEn('jungla')), 1, [1])).r;
      expect(r.estado.mundo.pilaEventos.at(-1)!.evento).toBe('guardia');
      const fama = elegir(empezar(estadoEn('jungla')), 1, [6]);
      expect(fama.estado.jugador.fama).toBe(1);
    });

    it('secuestro: +1 al dado (y no apunta nada en la casilla)', () => {
      const r = secuestrar(empezar(estadoEn('guarida')), 1, 1, 3);
      expect(vista(r).anteriores.concat(vista(r).lectura ?? []).find(l => l.tirada)!.tirada).toMatchObject({ modificador: 3, total: 6 });
      expect(r.estado.mundo.marcas.some(m => m.tipo === 'audiencia_vetada')).toBe(false);
    });
  });

  describe('secuestrarlo', () => {
    it('en su puerto, ya no te recibirá (audiencia vetada)', () => {
      const r = secuestrar(empezar(estadoEn('puerto')), 1, 1, 4);
      expect(hayMarca(r.estado, 'audiencia_vetada', PUERTO)).toBe(true);
    });

    it('los dos chequeos superados suman +2: un 4 es un 6, y tienes un rehén', () => {
      let r = secuestrar(empezar(estadoEn('puerto')), 1, 1, 4);
      expect(vista(r).anteriores.find(l => l.tirada)!.tirada).toMatchObject({ modificador: 2, total: 6 });
      expect(r.estado.jugador.fama).toBe(1);
      expect(vista(r).modo).toBe('opciones');
      r = elegir(r, 0);
      expect(r.estado.jugador.oro).toBe(300);
      const acabar = elegir(secuestrar(empezar(estadoEn('puerto')), 1, 1, 4), 1);
      expect(acabar.estado.jugador.fama).toBe(2);
    });

    it('los dos fallados restan −2: un 6 es un 4 (escapas sin más)', () => {
      const r = secuestrar(empezar(estadoEn('puerto')), 6, 6, 6);
      expect(r.estado.mundo.pilaEventos.at(-1)!.lectura!.tirada).toMatchObject({ modificador: -2, total: 4 });
      expect(r.estado.jugador).toMatchObject({ oro: 100, fama: 0 });
    });

    it('3: atrapan a uno de tus seguidores y muere (también un inseparable)', () => {
      const pegado = { ...crearSeguidor('nativo', [], new Dados(2)), inseparable: true };
      const r = secuestrar(empezar(estadoEn('puerto', { seguidores: [pegado] })), 1, 6, 3);
      expect(r.estado.jugador.seguidores).toEqual([]);
      expect(r.estado.mundo.finPartida).toBeFalsy();
    });

    it('3: si es el hermano (vital), pierdes la partida', () => {
      const hermano = { ...crearSeguidor('forzudo', [], new Dados(2)), inseparable: true, vital: true };
      const r = secuestrar(empezar(estadoEn('puerto', { seguidores: [hermano] })), 1, 6, 3);
      expect(r.estado.mundo.finPartida).toMatchObject({ resultado: 'derrota' });
    });

    it('3 sin seguidores: te arrestan', () => {
      const { r } = hastaElFinal(secuestrar(empezar(estadoEn('puerto')), 1, 6, 3));
      expect(vista(r).titulo).toBe('¡Arrestado!');
      expect(tieneCondicion(r.estado.jugador, 'secuestro_frustrado')).toBe(true); // −1 en el juicio
    });
  });
});
