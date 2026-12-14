import { Dados } from '../dados/dados';
import { ponerTrampaOculta } from '../dados/trampa-oculta';
import type { Estado } from '../estado/estado';
import { conMarca, hayMarca } from '../estado/marcas';
import { tripulacionMaxActual } from '../condiciones/consultas';
import { crearPartida } from '../partida/crear-partida';
import { crearSeguidor } from '../seguidores/crear-seguidor';
import type { ResultadoMotor } from './motor';
import { cerrarCombateDelEvento, continuarEvento, elegirOpcion, empezarCombateDelEvento, hacerChequeo, lanzarEventos, tirarDadosDelEvento, vistaDelEvento } from './motor';

// AUDIENCIA CON EL CAPITÁN PIRATA (E045, 30-nov). La llaman la guarida neutral (solicitar audiencia) y el
// barco pirata neutral de E008. 1d6: 1 colgado de los pulgares (Fuerza o arrestado) · 2 su guardaespaldas
// (2/10, se puede huir) y te echan: en la guarida, a una casilla vecina y no puedes volver a entrar ·
// 3 impuesto de 25 (pagar, o Ingenio para escaquearte: superado, te regala una botella de ron; si fallas, el guardaespaldas) · 4 +50 · 5 +50 y
// tripulación al máximo · 6 +100 y tripulación al máximo. De 4 a 6: +1 fama la primera vez en toda la
// partida; las siguientes, +30 de oro más.
// Cambiado el 3-dic (repaso de decisiones): 5 = eliges hombres (tripulación al máximo) u oro (+100) ·
// 6 = eliges una mejora del barco (las que ya tienes, desactivadas; con las tres, +200 de oro).
const GUARIDA = { col: 18, fila: 2 };

function estadoEn(donde: 'guarida' | 'barco', cambios: Partial<Estado['jugador']> = {}): Estado {
  const { estado } = crearPartida(1, 'Prueba');
  const base: Estado = {
    ...estado,
    jugador: { ...estado.jugador, sobrenombre: 'el_fuerte', fuerza: 3, ingenio: 3, oro: 100, tripulacion: 10, inventario: [], seguidores: [], condiciones: [], ...cambios },
    mundo: { ...estado.mundo, fase: 'accion', posicion: donde === 'barco' ? { ...estado.mundo.posicionBarco } : { ...GUARIDA } },
  };
  return donde === 'guarida' ? conMarca(base, 'guarida_neutral', GUARIDA) : base;
}

const vista = (r: ResultadoMotor) => vistaDelEvento(r.estado)!;
const audiencia = (estado: Estado, dado: number) => tirarDadosDelEvento(lanzarEventos(estado, ['audiencia_capitan_pirata'], new Dados(1)).estado, new Dados(1), { resultadoTrucado: dado });

function continuar(r: ResultadoMotor): ResultadoMotor {
  for (let i = 0; i < 10 && !r.terminado && vista(r).modo === 'continuar'; i++) r = continuarEvento(r.estado, new Dados(1));
  return r;
}

function pelear(r: ResultadoMotor, resultado: 'victoria' | 'huida'): ResultadoMotor {
  const enCombate = empezarCombateDelEvento(r.estado, new Dados(1)).estado;
  const combate = enCombate.mundo.combate!;
  const acabado: Estado = {
    ...enCombate,
    mundo: { ...enCombate.mundo, combate: { ...combate, resultado, enemigos: resultado === 'victoria' ? combate.enemigos.map(e => ({ ...e, resistencia: 0 })) : combate.enemigos } },
  };
  return cerrarCombateDelEvento(acabado, new Dados(1));
}

describe('audiencia con el capitán pirata (E045)', () => {
  it('con su imagen y la tirada de 1d6', () => {
    const r = lanzarEventos(estadoEn('guarida'), ['audiencia_capitan_pirata'], new Dados(1));
    expect(vista(r)).toMatchObject({ modo: 'tirada', imagen: 'eventos/capitanPirata.png', tirada: { dado: '1d6' } });
  });

  describe('el capitán te reconoce (14-dic)', () => {
    const textos = (r: ResultadoMotor) => [...vista(r).anteriores, ...(vista(r).lectura ? [vista(r).lectura!] : [])].map(l => l.texto ?? '').join(' | ');
    const lanzar = (e: Estado) => lanzarEventos(e, ['audiencia_capitan_pirata'], new Dados(1));

    it('con patente de corso: «perro de la corona», −1 al dado, avisado antes de tirar', () => {
      const r = lanzar(estadoEn('guarida', { condiciones: [{ id: 'patente_de_corso' }] }));
      expect(vista(r).modo).toBe('tirada');
      expect(textos(r)).toContain('perro de la corona');
      expect(vista(r).tirada!.modificador).toBe(-1);
      expect(vista(lanzar(estadoEn('guarida'))).tirada!.modificador).toBe(0);
    });

    it('frase según el sobrenombre; un viejo compañero pirata y una dama de palacio, por su nombre', () => {
      expect(textos(lanzar(estadoEn('guarida', { sobrenombre: 'el_influyente' })))).toContain('celebridad');
      const viejo = crearSeguidor('pirata_anciano', [], new Dados(1));
      expect(textos(lanzar(estadoEn('guarida', { seguidores: [viejo] })))).toContain(`reconoce a ${viejo.nombre}`);
      const dama = crearSeguidor('hija_del_gobernador', [], new Dados(2));
      expect(textos(lanzar(estadoEn('guarida', { seguidores: [dama] })))).toContain(`mirando a ${dama.nombre}`);
    });
  });

  describe('1: colgado de los pulgares', () => {
    it('superas la Fuerza: huyes sin más', () => {
      const r = continuar(hacerChequeo(audiencia(estadoEn('guarida'), 1).estado, new Dados(1), { dadoTrucado: 1 }));
      expect(r.terminado).toBe(true);
      expect(r.estado.jugador).toEqual(estadoEn('guarida').jugador);
    });

    it('fallas: te entregan (arrestado, E023, aún pendiente)', () => {
      let r = hacerChequeo(audiencia(estadoEn('guarida'), 1).estado, new Dados(1), { dadoTrucado: 6 });
      const pendientes = [...r.pendientes];
      for (let i = 0; i < 5 && !r.terminado; i++) { r = continuarEvento(r.estado, new Dados(1)); pendientes.push(...r.pendientes); }
      expect(pendientes).toContain('arrestado');
    });
  });

  describe('2: el guardaespaldas', () => {
    it('un combate contra el guardaespaldas (2/10), del que se puede huir', () => {
      const r = audiencia(estadoEn('guarida'), 2);
      expect(vista(r).modo).toBe('combate');
      const combate = empezarCombateDelEvento(r.estado, new Dados(1)).estado.mundo.combate!;
      expect(combate.enemigos.map(e => [e.tipo, e.ataque, e.resistencia])).toEqual([['guardaespaldas_pirata', 2, 10]]);
      expect(combate.puedeHuir).toBe(true);
    });

    it('en la guarida, ganes o huyas, te echan a una casilla vecina y la guarida queda bloqueada', () => {
      for (const resultado of ['victoria', 'huida'] as const) {
        const r = continuar(pelear(audiencia(estadoEn('guarida'), 2), resultado));
        expect(r.estado.mundo.posicion, resultado).not.toEqual(GUARIDA);
        expect(hayMarca(r.estado, 'casilla_bloqueada', GUARIDA), resultado).toBe(true);
      }
    });

    it('en el mar, vuelves a tu barco y no se bloquea nada', () => {
      const antes = estadoEn('barco');
      const r = continuar(pelear(audiencia(antes, 2), 'victoria'));
      expect(r.estado.mundo.posicion).toEqual(antes.mundo.posicion);
      expect(r.estado.mundo.marcas).toEqual(antes.mundo.marcas);
    });
  });

  describe('3: el impuesto', () => {
    it('pagar 25 (sin oro, desactivado)', () => {
      const r = continuar(elegirOpcion(audiencia(estadoEn('guarida'), 3).estado, 0, new Dados(1)));
      expect(r.estado.jugador.oro).toBe(75);
      expect(vista(audiencia(estadoEn('guarida', { oro: 20 }), 3)).opciones![0]).toMatchObject({ disponible: false, motivo: 'sin_oro' });
    });

    it('escaquearte: el chequeo de Ingenio se hace al elegirlo (sin otro botón); si fallas, el guardaespaldas', () => {
      const conDado = (n: number) => {
        const d = new Dados(1);
        ponerTrampaOculta(d, n);
        return d;
      };
      const impuesto = audiencia(estadoEn('guarida'), 3).estado;
      const bien = elegirOpcion(impuesto, 1, conDado(1));
      expect(vista(bien).lectura?.chequeo).toMatchObject({ caracteristica: 'ingenio', dado: 1, superado: true });
      expect(continuar(bien).estado.jugador.oro).toBe(100);
      // Y te regala una botella de ron «para el camino» (14-dic).
      expect(continuar(bien).estado.jugador.inventario.map(o => o.id)).toEqual(['ron']);
      expect(continuar(bien).terminado).toBe(true);
      const mal = elegirOpcion(impuesto, 1, conDado(6));
      // El chequeo fallado se queda arriba y debajo sale ya el combate.
      expect(vista(mal).anteriores.find(l => l.chequeo)?.chequeo?.superado).toBe(false);
      expect(vista(mal).modo).toBe('combate');
    });
  });

  describe('4-6: el capitán se une a tu causa', () => {
    it('4: +50 de oro y +1 fama (la primera vez)', () => {
      const r = continuar(audiencia(estadoEn('guarida'), 4));
      expect(r.estado.jugador).toMatchObject({ oro: 150, fama: 1, tripulacion: 10 });
      expect(r.estado.mundo.banderas['aliado_de_un_capitan_pirata']).toBe(true);
    });

    it('5: eliges hombres (tripulación al máximo) u oro (+100), y +1 fama', () => {
      const cinco = audiencia(estadoEn('barco'), 5);
      expect(vista(cinco).opciones!.map(o => o.texto)).toEqual(['Hombres (tripulación al máximo)', 'Oro (+100)']);
      const hombres = continuar(elegirOpcion(cinco.estado, 0, new Dados(1)));
      expect(hombres.estado.jugador).toMatchObject({ oro: 100, fama: 1 });
      expect(hombres.estado.jugador.tripulacion).toBe(tripulacionMaxActual(hombres.estado.jugador));
      const oro = continuar(elegirOpcion(cinco.estado, 1, new Dados(1)));
      expect(oro.estado.jugador).toMatchObject({ oro: 200, tripulacion: 10, fama: 1 });
    });

    it('6: eliges una mejora del barco, y +1 fama', () => {
      const seis = audiencia(estadoEn('barco'), 6);
      expect(vista(seis).opciones!.map(o => o.texto)).toEqual(['Cañones buenos', 'Casco reforzado', 'Velas nuevas']);
      const r = continuar(elegirOpcion(seis.estado, 1, new Dados(1)));
      expect(r.estado.jugador.condiciones.map(c => c.id)).toContain('casco_reforzado');
      expect(r.estado.jugador).toMatchObject({ oro: 100, fama: 1 });
    });

    it('6: las mejoras que ya tienes salen desactivadas', () => {
      const v = vista(audiencia(estadoEn('barco', { condiciones: [{ id: 'canones_buenos' }] }), 6));
      expect(v.opciones![0]).toMatchObject({ disponible: false, motivo: 'ya_lo_tienes' });
      expect(v.opciones![1].disponible).toBe(true);
    });

    it('6 con las tres mejoras: +200 de oro', () => {
      const todas = estadoEn('barco', { condiciones: [{ id: 'canones_buenos' }, { id: 'casco_reforzado' }, { id: 'velas_nuevas' }] });
      const r = continuar(audiencia(todas, 6));
      expect(r.estado.jugador).toMatchObject({ oro: 300, fama: 1 });
    });

    it('ya aliado de otro capitán: sin fama, pero 30 de oro más', () => {
      const yaAliado = estadoEn('barco');
      yaAliado.mundo.banderas = { ...yaAliado.mundo.banderas, aliado_de_un_capitan_pirata: true };
      const r = continuar(audiencia(yaAliado, 4));
      expect(r.estado.jugador).toMatchObject({ oro: 180, fama: 0 });
    });
  });
});
