import type { FinPartida } from '../estado/fin-partida';
import type { TipoRecurso } from '../tablas/efecto';
import type { Rumbo } from '../mapa/hexagonos';
import type { RasgoDelMapa } from '../mapa/mapa';

// Por qué cambia un recurso, cuando no es por el efecto en sí:
//   contable:       el contable gana 1d6 de oro más cada vez que gana oro.
//   objeto_magico:  +1 de fama al conseguir un objeto mágico.
//   objeto_famoso:  la fama de un objeto que la da mientras lo llevas (el loro): se gana y se pierde con él.
// Por qué ha cambiado un recurso, cuando lo decide el propio juego (no un texto del contenido):
//   contable: +1d6 al ganar oro · objeto_magico: +1 de fama por conseguir uno · objeto_famoso: la fama que da
//   mientras lo llevas (el loro) · tesoro_enterrado: +1 de fama por enterrar · campeon_de_pulsos: +1 de fama.
export type MotivoDeRecurso = 'contable' | 'objeto_magico' | 'objeto_famoso' | 'tesoro_enterrado' | 'campeon_de_pulsos' | 'tres_aldeas_amigas';

/**
 * Un cambio REAL que ha hecho aplicarEfectos: el "chivato" para avisar al jugador.
 * Son datos, no mensajes: la interfaz decide cómo contarlo ("+2 tripulación", un icono...).
 * Cuentan lo que pasó de verdad: si el efecto era +5 de tripulación pero solo cabían 2,
 * el cambio dice de 38 a 40.
 */
export type Cambio =
  // Un recurso o característica del jugador. motivo: por qué, si no es el efecto en sí.
  // porque: el "motivo" del efecto (el texto del contenido: "Por derrotar a la criatura de tu barco").
  // objeto: el objeto del que viene (motivo objeto_magico u objeto_famoso), para decir cuál.
  | { tipo: 'recurso'; recurso: TipoRecurso; antes: number; despues: number; motivo?: MotivoDeRecurso; porque?: string; objeto?: string }
  // La resistencia (vida) de un seguidor.
  | { tipo: 'resistencia_seguidor'; seguidor: string; antes: number; despues: number }
  // nombre: el del seguidor que se va (muere, se marcha o se despide). Va en el propio cambio porque, una vez
  // fuera del grupo, la partida ya no lo recuerda y la ventana del evento no tendría de dónde sacarlo.
  | { tipo: 'seguidor_muerto'; seguidor: string; nombre?: string }
  // Un seguidor se va por su cuenta (hambre). No es lo mismo que morir.
  // motivo carisma_perdido: al perder el carisma (amuleto maldito) llevaba más seguidores de los
  // que puede, y uno al azar le abandona ("Al perder tu carisma, uno de tus seguidores te abandona").
  | { tipo: 'seguidor_se_marcha'; seguidor: string; nombre?: string; motivo?: 'carisma_perdido' }
  // Un seguidor nuevo entra en el grupo (seguidor = su id en la partida, p. ej. "forzudo_1").
  | { tipo: 'seguidor_se_une'; seguidor: string }
  // Iba a unirse uno de ese tipo del catálogo, pero no ha entrado: el grupo está lleno
  // (y no se ha despedido a nadie) o una condición prohíbe nuevos seguidores.
  | { tipo: 'seguidor_no_se_une'; tipoSeguidor: string; motivo: 'grupo_lleno' | 'prohibido' }
  // El jugador despide a un seguidor para hacer sitio a otro.
  | { tipo: 'seguidor_despedido'; seguidor: string; nombre?: string }
  // Una condición con cita (el mensaje de la botella) ha marcado su casilla en el mapa.
  // Las de cita "lejos" (el mapa misterioso, E024) cuentan además adónde lleva, a qué distancia y hacia dónde
  // queda, si está en el mar (un islote) y si el jugador ve el destino (con cartógrafo).
  | { tipo: 'cita_marcada'; condicion: string; col: number; fila: number; evento?: string; distancia?: number; rumbo?: Rumbo; enElAgua?: boolean; destinoVisible?: boolean }
  | { tipo: 'objeto_ganado'; objeto: string }
  | { tipo: 'objeto_no_cabe'; objeto: string }
  | { tipo: 'objeto_perdido'; objeto: string }
  // El jugador lo ha tirado (porque quiere o para hacer sitio a otro).
  | { tipo: 'objeto_tirado'; objeto: string }
  // Ha usado un objeto: le quedan esos usos (0 = se ha agotado, y a continuación viene objeto_agotado).
  | { tipo: 'objeto_usado'; objeto: string; usosRestantes: number }
  // Se ha quedado sin usos y se tira solo.
  | { tipo: 'objeto_agotado'; objeto: string }
  // Lo ha vendido en el mercado (el oro que le dan viene en un cambio de recurso aparte).
  | { tipo: 'objeto_vendido'; objeto: string }
  // partes: las condiciones que lleva dentro (las dos mitades del amuleto maldito).
  // veces: si es acumulable y ya la tenía, cuántas lleva ahora (2, 3...).
  | { tipo: 'condicion_puesta'; condicion: string; turnos?: number; partes?: string[]; veces?: number }
  | { tipo: 'condicion_quitada'; condicion: string; quedan?: number }
  // Tierra a la vista (E028): la isla nueva que ha surgido (con su nombre si es un puerto), o ninguna (no había sitio).
  | { tipo: 'isla_creada'; rasgo: RasgoDelMapa; col: number; fila: number; nombre?: string }
  | { tipo: 'isla_sin_sitio' }
  | { tipo: 'aldea_amiga' }
  | { tipo: 'hospitalidad' } // esta noche comes y duermes gratis (E043)
  | { tipo: 'lugar_revelado'; rasgo: RasgoDelMapa; col: number; fila: number; distancia: number; rumbo: Rumbo }
  | { tipo: 'lugar_sin_sitio' }
  // La cárcel (E023, 18-dic): lo que te quitan al condenarte y lo que recuperas (ids de los objetos).
  | { tipo: 'confiscado'; oro: number; objetos: string[] }
  | { tipo: 'devuelto'; oro: number; objetos: string[] }
  // Un puerto principal que cuenta como visitado sin haber llegado a él viajando (al salir de su cárcel).
  | { tipo: 'puerto_visitado'; puerto: string }
  // Un movimiento forzado (el viento, E009/E011) que no ha podido dar ni un paso: la costa o el borde en esa dirección.
  | { tipo: 'desvio_bloqueado'; aBordo: boolean } // quedan: de una acumulable, las que siguen (un mapa de varios)
  // No se ha puesto porque ya la tenía y la nueva traía cosas dentro que se pierden: un segundo
  // amuleto maldito no entra ("No puedes recibir otro amuleto maldito: ya llevas uno").
  // Una condición normal repetida (otra tormenta) no avisa: se queda la que dure más y no se pierde nada.
  | { tipo: 'condicion_no_puesta'; condicion: string; motivo: 'ya_la_tiene' }
  | { tipo: 'turnos_perdidos'; cantidad: number }
  | { tipo: 'bandera'; bandera: string }
  | { tipo: 'fin_partida'; fin: FinPartida };
