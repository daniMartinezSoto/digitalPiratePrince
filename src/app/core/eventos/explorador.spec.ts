import { Dados } from '../dados/dados';
import { ponerTrampaOculta } from '../dados/trampa-oculta';
import type { Estado } from '../estado/estado';
import type { Seguidor } from '../estado/seguidor';
import { casillaInicialDelBarco, mapaDeLaPartida } from '../mapa/donde-estas';
import { rasgoEn } from '../mapa/sitio-actual';
import { crearPartida } from '../partida/crear-partida';
import { esAgua } from '../turno/lugar';
import { cerrarCombateDelEvento, continuarEvento, elegirOpcion, empezarCombateDelEvento, lanzarEventos, vistaDelEvento, type ResultadoMotor } from './motor';

// EXPLORADOR PERDIDO (E051; decidido por el autor el 11-dic).
//   - Sin nada nativo: hablar (Ingenio al elegirlo; fallado: darle 5 de comida o atacarle) o atacarle para robarle.
//   - Con un seguidor nativo (sale su nombre), con el sobrenombre "el nativo" (te ve como un salvaje) o con otro
//     vínculo nativo (tus adornos kalinago): se asusta y saca la pistola. Calmarlo (Ingenio: superado, te habla gratis;
//     fallado, dispara y empieza él) o atacarle antes de que dispare.
//   - Lo que te cuenta (1d6): 1 un ídolo gigante (llevártelo o dejarlo) · 2 unas ruinas a lo lejos (poner_lugar; si
//     vienes de unas ruinas, cuenta el 3) · 3 nido · 4 guarida pirata · 5 cueva · 6 fruta misteriosa.
//   - Si le ganas (explorador 2/8, con huida): 3d6 de oro y 1d6: 1 nada · 2 1d6 oro · 3 un objeto de Bob (sin loro
//     ni mapa) · 4 mapa misterioso · 5 tesoro · 6 tesoro mágico.

const YARUMA: Seguidor = { id: 'nativo_1', tipo: 'nativo', nombre: 'Yaruma', ataque: 2, resistencia: 12, resistenciaMaxima: 12, habilidades: ['guia_nativo'] };

function enTierra(cambios: Partial<Estado['jugador']> = {}): Estado {
  const { estado } = crearPartida(1, 'Prueba');
  const mapa = mapaDeLaPartida(estado);
  const tierra = mapa.casillas.find(c => !esAgua(c.terreno) && rasgoEn(estado, c) === undefined)!;
  return {
    ...estado,
    jugador: { ...estado.jugador, sobrenombre: 'el_fuerte', oro: 0, comida: 10, ingenio: 3, inventario: [], seguidores: [], condiciones: [], ...cambios },
    mundo: { ...estado.mundo, fase: 'accion', banderas: {}, marcas: [], posicion: { col: tierra.col, fila: tierra.fila }, posicionBarco: casillaInicialDelBarco(mapa)! },
  };
}

const vista = (r: ResultadoMotor) => vistaDelEvento(r.estado)!;
const opciones = (r: ResultadoMotor) => vista(r).opciones!.map(o => o.texto);
const leido = (r: ResultadoMotor) => JSON.stringify(r.estado.mundo.pilaEventos) + JSON.stringify(vistaDelEvento(r.estado));
const cima = (r: ResultadoMotor) => r.estado.mundo.pilaEventos.at(-1)!;
const llevaEvento = (r: ResultadoMotor, id: string) =>
  r.estado.mundo.pilaEventos.some(m => m.evento === id || (m.siguiente?.tipo === 'evento' && m.siguiente.evento === id));
function seguir(r: ResultadoMotor): ResultadoMotor {
  for (let i = 0; i < 6 && vistaDelEvento(r.estado)?.modo === 'continuar'; i++) r = continuarEvento(r.estado, new Dados(1));
  return r;
}
function conDados(numeros: number[] | number): Dados {
  const dados = new Dados(1);
  ponerTrampaOculta(dados, numeros);
  return dados;
}
const explorador = (e: Estado = enTierra()) => seguir(lanzarEventos(e, ['explorador'], new Dados(1)));
const elegir = (r: ResultadoMotor, i: number, numeros: number[] | number = []) => elegirOpcion(r.estado, i, conDados(numeros));

function pelear(r: ResultadoMotor, resultado: 'victoria' | 'huida', despues: number[] | number = []) {
  const enCombate = empezarCombateDelEvento(r.estado, new Dados(1)).estado;
  const combate = enCombate.mundo.combate!;
  const cerrado = cerrarCombateDelEvento(
    { ...enCombate, mundo: { ...enCombate.mundo, combate: { ...combate, resultado, enemigos: combate.enemigos.map(x => ({ ...x, resistencia: resultado === 'victoria' ? 0 : x.resistencia })) } } },
    conDados(despues),
  );
  return { r: cerrado, combate };
}

const HABLAR = 0;
const ATACAR = 1;
const CALMAR = 0;

describe('explorador perdido (E051)', () => {
  it('sin nada nativo: pistas en la entrada; hablar o atacarle', () => {
    const r = explorador();
    expect(leido(r)).toContain('zurrón abultado');
    expect(opciones(r)).toEqual(['Hablar con él (chequeo de Ingenio)', 'Atacarle para robarle']);
  });

  it('con un seguidor nativo sale su nombre; con el sobrenombre, te ve como un salvaje; con el amuleto, tus adornos', () => {
    const conSeguidor = explorador(enTierra({ seguidores: [YARUMA] }));
    expect(leido(conSeguidor)).toContain('Al ver a Yaruma a tu lado');
    expect(opciones(conSeguidor)).toEqual(['Calmarlo (chequeo de Ingenio)', 'Atacarle antes de que dispare']);
    const elNativo = explorador(enTierra({ sobrenombre: 'el_nativo' }));
    expect(leido(elNativo)).toContain('Te ha tomado por un salvaje');
    expect(leido(elNativo)).not.toContain('Yaruma');
    const amuleto = explorador(enTierra({ inventario: [{ id: 'amuleto_kalinago' }] }));
    expect(leido(amuleto)).toContain('tus adornos kalinago');
    expect(opciones(amuleto)).toEqual(['Calmarlo (chequeo de Ingenio)', 'Atacarle antes de que dispare']);
    // el seguidor nativo manda sobre el sobrenombre
    expect(leido(explorador(enTierra({ sobrenombre: 'el_nativo', seguidores: [YARUMA] })))).toContain('Yaruma');
  });

  it('calmarlo: superado, te cuenta sus descubrimientos gratis; fallado, dispara y empieza él', () => {
    const asustado = explorador(enTierra({ seguidores: [YARUMA] }));
    const calmado = elegir(asustado, CALMAR, [1, 5]);
    expect(llevaEvento(calmado, 'cueva')).toBe(true);
    expect(calmado.estado.jugador.comida).toBe(10);
    const fallado = elegir(asustado, CALMAR, 6);
    const enCombate = empezarCombateDelEvento(fallado.estado, new Dados(1)).estado;
    expect(enCombate.mundo.combate!.sorpresa).toBe('suya');
    expect(enCombate.mundo.combate!.enemigos.map(e => [e.tipo, e.resistencia])).toEqual([['explorador', 8]]);
    // atacarle antes de que dispare: combate normal
    const atacado = empezarCombateDelEvento(elegir(asustado, ATACAR).estado, new Dados(1)).estado;
    expect(atacado.mundo.combate!.sorpresa).toBeNull();
  });

  it('hablar fallado: darle 5 de comida (desactivado sin ella) o atacarle', () => {
    const fallado = elegir(explorador(), HABLAR, 6);
    expect(opciones(fallado)).toEqual(['Darle 5 de comida a cambio de lo que sabe', 'Atacarle']);
    const pagado = elegir(fallado, 0, 5);
    expect(pagado.estado.jugador.comida).toBe(5);
    expect(llevaEvento(pagado, 'cueva')).toBe(true);
    const sinComida = elegir(explorador(enTierra({ comida: 4 })), HABLAR, 6);
    expect(vista(sinComida).opciones![0].disponible).toBe(false);
    expect(vista(sinComida).opciones![1].disponible).toBe(true);
  });

  it('lo que te cuenta: 1 ídolo gigante (llevártelo trae la maldición) · 2 ruinas a lo lejos · 3-6 sus lugares', () => {
    const idolo = elegir(explorador(), HABLAR, [1, 1]);
    expect(opciones(idolo)).toEqual(['Llevarte el ídolo (ocupa 4 huecos)', 'Dejarlo donde está']);
    const llevado = elegir(idolo, 0);
    expect(llevado.estado.jugador.inventario.map(o => o.id)).toEqual(['idolo_dorado']);
    expect(llevaEvento(llevado, 'maldicion')).toBe(true);
    expect(llevaEvento(elegir(idolo, 1), 'maldicion')).toBe(false);

    const ruinas = elegir(explorador(), HABLAR, [1, 2]);
    expect(ruinas.estado.mundo.marcas).toContainEqual(expect.objectContaining({ tipo: 'rasgo_cambiado', rasgo: 'ruinas' }));
    expect(leido(ruinas)).toContain('asoman unas ruinas antiguas');

    expect(leido(elegir(explorador(), HABLAR, [1, 3]))).toContain('lugar extraño');
    expect(leido(elegir(explorador(), HABLAR, [1, 4]))).toContain('guarida pirata');
    expect(llevaEvento(elegir(explorador(), HABLAR, [1, 5]), 'cueva')).toBe(true);
    expect(leido(elegir(explorador(), HABLAR, [1, 6]))).toContain('árbol extraño');
  });

  it('desde las ruinas, el 2 no te indica otras ruinas: cuenta el 3; y al acabar vuelves a la losa', () => {
    // ruinas: acercarte (alrededores 5 = el explorador); hablar (Ingenio 1) y lo que cuenta: un 2
    let r = seguir(lanzarEventos(enTierra(), ['ruinas'], new Dados(1)));
    r = seguir(elegir(r, 0, 5));
    expect(cima(r).evento).toBe('explorador');
    r = elegir(r, HABLAR, [1, 2]);
    expect(r.estado.mundo.marcas.filter(m => m.tipo === 'rasgo_cambiado')).toEqual([]);
    expect(leido(r)).toContain('lugar extraño');
    expect(leido(r)).not.toContain('asoman unas ruinas');
    // el nido aún no existe: se salta, y las ruinas siguen con la losa
    r = seguir(r);
    expect(cima(r).evento).toBe('ruinas');
    expect(opciones(r)).toEqual(['Entrar (mover la losa: chequeo de Fuerza)', 'No entrar']);
  });

  it('si le ganas: 3d6 de oro y lo que llevaba; huir no da nada', () => {
    const atacar = elegir(explorador(), ATACAR);
    const casos: [number, (r: ResultadoMotor) => void][] = [
      [1, r => expect(r.estado.jugador.inventario).toEqual([])],
      [3, r => expect(r.estado.jugador.inventario).toHaveLength(1)],
      [4, r => expect(llevaEvento(r, 'mapa_misterioso')).toBe(true)],
      [5, r => expect(llevaEvento(r, 'tesoro')).toBe(true)],
      [6, r => expect(llevaEvento(r, 'tesoro_magico')).toBe(true)],
    ];
    for (const [dado, comprobar] of casos) {
      const { r, combate } = pelear(atacar, 'victoria', dado);
      expect(combate.enemigos.map(e => e.resistencia)).toEqual([8]);
      expect(r.estado.jugador.oro).toBeGreaterThanOrEqual(3);
      comprobar(r);
    }
    const huido = pelear(atacar, 'huida').r;
    expect(huido.estado.jugador.oro).toBe(0);
    expect(huido.estado.jugador.inventario).toEqual([]);
  });

  it('el objeto de Bob nunca es el loro ni el mapa misterioso', () => {
    const atacar = elegir(explorador(), ATACAR);
    for (let semilla = 1; semilla <= 40; semilla++) {
      const enCombate = empezarCombateDelEvento(atacar.estado, new Dados(semilla)).estado;
      const c = enCombate.mundo.combate!;
      const dados = new Dados(semilla);
      ponerTrampaOculta(dados, 3);
      const r = (cerrarCombateDelEvento({ ...enCombate, mundo: { ...enCombate.mundo, combate: { ...c, resultado: 'victoria', enemigos: c.enemigos.map(x => ({ ...x, resistencia: 0 })) } } }, dados));
      const ids = r.estado.jugador.inventario.map(o => o.id);
      expect(ids).toHaveLength(1);
      expect(ids).not.toContain('loro_parlante');
      expect(ids).not.toContain('mapa_misterioso');
    }
  });
});
