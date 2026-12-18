import { Dados } from '../dados/dados';
import { ponerTrampaOculta } from '../dados/trampa-oculta';
import type { Estado } from '../estado/estado';
import { conMarca, hayMarca } from '../estado/marcas';
import { crearPartida } from '../partida/crear-partida';
import { mapaDeLaPartida } from '../mapa/donde-estas';
import { crearSeguidor } from '../seguidores/crear-seguidor';
import { tieneCondicion } from '../condiciones/condiciones-vigentes';
import { calcularModificador } from '../modificadores/calcular-modificador';
import { TIPOS_SEGUIDOR_AL_AZAR } from '../catalogos/cargar-seguidores';
import type { ResultadoMotor } from './motor';
import { continuarEvento, elegirOpcion, lanzarEventos, tirarDadosDelEvento, vistaDelEvento } from './motor';

// LA HIJA DEL GOBERNADOR (E044, 14-dic). Llegan aquí: solicitar audiencia en un puerto (4, no gasta el puerto), su
// carta (la botella o beber y bailar: +1 al dado mientras habléis) y robar en palacio (E042, 3: te pilla y te encubre;
// entonces no te lleva ante su padre). 1d6: 1 se cansa de ti (1d6 oculto: 1-3 arrestado, 4-6 te despide) · 2 nada ·
// 3-4 le caes bien: ver a su padre (si el puerto no está gastado) o seguir hablando (otra tirada) · 5 sus confidencias
// (1d6: consejos +2 a la próxima audiencia · taberna clandestina · colgante · un diplomático que se une · mapa ·
// tesoro) · 6 se enamora de la vida pirata: +1 fama la primera vez; la siguiente quiere escaparse contigo (seguidora
// nueva, 2/10, +1 a las audiencias en puertos y guaridas) o, si dices que no, sus confidencias.

const base = crearPartida(1, 'Prueba').estado;
const PUERTO = mapaDeLaPartida(base).casillas.find(c => c.rasgo === 'puerto')!;
const HEX = { col: PUERTO.col, fila: PUERTO.fila };

function enPuerto(cambios: Partial<Estado['jugador']> = {}): Estado {
  return {
    ...base,
    jugador: { ...base.jugador, sobrenombre: 'el_fuerte', oro: 100, comida: 5, fama: 0, inventario: [], seguidores: [], condiciones: [], ...cambios },
    mundo: { ...base.mundo, fase: 'accion', posicion: { ...HEX } },
  };
}

const vista = (r: ResultadoMotor) => vistaDelEvento(r.estado)!;
const textos = (r: ResultadoMotor) => [...vista(r).anteriores, ...(vista(r).lectura ? [vista(r).lectura!] : [])].map(l => l.texto ?? '').join(' | ');
const empezar = (e: Estado) => lanzarEventos(e, ['hija_del_gobernador'], new Dados(1));

/** Tira el dado de la charla (fijado) y luego lo que salga solo (los fijados de después). */
function hablar(r: ResultadoMotor, dado: number, despues: number[] = []): ResultadoMotor {
  const dados = new Dados(3);
  ponerTrampaOculta(dados, despues);
  return tirarDadosDelEvento(r.estado, dados, { resultadoTrucado: dado });
}
function elegir(r: ResultadoMotor, indice: number, fijados: number[] = []): ResultadoMotor {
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

describe('la hija del gobernador (E044)', () => {
  it('en palacio: te recibe ella, y espera al botón de hablar', () => {
    const r = empezar(enPuerto());
    expect(vista(r).modo).toBe('tirada');
    expect(textos(r)).toContain('saloncito');
  });

  it('con su carta: «¡Has venido!» y +1 al dado en TODAS las tiradas de la conversación', () => {
    let r = empezar(enPuerto({ condiciones: [{ id: 'invitado_por_la_hija' }] }));
    expect(textos(r)).toContain('¡Has venido!');
    expect(tieneCondicion(r.estado.jugador, 'invitado_por_la_hija')).toBe(false);
    expect(vista(r).tirada!.modificador).toBe(1);
    r = hablar(r, 2); // 2 + 1 = 3: le caes bien
    expect(vista(r).modo).toBe('opciones');
    // Seguir hablando: la tirada sale sola al elegirlo (sin otro botón), y sigue con el +1.
    r = elegir(r, 1, [2]);
    expect(vista(r).modo).toBe('opciones');
    expect(vista(r).anteriores.concat(vista(r).lectura ?? []).filter(l => l.tirada).at(-1)!.tirada).toMatchObject({ modificador: 1, total: 3 });
  });

  it('con un diplomático: ella le corta y quiere oírlo de tu boca (sin bono)', () => {
    const diplomatico = crearSeguidor('diplomatico', [], new Dados(1));
    const r = empezar(enPuerto({ seguidores: [diplomatico] }));
    expect(textos(r)).toContain(diplomatico.nombre);
    expect(vista(r).tirada!.modificador).toBe(0);
  });

  it('cada sobrenombre tiene su frase; con otra hija de gobernador como seguidora, se abrazan', () => {
    expect(textos(empezar(enPuerto({ sobrenombre: 'el_navegante' })))).toContain('mares');
    expect(textos(empezar(enPuerto({ sobrenombre: 'el_fuerte' })))).toContain('sillón');
    const otra = crearSeguidor('hija_del_gobernador', [], new Dados(1));
    expect(textos(empezar(enPuerto({ seguidores: [otra] })))).toContain(`${otra.nombre} y ella se conocen`);
  });

  it('1: se cansa; 1d6 oculto: 1-3 arrestado · 4-6 te despide sin más', () => {
    expect(vistaDelEvento(hastaElFinal(hablar(empezar(enPuerto()), 1, [2])).r.estado)!.titulo).toBe('¡Arrestado!');
    const despedido = hastaElFinal(hablar(empezar(enPuerto()), 1, [5]));
    expect(despedido.r.terminado).toBe(true);
    expect(despedido.r.estado.jugador).toEqual(enPuerto().jugador);
  });

  describe('3-4: le caes bien', () => {
    it('te ofrece ver a su padre: la audiencia con el gobernador (E042)', () => {
      const r = hastaElFinal(elegir(hablar(empezar(enPuerto()), 3), 0)).r;
      expect(r.estado.mundo.pilaEventos.at(-1)!.evento).toBe('audiencia_gobernador');
    });

    it('si su padre ya te recibió o te vetó, no: seguir hablando o despedirte', () => {
      for (const marca of ['audiencia_concedida', 'audiencia_vetada'] as const) {
        const r = hablar(empezar(conMarca(enPuerto(), marca, HEX)), 4);
        expect(vista(r).opciones!.map(o => o.texto).join(' ')).not.toContain('gobernador');
      }
    });

    it('robando en palacio (E042, 3): te encubre, y tampoco te lleva ante su padre', () => {
      const dados = new Dados(3);
      ponerTrampaOculta(dados, [3]);
      let r = elegirOpcion(lanzarEventos(enPuerto(), ['audiencia_gobernador'], new Dados(1)).estado, 1, dados);
      r = hastaElFinal(r).r;
      expect(textos(r)).toContain('manos en la masa');
      r = hablar(r, 3);
      expect(vista(r).opciones!.map(o => o.texto)).toEqual(['Seguir hablando con ella (puede salir bien... o no)', 'Despedirte mientras vas ganando']);
    });
  });

  describe('5: sus confidencias (1d6)', () => {
    it('1: consejos, +2 a la próxima audiencia en un puerto (se gasta)', () => {
      const r = hablar(empezar(enPuerto()), 5, [1]);
      expect(tieneCondicion(r.estado.jugador, 'consejos_de_la_hija')).toBe(true);
      expect(calcularModificador(r.estado.jugador, 'audiencia_puerto')).toBe(2);
    });

    it('3: el colgante (se vende por 40)', () => {
      expect(hablar(empezar(enPuerto()), 5, [3]).estado.jugador.inventario.map(o => o.id)).toEqual(['colgante_de_la_hija']);
    });

    it('4: un diplomático de palacio se ofrece como seguidor', () => {
      const r = elegir(hablar(empezar(enPuerto()), 5, [4]), 0);
      expect(r.estado.jugador.seguidores.map(s => s.tipo)).toEqual(['diplomatico']);
    });

    it('2 taberna clandestina · 5 mapa misterioso · 6 tesoro', () => {
      for (const [dado, evento] of [[2, 'taberna_clandestina'], [5, 'mapa_misterioso'], [6, 'tesoro']] as const) {
        const r = hastaElFinal(hablar(empezar(enPuerto()), 5, [dado])).r;
        expect(r.estado.mundo.pilaEventos.some(m => m.evento === evento) || r.terminado).toBe(true);
      }
    });
  });

  describe('6: se enamora de la vida pirata', () => {
    it('la primera vez: +1 fama (con motivo) y queda apuntado en el puerto', () => {
      const r = hablar(empezar(enPuerto()), 6);
      expect(r.estado.jugador.fama).toBe(1);
      expect(hayMarca(r.estado, 'hija_enamorada', HEX)).toBe(true);
    });

    it('la siguiente: no da más fama; quiere escaparse contigo como seguidora', () => {
      const enamorada = conMarca(enPuerto(), 'hija_enamorada', HEX);
      let r = hablar(empezar(enamorada), 6);
      expect(r.estado.jugador.fama).toBe(0);
      expect(vista(r).modo).toBe('opciones');
      r = elegir(r, 0);
      const hija = r.estado.jugador.seguidores[0];
      expect(hija).toMatchObject({ tipo: 'hija_del_gobernador', ataque: 2, resistencia: 10 });
      expect(hayMarca(r.estado, 'hija_fugada', HEX)).toBe(true);
      expect(calcularModificador(r.estado.jugador, 'audiencia_puerto')).toBe(1);
      expect(calcularModificador(r.estado.jugador, 'audiencia_guarida')).toBe(1);
      expect(calcularModificador(r.estado.jugador, 'buscar_info_puerto')).toBe(0);
    });

    it('si le dices que no: te cuenta un secreto (sus confidencias)', () => {
      const antes = hablar(empezar(conMarca(enPuerto(), 'hija_enamorada', HEX)), 6);
      const r = elegir(antes, vista(antes).opciones!.findIndex(o => o.texto.startsWith('Decirle')), [3]);
      expect(r.estado.jugador.inventario.map(o => o.id)).toEqual(['colgante_de_la_hija']);
    });

    it('después de fugarse: te recibe su hermana pequeña, y su 6 son confidencias (ni fama ni otra fuga)', () => {
      const fugada = conMarca(conMarca(enPuerto(), 'hija_enamorada', HEX), 'hija_fugada', HEX);
      const r = empezar(fugada);
      expect(textos(r)).toContain('hermana pequeña');
      const seis = hablar(r, 6, [3]);
      expect(seis.estado.jugador.fama).toBe(0);
      expect(seis.estado.jugador.inventario.map(o => o.id)).toEqual(['colgante_de_la_hija']);
    });
  });

  it('con la hija de este puerto ya fugada contigo: su carta la escribió la hermana, y las dos se abrazan', () => {
    const hija = crearSeguidor('hija_del_gobernador', [], new Dados(1));
    const fugada = conMarca(conMarca(enPuerto({ seguidores: [hija], condiciones: [{ id: 'invitado_por_la_hija' }] }), 'hija_enamorada', HEX), 'hija_fugada', HEX);
    const r = empezar(fugada);
    expect(textos(r)).toContain('su hermana pequeña: quería conocer');
    expect(textos(r)).toContain(`${hija.nombre} se lanza a abrazar a su hermana`);
  });

  it('la hija del gobernador nunca sale al azar (ni como hermano ni en las tablas)', () => {
    expect(TIPOS_SEGUIDOR_AL_AZAR.map(t => t.id)).not.toContain('hija_del_gobernador');
  });
});
