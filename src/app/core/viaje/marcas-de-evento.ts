import type { Dados } from '../dados/dados';
import { aplicarEfectos } from '../efectos/aplicar-efectos';
import type { Cambio } from '../efectos/cambio';
import type { Estado } from '../estado/estado';
import { mismaCasilla } from '../mapa/hexagonos';
import type { Coordenada } from '../mapa/mapa';
import type { Efecto } from '../tablas/efecto';

// MARCAS DE EVENTO AL ENTRAR (viajar y desembarcar): cada marca de tipo "evento" de esa casilla lanza su
// evento y DESAPARECE; si iba unida a una condición (el mensaje de la botella, E035), la condición se quita.
// Lo usará también el mapa misterioso (E024: al entrar en la X, salta lo que señala y la X se va).
// No toca el estado que recibe.

export interface ResultadoMarcasDeEvento {
  estado: Estado;
  eventos: string[];
  cambios: Cambio[];
}

export function saltarMarcasDeEvento(estado: Estado, casilla: Coordenada, dados: Dados): ResultadoMarcasDeEvento {
  const aqui = estado.mundo.marcas.filter(m => m.tipo === 'evento' && m.evento !== undefined && mismaCasilla(m, casilla));
  if (aqui.length === 0) return { estado, eventos: [], cambios: [] };

  const sinEllas: Estado = { ...estado, mundo: { ...estado.mundo, marcas: estado.mundo.marcas.filter(m => !aqui.includes(m)) } };
  const quitar: Efecto[] = aqui.flatMap(m => (m.condicion !== undefined ? [{ tipo: 'quitar_condicion', condicion: m.condicion } as Efecto] : []));
  const aplicado = quitar.length > 0 ? aplicarEfectos(sinEllas, quitar, dados) : { estado: sinEllas, cambios: [] };
  return { estado: aplicado.estado, eventos: aqui.map(m => m.evento!), cambios: aplicado.cambios };
}
