import type { Sitio } from '../acciones/accion';
import { calcularModificador } from '../modificadores/calcular-modificador';
import { Dados } from '../dados/dados';
import type { Estado } from '../estado/estado';
import { adivinar } from '../cartas/mayor-o-menor';
import { fijarProximaCarta, nuevaMesaDeCartas, empezarMano } from '../cartas/mayor-o-menor';
import { aceptarLaPartida, apostarALosDados, repetirTuDado, sentarseALosDados } from '../guarida/dados';
import { crearPartida } from '../partida/crear-partida';
import { objetosUsablesAhora } from './consultas';
import { usarObjeto } from './usar-objeto';
import { motivoParaNoUsar } from './vista-inventario';
import { conMarca } from '../estado/marcas';

// LOS OBJETOS NUEVOS DEL SURTIDO DE BOB (30-nov): trampas de caza, barril de ron añejo, limones en
// salmuera, cartas de recomendación, kit de tahúr y ayahuasca.

function estadoCon(inventario: Estado['jugador']['inventario'], cambios: Partial<Estado['jugador']> = {}, posicion?: { col: number; fila: number }): Estado {
  const { estado } = crearPartida(1, 'Prueba');
  return {
    ...estado,
    jugador: { ...estado.jugador, oro: 100, inventario, seguidores: [], condiciones: [], ...cambios },
    mundo: { ...estado.mundo, fase: 'accion', ...(posicion ? { posicion } : {}) },
  };
}

describe('objetos nuevos de Bob', () => {
  it('trampas de caza: +1 al cazar', () => {
    expect(calcularModificador(estadoCon([{ id: 'trampas_de_caza' }]).jugador, 'caza')).toBe(1);
  });

  it('barril de ron añejo: al usarlo, te emborrachas (E077) y se gasta', () => {
    const r = usarObjeto(estadoCon([{ id: 'barril_de_ron_anejo', usosRestantes: 1 }]), 0, new Dados(1));
    expect(r.eventos).toEqual(['borracho']);
    expect(r.estado.jugador.inventario).toEqual([]);
  });

  it('limones en salmuera: solo con escorbuto, y lo curan', () => {
    const sano = estadoCon([{ id: 'limones_en_salmuera', usosRestantes: 1 }]);
    expect(objetosUsablesAhora(sano)).toEqual([]);
    const enfermo = estadoCon([{ id: 'limones_en_salmuera', usosRestantes: 1 }], { condiciones: [{ id: 'escorbuto' }] });
    expect(objetosUsablesAhora(enfermo)).toEqual([0]);
    expect(usarObjeto(enfermo, 0, new Dados(1)).estado.jugador.condiciones).toEqual([]);
  });

  it('cartas de recomendación: solo en un puerto, y te llevan ante el gobernador (E042)', () => {
    const cartas = [{ id: 'cartas_de_recomendacion', usosRestantes: 1 }];
    const fuera = estadoCon(cartas);
    expect(objetosUsablesAhora(fuera)).toEqual([]);
    expect(() => usarObjeto(fuera, 0, new Dados(1))).toThrow(/puerto/);
    const enPuerto = estadoCon(cartas, {}, { col: 6, fila: 2 });
    expect(objetosUsablesAhora(enPuerto)).toEqual([0]);
    expect(usarObjeto(enPuerto, 0, new Dados(1)).eventos).toEqual(['audiencia_gobernador']);
    // También a bordo, con el barco atracado en el puerto.
    const aBordo: Estado = { ...enPuerto, mundo: { ...enPuerto.mundo, posicionBarco: { col: 6, fila: 2 } } };
    expect(objetosUsablesAhora(aBordo)).toEqual([0]);
  });

  it('cartas de recomendación: ahorran la espera, pero no dan una segunda audiencia (14-dic)', () => {
    const enPuerto = estadoCon([{ id: 'cartas_de_recomendacion', usosRestantes: 1 }], {}, { col: 6, fila: 2 });
    for (const [marca, motivo] of [['audiencia_concedida', 'audiencia_ya_concedida'], ['audiencia_vetada', 'audiencia_vetada']] as const) {
      const gastado = conMarca(enPuerto, marca, { col: 6, fila: 2 });
      expect(objetosUsablesAhora(gastado)).toEqual([]);
      expect(motivoParaNoUsar(gastado, 0)).toBe(motivo);
      expect(() => usarObjeto(gastado, 0, new Dados(1))).toThrow(/audiencia/);
    }
  });

  it('ayahuasca: al tomarla, viaje astral (E060)', () => {
    expect(usarObjeto(estadoCon([{ id: 'ayahuasca', usosRestantes: 1 }]), 0, new Dados(1)).eventos).toEqual(['viaje_astral']);
  });

  describe('kit de tahúr', () => {
    const EN_GUARIDA: Sitio = { lugar: 'guarida', hex: { col: 15, fila: 3 } };

    /** Sentado a la mesa con el kit, hasta perder una partida (busca una semilla que pierda). */
    function perdida() {
      const conKit = sentarseALosDados(estadoCon([{ id: 'kit_de_tahur' }]), EN_GUARIDA, new Dados(1)).estado;
      expect(conKit.mundo.accionEnCurso).toEqual({ tipo: 'dados', repeticiones: 2 });
      for (let s = 1; s < 100; s++) {
        const r = apostarALosDados(conKit, 10, new Dados(s));
        if (r.ganada === null) return r;
      }
      throw new Error('ninguna semilla pierde');
    }

    it('dados: si pierdes, la partida se queda a medias y puedes repetir TU dado (el del rival se queda)', () => {
      const r = perdida();
      expect(r.estado.jugador.oro).toBe(100);
      const mesa = r.estado.mundo.accionEnCurso;
      expect(mesa).toMatchObject({ tipo: 'dados', repeticiones: 2, pendiente: { apostado: 10 } });
      expect(() => apostarALosDados(r.estado, 10, new Dados(1))).toThrow(/repites/);
      const suyo = r.tiradas.at(-1)!.suyo;
      const otra = repetirTuDado(r.estado, new Dados(5));
      expect(otra.repetida).toBe(true);
      // Sin empate, el rival conserva su dado.
      if (otra.tiradas.length === r.tiradas.length + 1) expect(otra.tiradas.at(-1)!.suyo).toBe(suyo);
    });

    it('dados: 2 repeticiones por sesión; después, la partida se resuelve sin preguntar', () => {
      let r = perdida();
      for (let s = 1; s < 200 && r.ganada === null; s++) {
        const antes = r.estado;
        r = repetirTuDado(antes, new Dados(s));
        if (r.ganada === null) expect(r.repeticiones).toBeLessThan((antes.mundo.accionEnCurso as { repeticiones: number }).repeticiones);
      }
      expect(r.ganada).not.toBeNull();
      expect(r.estado.mundo.accionEnCurso).not.toHaveProperty('pendiente');
    });

    it('dados: aceptar = pagas lo apostado y sigues con tus repeticiones', () => {
      const r = aceptarLaPartida(perdida().estado, new Dados(1));
      expect(r.ganada).toBe(false);
      expect(r.estado.jugador.oro).toBe(90);
      expect(r.estado.mundo.accionEnCurso).toEqual({ tipo: 'dados', repeticiones: 2 });
    });

    it('dados: sin el kit, nada cambia (ni repeticiones ni partidas a medias)', () => {
      const sinKit = sentarseALosDados(estadoCon([]), EN_GUARIDA, new Dados(1)).estado;
      expect(sinKit.mundo.accionEnCurso).toEqual({ tipo: 'dados' });
      for (let s = 1; s < 20; s++) expect(apostarALosDados(sinKit, 10, new Dados(s)).ganada).not.toBeNull();
    });

    it('cartas: con la baraja marcada, una carta igual cuenta como acierto', () => {
      let mesa = nuevaMesaDeCartas(new Dados(1));
      mesa = fijarProximaCarta(fijarProximaCarta(mesa, 'spades_7'), 'hearts_7');
      mesa = empezarMano(mesa, 10, new Dados(1));
      expect(adivinar(mesa, 'mayor', new Dados(1), true).jugada.resultado).toBe('acierto');
      expect(adivinar(mesa, 'mayor', new Dados(1), false).jugada.resultado).toBe('empate');
    });
  });
});
