import { inject, Injectable, signal } from '@angular/core';
import { vasABordo } from '../../core/mapa/donde-estas';
import type { Coordenada } from '../../core/mapa/mapa';
import { desembarcar, embarcar } from '../../core/viaje/embarcar';
import { progresoDePuertos } from '../../core/viaje/puertos-principales';
import { viajar } from '../../core/viaje/viajar';
import { JuegoStore } from '../../store/juego.store';
import { elegirDireccionDelEvento, vistaDelEvento } from '../../core/eventos/motor';
import type { Direccion } from '../../core/mapa/hexagonos';
import { NOMBRE_DE_DIRECCION } from '../textos/textos';
import { lineasDeAccion } from '../textos/lineas-del-registro';
import { lecturasDeLaVista, lineasDeEvento } from '../textos/textos-de-eventos';
import { describirCasilla, haciaDonde } from '../textos/textos-del-mapa';
import { Jugar } from './jugar';
import { MovimientoEnElMapa } from './movimiento-en-el-mapa';

// NAVEGAR (pantalla de pruebas, Sprint 9): moverse por el mapa, igual desde los botones que tocando
// el mapa. Pide las reglas al store (a través de Jugar) y apunta en el registro.
//   - eligiendoViaje: el jugador ha pulsado "Viajar…" (decidido por el autor el 21-nov: las casillas
//     de viajar solo se marcan en el mapa, en rojo, cuando se elige viajar).
//   - Embarcar y desembarcar: sus casillas salen en amarillo en el mapa cuando se puede.
//   - 27-nov: si la posición cambia, avisa a MovimientoEnElMapa para que el evento que toque salga
//     cuando el barco o el monigote hayan terminado de moverse.
@Injectable({ providedIn: 'root' })
export class Navegar {
  private readonly store = inject(JuegoStore);
  private readonly jugar = inject(Jugar);
  private readonly movimiento = inject(MovimientoEnElMapa);

  readonly eligiendoViaje = signal(false);

  /** "Viajar al S (6,2): La Habana (puerto principal)" (el texto de la lista y del registro). */
  textoDelViaje(destino: Coordenada): string {
    const estado = this.store.estado();
    if (!estado) return '';
    return `Viajar ${haciaDonde(estado.mundo.posicion, destino)}: ${describirCasilla(estado, destino, vasABordo(estado))}`;
  }

  /** "Desembarcar al NO (6,2): La Habana (puerto principal)". */
  textoDelDesembarco(destino: Coordenada): string {
    const estado = this.store.estado();
    if (!estado) return '';
    return `Desembarcar ${haciaDonde(estado.mundo.posicionBarco, destino)}: ${describirCasilla(estado, destino, false)}`;
  }

  /**
   * Elegir dirección en un evento (E010): se llama al pinchar una casilla marcada en el mapa o un botón de la
   * ventana. El barco se moverá cuando termine el evento (la pantalla de la partida espera a que acabe).
   */
  elegirDireccion(direccion: Direccion | null): void {
    const evento = vistaDelEvento(this.store.estado()!)?.titulo ?? '';
    const texto = direccion === null ? 'Seguir' : `Navegas hacia ${NOMBRE_DE_DIRECCION[direccion]}`;
    this.jugar.hacer(
      (e, d) => elegirDireccionDelEvento(e, direccion, d),
      (r, n) => lineasDeEvento(`${evento}: ${texto}`, lecturasDeLaVista(vistaDelEvento(r.estado)), r.pendientes, n),
    );
  }

  /** La casilla pinchada en el mapa es una de las del evento "elegir dirección": se elige esa dirección. */
  elegirDireccionPorCasilla(casilla: Coordenada): boolean {
    const estado = this.store.estado();
    const vista = estado ? vistaDelEvento(estado) : null;
    if (vista?.modo !== 'elegir_direccion') return false;
    const elegida = vista.direcciones?.find(d => d.destino.col === casilla.col && d.destino.fila === casilla.fila);
    if (elegida) this.elegirDireccion(elegida.direccion);
    return true;
  }

  viajar(destino: Coordenada): void {
    const texto = this.textoDelViaje(destino);
    this.eligiendoViaje.set(false);
    this.conMovimiento(() => this.jugar.hacer(
      (e, d) => viajar(e, destino, d),
      (r, n) => {
        const lineas = lineasDeAccion(texto.replace(/^Viajar/, 'Viajas'), r, n);
        if (r.puertoNuevo) {
          const progreso = progresoDePuertos(r.estado);
          lineas.splice(1, 0, `  ¡Primera visita a un puerto principal! Puertos ${progreso.visitados}/${progreso.total}`);
        }
        return lineas;
      },
    ));
  }

  embarcar(): void {
    this.eligiendoViaje.set(false);
    this.conMovimiento(() => this.jugar.hacer((e, d) => embarcar(e, d), (r, n) => lineasDeAccion('Subes al barco', r, n)));
  }

  desembarcar(destino: Coordenada): void {
    const texto = this.textoDelDesembarco(destino);
    this.eligiendoViaje.set(false);
    this.conMovimiento(() => this.jugar.hacer((e, d) => desembarcar(e, destino, d), (r, n) => lineasDeAccion(texto, r, n)));
  }

  /** Tocar una casilla amarilla del mapa: si vas a bordo, bajas allí; si no, subes al barco. */
  embarcarODesembarcar(casilla: Coordenada): void {
    const estado = this.store.estado();
    if (!estado) return;
    if (vasABordo(estado)) this.desembarcar(casilla);
    else this.embarcar();
  }

  /** Hace el movimiento y, si el barco o el jugador han cambiado de casilla, avisa de que hay que esperar al mapa. */
  private conMovimiento(mover: () => unknown): void {
    const antes = this.store.estado();
    mover();
    const despues = this.store.estado();
    if (antes && despues && posicionesDistintas(antes.mundo, despues.mundo)) this.movimiento.empieza();
  }
}

function posicionesDistintas(a: { posicion: Coordenada; posicionBarco: Coordenada }, b: { posicion: Coordenada; posicionBarco: Coordenada }): boolean {
  const distinta = (x: Coordenada, y: Coordenada) => x.col !== y.col || x.fila !== y.fila;
  return distinta(a.posicion, b.posicion) || distinta(a.posicionBarco, b.posicionBarco);
}
