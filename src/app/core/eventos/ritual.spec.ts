import { Dados } from '../dados/dados';
import { ponerTrampaOculta } from '../dados/trampa-oculta';
import type { Estado } from '../estado/estado';
import { casillaInicialDelBarco, mapaDeLaPartida } from '../mapa/donde-estas';
import { rasgoEn } from '../mapa/sitio-actual';
import { crearPartida } from '../partida/crear-partida';
import { esAgua } from '../turno/lugar';
import { cerrarCombateDelEvento, continuarEvento, elegirOpcion, empezarCombateDelEvento, lanzarEventos, vistaDelEvento, type ResultadoMotor } from './motor';

// RITUAL INDÍGENA (E054; decidido por el autor el 10-dic). Cuatro opciones:
//   - observar escondido (1d6 al elegirlo): 1 maldición · 2 dos nativos 1/5 van a por ti (pelea en el propio evento,
//     con huida, sin premio) · 3-4 nada · 5-6 "Conoces sus costumbres" (+1 una vez en aldeas, 11-dic); con 3+, el ídolo;
//   - atacar: guerrero 2/7 + chamán 1/7, con huida; si ganas, 1d6×10, tocado de chamán y el ídolo;
//   - unirte al ritual (solo con vínculo nativo): +1 fama una vez por partida (bandera ritual_compartido);
//   - marcharte.
// El ídolo siempre se elige: llevártelo (4 huecos, vale 400; la maldición solo si lo coges) o dejarlo.

const OBSERVAR = 0;
const ATACAR = 1;
const UNIRTE = 2;
const MARCHARTE = 3;

function enTierra(cambios: Partial<Estado['jugador']> = {}, banderas: Record<string, boolean> = {}): Estado {
  const { estado } = crearPartida(1, 'Prueba');
  const mapa = mapaDeLaPartida(estado);
  const tierra = mapa.casillas.find(c => !esAgua(c.terreno) && rasgoEn(estado, c) === undefined)!;
  return {
    ...estado,
    jugador: { ...estado.jugador, oro: 0, fama: 0, inventario: [], seguidores: [], condiciones: [], ...cambios },
    mundo: { ...estado.mundo, fase: 'accion', banderas, marcas: [], posicion: { col: tierra.col, fila: tierra.fila }, posicionBarco: casillaInicialDelBarco(mapa)! },
  };
}

const vista = (r: ResultadoMotor) => vistaDelEvento(r.estado)!;
const opciones = (r: ResultadoMotor) => vista(r).opciones!.map(o => o.texto);
function seguir(r: ResultadoMotor): ResultadoMotor {
  for (let i = 0; i < 6 && vistaDelEvento(r.estado)?.modo === 'continuar'; i++) r = continuarEvento(r.estado, new Dados(1));
  return r;
}
const llevaEvento = (r: ResultadoMotor, id: string) =>
  r.estado.mundo.pilaEventos.some(m => m.evento === id || (m.siguiente?.tipo === 'evento' && m.siguiente.evento === id));

const ritual = (e: Estado = enTierra()) => seguir(lanzarEventos(e, ['ritual'], new Dados(1)));
function elegir(r: ResultadoMotor, opcion: number, dado?: number): ResultadoMotor {
  const dados = new Dados(1);
  if (dado !== undefined) ponerTrampaOculta(dados, dado);
  return seguir(elegirOpcion(r.estado, opcion, dados));
}
function pelear(r: ResultadoMotor, resultado: 'victoria' | 'huida'): { r: ResultadoMotor; enemigos: string[] } {
  const enCombate = empezarCombateDelEvento(r.estado, new Dados(1)).estado;
  const combate = enCombate.mundo.combate!;
  const cerrado = cerrarCombateDelEvento(
    { ...enCombate, mundo: { ...enCombate.mundo, combate: { ...combate, resultado, enemigos: combate.enemigos.map(x => ({ ...x, resistencia: resultado === 'victoria' ? 0 : x.resistencia })) } } },
    new Dados(1),
  );
  return { r: seguir(cerrado), enemigos: combate.enemigos.map(x => x.tipo) };
}

describe('ritual indígena (E054)', () => {
  it('la entrada avisa de quién hay; cuatro opciones, la de unirte desactivada sin vínculo nativo', () => {
    const r = ritual();
    expect(vista(r).texto).toContain('chamán');
    expect(opciones(r)).toEqual(['Ocultarte y observar', 'Atacar e interrumpir el ritual', 'Unirte al ritual (con vínculo nativo)', 'Marcharte sin hacer ruido']);
    expect(vista(r).opciones![UNIRTE].disponible).toBe(false);
    expect(vista(ritual(enTierra({ condiciones: [{ id: 'vinculo_nativo' }] }))).opciones![UNIRTE].disponible).toBe(true);
  });

  it('observar: 1 maldición, sin ídolo', () => {
    const r = elegir(ritual(), OBSERVAR, 1);
    expect(llevaEvento(r, 'maldicion')).toBe(true);
  });

  it('observar: 2 dos nativos van a por ti, con huida y sin premio ni ídolo', () => {
    const r = elegir(ritual(), OBSERVAR, 2);
    const { r: ganado, enemigos } = pelear(r, 'victoria');
    expect(enemigos).toEqual(['nativo', 'nativo']);
    expect(ganado.estado.jugador.inventario).toEqual([]);
    expect(vistaDelEvento(ganado.estado)?.opciones).toBeUndefined();
    expect(pelear(r, 'huida').r.estado.jugador.inventario).toEqual([]);
  });

  it('observar: 3-4 nada, 5-6 conoces sus costumbres; con 3+ queda el ídolo', () => {
    const nada = elegir(ritual(), OBSERVAR, 3);
    expect(nada.estado.jugador.condiciones).toEqual([]);
    expect(opciones(nada)).toEqual(['Llevarte el ídolo (ocupa 4 huecos)', 'Dejarlo donde está']);
    const aprendes = elegir(ritual(), OBSERVAR, 6);
    expect(aprendes.estado.jugador.condiciones.map(c => c.id)).toEqual(['costumbres_nativas']);
    expect(opciones(aprendes)).toEqual(['Llevarte el ídolo (ocupa 4 huecos)', 'Dejarlo donde está']);
  });

  it('el ídolo: llevártelo trae la maldición; dejarlo no trae nada', () => {
    const idolo = elegir(ritual(), OBSERVAR, 4);
    const llevado = elegir(idolo, 0);
    expect(llevado.estado.jugador.inventario.map(o => o.id)).toEqual(['idolo_dorado']);
    expect(llevaEvento(llevado, 'maldicion')).toBe(true);
    const dejado = elegir(idolo, 1);
    expect(dejado.estado.jugador.inventario).toEqual([]);
    expect(llevaEvento(dejado, 'maldicion')).toBe(false);
  });

  it('el ídolo no se puede coger sin 4 huecos libres', () => {
    const lleno = enTierra({ inventario: [{ id: 'ron' }, { id: 'ron' }, { id: 'ron' }] });
    const idolo = elegir(ritual(lleno), OBSERVAR, 4);
    expect(vista(idolo).opciones![0].disponible).toBe(false);
  });

  it('atacar: guerrero y chamán; si ganas, oro, tocado de chamán y el ídolo; huir no da nada', () => {
    const r = elegir(ritual(), ATACAR);
    const { r: ganado, enemigos } = pelear(r, 'victoria');
    expect(enemigos).toEqual(['guerrero_nativo', 'chaman']);
    expect(ganado.estado.jugador.oro).toBeGreaterThanOrEqual(10);
    expect(ganado.estado.jugador.inventario.map(o => o.id)).toEqual(['tocado_de_chaman']);
    expect(opciones(ganado)).toEqual(['Llevarte el ídolo (ocupa 4 huecos)', 'Dejarlo donde está']);
    const huido = pelear(r, 'huida').r;
    expect(huido.estado.jugador.oro).toBe(0);
    expect(huido.estado.jugador.inventario).toEqual([]);
  });

  it('unirte al ritual (con vínculo nativo): +1 fama solo la primera vez en la partida', () => {
    const conVinculo = enTierra({ condiciones: [{ id: 'vinculo_nativo' }] });
    const primera = elegir(ritual(conVinculo), UNIRTE);
    expect(primera.estado.jugador.fama).toBe(1);
    expect(primera.estado.mundo.banderas['ritual_compartido']).toBe(true);
    const otra = elegir(ritual(enTierra({ condiciones: [{ id: 'vinculo_nativo' }] }, { ritual_compartido: true })), UNIRTE);
    expect(otra.estado.jugador.fama).toBe(0);
    expect(otra.estado.jugador.inventario).toEqual([]);
  });

  it('marcharte: no pasa nada', () => {
    const r = elegir(ritual(), MARCHARTE);
    expect(r.estado.jugador.inventario).toEqual([]);
    expect(r.estado.jugador.condiciones).toEqual([]);
  });
});
