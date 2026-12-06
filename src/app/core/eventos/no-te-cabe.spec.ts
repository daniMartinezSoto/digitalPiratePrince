import { aplicarEfectos } from '../efectos/aplicar-efectos';
import { Dados } from '../dados/dados';
import type { Estado } from '../estado/estado';
import { tirarObjeto } from '../objetos/tirar-objeto';
import { crearPartida } from '../partida/crear-partida';
import { cogerObjetoDelEvento, continuarEvento, dejarObjetoDelEvento, elegirOpcion, lanzarEventos, tirarDadosDelEvento, vistaDelEvento } from './motor';
import { conObjetosSinSitio } from './objeto-sin-sitio';

// "NO TE CABE" (6-dic): si un evento te da un objeto y no te cabe, el evento se para con "Cogerlo"
// (solo cuando ya cabe) y "Dejarlo estar". Mientras, se pueden tirar cosas del inventario.

/** En la fase de acción, con el inventario lleno (6 bigotes falsos) o con lo que se pida. */
function estadoCon(inventario = Array.from({ length: 6 }, () => ({ id: 'bigote_falso' }))): Estado {
  const { estado } = crearPartida(1, 'Prueba');
  // Sobrenombre fijo y sin condiciones ni seguidores: así ningún bonificador mueve las tiradas trucadas.
  const jugador = { ...estado.jugador, sobrenombre: 'el_fuerte', capacidadInventario: 6, inventario, fama: 0, condiciones: [], seguidores: [] };
  return { ...estado, jugador, mundo: { ...estado.mundo, fase: 'accion' } };
}

/** El tesoro (E036) con un 5: la bomba de humo. */
function tesoroConBomba(estado: Estado, dados = new Dados(1)) {
  const lanzado = lanzarEventos(estado, ['tesoro'], dados).estado;
  return tirarDadosDelEvento(lanzado, dados, { resultadoTrucado: 5 });
}

describe('no te cabe', () => {
  it('con sitio, el objeto entra sin preguntar', () => {
    const r = tesoroConBomba(estadoCon([]));
    expect(r.estado.jugador.inventario.map(o => o.id)).toEqual(['bomba_de_humo']);
    expect(vistaDelEvento(r.estado)?.modo).not.toBe('objeto_sin_sitio');
  });

  it('sin sitio, el evento se para: se lee lo que ha pasado y faltan los huecos', () => {
    const r = tesoroConBomba(estadoCon());
    const vista = vistaDelEvento(r.estado)!;
    expect(vista.modo).toBe('objeto_sin_sitio');
    expect(vista.texto).toBe('Una bomba de humo.');
    expect(vista.objetoSinSitio).toEqual({ objeto: 'bomba_de_humo', faltan: 1 });
    expect(r.estado.jugador.inventario).toHaveLength(6);
    // Mientras, "Cogerlo" no se puede, ni ningún otro botón del motor.
    expect(() => cogerObjetoDelEvento(r.estado, new Dados(1))).toThrow(/todavía no cabe/);
    expect(() => continuarEvento(r.estado, new Dados(1))).toThrow();
    expect(() => elegirOpcion(r.estado, 0, new Dados(1))).toThrow();
  });

  it('tiras algo, ya cabe, y "Cogerlo" lo mete en el inventario', () => {
    const parado = tesoroConBomba(estadoCon()).estado;
    const conSitio = tirarObjeto(parado, 0, new Dados(1)).estado;
    expect(vistaDelEvento(conSitio)?.objetoSinSitio?.faltan).toBe(0);

    const r = cogerObjetoDelEvento(conSitio, new Dados(1));
    expect(r.estado.jugador.inventario.map(o => o.id)).toContain('bomba_de_humo');
    expect(r.cambios).toContainEqual({ tipo: 'objeto_ganado', objeto: 'bomba_de_humo' });
    // El tesoro acaba ahí: se lee que lo has cogido y "Continuar" cierra el evento.
    expect(vistaDelEvento(r.estado)?.modo).toBe('continuar');
    expect(continuarEvento(r.estado, new Dados(1)).estado.mundo.pilaEventos).toEqual([]);
  });

  it('un objeto mágico da su +1 de fama al cogerlo, no antes', () => {
    const dados = new Dados(1);
    const lanzado = lanzarEventos(estadoCon(), ['tesoro_magico'], dados).estado;
    const parado = tirarDadosDelEvento(lanzado, dados, { resultadoTrucado: 6 }).estado; // la mochila sin fondo
    expect(vistaDelEvento(parado)?.objetoSinSitio?.objeto).toBe('mochila_sin_fondo');
    expect(parado.jugador.fama).toBe(0);
    const cogido = cogerObjetoDelEvento(tirarObjeto(parado, 0, dados).estado, dados).estado;
    expect(cogido.jugador.fama).toBe(1);
  });

  it('"Dejarlo estar": no entra y el evento sigue (aquí, termina)', () => {
    const parado = tesoroConBomba(estadoCon()).estado;
    const r = dejarObjetoDelEvento(parado, new Dados(1));
    expect(r.estado.jugador.inventario.map(o => o.id)).not.toContain('bomba_de_humo');
    const fin = vistaDelEvento(r.estado)?.modo === 'continuar' ? continuarEvento(r.estado, new Dados(1)).estado : r.estado;
    expect(fin.mundo.pilaEventos).toEqual([]);
  });

  it('desde una acción (las ruinas, el chamán): el mismo "No te cabe", y al decidir se acaba', () => {
    const lleno = estadoCon();
    const intento = aplicarEfectos(lleno, [{ tipo: 'ganar_objeto', objeto: 'unguento' }], new Dados(1));
    const conPausa = conObjetosSinSitio(intento.estado, intento.cambios);
    expect(vistaDelEvento(conPausa)).toMatchObject({ modo: 'objeto_sin_sitio', objetoSinSitio: { objeto: 'unguento', faltan: 1 } });

    expect(dejarObjetoDelEvento(conPausa, new Dados(1)).estado.mundo.pilaEventos).toEqual([]);
    const cogido = cogerObjetoDelEvento(tirarObjeto(conPausa, 0, new Dados(1)).estado, new Dados(1)).estado;
    expect(cogido.jugador.inventario.map(o => o.id)).toContain('unguento');
    expect(vistaDelEvento(cogido)?.modo).toBe('continuar');
  });

  it('si todo cupo, las acciones no ponen nada en la pila', () => {
    const r = aplicarEfectos(estadoCon([]), [{ tipo: 'ganar_objeto', objeto: 'unguento' }], new Dados(1));
    expect(conObjetosSinSitio(r.estado, r.cambios).mundo.pilaEventos).toEqual([]);
  });
});
