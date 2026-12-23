import { Dados } from '../dados/dados';
import { ponerTrampaOculta } from '../dados/trampa-oculta';
import type { Estado } from '../estado/estado';
import { casillasParaGuaridaAlLado } from '../guarida/explorada';
import { enMarAbierto } from '../mapa/citas';
import { mapaDeLaPartida } from '../mapa/donde-estas';
import { sonVecinas, vecinas } from '../mapa/hexagonos';
import { casillaEn } from '../mapa/mapa';
import { rasgoEn, sitioActual } from '../mapa/sitio-actual';
import { crearPartida } from '../partida/crear-partida';
import { crearSeguidor } from '../seguidores/crear-seguidor';
import { esAgua } from '../turno/lugar';
import { cerrarCombateDelEvento, elegirOpcion, empezarCombateDelEvento, lanzarEventos, tirarDadosDelEvento, vistaDelEvento, type ResultadoMotor } from './motor';

// PIRATAS PERDIDOS (E072, 21-dic). 1d6 oculto: 1-2 hostiles · 3-4 neutrales · 5-6 amistosos; solo se ve una pista, y decides
// si acercarte. Con un pirata en el grupo, la mitad de las veces se conocen y son amistosos.
//   - Hostiles: luchar (E003), convencerlos (Ingenio) o darles 20-50 monedas.
//   - Neutrales (1d6 oculto): 1 pelea · 2 huyen · 3-4 +1d6 de tripulación · 5-6 te invitan a su guarida, en la casilla de al lado.
//   - Amistosos: 5 de comida, o 10 (+1 al dado): 1 oro · 2 cofre · 3 mapa · 4 tesoro · 5 tesoro mágico · 6 el ídolo. Después,
//     Ingenio oculto: +1d6+1 de tripulación.
const base = crearPartida(1, 'Prueba').estado;
const mapa = mapaDeLaPartida(base);
const c = (x: { col: number; fila: number }) => ({ col: x.col, fila: x.fila });
const agua = (x: { col: number; fila: number }) => esAgua(casillaEn(mapa, x.col, x.fila)!.terreno);
const SELVA = c(mapa.casillas.find(x => x.terreno === 'jungla' && !x.rasgo && vecinas(mapa, x).some(v => !agua(v) && !casillaEn(mapa, v.col, v.fila)!.rasgo))!);
const MAR = c(mapa.casillas.find(x => enMarAbierto(mapa, x) && vecinas(mapa, x).some(v => enMarAbierto(mapa, v)))!);

function en(donde: { col: number; fila: number }, cambios: Partial<Estado['jugador']> = {}, banderas: Record<string, boolean> = {}): Estado {
  return {
    ...base,
    jugador: { ...base.jugador, sobrenombre: 'el_fuerte', fuerza: 3, ingenio: 3, vida: 18, oro: 100, comida: 12, tripulacion: 20, fama: 0, inventario: [], seguidores: [], condiciones: [], ...cambios },
    mundo: { ...base.mundo, fase: 'comida', banderas, posicion: { ...donde }, marcas: [], ...(agua(donde) ? { posicionBarco: { ...donde } } : {}) },
  };
}
function conDados(fijados: number[]): Dados {
  const dados = new Dados(7);
  ponerTrampaOculta(dados, fijados);
  return dados;
}
const empezar = (e: Estado, ...fijados: number[]) => lanzarEventos(e, ['piratas_perdidos'], conDados(fijados));
const elegir = (r: ResultadoMotor, i: number, ...fijados: number[]) => elegirOpcion(r.estado, i, conDados(fijados));
const vista = (r: ResultadoMotor) => vistaDelEvento(r.estado)!;
const leido = (r: ResultadoMotor) => [...vista(r).anteriores.map(a => a.texto), vista(r).texto].join(' | ');
const opciones = (r: ResultadoMotor) => vista(r).opciones!.map(o => o.texto);
const siguiente = (r: ResultadoMotor) => JSON.stringify(r.estado.mundo.pilaEventos);

const PELEAR = 0, CONVENCER = 1, PAGAR = 2;
const CINCO = 0, DIEZ = 1, NADA = 2;

describe('piratas perdidos (E072)', () => {
  it.each([[1, 'no sueltan la empuñadura'], [2, 'no sueltan la empuñadura'], [3, 'Cuchichean'], [4, 'Cuchichean'], [5, 'manos vacías'], [6, 'manos vacías']])('con un %i, la pista es "%s"', (dado, pista) => {
    expect(leido(empezar(en(SELVA), dado))).toContain(pista);
    expect(leido(empezar(en(MAR), dado))).toContain(pista);
  });

  it('en el mar es un bote; en tierra, unos piratas a pie. Pasar de largo no cuesta nada', () => {
    const mar = empezar(en(MAR), 1);
    expect(leido(mar)).toContain('un bote a la deriva');
    expect(opciones(mar)).toEqual(['Subirlos a bordo', 'Dejar el bote atrás']);
    expect(vista(mar).imagen).toBe('eventos/piratasPerdidosMar.png');
    const tierra = empezar(en(SELVA), 1);
    expect(opciones(tierra)).toEqual(['Acercarte a ellos', 'Seguir tu camino']);
    expect(vista(tierra).imagen).toBe('eventos/piratasPerdidos.png');
    expect(elegir(tierra, 1).estado.jugador).toEqual(en(SELVA).jugador);
  });

  it('con un pirata en el grupo, 1-3 = se conocen y son amistosos; 4-6 = como siempre', () => {
    const pirata = { ...crearSeguidor('pirata_experto', [], new Dados(1)), nombre: 'Pepito' };
    const conPirata = en(SELVA, { seguidores: [pirata] });
    const conocido = empezar(conPirata, 3);
    expect(leido(conocido)).toContain('se queda mirando a Pepito');
    expect(opciones(conocido)[CINCO]).toBe('Darles 5 de comida');
    const desconocido = empezar(conPirata, 4, 1);
    expect(leido(desconocido)).not.toContain('Pepito');
    expect(leido(desconocido)).toContain('no sueltan la empuñadura');
  });

  describe('hostiles', () => {
    const hostiles = (e: Estado) => elegir(empezar(e, 1), 0);
    it('piden entre 20 y 50 monedas; pagarlas acaba el evento, y sin oro no se puede', () => {
      const vistas = new Set<number>();
      for (let s = 1; s <= 60; s++) {
        const antes = lanzarEventos(en(SELVA), ['piratas_perdidos'], conDados([1])).estado;
        const r = elegirOpcion(antes, 0, new Dados(s));
        const n = Number(/Darles (\d+) monedas/.exec(opciones(r)[PAGAR])![1]);
        vistas.add(n);
        expect(elegir(r, PAGAR).estado.jugador.oro).toBe(100 - n);
      }
      expect([...vistas].sort((a, b) => a - b)).toEqual([20, 26, 32, 38, 44, 50]);
      expect(vista(hostiles(en(SELVA, { oro: 19 }))).opciones![PAGAR].disponible).toBe(false);
    });
    it('convencerlos: superado, se van; fallado, pelea', () => {
      expect(leido(elegir(hostiles(en(SELVA)), CONVENCER, 1))).toContain('envainan los sables');
      expect(vista(elegir(hostiles(en(SELVA)), CONVENCER, 6)).modo).toBe('tirada');
    });
    it('luchar: el combate de los piratas hostiles, y al ganar se marchan', () => {
      const conEnemigos = tirarDadosDelEvento(elegir(hostiles(en(MAR)), PELEAR).estado, new Dados(1), { resultadoTrucado: 1 });
      const lucha = empezarCombateDelEvento(conEnemigos.estado, new Dados(1)).estado;
      const combate = lucha.mundo.combate!;
      expect(combate.enemigos.map(x => x.tipo)).toEqual(['pirata', 'pirata']);
      const fin = cerrarCombateDelEvento({ ...lucha, mundo: { ...lucha.mundo, combate: { ...combate, resultado: 'victoria', enemigos: combate.enemigos.map(x => ({ ...x, resistencia: 0 })) } } }, new Dados(5));
      expect(leido(fin)).toContain('saltan al bote');
    });
  });

  describe('neutrales', () => {
    const neutrales = (e: Estado, dado: number) => elegir(empezar(e, 3), 0, dado);
    it('1 pelea · 2 huyen · 3-4 se unen', () => {
      expect(vista(neutrales(en(SELVA), 1)).modo).toBe('tirada');
      expect(leido(neutrales(en(MAR), 2))).toContain('saltan por la borda');
      expect(leido(neutrales(en(SELVA), 2))).toContain('echan a correr');
      expect(neutrales(en(SELVA), 3).estado.jugador.tripulacion).toBeGreaterThan(20);
    });
    it('con la tripulación completa, no se une nadie', () => {
      const r = neutrales(en(SELVA, { tripulacion: 40 }), 4);
      expect(r.estado.jugador.tripulacion).toBe(40);
      expect(leido(r)).toContain('no cabe un alma más');
    });
    it.each([['en tierra', SELVA], ['en el mar', MAR]])('5-6, %s: te llevan a su guarida, en una casilla vecina, y es neutral', (_, donde) => {
      const antes = neutrales(en(donde), 5);
      expect(opciones(antes)).toEqual(['Ir con ellos a su guarida', 'Rechazar la invitación']);
      const { estado } = elegir(antes, 0);
      expect(sonVecinas(estado.mundo.posicion, donde)).toBe(true);
      expect(sitioActual(estado)).toMatchObject({ lugar: 'guarida', aBordo: false });
      expect(rasgoEn(estado, donde)).toBeUndefined();
      expect(estado.mundo.posicionBarco).toEqual(antes.estado.mundo.posicionBarco);
      expect(elegir(antes, 1).estado.mundo.posicion).toEqual(donde);
    });
    it('sin una casilla libre al lado, quieren unirse a tu tripulación', () => {
      const lleno = en(SELVA);
      const estado: Estado = { ...lleno, mundo: { ...lleno.mundo, marcas: vecinas(mapa, SELVA).map(v => ({ ...c(v), tipo: 'casilla_bloqueada' as const })) } };
      expect(casillasParaGuaridaAlLado(estado)).toEqual([]);
      expect(neutrales(estado, 6).estado.jugador.tripulacion).toBeGreaterThan(20);
    });
    it('desde el barco nunca es jungla profunda; y siempre es una casilla vecina', () => {
      for (const x of mapa.casillas.filter(agua)) {
        for (const sitio of casillasParaGuaridaAlLado(en(c(x)))) {
          expect(casillaEn(mapa, sitio.col, sitio.fila)!.terreno).not.toBe('jungla_profunda');
          expect(sonVecinas(sitio, x)).toBe(true);
        }
      }
    });
  });

  describe('amistosos', () => {
    const amistosos = (cambios: Partial<Estado['jugador']> = {}, banderas: Record<string, boolean> = {}) => elegir(empezar(en(SELVA, cambios, banderas), 5), 0);
    it('5 o 10 de comida, si la tienes; no darles nada no cuesta nada', () => {
      expect(elegir(amistosos(), CINCO, 1, 6).estado.jugador.comida).toBe(7);
      expect(elegir(amistosos(), DIEZ, 1, 6).estado.jugador.comida).toBe(2);
      expect(vista(amistosos({ comida: 9 })).opciones!.map(o => o.disponible)).toEqual([true, false, true]);
      expect(vista(amistosos({ comida: 4 })).opciones!.map(o => o.disponible)).toEqual([false, false, true]);
      expect(elegir(amistosos(), NADA).estado.jugador.comida).toBe(12);
    });
    it('1 = oro, y con 10 de comida (+1) un 1 ya es el arcón', () => {
      expect(elegir(amistosos(), CINCO, 1, 6).estado.jugador.oro).toBeGreaterThan(100);
      const banquete = elegir(amistosos(), DIEZ, 1, 6);
      expect(banquete.estado.jugador.oro).toBe(100);
      expect(leido(banquete)).toContain('arcón');
    });
    it.each([[2, 'cofre'], [3, 'mapa_misterioso'], [4, 'tesoro'], [5, 'tesoro_magico']])('con un %i, "%s"', (dado, evento) => {
      expect(siguiente(elegir(amistosos(), CINCO, dado))).toContain(`"${evento}"`);
    });
    it('6 (y 6 + 1) = el ídolo antediluviano; si ya lo tienes o lo vendiste, un tesoro mágico', () => {
      expect(elegir(amistosos(), CINCO, 6, 6).estado.jugador.inventario.map(o => o.id)).toContain('idolo_antediluviano');
      expect(elegir(amistosos(), DIEZ, 6, 6).estado.jugador.inventario.map(o => o.id)).toContain('idolo_antediluviano');
      expect(siguiente(elegir(amistosos({ inventario: [{ id: 'idolo_antediluviano' }] }), CINCO, 6))).toContain('"tesoro_magico"');
      expect(siguiente(elegir(amistosos({}, { idolo_antediluviano_vendido: true }), CINCO, 6))).toContain('"tesoro_magico"');
    });
    it('después, Ingenio sin enseñar el dado: superado, se unen; fallado, se despiden; con la tripulación completa, ni se tira', () => {
      const seUnen = elegir(amistosos(), CINCO, 1, 1);
      expect(leido(seUnen)).toContain('se unen a tu tripulación');
      expect(seUnen.estado.jugador.tripulacion).toBeGreaterThanOrEqual(22);
      expect(siguiente(seUnen)).not.toContain('"chequeo"');
      const seVan = elegir(amistosos(), CINCO, 1, 6);
      expect(leido(seVan)).toContain('cada uno sigue su rumbo');
      expect(seVan.estado.jugador.tripulacion).toBe(20);
      expect(leido(elegir(amistosos({ tripulacion: 40 }), CINCO, 1, 1))).toContain('cada uno sigue su rumbo');
    });
  });
});
