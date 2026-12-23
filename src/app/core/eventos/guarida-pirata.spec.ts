import { Dados } from '../dados/dados';
import { ponerTrampaOculta } from '../dados/trampa-oculta';
import type { Estado } from '../estado/estado';
import { mapaDeLaPartida, vasABordo } from '../mapa/donde-estas';
import { sonVecinas, vecinas } from '../mapa/hexagonos';
import { viajar } from '../viaje/viajar';
import { enMarAbierto } from '../mapa/citas';
import { casillaEn } from '../mapa/mapa';
import { casillaBloqueada, casillasMarcadas, rasgoEn, sitioActual } from '../mapa/sitio-actual';
import { crearPartida } from '../partida/crear-partida';
import { crearSeguidor } from '../seguidores/crear-seguidor';
import { esAgua } from '../turno/lugar';
import { cerrarCombateDelEvento, continuarEvento, elegirOpcion, empezarCombateDelEvento, hacerChequeo, lanzarEventos, tirarDadosDelEvento, vistaDelEvento, type ResultadoMotor } from './motor';

// GUARIDA PIRATA (E038, 18-dic). Entrar o no; 1d6 oculto: 1-2 hostil · 3 abandonada · 4-6 neutral. Hostil: 8+ de fama, te
// aceptan y un tesoro · 6-7, te aceptan · 4-5 (o con un pirata en el grupo), Ingenio · si no, 1d6: 1-3 arrestado · 4 huir con
// Fuerza o Ingenio · 5 huyes, pero una pelea · 6 te confunden y te aceptan. Que te acepten = guarida neutral para siempre; que
// te echen = bloqueada con una X. Abandonada: su tabla, y desaparece del mapa.
const base = crearPartida(1, 'Prueba').estado;
const mapa = mapaDeLaPartida(base);
const c = (x: { col: number; fila: number }) => ({ col: x.col, fila: x.fila });
const FIJA = { col: 18, fila: 2 }; // una guarida del mapa
const SELVA = c(mapa.casillas.find(x => x.terreno === 'jungla' && !x.rasgo)!);
const MAR = c(mapa.casillas.find(x => enMarAbierto(mapa, x))!);
const COSTA = c(mapa.casillas.find(x => x.terreno === 'costa' && !enMarAbierto(mapa, x))!);
const PUERTO = { col: 6, fila: 2 };

function en(donde: { col: number; fila: number }, cambios: Partial<Estado['jugador']> = {}): Estado {
  const aBordo = esAgua(casillaEn(mapa, donde.col, donde.fila)!.terreno);
  return {
    ...base,
    jugador: { ...base.jugador, sobrenombre: 'el_fuerte', fuerza: 3, ingenio: 3, vida: 18, oro: 50, fama: 0, inventario: [], seguidores: [], condiciones: [], ...cambios },
    mundo: { ...base.mundo, fase: 'comida', posicion: { ...donde }, marcas: [], ...(aBordo ? { posicionBarco: { ...donde } } : {}) },
  };
}
const vista = (r: ResultadoMotor) => vistaDelEvento(r.estado)!;
const leido = (r: ResultadoMotor) => [...vista(r).anteriores.map(a => a.texto), vista(r).texto].join(' | ');
function elegir(r: ResultadoMotor, i: number, fijados: number[] = []): ResultadoMotor {
  const dados = new Dados(7);
  ponerTrampaOculta(dados, fijados);
  return elegirOpcion(r.estado, i, dados);
}
const empezar = (e: Estado) => lanzarEventos(e, ['guarida_pirata'], new Dados(1));
/** Entrar, con el 1d6 oculto que dice de qué tipo es. */
const entrar = (e: Estado, tipo: number) => elegir(empezar(e), 0, [tipo]);
const tirar = (r: ResultadoMotor, dado: number, ocultos: number[] = []) => {
  const dados = new Dados(7);
  ponerTrampaOculta(dados, ocultos);
  return tirarDadosDelEvento(r.estado, dados, { resultadoTrucado: dado });
};
const seguir = (r: ResultadoMotor) => continuarEvento(r.estado, new Dados(7));
const esNeutral = (e: Estado) => expect(sitioActual(e)).toMatchObject({ lugar: 'guarida', aBordo: false });
function ganarPelea(r: ResultadoMotor): ResultadoMotor {
  const conEnemigos = tirarDadosDelEvento(r.estado, new Dados(1));
  const lucha = empezarCombateDelEvento(conEnemigos.estado, new Dados(1)).estado;
  const combate = lucha.mundo.combate!;
  return cerrarCombateDelEvento({ ...lucha, mundo: { ...lucha.mundo, combate: { ...combate, resultado: 'victoria', enemigos: combate.enemigos.map(x => ({ ...x, resistencia: 0 })) } } }, new Dados(5));
}

describe('guarida pirata (E038)', () => {
  it('no entrar: la del mapa sigue ahí; la de un evento al azar se olvida. Ninguna deja marcas', () => {
    const fija = elegir(empezar(en(FIJA)), 1);
    expect(leido(fija)).toContain('no se va a mover de aquí');
    expect(sitioActual(fija.estado).guaridaSinExplorar).toBe(true);
    const azar = elegir(empezar(en(SELVA)), 1);
    expect(leido(azar)).toContain('ya no sabrías decir');
    expect(azar.estado.mundo.marcas).toEqual([]);
  });

  it('el texto de la entrada cambia en el mar', () => {
    expect(leido(empezar(en(SELVA)))).toContain('la maleza espesa');
    expect(leido(empezar(en(MAR)))).toContain('en mitad del mar');
  });

  it('1-2 hostil · 3 abandonada · 4-6 neutral', () => {
    for (const d of [1, 2]) expect(leido(entrar(en(SELVA), d))).toContain('no muy amistosos');
    expect(leido(entrar(en(SELVA), 3))).toContain('abandonada');
    for (const d of [4, 5, 6]) esNeutral(entrar(en(SELVA), d).estado);
  });

  describe('neutral: guarida para siempre', () => {
    it('en tierra, en la misma casilla (del mapa o no)', () => {
      for (const donde of [FIJA, SELVA]) {
        const { estado } = entrar(en(donde), 5);
        esNeutral(estado);
        expect(estado.mundo.posicion).toEqual(donde);
      }
    });

    it('en mar abierto: la casilla pasa a ser tierra, tú dentro y a pie, y el barco pegado', () => {
      const { estado } = entrar(en(MAR), 5);
      esNeutral(estado);
      expect(estado.mundo.posicion).toEqual(MAR);
      expect(vasABordo(estado)).toBe(false);
      expect(sonVecinas(estado.mundo.posicionBarco, MAR)).toBe(true);
      expect(esAgua(casillaEn(mapaDeLaPartida(estado), estado.mundo.posicionBarco.col, estado.mundo.posicionBarco.fila)!.terreno)).toBe(true);
      expect(casillaEn(mapaDeLaPartida(estado), MAR.col, MAR.fila)!.terreno).toBe('jungla');
    });

    it('cerca de la costa no se cierra el paso: si hay mar abierto al lado, el islote surge ahí y el barco no se mueve', () => {
      const cerca = mapa.casillas.filter(x => esAgua(x.terreno) && !enMarAbierto(mapa, x));
      for (const x of cerca) {
        const { estado } = entrar(en(c(x)), 5);
        esNeutral(estado);
        expect(sonVecinas(estado.mundo.posicion, estado.mundo.posicionBarco)).toBe(true);
        if (!(estado.mundo.posicion.col === x.col && estado.mundo.posicion.fila === x.fila)) expect(enMarAbierto(mapa, estado.mundo.posicion)).toBe(true);
      }
      expect(cerca).toContainEqual(expect.objectContaining(COSTA));
    });

    it('en un puerto o una aldea no los sustituye: queda en la casilla libre más cercana', () => {
      const { estado } = entrar(en(PUERTO), 5);
      esNeutral(estado);
      expect(rasgoEn(estado, PUERTO)).toBe('puerto');
    });
  });

  describe('hostil, según tu fama', () => {
    it('8 o más: te aceptan y te regalan un tesoro', () => {
      const r = entrar(en(SELVA, { fama: 8 }), 1);
      esNeutral(r.estado);
      expect(seguir(r).estado.mundo.pilaEventos.at(-1)!.evento).toBe('tesoro');
    });

    it('6 o 7: te aceptan', () => {
      for (const fama of [6, 7]) esNeutral(entrar(en(SELVA, { fama }), 1).estado);
    });

    it('4 o 5: chequeo de Ingenio; superado, te aceptan; fallado, la tabla', () => {
      for (const fama of [4, 5]) {
        const r = entrar(en(SELVA, { fama }), 1);
        expect(vista(r).modo).toBe('chequeo');
        esNeutral(hacerChequeo(r.estado, new Dados(1), { dadoTrucado: 1 }).estado);
        expect(vista(hacerChequeo(r.estado, new Dados(1), { dadoTrucado: 6 }))).toMatchObject({ modo: 'tirada', tirada: { boton: '¿Qué harán contigo?' } });
      }
    });

    it('menos de 4: la tabla; pero con un pirata en el grupo (experto o anciano), el chequeo, con su nombre', () => {
      expect(vista(entrar(en(SELVA, { fama: 3 }), 1)).modo).toBe('tirada');
      for (const tipo of ['pirata_experto', 'pirata_anciano']) {
        const viejo = crearSeguidor(tipo, [], new Dados(2));
        const r = entrar(en(SELVA, { fama: 0, seguidores: [viejo] }), 1);
        expect(vista(r).modo).toBe('chequeo');
        expect(leido(r)).toContain(viejo.nombre);
      }
    });

    it('te reconocen: frase según el sobrenombre', () => {
      expect(leido(entrar(en(SELVA), 1))).toContain('miran tus brazos');
    });
  });

  describe('la tabla de los hostiles', () => {
    const tabla = (donde = SELVA, cambios: Partial<Estado['jugador']> = {}) => entrar(en(donde, cambios), 1);
    const conEquis = (e: Estado, donde: { col: number; fila: number }) => {
      expect(casillaBloqueada(e, donde)).toBe(true);
      expect(casillasMarcadas(e)).toMatchObject({ bloqueadas: [], ofendidas: [donde] });
    };

    it('1-3: arrestado (entregado por los piratas), y allí no vuelves', () => {
      for (const d of [1, 2, 3]) {
        const r = seguir(tirar(tabla(), d));
        expect(leido(r)).toContain('Los piratas han echado cuentas');
        conEquis(r.estado, SELVA);
      }
    });

    it('4: Fuerza o Ingenio; superado, huyes (y la pelea del 5); fallado, arrestado', () => {
      for (const i of [0, 1]) {
        const libre = seguir(elegir(tirar(tabla(), 4), i, [1]));
        expect(libre.estado.mundo.pilaEventos.map(m => m.evento)).toEqual(['guarida_pirata', 'piratas_hostiles']);
        expect(seguir(elegir(tirar(tabla(), 4), i, [6])).estado.mundo.prision).toBeDefined();
      }
    });

    it('5: huyes, pero te toca pelear; después, la X, y tú fuera', () => {
      for (const donde of [SELVA, FIJA]) {
        let r = ganarPelea(seguir(tirar(tabla(donde), 5)));
        while (!leido(r).includes('no quieren volver a verte')) r = seguir(r);
        conEquis(r.estado, donde);
        expect(sonVecinas(r.estado.mundo.posicion, donde)).toBe(true);
      }
    });

    it('6: te confunden con uno de los suyos y te aceptan', () => {
      esNeutral(tirar(tabla(), 6).estado);
    });

    it('en el mar no se bloquea nada: vuelves a tu barco', () => {
      let r = ganarPelea(seguir(tirar(tabla(MAR), 5)));
      while (!leido(r).includes('Vuelves a tu barco')) r = seguir(r);
      expect(r.estado.mundo.marcas).toEqual([]);
      expect(r.estado.mundo.posicion).toEqual(MAR);
    });

    it('en un puerto nunca se bloquea el puerto', () => {
      expect(casillaBloqueada(seguir(tirar(tabla(PUERTO), 1)).estado, PUERTO)).toBe(false);
    });
  });

  describe('abandonada', () => {
    it('desaparece del mapa', () => {
      const r = entrar(en(FIJA), 3);
      expect(rasgoEn(r.estado, FIJA)).toBeUndefined();
      expect(casillaBloqueada(r.estado, FIJA)).toBe(false);
    });

    it('1 nido · 2 mercado o subasta · 3 muchacha · 4 ídolo · 5 cofre · 6 ritual (los que faltan, pendientes)', () => {
      const r = entrar(en(SELVA), 3);
      expect(seguir(tirar(r, 1)).pendientes).toEqual(['nido']);
      expect(leido(seguir(tirar(r, 2, [1])))).toContain('han convertido la vieja guarida en su mercado');
      expect(leido(seguir(tirar(r, 2, [4])))).toContain('entre ratas y antorchas');
      expect(seguir(tirar(r, 3)).pendientes).toEqual(['muchacha_perdida']);
      expect(elegir(tirar(r, 4), 0).estado.jugador.inventario.map(o => o.id)).toEqual(['idolo_dorado']);
      expect(seguir(tirar(r, 5)).estado.mundo.pilaEventos.at(-1)!.evento).toBe('cofre');
      expect(leido(seguir(tirar(r, 6)))).toContain('En lo más hondo de la cueva');
    });
  });

  describe('una guarida que ya es neutral no se pierde', () => {
    const mia = entrar(en(SELVA), 5).estado;
    const otraVez: Estado = { ...mia, mundo: { ...mia.mundo, pilaEventos: [], fase: 'accion' } };

    it('al volver a ella no sale otra guarida de la lista del terreno', () => {
      const vecina = vecinas(mapa, SELVA).find(x => !esAgua(casillaEn(mapa, x.col, x.fila)!.terreno))!;
      const fuera: Estado = { ...otraVez, mundo: { ...otraVez.mundo, posicion: c(vecina) } };
      let otros = 0;
      for (let semilla = 1; semilla <= 600; semilla++) {
        const { eventos } = viajar(fuera, SELVA, new Dados(semilla));
        expect(eventos).not.toContain('guarida_pirata');
        otros += eventos.length;
      }
      expect(otros).toBeGreaterThan(100); // los demás eventos del terreno siguen saliendo
    });

    it('si aun así te llevan a otra desde allí, la tuya no cambia', () => {
      for (const [tipo, dado] of [[1, 1], [3, 5], [5, 0]]) {
        let r = entrar(otraVez, tipo);
        if (dado) r = seguir(tirar(r, dado));
        expect(casillaBloqueada(r.estado, SELVA)).toBe(false);
        expect(r.estado.mundo.marcas.some(m => m.tipo === 'guarida_neutral' && m.col === SELVA.col && m.fila === SELVA.fila)).toBe(true);
        expect(rasgoEn(r.estado, SELVA)).toBe('guarida_pirata');
      }
    });
  });

  it('el explorador (E051, 4) no te saca de unas ruinas o de un islote: allí te lleva a una cueva', () => {
    const debajo = (evento: string): Estado => ({ ...en(SELVA), mundo: { ...en(SELVA).mundo, pilaEventos: [{ evento, paso: 'inicio', lectura: null, siguiente: { tipo: 'fin' } }, { evento: 'explorador', paso: 'descubrimientos', lectura: null, siguiente: null }] } });
    const adonde = (e: Estado) => seguir(tirarDadosDelEvento(e, new Dados(1), { resultadoTrucado: 4 })).estado.mundo.pilaEventos.at(-1)!.evento;
    expect(adonde(debajo('ruinas'))).toBe('cueva');
    expect(adonde(debajo('islote'))).toBe('cueva');
    expect(adonde(debajo('tierra'))).toBe('guarida_pirata');
  });

  it('la ciudad pirata (registrar ruinas 6-7): neutral directamente, en lugar de las ruinas', () => {
    const ruinas = c(mapa.casillas.find(x => x.rasgo === 'ruinas')!);
    const { estado } = lanzarEventos(en(ruinas), ['ciudad_pirata'], new Dados(1));
    esNeutral(estado);
    expect(rasgoEn(estado, ruinas)).toBe('guarida_pirata');
  });
});
