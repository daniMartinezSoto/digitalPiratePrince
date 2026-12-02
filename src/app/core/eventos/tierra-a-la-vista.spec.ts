import { Dados } from '../dados/dados';
import { ponerTrampaOculta, quitarTrampaOculta } from '../dados/trampa-oculta';
import type { Estado } from '../estado/estado';
import { enMarAbierto, nombreDePuertoNuevo } from '../mapa/citas';
import { mapaDeLaPartida } from '../mapa/donde-estas';
import { distancia, vecinas } from '../mapa/hexagonos';
import { casillaEn, type Coordenada } from '../mapa/mapa';
import { mapaActual, rasgoEn, sitioEn } from '../mapa/sitio-actual';
import { crearPartida } from '../partida/crear-partida';
import { obtenerListaEventos } from '../tablas/listas-eventos/cargar-listas-eventos';
import { esAgua } from '../turno/lugar';
import type { Evento } from './evento';
import { continuarEvento, lanzarEventos, type ResultadoMotor } from './motor';
import { eventoYaOcurrido, sinEventosYaOcurridos, vecesDelEvento } from './una-vez';
import { validarEventos } from './validar-evento';

// TIERRA A LA VISTA (E028), reinterpretado por el autor el 1-dic:
//   - Solo en alta mar y como mucho 3 veces por partida ("maxVeces").
//   - Surge una isla nueva en una casilla de mar abierto vecina (nunca pegada a la costa) y el barco se queda
//     donde está. La isla cambia el mapa para siempre: jungla con un rasgo de verdad (se puede visitar).
//   - Qué hay (2d6 oculto): 2-3 puerto (con nombre) · 4 monasterio · 5 guarida pirata · 6-7 naufragio ·
//     8-9 ruinas · 10-12 aldea. Si no hay sitio, un espejismo.

/** Una casilla de mar con al menos una vecina en mar abierto (donde puede surgir la isla). */
function enAltaMar(): Estado {
  const { estado } = crearPartida(1, 'Prueba');
  const mapa = mapaDeLaPartida(estado);
  const c = mapa.casillas.find(x => esAgua(x.terreno) && vecinas(mapa, x).filter(v => enMarAbierto(mapa, v)).length >= 2)!;
  const donde = { col: c.col, fila: c.fila };
  return { ...estado, jugador: { ...estado.jugador, condiciones: [] }, mundo: { ...estado.mundo, fase: 'accion', posicion: donde, posicionBarco: donde, marcas: [], banderas: {} } };
}

function tierra(e: Estado, dado: number, semilla = 1): ResultadoMotor {
  const dados = new Dados(semilla);
  ponerTrampaOculta(dados, [dado]);
  let r = lanzarEventos(e, ['tierra'], dados);
  quitarTrampaOculta(dados);
  // Hasta el final ("Continuar"), para poder lanzar otro después.
  const cambios = [...r.cambios];
  for (let i = 0; i < 5 && !r.terminado; i++) {
    r = continuarEvento(r.estado, dados);
    cambios.push(...r.cambios);
  }
  return { ...r, cambios };
}

const islas = (e: Estado) => e.mundo.marcas.filter(m => m.tipo === 'rasgo_cambiado');

describe('tierra a la vista (E028)', () => {
  it.each([
    [2, 'puerto'],
    [4, 'monasterio'],
    [5, 'guarida_pirata'],
    [7, 'naufragio'],
    [9, 'ruinas'],
    [12, 'aldea'],
  ] as const)('2d6 = %i: surge una isla con %s en una casilla vecina de mar abierto; el barco no se mueve', (dado, rasgo) => {
    const e = enAltaMar();
    const r = tierra(e, dado);
    const [isla] = islas(r.estado);
    expect(isla).toMatchObject({ tipo: 'rasgo_cambiado', rasgo, terreno: 'jungla' });
    expect(distancia(isla, e.mundo.posicion)).toBe(1);
    expect(enMarAbierto(mapaDeLaPartida(e), isla)).toBe(true);
    expect(r.estado.mundo.posicion).toEqual(e.mundo.posicion);
    expect(rasgoEn(r.estado, isla)).toBe(rasgo);
    expect(casillaEn(mapaDeLaPartida(r.estado), isla.col, isla.fila)!.terreno).toBe('jungla');
    expect(r.cambios).toContainEqual(expect.objectContaining({ tipo: 'isla_creada', rasgo, col: isla.col, fila: isla.fila }));
  });

  it('la isla se puede visitar como un sitio más: a pie en ella eres un puerto, una aldea o un monasterio', () => {
    for (const [dado, lugar] of [[2, 'puerto'], [12, 'aldea'], [4, 'monasterio']] as const) {
      const r = tierra(enAltaMar(), dado);
      expect(sitioEn(r.estado, islas(r.estado)[0], false).lugar).toBe(lugar);
    }
  });

  it('los puertos nuevos llevan nombre, uno distinto cada vez, y el mapa lo enseña', () => {
    const uno = tierra(enAltaMar(), 3);
    const primero = islas(uno.estado)[0];
    expect(primero.nombre).toBeDefined();
    expect(mapaActual(uno.estado).casillas.find(c => c.col === primero.col && c.fila === primero.fila)?.nombre).toBe(primero.nombre);
    // El siguiente puerto nuevo ya no puede llamarse igual.
    expect(nombreDePuertoNuevo(uno.estado)).not.toBe(primero.nombre);
    expect(nombreDePuertoNuevo(enAltaMar())).toBe(primero.nombre);
  });

  it('como mucho 3 veces por partida: después deja de salir (también en la lista de alta mar)', () => {
    let e = enAltaMar();
    for (let i = 1; i <= 3; i++) {
      e = tierra(e, 7, i).estado;
      expect(vecesDelEvento(e, 'tierra')).toBe(i);
    }
    expect(eventoYaOcurrido(e, 'tierra')).toBe(true);
    expect(sinEventosYaOcurridos(obtenerListaEventos('alta_mar'), e).eventos.some(x => x.evento === 'tierra')).toBe(false);
    expect(lanzarEventos(e, ['tierra'], new Dados(1)).estado.mundo.pilaEventos).toEqual([]);
  });

  it('sin sitio (pegado a la costa): un espejismo, el mapa no cambia', () => {
    const { estado } = crearPartida(1, 'Prueba');
    const mapa = mapaDeLaPartida(estado);
    const c = mapa.casillas.find(x => esAgua(x.terreno) && !vecinas(mapa, x).some(v => enMarAbierto(mapa, v)))!;
    const donde: Coordenada = { col: c.col, fila: c.fila };
    const e: Estado = { ...estado, mundo: { ...estado.mundo, fase: 'accion', posicion: donde, posicionBarco: donde, marcas: [], banderas: {} } };
    const r = tierra(e, 7);
    expect(islas(r.estado)).toEqual([]);
    expect(r.cambios).toContainEqual({ tipo: 'isla_sin_sitio' });
  });

  it('ya no sale en la costa: solo en alta mar', () => {
    expect(obtenerListaEventos('costa').eventos.some(x => x.evento === 'tierra')).toBe(false);
    expect(obtenerListaEventos('alta_mar').eventos.some(x => x.evento === 'tierra')).toBe(true);
  });

  it('el revisor: "maxVeces" de 2 o más y sin "unaVez"; "crear_isla" con uno de los seis rasgos', () => {
    const evento = (extra: object, efecto: object = { tipo: 'bandera', bandera: 'x' }) =>
      [{ id: 'prueba', titulo: 'Prueba', ...extra, pasos: { inicio: { texto: 'x', efectos: [efecto] } } }] as unknown as Evento[];
    expect(validarEventos(evento({ maxVeces: 3 }))).toEqual([]);
    expect(validarEventos(evento({ maxVeces: 1 })).join(' ')).toMatch(/maxVeces/);
    expect(validarEventos(evento({ maxVeces: 3, unaVez: true })).join(' ')).toMatch(/no van juntos/);
    expect(validarEventos(evento({}, { tipo: 'crear_isla', rasgo: 'aldea' }))).toEqual([]);
    expect(validarEventos(evento({}, { tipo: 'crear_isla', rasgo: 'casilla_rara' })).join(' ')).toMatch(/crear_isla/);
  });
});
