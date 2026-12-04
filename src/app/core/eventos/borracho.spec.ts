import { Dados } from '../dados/dados';
import { dadosTrucados } from '../dados/dados-trucados';
import type { Estado } from '../estado/estado';
import { crearPartida } from '../partida/crear-partida';
import type { ResultadoMotor } from './motor';
import { cerrarCombateDelEvento, continuarEvento, elegirOpcion, empezarCombateDelEvento, hacerChequeo, lanzarEventos, tirarDadosDelEvento, vistaDelEvento } from './motor';

// Borracho (E077), paso 7b. Decidido por el autor el 22-nov: todo POCO A POCO, para dar tensión (cada
// chequeo con su dado y su mensaje; después, para que no frene, sin "Continuar": el resultado se queda
// arriba y debajo sale el paso siguiente); la pelea sale con 1-2 y no es mortal; después de
// la pelea manda DÓNDE estás (paso "segun"): a bordo y ganando, −1 de tripulación; en un puerto, 1d6 y
// con un 1 te arrestan; en otro sitio, solo la pelea. No se puede evitar con el diplomático.
// Cambiado el 3-dic (repaso de decisiones): un solo traspié (Fuerza, −2 PV) y la pelea ya no es al azar:
// siempre te encaran y eliges "Partirle la cara" (la pelea de antes) o invitarle a una ronda (−5 de oro;
// sin 5 de oro, desactivada).

// La partida de prueba empieza en 6,0 (jungla); 6,2 es La Habana (puerto).
type Donde = 'barco' | 'puerto' | 'otro';

function estadoEn(donde: Donde, oro = 50, vida = 10): Estado {
  const { estado } = crearPartida(1, 'Prueba');
  const posicion = donde === 'barco' ? { ...estado.mundo.posicionBarco } : donde === 'puerto' ? { col: 6, fila: 2 } : estado.mundo.posicion;
  return {
    ...estado,
    jugador: { ...estado.jugador, sobrenombre: 'el_fuerte', oro, vida, tripulacion: 20, inventario: [], seguidores: [], condiciones: [] },
    mundo: { ...estado.mundo, fase: 'accion', posicion },
  };
}

const dados = () => new Dados(1);
const continuar = (r: ResultadoMotor) => continuarEvento(r.estado, dados());
const chequeo = (r: ResultadoMotor, dado: number) => hacerChequeo(r.estado, dados(), { dadoTrucado: dado });
const vista = (r: ResultadoMotor) => vistaDelEvento(r.estado)!;

/** Los dos chequeos superados (con un 1) hasta que te encaran. */
function hastaElJaleo(donde: Donde, oro = 50): ResultadoMotor {
  let r = lanzarEventos(estadoEn(donde, oro), ['borracho'], dados());
  for (let i = 0; i < 2; i++) r = chequeo(r, 1);
  return r;
}

const partirleLaCara = (r: ResultadoMotor) => elegirOpcion(r.estado, 0, dados());

/** Hasta el final de la pelea (sale con un 1 en el jaleo y un 6 en el encuentro: el pirata de la cuchara). */
function pelea(donde: Donde, resultado: 'victoria' | 'derrota'): ResultadoMotor {
  let r = partirleLaCara(hastaElJaleo(donde));
  r = tirarDadosDelEvento(r.estado, dadosTrucados([6]));
  const enCombate = empezarCombateDelEvento(r.estado, dados()).estado;
  const combate = enCombate.mundo.combate!;
  const acabado: Estado = {
    ...enCombate,
    jugador: resultado === 'derrota' ? { ...enCombate.jugador, vida: 1 } : enCombate.jugador,
    mundo: {
      ...enCombate.mundo,
      combate: { ...combate, resultado, enemigos: resultado === 'victoria' ? combate.enemigos.map(e => ({ ...e, resistencia: 0 })) : combate.enemigos },
    },
  };
  return cerrarCombateDelEvento(acabado, new Dados(3));
}

describe('borracho (E077)', () => {
  it('empieza con el primer chequeo de Fuerza (y su dibujo)', () => {
    const r = lanzarEventos(estadoEn('otro'), ['borracho'], dados());

    expect(vista(r)).toMatchObject({ modo: 'chequeo', chequeo: { caracteristica: 'fuerza' }, imagen: 'eventos/borracho.png' });
    expect(vista(r).texto).toContain('ron');
  });

  it('va chequeo a chequeo: el resultado se queda arriba y el siguiente sale debajo, sin "Continuar"', () => {
    let r = lanzarEventos(estadoEn('otro'), ['borracho'], dados());

    // El traspié (Fuerza), fallado: −2 de vida, y en la misma pantalla el de Ingenio.
    r = chequeo(r, 6);
    expect(vista(r)).toMatchObject({ modo: 'chequeo', chequeo: { caracteristica: 'ingenio' } });
    expect(vista(r).anteriores[0].texto).toContain('pierdes 2 puntos de vida');
    expect(vista(r).anteriores[0].chequeo!.superado).toBe(false);
    expect(r.estado.jugador.vida).toBe(8);

    // El de Ingenio, y debajo te encaran: las dos opciones.
    r = chequeo(r, 1);
    expect(vista(r).modo).toBe('opciones');
    expect(vista(r).opciones!.map(o => o.texto)).toEqual(['Partirle la cara', 'Evitar el problema invitándole a una ronda (−5 de oro)']);
    expect(vista(r).anteriores[0].texto).toContain('tu bolsa sigue en su sitio');
  });

  it('morir de una caída: la ventana se queda, con lo que ha pasado y su mensaje de muerte', () => {
    const r = chequeo(lanzarEventos(estadoEn('otro', 50, 2), ['borracho'], dados()), 6);

    expect(r.estado.mundo.finPartida).toEqual({
      resultado: 'derrota',
      motivo: 'vida',
      causa: { tipo: 'evento', evento: 'borracho', texto: expect.stringContaining('te abres la cabeza contra un barril') },
    });
    expect(vista(r)).toMatchObject({ modo: 'muerte', texto: expect.stringContaining('pierdes 2 puntos de vida') });
    expect(vista(r).lectura!.chequeo!.superado).toBe(false);
  });

  it('superar el traspié no quita vida', () => {
    const r = chequeo(lanzarEventos(estadoEn('otro'), ['borracho'], dados()), 1);
    expect(r.estado.jugador.vida).toBe(10);
  });

  it('fallar el de Ingenio quita 10 de oro (o todo, si llevas menos)', () => {
    const conOro = (oro: number) => {
      let r = lanzarEventos(estadoEn('otro', oro), ['borracho'], dados());
      r = chequeo(r, 1);
      return chequeo(r, 6).estado.jugador.oro;
    };
    expect(conOro(50)).toBe(40);
    expect(conOro(4)).toBe(0);
  });

  it('invitarle a una ronda: −5 de oro y la noche termina en paz', () => {
    const r = elegirOpcion(hastaElJaleo('puerto').estado, 1, dados());
    expect(r.estado.jugador.oro).toBe(45);
    expect(vista(r).lectura!.texto).toContain('sin más incidentes');
    expect(continuar(r).terminado).toBe(true);
  });

  it('sin 5 de oro no puedes invitarle: solo queda pelear', () => {
    const v = vista(hastaElJaleo('otro', 4));
    expect(v.opciones![0].disponible).toBe(true);
    expect(v.opciones![1]).toMatchObject({ disponible: false, motivo: 'sin_oro' });
  });

  it('partirle la cara: pelea con piratas hostiles (el encuentro), no mortal', () => {
    const r = partirleLaCara(hastaElJaleo('otro'));
    expect(vista(r).tirada).toMatchObject({ paraEncuentro: true, boton: '¿Con quién te has metido?' });
    const conEnemigos = tirarDadosDelEvento(r.estado, dadosTrucados([6]));
    expect(empezarCombateDelEvento(conEnemigos.estado, dados()).estado.mundo.combate!.noMortal).toBe(true);
  });

  describe('después de la pelea, según dónde estés', () => {
    it('a bordo y ganando: −1 de tripulación', () => {
      const r = pelea('barco', 'victoria');
      expect(vista(r).anteriores[0].texto).toBe('Ganas la pelea.');
      expect(vista(r).lectura!.texto).toContain('uno de tus tripulantes');
      expect(r.estado.jugador.tripulacion).toBe(19);
      expect(continuar(r).terminado).toBe(true);
    });

    it('a bordo y perdiendo: no pierdes tripulación', () => {
      const r = continuar(pelea('barco', 'derrota'));
      expect(r.terminado).toBe(true);
      expect(r.estado.mundo.finPartida).toBeNull();
      expect(r.estado.jugador.tripulacion).toBe(20);
      expect(r.estado.jugador.vida).toBe(1);
    });

    it('en un puerto (ganes o pierdas) se tira por los guardias: con un 1 te arrestan', () => {
      for (const resultado of ['victoria', 'derrota'] as const) {
        const r = pelea('puerto', resultado);
        expect(vista(r)).toMatchObject({ modo: 'tirada', texto: expect.stringContaining('guardias'), tirada: { boton: '¿Te ha visto la guardia?' } });

        const arrestado = tirarDadosDelEvento(r.estado, dadosTrucados([1]));
        expect(vista(arrestado).lectura!.texto).toContain('Te arrestan');
        expect(continuar(arrestado)).toMatchObject({ terminado: true, pendientes: ['arrestado'] });
      }
    });

    it('en un puerto, del 2 al 6 te escabulles', () => {
      const r = tirarDadosDelEvento(pelea('puerto', 'victoria').estado, dadosTrucados([2]));
      expect(vista(r).lectura!.texto).toContain('Te escabulles');
      expect(continuar(r)).toMatchObject({ terminado: true, pendientes: [] });
    });

    it('en otro sitio, solo la pelea', () => {
      const r = continuar(pelea('otro', 'victoria'));
      expect(r.terminado).toBe(true);
      expect(r.estado.jugador.tripulacion).toBe(20);
    });
  });
});
