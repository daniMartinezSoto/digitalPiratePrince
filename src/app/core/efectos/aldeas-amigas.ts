import type { Estado } from '../estado/estado';
import type { Efecto } from '../tablas/efecto';

// ALDEAS AMIGAS (7-dic, idea del autor): al hacerte amigo de 3 aldeas distintas ganas +1 de fama, una vez por
// partida. Cuenta igual la amistad de la cacería (efecto "amigo_de_la_aldea") que la de convencer dos veces a
// los nativos para dormir (core/turno/descansar.ts).

export const ALDEAS_AMIGAS_PARA_FAMA = 3;
export const BANDERA_ALDEAS_AMIGAS = 'tres_aldeas_amigas';

/** Los efectos que tocan ahora por las aldeas amigas: la fama y su bandera la primera vez que se llega a 3; si no, nada. */
export function efectosPorAldeasAmigas(estado: Estado): Efecto[] {
  if (estado.mundo.banderas[BANDERA_ALDEAS_AMIGAS] !== undefined) return [];
  const amigas = estado.mundo.marcas.filter(m => m.tipo === 'aldea_amiga').length;
  if (amigas < ALDEAS_AMIGAS_PARA_FAMA) return [];
  return [
    { tipo: 'fama', cantidad: 1, motivoDelJuego: 'tres_aldeas_amigas' },
    { tipo: 'bandera', bandera: BANDERA_ALDEAS_AMIGAS },
  ];
}
