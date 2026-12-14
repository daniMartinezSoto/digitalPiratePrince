import { Dados } from '../dados/dados';
import { ponerTrampaOculta } from '../dados/trampa-oculta';
import type { Estado } from '../estado/estado';
import { crearPartida } from '../partida/crear-partida';
import type { ResultadoMotor } from './motor';
import { cerrarCombateDelEvento, continuarEvento, elegirOpcion, empezarCombateDelEvento, lanzarEventos, tirarDadosDelEvento, vistaDelEvento } from './motor';

// Barco (E008), Sprint 12, bloque 3 (29-nov). Qué barco sale se tira a escondidas (2d6): para elegirlo,
// la trampa de las tiradas ocultas (la misma que usa la pantalla de pruebas).
//   2: barco fantasma · ignorarlo: 1d6 oculto, 1-2 = el mal a bordo · ganarle: +1 fama y "¿coges el amuleto?".
//   3: barco de esclavos · saludar = el evento de los esclavistas (E082: comprar, liberar o robar; 30-nov) ·
//      atacar · ignorar. Al ganar el combate naval: 1d6×10 de oro y liberar (lo mismo que en E082: +1d6
//      tripulación, +1 fama solo la primera vez en toda la partida y tesoro E036) o vender (condición
//      acumulable: 100 de oro por cargamento al llegar a un puerto).
//   4: mercante protegido · saludar (comerciar: su tienda, data/tiendas/mercante.json) · atacar (+1 fama y 2d6×10 de oro, en
//      barcos.json) · ignorar. Sin ataque por sorpresa: la escolta vigila.
//   5: barco-taberna de Pit · saludar (taberna clandestina, E081) o seguir. No se puede atacar.
//   6: el emporio de Bob · saludar (su tienda, E017) o seguir. No se puede atacar.
//   7: chalupa de pescadores · saludar: comida a 2 de oro en lotes de 5/10/15/20 y contratar un pescador
//      (30 de oro), tantas veces como quieras · atacar: no da nada (solo el botín de abordaje) · ignorar.
//   8: fragata de la marina · con más de 2 de fama y sin patente de corso, solo queda luchar (saludar e
//      ignorar, desactivados) · saludar: 1d6 (1-2 combate, 3-5 nada, 6 te ofrecen la patente); con patente,
//      te saludan como aliado · atacarla con patente: aviso, y si sigues, la pierdes.
//   9-11: barco pirata · 1d6 oculto: 1-3 neutral (saludar: 1 = combate, 2-6 = reunirte con el capitán, E045;
//      atacar; ignorar), 4-6 hostil (solo luchar) · al ganarle con patente: "barco pirata derrotado"
//      (acumulable: 1d6×10 de oro del gobernador por cada uno al llegar a un puerto).
//   12: galeón del tesoro · atacar o dejarlo marchar (no se acerca a un pirata: no se puede saludar).

function estadoInicial(): Estado {
  const { estado } = crearPartida(1, 'Prueba');
  return { ...estado, jugador: { ...estado.jugador, seguidores: [], inventario: [], condiciones: [] }, mundo: { ...estado.mundo, fase: 'accion' } };
}

/** Unos dados con la trampa puesta: las próximas tiradas ocultas sacan esos números, en orden. */
function conTrampa(numeros: number | number[]): Dados {
  const dados = new Dados(1);
  ponerTrampaOculta(dados, numeros);
  return dados;
}

const vista = (r: ResultadoMotor) => vistaDelEvento(r.estado)!;
const barco = (numero: number) => lanzarEventos(estadoInicial(), ['barco'], conTrampa(numero));

function continuar(r: ResultadoMotor): ResultadoMotor {
  for (let i = 0; i < 10 && !r.terminado && vista(r).modo === 'continuar'; i++) r = continuarEvento(r.estado, new Dados(1));
  return r;
}

describe('barco (E008)', () => {
  it('la trampa elige el barco aunque la tirada sea oculta: con un 2, el fantasma', () => {
    const r = barco(2);
    expect(vista(r).modo).toBe('opciones');
    expect(vista(r).opciones!.map(o => o.texto)).toEqual(['Enfrentarte al barco fantasma', 'Virar y alejarte entre la niebla']);
  });

  it('cada barco tiene su imagen (30-nov); Bob, la del barco-taberna', () => {
    const imagenes = [2, 3, 4, 5, 6, 7, 8, 9, 12].map(n => vista(barco(n)).imagen);
    expect(imagenes).toEqual([
      'eventos/barcos/fantasma.png',
      'eventos/barcos/esclavos.jpg',
      'eventos/barcos/mercanteProtegido.jpg',
      'eventos/barcos/barcoTabernaPit.jpg',
      'eventos/barcos/barcoTabernaPit.jpg',
      'eventos/barcos/chalupa.jpg',
      'eventos/barcos/fragata.jpeg',
      'eventos/barcos/barcoPirata.jpeg',
      'eventos/barcos/galeonTesoro.jpeg',
    ]);
    // La imagen se queda en los pasos siguientes del mismo barco (saludar a la chalupa).
    expect(vista(elegirOpcion(barco(7).estado, 0, new Dados(1))).imagen).toBe('eventos/barcos/chalupa.jpg');
  });

  it('cada resultado del 2d6 lleva a su barco (ya no queda ninguno sin escribir)', () => {
    for (let numero = 2; numero <= 12; numero++) {
      expect(barco(numero).estado.mundo.pilaEventos[0].paso, `con un ${numero}`).not.toBe('inicio');
    }
  });

  describe('2: barco fantasma', () => {
    it('ignorarlo con 1-2 en el dado oculto: el mal sube a bordo', () => {
      const r = elegirOpcion(barco(2).estado, 1, conTrampa(2));
      expect(vista(r).texto).toContain('algo ha subido a bordo');
      const despues = continuarEvento(r.estado, new Dados(1));
      expect(despues.estado.mundo.pilaEventos.some(m => m.evento === 'el_mal')).toBe(true);
    });

    it('ignorarlo con 3-6: no pasa nada', () => {
      const r = continuar(elegirOpcion(barco(2).estado, 1, conTrampa(3)));
      expect(r.terminado).toBe(true);
      expect(r.estado.jugador).toEqual(estadoInicial().jugador);
    });

    it('enfrentarte: combate naval contra el barco fantasma', () => {
      const r = elegirOpcion(barco(2).estado, 0, new Dados(1));
      expect(vista(r).modo).toBe('combate_naval');
      const enCombate = empezarCombateDelEvento(r.estado, new Dados(1)).estado;
      expect(enCombate.mundo.combateNaval!.barco).toBe('barco_fantasma');
    });

    /** Gana el combate naval contra el fantasma (con el estado de partida que se le dé). */
    function ganarAlFantasma(estado: Estado): ResultadoMotor {
      const lanzado = lanzarEventos(estado, ['barco'], conTrampa(2));
      const enCombate = empezarCombateDelEvento(elegirOpcion(lanzado.estado, 0, new Dados(1)).estado, new Dados(1)).estado;
      const ganado = { ...enCombate, mundo: { ...enCombate.mundo, combateNaval: { ...enCombate.mundo.combateNaval!, resultado: 'victoria' as const } } };
      return cerrarCombateDelEvento(ganado, new Dados(1));
    }

    it('al ganar, si ya llevas el amuleto maldito, no sale otro', () => {
      const conAmuleto = estadoInicial();
      conAmuleto.jugador.condiciones = [{ id: 'amuleto_maldito' }];
      const r = continuar(ganarAlFantasma(conAmuleto));
      expect(r.terminado).toBe(true);
      expect(r.estado.mundo.pilaEventos.some(m => m.evento === 'amuleto_maldito')).toBe(false);
    });

    it('al ganar: +1 fama y eliges si coges el amuleto (maldito)', () => {
      const r = ganarAlFantasma(estadoInicial());
      expect(r.estado.jugador.fama).toBe(1);
      expect(vista(r).opciones!.map(o => o.texto)).toEqual(['Coger el amuleto', 'Dejarlo donde está']);

      const cogido = elegirOpcion(r.estado, 0, new Dados(1));
      expect(cogido.estado.mundo.pilaEventos.some(m => m.evento === 'amuleto_maldito')).toBe(true);
      const dejado = continuar(elegirOpcion(r.estado, 1, new Dados(1)));
      expect(dejado.estado.mundo.pilaEventos.some(m => m.evento === 'amuleto_maldito')).toBe(false);
    });
  });

  describe('3: barco de esclavos', () => {
    it('tres botones: saludar, atacar e ignorar', () => {
      expect(vista(barco(3)).opciones!.map(o => o.texto)).toEqual(['Saludar', 'Atacar el barco de esclavos', 'Ignorarlo']);
    });

    it('saludar: lleva directamente al evento de los esclavistas (E082)', () => {
      const r = elegirOpcion(barco(3).estado, 0, new Dados(1));
      const pila = r.estado.mundo.pilaEventos.map(m => m.evento);
      expect(pila).toContain('mercado_de_esclavos');
    });

    it('ganar el combate naval: también 1d6×10 de oro y la misma elección', () => {
      const r = ganarAlBarcoDeEsclavos(estadoInicial());
      expect(r.estado.jugador.oro).toBeGreaterThan(estadoInicial().jugador.oro);
      expect(vista(r).opciones!.map(o => o.texto)).toEqual(['Liberarlos', 'Quedártelos para venderlos en un puerto']);
    });

    it('liberarlos: +1d6 de tripulación, +1 fama solo la primera vez y tesoro E036 (como en E082)', () => {
      const conHueco = { ...estadoInicial(), jugador: { ...estadoInicial().jugador, tripulacion: 10 } };
      const primera = continuar(elegirOpcion(ganarAlBarcoDeEsclavos(conHueco).estado, 0, new Dados(1)));
      expect(primera.estado.jugador.tripulacion).toBeGreaterThanOrEqual(11);
      expect(primera.estado.jugador.tripulacion).toBeLessThanOrEqual(16);
      expect(primera.estado.jugador.fama).toBe(1);
      expect(primera.estado.mundo.banderas['esclavos_liberados']).toBe(true);
      expect(primera.estado.mundo.pilaEventos.some(m => m.evento === 'tesoro')).toBe(true);

      const otraVez = { ...primera.estado, jugador: { ...primera.estado.jugador, tripulacion: 10 } };
      const segunda = continuar(elegirOpcion(ganarAlBarcoDeEsclavos(otraVez).estado, 0, new Dados(1)));
      expect(segunda.estado.jugador.tripulacion).toBeGreaterThanOrEqual(11);
      expect(segunda.estado.jugador.fama).toBe(1);
    });

    it('la fiesta en tu honor (20 % al ganar un combate naval) sale al final, tras elegir qué hacer con los esclavos', () => {
      const lanzado = lanzarEventos(estadoInicial(), ['barco'], conTrampa(3));
      const enCombate = empezarCombateDelEvento(elegirOpcion(lanzado.estado, 1, new Dados(1)).estado, new Dados(1)).estado;
      const ganado = { ...enCombate, mundo: { ...enCombate.mundo, combateNaval: { ...enCombate.mundo.combateNaval!, resultado: 'victoria' as const } } };
      const cerrado = cerrarCombateDelEvento(ganado, new Dados(CON_FIESTA));
      expect(cerrado.estado.mundo.pilaEventos.map(m => m.evento)).toEqual(['fiesta', 'barco']);
      const eleccion = vista(cerrado).modo === 'continuar' ? continuarEvento(cerrado.estado, new Dados(1)) : cerrado;
      expect(vista(eleccion).opciones!.map(o => o.texto)).toEqual(['Liberarlos', 'Quedártelos para venderlos en un puerto']);
      const vendidos = continuar(elegirOpcion(eleccion.estado, 1, new Dados(1)));
      expect(vendidos.estado.jugador.condiciones).toEqual([{ id: 'esclavos_en_la_bodega' }]);
      expect(vista(vendidos).titulo).toBe('Fiesta a bordo');
      expect(vendidos.estado.mundo.pilaEventos.map(m => m.evento)).toEqual(['fiesta']);
    });

    it('venderlos: condición "esclavos en la bodega", que se acumula con un segundo barco de esclavos', () => {
      const primera = continuar(elegirOpcion(ganarAlBarcoDeEsclavos(estadoInicial()).estado, 1, new Dados(1)));
      expect(primera.estado.jugador.condiciones).toEqual([{ id: 'esclavos_en_la_bodega' }]);
      const segunda = continuar(elegirOpcion(ganarAlBarcoDeEsclavos(primera.estado).estado, 1, new Dados(1)));
      expect(segunda.estado.jugador.condiciones).toEqual([{ id: 'esclavos_en_la_bodega', veces: 2 }]);
    });
  });

  describe('4: mercante protegido', () => {
    it('tres botones: saludar, atacar e ignorar', () => {
      expect(vista(barco(4)).opciones!.map(o => o.texto)).toEqual(['Saludar', 'Atacar el mercante', 'Ignorarlo']);
    });

    it('saludar: comerciar (su tienda) o despedirte; sin atacar por sorpresa', () => {
      const saludo = elegirOpcion(barco(4).estado, 0, new Dados(1));
      expect(vista(saludo).opciones!.map(o => o.texto)).toEqual(['Comerciar', 'Despedirte y volver a tu barco']);
      let r = elegirOpcion(saludo.estado, 0, new Dados(1));
      for (let i = 0; i < 5 && !r.terminado && vista(r).modo === 'continuar'; i++) r = continuarEvento(r.estado, new Dados(1));
      expect(vista(r)).toMatchObject({ modo: 'local', local: { tipo: 'tienda', tienda: 'mercante' } });
    });

    it('atacar: combate naval; al ganar, +1 fama y 2d6×10 de oro', () => {
      const r = elegirOpcion(barco(4).estado, 1, new Dados(1));
      const enCombate = empezarCombateDelEvento(r.estado, new Dados(1)).estado;
      expect(enCombate.mundo.combateNaval!.barco).toBe('mercante_protegido');
      const ganado = { ...enCombate, mundo: { ...enCombate.mundo, combateNaval: { ...enCombate.mundo.combateNaval!, resultado: 'victoria' as const } } };
      const cerrado = cerrarCombateDelEvento(ganado, new Dados(SIN_FIESTA));
      expect(cerrado.estado.jugador.fama).toBe(1);
      expect(cerrado.estado.jugador.oro - estadoInicial().jugador.oro).toBeGreaterThanOrEqual(20);
    });
  });

  describe('5: barco-taberna de Pit', () => {
    it('no se puede atacar: saludar (la taberna clandestina, E081) o seguir tu rumbo', () => {
      expect(vista(barco(5)).opciones!.map(o => o.texto)).toEqual(['Saludar', 'Seguir tu rumbo']);
      let r = elegirOpcion(barco(5).estado, 0, new Dados(1));
      for (let i = 0; i < 5 && !r.terminado && vista(r).modo === 'continuar'; i++) r = continuarEvento(r.estado, new Dados(1));
      expect(vista(r)).toMatchObject({ titulo: 'Taberna clandestina', modo: 'local' });
    });
  });

  describe('6: el emporio de Bob', () => {
    it('no se puede atacar: saludar (su tienda, aún pendiente) o seguir tu rumbo', () => {
      expect(vista(barco(6)).opciones!.map(o => o.texto)).toEqual(['Saludar', 'Seguir tu rumbo']);
    });
  });

  describe('7: chalupa de pescadores', () => {
    const saludar = (estado = estadoInicial()) => elegirOpcion(lanzarEventos(estado, ['barco'], conTrampa(7)).estado, 0, new Dados(1));
    const textos = (r: ResultadoMotor) => vista(r).opciones!.map(o => o.texto);

    it('tres botones: saludar, atacar e ignorar', () => {
      expect(vista(barco(7)).opciones!.map(o => o.texto)).toEqual(['Saludar', 'Atacar la chalupa', 'Ignorarla']);
    });

    it('comprar comida a 2 de oro: lotes de 5, 10, 15 y 20; los que no puedes pagar, desactivados', () => {
      const r = saludar({ ...estadoInicial(), jugador: { ...estadoInicial().jugador, oro: 25, comida: 0 } });
      expect(textos(r).slice(0, 4)).toEqual(['Comprar 5 reservas de comida (10 de oro)', 'Comprar 10 reservas de comida (20 de oro)', 'Comprar 15 reservas de comida (30 de oro)', 'Comprar 20 reservas de comida (40 de oro)']);
      expect(vista(r).opciones!.slice(0, 4).map(o => o.disponible)).toEqual([true, true, false, false]);
      const comprado = elegirOpcion(r.estado, 1, new Dados(1));
      expect(comprado.estado.jugador.oro).toBe(5);
      expect(comprado.estado.jugador.comida).toBe(10);
      expect(vista(comprado).texto).toContain('¿Algo más?');
    });

    it('con la bodega de comida llena (20), comprar sale desactivado; si falta poco, se compra y lo que no cabe se pierde', () => {
      const llena = saludar({ ...estadoInicial(), jugador: { ...estadoInicial().jugador, oro: 100, comida: 20 } });
      expect(vista(llena).opciones!.slice(0, 4).map(o => [o.disponible, o.motivo])).toEqual(Array(4).fill([false, 'comida_llena']));
      const casi = saludar({ ...estadoInicial(), jugador: { ...estadoInicial().jugador, oro: 100, comida: 18 } });
      expect(vista(casi).opciones![0].disponible).toBe(true);
      const comprado = elegirOpcion(casi.estado, 0, new Dados(1));
      expect(comprado.estado.jugador.comida).toBe(20);
      expect(comprado.estado.jugador.oro).toBe(90);
    });

    it('se puede seguir comprando y contratar a un pescador (30 de oro) antes de despedirte', () => {
      const r = saludar({ ...estadoInicial(), jugador: { ...estadoInicial().jugador, oro: 100, comida: 0 } });
      const comida = elegirOpcion(r.estado, 0, new Dados(1));
      const pescador = elegirOpcion(comida.estado, 4, new Dados(1));
      expect(pescador.estado.jugador.oro).toBe(60);
      expect(pescador.estado.jugador.seguidores.map(s => s.tipo)).toEqual(['pescador']);
      const fin = continuar(elegirOpcion(pescador.estado, textos(pescador).indexOf('Despedirte y seguir tu rumbo'), new Dados(1)));
      expect(fin.terminado).toBe(true);
    });

    it('atacarla: combate naval que no da nada al ganar', () => {
      const enCombate = empezarCombateDelEvento(elegirOpcion(barco(7).estado, 1, new Dados(1)).estado, new Dados(1)).estado;
      expect(enCombate.mundo.combateNaval!.barco).toBe('chalupa_de_pescadores');
      const ganado = { ...enCombate, mundo: { ...enCombate.mundo, combateNaval: { ...enCombate.mundo.combateNaval!, resultado: 'victoria' as const } } };
      const cerrado = cerrarCombateDelEvento(ganado, new Dados(SIN_FIESTA));
      expect(cerrado.estado.jugador.oro).toBe(estadoInicial().jugador.oro);
      expect(cerrado.estado.jugador.fama).toBe(0);
    });
  });

  describe('8: fragata de la marina', () => {
    const con = (cambios: Partial<Estado['jugador']>) => ({ ...estadoInicial(), jugador: { ...estadoInicial().jugador, ...cambios } });
    const fragata = (estado: Estado) => lanzarEventos(estado, ['barco'], conTrampa(8));
    const opciones = (r: ResultadoMotor) => vista(r).opciones!.map(o => [o.texto, o.disponible, o.motivo]);

    it('con 2 de fama o menos, sin patente: saludar, atacar o ignorar', () => {
      expect(opciones(fragata(con({ fama: 2 })))).toEqual([['Saludar', true, undefined], ['Atacar la fragata', true, undefined], ['Ignorarla', true, undefined]]);
    });

    it('con más de 2 de fama y sin patente: saludar e ignorar, desactivados; solo queda luchar', () => {
      expect(opciones(fragata(con({ fama: 3 })))).toEqual([['Saludar', false, 'demasiada_fama'], ['Atacar la fragata', true, undefined], ['Ignorarla', false, 'demasiada_fama']]);
    });

    it('con patente de corso, aunque tengas fama, puedes saludarla o ignorarla; saludar sale bien siempre', () => {
      const r = fragata(con({ fama: 5, condiciones: [{ id: 'patente_de_corso' }] }));
      expect(opciones(r).map(o => o[1])).toEqual([true, true, true]);
      const saludo = elegirOpcion(r.estado, 0, new Dados(1));
      expect(vista(saludo).texto).toContain('aliado de la corona');
      expect(vista(saludo).modo).not.toBe('tirada');
    });

    it('saludar sin patente: con 1-2 hay combate, con 3-5 nada y con 6 te ofrecen la patente de corso', () => {
      // El dado del saludo sale solo al elegirlo (alEntrar, 4-dic): la trampa lo fija.
      const saludar = (dado: number) => {
        const dados = new Dados(1);
        ponerTrampaOculta(dados, dado);
        return elegirOpcion(fragata(con({})).estado, 0, dados);
      };
      expect(vista(saludar(2)).modo).toBe('combate_naval');
      const nada = continuar(saludar(4));
      expect(nada.estado.jugador.condiciones).toEqual([]);
      const patente = continuar(saludar(6));
      expect(patente.estado.jugador.condiciones).toEqual([{ id: 'patente_de_corso' }]);
    });

    it('atacarla con la patente: te avisa; si sigues, la pierdes y hay combate; si no, vuelves atrás', () => {
      const r = fragata(con({ condiciones: [{ id: 'patente_de_corso' }] }));
      const aviso = elegirOpcion(r.estado, 1, new Dados(1));
      expect(vista(aviso).texto).toContain('te retirará la patente');
      const atrás = elegirOpcion(aviso.estado, 1, new Dados(1));
      expect(vista(atrás).opciones!.map(o => o.texto)).toEqual(['Saludar', 'Atacar la fragata', 'Ignorarla']);
      expect(atrás.estado.jugador.condiciones).toEqual([{ id: 'patente_de_corso' }]);
      const ataque = elegirOpcion(aviso.estado, 0, new Dados(1));
      expect(ataque.estado.jugador.condiciones).toEqual([]);
      expect(vista(ataque).modo).toBe('combate_naval');
    });

    it('atacarla sin patente: combate naval directamente', () => {
      expect(vista(elegirOpcion(fragata(con({})).estado, 1, new Dados(1))).modo).toBe('combate_naval');
    });
  });

  describe('9-11: barco pirata', () => {
    /** El barco pirata (10 en el 2d6) y, en la misma pulsación, neutral (1-3) u hostil (4-6) en el 1d6. */
    const pirata = (neutralOHostil: number, estado = estadoInicial()) => lanzarEventos(estado, ['barco'], conTrampa([10, neutralOHostil]));

    it('neutral (1-3 a escondidas): saludar, atacar o ignorar', () => {
      expect(vista(pirata(2)).opciones!.map(o => o.texto)).toEqual(['Saludar', 'Atacar el barco pirata', 'Ignorarlo']);
    });

    it('hostil (4-6 a escondidas): solo queda luchar', () => {
      const r = pirata(5);
      expect(vista(r).modo).toBe('combate_naval');
      const enCombate = empezarCombateDelEvento(r.estado, new Dados(1)).estado;
      expect(enCombate.mundo.combateNaval!.barco).toBe('barco_pirata_hostil');
    });

    it('saludar al neutral: con un 1 se lo toman como provocación; si no, te invitan a reunirte con el capitán', () => {
      const saludar = (dado: number) => {
        const dados = new Dados(1);
        ponerTrampaOculta(dados, dado);
        return elegirOpcion(pirata(1).estado, 0, dados);
      };
      expect(vista(saludar(1)).modo).toBe('combate_naval');
      const invitado = saludar(2);
      expect(vista(invitado).opciones!.map(o => o.texto)).toEqual(['Reunirte con el capitán', 'Despedirte y seguir tu rumbo']);
    });

    it('saludar al neutral con patente de corso (14-dic): ven tu bandera de corsario, −1 al dado: con 1-2, combate', () => {
      const conPatente = { ...estadoInicial(), jugador: { ...estadoInicial().jugador, condiciones: [{ id: 'patente_de_corso' }] } };
      const saludar = (dado: number) => {
        const dados = new Dados(1);
        ponerTrampaOculta(dados, dado);
        return elegirOpcion(pirata(1, conPatente).estado, 0, dados);
      };
      expect(vista(saludar(2)).modo).toBe('combate_naval');
      expect(vista(saludar(2)).anteriores.concat(vista(saludar(2)).lectura ?? []).map(l => l.texto ?? '').join(' ')).toContain('bandera de corsario');
      expect(vista(saludar(3)).modo).toBe('opciones');
    });

    it('al ganarle con patente de corso: "barco pirata derrotado", que se acumula; sin patente, nada', () => {
      const ganar = (estado: Estado) => {
        const r = pirata(5, estado);
        const enCombate = empezarCombateDelEvento(r.estado, new Dados(1)).estado;
        const ganado = { ...enCombate, mundo: { ...enCombate.mundo, combateNaval: { ...enCombate.mundo.combateNaval!, resultado: 'victoria' as const } } };
        // Primero sale el cofre del barco (se abre con un 2: vacío) y luego sigue el evento.
        const cofre = continuar(cerrarCombateDelEvento(ganado, new Dados(SIN_FIESTA)));
        expect(vista(cofre).titulo).toBe('Cofre');
        return continuar(tirarDadosDelEvento(cofre.estado, new Dados(1), { resultadoTrucado: 2 }));
      };
      const conPatente = { ...estadoInicial(), jugador: { ...estadoInicial().jugador, condiciones: [{ id: 'patente_de_corso' }] } };
      const uno = ganar(conPatente);
      expect(uno.estado.jugador.condiciones).toContainEqual({ id: 'barco_pirata_derrotado' });
      expect(uno.estado.jugador.fama).toBe(1);
      const dos = ganar({ ...uno.estado, mundo: { ...uno.estado.mundo, pilaEventos: [] } });
      expect(dos.estado.jugador.condiciones).toContainEqual({ id: 'barco_pirata_derrotado', veces: 2 });
      expect(ganar(estadoInicial()).estado.jugador.condiciones).toEqual([]);
    });

    it('al llegar a puerto con dos barcos derrotados: UNA ventana del gobernador con dos pagos, cada uno con su tirada', () => {
      const r = lanzarEventos(estadoInicial(), ['recompensa_del_gobernador', 'recompensa_del_gobernador'], new Dados(1));
      expect(r.estado.mundo.pilaEventos).toHaveLength(1);
      const pagos = vista(r).lectura!.cambios.filter(c => c.tipo === 'recurso' && c.recurso === 'oro');
      expect(pagos).toHaveLength(2);
      const oro = r.estado.jugador.oro - estadoInicial().jugador.oro;
      expect(oro).toBeGreaterThanOrEqual(20);
      expect(oro).toBeLessThanOrEqual(120);
      expect(continuar(r).terminado).toBe(true);
    });

    it('los eventos normales repetidos no se juntan: dos cofres son dos cofres', () => {
      const r = lanzarEventos(estadoInicial(), ['cofre', 'cofre'], new Dados(1));
      expect(r.estado.mundo.pilaEventos.map(m => m.evento)).toEqual(['cofre', 'cofre']);
    });
  });

  describe('12: galeón del tesoro', () => {
    it('solo atacar o dejarlo marchar: no se puede saludar', () => {
      expect(vista(barco(12)).opciones!.map(o => o.texto)).toEqual(['Atacar el galeón', 'Dejarlo marchar']);
      expect(continuar(elegirOpcion(barco(12).estado, 1, new Dados(1))).terminado).toBe(true);
    });

    it('atacarlo: combate naval contra el galeón del tesoro', () => {
      const enCombate = empezarCombateDelEvento(elegirOpcion(barco(12).estado, 0, new Dados(1)).estado, new Dados(1)).estado;
      expect(enCombate.mundo.combateNaval!.barco).toBe('galeon_del_tesoro');
    });
  });
});

const SIN_FIESTA = 2;
const CON_FIESTA = 1;

/** Gana al barco de esclavos en combate naval y deja la ventana en "¿qué haces con los esclavos?". */
function ganarAlBarcoDeEsclavos(estado: Estado): ResultadoMotor {
  const lanzado = lanzarEventos(estado, ['barco'], conTrampa(3));
  const enCombate = empezarCombateDelEvento(elegirOpcion(lanzado.estado, 1, new Dados(1)).estado, new Dados(1)).estado;
  const ganado = { ...enCombate, mundo: { ...enCombate.mundo, combateNaval: { ...enCombate.mundo.combateNaval!, resultado: 'victoria' as const } } };
  // Tras el combate naval se lee el resultado (con el oro) y se pulsa "Continuar". Semilla sin la fiesta
  // del 20 % (si saliera, iría antes de la elección).
  const cerrado = cerrarCombateDelEvento(ganado, new Dados(SIN_FIESTA));
  return vista(cerrado).modo === 'continuar' ? continuarEvento(cerrado.estado, new Dados(1)) : cerrado;
}
