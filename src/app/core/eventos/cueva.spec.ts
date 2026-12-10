import { Dados } from '../dados/dados';
import { ponerTrampaOculta } from '../dados/trampa-oculta';
import type { Estado } from '../estado/estado';
import { casillaInicialDelBarco, mapaDeLaPartida } from '../mapa/donde-estas';
import { rasgoEn } from '../mapa/sitio-actual';
import { crearPartida } from '../partida/crear-partida';
import { esAgua } from '../turno/lugar';
import { cerrarCombateDelEvento, continuarEvento, elegirOpcion, empezarCombateDelEvento, lanzarEventos, vistaDelEvento, type ResultadoMotor } from './motor';

// CUEVA NATURAL (E088; decidido por el autor el 8-dic): 1d6 oculto = el guardián, y en la entrada una SEÑAL de qué
// hay dentro (entrar o pasar de largo). El tesoro va con el guardián: gólem → tesoro mágico o (50 %) el mapa de la
// ciudad perdida si aún no está · pirata maldito → su botín y un tesoro · jaguar → +8 comida y un colgante de
// colmillos (se vende por 50) · esqueletos y piratas → un cofre · nativos → ornamentos (25) y 50 % de un cofre.

const ENTRAR = 0;
const PASAR = 1;

function enTierra(cambios: Partial<Estado['jugador']> = {}, banderas: Record<string, boolean> = {}): Estado {
  const { estado } = crearPartida(1, 'Prueba');
  const mapa = mapaDeLaPartida(estado);
  const tierra = mapa.casillas.find(c => !esAgua(c.terreno) && rasgoEn(estado, c) === undefined)!;
  return {
    ...estado,
    jugador: { ...estado.jugador, comida: 5, oro: 0, inventario: [], seguidores: [], condiciones: [], ...cambios },
    mundo: { ...estado.mundo, fase: 'accion', banderas, marcas: [], posicion: { col: tierra.col, fila: tierra.fila }, posicionBarco: casillaInicialDelBarco(mapa)! },
  };
}

const vista = (r: ResultadoMotor) => vistaDelEvento(r.estado)!;
const cima = (r: ResultadoMotor) => r.estado.mundo.pilaEventos.at(-1)!;
function seguir(r: ResultadoMotor): ResultadoMotor {
  for (let i = 0; i < 6 && vistaDelEvento(r.estado)?.modo === 'continuar'; i++) r = continuarEvento(r.estado, new Dados(1));
  return r;
}

/** La cueva con este guardián (1d6 oculto). */
function cuevaCon(guardian: number, e: Estado = enTierra()): ResultadoMotor {
  const dados = new Dados(1);
  ponerTrampaOculta(dados, guardian);
  return seguir(lanzarEventos(e, ['cueva'], dados));
}

/** Entra, apunta contra quién y gana (con el dado oculto de lo que venga después, si se da). */
function entrarYGanar(r: ResultadoMotor, despues?: number): { r: ResultadoMotor; enemigos: string[] } {
  const enCombate = empezarCombateDelEvento(elegirOpcion(r.estado, ENTRAR, new Dados(1)).estado, new Dados(1)).estado;
  const combate = enCombate.mundo.combate!;
  const dados = new Dados(1);
  if (despues !== undefined) ponerTrampaOculta(dados, despues);
  const ganado = cerrarCombateDelEvento(
    { ...enCombate, mundo: { ...enCombate.mundo, combate: { ...combate, resultado: 'victoria', enemigos: combate.enemigos.map(x => ({ ...x, resistencia: 0 })) } } },
    dados,
  );
  return { r: seguir(ganado), enemigos: combate.enemigos.map(x => x.tipo) };
}

const llevaEvento = (r: ResultadoMotor, id: string) =>
  r.estado.mundo.pilaEventos.some(m => m.evento === id || (m.siguiente?.tipo === 'evento' && m.siguiente.evento === id));

describe('cueva natural (E088)', () => {
  it('en tierra, enredaderas y musgo; en el mar (a bordo), entre rocas en mitad del océano', () => {
    expect(JSON.stringify(vista(cuevaCon(3)))).toContain('enredaderas');
    const base = enTierra();
    const aBordo: Estado = { ...base, mundo: { ...base.mundo, posicion: { ...base.mundo.posicionBarco } } };
    expect(JSON.stringify(vista(cuevaCon(3, aBordo)))).toContain('mitad del océano');
  });

  it('cada guardián deja su señal en la entrada, y se elige entrar o pasar de largo', () => {
    const senales: Record<number, string> = { 1: 'brillar con una luz verde', 2: 'risa hueca', 3: 'garras', 4: 'traqueteo', 5: 'botellas de ron', 6: 'hoguera y de comida' };
    for (const [dado, pista] of Object.entries(senales)) {
      const v = vista(cuevaCon(Number(dado)));
      expect(v.texto).toContain(pista);
      expect(v.opciones!.map(o => o.texto)).toEqual(['Entrar en la cueva', 'Pasar de largo']);
    }
    expect(elegirOpcion(cuevaCon(1).estado, PASAR, new Dados(1)).estado.jugador.inventario).toEqual([]);
  });

  it('gólem: si la ciudad perdida ya está, tesoro mágico; si no, 1-3 tesoro mágico · 4-6 el mapa de la ciudad perdida', () => {
    const conCiudad = entrarYGanar(cuevaCon(1, enTierra({}, { ciudad_perdida_en_el_mapa: true })));
    expect(conCiudad.enemigos).toEqual(['golem_guardian']);
    expect(llevaEvento(conCiudad.r, 'tesoro_magico')).toBe(true);
    expect(llevaEvento(entrarYGanar(cuevaCon(1), 2).r, 'tesoro_magico')).toBe(true);
    const mapa = entrarYGanar(cuevaCon(1), 5).r;
    expect(mapa.estado.jugador.condiciones).toContainEqual(expect.objectContaining({ id: 'mapa_misterioso' }));
    expect(mapa.estado.mundo.banderas['ciudad_perdida_en_el_mapa']).toBe(true);
    expect(mapa.estado.mundo.marcas).toContainEqual(expect.objectContaining({ evento: 'ciudad_perdida', rasgoAlDescubrir: 'ciudad_perdida' }));
  });

  it('pirata maldito: su botín y después un tesoro', () => {
    const { r, enemigos } = entrarYGanar(cuevaCon(2, enTierra({}, { pirata_maldito_vencido: true })));
    expect(enemigos).toEqual(['pirata_maldito']);
    expect(r.estado.jugador.oro).toBeGreaterThanOrEqual(10);
    expect(llevaEvento(r, 'tesoro')).toBe(true);
  });

  it('jaguar: +8 de comida y un colgante de colmillos', () => {
    const { r, enemigos } = entrarYGanar(cuevaCon(3));
    expect(enemigos).toEqual(['jaguar']);
    expect(r.estado.jugador.comida).toBe(13);
    expect(r.estado.jugador.inventario.map(o => o.id)).toEqual(['colgante_de_colmillos']);
  });

  it('esqueletos (3) y piratas (2 piratas y un fornido): un cofre', () => {
    const esqueletos = entrarYGanar(cuevaCon(4));
    expect(esqueletos.enemigos).toEqual(['pirata_esqueleto', 'pirata_esqueleto', 'pirata_esqueleto']);
    expect(cima(esqueletos.r).evento).toBe('cofre');
    const piratas = entrarYGanar(cuevaCon(5));
    expect(piratas.enemigos).toEqual(['pirata', 'pirata', 'pirata_fornido']);
    expect(cima(piratas.r).evento).toBe('cofre');
  });

  it('nativos (2 guerreros): ornamentos nativos y, con 4-6, también un cofre', () => {
    const sinCofre = entrarYGanar(cuevaCon(6), 2);
    expect(sinCofre.enemigos).toEqual(['guerrero_nativo', 'guerrero_nativo']);
    expect(sinCofre.r.estado.jugador.inventario.map(o => o.id)).toEqual(['ornamentos_nativos']);
    expect(llevaEvento(sinCofre.r, 'cofre')).toBe(false);
    expect(llevaEvento(entrarYGanar(cuevaCon(6), 5).r, 'cofre')).toBe(true);
  });
});
