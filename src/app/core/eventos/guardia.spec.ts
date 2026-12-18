import { Dados } from '../dados/dados';
import type { Estado } from '../estado/estado';
import { ponerTrampaOculta } from '../dados/trampa-oculta';
import { crearPartida } from '../partida/crear-partida';
import { cerrarCombateDelEvento, continuarEvento, elegirOpcion, empezarCombateDelEvento, lanzarEventos, tirarDadosDelEvento, vistaDelEvento } from './motor';

// El guardia (E057), paso 7b: el primer evento con CANTIDAD (el soborno, 1d6x5, se tira cada vez que
// sale) y con un combate del que no se puede huir y en el que no se muere (decidido por el autor el 22-nov).
// 4-dic (repaso de decisiones): "Darle palique", chequeo de Ingenio al elegirlo: superado, te deja ir sin
// pagar; fallado, ya no acepta el soborno y toca pelear.
const PELEAR = 2; // la opción "No pagar y enfrentarte a él" (sin patente)

function estadoCon(oro: number): Estado {
  const { estado } = crearPartida(1, 'Prueba');
  return {
    ...estado,
    jugador: { ...estado.jugador, sobrenombre: 'el_fuerte', oro, inventario: [], seguidores: [], condiciones: [] },
    mundo: { ...estado.mundo, fase: 'accion' },
  };
}

describe('guardia: el amuleto del destino', () => {
  it('no se puede usar en "¿Cuánto pedirá?" (7-dic: elegir el soborno no tiene sentido)', () => {
    const e = estadoCon(50);
    const conAmuleto = { ...e, jugador: { ...e.jugador, inventario: [{ id: 'amuleto_del_destino', usosRestantes: 1 }] } };
    const r = lanzarEventos(conAmuleto, ['guardia'], new Dados(1));
    expect(vistaDelEvento(r.estado)!.tirada!.puedeElegir).toBe(false);
  });
});

/** Sale el guardia y el dado del soborno (a la vista, decidido por el autor el 26-nov) saca "dado": el soborno es dado × 5. */
function lanzado(dado: number, oro = 50): Estado {
  const dados = new Dados(1);
  const salido = lanzarEventos(estadoCon(oro), ['guardia'], dados).estado;
  return tirarDadosDelEvento(salido, dados, { resultadoTrucado: dado }).estado;
}

/** Termina el combate en curso como haya acabado ("victoria" o "derrota", con 1 PV). */
function acabarElCombate(estado: Estado, resultado: 'victoria' | 'derrota'): Estado {
  const combate = estado.mundo.combate!;
  return {
    ...estado,
    jugador: resultado === 'derrota' ? { ...estado.jugador, vida: 1 } : estado.jugador,
    mundo: {
      ...estado.mundo,
      combate: { ...combate, resultado, enemigos: resultado === 'victoria' ? combate.enemigos.map(e => ({ ...e, resistencia: 0 })) : combate.enemigos },
    },
  };
}

function enCombate(): Estado {
  const pelea = elegirOpcion(lanzado(3), PELEAR, new Dados(1)).estado;
  return empezarCombateDelEvento(pelea, new Dados(1)).estado;
}

describe('el guardia (E057)', () => {
  it('primero se tira a la vista cuánto pide (1d6 × 5)', () => {
    const vista = vistaDelEvento(lanzarEventos(estadoCon(50), ['guardia'], new Dados(1)).estado)!;
    expect(vista.modo).toBe('tirada');
    expect(vista.tirada).toMatchObject({ dado: '1d6', boton: '¿Cuánto pedirá?', multiplicador: 5 });
  });

  it('pide un soborno de 1d6×5: el precio sale en el texto y en el botón', () => {
    const vista = vistaDelEvento(lanzado(3))!;

    expect(vista.modo).toBe('opciones');
    expect(vista.imagen).toBe('eventos/guardia.png');
    expect(vista.texto).toContain('soborno de 15 monedas de oro');
    expect(vista.opciones![0]).toEqual({ texto: 'Pagar el soborno (15 monedas de oro)', disponible: true });
    expect(vista.opciones![1].disponible).toBe(true);
  });

  it('cada guardia pide un precio distinto: se vuelve a tirar cada vez que sale', () => {
    expect(vistaDelEvento(lanzado(2))!.texto).toContain('soborno de 10 monedas');
    expect(vistaDelEvento(lanzado(6))!.texto).toContain('soborno de 30 monedas');
  });

  it('sin oro suficiente, pagar sale desactivado (y luchar no)', () => {
    const vista = vistaDelEvento(lanzado(4, 19))!;

    expect(vista.opciones![0]).toEqual({ texto: 'Pagar el soborno (20 monedas de oro)', disponible: false, motivo: 'sin_oro' });
    expect(vista.opciones![1].disponible).toBe(true);
    expect(() => elegirOpcion(lanzado(4, 19), 0, new Dados(1))).toThrow(/no se puede elegir/);
  });

  it('con el oro justo, sí se puede pagar', () => {
    expect(vistaDelEvento(lanzado(4, 20))!.opciones![0].disponible).toBe(true);
  });

  it('al pagar se pierde justo el soborno, se lee y el evento termina', () => {
    const r = elegirOpcion(lanzado(3), 0, new Dados(1));

    expect(r.estado.jugador.oro).toBe(35);
    expect(vistaDelEvento(r.estado)).toMatchObject({ modo: 'continuar', texto: expect.stringContaining('mira hacia otro lado') });
    expect(continuarEvento(r.estado, new Dados(1)).terminado).toBe(true);
  });

  it('al no pagar hay que luchar: sin poder huir, sin morir, y el guardia da 1d6×2 de oro', () => {
    const pelea = elegirOpcion(lanzado(3), PELEAR, new Dados(1)).estado;
    expect(vistaDelEvento(pelea)).toMatchObject({ modo: 'combate', combate: { enemigos: [{ enemigo: 'guardia' }] } });

    const combate = empezarCombateDelEvento(pelea, new Dados(1)).estado.mundo.combate!;
    expect(combate.puedeHuir).toBe(false);
    expect(combate.noMortal).toBe(true);
    expect(combate.enemigos.map(e => e.tipo)).toEqual(['guardia']);
    expect(JSON.stringify(combate.enemigos[0].recompensa)).toBe(JSON.stringify([{ tipo: 'oro', cantidad: '1d6x2' }]));
  });

  it('si le vences, cobras su oro y te libras de la prisión', () => {
    const r = cerrarCombateDelEvento(acabarElCombate(enCombate(), 'victoria'), new Dados(5));
    const ganado = r.estado.jugador.oro - 50;

    expect(ganado).toBeGreaterThanOrEqual(2);
    expect(ganado).toBeLessThanOrEqual(12);
    expect(vistaDelEvento(r.estado)!.lectura!.texto).toContain('Te libras de la prisión');
    expect(continuarEvento(r.estado, new Dados(1))).toMatchObject({ terminado: true, pendientes: [] });
  });

  it('si pierdes, te quedas con 1 PV y te llevan preso (Arrestado, E023)', () => {
    const r = cerrarCombateDelEvento(acabarElCombate(enCombate(), 'derrota'), new Dados(5));

    expect(r.estado.jugador.vida).toBe(1);
    expect(r.estado.mundo.finPartida).toBeFalsy();
    expect(vistaDelEvento(r.estado)!.lectura!.texto).toContain('te llevan preso');
    expect(vistaDelEvento(continuarEvento(r.estado, new Dados(1)).estado)!.titulo).toBe('¡Arrestado!');
  });

  it('con patente de corso: puedes enseñársela; hace la vista gorda, pero se la queda (29-nov)', () => {
    const conPatente = { ...estadoCon(50), jugador: { ...estadoCon(50).jugador, condiciones: [{ id: 'patente_de_corso' }] } };
    const salido = lanzarEventos(conPatente, ['guardia'], new Dados(1)).estado;
    const soborno = tirarDadosDelEvento(salido, new Dados(1), { resultadoTrucado: 3 });
    expect(vistaDelEvento(soborno.estado)!.opciones!.map(o => o.texto)).toEqual([
      'Enseñarle tu patente de corso (te la quitará)', 'Pagar el soborno (15 monedas de oro)', 'Darle palique (chequeo de Ingenio)', 'No pagar y enfrentarte a él',
    ]);
    const r = elegirOpcion(soborno.estado, 0, new Dados(1));
    expect(r.estado.jugador.condiciones).toEqual([]);
    expect(r.estado.jugador.oro).toBe(50);
  });

  it('sin patente, no sale esa opción', () => {
    const soborno = tirarDadosDelEvento(lanzarEventos(estadoCon(50), ['guardia'], new Dados(1)).estado, new Dados(1), { resultadoTrucado: 3 });
    expect(vistaDelEvento(soborno.estado)!.opciones!.map(o => o.texto)).toEqual(['Pagar el soborno (15 monedas de oro)', 'Darle palique (chequeo de Ingenio)', 'No pagar y enfrentarte a él']);
  });

  /** Sale el guardia con un diplomático en el grupo y pide dado × 5. */
  function conDiplomatico(dado: number, condiciones: { id: string }[] = []): Estado {
    const base = estadoCon(50);
    const diplomatico = { id: 'diplomatico_1', tipo: 'diplomatico', nombre: 'Don Cosme', ataque: 1, resistencia: 8, resistenciaMaxima: 8, habilidades: ['diplomacia'] };
    const e = { ...base, jugador: { ...base.jugador, condiciones, seguidores: [diplomatico] } };
    const salido = lanzarEventos(e, ['guardia'], new Dados(1)).estado;
    return tirarDadosDelEvento(salido, new Dados(1), { resultadoTrucado: dado }).estado;
  }
  function regatear(estado: Estado, dado: number) {
    const dados = new Dados(1);
    ponerTrampaOculta(dados, dado);
    return elegirOpcion(estado, 0, dados).estado;
  }
  const textos = (estado: Estado) => vistaDelEvento(estado)!.opciones!.map(o => o.texto);

  it('con un diplomático: sale su nombre y negocia, −1d6 al soborno, una vez por guardia (18-dic)', () => {
    const e = conDiplomatico(4);
    expect(vistaDelEvento(e)!.texto).toContain('Don Cosme');
    expect(textos(e)[0]).toBe('Que Don Cosme negocie el precio (−1d6 monedas de oro)');

    const rebajado = regatear(e, 6);
    expect(textos(rebajado)).toEqual(['Pagar el soborno (14 monedas de oro)', 'Darle palique (chequeo de Ingenio)', 'No pagar y enfrentarte a él']);
    expect(elegirOpcion(rebajado, 0, new Dados(1)).estado.jugador.oro).toBe(36);
  });

  it('por mucho que rebaje, el guardia se lleva al menos 1 moneda', () => {
    expect(textos(regatear(conDiplomatico(1), 6))[0]).toBe('Pagar el soborno (1 moneda de oro)');
  });

  it('diplomático y patente a la vez: salen los dos, y tras negociar la patente sigue ahí', () => {
    const e = conDiplomatico(3, [{ id: 'patente_de_corso' }]);
    expect(textos(e)).toHaveLength(5);
    expect(textos(regatear(e, 2))).toEqual(['Enseñarle tu patente de corso (te la quitará)', 'Pagar el soborno (13 monedas de oro)', 'Darle palique (chequeo de Ingenio)', 'No pagar y enfrentarte a él']);
  });

  /** "Darle palique": el chequeo de Ingenio se hace al elegirlo, con este dado. */
  function palique(dado: number) {
    const dados = new Dados(1);
    ponerTrampaOculta(dados, dado);
    return elegirOpcion(lanzado(3), 1, dados);
  }

  it('darle palique y superar el Ingenio: te deja ir sin pagar', () => {
    const r = palique(1);
    expect(vistaDelEvento(r.estado)!.lectura!.chequeo!.superado).toBe(true);
    expect(r.estado.jugador.oro).toBe(50);
    expect(continuarEvento(r.estado, new Dados(1))).toMatchObject({ terminado: true, pendientes: [] });
  });

  it('darle palique y fallar: ya no acepta el soborno, toca pelear', () => {
    const r = palique(6);
    expect(vistaDelEvento(r.estado)).toMatchObject({ modo: 'combate', combate: { enemigos: [{ enemigo: 'guardia' }] } });
    expect(r.estado.jugador.oro).toBe(50);
  });
});
