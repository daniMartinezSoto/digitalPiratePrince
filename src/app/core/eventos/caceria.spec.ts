import { Dados } from '../dados/dados';
import { ponerTrampaOculta } from '../dados/trampa-oculta';
import type { Estado } from '../estado/estado';
import type { Marca } from '../estado/mundo';
import { crearPartida } from '../partida/crear-partida';
import { BANDERA_ALDEAS_AMIGAS } from '../efectos/aldeas-amigas';
import { cerrarCombateDelEvento, elegirOpcion, empezarCombateDelEvento, lanzarEventos, vistaDelEvento, type ResultadoMotor } from './motor';

// CACERÍA (buscar información en una aldea, 10-11; decidido por el autor el 7-dic):
//   Primera fila = combate contra el jaguar (con huida); si ganas, bodega llena y la aldea te hace su amigo.
//   Desde atrás = 1d6 a la vista: 1-2 el jaguar se revuelve (el mismo combate) · 3-6 +2 comida. Declinar = nada.
//   Con 3 aldeas amigas, +1 fama una vez por partida.

const PRIMERA_FILA = 0;
const DESDE_ATRAS = 1;
const DECLINAR = 2;

function enLaAldea(marcas: Marca[] = []): Estado {
  const { estado } = crearPartida(1, 'Prueba');
  return {
    ...estado,
    jugador: { ...estado.jugador, comida: 3, fama: 0, seguidores: [], inventario: [], condiciones: [] },
    mundo: { ...estado.mundo, fase: 'accion', marcas, banderas: {} },
  };
}

const lanzar = (e: Estado) => lanzarEventos(e, ['caceria'], new Dados(1));
const vista = (r: ResultadoMotor) => vistaDelEvento(r.estado)!;

function elegirConDado(r: ResultadoMotor, opcion: number, dado: number): ResultadoMotor {
  const dados = new Dados(1);
  ponerTrampaOculta(dados, dado);
  return elegirOpcion(r.estado, opcion, dados);
}

/** Empieza el combate del jaguar y lo gana. */
function ganarAlJaguar(r: ResultadoMotor): ResultadoMotor {
  const enCombate = empezarCombateDelEvento(r.estado, new Dados(1)).estado;
  const combate = enCombate.mundo.combate!;
  const ganado: Estado = {
    ...enCombate,
    mundo: { ...enCombate.mundo, combate: { ...combate, resultado: 'victoria', enemigos: combate.enemigos.map(e => ({ ...e, resistencia: 0 })) } },
  };
  return cerrarCombateDelEvento(ganado, new Dados(1));
}

const amigaAqui = (e: Estado) => e.mundo.marcas.some(m => m.tipo === 'aldea_amiga' && m.col === e.mundo.posicion.col && m.fila === e.mundo.posicion.fila);

describe('cacería', () => {
  it('avisa del riesgo y da tres opciones', () => {
    const v = vista(lanzar(enLaAldea()));
    expect(v.texto).toContain('herido a dos');
    expect(v.opciones!.map(o => o.texto)).toEqual([
      'Unirte en primera fila (te enfrentarás al jaguar)',
      'Acompañarlos desde atrás (menos riesgo, menos premio)',
      'Declinar con cortesía',
    ]);
  });

  it('en primera fila toca el jaguar; si ganas, la bodega se llena y la aldea te hace su amigo', () => {
    const r = elegirOpcion(lanzar(enLaAldea()).estado, PRIMERA_FILA, new Dados(1));
    expect(vista(r).modo).toBe('combate');
    const ganado = ganarAlJaguar(r);
    expect(ganado.estado.jugador.comida).toBe(20);
    expect(amigaAqui(ganado.estado)).toBe(true);
    expect(ganado.cambios).toContainEqual({ tipo: 'aldea_amiga' });
    expect(ganado.estado.jugador.fama).toBe(0);
  });

  it('desde atrás: con 3-6, +2 de comida sin pelear', () => {
    const r = elegirConDado(lanzar(enLaAldea()), DESDE_ATRAS, 4);
    expect(r.estado.jugador.comida).toBe(5);
    expect(amigaAqui(r.estado)).toBe(false);
  });

  it('desde atrás: con 1-2, el jaguar se revuelve y es el mismo combate (y el mismo premio)', () => {
    const r = elegirConDado(lanzar(enLaAldea()), DESDE_ATRAS, 2);
    expect(vista(r).modo).toBe('combate');
    expect(amigaAqui(ganarAlJaguar(r).estado)).toBe(true);
  });

  it('declinar no cambia nada', () => {
    const e = enLaAldea();
    const r = elegirOpcion(lanzar(e).estado, DECLINAR, new Dados(1));
    expect(r.estado.jugador.comida).toBe(3);
    expect(r.estado.mundo.marcas).toEqual([]);
  });

  it('con la tercera aldea amiga, +1 de fama con su motivo, solo una vez por partida', () => {
    const otras: Marca[] = [{ col: 0, fila: 0, tipo: 'aldea_amiga' }, { col: 1, fila: 0, tipo: 'aldea_amiga' }];
    const ganado = ganarAlJaguar(elegirOpcion(lanzar(enLaAldea(otras)).estado, PRIMERA_FILA, new Dados(1)));
    expect(ganado.estado.jugador.fama).toBe(1);
    expect(ganado.estado.mundo.banderas[BANDERA_ALDEAS_AMIGAS]).toBe(true);
    expect(ganado.cambios).toContainEqual(expect.objectContaining({ tipo: 'recurso', recurso: 'fama', motivo: 'tres_aldeas_amigas' }));

    const cuarta: Marca[] = [...otras, { col: 2, fila: 0, tipo: 'aldea_amiga' }];
    const conBandera = { ...enLaAldea(cuarta), mundo: { ...enLaAldea(cuarta).mundo, banderas: { [BANDERA_ALDEAS_AMIGAS]: true } } };
    expect(ganarAlJaguar(elegirOpcion(lanzar(conBandera).estado, PRIMERA_FILA, new Dados(1))).estado.jugador.fama).toBe(0);
  });
});
