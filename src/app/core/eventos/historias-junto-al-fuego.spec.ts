import { accionesDisponibles } from '../acciones/acciones-disponibles';
import { Dados } from '../dados/dados';
import type { Estado } from '../estado/estado';
import type { Marca } from '../estado/mundo';
import { casillasParaLugarNuevo } from '../mapa/citas';
import { casillaInicialDelBarco, mapaDeLaPartida } from '../mapa/donde-estas';
import { distancia } from '../mapa/hexagonos';
import { casillaEn } from '../mapa/mapa';
import { rasgoEn, sitioActual } from '../mapa/sitio-actual';
import { crearPartida } from '../partida/crear-partida';
import { esAgua } from '../turno/lugar';
import { lanzarEventos } from './motor';

// HISTORIAS JUNTO AL FUEGO (buscar información en una aldea, 8; decidido por el autor el 7-dic): unas ruinas de
// verdad en una casilla de tierra LIBRE a 2-4 casillas (sin rasgo, sin citas, sin bloquear), que se registran con
// su acción. Sin sitio: los ancianos se pierden en sus recuerdos.

function enUnaAldea(marcas: Marca[] = []): Estado {
  const { estado } = crearPartida(1, 'Prueba');
  const mapa = mapaDeLaPartida(estado);
  const aldea = mapa.casillas.find(c => rasgoEn(estado, c) === 'aldea')!;
  return {
    ...estado,
    jugador: { ...estado.jugador, seguidores: [], inventario: [], condiciones: [] },
    mundo: { ...estado.mundo, fase: 'accion', marcas, banderas: {}, posicion: { col: aldea.col, fila: aldea.fila }, posicionBarco: casillaInicialDelBarco(mapa)! },
  };
}

const ruinasNuevas = (antes: Estado, despues: Estado) =>
  despues.mundo.marcas.filter(m => m.tipo === 'rasgo_cambiado' && m.rasgo === 'ruinas' && !antes.mundo.marcas.includes(m));

describe('historias junto al fuego', () => {
  it('aparecen unas ruinas en una casilla de tierra libre a 2-4 casillas, y se dice dónde', () => {
    for (let semilla = 1; semilla <= 20; semilla++) {
      const e = enUnaAldea();
      const r = lanzarEventos(e, ['historias_junto_al_fuego'], new Dados(semilla));
      const [ruinas] = ruinasNuevas(e, r.estado);
      const d = distancia(ruinas, e.mundo.posicion);
      expect(d).toBeGreaterThanOrEqual(2);
      expect(d).toBeLessThanOrEqual(4);
      expect(esAgua(casillaEn(mapaDeLaPartida(e), ruinas.col, ruinas.fila)!.terreno)).toBe(false);
      expect(rasgoEn(e, ruinas)).toBeUndefined();
      expect(r.cambios).toContainEqual(expect.objectContaining({ tipo: 'lugar_revelado', rasgo: 'ruinas', col: ruinas.col, fila: ruinas.fila, distancia: d }));
    }
  });

  it('nunca encima de una cita (marca de evento) ni de otro rasgo', () => {
    const e = enUnaAldea();
    const libres = casillasParaLugarNuevo(e, [2, 4]);
    // Tapamos todas menos una con citas: las ruinas tienen que caer en la que queda.
    const tapadas: Marca[] = libres.slice(1).map(c => ({ col: c.col, fila: c.fila, tipo: 'evento', evento: 'cofre' }));
    const conCitas = enUnaAldea(tapadas);
    const [ruinas] = ruinasNuevas(conCitas, lanzarEventos(conCitas, ['historias_junto_al_fuego'], new Dados(3)).estado);
    expect({ col: ruinas.col, fila: ruinas.fila }).toEqual(libres[0]);
  });

  it('sin ninguna casilla libre: no aparece nada y los ancianos se pierden en sus recuerdos', () => {
    const e = enUnaAldea();
    const tapadas: Marca[] = casillasParaLugarNuevo(e, [2, 4]).map(c => ({ col: c.col, fila: c.fila, tipo: 'evento', evento: 'cofre' }));
    const sinSitio = enUnaAldea(tapadas);
    const r = lanzarEventos(sinSitio, ['historias_junto_al_fuego'], new Dados(1));
    expect(ruinasNuevas(sinSitio, r.estado)).toEqual([]);
    expect(r.cambios).toContainEqual({ tipo: 'lugar_sin_sitio' });
  });

  it('al llegar a las ruinas se pueden registrar con su acción', () => {
    const e = enUnaAldea();
    const r = lanzarEventos(e, ['historias_junto_al_fuego'], new Dados(1));
    const [ruinas] = ruinasNuevas(e, r.estado);
    const alli: Estado = { ...r.estado, mundo: { ...r.estado.mundo, pilaEventos: [], posicion: { col: ruinas.col, fila: ruinas.fila } } };
    expect(accionesDisponibles(alli, sitioActual(alli)).find(a => a.accion === 'registrar_ruinas')).toMatchObject({ disponible: true });
  });
});
