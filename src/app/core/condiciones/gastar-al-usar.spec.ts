import type { Sitio } from '../acciones/accion';
import { solicitarAudiencia } from '../acciones/audiencia';
import { buscarInformacion } from '../acciones/buscar-informacion';
import { Dados } from '../dados/dados';
import type { Estado } from '../estado/estado';
import type { Jugador } from '../estado/jugador';
import { crearPartida } from '../partida/crear-partida';
import { efectosDeGastarAlUsar } from './gastar-al-usar';

// CONDICIONES QUE SE GASTAN AL USARLAS (11-dic): "Conoces sus costumbres" (ritual, E054) da +1 la próxima vez que
// buscas información o solicitas audiencia en una aldea, y se quita al usarlo.

const EN_ALDEA: Sitio = { lugar: 'aldea', hex: { col: 10, fila: 10 } };
const EN_PUERTO: Sitio = { lugar: 'puerto', hex: { col: 6, fila: 2 } };

function estadoCon(cambios: Partial<Jugador> = {}): Estado {
  const { estado } = crearPartida(1, 'Prueba');
  return { ...estado, jugador: { ...estado.jugador, sobrenombre: 'el_fuerte', inventario: [], seguidores: [], ...cambios }, mundo: { ...estado.mundo, fase: 'accion' } };
}
const COSTUMBRES = { id: 'costumbres_nativas' };
const ids = (e: Estado) => e.jugador.condiciones.map(c => c.id);

describe('condiciones que se gastan al usarlas', () => {
  it('solo cuentan las que dan bonificador a esa tirada', () => {
    const j = estadoCon({ condiciones: [COSTUMBRES, { id: 'escorbuto' }] }).jugador;
    expect(efectosDeGastarAlUsar(j, 'buscar_info_aldea')).toEqual([{ tipo: 'quitar_condicion', condicion: 'costumbres_nativas' }]);
    expect(efectosDeGastarAlUsar(j, 'audiencia_aldea')).toEqual([{ tipo: 'quitar_condicion', condicion: 'costumbres_nativas' }]);
    expect(efectosDeGastarAlUsar(j, 'buscar_info_puerto')).toEqual([]);
  });

  it('buscar información en una aldea: +1 y se gasta', () => {
    const r = buscarInformacion(estadoCon({ condiciones: [COSTUMBRES] }), EN_ALDEA, 0, new Dados(5));
    const sin = buscarInformacion(estadoCon(), EN_ALDEA, 0, new Dados(5));
    expect(r.tirada!.modificador - sin.tirada!.modificador).toBe(1);
    expect(ids(r.estado)).not.toContain('costumbres_nativas');
    expect(r.cambios).toContainEqual({ tipo: 'condicion_quitada', condicion: 'costumbres_nativas' });
  });

  it('solicitar audiencia en una aldea: +1 y se gasta', () => {
    const r = solicitarAudiencia(estadoCon({ condiciones: [COSTUMBRES] }), EN_ALDEA, new Dados(5));
    const sin = solicitarAudiencia(estadoCon(), EN_ALDEA, new Dados(5));
    expect(r.tirada!.modificador - sin.tirada!.modificador).toBe(1);
    expect(ids(r.estado)).not.toContain('costumbres_nativas');
  });

  it('en un puerto no cuenta, así que no se gasta', () => {
    const r = buscarInformacion(estadoCon({ condiciones: [COSTUMBRES] }), EN_PUERTO, 0, new Dados(5));
    expect(ids(r.estado)).toContain('costumbres_nativas');
  });
});
