import { Dados } from '../dados/dados';
import { tripulacionMaxActual } from '../condiciones/consultas';
import type { Estado } from '../estado/estado';
import { crearPartida } from '../partida/crear-partida';
import type { ResultadoMotor } from './motor';
import { cerrarCombateDelEvento, continuarEvento, elegirOpcion, empezarCombateDelEvento, lanzarEventos, vistaDelEvento } from './motor';

// Esclavistas (E082, id mercado_de_esclavos), Sprint 12, bloque 3b (30-nov). Un solo evento para el mar
// (saludar al barco de esclavos de E008), el puerto (buscar información, 14) y otros sitios (la guarida
// abandonada): según dónde estés cambia solo el primer párrafo ("segun"). Botones: comprar (lotes de 5 a
// 20 de oro fijos, hasta 3 lotes; con la tripulación al máximo no te deja, y si falta poco lo que no
// cabe se pierde), liberar o robar (la misma pelea contra 2 esclavistas 1/8, con huida; al ganar,
// (1d6+2)×10 de oro y: liberar = +1d6 tripulación, +1 fama solo la 1.ª vez en toda la partida y tesoro
// E036; robar = condición "esclavos en la bodega") y marcharte.

// La partida de prueba empieza en 6,0 (jungla); 6,2 es La Habana (puerto).
type Donde = 'barco' | 'puerto' | 'otro';

function estadoEn(donde: Donde = 'puerto', cambios: Partial<Estado['jugador']> = {}): Estado {
  const { estado } = crearPartida(1, 'Prueba');
  const posicion = donde === 'barco' ? { ...estado.mundo.posicionBarco } : donde === 'puerto' ? { col: 6, fila: 2 } : estado.mundo.posicion;
  return {
    ...estado,
    jugador: { ...estado.jugador, oro: 500, tripulacion: 10, inventario: [], seguidores: [], condiciones: [], ...cambios },
    mundo: { ...estado.mundo, fase: 'accion', posicion },
  };
}

const vista = (r: ResultadoMotor) => vistaDelEvento(r.estado)!;
const textos = (r: ResultadoMotor) => vista(r).opciones!.map(o => o.texto);
const lanzar = (estado: Estado) => lanzarEventos(estado, ['mercado_de_esclavos'], new Dados(1));

function continuar(r: ResultadoMotor): ResultadoMotor {
  for (let i = 0; i < 10 && !r.terminado && vista(r).modo === 'continuar'; i++) r = continuarEvento(r.estado, new Dados(1));
  return r;
}

/** Elige liberar (1) o robar (2), y la pelea acaba como se pida. */
function pelea(estado: Estado, opcion: 1 | 2, resultado: 'victoria' | 'huida'): ResultadoMotor {
  const enCombate = empezarCombateDelEvento(elegirOpcion(lanzar(estado).estado, opcion, new Dados(1)).estado, new Dados(1)).estado;
  const combate = enCombate.mundo.combate!;
  const acabado: Estado = {
    ...enCombate,
    mundo: { ...enCombate.mundo, combate: { ...combate, resultado, enemigos: resultado === 'victoria' ? combate.enemigos.map(e => ({ ...e, resistencia: 0 })) : combate.enemigos } },
  };
  return cerrarCombateDelEvento(acabado, new Dados(3));
}

describe('esclavistas (E082, mercado_de_esclavos)', () => {
  it('el primer párrafo cambia según dónde estés; los botones, siempre los mismos', () => {
    const entradas: [Donde, string][] = [['barco', 'Subes al barco de esclavos'], ['puerto', 'puerto'], ['otro', 'campamento de esclavistas']];
    for (const [donde, frase] of entradas) {
      const r = lanzar(estadoEn(donde));
      expect(JSON.stringify(vista(r)), donde).toContain(frase);
      expect(textos(r).slice(1)).toEqual(['Liberar a los esclavos', 'Robar los esclavos', 'Marcharte']);
      expect(textos(r)[0]).toBe('Comprar un lote de 5 esclavos (20 de oro)');
    }
  });

  describe('comprar', () => {
    it('el lote de 5 cuesta 20 de oro (fijo) y da +5 de tripulación', () => {
      const r = lanzar(estadoEn());
      const comprado = elegirOpcion(r.estado, 0, new Dados(1));
      expect(comprado.estado.jugador.oro).toBe(480);
      expect(comprado.estado.jugador.tripulacion).toBe(15);
    });

    it('hasta 3 lotes; después, "Ya no quedan más esclavos"', () => {
      const r = lanzar(estadoEn());
      const lote = 20;
      const dos = elegirOpcion(elegirOpcion(r.estado, 0, new Dados(1)).estado, 0, new Dados(1));
      expect(textos(dos)[0]).toBe(`Comprar el último lote de 5 esclavos (${lote} de oro)`);
      const tres = elegirOpcion(dos.estado, 0, new Dados(1));
      expect(JSON.stringify(vista(tres))).toContain('Ya no quedan más esclavos');
      const fin = continuar(tres);
      expect(fin.terminado).toBe(true);
      expect(fin.estado.jugador.tripulacion).toBe(25);
      expect(fin.estado.jugador.oro).toBe(500 - 3 * lote);
    });

    it('se puede parar después de cualquier lote', () => {
      const uno = elegirOpcion(lanzar(estadoEn()).estado, 0, new Dados(1));
      expect(textos(uno)[1]).toBe('No comprar más');
      expect(continuar(elegirOpcion(uno.estado, 1, new Dados(1))).terminado).toBe(true);
    });

    it('con la tripulación al máximo no te deja; si falta poco, compras y lo que no cabe se pierde', () => {
      const base = estadoEn();
      const maximo = tripulacionMaxActual(base.jugador);
      const llena = lanzar(estadoEn('puerto', { tripulacion: maximo }));
      expect(vista(llena).opciones![0]).toMatchObject({ disponible: false, motivo: 'tripulacion_completa' });
      const casi = lanzar(estadoEn('puerto', { tripulacion: maximo - 3 }));
      expect(vista(casi).opciones![0].disponible).toBe(true);
      expect(elegirOpcion(casi.estado, 0, new Dados(1)).estado.jugador.tripulacion).toBe(maximo);
    });

    it('sin oro para el lote, desactivado', () => {
      const r = lanzar(estadoEn('puerto', { oro: 19 }));
      expect(vista(r).opciones![0]).toMatchObject({ disponible: false, motivo: 'sin_oro' });
    });
  });

  describe('liberar y robar: la misma pelea', () => {
    it('contra 2 esclavistas (1/8), y se puede huir', () => {
      for (const opcion of [1, 2] as const) {
        const r = elegirOpcion(lanzar(estadoEn()).estado, opcion, new Dados(1));
        expect(vista(r).modo).toBe('combate');
        const combate = empezarCombateDelEvento(r.estado, new Dados(1)).estado.mundo.combate!;
        expect(combate.enemigos.map(e => e.tipo)).toEqual(['esclavista', 'esclavista']);
        expect(combate.puedeHuir).toBe(true);
      }
    });

    it('liberar: (1d6+2)×10 de oro, +1d6 de tripulación, +1 fama y tesoro E036', () => {
      const r = continuar(pelea(estadoEn(), 1, 'victoria'));
      const oro = r.estado.jugador.oro - 500;
      expect(oro % 10).toBe(0);
      expect(oro).toBeGreaterThanOrEqual(30);
      expect(oro).toBeLessThanOrEqual(80);
      expect(r.estado.jugador.tripulacion).toBeGreaterThanOrEqual(11);
      expect(r.estado.jugador.tripulacion).toBeLessThanOrEqual(16);
      expect(r.estado.jugador.fama).toBe(1);
      expect(r.estado.mundo.banderas['esclavos_liberados']).toBe(true);
      expect(r.estado.mundo.pilaEventos.some(m => m.evento === 'tesoro')).toBe(true);
    });

    it('la fama de liberar solo una vez en toda la partida (también si ya liberaste en el barco de E008)', () => {
      const yaLiberaste = estadoEn();
      yaLiberaste.mundo.banderas = { ...yaLiberaste.mundo.banderas, esclavos_liberados: true };
      const r = continuar(pelea(yaLiberaste, 1, 'victoria'));
      expect(r.estado.jugador.fama).toBe(0);
      expect(r.estado.mundo.pilaEventos.some(m => m.evento === 'tesoro')).toBe(true);
    });

    it('robar: el mismo oro y los cautivos a la bodega, para venderlos en un puerto', () => {
      const r = continuar(pelea(estadoEn(), 2, 'victoria'));
      expect(r.estado.jugador.oro).toBeGreaterThanOrEqual(530);
      expect(r.estado.jugador.condiciones).toEqual([{ id: 'esclavos_en_la_bodega' }]);
      expect(r.estado.jugador.fama).toBe(0);
    });

    it('huir: no ganas nada', () => {
      const r = continuar(pelea(estadoEn(), 1, 'huida'));
      expect(r.terminado).toBe(true);
      expect(r.estado.jugador.oro).toBe(500);
      expect(r.estado.jugador.fama).toBe(0);
    });
  });

  it('marcharte: no pasa nada', () => {
    const r = continuar(elegirOpcion(lanzar(estadoEn()).estado, 3, new Dados(1)));
    expect(r.terminado).toBe(true);
    expect(r.estado.jugador).toEqual(estadoEn().jugador);
  });
});
